const query = (selector) => document.querySelector(selector);
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
document.querySelectorAll('[data-name]').forEach((element) => { element.textContent = content.name; });
query('#email').href = 'mailto:' + content.email;

const header = query('.header');
let headerEntrance = 0;
const updateHeader = () => {
  const progress = Math.max(headerEntrance, Math.min(1, window.scrollY / 96));
  header.style.setProperty('--nav-glass', progress.toFixed(3));
};
function setHeaderEntrance(progress) {
  headerEntrance = progress;
  updateHeader();
}
window.addEventListener('scroll', updateHeader, { passive: true });
window.addEventListener('pageshow', updateHeader);
updateHeader();

function setImage(container, path, alt) {
  if (!path) return;
  const image = document.createElement('img');
  image.alt = alt;
  image.addEventListener('load', () => container.replaceChildren(image), { once: true });
  image.src = path;
}

function setDecorativeImage(container, path) {
  const existing = container.firstElementChild;
  if (!path) {
    existing?.remove();
    return;
  }
  const image = existing || document.createElement('img');
  image.alt = '';
  if (image.getAttribute('src') !== path) image.src = path;
  if (!existing) container.append(image);
}

setImage(query('#intro-photo'), content.introPhoto, content.name);
const portraitPath = content.introPhoto || content.aboutPhoto;
setImage(query('#about-photo'), content.aboutPhoto || portraitPath, content.name);
if (!content.introPhoto) setImage(query('#intro-photo'), portraitPath, content.name);
const flight = query('.portrait-flight');
setImage(flight.firstElementChild, portraitPath, '');
const separateAboutPhoto = content.aboutPhoto && content.aboutPhoto !== portraitPath;
if (separateAboutPhoto) {
  const arrival = document.createElement('div');
  arrival.className = 'portrait';
  arrival.style.opacity = 0;
  flight.append(arrival);
  setImage(arrival, content.aboutPhoto, '');
}

// 合作公司：一组 logo 自动向左循环滚动。整组复制到铺满宽度再多一份，动画每次正好移动一组的宽度，首尾无缝衔接。
// 鼠标悬停时暂停；系统开了"减弱动效"时不滚动，只留一组，可以手动横向滑动。
const clientRail = query('#client-rail');
const clientTrack = clientRail.firstElementChild;
const MARQUEE_SPEED = 40; // 每秒移动的像素
function createLogoGroup(copy) {
  const group = document.createElement('div');
  group.className = 'marquee-group';
  if (copy) group.setAttribute('aria-hidden', 'true');
  for (const company of content.companies) {
    const logo = document.createElement('div');
    logo.className = 'logo-tile';
    logo.textContent = company.name;
    setImage(logo, company.image, copy ? '' : company.name);
    group.append(logo);
  }
  return group;
}
clientTrack.append(createLogoGroup(false));
function layoutMarquee() {
  const group = clientTrack.firstElementChild;
  const loop = group.offsetWidth;
  if (!loop) return;
  const copies = reduced.matches ? 0 : Math.ceil(clientRail.clientWidth / loop) + 1;
  while (clientTrack.children.length - 1 < copies) clientTrack.append(createLogoGroup(true));
  while (clientTrack.children.length - 1 > copies) clientTrack.lastElementChild.remove();
  clientTrack.style.setProperty('--loop', loop + 'px');
  clientTrack.style.setProperty('--duration', loop / MARQUEE_SPEED + 's');
}
new ResizeObserver(layoutMarquee).observe(clientRail);
reduced.addEventListener('change', layoutMarquee);
layoutMarquee();

const intro = query('.intro');
const tiles = [...document.querySelectorAll('.tile')];
const drift = [62, 72, 48, 100, 34, 68, 44, 64, 48];

// 第二屏的装饰方块优先使用指定的图片。其余方块从首屏图片里按当前比例挑图，尽量不重复。
const introShape = (tile) => {
  const ratio = tile.offsetWidth / tile.offsetHeight;
  return ratio < .92 ? 'portrait' : ratio > 1.1 ? 'landscape' : 'square';
};
const introPreference = {
  portrait: ['portrait', 'square', 'landscape'],
  landscape: ['landscape', 'square', 'portrait'],
  square: ['square', 'portrait', 'landscape'],
};
function assignIntroImages() {
  const source = content.tunnelImages || [];
  const groups = Array.isArray(source)
    ? { portrait: source, landscape: source, square: source }
    : { portrait: [], landscape: [], square: [], ...source };
  const selected = content.introImages || {};
  const used = new Set(tiles.filter((tile) => tile.offsetWidth).map((tile) => selected[tile.dataset.introImage]).filter(Boolean));
  const cycle = { portrait: 0, landscape: 0, square: 0 };
  for (const tile of tiles) {
    if (tile.classList.contains('photo') || !tile.offsetWidth) { delete tile.dataset.shape; continue; }
    const shape = introShape(tile);
    const own = groups[shape] || [];
    const file = selected[tile.dataset.introImage]
      || introPreference[shape].flatMap((name) => groups[name] || []).find((candidate) => !used.has(candidate))
      || (own.length ? own[cycle[shape]++ % own.length] : '');
    if (file) used.add(file);
    setDecorativeImage(tile, file);
    tile.dataset.shape = shape;
  }
}
assignIntroImages();
let introShapes = tiles.map((tile) => tile.dataset.shape || '').join();
new ResizeObserver(() => {
  const shapes = tiles.map((tile) => tile.classList.contains('photo') || !tile.offsetWidth ? '' : introShape(tile)).join();
  if (shapes === introShapes) return;
  assignIntroImages();
  introShapes = tiles.map((tile) => tile.dataset.shape || '').join();
}).observe(query('.intro-grid'));
intro.addEventListener('pointermove', (event) => {
  if (reduced.matches || event.pointerType !== 'mouse') return;
  const bounds = intro.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width - .5;
  const y = (event.clientY - bounds.top) / bounds.height - .5;
  tiles.forEach((tile, index) => {
    tile.style.setProperty('--mx', x * drift[index] + 'px');
    tile.style.setProperty('--my', y * drift[index] * 1.17 + 'px');
  });
});
function resetTiles() {
  for (const tile of tiles) {
    tile.style.removeProperty('--mx');
    tile.style.removeProperty('--my');
  }
}
intro.addEventListener('pointerleave', resetTiles);
let portraitFrame = 0;
const portrait = query('#intro-photo');
const about = query('#about');
const aboutPortrait = query('#about-photo');

function setPortraitFlight(active) {
  if (flight.hidden === !active) return;
  flight.hidden = !active;
  portrait.classList.toggle('is-in-flight', active);
  aboutPortrait.classList.toggle('is-in-flight', active);
}

const practice = query('.practice');
const firstExit = { value: 0, at: 1250, seconds: .17 };
const nextEntry = { value: 0, at: 1490, seconds: 1 };
let storyTick = 0;

function renderGridStory(track, position, now, active) {
  const s = active ? Math.max(0, position) : 0;
  const dt = storyTick ? Math.min((now - storyTick) / 1000, .05) : 1 / 60;
  storyTick = now;
  const advanceCue = (cue, target, seconds = cue.seconds) => {
    const direction = target ? 1 : -1;
    cue.value = active ? clamp01(cue.value + direction * dt / seconds) : 0;
    if (active && cue.value !== Number(target)) queuePortraitScroll();
  };
  // 先更新正在退出的文案，完全淡出后才放行另一段。
  if (s >= nextEntry.at) {
    advanceCue(firstExit, true);
    advanceCue(nextEntry, firstExit.value === 1);
  } else {
    advanceCue(nextEntry, false, .24);
    advanceCue(firstExit, s >= firstExit.at || nextEntry.value > 0);
  }
  const drift = -72 * clamp01((s - 450) / 2500);
  const cardScale = Math.min(U, W / 1388 * 1.35);
  track.style.setProperty('--portrait-drift', drift * cardScale + 'px');
  track.style.setProperty('--grid-rise', (drift - .37 * Math.max(0, Math.min(s,5750) - 5150)) * cardScale + 'px');
  track.style.setProperty('--grid-light', 1 - clamp01((s - 2900) / 2850));
  const rise = -.103 * Math.min(825, Math.max(0, s - 425)) - 30 * firstExit.value ** 2;
  track.style.setProperty('--copy-rise', rise * U + 'px');
  track.style.setProperty('--story-copy', (1 - .52 * clamp01((s - 425) / 783)) * (1 - firstExit.value));
  const enter = Ease.expoOut(nextEntry.value);
  const exit = clamp01((s - 5150) / 650);
  track.style.setProperty('--practice-opacity', enter * (1 - exit));
  track.style.setProperty('--practice-y', (86 * (1 - enter) - .36 * Math.min(650, Math.max(0,s - 5150))) * U + 'px');
  practice.style.visibility = active && enter * (1 - exit) > .001 ? 'visible' : 'hidden';
}
function updatePortraitScroll(now) {
  portraitFrame = 0;
  const track = intro.parentElement;
  const distance = -track.getBoundingClientRect().top;

  const unit = .7 * U;
  const settleTop = Math.max(90, H * .15);
  const hold = 2900 * unit;
  const duration = hold + (2325 + flightScrollLength) * unit;
  const rawPosition = (distance - hold) / unit;
  // Keep the measured path and shorten only the scroll from takeoff to landing.
  const position = rawPosition <= 2325 ? rawPosition : 2325 + (rawPosition - 2325) * 3150 / flightScrollLength;
  const active = !reduced.matches && !document.body.classList.contains('hero-transfer') && distance > 0;
  renderGridStory(track, 2900 + position, now, active);
  if (!active || distance <= hold || distance >= duration) {
    setPortraitFlight(false);
    return;
  }


  const anticipation = kf(2900 + position, C4_REL);
  const source = portrait.getBoundingClientRect();
  const sourceX = source.left + source.width / 2;
  const sourceY = source.top - intro.getBoundingClientRect().top + source.height / 2;
  const target = aboutPortrait.getBoundingClientRect();
  const targetX = target.left + target.width / 2;
  const targetY = target.top - about.getBoundingClientRect().top + settleTop + target.height / 2;
  let x = sourceX + anticipation[0] * U;
  let y = sourceY + anticipation[1] * U;
  let width = source.width * anticipation[2];
  let height = source.height * anticipation[2];
  let dock = 0;
  if (position > 2325) {
    // Map the original right-to-left zoom onto the live photo slots.
    const s = 9200 + position - 2325;
    const [cx, cy, w] = kf(s, DRESS);
    const travel = (1051 - cx) / (1051 - DRESS_SLOT.x);
    const growth = (w - 195) / (DRESS_SLOT.w - 195);
    const referenceEndY = DRESS_SLOT.y - .7 * 12350;
    x = lerp(x, targetX, travel);
    y = lerp(y, targetY, travel) + (cy - lerp(494, referenceEndY, travel)) * U;
    width = lerp(width, target.width, growth);
    height = lerp(height, target.height, growth);
    dock = smooth((s - 11850) / 500);
    x = lerp(x, targetX, dock);
    y = lerp(y, target.top + target.height / 2, dock);
    width = lerp(width, target.width, dock);
    height = lerp(height, target.height, dock);
  }

  flight.style.width = width + 'px';
  flight.style.height = height + 'px';
  flight.style.transform = 'translate3d(' + (x - width / 2) + 'px,' + (y - height / 2) + 'px,0)';
  if (separateAboutPhoto) flight.lastElementChild.style.opacity = dock;
  setPortraitFlight(true);
}
function queuePortraitScroll() {
  if (!portraitFrame) portraitFrame = requestAnimationFrame(updatePortraitScroll);
}
window.addEventListener('scroll', queuePortraitScroll, { passive: true });
window.addEventListener('resize', queuePortraitScroll);
reduced.addEventListener('change', () => {
  resetTiles();
  queuePortraitScroll();
});
queuePortraitScroll();

// 首屏隧道保留原模板的纵深模型和图片分簇。
/* TUNNEL_CODE */
