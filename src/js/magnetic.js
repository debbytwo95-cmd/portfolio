// 磁吸按钮：鼠标靠近时按钮被吸过去、里面的文字多跟一点，移开后弹回；按下缩小，松开回弹并散出一圈轮廓涟漪。
// 弹簧参数和算法来自 Magnetic Button 组件（radius 130 / strength 32 / stiffness 170 / damping 13），
// 改成了页面里任意位置的按钮都能用：吸附范围按按钮自身大小计算，触屏只保留按压和点击。
(() => {
  'use strict';
  const config = { strength: 32, stiffness: 170, damping: 13, reach: 50 };
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const magnets = [];
  let pointer = null, frameId = 0, last = 0;

  function mount(target, hitArea = target) {
    if (getComputedStyle(target).position === 'static') target.style.position = 'relative';
    const label = document.createElement('span');
    label.className = 'mag-label';
    label.append(...target.childNodes);
    const ripple = document.createElement('span');
    ripple.className = 'mag-ripple';
    ripple.setAttribute('aria-hidden', 'true');
    target.append(label, ripple);
    // 0/1: 按钮位移，2/3: 文字位移，4: 缩放
    const magnet = { target, label, ripple, pressed: false, springs: [0, 0, 0, 0, 1].map((x) => ({ x, v: 0, t: x })) };
    const press = () => { magnet.pressed = true; schedule(); };
    const release = () => {
      if (magnet.pressed && !reduced.matches) magnet.springs[4].v = 3;
      magnet.pressed = false;
      schedule();
    };
    hitArea.addEventListener('pointerdown', press);
    hitArea.addEventListener('pointerup', release);
    hitArea.addEventListener('pointercancel', () => { magnet.pressed = false; schedule(); });
    hitArea.addEventListener('pointerleave', release);
    hitArea.addEventListener('keydown', (event) => { if ([' ', 'Enter'].includes(event.key) && !event.repeat) press(); });
    hitArea.addEventListener('keyup', (event) => { if ([' ', 'Enter'].includes(event.key)) release(); });
    hitArea.addEventListener('blur', release);
    hitArea.addEventListener('click', () => {
      if (!reduced.matches) magnet.springs[4].v = 3;
      ripple.classList.remove('is-popping');
      void ripple.offsetWidth;
      ripple.classList.add('is-popping');
      schedule();
    });
    magnets.push(magnet);
  }

  function paint(magnet) {
    const [x, y, lx, ly, scale] = magnet.springs.map((spring) => spring.x);
    const moved = x || y || scale !== 1;
    magnet.target.style.transform = moved ? `translate(${x}px,${y}px) scale(${scale})` : '';
    magnet.label.style.transform = lx || ly ? `translate(${lx}px,${ly}px)` : '';
  }

  function schedule() {
    if (frameId) return;
    last = performance.now();
    frameId = requestAnimationFrame(frame);
  }

  function frame(now) {
    frameId = 0;
    const dt = Math.min((now - last) / 1000, 1 / 30);
    last = now;
    const strength = config.strength / 100 * (reduced.matches ? .12 : 1);
    let moving = false;
    for (const magnet of magnets) {
      const { springs, target } = magnet;
      let pull = 0, dx = 0, dy = 0;
      if (pointer && fine.matches && target.offsetParent) {
        const rect = target.getBoundingClientRect();
        // 去掉当前位移，按按钮的静止位置计算距离（缩放以中心为原点，不影响中心）。
        dx = pointer.x - (rect.left + rect.width / 2 - springs[0].x);
        dy = pointer.y - (rect.top + rect.height / 2 - springs[1].x);
        const radius = Math.max(rect.width, rect.height) / springs[4].x / 2 + config.reach;
        const distance = Math.hypot(dx, dy);
        if (distance < radius) pull = 1 - distance / radius * .35;
      }
      const targets = [
        dx * strength * pull,
        dy * strength * .38 / .32 * pull,
        dx * strength * .14 / .32 * pull,
        dy * strength * .18 / .32 * pull,
        magnet.pressed ? (reduced.matches ? .99 : .94) : 1 + (reduced.matches ? 0 : .06 * pull),
      ];
      springs.forEach((spring, index) => {
        spring.t = targets[index];
        const k = index === 4 ? 400 : config.stiffness * (index > 1 ? 220 / 170 : 1);
        let c = index === 4 ? 18 : config.damping * (index > 1 ? 15 / 13 : 1);
        if (reduced.matches) c = Math.max(c, 2 * Math.sqrt(k));
        for (let n = 0; n < 4; n++) {
          spring.v += (-k * (spring.x - spring.t) - c * spring.v) * dt / 4;
          spring.x += spring.v * dt / 4;
        }
        if (Math.abs(spring.x - spring.t) < .001 && Math.abs(spring.v) < .001) { spring.x = spring.t; spring.v = 0; }
        if (spring.x !== spring.t || spring.v) moving = true;
      });
      paint(magnet);
    }
    if (moving) frameId = requestAnimationFrame(frame);
  }

  function settle() {
    pointer = null;
    for (const magnet of magnets) magnet.pressed = false;
    schedule();
  }

  document.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'touch') return;
    pointer = { x: event.clientX, y: event.clientY };
    schedule();
  }, { passive: true });
  document.documentElement.addEventListener('pointerleave', settle);
  window.addEventListener('blur', settle);
  window.addEventListener('scroll', () => { if (pointer) schedule(); }, { passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) settle(); });
  reduced.addEventListener('change', settle);

  document.querySelectorAll('.contact-nav, .cta, .round').forEach((button) => mount(button));
  const scrollLink = document.querySelector('.scroll-link');
  mount(scrollLink.querySelector('b'), scrollLink);
  window.magneticButtons = { magnets, config };
})();
