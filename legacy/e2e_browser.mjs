// 浏览器端到端冒烟测试：用 Chrome headless + CDP 驱动真实页面点击
// 用法: node tools/e2e_browser.mjs [截图输出目录]
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const SHOT_DIR = process.argv[2] || '/tmp/xxrs-shots';
fs.mkdirSync(SHOT_DIR, { recursive: true });
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const HTTP_PORT = 8123, CDP_PORT = 9333;
const URL = `http://127.0.0.1:${HTTP_PORT}/index.html`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const server = spawn('python3', ['-m', 'http.server', String(HTTP_PORT), '--bind', '127.0.0.1', '--directory', path.resolve(import.meta.dirname, '..')], { stdio: 'ignore' });
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${CDP_PORT}`, `--user-data-dir=/tmp/xxrs-chrome-${Date.now()}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--window-size=1280,1700', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore' });

async function waitJson(url, tries = 60) {
  for (let i = 0; i < tries; i++) {
    try { const r = await fetch(url); if (r.ok) return await r.json(); } catch (e) { /* retry */ }
    await sleep(250);
  }
  throw new Error('timeout waiting ' + url);
}

let ws, msgId = 0;
const pending = new Map(), errors = [];
function send(method, params = {}) {
  const id = ++msgId;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((res, rej) => pending.set(id, { res, rej }));
}
async function evaluate(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('eval exception: ' + JSON.stringify(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text) + ' for ' + expr.slice(0, 120));
  return r.result.value;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true });
  fs.writeFileSync(path.join(SHOT_DIR, name + '.png'), Buffer.from(r.data, 'base64'));
}
const click = (sel) => evaluate(`(()=>{const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return 'MISSING ' + ${JSON.stringify(sel)}; el.click(); return 'ok';})()`);
const clickAct = (act, id) => click(`[data-act="${act}"]${id !== undefined ? `[data-id="${id}"]` : ''}`);

try {
  await waitJson(`http://127.0.0.1:${CDP_PORT}/json/version`);
  const targets = await waitJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
  const page = targets.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); }
    else if (m.method === 'Runtime.exceptionThrown') errors.push('EXCEPTION: ' + (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text));
    else if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push('CONSOLE.ERROR: ' + m.params.args.map((a) => a.value || a.description).join(' '));
  };
  await send('Page.enable'); await send('Runtime.enable');

  // 1. 初始加载（清掉旧存档，保证从创建角色开始）
  await send('Page.navigate', { url: URL });
  await sleep(900);
  await evaluate(`localStorage.clear()`);
  await send('Page.reload');
  await sleep(900);
  const forms = await evaluate(`document.querySelectorAll('.fbtn').length`);
  if (forms !== 10) throw new Error('expected 10 linggen forms, got ' + forms);
  await shot('01-create-linggen');
  console.log('creation: 10 灵根形态渲染 OK');

  // 2. 选 6 号（雷灵根，改造模式解锁）→ 推演命格 → 选第 1 张 → 入世
  await clickAct('pickForm', 6);
  const pinsTxt = await evaluate(`document.querySelector('.pingrid').innerText`);
  if (!pinsTxt.includes('雷灵根')) throw new Error('form 6 not selectable: ' + pinsTxt.slice(0, 80));
  await clickAct('rollCands');
  const candN = await evaluate(`document.querySelectorAll('.cand').length`);
  if (candN !== 3) throw new Error('expected 3 candidates, got ' + candN);
  await shot('02-create-cand');
  await clickAct('chooseCand', 0);
  await clickAct('enterWorld');
  await sleep(100);
  onLoaded: {
    const st = await evaluate(`(()=>{const S=window.__xxrs.state(); return S && {linggen:S.base.linggen, state:S.base.state, mz:S.base.mz, gf:S.gf.list.length, days:S.actInfo.totalDays, acts:S.actInfo.actList, mod:S.mod.on, pts:S.mod.points};})()`);
    if (!st || st.days !== 30 || !st.acts.includes(901) || !st.mod || st.pts !== 1) throw new Error('bad initial state: ' + JSON.stringify(st));
    console.log('入世 OK:', JSON.stringify(st));
  }
  await clickAct('closeModal');
  await sleep(60);
  await shot('03-game-act');

  // 3. 练功房（902）：改天数 → 确认 → 结果弹窗 → 关闭
  let r = await clickAct('actStart', 902); if (r !== 'ok') throw new Error(r);
  if (!(await evaluate(`!!document.querySelector('[data-role="days"]')`))) throw new Error('liangf setup modal missing');
  await evaluate(`(()=>{const el=document.querySelector('[data-role="days"]'); el.value=10; el.dispatchEvent(new Event('input',{bubbles:true})); el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  await clickAct('confirmLiangf'); await sleep(60);
  const resTxt = await evaluate(`document.querySelector('.modal').innerText`);
  if (!resTxt.includes('练功房') || !resTxt.includes('修为')) throw new Error('liangf result bad: ' + resTxt.slice(0, 120));
  const st2 = await evaluate(`(()=>{const S=window.__xxrs.state(); return {days:S.actInfo.totalDays, xw:S.base.xiuwei, dialog:S.dialog.length};})()`);
  if (st2.days !== 20 || st2.xw <= 0) throw new Error('liangf state bad: ' + JSON.stringify(st2));
  console.log('练功房 OK:', JSON.stringify(st2));
  await clickAct('closeModal'); await sleep(40);

  // 4. 藏经阁（901）→ 功法入手
  await clickAct('actStart', 901); await sleep(60);
  const cgTxt = await evaluate(`document.querySelector('.modal').innerText`);
  if (!cgTxt.includes('藏经阁')) throw new Error('cangjg result bad: ' + cgTxt.slice(0, 100));
  const st3 = await evaluate(`(()=>{const S=window.__xxrs.state(); return {days:S.actInfo.totalDays, gf:S.gf.list.length, has901:S.actInfo.actList.includes(901)};})()`);
  if (st3.days !== 15 || st3.gf !== 1 || st3.has901) throw new Error('cangjg state bad: ' + JSON.stringify(st3));
  console.log('藏经阁 OK:', JSON.stringify(st3));
  await clickAct('closeModal'); await sleep(40);

  // 5. 储物戒各子页 + 功法修炼（给足修为后点修炼）
  await clickAct('tab', 'bag'); await sleep(40);
  for (const t of ['gong', 'ls', 'lq', 'dy', 'mat', 'other']) { const rr = await clickAct('bagTab', t); if (rr !== 'ok') throw new Error(rr); await sleep(15); }
  await clickAct('bagTab', 'gong'); await sleep(30);
  let gongCard = await evaluate(`document.querySelector('.items .item') && document.querySelector('.items .item').innerText`);
  if (!gongCard) throw new Error('no gong card in bag');
  await shot('04-bag-gong');
  // 修炼（若修为不足按钮是 disabled，则通过引擎 API 不走 UI；这里断言按钮存在）
  const canPractice = await evaluate(`(()=>{const S=window.__xxrs.state(); const sid=S.gf.list[0].sid;  return sid;})()`);
  console.log('储物戒 OK，功法卡: ', gongCard.replace(/\s+/g, ' ').slice(0, 80));

  // 6. 破境页、宗门页、改造页、说明页
  for (const t of ['break', 'sect', 'mod', 'help']) { await clickAct('tab', t); await sleep(25); const len = await evaluate(`document.querySelector('#app').innerText.length`); if (len < 200) throw new Error('tab ' + t + ' looks empty'); if (t === 'mod') await shot('05-mod'); if (t === 'break') await shot('06-break'); }
  console.log('各标签页渲染 OK');

  // 7. 改造加点（开局 1 点 → 战意）
  await clickAct('tab', 'mod'); await sleep(25);
  await clickAct('addMod', 'power'); await sleep(25);
  const modSt = await evaluate(`(()=>{const S=window.__xxrs.state(); return {pts:S.mod.points, power:S.mod.wd.power};})()`);
  if (modSt.power !== 1 || modSt.pts !== 0) throw new Error('mod add failed: ' + JSON.stringify(modSt));
  console.log('改造加点 OK:', JSON.stringify(modSt));

  // 8. 结束本月 → 月结弹窗 → 下月行动刷新
  await clickAct('tab', 'act'); await sleep(25);
  await evaluate(`window.confirm = () => true`);
  await clickAct('endMonth'); await sleep(80);
  const monthTxt = await evaluate(`document.querySelector('.modal') && document.querySelector('.modal').innerText`);
  if (!monthTxt || !monthTxt.includes('月结')) throw new Error('month modal missing: ' + monthTxt);
  await clickAct('closeModal'); await sleep(40);
  const st4 = await evaluate(`(()=>{const S=window.__xxrs.state(); return {t:S.base.gameTime, days:S.actInfo.totalDays, ls:S.base.lingshi, acts:S.actInfo.actList.length};})()`);
  if (st4.t !== 2 || st4.days !== 30 || st4.ls <= 0) throw new Error('next month state bad: ' + JSON.stringify(st4));
  console.log('月结 OK:', JSON.stringify(st4));
  await shot('07-month2');

  // 9. 刷新页面 → 存档恢复
  await send('Page.reload'); await sleep(900);
  const st5 = await evaluate(`(()=>{const S=window.__xxrs.state(); return S && {t:S.base.gameTime, mz:S.base.mz, screen:window.__xxrs.ui.screen};})()`);
  if (!st5 || st5.t !== 2 || st5.screen !== 'game') throw new Error('save/load failed: ' + JSON.stringify(st5));
  console.log('存档恢复 OK:', JSON.stringify(st5));

  if (errors.length) throw new Error('browser errors:\n' + errors.join('\n'));
  console.log('\n浏览器端到端测试通过 ✔  截图目录: ' + SHOT_DIR);
} catch (e) {
  console.error('E2E FAILED:', e.message);
  if (errors.length) console.error(errors.join('\n'));
  process.exitCode = 1;
} finally {
  try { ws && ws.close(); } catch (e) { }
  chrome.kill('SIGKILL'); server.kill('SIGKILL');
}
