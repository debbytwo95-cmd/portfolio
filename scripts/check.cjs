// 自动检查：用无界面 Chrome 打开 dist/，验证字体、布局、动效时间轴和交互。
// 运行：npm run check（先 npm run build）。Chrome 的启动方式见 chrome.cjs。
const assert = require('node:assert/strict');
const { setTimeout: delay } = require('node:timers/promises');
const { start } = require('./serve.cjs');
const { openChrome } = require('./chrome.cjs');

(async () => {
  const { server, url } = await start(undefined, 0); // 0 = 任选空闲端口，可与 npm run preview 同时运行
  let browser;
  try {
    browser = await openChrome();
    const { socket } = browser;
    let sequence = 0;
    const pending = new Map();
    const errors = [];
    socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.exception?.description || message.params.exceptionDetails.text);
      if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push('console.error: ' + message.params.args.map((arg) => arg.value ?? arg.description).join(' '));
      if (message.method === 'Network.responseReceived' && message.params.response.status >= 400) errors.push(message.params.response.status + ' ' + message.params.response.url);
      if (message.method === 'Network.loadingFailed' && !message.params.canceled) errors.push('failed to load: ' + message.params.errorText);
      if (!pending.has(message.id)) return;
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      socket.send(JSON.stringify({ id, method, params }));
    });
    const evaluate = async (expression) => {
      const response = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (response.exceptionDetails) throw new Error(response.exceptionDetails.exception?.description);
      return response.result.value;
    };
    const setViewport = (width, height = 844) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: width < 700 });
    const load = async () => {
      await send('Page.navigate', { url });
      for (let count = 0; count < 50 && !(await evaluate("document.readyState === 'complete' && document.querySelectorAll('.project').length > 0").catch(() => false)); count++) await delay(100);
      await evaluate('document.fonts.ready.then(() => true)');
    };
    const projectCount = () => evaluate('content.projects.length');

    await send('Runtime.enable');
    await send('Page.enable');
    await send('Network.enable');
    await send('DOM.enable');
    await send('CSS.enable');
    await setViewport(1440, 900);
    await load();

    // ---- 内容与字体 ----
    assert.equal(await evaluate("document.querySelectorAll('.project').length"), await projectCount());
    assert.equal(await evaluate("document.querySelectorAll('#client-rail .marquee-group:first-child .logo-tile').length"), await evaluate('content.companies.length'));
    assert.ok(await evaluate("document.querySelectorAll('.ti').length > 20"), 'tunnel images rendered');
    // 首屏图片按比例分配：竖图只进竖方块、横图只进横方块、方图只进方块；空组保持占位色。
    const tunnelAssignment = await evaluate(`(() => {
      const svg = (id) => "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' id='" + id + "'/%3E";
      const shapeOf = (src) => src.includes("id='p") ? 'portrait' : src.includes("id='l") ? 'landscape' : 'square';
      const read = () => imgs.map((image) => ({ shape: tunnelShape(image.aspect), src: image.el.style.backgroundImage }));
      assignTunnelImages({ portrait: [svg('p1'), svg('p2')], landscape: [svg('l1')], square: [svg('s1')] });
      const full = read();
      assignTunnelImages({ portrait: [svg('p1')] });
      const partial = read();
      assignTunnelImages(content.tunnelImages || []);
      return {
        matched: full.every(({ shape, src }) => shapeOf(src) === shape),
        portraitsAlternate: new Set(full.filter(({ shape }) => shape === 'portrait').map(({ src }) => src)).size === 2,
        emptyGroupsKeepPlaceholder: partial.every(({ shape, src }) => shape === 'portrait' ? src.includes("id='p1'") : src === ''),
        contentApplied: read().every(({ shape, src }) => {
          const list = Array.isArray(content.tunnelImages) ? content.tunnelImages : content.tunnelImages[shape] || [];
          return list.length ? list.some((file) => src.includes(JSON.stringify(file).slice(1, -1))) : src === '';
        }),
      };
    })()`);
    const introImages = await evaluate(`(() => {
      const all = Object.values(content.tunnelImages).flat();
      const decor = [...document.querySelectorAll('.intro-grid .tile:not(.photo)')].filter((tile) => tile.offsetWidth);
      const files = decor.map((tile) => all.find((file) => tile.style.backgroundImage.includes(JSON.stringify(file).slice(1, -1))));
      return { allFilled: files.every(Boolean), unique: new Set(files).size === files.length, photoUntouched: document.querySelector('#intro-photo').style.backgroundImage === '' };
    })()`);
    assert.deepEqual(introImages, { allFilled: true, unique: true, photoUntouched: true }, 'second screen tiles use distinct work images');
    assert.deepEqual(tunnelAssignment, { matched: true, portraitsAlternate: true, emptyGroupsKeepPlaceholder: true, contentApplied: true }, 'tunnel images assigned by shape');
    assert.equal(await evaluate("document.querySelector('#email').getAttribute('href')"), await evaluate("'mailto:' + content.email"));
    const { root } = await send('DOM.getDocument');
    for (const [selector, family] of [['.hero-hello', 'Urbanist'], ['.hero-im', 'Urbanist'], ['.header nav a', 'Inter'], ['.wordmark', 'Stack Sans Headline'], ['#intro-title', 'Urbanist']]) {
      const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector });
      const { fonts } = await send('CSS.getPlatformFontsForNode', { nodeId });
      const compact = family.replace(/ /g, '');
      assert.ok(fonts.some((font) => font.isCustomFont && font.glyphCount > 0
        && (font.familyName.startsWith(family) || font.postScriptName.startsWith(compact))), 'web font for ' + selector + ': ' + JSON.stringify(fonts));
    }
    // 首屏斜体名字和其他板块标题使用系统自带的 Times New Roman。
    for (const selector of ['.hero-introduction em', '#intro-title em', '#about-title', '#work-title', '#clients-title', '#contact-title']) {
      const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector });
      const { fonts } = await send('CSS.getPlatformFontsForNode', { nodeId });
      assert.ok(fonts.some((font) => font.familyName.includes('Times New Roman') && font.glyphCount > 0), selector + ': ' + JSON.stringify(fonts));
    }
    assert.deepEqual(await evaluate("['#about-title','#work-title','#clients-title','#contact-title'].map(s=>getComputedStyle(document.querySelector(s)).fontStyle)"), Array(4).fill('normal'));
    assert.equal(await evaluate("getComputedStyle(document.querySelector('#intro-title em')).fontStyle"), 'italic');
    const [helloSize, imSize, nameSize] = await evaluate("['.hero-hello','.hero-im','.hero-introduction em'].map(s=>parseFloat(getComputedStyle(document.querySelector(s)).fontSize))");
    assert.equal(imSize, nameSize);
    assert.ok(Math.abs(helloSize - nameSize * 134 / 144) < .01, 'hero title keeps the size ratio between lines');
    assert.equal(await evaluate("getComputedStyle(document.querySelector('.hero-introduction em')).fontStyle"), 'italic');
    const heroTitleSize = () => evaluate("parseFloat(getComputedStyle(document.querySelector('.hero-introduction')).fontSize)");
    let previousHeroTitleSize = 0;
    for (const [width, height] of [[320, 700], [375, 812], [390, 844], [768, 1024], [1440, 900], [1728, 1117], [1920, 1200], [2560, 1700]]) {
      await setViewport(width, height);
      await delay(100);
      const size = await heroTitleSize();
      assert.ok(size > previousHeroTitleSize, 'hero title grows with the viewport at ' + width + 'px');
      previousHeroTitleSize = size;
      assert.ok(await evaluate("['.hero-hello','.hero-introduction'].every(s=>{const r=document.createRange();r.selectNodeContents(document.querySelector(s));const box=r.getBoundingClientRect();return box.left>=16 && box.right<=innerWidth-16;})"), 'hero title fits at ' + width + 'px');
      assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'), 'no horizontal overflow at ' + width + 'px');
    }
    await setViewport(1728, 1117);
    await delay(100);
    const laptopTitleSize = await heroTitleSize();
    assert.ok(Math.abs(laptopTitleSize - 134.04) < .01, 'hero title size at 1728×1117');
    await setViewport(1728, 600);
    await delay(100);
    assert.ok(await heroTitleSize() < laptopTitleSize, 'hero title shrinks in a shorter viewport at the same width');
    // 第二屏 “No Perfect Design,” 必须单行且不超出文字区域（2560×1700 时字号达到上限）。
    for (const [width, height] of [[2560, 1700], [1920, 1080], [1440, 900], [768, 1024], [390, 844], [375, 812], [320, 700]]) {
      await setViewport(width, height);
      await delay(100);
      assert.ok(await evaluate(`(() => {
        const line = document.querySelector('.practice h2 .nowrap'), box = document.querySelector('.practice');
        const r = line.getBoundingClientRect(), b = box.getBoundingClientRect(), pad = parseFloat(getComputedStyle(box).paddingLeft);
        return line.textContent === 'No Perfect Design,' && r.height < parseFloat(getComputedStyle(line.parentElement).fontSize) * 1.5 && r.left >= b.left + pad - 1 && r.right <= b.right - pad + 1;
      })()`), 'No Perfect Design fits on one line at ' + width + 'x' + height);
      const titleSizes = await evaluate("['#intro-title','.practice h2','#about-title','#work-title','#clients-title','#contact-title'].map(s=>getComputedStyle(document.querySelector(s)).fontSize)");
      assert.equal(new Set(titleSizes).size, 1, 'section titles share one size at ' + width + 'x' + height + ': ' + titleSizes);
    }
    console.log('✓ content, tunnel and second-screen images by shape, web fonts, responsive hero title sizes, single-line practice headline and equal section title sizes 320–2560px');

    // ---- 首屏入场过渡 ----
    await setViewport(1440, 900);
    await load();
    await delay(300);
    await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: 700, y: 500, deltaX: 0, deltaY: 115 });
    await delay(320);
    assert.ok(await evaluate("document.body.classList.contains('hero-transfer') && scrollY === 0"));
    assert.ok(await evaluate("new DOMMatrix(getComputedStyle(document.querySelector('.hero-block')).transform).a < .9"));
    await delay(470);
    assert.ok(await evaluate("Number(document.querySelector('#tunnel').style.opacity) < .4"));
    await delay(450);
    assert.ok(await evaluate("Number(document.querySelector('#intro-photo').style.opacity) > .1"));
    await delay(1100);
    assert.ok(await evaluate("!document.body.classList.contains('hero-transfer') && Math.abs(document.querySelector('#intro').getBoundingClientRect().top) < 2"));
    console.log('✓ wheel entrance timeline');

    // ---- 滚动叙事 ----
    const inspectStory = async (position, pause) => {
      if (position > 5225) position = 5225 + (position - 5225) * 1000 / 3150;
      await evaluate("window.scrollTo({top:document.querySelector('.intro-track').offsetTop + .7 * U * " + position + ",behavior:'instant'})");
      await delay(pause);
      return evaluate(`(() => {
        const style = s => getComputedStyle(document.querySelector(s));
        return {
          first: +style('.intro-copy').opacity, next: +style('.practice').opacity,
          nextVisible: style('.practice').visibility, bg: +style('.intro-grid .tile').opacity,
          gridY: style('.intro-grid .tile').translate, originalY: style('.intro-copy').translate
        };
      })()`);
    };
    const early = await inspectStory(920, 190);
    assert.ok(early.first > .5 && early.first < 1 && early.nextVisible === 'hidden');
    assert.ok(early.originalY.includes('-') && early.gridY.includes('-'));
    const middle = await inspectStory(4400, 1200);
    assert.ok(await evaluate("Math.abs(document.querySelector('#intro').getBoundingClientRect().top) < 1 && document.querySelector('#intro').getBoundingClientRect().bottom >= innerHeight - 1"), 'pinned second screen fills the viewport');
    assert.ok(middle.first < .001 && middle.next > .99);
    assert.ok(middle.bg < early.bg * .5 && middle.bg > 0);
    const leaving = await inspectStory(5500, 150);
    assert.ok(leaving.next < .55 && leaving.bg < middle.bg);
    const gone = await inspectStory(5850, 100);
    assert.ok(gone.bg < .001 && gone.nextVisible === 'hidden');
    const reverse = await inspectStory(920, 1200);
    assert.ok(reverse.first > .5 && reverse.nextVisible === 'hidden');
    console.log('✓ scroll story copy and grid fade (forward and reverse)');

    // ---- 人像飞入 ----
    const scrollToFlight = (phase) => evaluate(
      "window.scrollTo({top: document.querySelector('.intro-track').offsetTop + .7 * U * (2900 + 2325 + 1000 * " + phase + "), behavior: 'instant'})"
    );
    const goToLead = async (progress) => {
      await evaluate("window.scrollTo({top:document.querySelector('.intro-track').offsetTop+.7*U*2900+.7*U*" + progress + ",behavior:'instant'})");
      await delay(80);
      return evaluate("document.querySelector('.portrait-flight').getBoundingClientRect().width / document.querySelector('#intro-photo').getBoundingClientRect().width");
    };
    assert.ok(Math.abs(await goToLead(2000) - 1.127) < .003);
    assert.ok(Math.abs(await goToLead(2290) - 1.127) < .003);
    await scrollToFlight(.28);
    await delay(75);
    const firstX = await evaluate("document.querySelector('.portrait-flight').getBoundingClientRect().left");
    assert.ok(await evaluate("!document.querySelector('.portrait-flight').hidden"));
    assert.ok(await evaluate("getComputedStyle(document.querySelector('#intro-photo')).visibility === 'hidden'"));
    await scrollToFlight(.72);
    await delay(75);
    const nextX = await evaluate("document.querySelector('.portrait-flight').getBoundingClientRect().left");
    assert.ok(firstX - nextX > 300, 'portrait crosses from right to left');
    await scrollToFlight(1.15);
    await delay(75);
    assert.ok(await evaluate("document.querySelector('.portrait-flight').hidden && getComputedStyle(document.querySelector('#about-photo')).visibility === 'visible'"));
    await scrollToFlight(.6);
    await delay(75);
    assert.ok(await evaluate("!document.querySelector('.portrait-flight').hidden"), 'portrait transfer reverses with scrolling');
    console.log('✓ portrait flight into About (forward and reverse)');

    // ---- 点击入口、视差、横向列表、项目弹窗 ----
    await evaluate("window.scrollTo({top:0,behavior:'instant'})");
    await delay(100);
    await evaluate("document.querySelector('.scroll-link').click()");
    await delay(2350);
    assert.equal(await evaluate('location.hash'), '#intro');
    assert.ok(await evaluate("Math.abs(document.querySelector('#intro').getBoundingClientRect().top) < 2"));
    const rect = JSON.parse(await evaluate("JSON.stringify(document.querySelector('#intro-photo').getBoundingClientRect())"));
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.floor(rect.x + rect.width / 2), y: Math.floor(rect.y + rect.height / 2) });
    assert.notEqual(await evaluate("document.querySelector('#intro-photo').style.getPropertyValue('--mx')"), '');
    assert.equal(await evaluate("document.querySelector('#work-title').textContent"), 'Works');
    assert.ok(await evaluate("innerWidth === document.documentElement.clientWidth && [...document.querySelectorAll('.rail')].every((rail) => rail.offsetHeight - rail.clientHeight === 0)"), 'no visible scrollbars');
    assert.ok(await evaluate("document.getElementById('project-rail').scrollWidth > document.getElementById('project-rail').clientWidth"));
    await evaluate(`document.querySelector('[aria-controls="project-rail"][data-direction="1"]').click()`);
    await delay(650);
    assert.ok(await evaluate("document.getElementById('project-rail').scrollLeft > 0"));
    // 合作公司自动轮播：铺满宽度、一直向左移动、首尾无缝，两侧有渐变遮罩，没有翻页箭头。
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 }); // 鼠标移开，悬停会暂停轮播
    await evaluate("document.querySelector('#clients').scrollIntoView({behavior:'instant'})");
    const marqueeStart = await evaluate(`(() => {
      const rail = document.getElementById('client-rail'), track = rail.firstElementChild;
      return {
        x: new DOMMatrix(getComputedStyle(track).transform).e,
        covers: track.scrollWidth - track.firstElementChild.offsetWidth >= rail.clientWidth,
        seamless: parseFloat(track.style.getPropertyValue('--loop')) === track.firstElementChild.offsetWidth,
        copiesHidden: [...track.children].slice(1).every((group) => group.getAttribute('aria-hidden') === 'true'),
        masked: getComputedStyle(rail).maskImage.includes('linear-gradient'),
        noArrows: !document.querySelector('[aria-controls="client-rail"]'),
      };
    })()`);
    await delay(500);
    const marqueeMoved = await evaluate("new DOMMatrix(getComputedStyle(document.querySelector('#client-rail .marquee-track')).transform).e");
    assert.ok(marqueeMoved < marqueeStart.x - 5, 'partner logos scroll left');
    delete marqueeStart.x;
    assert.deepEqual(marqueeStart, { covers: true, seamless: true, copiesHidden: true, masked: true, noArrows: true }, 'partner marquee');
    await evaluate("document.querySelectorAll('.project')[1].click()");
    assert.ok(await evaluate("document.querySelector('dialog').open"));
    assert.equal(await evaluate("document.querySelector('#detail-title').textContent"), await evaluate('content.projects[1].title'));
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await delay(150);
    assert.equal(await evaluate("document.querySelector('dialog').open"), false);
    assert.equal(await evaluate("getComputedStyle(document.querySelector('.about .wrap')).gridTemplateColumns.split(' ').length"), 2);
    // 磁吸按钮：靠近被吸过去、文字多跟一点，移开弹回，点击散出涟漪；logo 用按钮的荧光绿。
    assert.ok(await evaluate("(() => { const mark = getComputedStyle(document.querySelector('.wordmark'), '::before').backgroundImage; return mark.includes('111112') && mark.includes('e0ff82'); })()"), 'logo mark matches favicon');
    assert.equal(await evaluate("document.querySelector('.cta').textContent.trim()"), 'Get in touch ↗');
    await evaluate("document.querySelector('.cta').scrollIntoView({block:'center',behavior:'instant'})");
    await delay(200);
    const cta = JSON.parse(await evaluate("JSON.stringify(document.querySelector('.cta').getBoundingClientRect())"));
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.round(cta.x + cta.width / 2 + 40), y: Math.round(cta.y + cta.height / 2 + 10) });
    await delay(600);
    const pulled = await evaluate(`(() => {
      const button = new DOMMatrix(getComputedStyle(document.querySelector('.cta')).transform);
      const label = new DOMMatrix(getComputedStyle(document.querySelector('.cta .mag-label')).transform);
      return { right: button.e > 3, down: button.f > 0, label: label.e > 0, grows: button.a > 1 };
    })()`);
    assert.deepEqual(pulled, { right: true, down: true, label: true, grows: true }, 'magnetic pull toward the pointer');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 5, y: Math.round(cta.y + cta.height / 2) });
    await delay(2500);
    assert.equal(await evaluate("document.querySelector('.cta').style.transform"), '', 'magnet springs back to rest');
    await evaluate("document.querySelector('.cta').addEventListener('click', (event) => event.preventDefault(), { once: true }); document.querySelector('.cta').click()");
    assert.ok(await evaluate("document.querySelector('.cta .mag-ripple').classList.contains('is-popping')"), 'click ripple');
    console.log('✓ click entrance, parallax, work rail, partner marquee, project dialog and Escape, magnetic buttons, favicon logo mark, hidden scrollbars');

    // ---- 手机端 ----
    await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
    await delay(200);
    assert.equal(await evaluate("getComputedStyle(document.querySelector('.about .wrap')).gridTemplateColumns.split(' ').length"), 1);
    assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
    await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
    await evaluate("window.scrollTo({top:0,behavior:'instant'})");
    await delay(100);
    await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 180, y: 690 }] });
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180, y: 675 }] });
    await send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 180, y: 575 }] });
    await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await delay(2350);
    assert.ok(await evaluate("Math.abs(document.querySelector('#intro').getBoundingClientRect().top) < 2"), 'mobile swipe completes entrance');
    console.log('✓ mobile layout and swipe entrance');

    // ---- 减少动态效果 ----
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    await scrollToFlight(.5);
    await delay(150);
    assert.ok(await evaluate("document.querySelector('.portrait-flight').hidden && getComputedStyle(document.querySelector('#about-photo')).visibility === 'visible'"));
    assert.ok(await evaluate("getComputedStyle(document.querySelector('#client-rail .marquee-track')).animationName === 'none' && document.querySelector('#client-rail .marquee-track').children.length === 1"), 'partner marquee stops and keeps one set');
    console.log('✓ reduced motion');

    assert.deepEqual(errors, [], 'no script errors or failed requests');
    console.log('All checks passed.');
  } finally {
    await browser?.close();
    server.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
