/* Cosmos 滚动交互复刻（首屏 → 第二屏 → 后续滚动段落）
 * 所有动效数值来自源视频逐帧测量（30fps，画面 1388×720）。
 * 时间单位：秒；距离单位：参考像素（1 视频像素），运行时乘以缩放系数。
 * 过渡时间轴的 t = 0 对应视频第 151.3 帧（约 5.04s，滚轮触发时刻）。
 */
(() => {
  'use strict';

  /* ======================= 1. 测量参数 ======================= */

  const REF = { w: 1388, h: 720 };

  // 首屏 → 第二屏 过渡时间轴（相对触发时刻）
  const TL = {
    titleScale:   { delay: 0.00, dur: 0.62, ease: 'p2inOut',   from: 1, to: 0.1 },  // COSMOS 标题块缩小（中心为原点）
    titleOpacity: { delay: 0.03, dur: 0.35, ease: 'sineInOut', from: 1, to: 0 },
    scrollHint:   { delay: 0.04, dur: 0.70, ease: 'cssEase',   from: 1, to: 0 },    // 右下 Scroll to explore
    themeMorph:   { delay: 0.255, dur: 0.60, ease: 'p3inOut' },                       // Dark/Light 胶囊 → 月亮按钮
    logo:         { delay: 0.63, dur: 0.16, ease: 'p2out', blur: 3 },                // 左上 COSMOS 模糊淡入
    tunnelFade:   { delay: 0.65, dur: 0.23, ease: 'p2out' },                         // 隧道图片层淡出
    cardsOpacity: { delay: 0.93, dur: 0.50, ease: 'p2out' },                         // 第二屏卡片
    cardsMove:    { delay: 0.93, dur: 0.60, ease: 'p3out', scaleFrom: 0.8 },
    headOpacity:  { delay: 0.93, dur: 0.50, ease: 'p2out' },                         // 衬线大标题
    headMove:     { delay: 0.93, dur: 0.60, ease: 'expoOut', y: 16 },
    tagMove:      { delay: 1.12, dur: 1.00, ease: 'expoOut', y: 200 },              // One home to save [..]
    tagOpacity:   { delay: 1.12, dur: 0.15, ease: 'p2out' },
    end: 2.14,
  };

  // 隧道（首屏图片流）
  const TUNNEL = {
    centerDY: 16,          // 消失点比视口中心低 16px
    rInf: 150,             // 图片中心半径 r = rInf + K × 图片宽度（实测线性关系）
    K: 2.35,
    s0: [125, 170],        // 出生时宽度（外圈约 r 450–550）
    pow: 3,                // 纵深曲线 d = 1 - p^3：外圈停留久，越靠近中心越快
    life: 4.8,             // 基础速度下走完一程的秒数（视频约 145 帧）
    fadeIn: [0.03, 0.40],  // 按 (1-d) 淡入
    fadeOut: 0.07,         // d < 0.07 时淡出
    spin: -3,              // 整体逆时针旋转 °/s
    streams: 6,            // 角度方向数
    bursts: [1, 2],        // 每个方向同时在飞的“图片簇”数
    burst: [2, 5],         // 每簇图片数
    burstDp: 0.045,        // 簇内相邻图片的进度差
    fan: 3.5,              // 簇内逐张角度偏移 °
    loose: 8,              // 零散单张图片数
    rotRange: 32,
    rotJitter: 8,
    aspects: [0.75, 0.8, 1, 1, 1.25, 1.33, 0.67],
  };
  if (window.__COSMOS_TUNNEL) Object.assign(TUNNEL, window.__COSMOS_TUNNEL);
  // 过渡期间隧道加速（进度速度倍率，实测约 0.07s→1.8×、0.35s→3.5×）与旋转加速（0.6s 约 4.5×）
  const speedMul = (t) => 1 + (1 - Math.exp(-t / 0.05)) + 6 * Math.pow(t / 0.65, 2);
  const spinMul = (t) => 1 + 3.5 * Math.min(t / 0.6, 1.25);

  // 第二屏卡片
  //   x,y,w,h : 视频中卡片位置（视频里鼠标停在 729,548，已扣除该位置造成的视差位移）
  //   fx,fy   : 入场起始偏移（实测，配合 scale 0.8→1）
  //   px      : 鼠标视差强度——鼠标从屏幕左缘移到右缘时卡片平移的像素（实测三层：54 / 82 / 109）
  const CARDS = {
    c1: { x: 84,   y: 55,  w: 187, h: 281, fx: 118,  fy: 113,  px: 82 },
    c2: { x: 426,  y: -9,  w: 203, h: 253, fx: 48,   fy: 127,  px: 100 },
    q:  { x: 926,  y: 69,  w: 294, h: 144, fx: -47,  fy: 90,   px: 109 },
    c4: { x: 961,  y: 239, w: 211, h: 264, fx: -151, fy: 11,   px: 54 },
    c5: { x: 1328, y: 292, w: 190, h: 252, fx: -150, fy: -10,  px: 54 },
    c6: { x: 118,  y: 439, w: 237, h: 290, fx: 82,   fy: -51,  px: 109 },
    c7: { x: 458,  y: 495, w: 166, h: 166, fx: 43,   fy: -91,  px: 82 },
    c8: { x: 761,  y: 523, w: 202, h: 250, fx: -23,  fy: -116, px: 109 },
    c9: { x: 1228, y: 583, w: 180, h: 230, fx: -90,  fy: -100, px: 82 },
  };
  const PARALLAX = { yRatio: 1.17, tau: 0.15 };   // 垂直方向强度为水平的 1.17 倍；跟随时间常数 0.15s
  const WORDS = {
    hero: ['creatives', 'designers', 'curators', 'everyone', 'artists'],
    s2: ['anything', 'articles', 'products'],
  };
  // 轮播词：停留 0.96s → 淡出 0.17s → 胶囊变宽 0.2s → 淡入 0.17s（周期 1.5s）
  const CYCLE = { hold: 0.96, out: 0.17, gap: 0.2, in: 0.17 };

  /* ======================= 2. 工具 ======================= */

  // CSS cubic-bezier 求值（牛顿迭代 + 二分兜底）
  function cubicBezier(x1, y1, x2, y2) {
    const bx = (t) => 3 * (1 - t) * (1 - t) * t * x1 + 3 * (1 - t) * t * t * x2 + t * t * t;
    const by = (t) => 3 * (1 - t) * (1 - t) * t * y1 + 3 * (1 - t) * t * t * y2 + t * t * t;
    const dx = (t) => 3 * (1 - t) * (1 - t) * x1 + 6 * (1 - t) * t * (x2 - x1) + 3 * t * t * (1 - x2);
    return (p) => {
      if (p <= 0) return 0;
      if (p >= 1) return 1;
      let t = p;
      for (let i = 0; i < 6; i++) {
        const d = dx(t);
        if (Math.abs(d) < 1e-6) break;
        t -= (bx(t) - p) / d;
      }
      if (t < 0 || t > 1 || Math.abs(bx(t) - p) > 1e-4) {
        let lo = 0, hi = 1;
        for (let i = 0; i < 30; i++) { t = (lo + hi) / 2; if (bx(t) < p) lo = t; else hi = t; }
      }
      return by(t);
    };
  }

  const Ease = {
    linear: (p) => p,
    p2in: (p) => p * p,
    p2out: (p) => 1 - (1 - p) * (1 - p),
    p2inOut: (p) => (p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2),
    p3out: (p) => 1 - Math.pow(1 - p, 3),
    p3inOut: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
    sineInOut: (p) => -(Math.cos(Math.PI * p) - 1) / 2,
    expoOut: (p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p)),
    cssEase: cubicBezier(0.25, 0.1, 0.25, 1),
  };
  const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
  const lerp = (a, b, t) => a + (b - a) * t;
  const prog = (t, spec) => Ease[spec.ease](clamp01((t - spec.delay) / spec.dur));
  const val = (t, spec) => lerp(spec.from, spec.to, prog(t, spec));
  const DEG = Math.PI / 180;
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ======================= 3. DOM ======================= */

  const $ = (s) => document.querySelector(s);
  const app = $('#app');
  const tunnelEl = $('#tunnel');
  const heroBlock = $('#heroBlock');
  const s2Title = $('#s2Title');
  const s2Tag = $('#s2Tag');
  const logo = $('#logo');
  const themeBox = $('#theme');
  const themeStrip = $('#themeStrip');
  const scrollHint = $('#scrollHint');
  const cookie = $('#cookie');
  const dot = $('#cursorDot');
  const dbg = $('#debug');
  const cardEls = [...document.querySelectorAll('.card')].map((el) => ({ el, d: CARDS[el.dataset.card] }));
  cardEls.forEach(({ el, d }) => {
    el.style.setProperty('--cx', d.x + d.w / 2);
    el.style.setProperty('--cy', d.y + d.h / 2);
    el.style.setProperty('--w', d.w);
    el.style.setProperty('--h', d.h);
  });

  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const captureMode = /[?&]capture=1/.test(location.search);

  /* ======================= 4. 尺寸 ======================= */

  let W = 0, H = 0, U = 1, UX = 1, UY = 1, UI = 1, UC = 1, US = 1;
  function resize() {
    W = app.clientWidth;
    H = app.clientHeight;
    UX = W / REF.w;
    UY = H / REF.h;
    U = Math.min(UX, UY);
    if (W < 760) U = Math.max(U, W / 760);     // 手机竖屏：保证标题可读
    UC = Math.min(U, UX * 1.35);                // 卡片尺寸：窄屏时按宽度收紧，避免互相重叠
    US = W < 760 ? Math.min(U, W / 1000) : U;   // 叙事舞台：窄屏时按 1000px 宽适配，减少左右裁切
    UI = Math.min(1.35, Math.max(0.8, Math.min(UX, UY)));
    const root = document.documentElement.style;
    root.setProperty('--u', U.toFixed(4));
    root.setProperty('--ux', UX.toFixed(4));
    root.setProperty('--uy', UY.toFixed(4));
    root.setProperty('--ui', UI.toFixed(4));
    root.setProperty('--uc', UC.toFixed(4));
    for (const im of imgs) {
      im.w = im.s0 * U;
      im.h = (im.s0 / im.aspect) * U;
      im.el.style.width = im.w.toFixed(2) + 'px';
      im.el.style.height = im.h.toFixed(2) + 'px';
    }
    cyclers.forEach((c) => c.refit());
    stageEl.style.transform = `translate(${(W / 2 - 694 * US).toFixed(2)}px,${(H / 2 - 360 * US).toFixed(2)}px) scale(${US.toFixed(4)})`;
  }

  /* ======================= 5. 隧道 ======================= */

  const imgs = [];
  const tunnel = { P: 0.37, phi: 0, opacity: 1, frozen: false };
  (function buildTunnel() {
    const rnd = mulberry32(20261125);
    const frag = document.createDocumentFragment();
    const irange = (a) => a[0] + Math.floor(rnd() * (a[1] - a[0] + 1));
    for (let k = 0; k < TUNNEL.streams; k++) {
      const streamAng = (k / TUNNEL.streams) * 360 + (rnd() - 0.5) * 30;
      const nb = irange(TUNNEL.bursts);
      const off = rnd();
      for (let b = 0; b < nb; b++) {
        const ang0 = streamAng + (rnd() - 0.5) * 16;
        const rot0 = (rnd() - 0.5) * 2 * TUNNEL.rotRange;
        const size0 = lerp(TUNNEL.s0[0], TUNNEL.s0[1], rnd());
        const fanDir = rnd() < 0.5 ? -1 : 1;
        const pStart = (off + b / nb + (rnd() - 0.5) * 0.12 + 1) % 1;
        const n = irange(TUNNEL.burst);
        for (let j = 0; j < n; j++) {
          const el = document.createElement('div');
          el.className = 'ti';
          frag.appendChild(el);
          imgs.push({
            el,
            ang: ang0 + fanDir * j * TUNNEL.fan + (rnd() - 0.5) * 1.2,
            rot: rot0 + (rnd() - 0.5) * 2 * TUNNEL.rotJitter,
            s0: size0 * (0.92 + rnd() * 0.16),
            aspect: TUNNEL.aspects[Math.floor(rnd() * TUNNEL.aspects.length)],
            p0: (pStart + j * TUNNEL.burstDp * (0.7 + rnd() * 0.6) + 1) % 1,
            w: 0, h: 0, z: -1,
          });
        }
      }
    }
    for (let j = 0; j < TUNNEL.loose; j++) {
      const el = document.createElement('div');
      el.className = 'ti';
      frag.appendChild(el);
      imgs.push({
        el,
        ang: rnd() * 360,
        rot: (rnd() - 0.5) * 2 * TUNNEL.rotRange,
        s0: lerp(TUNNEL.s0[0], TUNNEL.s0[1], rnd()) * 0.85,
        aspect: TUNNEL.aspects[Math.floor(rnd() * TUNNEL.aspects.length)],
        p0: rnd(),
        w: 0, h: 0, z: -1,
      });
    }
    tunnelEl.appendChild(frag);
  })();

  function advanceTunnel(dt, m, spinK) {
    const slow = reduceMotion ? 0.3 : 1;
    tunnel.P += (dt * m * slow) / TUNNEL.life;
    tunnel.phi += dt * TUNNEL.spin * spinK * slow;
  }

  function renderTunnel() {
    tunnelEl.style.opacity = tunnel.opacity.toFixed(3);
    tunnelEl.style.visibility = tunnel.opacity <= 0.001 ? 'hidden' : 'visible';
    if (tunnel.opacity <= 0.001) return;
    const cx = W / 2;
    const cy = H / 2 + TUNNEL.centerDY * U;
    const fi0 = TUNNEL.fadeIn[0], fiR = TUNNEL.fadeIn[1] - TUNNEL.fadeIn[0];
    for (const im of imgs) {
      let p = (im.p0 + tunnel.P) % 1;
      if (p < 0) p += 1;
      const d = 1 - Math.pow(p, TUNNEL.pow);     // 纵深：1 = 出生（外圈），0 = 收束（内圈）
      const r = (TUNNEL.rInf + TUNNEL.K * im.s0 * d) * U;
      const a = (im.ang + tunnel.phi) * DEG;
      const x = cx + Math.cos(a) * r - im.w / 2;
      const y = cy + Math.sin(a) * r - im.h / 2;
      const alpha = clamp01((1 - d - fi0) / fiR) * clamp01(d / TUNNEL.fadeOut);
      const st = im.el.style;
      if (alpha <= 0.002) {
        if (st.opacity !== '0') st.opacity = '0';
        continue;
      }
      st.opacity = alpha.toFixed(3);
      st.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) rotate(${im.rot.toFixed(2)}deg) scale(${d.toFixed(4)})`;
      const z = Math.round((1 - d) * 400);       // 视频中：越靠内（越亮）的图片叠在上层
      if (z !== im.z) { im.z = z; st.zIndex = z; }
    }
  }

  /* ======================= 6. 轮播词 ======================= */

  class Cycler {
    constructor(pill, words) {
      this.pill = pill;
      this.word = pill.querySelector('.pill-word');
      this.words = words;
      this.i = 0;
      this.phase = 'hold';
      this.t = 0;
      this.holdDur = CYCLE.hold;
      this.w0 = 0; this.w1 = 0;
      this.meter = pill.cloneNode(true);
      this.meter.removeAttribute('id');
      this.meter.setAttribute('aria-hidden', 'true');
      this.meter.style.cssText = 'position:absolute;left:-9999px;top:0;visibility:hidden;width:auto';
      pill.parentNode.appendChild(this.meter);
    }
    measure(text) {
      this.meter.querySelector('.pill-word').textContent = text;
      return this.meter.offsetWidth;
    }
    refit() {
      const w = this.measure(this.words[this.i]);
      if (this.phase !== 'gap') this.pill.style.width = w + 'px';
    }
    reset(holdFirst = CYCLE.hold) {
      this.i = 0;
      this.word.textContent = this.words[0];
      this.word.style.opacity = '1';
      this.phase = 'hold';
      this.t = 0;
      this.holdDur = holdFirst;
      this.refit();
    }
    update(dt) {
      this.t += dt;
      for (let guard = 0; guard < 4; guard++) {
        if (this.phase === 'hold') {
          if (this.t < this.holdDur) break;
          this.t -= this.holdDur; this.phase = 'out';
        } else if (this.phase === 'out') {
          if (this.t < CYCLE.out) { this.word.style.opacity = (1 - Ease.p2out(this.t / CYCLE.out)).toFixed(3); break; }
          this.t -= CYCLE.out;
          this.word.style.opacity = '0';
          this.w0 = this.pill.offsetWidth;
          this.i = (this.i + 1) % this.words.length;
          this.word.textContent = this.words[this.i];
          this.w1 = this.measure(this.words[this.i]);
          this.phase = 'gap';
        } else if (this.phase === 'gap') {
          if (this.t < CYCLE.gap) { this.pill.style.width = lerp(this.w0, this.w1, Ease.p2inOut(this.t / CYCLE.gap)).toFixed(2) + 'px'; break; }
          this.t -= CYCLE.gap;
          this.pill.style.width = this.w1 + 'px';
          this.phase = 'in';
        } else if (this.phase === 'in') {
          if (this.t < CYCLE.in) { this.word.style.opacity = Ease.p2in(this.t / CYCLE.in).toFixed(3); break; }
          this.t -= CYCLE.in;
          this.word.style.opacity = '1';
          this.phase = 'hold'; this.holdDur = CYCLE.hold;
        }
      }
    }
  }
  const heroWords = new Cycler($('#heroPill'), WORDS.hero);
  const s2Words = new Cycler($('#s2Pill'), WORDS.s2);
  const cyclers = [heroWords, s2Words];

  /* ======================= 7. 状态与时间轴 ======================= */

  // intro → hero →(滚动)→ forward → section →(上滚)→ backward → hero
  let mode = 'intro';
  let tMode = 0;
  const mouse = { x: 0, y: 0, has: false };
  const dotPos = { x: 0, y: 0 };
  const par = { x: 0, y: 0 };
  let s2WordsOn = false;

  function setHeroRest() {
    heroBlock.style.transform = 'translate(-50%,-50%) scale(1)';
    heroBlock.style.opacity = '1';
    scrollHint.style.opacity = '1';
    scrollHint.style.visibility = 'visible';
    setTheme(0);
    logo.style.opacity = '0';
    logo.style.filter = 'none';
    tunnel.opacity = 1;
    cardEls.forEach(({ el }) => { el.style.opacity = '0'; el.style.transform = 'none'; });
    s2Title.style.opacity = '0';
    s2Tag.style.opacity = '0';
    s2WordsOn = false;
    cardEls.forEach(({ el }) => { el.style.visibility = 'visible'; });
    resetStory();
  }

  function setTheme(k) {
    // 胶囊宽 95 → 33；内容条左移 92（单位：参考像素 × UI 缩放）
    themeBox.style.width = (lerp(95, 33, k) * UI).toFixed(2) + 'px';
    themeStrip.style.transform = `translate3d(${(-92 * k * UI).toFixed(2)}px,0,0)`;
  }

  // 卡片 = 入场偏移（fx,fy × 剩余进度）+ 鼠标视差（按层强度）+ 缩放
  function renderCards(co, cm, outScale = 1) {
    const sc = lerp(TL.cardsMove.scaleFrom, 1, cm) * outScale;
    for (const { el, d } of cardEls) {
      el.style.opacity = co.toFixed(3);
      if (co <= 0) { el.style.transform = 'none'; continue; }
      const x = (d.fx * (1 - cm) + par.x * d.px) * UC;
      const y = (d.fy * (1 - cm) + par.y * d.px * PARALLAX.yRatio) * UC;
      el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${sc.toFixed(4)})`;
    }
  }

  function renderForward(t) {
    // ① 首屏退出
    const s = val(t, TL.titleScale);
    heroBlock.style.transform = `translate(-50%,-50%) scale(${s.toFixed(4)})`;
    heroBlock.style.opacity = val(t, TL.titleOpacity).toFixed(3);
    const sh = val(t, TL.scrollHint);
    scrollHint.style.opacity = sh.toFixed(3);
    scrollHint.style.visibility = sh <= 0.001 ? 'hidden' : 'visible';
    setTheme(prog(t, TL.themeMorph));
    const lp = prog(t, TL.logo);
    logo.style.opacity = lp.toFixed(3);
    logo.style.filter = lp >= 1 ? 'none' : `blur(${((1 - lp) * TL.logo.blur).toFixed(2)}px)`;
    tunnel.opacity = 1 - prog(t, TL.tunnelFade);

    // ② 第二屏进入
    renderCards(prog(t, TL.cardsOpacity), prog(t, TL.cardsMove));
    s2Title.style.opacity = prog(t, TL.headOpacity).toFixed(3);
    s2Title.style.transform = `translate3d(0,${(TL.headMove.y * (1 - prog(t, TL.headMove)) * U).toFixed(2)}px,0)`;
    s2Tag.style.opacity = prog(t, TL.tagOpacity).toFixed(3);
    s2Tag.style.transform = `translate3d(0,${(TL.tagMove.y * (1 - prog(t, TL.tagMove)) * U).toFixed(2)}px,0)`;
    if (!s2WordsOn && t >= TL.tagMove.delay) {
      s2WordsOn = true;
      s2Words.reset(0.9 - (t - TL.tagMove.delay));   // 视频：副标题出现 0.9s 后第一次换词
    }
  }

  // 返回首屏（视频未包含，按正向节奏对称设计）
  const BACK = { end: 1.3 };
  function renderBackward(t) {
    const out = Ease.p2in(clamp01(t / 0.4));
    renderCards(1 - out, 1, lerp(1, 0.9, out));
    const to = Ease.p2in(clamp01(t / 0.35));
    s2Title.style.opacity = (1 - to).toFixed(3);
    s2Title.style.transform = `translate3d(0,${(-12 * to * U).toFixed(2)}px,0)`;
    s2Tag.style.opacity = (1 - to).toFixed(3);
    s2Tag.style.transform = `translate3d(0,${(-12 * to * U).toFixed(2)}px,0)`;
    logo.style.opacity = (1 - Ease.p2in(clamp01((t - 0.05) / 0.25))).toFixed(3);
    setTheme(1 - Ease.p3inOut(clamp01((t - 0.15) / 0.6)));
    tunnel.opacity = Ease.p2out(clamp01((t - 0.35) / 0.9));
    const hp = clamp01((t - 0.4) / 0.8);
    heroBlock.style.transform = `translate(-50%,-50%) scale(${lerp(0.6, 1, Ease.p3out(hp)).toFixed(4)})`;
    heroBlock.style.opacity = Ease.p2out(clamp01((t - 0.4) / 0.6)).toFixed(3);
    const sh = Ease.p2out(clamp01((t - 0.8) / 0.5));
    scrollHint.style.opacity = sh.toFixed(3);
    scrollHint.style.visibility = sh <= 0.001 ? 'hidden' : 'visible';
  }

  function renderIntro(t) {
    tunnel.opacity = Ease.p2out(clamp01(t / 1.2));
    const p = Ease.p3out(clamp01((t - 0.15) / 1.0));
    heroBlock.style.transform = `translate(-50%,-50%) scale(${lerp(0.94, 1, p).toFixed(4)})`;
    heroBlock.style.opacity = Ease.p2out(clamp01((t - 0.15) / 0.9)).toFixed(3);
    const sh = Ease.p2out(clamp01((t - 0.6) / 0.6));
    scrollHint.style.opacity = sh.toFixed(3);
  }

  function goForward() {
    if (mode !== 'hero') return;
    mode = 'forward'; tMode = 0;
    app.classList.remove('is-hero');
    tunnel.frozen = false;
  }
  function goBack() {
    if (mode !== 'section') return;
    resetStory();
    cardEls.forEach(({ el }) => { el.style.visibility = 'visible'; });
    mode = 'backward'; tMode = 0;
    tunnel.frozen = false;
    tunnel.opacity = 0;
  }
  function replay() {
    mode = 'hero'; tMode = 0;
    setHeroRest();
    heroWords.reset();
    app.classList.add('is-hero');
    goForward();
  }
  function jumpHero() {
    mode = 'hero'; tMode = 0;
    setHeroRest();
    app.classList.add('is-hero');
  }

  /* ======================= 7b. 滚动叙事（第二屏之后） ======================= */
  // 滚动单位 S：由源视频滚动条换算（1388×720 画面）。常规文档流段落每 1 S 上移 0.7px。
  // 关键帧里的坐标均为 1388×720 参考坐标（舞台坐标），S 为对应的滚动位置。
  const FLOW_K = 0.7;
  const S_END = 17449;
  const SMOOTH_TAU = 0.16;     // Lenis 式平滑滚动：约等于每帧 lerp 0.1 @60fps

  const stageEl = $('#stage'), flowEl = $('#flow'), panelEl = $('#panel'), pgWrap = $('#pgWrap');
  const curateEl = $('#curate'), dressEl = $('#dress');
  const panelBg = $('#panelBg'), panelHead = $('#panelHead'), s5Text = $('#s5Text');
  const s2Copy = $('#s2Copy'), s3Copy = $('#s3Copy');
  const chips = [...document.querySelectorAll('.chip')];
  const ctxEl = $('#ctx'), ctxItems = [...ctxEl.children], fakeCursor = $('#fakeCursor');
  const tagEls = [...document.querySelectorAll('#tags .tag, #tags .pager')];
  const searchText = $('#searchText');
  const sbar = $('#sbar'), sbarThumb = $('#sbarThumb');
  const dragCursor = $('#dragCursor');
  const carouselEl = $('#carousel');
  const starsCanvas = $('#stars');
  const rocksEl = $('#rocks');
  const c4 = cardEls.find((c) => c.d === CARDS.c4);
  c4.el.style.zIndex = '8';

  const story = { S: 0, target: 0, lastInput: -10, clock: 0 };

  // 分段线性关键帧：pts = [[S, v], ...]，v 可为数字或数组
  function kf(S, pts) {
    if (S <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (S <= pts[i][0]) {
        const a = pts[i - 1], b = pts[i];
        const t = (S - a[0]) / (b[0] - a[0]);
        if (Array.isArray(a[1])) return a[1].map((v, j) => v + (b[1][j] - v) * t);
        return a[1] + (b[1] - a[1]) * t;
      }
    }
    return pts[pts.length - 1][1];
  }
  const smooth = (t) => { t = clamp01(t); return t * t * (3 - 2 * t); };
  const clampN = (v, a, b) => (v < a ? a : v > b ? b : v);

  // 越过滚动阈值后按时间播放、往回滚时倒放（相当于 ScrollTrigger toggleActions: play none none reverse）
  class Toggle {
    constructor(at, dur) { this.at = at; this.dur = dur; this.p = 0; }
    update(S, dt) { this.p = clamp01(this.p + ((S >= this.at ? dt : -dt) / this.dur)); }
  }
  const TG = {
    s2out: new Toggle(1250, 0.17),    // 第二屏文案快速淡出
    s3in: new Toggle(1490, 1.0),      // Save from anywhere：+86px → 0，expo.out 1s
    chips: new Toggle(2200, 0.5),     // 三个浏览器标签：间隔 0.1s，各 0.3s
    curate: new Toggle(7450, 1.0),    // Curate your inspiration：同 S3 标题入场
    tags: new Toggle(12000, 0.8),     // AI 标签依次出现：间隔 0.07s，各 0.35s
    search: new Toggle(12950, 0.95),  // 搜索框打字 "issey miyake"
  };

  /* --- ③ c4 卡片：先相对网格位置放大下移，再飞入合集面板（舞台坐标：中心 x, y, 宽度） --- */
  const C4_REL = [[2900, [0, 0, 1]], [3450, [-2, 16, 1.046]], [3725, [-2, 29, 1.06]], [4225, [-6, 49, 1.075]], [4850, [-9, 76, 1.127]], [5225, [-9, 77, 1.127]]];
  const C4_ABS = [[5225, [1077, 391, 238]], [5625, [1050, 397, 232]], [6050, [972, 423, 222]], [6350, [897, 451, 218]], [6750, [770, 501, 215]],
    [7250, [603, 565, 212]], [7475, [534, 592, 209]], [7575, [503, 604, 209]], [7675, [476.5, 613.7, 205]], [7900, [422.5, 633.7, 205]],
    [8100, [382.5, 647.7, 205]], [8250, [361, 655.4, 201]], [8350, [350, 659, 201]], [8425, [342, 662, 201]], [8600, [332.4, 663, 197]],
    [8775, [330.4, 631, 197]], [8925, [330.4, 581, 197]]];
  // 假光标（卡片内坐标，卡片原始尺寸 211×264）
  const CURSOR = [[3250, [54, 87]], [4800, [54, 87]], [5225, [88, 127]], [5625, [137, 168]], [6050, [150, 190]], [6225, [155, 197]], [6300, [156, 198]]];

  /* --- ④ 合集面板 --- */
  const PANEL_TOP = [[5800, 760], [5875, 691], [6000, 630], [6400, 581], [6950, 519], [7600, 442], [8425, 346], [8700, 315],
    [8875, 247], [9075, 187], [9475, 50], [10500, -302], [13000, -1160]];
  // 网格：列 x、行顶（相对面板顶）、高度；col1 第一张是 c4，col4 第一张是裙子图
  const PG = [
    { c: 0, top: 532, h: 270 }, { c: 0, top: 840, h: 220 },
    { c: 1, top: 206, h: 196, late: 450 }, { c: 1, top: 446, h: 214 }, { c: 1, top: 700, h: 250 },
    { c: 2, top: 217, h: 245 }, { c: 2, top: 502, h: 262 }, { c: 2, top: 806, h: 214 },
    { c: 3, top: 578, h: 238 }, { c: 3, top: 858, h: 222 },
  ];
  const PG_X = [231, 474, 717, 954], PG_W = [196, 197, 196, 197];
  const pgEls = PG.map((g) => {
    const el = document.createElement('div');
    el.className = 'pg';
    el.style.left = (PG_X[g.c] - 141) + 'px';
    el.style.top = g.top + 'px';
    el.style.width = PG_W[g.c] + 'px';
    el.style.height = g.h + 'px';
    pgWrap.appendChild(el);
    return { el, g };
  });
  // 网格图片入场：全尺寸，从面板下方滑入，相对面板的额外下移量随滚动收敛到 0
  const gridEnterY = (S) => kf(S, [[7500, 90], [7675, 63], [7975, 38], [8250, 30], [9000, 0]]);
  const gridDim = (S) => kf(S, [[9450, 1], [10000, 0.4], [10800, 0.2], [11600, 0]]);

  /* --- ④→⑤ 裙子图：随网格 → 脱离放大 → 落入 Magic tagging 左侧图位（舞台坐标：中心 x, y, 宽度） --- */
  const DRESS = [[9300, [1051, 494, 195]], [9400, [1044, 474, 199]], [9525, [1032, 452, 203]], [9625, [1018, 438, 203]], [9725, [1003, 427, 207]],
    [9825, [985, 420, 211]], [9950, [961, 416, 215]], [10050, [940, 416, 220]], [10150, [918, 418, 224]], [10325, [876, 428, 233]],
    [10775, [766, 468, 253]], [11000, [692, 490, 274]], [11100, [663, 497, 279]], [11475, [576, 512, 296]], [11700, [532, 504, 308]], [11850, [510, 488, 308]]];
  const DRESS_SLOT = { x: 469.5, y: 8799 + 245.5, w: 323 };   // 文档流坐标

  /* --- ⑦ 轮播 --- */
  const CAROUSEL = [
    { t: 'Film Diary', b: '@joannahalpin', top: 270 }, { t: 'Excerpts', b: '@mathilde', top: 334 }, { t: 'Exø', b: '@losingmyego', top: 286 },
    { t: 'Just Like Flowers', b: '@sabini', top: 250 }, { t: 'Design', b: '@alexisfoucault', top: 310 }, { t: '', b: '@ryanbelk', top: 269 },
    { t: 'Editorial', b: '@krystynapy', top: 339 }, { t: 'Planetary Files', b: '@mel', top: 285 },
  ];
  const CAR_STEP = 271, CAR_X0 = 310, CAR_LEN = CAROUSEL.length * CAR_STEP;
  const carousel = { off: 0, vel: 0, drag: null, hover: false };
  const carEls = CAROUSEL.map((c) => {
    const el = document.createElement('div');
    el.className = 'cc';
    el.style.top = (c.top - 212.5) + 'px';
    el.innerHTML = `<span class="ph"></span>${c.t ? `<p class="cc-t">${c.t}</p>` : ''}<p class="cc-b">By ${c.b} <i class="verified"></i></p>`;
    carouselEl.appendChild(el);
    return el;
  });

  /* --- ⑨ 石头（用占位色块代替 3D 石头） --- */
  const ROCKS = [[437, 402, 110, 85], [663, 352, 80, 75], [890, 385, 85, 80], [410, 505, 135, 115], [1000, 475, 95, 95], [757, 568, 125, 110], [300, 330, 58, 52], [1120, 360, 64, 56]];
  const rockEls = ROCKS.map(([x, y, w, h], i) => {
    const r = mulberry32(900 + i);
    const el = document.createElement('div');
    el.className = 'rock';
    const n = 11, pts = [];
    for (let j = 0; j < n; j++) {
      const a = (j / n) * Math.PI * 2 + (r() - 0.5) * 0.35;
      const rr = 0.38 + r() * 0.12;
      pts.push(`${(50 + Math.cos(a) * rr * 100).toFixed(1)}% ${(50 + Math.sin(a) * rr * 100).toFixed(1)}%`);
    }
    el.style.cssText = `left:${x - w / 2}px;top:${y - 228 - h / 2}px;width:${w}px;height:${h}px;clip-path:polygon(${pts.join(',')})`;
    rocksEl.appendChild(el);
    return { el, spin: (r() - 0.5) * 16, bob: 3 + r() * 5, ph: r() * 6.28, par: (r() - 0.3) * 0.25 };
  });

  /* --- ⑦ 星点（Canvas） --- */
  const stars = (() => {
    const r = mulberry32(77);
    const pts = [];
    for (let i = 0; i < 520; i++) {
      // 沿一条从左上到右侧的弧带分布，靠近标题处更密
      const u = r();
      const bx = 180 + u * 1050, by = 150 + Math.sin(u * 3.0 + 0.3) * 120 - u * 40;
      const g = () => (r() + r() + r() - 1.5);
      pts.push({ x: bx + g() * 160, y: by + g() * 150, s: r() < 0.12 ? 1.6 : 0.9 + r() * 0.5, a: 0.25 + r() * 0.6, tw: r() * 6.28, sp: 0.6 + r() * 1.6 });
    }
    return pts;
  })();
  const starCtx = starsCanvas.getContext('2d');
  function drawStars(time) {
    starCtx.clearRect(0, 0, 1388, 760);
    for (const p of stars) {
      const a = p.a * (0.65 + 0.35 * Math.sin(time * p.sp + p.tw));
      starCtx.fillStyle = `rgba(235,235,230,${a.toFixed(3)})`;
      starCtx.fillRect(p.x, p.y, p.s, p.s);
    }
  }

  function stageToScreen(x, y) { return [W / 2 + (x - 694) * US, H / 2 + (y - 360) * US]; }

  function resetStory() {
    story.S = story.target = 0;
    Object.values(TG).forEach((t) => { t.p = 0; });
    stageEl.style.visibility = 'hidden';
    flowEl.style.visibility = 'hidden';
    s2Copy.style.transform = '';
    s2Copy.style.opacity = '';
    s3Copy.style.opacity = '0';
    chips.forEach((c) => { c.style.opacity = '0'; });
    ctxEl.style.opacity = '0';
    fakeCursor.style.opacity = '0';
    sbar.classList.remove('is-on');
  }

  function updateStory(dt) {
    story.clock += dt;
    const k = 1 - Math.exp(-dt / SMOOTH_TAU);
    story.S += (story.target - story.S) * k;
    if (Math.abs(story.target - story.S) < 0.05) story.S = story.target;
    for (const t of Object.values(TG)) t.update(story.S, dt);
    // 轮播惯性
    if (!carousel.drag) {
      carousel.off += carousel.vel * dt;
      carousel.vel *= Math.exp(-dt / 0.35);
      if (Math.abs(carousel.vel) < 2) carousel.vel = 0;
    }
  }

  function renderStory() {
    const S = story.S;

    /* ② 第二屏文案：随滚动上移变淡，越过阈值快速淡出 */
    const d2 = clampN(S - 425, 0, 825);
    const e2 = TG.s2out.p;
    const y2 = -0.103 * d2 - 30 * Ease.p2in(e2);
    s2Copy.style.transform = `translate(-50%,-50%) translate3d(0,${(y2 * U).toFixed(2)}px,0)`;
    s2Copy.style.opacity = ((1 - 0.52 * clamp01((S - 425) / 783)) * (1 - e2)).toFixed(3);

    /* ③ Save from anywhere */
    const e3 = Ease.expoOut(TG.s3in.p);
    const out3 = clamp01((S - 5150) / 650);
    s3Copy.style.opacity = (e3 * (1 - out3)).toFixed(3);
    s3Copy.style.transform = `translate(-50%,-50%) translate3d(0,${((86 * (1 - e3) - 0.36 * Math.max(0, S - 5150)) * U).toFixed(2)}px,0)`;
    const ct = TG.chips.p * TG.chips.dur;
    chips.forEach((c, i) => { c.style.opacity = Ease.p2out(clamp01((ct - i * 0.1) / 0.3)).toFixed(3); });

    /* ②③ 卡片网格：整体缓慢上移 72px；选中 c4 后其余变暗；之后快速上移离场 */
    const drift = -72 * clamp01((S - 450) / 2500);
    const dim = clamp01(1 - (S - 2900) / 2850);
    const exitY = -0.37 * Math.max(0, S - 5150);
    for (const { el, d } of cardEls) {
      if (d === CARDS.c4) continue;
      const x = par.x * d.px * UC;
      const y = (par.y * d.px * PARALLAX.yRatio + drift + exitY) * UC;
      el.style.opacity = dim.toFixed(3);
      el.style.visibility = dim <= 0.001 ? 'hidden' : 'visible';
      if (dim > 0.001) el.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0)`;
    }
    renderC4(S, drift);

    /* ④ 合集面板 / Curate 标题 */
    const showStage = S > 5600;
    stageEl.style.visibility = showStage ? 'visible' : 'hidden';
    if (showStage) {
      const P = kf(S, PANEL_TOP);
      const pOp = kf(S, [[5780, 0], [5880, 1], [9800, 1], [10600, 0]]);
      const gd = gridDim(S);
      panelEl.style.transform = `translate3d(0,${P.toFixed(2)}px,0)`;
      panelEl.style.visibility = pOp <= 0.001 && gd <= 0.001 ? 'hidden' : 'visible';
      panelBg.style.opacity = pOp.toFixed(3);
      panelHead.style.opacity = pOp.toFixed(3);
      const ge = gridEnterY(S);
      for (const { el, g } of pgEls) {
        const extra = (g.c === 1 || g.c === 2) ? -0.035 * Math.max(0, S - 9000) : 0;
        const o = g.late ? gridDim(S - g.late) : gd;      // 视频中各图分批变暗
        el.style.opacity = o.toFixed(3);
        el.style.transform = `translate3d(0,${(ge + extra).toFixed(2)}px,0)`;
      }
      const ec = Ease.expoOut(TG.curate.p);
      curateEl.style.opacity = ec.toFixed(3);
      curateEl.style.transform = `translate3d(0,${(86 * (1 - ec) - 0.247 * Math.max(0, S - 8400)).toFixed(2)}px,0)`;
      renderDress(S, P);
    }

    /* ⑤–⑩ 文档流 */
    const showFlow = S > 11100;
    flowEl.style.visibility = showFlow ? 'visible' : 'hidden';
    if (showFlow) {
      flowEl.style.transform = `translate3d(0,${(-FLOW_K * S).toFixed(2)}px,0)`;
      renderFlow(S);
    }

    // 自定义滚动条
    const on = story.clock - story.lastInput < 1.0 || Math.abs(story.target - story.S) > 1;
    sbar.classList.toggle('is-on', on);
    sbarThumb.style.transform = `translate3d(0,${((H - 8 - 30) * clamp01(S / S_END)).toFixed(1)}px,0)`;
  }

  function renderC4(S, drift) {
    const d = CARDS.c4;
    const el = c4.el;
    const lx = W / 2 + (d.x + d.w / 2 - 694) * UX;           // CSS 布局中心
    const ly = H / 2 + (d.y + d.h / 2 - 360) * UY;
    const rel = kf(S, C4_REL);
    const rx = lx + (par.x * d.px + rel[0]) * UC;
    const ry = ly + (par.y * d.px * PARALLAX.yRatio + drift + rel[1]) * UC;
    const rs = rel[2] * d.w * UC;                              // 屏幕宽度
    let X = rx, Y = ry, Wd = rs;
    if (S > 5225) {
      let a;
      if (S <= 8925) a = kf(S, C4_ABS);
      else a = [330.4, 581 - 0.33 * (S - 8925), 197];
      const [ax, ay] = stageToScreen(a[0], a[1]);
      const w = smooth((S - 5225) / 400);
      X = lerp(rx, ax, w); Y = lerp(ry, ay, w); Wd = lerp(rs, a[2] * US, w);
    }
    const op = S < 10200 ? 1 : gridDim(S - 700);
    el.style.opacity = op.toFixed(3);
    el.style.visibility = op <= 0.001 ? 'hidden' : 'visible';
    el.style.transform = `translate3d(${(X - lx).toFixed(2)}px,${(Y - ly).toFixed(2)}px,0) scale(${(Wd / (d.w * UC)).toFixed(4)})`;

    // 右键菜单：自上而下展开；光标逐项下移到 Save To Cosmos 并点击
    const mp = clamp01((S - 3900) / 550);
    const mo = kf(S, [[3900, 0], [4000, 1], [6450, 1], [6800, 0]]);
    ctxEl.style.opacity = mo.toFixed(3);
    ctxEl.style.clipPath = `inset(0 0 ${((1 - mp) * 100).toFixed(2)}% 0 round ${(8 * UC).toFixed(1)}px)`;
    const cp = kf(S, CURSOR);
    const co = kf(S, [[3250, 0], [3600, 1], [6450, 1], [6800, 0]]);
    const click = S > 6300 && S < 6450 ? 1 - 0.3 * Math.sin(Math.PI * (S - 6300) / 150) : 1;
    fakeCursor.style.opacity = co.toFixed(3);
    fakeCursor.style.transform = `translate3d(${(cp[0] * UC).toFixed(2)}px,${(cp[1] * UC).toFixed(2)}px,0) scale(${click.toFixed(3)})`;
    const hi = S > 4800 ? Math.floor((cp[1] - 97) / 29) : -1;
    ctxItems.forEach((it, i) => it.classList.toggle('is-hover', i === hi && mo > 0.5));
  }

  function renderDress(S, P) {
    // 网格中的位置（col4 第一张）
    let x = 954 + 98.5, y = P + 237 + 150 + gridEnterY(S), w = 197;
    let op = S > 7400 ? 1 : 0;
    if (S > 9200) {
      const a = kf(S, DRESS);
      const t = smooth((S - 9200) / 300);
      x = lerp(x, a[0], t); y = lerp(y, a[1], t); w = lerp(w, a[2], t);
      op = 1;
    }
    if (S > 11850) {
      const t = smooth((S - 11850) / 500);
      x = lerp(x, DRESS_SLOT.x, t); y = lerp(y, DRESS_SLOT.y - FLOW_K * S, t); w = lerp(w, DRESS_SLOT.w, t);
    }
    const s = w / 197;
    dressEl.style.opacity = op.toFixed(3);
    dressEl.style.visibility = op <= 0.001 || y < -400 ? 'hidden' : 'visible';
    dressEl.style.transform = `translate3d(${(x - 98.5 * s).toFixed(2)}px,${(y - 150 * s).toFixed(2)}px,0) scale(${s.toFixed(4)})`;
  }

  const TAG_ORDER = [3, 4, 5, 6, 2, 1, 0];   // fashion → fashion design → dress → 分页点 → movement → 70s fashion → issey miyake
  const SEARCH_WORD = 'issey miyake';
  function renderFlow(S) {
    s5Text.style.opacity = kf(S, [[11900, 0], [12250, 1]]).toFixed(3);
    const tt = TG.tags.p * TG.tags.dur;
    TAG_ORDER.forEach((idx, n) => {
      const p = clamp01((tt - n * 0.07) / 0.35);
      const el = tagEls[idx];
      el.style.opacity = Ease.p2out(p).toFixed(3);
      el.style.transform = `scale(${lerp(0.8, 1, Ease.p3out(p)).toFixed(4)})`;
    });
    const chars = Math.round(TG.search.p * SEARCH_WORD.length);
    if (searchText.textContent.length !== chars) searchText.textContent = SEARCH_WORD.slice(0, chars);

    // Resurface 段图片比文字移动得慢（视差，实测约 0.15px / S）
    const parY = 0.15 * Math.max(0, S - 13625);
    document.querySelectorAll('.flow .par').forEach((el) => { el.style.transform = `translate3d(0,${parY.toFixed(2)}px,0)`; });

    // ⑦ 星点 + 轮播
    const yStars = 10260 - FLOW_K * S;
    if (yStars > -800 && yStars < 760) drawStars(story.clock);
    const yCar = 10520 - FLOW_K * S;
    if (yCar > -400 && yCar < 760) {
      carEls.forEach((el, i) => {
        let x = CAR_X0 + i * CAR_STEP + carousel.off;
        x = ((x - (CAR_X0 - 3 * CAR_STEP)) % CAR_LEN + CAR_LEN) % CAR_LEN + (CAR_X0 - 3 * CAR_STEP);
        const dx = Math.abs(x + 101.5 - 694);
        const s = clamp01((519 - dx) / 157);          // 实测：离中心 362px 内全尺寸，519px 处缩为 0
        el.style.transform = `translate3d(${x.toFixed(2)}px,0,0) scale(${s.toFixed(4)})`;
        el.style.visibility = s <= 0.001 ? 'hidden' : 'visible';
      });
    }

    // ⑨ 石头：缓慢自转 + 轻微浮动 + 视差
    const yRocks = 12043 - FLOW_K * S;
    if (yRocks > -600 && yRocks < 1100) {
      rockEls.forEach((r) => {
        const t = story.clock;
        const py = Math.sin(t * 0.7 + r.ph) * r.bob - r.par * FLOW_K * (S - 16850);
        r.el.style.transform = `translate3d(0,${py.toFixed(2)}px,0) rotate(${(r.spin * t).toFixed(2)}deg)`;
      });
    }
  }

  /* ======================= 8. 主循环 ======================= */

  let timeScale = 1;
  let last = performance.now();

  function step(dt) {
    tMode += dt;
    // 隧道推进
    if (mode === 'forward') {
      if (tunnel.opacity > 0.001 || tMode < TL.tunnelFade.delay) {
        advanceTunnel(dt, reduceMotion ? 1 : speedMul(tMode), reduceMotion ? 1 : spinMul(tMode));
      }
    } else if (mode !== 'section') {
      advanceTunnel(dt, 1, 1);
    }

    if (mode === 'intro') {
      renderIntro(tMode);
      if (tMode >= 1.2) { mode = 'hero'; tMode = 0; }
    } else if (mode === 'forward') {
      renderForward(tMode);
      if (tMode >= TL.end) { renderForward(TL.end); mode = 'section'; tMode = 0; }
    } else if (mode === 'backward') {
      renderBackward(tMode);
      if (tMode >= BACK.end) { jumpHero(); }
    }

    if (mode === 'hero' || mode === 'intro' || mode === 'backward') heroWords.update(dt);
    if (s2WordsOn && (mode === 'forward' || mode === 'section')) s2Words.update(dt);

    // 第二屏鼠标视差：以屏幕中心为原点的归一化鼠标位置，缓动跟随（始终计算，卡片出现时已就位）
    const tx = mouse.has ? mouse.x / W - 0.5 : 0;
    const ty = mouse.has ? mouse.y / H - 0.5 : 0;
    const kp = 1 - Math.exp(-dt / PARALLAX.tau);
    par.x += (tx - par.x) * kp;
    par.y += (ty - par.y) * kp;
    if (mode === 'section') { updateStory(dt); renderStory(); }

    // 光标跟随点
    if (mouse.has) {
      const kd = 1 - Math.exp(-dt / 0.1);
      dotPos.x += (mouse.x - dotPos.x) * kd;
      dotPos.y += (mouse.y - dotPos.y) * kd;
      dot.style.transform = `translate3d(${dotPos.x.toFixed(1)}px,${dotPos.y.toFixed(1)}px,0)`;
    }

    renderTunnel();
    if (!dbg.hidden) renderDebug();
  }

  function loop(now) {
    const raw = Math.min((now - last) / 1000, 0.1);
    last = now;
    if (!captureMode) step(raw * timeScale);
    requestAnimationFrame(loop);
  }

  /* ======================= 9. 输入 ======================= */

  // 滚轮：一次手势只触发一次（防止触控板惯性连续触发）
  let wheelAcc = 0, lastWheel = 0, gestureUsed = false, gestureAtTop = true;
  window.addEventListener('wheel', (e) => {
    if (e.target.closest && e.target.closest('.debug')) return;
    e.preventDefault();
    const now = performance.now();
    const newGesture = now - lastWheel > 220;
    if (newGesture) { gestureUsed = false; wheelAcc = 0; }
    lastWheel = now;
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? H : 1);
    if (newGesture) gestureAtTop = story.target <= 0.5;
    if (mode === 'section') {
      // 第二屏之后：平滑虚拟滚动；只有在顶部开始的上滚手势才返回首屏
      if (dy < 0 && gestureAtTop && story.target <= 0.5) {
        if (!gestureUsed) { wheelAcc += dy; if (wheelAcc < -6) { gestureUsed = true; goBack(); } }
        return;
      }
      scrollBy(dy);
      return;
    }
    if (gestureUsed) return;
    wheelAcc += dy;
    if (wheelAcc > 6 && mode === 'hero') { gestureUsed = true; goForward(); }
  }, { passive: false });
  function scrollBy(px) {
    story.target = clampN(story.target + px / (FLOW_K * US), 0, S_END);
    story.lastInput = story.clock;
  }

  let touchY = null, touchLast = 0, touchT = 0, touchV = 0, touchAtTop = false;
  app.addEventListener('touchstart', (e) => {
    if (carousel.drag) return;
    touchY = touchLast = e.touches[0].clientY; touchT = performance.now(); touchV = 0;
    touchAtTop = story.target <= 0.5;
  }, { passive: true });
  app.addEventListener('touchmove', (e) => {
    if (touchY === null || carousel.drag) return;
    if (!(e.target.closest && e.target.closest('.debug'))) e.preventDefault();
    const y = e.touches[0].clientY;
    const dy = y - touchY;
    if (mode === 'hero') { if (dy < -35) { touchY = null; goForward(); } return; }
    if (mode !== 'section') return;
    if (touchAtTop && dy > 45) { touchY = null; goBack(); return; }
    const now = performance.now();
    const step = touchLast - y;                   // 手指上移 = 向下滚动
    touchV = step / Math.max(1, now - touchT);    // px/ms
    touchLast = y; touchT = now;
    scrollBy(step);
  }, { passive: false });
  app.addEventListener('touchend', () => {
    if (mode === 'section' && touchY !== null) scrollBy(touchV * 320);   // 松手惯性
    touchY = null;
  });

  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const k = e.key;
    if (mode === 'section') {
      const page = H * 0.85;
      const map = { ArrowDown: 100, ArrowUp: -100, PageDown: page, PageUp: -page, ' ': e.shiftKey ? -page : page };
      if (k in map) {
        e.preventDefault();
        if (map[k] < 0 && story.target <= 0.5) goBack(); else scrollBy(map[k]);
        return;
      }
      if (k === 'Home') { e.preventDefault(); story.target = 0; story.lastInput = story.clock; return; }
      if (k === 'End') { e.preventDefault(); story.target = S_END; story.lastInput = story.clock; return; }
    }
    if (k === 'ArrowDown' || k === 'PageDown' || k === ' ') { e.preventDefault(); goForward(); }
    else if (k === 'd' || k === 'D') { toggleDebug(); }
    else if (k === 'r' || k === 'R') { replay(); }
  });

  scrollHint.addEventListener('click', goForward);
  $('#cookieAccept').addEventListener('click', () => cookie.classList.add('is-gone'));
  document.querySelectorAll('a[href="#"]').forEach((a) => a.addEventListener('click', (e) => e.preventDefault()));

  window.addEventListener('pointermove', (e) => {
    if (captureMode || (e.pointerType && e.pointerType !== 'mouse')) return;
    mouse.x = e.clientX; mouse.y = e.clientY;
    if (!mouse.has) { mouse.has = true; dotPos.x = mouse.x; dotPos.y = mouse.y; dot.classList.add('is-on'); }
  });
  // ⑦ 轮播：按住拖动（带惯性），悬停时显示 ↔ 光标
  carouselEl.addEventListener('pointerdown', (e) => {
    carousel.drag = { x: e.clientX, off: carousel.off, t: performance.now(), lx: e.clientX };
    carousel.vel = 0;
    carouselEl.setPointerCapture(e.pointerId);
  });
  carouselEl.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse') {
      dragCursor.style.transform = `translate3d(${e.clientX}px,${e.clientY}px,0)`;
      dragCursor.classList.add('is-on');
    }
    const d = carousel.drag;
    if (!d) return;
    const now = performance.now();
    carousel.off = d.off + (e.clientX - d.x) / US;
    const v = ((e.clientX - d.lx) / US) / Math.max(0.001, (now - d.t) / 1000);
    carousel.vel = lerp(carousel.vel, v, 0.5);
    d.lx = e.clientX; d.t = now;
  });
  const endDrag = () => { carousel.drag = null; };
  carouselEl.addEventListener('pointerup', endDrag);
  carouselEl.addEventListener('pointercancel', endDrag);
  carouselEl.addEventListener('pointerleave', () => dragCursor.classList.remove('is-on'));
  document.addEventListener('pointerleave', () => dot.classList.remove('is-on'));
  document.addEventListener('pointerenter', () => { if (mouse.has) dot.classList.add('is-on'); });

  /* ======================= 10. 调试面板 ======================= */

  const dbgState = $('#dbgState'), dbgT = $('#dbgT'), dbgF = $('#dbgF'), dbgS = $('#dbgS');
  const MODE_LABEL = { intro: '载入', hero: '首屏', forward: '过渡中', section: '第二屏', backward: '返回中' };
  function renderDebug() {
    dbgState.textContent = MODE_LABEL[mode];
    const t = mode === 'forward' || mode === 'backward' ? tMode : 0;
    dbgT.textContent = t.toFixed(3);
    dbgF.textContent = Math.round(t * 30);
    dbgS.textContent = Math.round(story.S);
  }
  function toggleDebug(force) {
    dbg.hidden = typeof force === 'boolean' ? !force : !dbg.hidden;
    if (!dbg.hidden) renderDebug();
  }
  $('#dbgSpeed').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    timeScale = parseFloat(b.dataset.speed);
    $('#dbgSpeed').querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === b));
  });
  $('#dbgReplay').addEventListener('click', replay);
  $('#dbgBack').addEventListener('click', () => { if (mode === 'section') goBack(); else jumpHero(); });
  if (location.hash === '#debug') toggleDebug(true);
  window.addEventListener('hashchange', () => toggleDebug(location.hash === '#debug'));

  /* ======================= 11. 启动 ======================= */

  window.addEventListener('resize', resize);
  resize();
  setHeroRest();
  heroBlock.style.opacity = '0';
  scrollHint.style.opacity = '0';
  tunnel.opacity = 0;
  heroWords.reset();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => cyclers.forEach((c) => c.refit()));

  // 逐帧采样接口（?capture=1 时由外部驱动时间）
  window.__cosmos = {
    step: (dt) => step(dt),
    trigger: goForward,
    back: goBack,
    replay,
    skipIntro: () => { mode = 'hero'; tMode = 0; setHeroRest(); },
    mouse: (x, y) => { mouse.x = x; mouse.y = y; mouse.has = true; par.x = x / W - 0.5; par.y = y / H - 0.5; },
    get mode() { return mode; },
    setScroll: (v) => { story.S = story.target = v; },
    get S() { return story.S; },
    carousel: (v) => { carousel.off = v; carousel.vel = 0; },
  };

  requestAnimationFrame((now) => { last = now; requestAnimationFrame(loop); });
})();
