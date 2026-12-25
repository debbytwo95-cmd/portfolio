// 把 originals/ 里的原图缩小并转成 WebP，输出到 src/images/ 的同名子文件夹。
// 运行：npm run images。用无界面 Chrome 处理，不需要额外安装图片工具。
//   originals/hero/*  → src/images/hero/*.webp（首屏飞过的小方块，宽 720px 足够 2 倍屏）
//   其他子文件夹      → 宽 1600px
// 文件名里的空格换成 -、英文转小写；原图比目标宽度小时不放大。已是最新的输出会跳过。
const fs = require('node:fs');
const path = require('node:path');
const { openChrome } = require('./chrome.cjs');

const root = path.join(__dirname, '..');
const sourceRoot = path.join(root, 'originals');
const outputRoot = path.join(root, 'src', 'images');
const WIDTHS = { hero: 720 };
const DEFAULT_WIDTH = 1600;
const QUALITY = 0.82;
const TYPES = { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.avif': 'image/avif' };

const slug = (name) => name.trim().replace(/\s+/g, '-').toLowerCase();

function jobs() {
  if (!fs.existsSync(sourceRoot)) return [];
  const list = [];
  for (const folder of fs.readdirSync(sourceRoot, { withFileTypes: true })) {
    if (!folder.isDirectory()) continue;
    for (const file of fs.readdirSync(path.join(sourceRoot, folder.name))) {
      const ext = path.extname(file).toLowerCase();
      if (!TYPES[ext]) continue;
      const source = path.join(sourceRoot, folder.name, file);
      const output = path.join(outputRoot, folder.name, slug(path.basename(file, ext)) + '.webp');
      const fresh = fs.existsSync(output) && fs.statSync(output).mtimeMs >= fs.statSync(source).mtimeMs;
      if (!fresh) list.push({ source, output, type: TYPES[ext], width: WIDTHS[folder.name] || DEFAULT_WIDTH });
    }
  }
  return list;
}

(async () => {
  const todo = jobs();
  if (todo.length === 0) { console.log('Images are up to date.'); return; }
  const browser = await openChrome();
  try {
    let sequence = 0;
    const pending = new Map();
    browser.socket.addEventListener('message', (event) => {
      const message = JSON.parse(event.data);
      if (!pending.has(message.id)) return;
      const { resolve, reject } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message));
      else resolve(message.result);
    });
    const send = (method, params = {}) => new Promise((resolve, reject) => {
      const id = ++sequence;
      pending.set(id, { resolve, reject });
      browser.socket.send(JSON.stringify({ id, method, params }));
    });
    for (const job of todo) {
      const input = fs.readFileSync(job.source).toString('base64');
      const { result, exceptionDetails } = await send('Runtime.evaluate', {
        awaitPromise: true,
        returnByValue: true,
        expression: `(async () => {
          const blob = await (await fetch('data:${job.type};base64,${input}')).blob();
          const bitmap = await createImageBitmap(blob);
          const width = Math.min(${job.width}, bitmap.width);
          const height = Math.round(bitmap.height * width / bitmap.width);
          const canvas = new OffscreenCanvas(width, height);
          const context = canvas.getContext('2d');
          context.imageSmoothingQuality = 'high';
          context.drawImage(bitmap, 0, 0, width, height);
          const output = await canvas.convertToBlob({ type: 'image/webp', quality: ${QUALITY} });
          const bytes = new Uint8Array(await output.arrayBuffer());
          let binary = '';
          for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          return { data: btoa(binary), width, height, from: bitmap.width + 'x' + bitmap.height };
        })()`,
      });
      if (exceptionDetails) throw new Error(job.source + ': ' + (exceptionDetails.exception?.description || exceptionDetails.text));
      const { data, width, height, from } = result.value;
      fs.mkdirSync(path.dirname(job.output), { recursive: true });
      fs.writeFileSync(job.output, Buffer.from(data, 'base64'));
      const kb = (file) => Math.round(fs.statSync(file).size / 1024) + 'KB';
      console.log(`${path.relative(root, job.source)}  ${from} ${kb(job.source)}  →  ${path.relative(root, job.output)}  ${width}x${height} ${kb(job.output)}`);
    }
  } finally {
    await browser.close();
  }
})().catch((error) => { console.error(error); process.exitCode = 1; });
