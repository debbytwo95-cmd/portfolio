// 构建：src/ → dist/
// - 从 src/vendor/cosmos-main.js 截取首屏隧道与滚动动效代码，拼进 dist/js/main.js
// - 把 src/fonts/*.ttf 裁成拉丁字符子集并转成 woff2（中文使用系统字体）
// - 复制 HTML、CSS、内容文件和 src/images/
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const subsetFont = require('subset-font');

const root = path.resolve(__dirname, '..');
const src = (...parts) => path.join(root, 'src', ...parts);
const dist = (...parts) => path.join(root, 'dist', ...parts);
const read = (file) => fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').replace(/\r/g, '');
const dataUri = (type, file) => 'data:' + type + ';base64,' + fs.readFileSync(file).toString('base64');

// 每处替换都必须命中，防止源码改动后构建悄悄失效。
function replaceOnce(text, search, replacement, label) {
  if (!text.includes(search)) throw new Error('Build marker not found: ' + label);
  return text.replace(search, () => replacement);
}

// ---------- 字体 ----------
// [字体族, 文件名, 字重范围, 首屏是否需要预加载]
const FONTS = [
  ['Inter', 'inter', '100 900', true],
  ['Inter Tight', 'intertight', '100 900', false],
  ['Stack Sans Headline', 'stacksansheadline', '600', false],
  ['Urbanist', 'urbanist', '600', true]
];
// 基本拉丁、拉丁补充、常用标点、箭头与数学符号（与 Google Fonts 的 latin 子集一致，另加箭头）。
const RANGES = [[0x20, 0x7e], [0xa0, 0xff], [0x131, 0x131], [0x152, 0x153], [0x2bb, 0x2bc], [0x2c6, 0x2c6],
  [0x2da, 0x2da], [0x2dc, 0x2dc], [0x2000, 0x206f], [0x20ac, 0x20ac], [0x2122, 0x2122], [0x2190, 0x21ff],
  [0x2212, 0x2212], [0x2215, 0x2215], [0xfeff, 0xfeff], [0xfffd, 0xfffd]];
const UNICODE_RANGE = 'U+0020-007E,U+00A0-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,'
  + 'U+2000-206F,U+20AC,U+2122,U+2190-21FF,U+2212,U+2215,U+FEFF,U+FFFD';
const SUBSET_TEXT = RANGES.map(([from, to]) => {
  let text = '';
  for (let code = from; code <= to; code++) text += String.fromCodePoint(code);
  return text;
}).join('');

async function buildFonts() {
  fs.mkdirSync(dist('fonts'), { recursive: true });
  const faces = [];
  const preloads = [];
  for (const [family, file, weight, preload] of FONTS) {
    const ttf = fs.readFileSync(src('fonts', file + '.ttf'));
    const woff2 = await subsetFont(ttf, SUBSET_TEXT, { targetFormat: 'woff2' });
    fs.writeFileSync(dist('fonts', file + '.woff2'), woff2);
    // SIL Open Font License 要求随字体一起分发许可证。
    fs.copyFileSync(src('fonts', file + '-OFL.txt'), dist('fonts', file + '-OFL.txt'));
    faces.push('@font-face{font-family:"' + family + '";font-style:normal;font-weight:' + weight
      + ';font-display:swap;src:url("../fonts/' + file + '.woff2") format("woff2");unicode-range:' + UNICODE_RANGE + '}');
    if (preload) preloads.push('<link rel="preload" href="fonts/' + file + '.woff2" as="font" type="font/woff2" crossorigin>');
    console.log('  font  ' + file + '.woff2  ' + (ttf.length / 1024).toFixed(0) + ' KB → ' + (woff2.length / 1024).toFixed(0) + ' KB');
  }
  return { faces: faces.join('\n'), preloads: preloads.join('\n') };
}

// ---------- 动效代码 ----------
function buildMotion() {
  const source = read(src('vendor', 'cosmos-main.js'));
  const take = (start, end) => {
    const from = source.indexOf(start);
    const to = source.indexOf(end, from);
    if (from < 0 || to < 0) throw new Error('Motion template block not found: ' + start.trim());
    return source.slice(from, to).trimEnd();
  };
  let reused = [
    take('  function kf(', '  const clampN'),
    take('  const C4_REL =', '  const C4_ABS ='),
    take('  const DRESS =', '  /* --- ⑦'),
    take('  const TL = {', '  // 隧道（首屏图片流）'),
    take('  const TUNNEL = {', '  if (window.__COSMOS_TUNNEL)'),
    take('  function cubicBezier', '  const clamp01'),
    take('  const prog =', '  /* ======================= 3. DOM'),
    take('  const speedMul =', '  // 第二屏卡片'),
    take('  const imgs = []', '  /* ======================= 6. 轮播词')
  ].join('\n\n').replace(/^  /gm, '');
  reused = replaceOnce(reused, 'const slow = reduceMotion ? 0.3 : 1;', 'const slow = 1;', 'tunnel slow factor');
  reused = replaceOnce(reused, 'opacity: 1, frozen: false', 'opacity: 1', 'tunnel frozen flag');
  const hero = read(path.join(__dirname, 'hero-motion.js'));
  return replaceOnce(hero, '/* REUSED_MOTION */', reused, 'hero-motion placeholder');
}

// 图片和关闭图标内嵌后，离线打开页面也能创建 WebGL 纹理。
function buildWorkGallery() {
  const icon = dataUri('image/svg+xml', src('assets', 'icons', 'x-close.svg'));
  const css = read(src('css', 'gallery.css')).replaceAll('../assets/icons/x-close.svg', icon);
  const effect = read(src('js', 'effect.js'));
  const types = new Map([['.avif', 'image/avif'], ['.gif', 'image/gif'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'], ['.png', 'image/png'], ['.webp', 'image/webp']]);
  const folder = src('images', 'works');
  const items = fs.readdirSync(folder, { withFileTypes: true })
    .filter((file) => file.isFile() && types.has(path.extname(file.name).toLowerCase()))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'))
    .map(({ name }) => ({
      alt: path.parse(name).name,
      src: dataUri(types.get(path.extname(name).toLowerCase()), path.join(folder, name)),
    }));
  const gallery = replaceOnce(read(src('js', 'work-gallery.js')), '/* BUILD:WORK_ITEMS */ []', JSON.stringify(items), 'work gallery items');
  new vm.Script(effect + '\n' + gallery, { filename: 'dist/js (effect.js + work-gallery.js)' });
  fs.writeFileSync(dist('css', 'gallery.css'), css);
  fs.writeFileSync(dist('js', 'effect.js'), effect);
  fs.writeFileSync(dist('js', 'work-gallery.js'), gallery);
}

// ---------- 主流程 ----------
(async () => {
  const started = Date.now();
  fs.rmSync(dist(), { recursive: true, force: true });
  fs.mkdirSync(dist('css'), { recursive: true });
  fs.mkdirSync(dist('js'), { recursive: true });

  const { faces, preloads } = await buildFonts();

  const html = replaceOnce(read(src('index.html')), '<!-- BUILD:FONT_PRELOAD -->', preloads, 'font preload');
  fs.writeFileSync(dist('index.html'), html);

  const css = replaceOnce(read(src('css', 'style.css')), '/* BUILD:FONT_FACES */', faces, 'font faces');
  fs.writeFileSync(dist('css', 'style.css'), css);

  const content = read(src('js', 'content.js'));
  const main = replaceOnce(read(src('js', 'main.js')), '/* TUNNEL_CODE */', buildMotion(), 'tunnel code');
  // 两个脚本在页面里共享全局作用域，合在一起检查语法。
  new vm.Script(content + '\n' + main, { filename: 'dist/js (content.js + main.js)' });
  fs.writeFileSync(dist('js', 'content.js'), content);
  fs.writeFileSync(dist('js', 'main.js'), main);
  const magnetic = read(src('js', 'magnetic.js'));
  new vm.Script(magnetic, { filename: 'dist/js/magnetic.js' });
  fs.writeFileSync(dist('js', 'magnetic.js'), magnetic);
  buildWorkGallery();

  fs.copyFileSync(src('favicon.svg'), dist('favicon.svg'));
  if (fs.existsSync(src('images'))) fs.cpSync(src('images'), dist('images'), { recursive: true });

  console.log('Built dist/ in ' + ((Date.now() - started) / 1000).toFixed(1) + 's');
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
