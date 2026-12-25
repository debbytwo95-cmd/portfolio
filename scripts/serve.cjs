// 本地预览：npm run preview（默认 http://localhost:4173），也可指定端口：npm run preview -- 8080
// 上线前用它代替直接双击打开 HTML，行为与真正的网站服务器一致。
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.gif': 'image/gif', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2'
};

function start(dir = path.resolve(__dirname, '..', 'dist'), port = 4173) {
  const rootDir = path.resolve(dir);
  const server = http.createServer((request, response) => {
    let pathname;
    try { pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname); }
    catch { response.writeHead(400).end(); return; }
    let file = path.join(rootDir, pathname);
    if (file !== rootDir && !file.startsWith(rootDir + path.sep)) { response.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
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
  const port = Number(process.argv[2]) || 4173;
  start(undefined, port).then(({ url }) => console.log('Previewing dist/ at ' + url + '  (Ctrl+C to stop)'))
    .catch((error) => { console.error(error.code === 'EADDRINUSE' ? 'Port ' + port + ' is in use; try: npm run preview -- 8080' : error); process.exitCode = 1; });
}
