// 打开一个无界面 Chrome 并连上调试端口，供 check.cjs 和 images.cjs 使用。
// Chrome 路径可用环境变量 CHROME_PATH 指定；临时浏览器配置放在系统临时目录，关闭时自动删除。
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const { existsSync } = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { setTimeout: delay } = require('node:timers/promises');

const CHROME = [process.env.CHROME_PATH, 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((file) => file && existsSync(file));

async function openChrome() {
  assert.ok(CHROME, 'Chrome not found; set CHROME_PATH');
  const profile = await fs.mkdtemp(path.join(os.tmpdir(), 'portfolio-check-'));
  const chrome = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'], { stdio: 'ignore', windowsHide: true });
  const close = async () => {
    if (chrome.exitCode === null) { chrome.kill(); await once(chrome, 'exit'); }
    await fs.rm(profile, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  };
  try {
    let port;
    for (let count = 0; count < 100 && !port; count++) {
      await delay(100);
      try { port = (await fs.readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0]; } catch {}
    }
    assert.ok(port, 'Chrome opened a debugging port');
    const tabs = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
    const socket = new WebSocket(tabs.find((tab) => tab.type === 'page').webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      socket.addEventListener('open', resolve, { once: true });
      socket.addEventListener('error', reject, { once: true });
    });
    return { socket, close: async () => { socket.close(); await close(); } };
  } catch (error) {
    await close();
    throw error;
  }
}

module.exports = { openChrome };
