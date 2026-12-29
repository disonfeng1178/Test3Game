// 原版 UI 复刻版 · 文案溢出/越界自检（Chrome headless + CDP）
// 用法: node tools/og_audit.mjs [截图目录]
// 逐屏走查：每个可见文字行，检查是否超出所在节点盒子 / 舞台 / 面板；输出违规清单并在截图目录保存现场截图。
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const SHOT = process.argv[2] || '/tmp/og-audit';
fs.mkdirSync(SHOT, { recursive: true });
const W = 750, H = 1334, PORT = 9400 + Math.floor(Math.random() * 200), HTTP = 8126;
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const server = spawn('python3', ['-m', 'http.server', String(HTTP), '--bind', '127.0.0.1', '--directory', path.resolve(import.meta.dirname, '..')], { stdio: 'ignore' });
const chrome = spawn(CHROME, ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=/tmp/og-audit-${Date.now()}`, '--no-first-run', '--disable-gpu', '--hide-scrollbars', `--window-size=${W},${H}`, 'about:blank'], { stdio: 'ignore' });
async function waitJson(u, tries = 80) { for (let i = 0; i < tries; i++) { try { const r = await fetch(u); if (r.ok) return await r.json(); } catch (e) { } await sleep(200); } throw new Error('timeout ' + u); }
let ws, id = 0; const pending = new Map(); const jsErrors = [];
function send(method, params = {}) { const i = ++id; ws.send(JSON.stringify({ id: i, method, params })); return new Promise((res, rej) => pending.set(i, { res, rej })); }
async function ev(expr) {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('eval: ' + ((r.exceptionDetails.exception && r.exceptionDetails.exception.description) || r.exceptionDetails.text) + ' :: ' + expr.slice(0, 100));
  return r.result.value;
}
async function shot(name) { const r = await send('Page.captureScreenshot', { format: 'png' }); fs.writeFileSync(path.join(SHOT, name + '.png'), Buffer.from(r.data, 'base64')); }
const trace = [];
async function click(rel) {
  // 随机弹出的交往事件弹窗（WXinjiaow）会挡住后续点击：非显式关闭它时自动点掉
  if (rel !== 'btn_exit') {
    for (let i = 0; i < 3; i++) {
      const top = await ev(`(function(){var L=window.__og.layers(); return L.length ? L[L.length-1].name : '';})()`);
      if (top !== 'WXinjiaow') break;
      trace.push('auto-dismiss:WXinjiaow');
      await ev(`(function(){ var h=window.__og.layers().slice(-1)[0]; var el=h.find('btn_exit'); if(el) el.click(); return 1; })()`);
      await sleep(90);
    }
  }
  trace.push('click:' + rel); if (trace.length > 8) trace.shift();
  const r = await ev(`(function(){ var hs = window.__og.layers(); var h = hs[hs.length-1]; var els = h.root.querySelectorAll('[data-path]'); var suf = '/' + ${JSON.stringify(rel)}; for (var i=0;i<els.length;i++){ if (els[i].dataset.path === h.name + '/' + ${JSON.stringify(rel)} || els[i].dataset.path.endsWith(suf)) { els[i].click(); return 'ok'; } } return 'MISSING'; })()`);
  if (r !== 'ok') throw new Error('click ' + rel + ': ' + r);
  await sleep(140);
}
async function clickCard(name) {
  const r = await ev(`(function(){ var h=window.__og.layers()[0]; var content=h.find('node_top/node_action_select/New ScrollView/view/content'); var cards=content.children; for (var i=0;i<cards.length;i++){ var nm=cards[i].querySelector('[data-name="label_name"]'); if(nm && nm.innerText.trim()===${JSON.stringify(name)}){ cards[i].click(); return 'ok'; } } return 'notfound'; })()`);
  if (r !== 'ok') throw new Error('card ' + name + ': ' + r);
  await sleep(160);
}

// 注入审计函数：返回违规数组
const AUDIT_FN = `window.__audit = function(tag){
  var out = [];
  var layers = window.__og.layers();
  if (!layers.length) return out;
  // 顶层若为全屏遮罩弹窗，则只审计它；否则审计所有层
  function hasMask(h){ var m = h.root.querySelectorAll('[data-name="node_mask"]'); for (var i=0;i<m.length;i++){ var r=m[i].getBoundingClientRect(); if (r.width>600 && r.height>1000 && m[i].getClientRects().length) return true; } return false; }
  var auditFrom = 0; for (var i=layers.length-1;i>=0;i--){ if (i<layers.length-1 && hasMask(layers[i])) { auditFrom = i+1; break; } }
  for (var li=auditFrom; li<layers.length; li++){
    var h = layers[li];
    var stR = h.stage.getBoundingClientRect(); var s = stR.width/750 || 1;
    var texts = h.stage.querySelectorAll('.og-label, .og-richtext');
    for (var ti=0; ti<texts.length; ti++){
      var vis = texts[ti];
      if (!vis.getClientRects().length) continue;
      var node = vis.parentElement; if (!node || !node.dataset || !node.dataset.path) continue;
      var sp = vis._textSpan || vis.querySelector('span'); if (!sp) continue;
      var txt = (sp.textContent || '').replace(/\\s+/g,' ').trim(); if (!txt) continue;
      // 可见区域裁剪：祖级若为滚动/裁剪容器（overflow 非 visible，且不是 stage 本身），只审被裁剪后仍可见的部分
      var clip = null, anc = node.parentElement;
      while (anc && anc !== h.stage) {
        var cs = getComputedStyle(anc);
        if (['auto','scroll','hidden'].indexOf(cs.overflowY) >= 0 || ['auto','scroll','hidden'].indexOf(cs.overflowX) >= 0) {
          var ar = anc.getBoundingClientRect();
          clip = clip ? { left: Math.max(clip.left, ar.left), right: Math.min(clip.right, ar.right), top: Math.max(clip.top, ar.top), bottom: Math.min(clip.bottom, ar.bottom) } : { left: ar.left, right: ar.right, top: ar.top, bottom: ar.bottom };
        }
        anc = anc.parentElement;
      }
      var range = document.createRange(); range.selectNodeContents(sp);
      var lines = range.getClientRects(); if (!lines.length) continue;
      var nr = node.getBoundingClientRect();
      var maxOver = 0, side = '', visible = false, stageOver = 0;
      for (var k=0;k<lines.length;k++){
        var lr = lines[k]; if (lr.width < 1 || lr.height < 1) continue;
        var vr = clip ? { left: Math.max(lr.left, clip.left), right: Math.min(lr.right, clip.right), top: Math.max(lr.top, clip.top), bottom: Math.min(lr.bottom, clip.bottom) } : { left: lr.left, right: lr.right, top: lr.top, bottom: lr.bottom };
        if (vr.right - vr.left < 1 || vr.bottom - vr.top < 1) continue; // 完全被裁剪，不可见
        visible = true;
        var o = { r: lr.right - nr.right, l: nr.left - lr.left, b: lr.bottom - nr.bottom, t: nr.top - lr.top };
        var m = Math.max(o.r, o.l); if (m > maxOver) { maxOver = m; side = o.r >= o.l ? 'right' : 'left'; }
        var stO = Math.max(vr.right - stR.right, stR.left - vr.left, vr.bottom - stR.bottom, stR.top - vr.top);
        if (stO / s > 2) stageOver = Math.max(stageOver, stO);
      }
      if (!visible) continue;
      if (stageOver / s > 2) out.push({tag:tag, layer:h.name, path:node.dataset.path, text:txt.slice(0,26), kind:'STAGE', px:Math.round(stageOver/s)});
      if (maxOver / s > 2) out.push({tag:tag, layer:h.name, path:node.dataset.path, text:txt.slice(0,26), kind:'NODE-'+side, px:Math.round(maxOver/s), box:Math.round(nr.width/s)+'x'+Math.round(nr.height/s), ov: (vis.dataset ? (vis.dataset.ov===undefined?'rich':('ov'+vis.dataset.ov)) : '?')});
    }
  }
  return out;
};`;

const report = {}; // tag -> violations
async function audit(tag, doShot) {
  trace.push('audit:' + tag); if (trace.length > 8) trace.shift();
  const v = await ev(`JSON.stringify(window.__audit(${JSON.stringify(tag)}))`);
  const arr = JSON.parse(v || '[]');
  const seen = new Set(); const uniq = [];
  for (const x of arr) { const key = [x.layer, x.path, x.text, x.kind, x.px].join('|'); if (!seen.has(key)) { seen.add(key); uniq.push(x); } }
  report[tag] = uniq;
  if (uniq.length) { if (doShot !== false) await shot(tag.replace(/[^\w\u4e00-\u9fa5-]+/g, '_')); }
  return uniq;
}

try {
  await waitJson(`http://127.0.0.1:${PORT}/json/version`);
  const list = await waitJson(`http://127.0.0.1:${PORT}/json/list`);
  const page = list.find((t) => t.type === 'page');
  ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); d.error ? p.rej(new Error(JSON.stringify(d.error))) : p.res(d.result); } else if (d.method === 'Runtime.exceptionThrown') jsErrors.push(d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); };
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${HTTP}/index.html` }); await sleep(1000);
  await ev(`localStorage.clear()`);
  await send('Page.reload'); await sleep(1200);
  await ev(AUDIT_FN);

  await audit('01-linggen'); await shot('01-linggen');
  // 逐个品阶/形态页面状态抽样
  await click('node_up/node_select_page/item_mod'); await sleep(80);
  await audit('01b-linggen-pin'); await shot('01b-linggen-pin'); await shot('01b-linggen-pin');
  await click('node_up/btn_next'); await sleep(250);
  await audit('02-shenfen'); await shot('02-shenfen');
  await click('node_up/btn_next'); await sleep(350);
  await audit('03-hall'); await shot('03-hall');
  await ev("(function(){ var h=window.__og.auditOpen('HallA'); return h?h.name:'null'; })()"); await sleep(220); await audit('03a-hall-a'); await shot('03a-hall-a');
  await ev("(function(){ var h=window.__og.auditOpen('HallB'); return h?h.name:'null'; })()"); await sleep(220); await audit('03b-hall-b'); await shot('03b-hall-b');
  await ev("(function(){ var h=window.__og.auditOpen('HallC'); return h?h.name:'null'; })()"); await sleep(220); await audit('03c-hall-c'); await shot('03c-hall-c');

  // 消息弹窗
  await click('node_down/lay_btn/btn_jw'); await sleep(200); await audit('04-msg'); await click('btn_exit'); await sleep(120);
  await click('node_down/lay_btn/btn_bz'); await sleep(200); await audit('04b-msg-bz'); await click('btn_exit'); await sleep(120);

  // 练功房：天数弹窗 → 原版 WLiangf 窗口（事件步进 + 奖励）
  await clickCard('练功房'); await audit('05-usedays'); await shot('05-usedays');
  await click('node_use_days/btn_confirm'); await sleep(280); await audit('06-liangf-win'); await shot('06-liangf-win');
  for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(60); }
  await audit('06b-liangf-reward'); await shot('06b-liangf-reward');
  await click('lay_btn/btn_confirm'); await sleep(150);

  // 藏经阁：固定天数确认 → 原版 WCangjg 窗口
  await clickCard('藏经阁'); await audit('07-usedays2'); await shot('07-usedays2');
  await click('node_use_days2/btn_confirm'); await sleep(280); await audit('08-cangjg-win'); await shot('08-cangjg-win');
  for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(60); }
  await audit('08b-cangjg-reward'); await shot('08b-cangjg-reward');
  await click('btn_confirm'); await sleep(150);

  // 信息 / 破境
  await click('node_down/lay_btn/btn_xx'); await sleep(240); await audit('09-xinxi'); await shot('09-xinxi');
  await click('node_info/node_pj/btn_pj'); await sleep(240); await audit('10-pojing'); await shot('10-pojing');
  await click('btn_back'); await sleep(120); // 破境返回大厅（信息窗口在进入破境时已关闭）

  // 功法：已修炼 / 未修炼 / 融合
  await click('node_down/lay_btn/btn_gf'); await sleep(240); await audit('11-gongfa-sy'); await shot('11-gongfa-sy');
  await click('node_btn/btn_wsy'); await sleep(200); await audit('12-gongfa-wsy'); await shot('12-gongfa-wsy');
  await click('node_btn/btn_rh'); await sleep(200); await audit('13-gongfa-rh'); await shot('13-gongfa-rh');
  await click('node_rh/btn_add_all'); await sleep(200); await audit('13b-gongfa-rh-selected');
  await click('node_btn/btn_sy'); await sleep(150);
  await click('btn_back'); await sleep(150);

  // 下月确认 + 月结
  await click('node_down/lay_btn/btn_xy'); await sleep(220); await audit('14-xiayue'); await shot('14-xiayue');
  await click('btn_confirm'); await sleep(280); await audit('15-month-end'); await shot('15-month-end');
  await click('btn_exit'); await sleep(150); await audit('16-hall-month2');

  // ===== 以下窗口需要先给存档塞一些物品（正常流程由未复刻玩法产出） =====
  await ev(`(function(){ var S=window.__og.state(), X=window.XXRS, D=X.D;
    function add(c){ X.addCl(S,c[0],c[1],c[2]); }
    X.addGong(S,11001); X.addGong(S,11002); X.addGong(S,11003);
    var a=X.addLs(S,21001); X.addLs(S,21002); X.addLs(S,21003); X.equipLs(S,a.sid,true);
    X.addLq(S,51001); X.addLq(S,52002);
    X.addDy(S,41001,3); X.addDy(S,42001,2); X.addDy(S,44001,2); X.addDy(S,45001,1); X.addDy(S,45002,1);
    X.addCl(S,'lc',31001,25); X.addCl(S,'lc',31002,5); X.addCl(S,'zc',61001,4); X.addCl(S,'zc',61005,3); X.addCl(S,'lh',201,6);
    S.bw[90101]={id:90101,lv:1,num:3}; S.sq[1001]={id:1001,lv:1}; S.yh.list.push(10001); S.ly[2001]={id:2001,num:2};
    X.recalc(S); X.rollActions(S); return 'seeded';
  })()`);
  await ev(`window.XXRS && (window.XXRS.rollActions(window.__og.state()), window.__og.refresh(), 1)`);
  await sleep(150); await audit('17-hall-seeded');

  // 灵兽
  await click('node_down/lay_btn/btn_ls'); await sleep(260); await audit('18-lingshou-sy'); await shot('18-lingshou-sy');
  await click('node_btn/btn_wsy'); await sleep(200); await audit('19-lingshou-wsy'); await shot('19-lingshou-wsy');
  await click('node_btn/btn_rh'); await sleep(200); await audit('20-lingshou-rh');
  await click('btn_exit'); await sleep(150);
  // 灵器
  await click('node_down/lay_btn/btn_lq'); await sleep(260); await audit('21-lingqi-sy'); await shot('21-lingqi-sy');
  await click('node_btn/btn_wsy'); await sleep(200); await audit('22-lingqi-wsy'); await shot('22-lingqi-wsy');
  await click('node_btn/btn_rh'); await sleep(200); await audit('23-lingqi-rh');
  await click('btn_exit'); await sleep(150);
  // 丹药
  await click('node_down/lay_btn/btn_dy'); await sleep(260); await audit('24-danyao'); await shot('24-danyao');
  await click('btn_exit'); await sleep(150);
  // 储物戒各页签
  await click('node_down/lay_btn/btn_cwj'); await sleep(260);
  for (const t of ['lc', 'zc', 'lh', 'bw', 'sq', 'yh', 'ly']) {
    await ev(`(function(){ var h=window.__og.layers().slice(-1)[0]; var b=h.root.querySelector('[data-tab="${t}"]'); if(b) b.click(); return !!b; })()`); await sleep(160);
    await audit('25-chuwj-' + t); if (t === 'lc') await shot('25-chuwj-lc');
  }
  await click('btn_exit'); await sleep(150);
  // 宗门
  await click('node_down/lay_btn/btn_zm'); await sleep(260); await audit('26-zongmen'); await shot('26-zongmen');
  await click('btn_exit'); await sleep(150);
  // 受伤状态 + WHurt
  await ev(`(function(){ var S=window.__og.state(); S.hurtInfo.state=1; S.hurtInfo.day=2; window.__og.refresh(); return 1; })()`);
  await sleep(160); await audit('27-hall-hurt');
  await click('node_top/node_power/lay_power/btn_hurt'); await sleep(260); await audit('28-hurt'); await shot('28-hurt');
  await click('btn_over'); await sleep(150);

  // 行动结束后可能随机弹出 WXinjiaow（交往事件），先审一遍再关掉，避免挡住后续点击
  const dismissJw = async () => { for (let i = 0; i < 4; i++) { const top = await ev(`(function(){var L=window.__og.layers(); return L.length ? L[L.length-1].name : '';})()`); if (top !== 'WXinjiaow') break; await audit('jw-' + i); await click('btn_exit'); await sleep(90); } };
  await dismissJw();
  // ===== 各行动专属窗口（用审计钩子以引擎副本生成真实结果后打开） =====
  const openAudit = async (kind) => { await dismissJw(); const r = await ev(`(function(){ var h=window.__og.auditOpen(${JSON.stringify(kind)}); return h ? h.name : 'null'; })()`); await sleep(200); return r; };
  const layersNow = async () => await ev(`JSON.stringify(window.__og.layers().map(function(h){return h.name;}))`);
  // 地点探索：事件步进 → 发现灵兽 → 捕捉 / 击杀结果面板
  let r = await openAudit('WLocal'); await audit('30-local-events'); await shot('30-local-events');
  for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(60); }
  await audit('30b-local-find'); await shot('30b-local-find');
  // 击杀（引擎副本无 pending → 结果面板以失败文案呈现，但界面路径全走一遍）
  await click('node_res/node_find/btn_js'); await sleep(150); await audit('30c-local-js-result');
  await click('node_js/btn_confirm'); await sleep(120);
  // 捕捉
  r = await openAudit('WLocal');
  for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(40); }
  await click('node_res/node_find/btn_bz'); await sleep(150); await audit('30d-local-bz-result'); await shot('30d-local-bz-result');
  await click('node_bz/btn_confirm'); await sleep(120);
  // 采药
  await openAudit('WCaiyao'); await audit('31-caiyao-events'); await shot('31-caiyao-events');
  for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(50); }
  await audit('31b-caiyao-done'); await click('btn_confirm'); await sleep(150);
  // 炼丹：选择 → 结果
  await openAudit('WLiandf1'); await audit('32-liandf1'); await shot('32-liandf1');
  await click('node_layout/node_event_clone'); await sleep(60);
  await click('btn_confirm'); await sleep(250); await audit('33-liandf-win'); await shot('33-liandf-win');
  for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(50); }
  await audit('33b-liandf-reward'); await shot('33b-liandf-reward'); await click('btn_confirm'); await sleep(150);
  // 炼器：选择 → 结果
  await openAudit('WDuanzaofan1'); await audit('34-duanzaofan1'); await shot('34-duanzaofan1');
  await click('node_top/btn_slc'); await sleep(100); await audit('34b-duanzaofan1-slc');
  await click('node_top/node_slc'); await sleep(80);
  await click('btn_confirm'); await sleep(250); await audit('35-duanzaofan-win'); await shot('35-duanzaofan-win');
  for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(50); }
  await audit('35b-duanzaofan-reward'); await shot('35b-duanzaofan-reward'); await click('btn_confirm'); await sleep(150);
  // 宗门任务：选择 → 结果
  await ev(`(function(){ var S=window.__og.state(); S.actInfo.totalDays=30; S.actInfo.actList=[923]; return 1; })()`);
  await openAudit('WZongmenrenwu1'); await audit('36-renwu1'); await shot('36-renwu1');
  await click('node_rw/node_layout/node_event_clone'); await sleep(100);
  await click('btn_confirm'); await sleep(250); await audit('37-renwu-result'); await shot('37-renwu-result');
  for (let i = 0; i < 3; i++) { await click('btn_next'); await sleep(50); }
  await audit('37b-renwu-reward'); await click('btn_exit'); await sleep(120);
  // 破境丹选枚数 WXinxi2（把境界设为元婴初期，rate_dany=750、rate=7000 才有可服用的丹）
  await ev(`(function(){ var S=window.__og.state(); S.base.state=13; S.base.pjAdd=0; S.base.xiuwei=99999999; window.__og.refresh(); return 1; })()`);
  await click('node_down/lay_btn/btn_xx', 0); await sleep(200);
  await click('node_info/node_pj/btn_pj'); await sleep(200);
  await click('node_rate/btn_pj'); await sleep(220); await audit('38-xinxi2'); await shot('38-xinxi2');
  await ev(`(function(){ var h=window.__og.layers().slice(-1)[0]; var inp=h.find('slider').querySelector('input[type=range]'); inp.value=2; inp.dispatchEvent(new Event('input',{bubbles:true})); return inp.value; })()`);
  await audit('38b-xinxi2-max');
  await click('btn_confirm'); await sleep(200); await audit('38c-xinxi2-result'); await click('btn_exit'); await sleep(150);
  await click('btn_back'); await sleep(150);
  // 融合结果窗口（功法 / 灵兽 / 灵器）
  await click('node_down/lay_btn/btn_gf', 0); await sleep(220);
  await click('node_btn/btn_rh'); await sleep(150); await click('node_rh/btn_add_all'); await sleep(120); await click('node_rh/btn_rh'); await sleep(220);
  await audit('39-fuse-gongfa'); await shot('39-fuse-gongfa'); await click('btn_exit'); await sleep(120);
  await click('btn_back'); await sleep(150);
  await click('node_down/lay_btn/btn_ls', 0); await sleep(220);
  await click('node_btn/btn_rh'); await sleep(150); await click('node_rh/btn_add_all'); await sleep(120); await click('node_rh/btn_rh'); await sleep(220);
  await audit('40-fuse-lingshou'); await shot('40-fuse-lingshou'); await click('btn_exit'); await sleep(120);
  await click('btn_exit'); await sleep(150);
  await click('node_down/lay_btn/btn_lq', 0); await sleep(220);
  await click('node_btn/btn_rh'); await sleep(150); await click('node_rh/btn_add_all'); await sleep(120); await click('node_rh/btn_rh'); await sleep(220);
  await audit('41-fuse-lingqi'); await shot('41-fuse-lingqi'); await click('btn_exit'); await sleep(120);
  await click('btn_exit'); await sleep(150);

  // NPC：交往 / 新交往弹窗 / 突发事件信件
  await ev(`(function(){ window.__og.layers().slice().forEach(function(){}); return 1; })()`);
  await openAudit('Jiaowang'); await audit('42-jiaowang'); await shot('42-jiaowang');
  await click('node_btn/btn_sj'); await sleep(120); await audit('42b-jiaowang-sj'); await shot('42b-jiaowang-sj');
  await click('node_btn/btn_jb'); await sleep(120); await audit('42c-jiaowang-jb');
  await click('node_btn/btn_yl'); await sleep(120); await audit('42c2-jiaowang-yl');
  await click('node_btn/btn_my'); await sleep(120);
  await click('node_top/btn_slc'); await sleep(100); await audit('42d-jiaowang-slc'); await shot('42d-jiaowang-slc');
  await click('node_top/node_slc'); await sleep(80);
  await click('btn_exit'); await sleep(120);
  await dismissJw();
  await openAudit('Xinjiaow'); await audit('43-xinjiaow'); await shot('43-xinjiaow'); await click('btn_exit'); await sleep(100);
  await openAudit('Tufa'); await audit('44-tufa'); await shot('44-tufa');
  await click('btn_xz1'); await sleep(180); await audit('44b-tufa-result'); await shot('44b-tufa-result');
  await click('btn_exit'); await sleep(120);

  // ===== 玄榜：榜单 / 排名奖励 / 对决 / 结果 =====
  await openAudit('Xuanbang1'); await audit('45-xuanbang1'); await shot('45-xuanbang1');
  await click('btn_xbjl'); await sleep(180); await audit('46-xbjl'); await shot('46-xbjl');
  await click('btn_exit'); await sleep(140);
  const yzClicked = await ev(`(function(){ var h=window.__og.layers().slice(-1)[0]; var els=h.root.querySelectorAll('[data-path$="btn_yz"]'); for (var i=0;i<els.length;i++){ var e=els[i]; if (e.style.display!=='none' && e.offsetParent!==null){ e.click(); return 'ok'; } } return 'none'; })()`);
  if (yzClicked !== 'ok') console.log('WARN: 玄榜无可用挑战按钮:', yzClicked);
  await sleep(260); await audit('47-xuanbang-battle'); await shot('47-xuanbang-battle');
  for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(60); }
  await audit('47b-xuanbang-battle-done'); await shot('47b-xuanbang-battle-done');
  await click('btn_confirm'); await sleep(240); await audit('48-xuanbang-result'); await shot('48-xuanbang-result');
  await click('btn_over'); await sleep(280); await audit('49-xuanbang1-after'); await shot('49-xuanbang1-after');
  await click('btn_exit'); await sleep(150);

  // ===== 擂台战：挑战者列表 / 对决 / 结果 / 战后列表 =====
  await openAudit('Leitai1'); await audit('50-leitai1'); await shot('50-leitai1');
  await click('btn_yz'); await sleep(260); await audit('51-leitai-battle'); await shot('51-leitai-battle');
  for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(60); }
  await audit('51b-leitai-battle-done'); await shot('51b-leitai-battle-done');
  await click('btn_confirm'); await sleep(240); await audit('52-leitai-result'); await shot('52-leitai-result');
  await click('btn_over'); await sleep(280); await audit('53-leitai1-after'); await shot('53-leitai1-after');
  await click('btn_exit'); await sleep(160);

  // ===== 仙道大会：三选一列表 / 对决 / 战果 / 奖励 =====
  await openAudit('Xddh1'); await audit('54-xddh1'); await shot('54-xddh1');
  const xdYz = await ev(`(function(){ var h=window.__og.layers().slice(-1)[0]; var els=h.root.querySelectorAll('[data-path$="btn_yz"]'); for (var i=0;i<els.length;i++){ var e=els[i]; if (e.style.display!=='none' && e.offsetParent!==null){ e.click(); return 'ok'; } } return 'none'; })()`);
  if (xdYz !== 'ok') console.log('WARN: 仙道大会无可用挑战按钮:', xdYz);
  await sleep(260); await audit('55-xddh-battle'); await shot('55-xddh-battle');
  for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(60); }
  await audit('55b-xddh-battle-done'); await shot('55b-xddh-battle-done');
  await click('btn_confirm'); await sleep(240); await audit('56-xddh-result'); await shot('56-xddh-result');
  await click('btn_over'); await sleep(280); await audit('57-xddh1-after'); await shot('57-xddh1-after');
  await click('btn_exit'); await sleep(160);
  await openAudit('Xddh3'); await audit('58-xddh3'); await shot('58-xddh3');
  await click('btn_confirm'); await sleep(160);

  // ===== 拜访：进入确认 / 拜访对象空态 / 选人窗口 / 拜访面板 / 问候·切磋·挑衅 / 偷袭与击杀确认 =====
  await openAudit('Baifang6'); await audit('59-baifang6'); await shot('59-baifang6');
  await click('btn_confirm'); await sleep(240); await audit('60-baifang1-empty'); await shot('60-baifang1-empty');
  await ev(`(function(){ window.__og.state().bfInfo.count = 3; return 1; })()`); // 审计：给足行动次数，走完 问候/切磋/挑衅 三个分支
  await click('node_info1/btn_add'); await sleep(240); await audit('60b-baifang-pick'); await shot('60b-baifang-pick');
  const bfPick = await ev(`(function(){ var h=window.__og.layers().slice(-1)[0]; var els=h.root.querySelectorAll('[data-path$="/btn_0"]'); for (var i=0;i<els.length;i++){ var e=els[i]; if (e.style.display!=='none' && e.offsetParent!==null){ e.click(); return 'ok'; } } return 'none'; })()`);
  if (bfPick !== 'ok') console.log('WARN: 拜访选人无可用拜访按钮:', bfPick);
  await sleep(260); await audit('61-baifang1-target'); await shot('61-baifang1-target');
  await click('btn_wh'); await sleep(240); await audit('62-baifang-result'); await shot('62-baifang-result');
  await click('btn_over'); await sleep(150);
  await click('btn_qc'); await sleep(200); await audit('63-baifang-qc-confirm'); await shot('63-baifang-qc-confirm');
  await click('btn_confirm'); await sleep(260); await audit('64-baifang-qc-result'); await shot('64-baifang-qc-result');
  await click('btn_over'); await sleep(150);
  await click('btn_tx'); await sleep(240); await audit('65-baifang-tx-result'); await shot('65-baifang-tx-result');
  await click('btn_over'); await sleep(150);
  await click('btn_exit'); await sleep(180);
  await openAudit('Baifang5'); await audit('66-baifang-txi-confirm'); await shot('66-baifang-txi-confirm'); await click('btn_over'); await sleep(150);
  await openAudit('Baifang7'); await audit('67-baifang-js-confirm'); await shot('67-baifang-js-confirm'); await click('btn_over'); await sleep(150);

  // ===== 拍卖会：主窗口 / 勾选竞拍 / 结果（进入下一场）/ 第 2 场 / 终场结果 / 结束 =====
  const toggleEv = `(function(){ var hs=window.__og.layers(); var h=hs[hs.length-1]; var els=h.root.querySelectorAll('[data-path$="/New Toggle"]'); for (var i=0;i<els.length;i++){ var e=els[i]; if (e.offsetParent!==null && getComputedStyle(e).display!=='none'){ e.click(); return 'ok'; } } return 'none'; })()`;
  await openAudit('Paimaihang'); await audit('68-paimaihang'); await shot('68-paimaihang');
  let tg1 = await ev(toggleEv); if (tg1 !== 'ok') console.log('WARN: 拍卖会无可勾选商品:', tg1);
  await sleep(180); await audit('69-paimai-checked'); await shot('69-paimai-checked');
  await click('btn_confirm'); await sleep(280); await audit('70-paimai-result1'); await shot('70-paimai-result1');
  await click('btn_exit'); await sleep(280); await audit('71-paimaihang-stage2'); await shot('71-paimaihang-stage2');
  let tg2 = await ev(toggleEv); if (tg2 !== 'ok') console.log('WARN: 拍卖会第2场无可勾选商品:', tg2);
  await sleep(180); await audit('71b-paimai-checked2'); await shot('71b-paimai-checked2');
  await click('btn_confirm'); await sleep(280); await audit('72-paimai-result2'); await shot('72-paimai-result2');
  await click('btn_exit'); await sleep(300); await audit('73-paimai-after'); await shot('73-paimai-after');

  // ===== 游历：出发前选同伴（WYouli1）→ 邀请选人（WYouli2）→ 游历事件（WYouli）→ 奖励汇总（WYouli4）=====
  await openAudit('Youli1'); await audit('74-youli1'); await shot('74-youli1');
  const yAdd = await ev(`(function(){ var h=window.__og.layers().slice(-1)[0]; var els=h.root.querySelectorAll('[data-path$="spr_add"]'); for (var i=0;i<els.length;i++){ var e=els[i]; if (e.offsetParent!==null && getComputedStyle(e).display!=='none'){ e.click(); return 'ok'; } } return 'none'; })()`);
  if (yAdd !== 'ok') console.log('WARN: 游历无可用邀请槽:', yAdd);
  await sleep(280); await audit('75-youli-invite'); await shot('75-youli-invite');
  const yInv = await ev(`(function(){ var hs=window.__og.layers(); var h=hs[hs.length-1]; if(h.name!=='WYouli2') return 'nolayer:'+h.name; var els=h.root.querySelectorAll('[data-path$="/btn_0"]'); for (var i=0;i<els.length;i++){ var e=els[i]; if (e.offsetParent!==null && getComputedStyle(e).display!=='none' && e.style.display!=='none'){ e.click(); return 'ok'; } } return 'none'; })()`);
  if (yInv !== 'ok') console.log('WARN: 游历邀请无按钮:', yInv);
  await sleep(300);
  let yTop = await ev(`(function(){var L=window.__og.layers(); return L.length ? L[L.length-1].name : '';})()`);
  if (yTop === 'WYouli3') { await audit('75b-youli-refuse'); await shot('75b-youli-refuse'); await click('btn_over'); await sleep(180); yTop = await ev(`(function(){var L=window.__og.layers(); return L.length ? L[L.length-1].name : '';})()`); }
  if (yTop === 'WYouli2') { await click('btn_exit'); await sleep(180); }
  await audit('75c-youli1-after'); await shot('75c-youli1-after');
  await click('btn_confirm'); await sleep(300); await audit('76-youli'); await shot('76-youli');
  for (let step = 0; step < 24; step++) {
    const st = await ev(`(function(){ var S=window.__og.state(); if(!S.ylInfo || S.ylInfo.state===2) return 'done'; var h=window.__og.layers().slice(-1)[0]; if(h.name!=='WYouli') return 'nolayer:'+h.name; var rows=h.root.querySelectorAll('[data-path$="/lay_total/0"], [data-path$="/lay_total/1"], [data-path$="/lay_total/2"]'); for (var j=0;j<rows.length;j++){ var e=rows[j]; if(e.offsetParent!==null && e.style.pointerEvents==='auto' && e.style.display!=='none'){ e.click(); return 'clicked'; } } return 'no-button'; })()`);
    if (st !== 'clicked') break;
    await sleep(240);
  }
  await audit('76b-youli-progress'); await shot('76b-youli-progress');
  await click('btn_confirm'); await sleep(300); await audit('77-youli4'); await shot('77-youli4');
  await click('btn_over'); await sleep(300); await audit('78-youli-after'); await shot('78-youli-after');

  // ===== 秘境：列表 / 进入 / 破阵 / 开箱 / 遇怪 / 完成 =====
  await openAudit('Mijing1'); await audit('79-mijing1'); await shot('79-mijing1');
  const jrClicked = await ev(`(function(){ var h=window.__og.layers().slice(-1)[0]; var els=h.root.querySelectorAll('[data-path$="/btn_jr"]'); for (var i=0;i<els.length;i++){ var e=els[i]; if (e.offsetParent!==null){ e.click(); return 'ok'; } } return 'none'; })()`);
  if (jrClicked !== 'ok') console.log('WARN: 秘境无可用进入按钮:', jrClicked);
  await sleep(260); await audit('79b-mijing-enter'); await shot('79b-mijing-enter');
  await openAudit('Mijing'); await audit('80-mijing'); await shot('80-mijing');
  await openAudit('Mijing2'); await audit('81-mijing2'); await shot('81-mijing2');
  await click('btn_confirm1'); await sleep(300); await audit('82-mijing-after-poz'); await shot('82-mijing-after-poz');
  await openAudit('Mijing3'); await audit('83-mijing3'); await shot('83-mijing3');
  await click('btn_confirm1'); await sleep(300); await audit('84-mijing-after-box'); await shot('84-mijing-after-box');
  await openAudit('Mijing4'); await audit('85-mijing4'); await shot('85-mijing4');
  await click('btn_confirm1'); await sleep(300); await audit('86-mijing-after-pk'); await shot('86-mijing-after-pk');
  await openAudit('MijingDone'); await audit('87-mijing-done'); await shot('87-mijing-done');
  await click('btn_confirm'); await sleep(300); await audit('88-mijing-after'); await shot('88-mijing-after');

  // ===== 宗门试炼：开始窗 / 主窗 / 闯关 / 失败 / 奖励结算 =====
  await openAudit('Zongmensl1'); await audit('89-zongmensl1'); await shot('89-zongmensl1');
  await click('btn_confirm'); await sleep(260); await audit('90-zongmensl'); await shot('90-zongmensl');
  await ev("(function(){ var s=window.__og.state(); s.slInfo.curRate=1; var h=window.__og.layers().slice(-1)[0]; var els=h.root.querySelectorAll('[data-path$=\"/lay_btn/btn_next\"]'); for (var i=0;i<els.length;i++){ if (els[i].offsetParent!==null){ els[i].click(); return 'ok'; } } return 'none'; })()");
  await sleep(300); await audit('90b-zongmensl-next'); await shot('90b-zongmensl-next');
  await openAudit('Zongmensl2'); await audit('91-zongmensl-fail'); await shot('91-zongmensl-fail');
  await click('btn_exit'); await sleep(180);
  await openAudit('Zongmensl3'); await audit('92-zongmensl3'); await shot('92-zongmensl3');
  await click('btn_cofirm'); await sleep(300); await audit('93-zongmensl-after'); await shot('93-zongmensl-after');

  // ===== 藏宝阁：进入确认 / 主窗 / 摸宝结果 / 累计列表 / 次数用尽 / 离开 =====
  await openAudit('Cangbaoge1'); await audit('94-cangbaoge1'); await shot('94-cangbaoge1');
  await click('btn_confirm'); await sleep(260); await audit('95-cangbaoge'); await shot('95-cangbaoge');
  await click('btn_next'); await sleep(280); await audit('96-cangbaoge-result'); await shot('96-cangbaoge-result');
  await click('btn_over'); await sleep(240); await audit('96b-cangbaoge-list'); await shot('96b-cangbaoge-list');
  await click('btn_video'); await sleep(220); await audit('97-cangbaoge-video'); await shot('97-cangbaoge-video');
  await click('btn_next'); await sleep(280); await audit('97b-cangbaoge-result'); await shot('97b-cangbaoge-result');
  await click('btn_over'); await sleep(240);
  await click('btn_next'); await sleep(280); await audit('97c-cangbaoge-result2'); await shot('97c-cangbaoge-result2');
  await click('btn_over'); await sleep(240);
  await click('btn_next'); await sleep(300); await audit('98-cangbaoge-after'); await shot('98-cangbaoge-after');

  // ===== 宗门产业：主窗 / 无视 / 成功(×3) / 失败 =====
  await openAudit('Zongmenchanye'); await audit('99-zongmenchanye'); await shot('99-zongmenchanye');
  await click('btn_end'); await sleep(280); await audit('99b-zongmenchanye-skip'); await shot('99b-zongmenchanye-skip');
  await openAudit('Zongmenchanye1'); await audit('100-zongmenchanye-win'); await shot('100-zongmenchanye-win');
  await click('btn_video'); await sleep(280); await audit('100b-zongmenchanye-video'); await shot('100b-zongmenchanye-video');
  await openAudit('ZongmenchanyeLose'); await audit('101-zongmenchanye-lose'); await shot('101-zongmenchanye-lose');
  await click('btn_confirm'); await sleep(280); await audit('102-zongmenchanye-after'); await shot('102-zongmenchanye-after');

  // ===== 深渊魔窟 =====
  await openAudit('Shenyuan1'); await audit('103-shenyuan1'); await shot('103-shenyuan1');
  const syJr = await ev("(function(){ var h=window.__og.layers().slice(-1)[0]; var els=h.root.querySelectorAll('[data-path$=\"/btn_jr\"]'); for (var i=0;i<els.length;i++){ var e=els[i]; if (e.offsetParent!==null){ e.click(); return 'ok'; } } return 'none'; })()");
  if (syJr !== 'ok') console.log('WARN: shenyuan no enter button:', syJr);
  await sleep(280); await audit('104-shenyuan'); await shot('104-shenyuan');
  await openAudit('ShenyuanKillWin'); await audit('105-shenyuan-kill-win'); await shot('105-shenyuan-kill-win');
  await click('btn_sf'); await sleep(280); await audit('105b-shenyuan-after-sf'); await shot('105b-shenyuan-after-sf');
  await openAudit('ShenyuanKillLose'); await audit('106-shenyuan-kill-lose'); await shot('106-shenyuan-kill-lose');
  await click('btn_confirm'); await sleep(280); await audit('106b-shenyuan-after-lose'); await shot('106b-shenyuan-after-lose');
  await openAudit('ShenyuanEscape'); await audit('107-shenyuan-escape'); await shot('107-shenyuan-escape');
  await click('btn_over'); await sleep(280); await audit('107b-shenyuan-after-escape'); await shot('107b-shenyuan-after-escape');
  await openAudit('ShenyuanYh'); await audit('108-shenyuan-yh'); await shot('108-shenyuan-yh');
  await click('btn_exit'); await sleep(220);
  await openAudit('ShenyuanLh'); await audit('109-shenyuan-lh'); await shot('109-shenyuan-lh');
  await click('btn_confirm'); await sleep(240); await audit('109b-shenyuan-after-lh'); await shot('109b-shenyuan-after-lh');

  // ===== 宗门禁地 =====
  await openAudit('Zmjd'); await audit('110-zmjd-line1'); await shot('110-zmjd-line1');
  for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(70); }
  await sleep(200); await audit('111-zmjd-type1'); await shot('111-zmjd-type1');
  await click('btn_confirm'); await sleep(260); await audit('111b-zmjd-after1'); await shot('111b-zmjd-after1');
  await openAudit('Zmjd2'); for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(70); }
  await sleep(220); await audit('112-zmjd-type2'); await shot('112-zmjd-type2');
  await click('btn_confirm'); await sleep(260); await audit('112b-zmjd-after2'); await shot('112b-zmjd-after2');
  await openAudit('Zmjd3'); for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(70); }
  await sleep(220); await audit('113-zmjd-type3'); await shot('113-zmjd-type3');
  await click('btn_confirm'); await sleep(260); await audit('113b-zmjd-after3'); await shot('113b-zmjd-after3');
  await openAudit('Zmjd4'); for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(70); }
  await sleep(220); await audit('114-zmjd-type4'); await shot('114-zmjd-type4');
  await click('btn_js'); await sleep(280); await audit('114b-zmjd-result'); await shot('114b-zmjd-result');
  await click('btn_exit'); await sleep(260); await audit('114c-zmjd-after4'); await shot('114c-zmjd-after4');
  await openAudit('Zmjd5'); for (let i = 0; i < 4; i++) { await click('btn_next'); await sleep(70); }
  await sleep(220); await audit('115-zmjd-type5'); await shot('115-zmjd-type5');
  await click('btn_pz'); await sleep(280); await audit('115b-zmjd-result5'); await shot('115b-zmjd-result5');
  await click('btn_exit'); await sleep(260); await audit('115c-zmjd-after5'); await shot('115c-zmjd-after5');
  await openAudit('ZmjdWin'); await audit('116-zmjd-win'); await shot('116-zmjd-win');
  await click('btn_exit'); await sleep(240);
  await openAudit('ZmjdLose'); await audit('117-zmjd-lose'); await shot('117-zmjd-lose');
  await click('btn_exit'); await sleep(240);
  await openAudit('ZmjdEscape'); await audit('118-zmjd-escape'); await shot('118-zmjd-escape');
  await click('btn_over'); await sleep(260); await audit('118b-zmjd-after-escape'); await shot('118b-zmjd-after-escape');

  // 输出报告
  let total = 0;
  for (const tag in report) {
    const arr = report[tag];
    if (!arr.length) continue;
    console.log(`\n## ${tag}  (${arr.length})`);
    for (const x of arr) { total++; console.log(`  [${x.kind}${x.px ? ' ' + x.px + 'px' : ''}] ${x.layer || x.layer} :: ${x.path} :: "${x.text}"${x.box ? ' box ' + x.box + ' ' + (x.ov || '') : ''}`); }
  }
  console.log(`\n审计完成：${Object.keys(report).length} 个画面状态，违规 ${total} 处；JS 异常 ${jsErrors.length} 条`);
  if (jsErrors.length) console.log(jsErrors.join('\n'));
  fs.writeFileSync(path.join(SHOT, 'audit-report.json'), JSON.stringify({ report, jsErrors }, null, 1));
  if (total || jsErrors.length) process.exitCode = 2;
} catch (e) {
  console.error('AUDIT FAILED:', e.message);
  try { console.error('  trace:', trace.join(' -> ')); console.error('  layers:', await ev(`JSON.stringify(window.__og.layers().map(function(h){return h.name;}))`)); await shot('99-audit-fail'); } catch (e2) { }
  process.exitCode = 1;
} finally {
  try { ws && ws.close(); } catch (e) { }
  chrome.kill('SIGKILL'); server.kill('SIGKILL');
}
