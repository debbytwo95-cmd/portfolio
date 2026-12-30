// 本地预览：npm run preview（默认 http://localhost:4173），也可指定端口：npm run preview -- 8080
// 上线前用它代替直接双击打开 HTML，行为与真正的网站服务器一致。
// npm run dev 从源码读取图片和内容，用于保存后直接刷新预览。
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2'
};

function start(dir = path.resolve(__dirname, '..', 'dist'), port = 4173, { live = false } = {}) {
  const rootDir = path.resolve(dir);
  const sourceDir = path.resolve(__dirname, '..', 'src');
  const server = http.createServer((request, response) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
    catch { response.writeHead(400).end(); return; }
    let file = path.join(rootDir, pathname);
    if (file !== rootDir && !file.startsWith(rootDir + path.sep)) { response.writeHead(403).end(); return; }
    const relative = path.relative(rootDir, file);
    if (live && (relative === path.join('js', 'content.js') || relative.startsWith('images' + path.sep))) {
      file = path.join(sourceDir, relative);
    }
    if (fs.statSync(file, { throwIfNoEntry: false })?.isDirectory()) file = path.join(file, 'index.html');
    fs.readFile(file, (error, data) => {
      if (error) { response.writeHead(404, { 'content-type': 'text/plain' }).end('Not found'); return; }
      response.writeHead(200, { 'content-type': TYPES[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' });
      response.end(data);
    });
  });
  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => resolve({ server, url: 'http://localhost:' + server.address().port + '/' }));
  });
}

module.exports = { start };

if (require.main === module) {
  const args = process.argv.slice(2);
  const live = args.includes('--live');
  const port = Number(args.find((arg) => arg !== '--live')) || 4173;
  const command = live ? 'npm run dev' : 'npm run preview';
  start(undefined, port, { live }).then(({ url }) => console.log((live ? 'Live content preview at ' : 'Previewing dist/ at ') + url + '  (Ctrl+C to stop)'))
    .catch((error) => { console.error(error.code === 'EADDRINUSE' ? 'Port ' + port + ' is in use; try: ' + command + ' -- 8080' : error); process.exitCode = 1; });
}
