// 原版 UI 复刻版 · 交互流程自检（Chrome headless + CDP）
// 用法: node tools/og_flow.mjs [截图目录]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const SHOT = process.argv[2] || '/tmp/og-shots';
fs.mkdirSync(SHOT, { recursive: true });
const W = 750, H = 1334, PORT = 9360 + Math.floor(Math.random() * 200);
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const serverDir = path.resolve(import.meta.dirname, '..');
const server = spawn('python3', ['-m', 'http.server', '8124', '--bind', '127.0.0.1', '--directory', serverDir], { stdio: 'ignore' });
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/og-chrome-${Date.now()}`, '--no-first-run', '--disable-gpu', '--hide-scrollbars', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
async function waitJson(u, tries = 80) { for (let i = 0; i < tries; i++) { try { const r = await fetch(u); if (r.ok) return await r.json(); } catch (e) { } await sleep(200); } throw new Error('timeout ' + u); }
let ws, id = 0; const pending = new Map(); const errors = [];
function send(method, params = {}) { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, { res, rej })); }
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('eval: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text) + ' :: ' + expr.slice(0, 100));
  return r.result.value;
}
async function shot(name) { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOT, name + '.png'), Buffer.from(r.data, 'base64')); }
// 点击当前最上层图层内 data-path 以 rel 结尾的元素
async function click(rel, layerIdx) {
  const r = await ev(`(function(){ var hs = window.__og.layers(); var h = ${layerIdx === undefined ? 'hs[hs.length-1]' : `hs[${layerIdx}]`}; if(!h) return 'NO LAYER'; var els = h.root.querySelectorAll('[data-path]'); var suf = '/${rel}'; var el = null; for (var i=0;i<els.length;i++){ if (els[i].dataset.path === h.name + '/' + '${rel}' || els[i].dataset.path.endsWith(suf)) { el = els[i]; break; } } if(!el) return 'MISSING ${rel}'; el.click(); return 'ok'; })()`);
  if (r !== 'ok') throw new Error('click failed: ' + r);
  await sleep(120);
}
const steps = [];
function step(name, fn) { steps.push([name, fn]); }

try {
  await waitJson(`http://127.0.0.1:${PORT}/json/version`);
  const list = await waitJson(`http://127.0.0.1:${PORT}/json/list`);
  const page = list.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(JSON.stringify(d.error))) : p.res(d.result); } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: 'http://127.0.0.1:8124/index.html' });
  await sleep(1200);
  await ev(`localStorage.clear()`);
  await send('Page.reload'); await sleep(1300);
  await shot('01-linggen');
  console.log('layers:', await ev(`JSON.stringify(window.__og.layers().map(function(h){return h.name;}))`));

  // 选 雷灵根（应被锁，不切换），再确认仍为金灵根
  await click('node_up/btn_next'); await sleep(200); await shot('02-shenfen');
  console.log('after next1:', await ev(`JSON.stringify(window.__og.layers().map(function(h){return h.name;}))`));
  await click('node_up/btn_next'); await sleep(300); await shot('03-hall');
  const st = await ev(`(function(){ var S=window.__og.state(); return JSON.stringify(S && {mz:S.base.mz, state:S.base.state, days:S.actInfo.totalDays, acts:S.actInfo.actList, mod:S.mod.on}); })()`);
  console.log('hall state:', st, 'layers:', await ev(`JSON.stringify(window.__og.layers().map(function(h){return h.name;}))`));
  // 点击练功房卡片：找到卡片（label_name 文本为 练功房）并点击
  // 行动结束可能随机弹 WXinjiaow（交往事件）：若顶层是它则点掉并计数
  const jwCount = { n: 0 };
  const dismissJw = async () => { for (let i = 0; i < 3; i++) { const top = await ev(`(function(){var L=window.__og.layers(); return L.length ? L[L.length-1].name : '';})()`); if (top !== 'WXinjiaow') break; jwCount.n++; await click('btn_exit'); await sleep(90); } };
  const clickCard = async (name) => ev(`(function(){ var hs=window.__og.layers(); var h=hs[hs.length-1]; var content=h.find('node_top/node_action_select/New ScrollView/view/content'); var cards=content.children; for (var i=0;i<cards.length;i++){ var nm=cards[i].querySelector('[data-name="label_name"]'); if(nm && nm.innerText.trim()===${JSON.stringify(name)}){ cards[i].click(); return 'clicked'; } } return 'notfound '+cards.length; })()`);
  console.log('click 练功房:', await clickCard('练功房'));
  await sleep(250); await shot('04-usedays');
  console.log('usedays:', await ev(`(function(){ var h=window.__og.layers().slice(-1)[0]; var ud=h.find('node_use_days'); return ud.style.display + ' | ' + (ud.querySelector('[data-name="label_cur"]')||{}).innerText; })()`));
  // 设 10 天
  await ev(`(function(){ var h=window.__og.layers().slice(-1)[0]; var inp=h.find('node_use_days').querySelector('input[type=range]'); inp.value=10; inp.dispatchEvent(new Event('input',{bubbles:true})); return inp.value; })()`);
  await click('node_use_days/btn_confirm'); await sleep(320); await shot('05-liangf-win');
  console.log('liangf window:', await ev(`(function(){ var h=window.__og.layers().slice(-1)[0]; return h.name + ' | ' + h.root.innerText.replace(/\\s+/g,' ').slice(0,120); })()`));
  for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(70); }
  await shot('05b-liangf-reward');
  console.log('liangf reward:', await ev(`(function(){ var h=window.__og.layers().slice(-1)[0]; return h.root.innerText.replace(/\\s+/g,' ').slice(-60); })()`));
  await click('lay_btn/btn_confirm'); await sleep(220);
  await dismissJw();
  console.log('after liangf:', await ev(`(function(){ var S=window.__og.state(); return JSON.stringify({days:S.actInfo.totalDays, xw:S.base.xiuwei, layers: window.__og.layers().map(function(h){return h.name;})}); })()`));
  await shot('06-hall-after');

  // 藏经阁：固定 5 天确认框 → 原版 WCangjg 窗口（4 行事件 → 奖励 → 确定）
  console.log('click 藏经阁:', await clickCard('藏经阁'));
  await sleep(200); await shot('07-usedays2');
  await click('node_use_days2/btn_confirm'); await sleep(320); await shot('08-cangjg-win');
  for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(70); }
  await shot('08b-cangjg-reward');
  console.log('cangjg window:', await ev(`(function(){var h=window.__og.layers().slice(-1)[0]; return h.name + ' | ' + h.root.innerText.replace(/\\s+/g,' ').slice(0,140);})()`));
  await click('btn_confirm'); await sleep(200);
  await dismissJw();

  // 储物戒 → 功法（WGongfa）：未修炼列表 → 修炼
  await click('node_down/lay_btn/btn_xx', 0); await sleep(250); await shot('09-xinxi');
  console.log('xinxi:', await ev(`(function(){var h=window.__og.layers().slice(-1)[0]; return h.root.innerText.replace(/\s+/g,' ').slice(0,200);})()`));
  await click('btn_back'); await sleep(150);
  await click('node_down/lay_btn/btn_gf', 0); await sleep(250); await shot('10-gongfa-sy');
  await click('node_btn/btn_wsy'); await sleep(200); await shot('11-gongfa-wsy');
  console.log('gongfa wsy:', await ev(`(function(){var h=window.__og.layers().slice(-1)[0]; return h.root.innerText.replace(/\s+/g,' ').slice(0,200);})()`));
  // 给修为并点击第一张卡片的“修炼”
  await ev(`(function(){ var S=window.__og.state(); S.base.xiuwei=5000; window.__og.refresh(); })()`);
  await ev(`(function(){ var h=window.__og.layers().slice(-1)[0]; var c=h.find('node_wsy/New ScrollView/view/content').children[0]; if(!c) return 'no card'; var b=c.querySelector('[data-name="btn_xiulian"]'); b.click(); return 'clicked'; })()`);
  await sleep(250); await shot('12-gongfa-practiced');
  console.log('gongfa after practice:', await ev(`(function(){ var S=window.__og.state(); return JSON.stringify({lv:S.gf.list.map(function(g){return g.lv+':'+g.use;}), gfp:S.gf.power}); })()`));
  await shot('13-gongfa-sy-after');
  await click('btn_back'); await sleep(150);

  // 破境：信息 → 破境 → 确认（把修为加满）
  await ev(`(function(){ var S=window.__og.state(); S.base.xiuwei=999999; })()`);
  await click('node_down/lay_btn/btn_xx', 0); await sleep(200);
  await click('node_info/node_pj/btn_pj'); await sleep(250); await shot('14-pojing');
  await click('btn_confirm'); await sleep(300); await shot('15-pojing-result');
  console.log('break result:', await ev(`(function(){ var S=window.__og.state(); return JSON.stringify({state:S.base.state, xw:S.base.xiuwei, layers: window.__og.layers().map(function(h){return h.name;})}); })()`));
  console.log('random jw popups dismissed:', jwCount.n);
  console.log('errors:', JSON.stringify(errors), 'js errs:', await ev(`JSON.stringify(window.__errs||[])`));
} catch (e) {
  console.error('FLOW FAILED:', e.message);
  try { await shot('99-fail'); } catch (e2) { }
  process.exitCode = 1;
} finally {
  try { ws && ws.close(); } catch (e) { }
  chrome.kill('SIGKILL'); server.kill('SIGKILL');
}
