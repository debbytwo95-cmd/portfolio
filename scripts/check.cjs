// 自动检查：用无界面 Chrome 打开 dist/，验证字体、布局、动效时间轴和交互。
// 运行：npm run check（先 npm run build）。Chrome 的启动方式见 chrome.cjs。
const assert = require('node:assert/strict');
const { readdirSync } = require('node:fs');
const path = require('node:path');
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
      for (let count = 0; count < 50 && !(await evaluate("document.readyState === 'complete' && Boolean(document.querySelector('#work-gallery')?.libraryComponent)").catch(() => false)); count++) await delay(100);
      await evaluate('document.fonts.ready.then(() => true)');
    };

    await send('Runtime.enable');
    await send('Page.enable');
    await send('Network.enable');
    await send('DOM.enable');
    await send('CSS.enable');
    await setViewport(1440, 900);
    await load();

    // ---- 内容与字体 ----
    assert.equal(await evaluate("document.querySelector('#work-title').textContent"), 'Works');
    const workTitles = readdirSync(path.join(__dirname, '..', 'src', 'images', 'works'))
      .filter((file) => /\.(avif|gif|jpe?g|png|webp)$/i.test(file))
      .sort((a, b) => a.localeCompare(b, 'zh-CN')).map((file) => path.parse(file).name);
    assert.deepEqual(await evaluate("[...document.querySelectorAll('#work-gallery .arc-flow-list li')].map(item=>item.textContent)"), workTitles);
    assert.ok(await evaluate("['webgl','canvas2d'].includes(document.querySelector('#work-gallery').dataset.renderer)"), 'the work gallery has a renderer');
    assert.deepEqual(await evaluate("document.querySelector('#work-gallery').libraryComponent.getConfig()"), {
      cardWidth: 560, cardHeight: 357, gap: 16, curvature: 53, corner: 16,
      momentum: 60, smoothing: 14, dragSpeed: 100, wheelSpeed: 100,
      autoIntro: false, autoScroll: true, speed: 60, direction: 'right', clickOpen: true, pauseOnHover: true,
      introDuration: 42, introRing: 190, introCard: 120,
    });
    assert.equal(await evaluate("document.querySelectorAll('#client-rail .marquee-group:first-child .logo-tile').length"), await evaluate('content.companies.length'));
    assert.ok(await evaluate("!!document.querySelector('#about + #clients + #work') && !document.querySelector('#clients :is(h2, .eyebrow)')"), 'partner logos sit between About and Works without a visible heading');
    assert.ok(await evaluate("document.querySelectorAll('.ti').length > 20"), 'tunnel images rendered');
    // 首屏图片按比例分配：竖图只进竖方块、横图只进横方块、方图只进方块；空组保持占位色。
    const tunnelAssignment = await evaluate(`(() => {
      const svg = (id) => "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' id='" + id + "'/%3E";
      const shapeOf = (src) => src.includes("id='p") ? 'portrait' : src.includes("id='l") ? 'landscape' : 'square';
      const read = () => imgs.map((image) => ({ shape: tunnelShape(image.aspect), src: image.el.firstElementChild?.getAttribute('src') || '' }));
      assignTunnelImages({ portrait: [svg('p1'), svg('p2')], landscape: [svg('l1')], square: [svg('s1')] });
      const full = read();
      const uncropped = imgs.every(({ el }) => {
        const image = el.firstElementChild;
        if (!image) return false;
        const style = getComputedStyle(image);
        return style.objectFit === 'contain' && style.maxWidth === '100%' && style.maxHeight === '100%';
      });
      assignTunnelImages({ portrait: [svg('p1')] });
      const partial = read();
      const landscapeSlots = full.filter(({ shape }) => shape === 'landscape').length;
      const overflow = Array.from({ length: landscapeSlots + 1 }, (_, index) => svg('l' + index));
      assignTunnelImages({ landscape: overflow });
      const beforeCycle = read();
      const phase = tunnel.P;
      tunnel.P += 1;
      rotateTunnelImages();
      const afterCycle = read();
      tunnel.P = phase;
      assignTunnelImages(content.tunnelImages || []);
      return {
        matched: full.every(({ shape, src }) => shapeOf(src) === shape),
        uncropped,
        portraitsAlternate: new Set(full.filter(({ shape }) => shape === 'portrait').map(({ src }) => src)).size === 2,
        emptyGroupsKeepPlaceholder: partial.every(({ shape, src }) => shape === 'portrait' ? src.includes("id='p1'") : src === ''),
        overflowAppearsOnNextCycle: !beforeCycle.some(({ src }) => src.includes("id='l" + landscapeSlots + "'"))
          && afterCycle.some(({ shape, src }) => shape === 'landscape' && src.includes("id='l" + landscapeSlots + "'")),
        contentApplied: read().every(({ shape, src }) => {
          const list = Array.isArray(content.tunnelImages) ? content.tunnelImages : content.tunnelImages[shape] || [];
          return list.length ? list.includes(src) : src === '';
        }),
      };
    })()`);
    const introImages = await evaluate(`(() => {
      const decor = [...document.querySelectorAll('.intro-grid .tile:not(.photo)')].filter((tile) => tile.offsetWidth);
      const read = () => decor.map((tile) => tile.querySelector('img')?.getAttribute('src'));
      const portrait = document.querySelector('#intro-photo');
      const portraitImage = portrait.firstElementChild;
      const radius = getComputedStyle(portrait).borderTopLeftRadius;
      const selection = content.introImages;
      content.introImages = {};
      assignIntroImages();
      const automatic = read();
      const fullImages = decor.every((tile) => {
        const image = tile.querySelector('img');
        if (!image) return false;
        const style = getComputedStyle(image);
        return style.objectFit === 'contain' && style.maxWidth === '100%' && style.maxHeight === '100%';
      });
      const rounded = radius !== '0px' && [...document.querySelectorAll('img,.ti,.tile,.portrait,.portrait-flight,.logo-tile')]
        .every((element) => getComputedStyle(element).borderTopLeftRadius === radius);
      const target = decor.at(-1);
      const file = automatic[0];
      content.introImages = { [target.dataset.introImage]: file };
      assignIntroImages();
      const withSelection = read();
      content.introImages = selection;
      assignIntroImages();
      return {
        allFilled: automatic.every(Boolean),
        unique: new Set(automatic).size === automatic.length,
        fullImages,
        rounded,
        selectionStaysInPlace: withSelection.at(-1) === file && !withSelection.slice(0, -1).includes(file),
        photoUntouched: portrait.firstElementChild === portraitImage,
      };
    })()`);
    assert.deepEqual(introImages, { allFilled: true, unique: true, fullImages: true, rounded: true, selectionStaysInPlace: true, photoUntouched: true }, 'second screen tiles display complete, rounded images and respect selected positions');
    assert.deepEqual(tunnelAssignment, { matched: true, uncropped: true, portraitsAlternate: true, emptyGroupsKeepPlaceholder: true, overflowAppearsOnNextCycle: true, contentApplied: true }, 'tunnel images keep their proportions and rotate by shape');
    assert.equal(await evaluate("document.querySelector('#email').getAttribute('href')"), await evaluate("'mailto:' + content.email"));
    const { root } = await send('DOM.getDocument');
    for (const [selector, family] of [['.hero-hello', 'Urbanist'], ['.hero-im', 'Urbanist'], ['.header .nav-label-en', 'Inter'], ['.wordmark', 'Stack Sans Headline'], ['#intro-title', 'Urbanist'], ['.practice .title-upright', 'Urbanist'], ['.about-title-lead', 'Urbanist'], ['#about-title .title-upright', 'Urbanist'], ['#work-title', 'Urbanist'], ['#contact-title', 'Urbanist']]) {
      const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector });
      const { fonts } = await send('CSS.getPlatformFontsForNode', { nodeId });
      const compact = family.replace(/ /g, '');
      assert.ok(fonts.some((font) => font.isCustomFont && font.glyphCount > 0
        && (font.familyName.startsWith(family) || font.postScriptName.startsWith(compact))), 'web font for ' + selector + ': ' + JSON.stringify(fonts));
    }
    // 首屏斜体名字和其他板块标题使用系统自带的 Times New Roman。
    for (const selector of ['.hero-introduction em', '#intro-title em', '.practice em', '#about-title em', '#contact-title em']) {
      const { nodeId } = await send('DOM.querySelector', { nodeId: root.nodeId, selector });
      const { fonts } = await send('CSS.getPlatformFontsForNode', { nodeId });
      assert.ok(fonts.some((font) => font.familyName.includes('Times New Roman') && font.glyphCount > 0), selector + ': ' + JSON.stringify(fonts));
    }
    assert.deepEqual(await evaluate("['#about-title','#work-title','#contact-title'].map(s=>getComputedStyle(document.querySelector(s)).fontStyle)"), Array(3).fill('normal'));
    assert.equal(await evaluate("document.querySelector('#about-title').textContent"), 'Designing Interfaces that Make Sense.');
    assert.ok(await evaluate("[...document.querySelectorAll('body, .cn, .cta, .scroll-link b')].every(node => getComputedStyle(node).fontSize === '15px')"), 'body text, Chinese copy, contact button and scroll arrow use 15px');
    assert.deepEqual(await evaluate("['#intro-title em','.practice .title-upright','.practice em','#about-title .title-upright','#about-title em','#contact-title em'].map(s=>getComputedStyle(document.querySelector(s)).fontStyle)"), ['italic', 'normal', 'italic', 'normal', 'italic', 'italic']);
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
      const titleSizes = await evaluate("['#intro-title','.practice h2','#about-title','#work-title','#contact-title'].map(s=>getComputedStyle(document.querySelector(s)).fontSize)");
      assert.equal(new Set(titleSizes).size, 1, 'section titles share one size at ' + width + 'x' + height + ': ' + titleSizes);
      const storyTitleStyles = await evaluate("['#intro-title','.practice h2','#about-title'].map(s=>{const style=getComputedStyle(document.querySelector(s));return [style.lineHeight,style.color].join(' ');})");
      assert.equal(new Set(storyTitleStyles).size, 1, 'story and About titles share line height and color at ' + width + 'x' + height);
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
      return evaluate(`new Promise((resolve) => {
        window.scrollTo({ top: document.querySelector('.intro-track').offsetTop + .7 * U * ${position}, behavior: 'instant' });
        const style = s => getComputedStyle(document.querySelector(s));
        const deadline = performance.now() + ${pause};
        let overlapping = false;
        const sample = (now) => {
          const first = style('.intro-copy'), next = style('.practice'), grid = style('.intro-grid .tile');
          overlapping ||= +first.opacity > .001 && +next.opacity > .001 && next.visibility === 'visible';
          if (now < deadline) { requestAnimationFrame(sample); return; }
          resolve({
            first: +first.opacity, next: +next.opacity, nextVisible: next.visibility, bg: +grid.opacity,
            gridY: grid.translate, originalY: first.translate, overlapping
          });
        };
        requestAnimationFrame(sample);
      })`);
    };
    const early = await inspectStory(920, 190);
    assert.ok(early.first > .5 && early.first < 1 && early.nextVisible === 'hidden');
    assert.ok(early.originalY.includes('-') && early.gridY.includes('-'));
    const middle = await inspectStory(4400, 1200);
    assert.ok(await evaluate("Math.abs(document.querySelector('#intro').getBoundingClientRect().top) < 1 && document.querySelector('#intro').getBoundingClientRect().bottom >= innerHeight - 1"), 'pinned second screen fills the viewport');
    assert.ok(middle.first < .001 && middle.next > .99);
    assert.ok(!middle.overlapping, 'story copy never overlaps while scrolling down');
    assert.ok(middle.bg < early.bg * .5 && middle.bg > 0);
    const leaving = await inspectStory(5500, 150);
    assert.ok(leaving.next < .55 && leaving.bg < middle.bg);
    const gone = await inspectStory(5850, 100);
    assert.ok(gone.bg < .001 && gone.nextVisible === 'hidden');
    const reverse = await inspectStory(920, 1200);
    assert.ok(reverse.first > .5 && reverse.nextVisible === 'hidden');
    const settledPractice = await inspectStory(4400, 1200);
    assert.ok(settledPractice.next > .99);
    const fastReverse = await inspectStory(920, 650);
    assert.ok(!fastReverse.overlapping && fastReverse.first > .5 && fastReverse.nextVisible === 'hidden', 'story copy hands off cleanly during a fast upward scroll');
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

    // ---- 点击入口、视差、弧流画廊 ----
    await evaluate("window.scrollTo({top:0,behavior:'instant'})");
    await delay(100);
    await evaluate("document.querySelector('.scroll-link').click()");
    await delay(2350);
    assert.equal(await evaluate('location.hash'), '#intro');
    assert.ok(await evaluate("Math.abs(document.querySelector('#intro').getBoundingClientRect().top) < 2"));
    const rect = JSON.parse(await evaluate("JSON.stringify(document.querySelector('#intro-photo').getBoundingClientRect())"));
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: Math.floor(rect.x + rect.width / 2), y: Math.floor(rect.y + rect.height / 2) });
    assert.notEqual(await evaluate("document.querySelector('#intro-photo').style.getPropertyValue('--mx')"), '');
    assert.ok(await evaluate("innerWidth === document.documentElement.clientWidth"), 'no visible scrollbars');
    const galleryState = () => evaluate("document.querySelector('#work-gallery').libraryComponent.inspect()");
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 2, y: 2 });
    await evaluate("document.querySelector('#work-gallery').scrollIntoView({ block:'center', behavior:'instant' })");
    await delay(100);
    const galleryStart = await galleryState();
    await delay(260);
    assert.ok((await galleryState()).scroll < galleryStart.scroll - 1, 'the work gallery flows to the right');
    const dispatchHover = (type, spot) => evaluate(`(() => {
      const gallery = document.querySelector('#work-gallery'), box = gallery.getBoundingClientRect();
      const api = gallery.libraryComponent;
      if ('${spot}' === 'gap') api.reset();
      const { pitch, scroll } = api.inspect();
      const x = box.left + box.width / 2 - ('${spot}' === 'card' ? scroll - Math.round(scroll / pitch) * pitch : 0);
      const y = box.top + ('${spot}' === 'blank' ? 1 : box.height / 2);
      gallery.dispatchEvent(new PointerEvent('${type}',{ pointerType:'mouse', clientX:x, clientY:y }));
      return api.inspect().hovering;
    })()`);
    assert.equal(await dispatchHover('pointerenter', 'blank'), false);
    const blankScroll = (await galleryState()).scroll;
    await delay(150);
    assert.ok((await galleryState()).scroll < blankScroll, 'the work gallery flows while hovering over blank space');
    assert.equal(await dispatchHover('pointermove', 'card'), true);
    const hoverScroll = (await galleryState()).scroll;
    await delay(150);
    assert.equal((await galleryState()).scroll, hoverScroll, 'the work gallery pauses on a visible card');
    await dispatchHover('pointermove', 'blank');
    await delay(150);
    assert.ok((await galleryState()).scroll < hoverScroll, 'the work gallery resumes in blank space without leaving the section');
    assert.equal(await dispatchHover('pointermove', 'gap'), false, 'the gap between cards does not pause the work gallery');
    await dispatchHover('pointerleave', 'blank');
    const galleryInput = await evaluate(`(() => {
      const work = document.querySelector('#work-gallery'), gallery = work.libraryComponent;
      gallery.update({ autoScroll:false }); gallery.reset();
      const { scroll, pitch } = gallery.inspect(), box = work.getBoundingClientRect();
      const wheel = (y, extra = {}) => !work.dispatchEvent(new WheelEvent('wheel', {
        cancelable:true, bubbles:true, deltaY:60, clientX:box.left + box.width / 2, clientY:y, ...extra,
      }));
      const y = box.top + box.height / 2;
      const behavior = { centered:scroll === pitch / 2, outside:wheel(box.top + 1), zoom:wheel(y,{ctrlKey:true}), inside:wheel(y) };
      work.dispatchEvent(new KeyboardEvent('keydown',{ key:'Home', cancelable:true }));
      work.dispatchEvent(new KeyboardEvent('keydown',{ key:'ArrowRight', cancelable:true }));
      return { ...behavior, next:gallery.inspect().target === pitch * 1.5 };
    })()`);
    assert.deepEqual(galleryInput, { centered:true, outside:false, zoom:false, inside:true, next:true });
    await evaluate(`(() => {
      const work = document.querySelector('#work-gallery'), gallery = work.libraryComponent;
      gallery.reset();
      const box = work.getBoundingClientRect(), { pitch } = gallery.inspect();
      const pointer = { pointerId:1, pointerType:'mouse', button:0, clientX:box.left + (box.width - pitch) / 2, clientY:box.top + box.height / 2 };
      work.dispatchEvent(new PointerEvent('pointerdown',pointer));
      work.dispatchEvent(new PointerEvent('pointerup',pointer));
    })()`);
    assert.ok(await evaluate("document.querySelector('#work-detail').open && document.activeElement.matches('#work-detail button')"), 'opening a card moves focus to the project dialog');
    assert.equal(await evaluate("document.querySelector('#work-detail-title').textContent"), workTitles[0]);
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await delay(150);
    assert.ok(await evaluate("!document.querySelector('#work-detail').open && document.activeElement.id === 'work-gallery'"), 'the project dialog closes and restores focus');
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
    assert.equal(await evaluate("getComputedStyle(document.querySelector('.about .wrap')).gridTemplateColumns.split(' ').length"), 2);
    // 磁吸按钮：靠近被吸过去、文字多跟一点，移开弹回，点击散出涟漪；logo 用按钮的荧光绿。
    assert.ok(await evaluate("(() => { const mark = getComputedStyle(document.querySelector('.wordmark'), '::before').backgroundImage; return mark.includes('111112') && mark.includes('e0ff82'); })()"), 'logo mark matches favicon');
    assert.equal(await evaluate("document.querySelector('.cta').textContent.trim()"), 'Get in Touch ↗');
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
    console.log('✓ click entrance, parallax, curved work gallery and Escape, partner marquee, magnetic buttons, favicon logo mark, hidden scrollbars');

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
