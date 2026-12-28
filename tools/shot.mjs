// 用 Chrome headless + CDP 打开页面并截图（可靠视口尺寸）。
// 用法: node tools/shot.mjs <url> <输出png> [宽] [高] [等待ms]
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const [, , url, out, wArg, hArg, waitArg] = process.argv;
const W = Number(wArg) || 750, H = Number(hArg) || 1334, WAIT = Number(waitArg) || 1500;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9300 + Math.floor(Math.random() * 400);
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/xxrs-shot-${Date.now()}`, '--no-first-run', '--disable-gpu', '--hide-scrollbars', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function waitJson(u, tries = 80) { for (let i = 0; i < tries; i++) { try { const r = await fetch(u); if (r.ok) return await r.json(); } catch (e) { } await sleep(200); } throw new Error('timeout ' + u); }
let ws, id = 0; const pending = new Map();
function send(method, params = {}) { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, { res, rej })); }
try {
  await waitJson(`http://127.0.0.1:${PORT}/json/version`);
  const list = await waitJson(`http://127.0.0.1:${PORT}/json/list`);
  const page = list.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } };
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  await sleep(WAIT);
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  fs.writeFileSync(out, Buffer.from(r.data, 'base64'));
  console.log('shot saved', out);
} catch (e) { console.error('shot failed', e.message); process.exitCode = 1; }
finally { try { ws && ws.close(); } catch (e) { } chrome.kill('SIGKILL'); }
