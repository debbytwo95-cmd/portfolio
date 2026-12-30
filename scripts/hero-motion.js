// 首屏隧道、入场过渡与滚动联动。构建时下方的 REUSED_MOTION 占位注释会被替换为
// src/vendor/cosmos-main.js 中截取的时间轴与缓动代码（见 scripts/build.cjs）。
const tunnelEl = query('#tunnel');
const hero = query('.hero');
const heroBlock = query('.hero-block');
const clamp01 = (value) => Math.max(0, Math.min(value, 1));
const lerp = (a, b, progress) => a + (b - a) * progress;
let W = 0, H = 0, U = 1;

/* REUSED_MOTION */

const flightScrollLength = 1000;

function sizeTunnel() {
  W = hero.clientWidth;
  H = hero.clientHeight;
  U = Math.max(Math.min(W / 1388, H / 720), W < 700 ? W / 760 : 0);
  // The source scroll timeline advances one reference pixel per 0.7 scaled CSS pixels.
  const storyHeight = (2900 + 2325 + flightScrollLength) * .7 * U + Math.max(90, H * .15);
  intro.parentElement.style.setProperty('--story-height', storyHeight + 'px');
  for (const image of imgs) {
    image.w = image.s0 * U;
    image.h = image.w / image.aspect;
    image.el.style.width = image.w + 'px';
    image.el.style.height = image.h + 'px';
  }
}
// 按方块比例分配首屏图片：竖图进竖方块、横图进横方块、方图进方块；某组为空时，这组方块保持占位色。
const tunnelShape = (aspect) => aspect < 1 ? 'portrait' : aspect > 1 ? 'landscape' : 'square';
const rotatingTunnelImages = [];
function assignTunnelImages(source) {
  const groups = Array.isArray(source)
    ? { portrait: source, landscape: source, square: source }
    : { portrait: [], landscape: [], square: [], ...source };
  const counts = { portrait: 0, landscape: 0, square: 0 };
  const used = { portrait: 0, landscape: 0, square: 0 };
  rotatingTunnelImages.length = 0;
  for (const image of imgs) counts[tunnelShape(image.aspect)]++;
  for (const image of imgs) {
    const shape = tunnelShape(image.aspect);
    const pool = groups[shape] || [];
    if (pool.length === 0) {
      setDecorativeImage(image.el, '');
      continue;
    }
    const index = used[shape]++;
    setDecorativeImage(image.el, pool[index % pool.length]);
    if (pool.length > counts[shape]) {
      rotatingTunnelImages.push({ image, pool, index, step: counts[shape], lap: Math.floor(image.p0 + tunnel.P) });
    }
  }
}
assignTunnelImages(content.tunnelImages || []);

// 素材多于方块时，在方块回到淡入起点时换图。
function rotateTunnelImages() {
  for (const slot of rotatingTunnelImages) {
    const lap = Math.floor(slot.image.p0 + tunnel.P);
    if (lap === slot.lap) continue;
    slot.index = (slot.index + (lap - slot.lap) * slot.step) % slot.pool.length;
    slot.lap = lap;
    setDecorativeImage(slot.image.el, slot.pool[slot.index]);
  }
}

const scrollHint = query('.scroll-link');
const introCopy = query('.intro-copy');
const introSubtitle = introCopy.querySelector('.cn');
const entranceOffsets = [
  [118, 113], [48, 127], [-47, 90], [-151, 11], [-150, -10],
  [82, -51], [43, -91], [-23, -116], [-90, -100]
];

let lastFrame = 0;
let frame = 0;
let heroInView = true;
let transfer = null;

function renderEntrance(time) {
  const scale = val(time, TL.titleScale);
  heroBlock.style.transform = 'scale(' + scale + ')';
  heroBlock.style.opacity = val(time, TL.titleOpacity);
  scrollHint.style.opacity = val(time, TL.scrollHint);
  tunnel.opacity = 1 - prog(time, TL.tunnelFade);

  const move = prog(time, TL.cardsMove);
  setHeaderEntrance(move);
  const opacity = prog(time, TL.cardsOpacity);
  tiles.forEach((tile, index) => {
    const [x, y] = entranceOffsets[index];
    tile.style.setProperty('--enter-x', x * (1 - move) * U + 'px');
    tile.style.setProperty('--enter-y', y * (1 - move) * U + 'px');
    tile.style.setProperty('--enter-scale', lerp(TL.cardsMove.scaleFrom, 1, move));
    tile.style.opacity = opacity * transfer.tileOpacity[index];
  });
  introCopy.style.opacity = prog(time, TL.headOpacity);
  introCopy.style.transform = 'translateY(' + (1 - prog(time, TL.headMove)) * TL.headMove.y * U + 'px)';
  introSubtitle.style.opacity = prog(time, TL.tagOpacity);
  introSubtitle.style.transform = 'translateY(' + (1 - prog(time, TL.tagMove)) * TL.tagMove.y * U + 'px)';
}

function finishEntrance(jump) {
  const updateHash = transfer.updateHash;
  transfer = null;
  document.body.classList.remove('hero-transfer');
  intro.style.removeProperty('--intro-shift');
  introCopy.style.removeProperty('opacity');
  introCopy.style.removeProperty('transform');
  introSubtitle.style.removeProperty('opacity');
  introSubtitle.style.removeProperty('transform');
  scrollHint.style.removeProperty('opacity');
  for (const tile of tiles) {
    for (const name of ['--enter-x', '--enter-y', '--enter-scale', 'opacity']) {
      tile.style.removeProperty(name);
    }
  }
  if (jump) {
    if (updateHash && location.hash !== '#intro') history.pushState(null, '', '#intro');
    window.scrollTo({ top: intro.offsetTop, behavior: 'instant' });
  }
  setHeaderEntrance(0);
  queuePortraitScroll();
}

function startEntrance(updateHash = false) {
  if (transfer || reduced.matches) return;
  window.scrollTo({ top: 0, behavior: 'instant' });
  transfer = {
    startedAt: performance.now(),
    updateHash,
    tileOpacity: tiles.map((tile) => Number(getComputedStyle(tile).opacity))
  };
  intro.style.setProperty('--intro-shift', -intro.offsetTop + 'px');
  document.body.classList.add('hero-transfer');
  renderEntrance(0);
  queueHero();
}

function drawHero(now) {
  frame = 0;
  const delta = lastFrame ? Math.min((now - lastFrame) / 1000, .05) : 0;
  lastFrame = now;

  if (transfer) {
    const time = Math.max(0, (now - transfer.startedAt) / 1000);
    renderEntrance(time);
    advanceTunnel(delta, speedMul(time), spinMul(time));
    if (time >= TL.end || reduced.matches) finishEntrance(true);
  } else {
    const progress = reduced.matches ? 0 : clamp01(Math.max(0, -hero.getBoundingClientRect().top) / Math.max(H * .6, 1));
    tunnel.opacity = 1 - progress;
    heroBlock.style.opacity = 1 - progress;
    heroBlock.style.transform = 'scale(' + lerp(1, .1, progress) + ')';
    advanceTunnel(reduced.matches ? 0 : delta, 1, 1);
  }

  rotateTunnelImages();
  renderTunnel();
  if (transfer || (heroInView && !reduced.matches)) queueHero();
}

function canEnter() {
  return !reduced.matches && window.scrollY <= 2 && !query('#work-detail[open]');
}

window.addEventListener('wheel', (event) => {
  if (event.ctrlKey) return;
  if (!transfer && (event.deltaY <= 0 || !canEnter())) return;
  event.preventDefault();
  startEntrance();
}, { passive: false });

window.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  if (event.target instanceof Element && event.target.closest('a,button,input,textarea,select,[contenteditable],[tabindex]')) return;
  if (!['ArrowDown', 'PageDown', ' '].includes(event.key) || (!transfer && !canEnter())) return;
  event.preventDefault();
  startEntrance();
});

let touchStart = null;
hero.addEventListener('touchstart', (event) => {
  touchStart = event.touches.length === 1 && canEnter() ? event.touches[0].clientY : null;
}, { passive: true });
hero.addEventListener('touchmove', (event) => {
  if (!event.cancelable || event.touches.length !== 1) return;
  if (!transfer && (touchStart === null || touchStart - event.touches[0].clientY < 4)) return;
  event.preventDefault();
  touchStart = null;
  startEntrance();
}, { passive: false });

scrollHint.addEventListener('click', (event) => {
  if (!canEnter() && !transfer) return;
  event.preventDefault();
  startEntrance(true);
});

header.addEventListener('click', (event) => {
  if (transfer && event.target.closest('a')) finishEntrance(false);
});

function queueHero() {
  if (!frame) frame = requestAnimationFrame(drawHero);
}
sizeTunnel();
new ResizeObserver(() => {
  sizeTunnel();
  if (transfer) intro.style.setProperty('--intro-shift', -intro.offsetTop + 'px');
  queueHero();
}).observe(hero);
new IntersectionObserver(([entry]) => {
  heroInView = entry.isIntersecting;
  lastFrame = 0;
  if (heroInView) queueHero();
}).observe(hero);
reduced.addEventListener('change', queueHero);
queueHero();
