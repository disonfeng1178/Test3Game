/* 原版 UI 复刻版 —— 游戏胶水层：用原版 prefab 还原界面，用 engine.js 驱动规则 */
(function () {
  'use strict';
  var E = window.XXRS, D = E.D, UI = window.OrigUI;
  var app = document.getElementById('app');
  var KEY = 'xxrs_orig_v1';
  var S = null, L = [], hall = null, CR = { form: 1, pin: 1, cands: null, chosen: -1, revive: 20, body: null };
  var PEND = null; // 弹窗临时数据
  window.addEventListener('error', function (e) { (window.__errs = window.__errs || []).push(String(e.message)); });

  /* ---------------- 基础工具 ---------------- */
  var COL = ['#000000', '#303030', '#36A800', '#2651AC', '#AC108D', '#DF8703', '#BE423D'];
  var PIN = ['下品', '中品', '上品', '极品', '变异'];
  var KIND = ['黄', '玄', '地', '天', '帝'];
  var ELEM = { 1: '金', 2: '木', 3: '水', 4: '火', 5: '土', 6: '通用' };
  function col(g) { return COL[Math.max(0, Math.min(6, g | 0))]; }
  function itemStr(text, grade) { return '<color=' + col(grade) + '>' + text + '</color>'; }
  function pinText(p) { return PIN[p - 1] || ''; }
  function kindText(k, p) { return (KIND[k - 1] || k) + '级' + pinText(p); }
  function elName(t) { return ELEM[t] || ('属性' + t); }
  function esc(s) { return String(s).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }); }
  function showVal(v) { // 原版 MPData.getShowValue
    v = parseFloat(v); var a = 0, t = '';
    var units = [[1e20, '垓'], [1e16, '京'], [1e12, '兆'], [1e8, '亿'], [1e5, '万']];
    for (var i = 0; i < units.length; i++) { if (Math.abs(v) >= units[i][0]) { a = v / units[i][0]; t = units[i][1]; break; } }
    if (!t) { if (String(v).indexOf('.') === -1) return String(v); a = v; }
    var d = String(a).split('.');
    if (d.length > 1 && d[1].length > 1 && parseInt(d[1][1]) > 0) return d[0] + '.' + d[1][0] + d[1][1] + t;
    if (d.length > 1 && d[1].length > 0 && parseInt(d[1][0]) > 0) return d[0] + '.' + d[1][0] + t;
    return d[0] + t;
  }
  // 元素 → 文本视觉层（含克隆的节点）
  function richNode(el) { if (!el) return null; return el._rich || (el.classList && el.classList.contains('og-richtext') ? el : el.querySelector('.og-richtext')); }
  function labelNode(el) { if (!el) return null; return el._label || (el.classList && el.classList.contains('og-label') ? el : el.querySelector('.og-label')); }
  function spanOf(vis) { return vis ? (vis._textSpan || vis.querySelector('span')) : null; }
  var fitScheduled = false;
  function scheduleFit() {
    if (fitScheduled || !window.requestAnimationFrame) return; fitScheduled = true;
    window.requestAnimationFrame(function () { fitScheduled = false; relayoutAll(); });
  }
  function setRich(el, html) { var sp = spanOf(richNode(el)); if (sp) sp.innerHTML = UI.richToHtml(String(html)); scheduleFit(); return !!sp; }
  function setLabel(el, text) { var sp = spanOf(labelNode(el)); if (sp) sp.innerHTML = esc(String(text)).replace(/\n/g, '<br>'); scheduleFit(); return !!sp; }
  // 给任意（含克隆的）节点元素设置文字：富文本节点按原版富文本解析，Label 节点按纯文本
  function elText(el, text) {
    if (!el) return;
    if (richNode(el)) { setRich(el, text); return; }
    setLabel(el, text);
  }
  function q(el, name) { return el.querySelector('[data-name="' + name + '"]'); }
  function qp(el, relPath) { // 在克隆元素内找原本 data-path 以 /relPath 结尾的节点
    var all = el.querySelectorAll('[data-path]'), suf = '/' + relPath;
    for (var i = 0; i < all.length; i++) if (all[i].dataset.path.endsWith(suf)) return all[i];
    return null;
  }
  function setSpriteSrc(sprEl, folder, name) {
    if (!sprEl) return;
    var img = sprEl.querySelector('img');
    if (img) { img.src = 'art/' + folder + '/' + name + '.png'; return; }
    var sv = sprEl.querySelector('.og-sprite');
    if (sv) sv.style.backgroundImage = 'url(art/' + folder + '/' + name + '.png)';
  }

  /* ---------------- 图层管理 ---------------- */
  function addLayer(name, opts) { var h = UI.render(name, opts || {}); app.appendChild(h.outer); L.push(h); fit(); try { UI.fitShrink(h.stage); } catch (e) { } return h; }
  function relayoutAll() { L.forEach(function (h) { try { UI.applyLayouts(h.stage); UI.fitShrink(h.stage); } catch (e) { } }); }
  function removeLayer(h) { var i = L.indexOf(h); if (i >= 0) L.splice(i, 1); h.destroy(); fit(); }
  function fit() {
    if (!L.length) return;
    var s = Math.min(window.innerWidth / 750, window.innerHeight / 1334);
    var tx = (window.innerWidth - 750 * s) / 2, ty = (window.innerHeight - 1334 * s) / 2;
    L.forEach(function (h) { h.fitStage(s, tx, ty); });
  }
  window.addEventListener('resize', fit);
  UI.onTextChange = function () { scheduleFit(); };

  /* ---------------- 存档 ---------------- */
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 忽略 */ } }
  function loadSave() { try { var raw = localStorage.getItem(KEY); if (raw) { var s = JSON.parse(raw); if (s && s.v === 1 && s.base && s.base.isInit) return s; } } catch (e) { } return null; }

  /* ---------------- 通用弹窗（原版 PActRes） ---------------- */
  function _stageSc() { try { return (document.querySelector('.og-stage').getBoundingClientRect().width / 750) || 1; } catch (e) { return 1; } }
  function _shrinkVis(vis, maxW, minFs) {
    if (!vis) return;
    var sp = spanOf(vis); if (!sp) return;
    try { var rg = document.createRange(); rg.selectNodeContents(sp); if (rg.getClientRects().length > 1) return; } catch (e) { return; }
    var sc = _stageSc(), fs = parseFloat(getComputedStyle(sp).fontSize) || 32;
    for (var i = 0; i < 6; i++) {
      var w = sp.getBoundingClientRect().width / sc;
      if (!w || w <= maxW || fs <= minFs) break;
      fs = Math.max(minFs, Math.floor(fs * maxW / w));
      sp.style.fontSize = fs + 'px'; vis.style.fontSize = fs + 'px';
    }
  }
  function fixActRes(h) {
    var lv = labelNode(h.find('New Label'));
    if (lv) { lv.style.fontSize = '36px'; _shrinkVis(lv, 280, 20); }
    var rt = richNode(h.find('richText_clone'));
    if (!rt) return;
    rt.style.top = '50%'; rt.style.bottom = 'auto'; rt.style.transform = 'translateY(-50%)'; rt.style.marginTop = '7px'; rt.style.height = '150px';
    rt.style.display = 'flex'; rt.style.alignItems = 'center'; rt.style.justifyContent = 'center';
    var rsp = spanOf(rt);
    if (rsp) {
      var H = rsp.getBoundingClientRect().height / _stageSc();
      if (H > 152) { var nfs = Math.max(18, Math.floor((parseFloat(getComputedStyle(rsp).fontSize) || 26) * 150 / H)); rsp.style.fontSize = nfs + 'px'; rt.style.fontSize = nfs + 'px'; }
    }
  }
  function msg(title, html, opts) {
    opts = opts || {};
    var h = addLayer('PActRes');
    h.setText('New Label', title);
    var tl = h.find('New Label'); tl.style.left = '-300px'; tl.style.width = '600px';
    var rt = richNode(h.find('richText_clone'));
    /*fixActRes*/ void 0;
    var rsp = spanOf(rt); rsp.style.width = '100%'; rsp.style.textAlign = 'center';
    rsp.innerHTML = UI.richToHtml(html);
    fixActRes(h);
    h.hide('btn_vedio');
    if (opts.btnText) spanOf(labelNode(h.find('btn_exit/Label'))).textContent = opts.btnText;
    h.on('btn_exit', function () { removeLayer(h); if (opts.onClose) opts.onClose(); });
    return h;
  }
  // 双按钮选择弹窗（复用 PActRes 的两个按钮）
  function choice(title, html, leftLabel, rightLabel, onLeft, onRight, mulLabel) {
    var h = addLayer('PActRes');
    h.setText('New Label', title);
    var tl = h.find('New Label'); tl.style.left = '-300px'; tl.style.width = '600px';
    var rt = richNode(h.find('richText_clone'));
    /*fixActRes*/ void 0;
    var rsp2 = spanOf(rt); rsp2.style.width = '100%'; rsp2.style.textAlign = 'center';
    rsp2.innerHTML = UI.richToHtml(html);
    fixActRes(h);
    function setBtn(btn, label, mul) {
      var el = h.find(btn); if (!el) return;
      if (mul) { var lm = q(el, 'label_mul'); if (lm) elText(lm, mul, mul); if (lm) lm.style.display = ''; var z = q(el, 'zjt02'); if (z) z.style.display = ''; }
      else { var lm2 = q(el, 'label_mul'); if (lm2) lm2.style.display = 'none'; var z2 = q(el, 'zjt02'); if (z2) z2.style.display = 'none'; }
      var lab = q(el, 'Label'); if (lab) elText(lab, label);
    }
    setBtn('btn_exit', leftLabel); setBtn('btn_vedio', rightLabel, mulLabel);
    h.on('btn_exit', function () { removeLayer(h); onLeft && onLeft(h); });
    h.on('btn_vedio', function () { removeLayer(h); onRight && onRight(h); });
    return h;
  }

  function crCss(el, map) { if (!el) return; Object.keys(map).forEach(function (k) { el.style.setProperty(k, map[k], 'important'); }); }

  /* ================= 角色创建：WLinggen ================= */
  function showLinggen() {
    CR.cands = null; CR.chosen = -1; CR.revive = 20;
    var h = addLayer('WLinggen');
    h.outer.classList.add('cr-root', 'cr-linggen');
    var rb1 = h.find('node_up/label_reborn'); if (rb1) rb1.style.width = '260px';
    var forms = [], seen = {};
    D.bodies.forEach(function (b) { if (!seen[b.form]) { seen[b.form] = true; forms.push({ form: b.form, name: b.name, num: b.num, pins: D.bodies.filter(function (x) { return x.form === b.form; }) }); } });
    h.hide('node_up/item_mod'); // 模板
    var selectEl = h.find('node_up/node_select');
    selectEl.dataset.manual = '1';
    var tpl = h.find('node_up/item_mod').cloneNode(true);
    selectEl.innerHTML = '';
    var pageEl = h.find('node_up/node_select_page');
    var pinEls = Array.prototype.slice.call(pageEl.children);
    var descEl = h.find('node_up/node_desc/New RichText');
    var formEls = [];

    function curForm() { return forms[CR.form - 1]; }
    function curBody() { return D.bodies.filter(function (b) { return b.form === CR.form && b.pin === CR.pin; })[0] || curForm().pins[0]; }

    function renderForms() {
      forms.forEach(function (f, idx) {
        var el = formEls[idx], locked = f.num > 0; // pjnum 恒为 0（原版实际锁死）
        el.classList.toggle('is-active', CR.form === f.form && !locked);
        el.style.opacity = locked ? 0.55 : 1;
        var des = qp(el, 'node_des'); if (des) des.style.opacity = 0;
      });
    }
    function renderPins() {
      var f = curForm();
      var PIN_COL = ['#D5DEE8', '#C2CCD8', '#7BD08A', '#6EA8F0', '#D98BE0', '#F0B25E', '#F08078'];
      pinEls.forEach(function (el, i) {
        var p = f.pins[i]; if (!p) return;
        var rowBg = qp(el, 'ixk07'); if (rowBg) rowBg.style.display = '';
        setRich(qp(el, 'New RichText'), '<color=' + (PIN_COL[p.grade] || PIN_COL[0]) + '>' + esc(pinText(p.pin) + p.name) + '</color><color=#8CA0B3>[消耗' + p.reborn_point + '重生点]</color>');
        el.classList.toggle('is-active', CR.pin === p.pin);
        el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
      });
      var body = curBody();
      setRich(descEl, body.des.split('|').map(function (x) { return x.split('&')[1] || x; }).join('\n'));
      spanOf(richNode(descEl)).style.textAlign = 'left';
      h.setText('node_up/label_reborn', '当前重生点 ' + CR.revive);
      h.setText('node_up/btn_video/label_video', '重生点+' + S_reviveTv());
    }
    function S_reviveTv() { return 20; }

    forms.forEach(function (f, idx) {
      var el = tpl.cloneNode(true);
      el.style.cssText = 'position:absolute;width:240px;height:86px;transform-origin:left bottom;transform:scale(0.58);cursor:pointer;';
      var colI = idx % 5, rowI = Math.floor(idx / 5);
      el.style.left = (12 + colI * 142) + 'px';
      el.style.bottom = (rowI === 0 ? 96 : 24) + 'px';
      if (f.num > 0) el.style.opacity = 0.55;
      var chipLabel = qp(el, 'New Label'); if (chipLabel) chipLabel.style.left = '72px';
      elText(qp(el, 'New Label'), f.name);
      elText(qp(el, 'node_des/label_des'), '获得A级评价' + f.num + '次后解锁');
      el.dataset.form = f.form;
      el.style.pointerEvents = 'auto';
      el.addEventListener('click', function () {
        if (f.num > 0) { // 未解锁：短暂提示
          var des = qp(el, 'node_des'); if (!des) return;
          des.style.transition = 'opacity .4s'; des.style.opacity = 1; setTimeout(function () { des.style.opacity = 0; }, 1200);
          return;
        }
        CR.form = f.form; CR.pin = 1; renderForms(); renderPins();
      });
      selectEl.appendChild(el); formEls.push(el);
    });

    pinEls.forEach(function (el) {
      el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
      el.addEventListener('click', function () {
        var page = h.find('node_up/node_select_page');
        var i = Array.prototype.indexOf.call(page.children, el);
        if (i >= 0) { CR.pin = curForm().pins[i].pin; renderPins(); }
      });
    });

    renderForms(); renderPins();
    crCss(labelNode(h.find('node_up/node_name/spr_bg/label')), { 'color': '#F2E8D5', 'font-weight': '600' });
    crCss(richNode(descEl), { 'color': '#E8DFCE' });
    crCss(labelNode(h.find('node_up/label_reborn')), { 'color': '#F2E8D5' });

    h.on('node_up/btn_video', function () { CR.revive += S_reviveTv(); renderPins(); });
    h.on('node_up/btn_next', function () {
      var body = curBody();
      if (CR.revive < body.reborn_point) return msg('提示', '重生点不足');
      CR.revive -= body.reborn_point; CR.body = body;
      removeLayer(h); showShenfen();
    });
    return h;
  }

  /* ================= 角色创建：WShenfen ================= */
  function showShenfen() {
    var h = addLayer('WShenfen');
    h.outer.classList.add('cr-root', 'cr-shenfen');
    var rb2 = h.find('node_up/label_reborn'); if (rb2) rb2.style.width = '260px';
    CR.cands = E.rollCandidates(E.newState()); CR.chosen = 0;
    var selectEl = h.find('node_up/node_select');
    var cards = Array.prototype.slice.call(selectEl.children).filter(function (el) { return el.dataset.name === 'node_clone'; });
    var lockRow = D.zmPos[0];
    var nmLabels = h.root.querySelectorAll('[data-path="WShenfen/node_up/node_name/spr_bg/label"]');
    if (nmLabels[0]) crCss(labelNode(nmLabels[0]), { 'color': '#F2E8D5', 'font-weight': '600' });
    if (nmLabels[1]) crCss(labelNode(nmLabels[1]), { 'color': '#93A6B8', 'font-weight': '400' });
    crCss(labelNode(h.find('node_up/label_reborn')), { 'color': '#F2E8D5' });
    function render() {
      cards.forEach(function (el, i) {
        var c = CR.cands[i]; if (!c) { el.style.display = 'none'; return; }
        el.style.display = '';
        el.classList.toggle('is-active', CR.chosen === i);
        el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
        var img = q(el, 'spr_photo').querySelector('img');
        if (img) { img.src = 'art/icon/' + c.photo + 'rr.png'; }
        elText(qp(el, 'name_label'), c.mz + '[' + (c.sex === 1 ? '男' : '女') + ']');
        elText(qp(el, 'power_label'), showVal(c.power));
        elText(qp(el, 'lucky_label'), showVal(c.lucky));
        elText(qp(el, 'zongmen_label'), c.sect + '  ' + lockRow.shenfen);
        elText(qp(el, 'salary_label'), showVal(c.salary));
        elText(qp(el, 'desc_label'), c.shenfenDesc);
        elText(qp(el, 'cost_label'), '消耗 ' + 0 + ' 重生点');
      });
      h.setText('node_up/label_reborn', '当前重生点 ' + CR.revive);
    }
    cards.forEach(function (el, i) {
      el.addEventListener('click', function () { CR.chosen = i; render(); });
    });
    h.on('node_up/btn_rerand', function () { CR.cands = E.rollCandidates(E.newState()); CR.chosen = 0; render(); });
    h.on('node_up/btn_video', function () { CR.revive += 20; render(); });
    h.on('node_up/btn_next', function () {
      var c = CR.cands[CR.chosen]; if (!c) return;
      S = E.newState();
      E.confirmCandidate(S, c, { linggen: CR.body.id, modOn: false });
      S.base.revivePoint = CR.revive;
      save(); removeLayer(h); enterHall();
    });
    render();
    return h;
  }

  /* ================= 主界面：VHall ================= */
  function dialogLine(d) {
    switch (d.key) {
      case 1: return '练功房修炼' + d.days + '天，修为+' + showVal(d.val);
      case 11: return '进入藏经阁，发现[' + itemStr(d.name, d.grade || 2) + ']';
      case 12: return '采药' + d.days + '天，得到' + d.val.map(function (v) { return itemStr(v.name, v.grade); }).join('、');
      case 9: return '炼丹' + d.days + '天，得到' + d.val.map(function (v) { return itemStr(v.name, v.grade) + 'x' + v.num; }).join('、');
      case 14: return '锻造' + d.days + '天，得到' + d.val.map(function (v) { return itemStr(v.name, v.grade) + 'x' + v.num; }).join('、');
      case 100: return '发放月俸' + showVal(d.val) + '灵石';
      case 201: return '本月储物戒宝物效果 修为+' + d.xiuwei + ' 灵石+' + d.lingshi;
      case 104: {
        var dl = (d.val && d.val[0]) || [0, 0], its = (d.val && d.val[1]) || [];
        var s104 = '本次拍卖消耗';
        if (dl[0] > 0) s104 += ' ' + dl[0] + '灵石';
        if (dl[1] > 0) s104 += ' ' + dl[1] + '仙玉';
        s104 += '得到' + its.map(function (it) { return '[' + kindText(it.kind, it.pin) + ']' + itemStr(it.name, it.grade) + '*' + it.num; }).join('，');
        return s104;
      }
      case 105: {
        var v5 = d.val || [0, 0];
        var s105 = v5[0] > v5[1] ? '本次宗门试炼，未通过任何关卡' : (v5[0] === v5[1] ? '本次宗门试炼，通过第' + v5[0] + '关' : '本次宗门试炼，通过第' + v5[0] + '~' + v5[1] + '关');
        return itemStr(s105, 6);
      }
      case 15: return String(d.val || '');
      case 16: return String(d.val || '');
      case 'renwu': return '耗时' + d.days + '天，处理' + (d.ok + d.fail) + '项宗门任务，' + d.ok + '项成功、' + d.fail + '项失败，获得' + d.gx + '贡献、' + d.ls + '灵石';
      case 'tip': return d.text;
    }
    return '';
  }

  function enterHall() {
    L.forEach(function (h) { h.destroy(); }); L = []; hall = null; PEND = null;
    hall = addLayer('VHall');
    try { hall.outer.classList.add('hall-theme', 'hall-' + (localStorage.getItem('xxrs_hall_theme') || 'b')); } catch (e) { hall.outer.classList.add('hall-theme', 'hall-b'); }
    var stSpr = hall.find('node_top/node_state').querySelector('.og-sprite'); if (stSpr) stSpr.style.display = 'none';
    wireHall(hall);
    refreshHall();
    relayoutAll();
  }

  function wireHall(h) {
    h.hide('node_clone_select');
    h.hide('richText_clone');
    h.find('node_top/node_action_select/New ScrollView/view/content').dataset.manual = '1';
    h.find('node_dialog/New ScrollView/view/content').dataset.manual = '1';
    h.hide('node_use_days'); h.hide('node_use_days2');
    h.hide('node_action_show');
    h.on('node_down/lay_btn/btn_tf', function () { openTufa(); });
    h.hide('node_top/node_action_select/btn_youjian');
    // 底部按钮
    h.on('node_down/lay_btn/btn_xx', function () { openWin('WXinxi'); });
    h.on('node_down/lay_btn/btn_gf', function () { openWin('WGongfa'); });
    h.on('node_down/lay_btn/btn_ls', function () { openWin('WLingshou'); });
    h.on('node_down/lay_btn/btn_jw', function () { openWin('WJiaowang'); });
    h.on('node_down/lay_btn/btn_zm', function () { openWin('WZongmen'); });
    h.on('node_down/lay_btn/btn_lq', function () { openWin('WLingqi'); });
    h.on('node_down/lay_btn/btn_dy', function () { openWin('WDanyao'); });
    h.on('node_down/lay_btn/btn_cwj', function () { openWin('WChuwj'); });
    h.on('node_down/lay_btn/btn_xy', function () {
      if (S.actInfo.totalDays > 0) showXiayue(); else doNextMonth();
    });
    h.on('node_down/lay_btn/btn_bz', function () { msg('评价', '「评价 / 天赐宝札」为原版平台评价活动，本次复刻未包含。'); });
    h.on('node_top/node_action_select/btn_shezhi', function () { msg('设置', '音效/存档码等设置未接入；清空存档请点画面右上角「重置」。'); });
    h.on('node_top/node_action_select/btn_cundang', function () { msg('存档', '当前进度已自动保存在本浏览器（localStorage）。'); });
    h.on('node_top/node_xianyu/btn_xy', function () { msg('仙玉', '仙玉充值/兑换在原版为内购入口，复刻版未包含。'); });
    h.on('node_top/node_power/lay_power/btn_hurt', function () { openWin('WHurt'); });
    // 天数选择弹窗
    var ud = h.find('node_use_days');
    wireDaysSlider(h, ud);
    h.on('node_use_days/btn_confirm', function () { if (PEND && PEND.act) { var a = PEND.act, d = PEND.days; h.hide('node_use_days'); PEND = null; execAction(a, d); } });
    h.on('node_use_days/ixnx', function () { h.hide('node_use_days'); PEND = null; });
    h.on('node_use_days2/btn_confirm', function () { if (PEND && PEND.act) { var a = PEND.act; h.hide('node_use_days2'); PEND = null; execAction(a, a.days); } });
    h.on('node_use_days2/btn_exit', function () { h.hide('node_use_days2'); PEND = null; });
  }

  function openWin(name) { if (WINS[name]) WINS[name](); else msg(name, '该窗口（' + name + '）尚未接入复刻版。'); }

  function refreshHall() {
    var h = hall; if (!h || !S) return;
    var b = S.base, st = E.stRow(S);
    var year = Math.ceil(b.gameTime / 12), month = b.gameTime % 12; if (month === 0) month = 12;
    h.setText('node_top/node_time/label_year', '第' + year + '年');
    h.setText('node_top/node_time/label_month', month + '月');
    h.setText('node_top/node_xiuwei/New Label', showVal(b.xiuwei));
    h.setText('node_top/node_lingshi/New Label', showVal(b.lingshi));
    h.setText('node_top/node_xianyu/New Label', showVal(b.xianyu));
    setRich(h.find('node_top/node_state/New RichText'), esc(b.mz) + '[' + itemStr(st.name, st.grade) + ']');
    h.setText('node_top/node_power/lay_power/New Label', showVal(E.power(S)));
    h.setColor && 0;
    var hurtNames = ['', '轻伤', '重伤', '致命伤'];
    if (S.hurtInfo.state > 0) { h.show('node_top/node_power/lay_power/btn_hurt', true); setRich(h.find('node_top/node_power/lay_power/btn_hurt'), '<color=#f53838>(' + hurtNames[S.hurtInfo.state] + ')</color>'); }
    else h.hide('node_top/node_power/lay_power/btn_hurt');
    h.setText('node_top/node_lucky/New Label', showVal(b.lucky));
    h.setText('node_top/node_action_select/label_cur/label_cur', '本月剩余' + S.actInfo.totalDays + '天');
    renderCards(h); renderDialog(h);
    if (S.tfData) h.show('node_down/lay_btn/btn_tf'); else h.hide('node_down/lay_btn/btn_tf');
    // 行动触发的随机交往事件：回到大厅（顶层只剩 VHall）时弹出 WXinjiaow
    if (S.pendingJw && L.length === 1 && L[0] === h) {
      var pj = S.pendingJw; S.pendingJw = null; save();
      openJwPopup(pj);
    }
  }

  function renderCards(h) {
    var content = h.find('node_top/node_action_select/New ScrollView/view/content');
    content.innerHTML = '';
    var ids = (S.actInfo.nextAct ? [S.actInfo.nextAct.id] : []).concat(S.actInfo.actList);
    var tpl = h.find('node_clone_select'); // 已隐藏的模板（仍在 DOM）
    // 模板被 display:none，clone 后恢复显示
    ids.forEach(function (id, idx) {
      var a = D.actions.filter(function (x) { return x.id === id; })[0]; if (!a) return;
      var card = tpl.cloneNode(true); card.style.display = '';
      var colN = idx % 3, rowN = Math.floor(idx / 3);
      card.style.left = (colN * 248 + 32) + 'px';
      card.style.bottom = 'auto';
      card.style.top = (rowN * 264 + 8) + 'px';
      card.style.pointerEvents = 'auto'; card.style.cursor = 'pointer';
      var locked = S.actInfo.nextAct && id === S.actInfo.nextAct.id;
      var btn = q(card, 'New Button');
      if (locked) {
        q(card, 'node_lock').style.display = '';
        qp(card, 'label_lock').querySelector('span').textContent = (S.actInfo.nextAct.months) + '个月后解锁';
        q(card, 'spr_time').style.display = 'none'; q(card, 'label_time').style.display = 'none';
        card.style.opacity = 0.85;
      } else {
        q(card, 'node_lock').style.display = 'none';
        if (a.days_add > 0) { q(card, 'spr_time').style.display = ''; q(card, 'label_time').style.display = ''; elText(q(card, 'label_time'), '自选时间'); }
        else if (a.days > 0) { q(card, 'spr_time').style.display = ''; q(card, 'label_time').style.display = ''; elText(q(card, 'label_time'), '耗时' + a.days + '天'); }
        else { q(card, 'spr_time').style.display = 'none'; q(card, 'label_time').style.display = 'none'; }
        var minD = a.days_add > 0 ? 1 : (a.form === 8 ? 0 : a.days);
        if (S.actInfo.totalDays < minD) { card.style.opacity = 0.5; }
      }
      elText(q(card, 'label_name'), a.name);
      setSpriteSrc(q(card, 'spr_icon'), 'icon', a.pic);
      card.addEventListener('click', function () {
        if (locked) return;
        var minD = a.days_add > 0 ? 1 : (a.form === 8 ? 0 : a.days);
        if (S.actInfo.totalDays < minD) return msg('提示', '本月剩余行动天数不足');
        onCardClick(a);
      });
      content.appendChild(card);
    });
  }

  function renderDialog(h) {
    var content = h.find('node_dialog/New ScrollView/view/content');
    if (!content) return;
    content.innerHTML = '';
    content.dataset.manual = '1'; content.style.top = '0px'; content.style.bottom = 'auto'; content.style.left = '0px';
    var tpl = h.find('richText_clone'); if (!tpl) return;
    var lines = S.dialog.map(dialogLine).filter(Boolean);
    var show = lines.slice(-4);
    var view = h.find('node_dialog/New ScrollView/view');
    content.dataset.manual = '1'; content.style.top = '8px'; content.style.bottom = 'auto'; content.style.left = '0px'; content.style.right = 'auto'; content.style.transform = 'none';
    var sc = 1; try { sc = (h.stage.getBoundingClientRect().width / 750) || 1; } catch (e) { }
    var y = 0;
    show.forEach(function (line) {
      var el = tpl.cloneNode(true);
      el.style.display = ''; el.style.position = 'absolute'; el.style.left = '0px'; el.style.right = 'auto'; el.style.bottom = 'auto';
      el.style.top = y + 'px'; el.style.width = '700px'; el.style.height = 'auto'; el.style.whiteSpace = 'normal';
      var rvl = richNode(el) || labelNode(el);
      if (rvl) { rvl.style.whiteSpace = 'normal'; rvl.style.height = 'auto'; rvl.style.transform = 'none'; rvl.style.top = '0px'; }
      var sp = rvl ? spanOf(rvl) : null;
      if (sp) { sp.innerHTML = UI.richToHtml(line); sp.style.whiteSpace = 'normal'; }
      content.appendChild(el);
      var lh = 34;
      if (sp) { var hh = sp.getBoundingClientRect().height / sc; if (hh > 0) lh = Math.max(30, Math.ceil(hh) + 4); }
      el.style.top = y + 'px'; el.style.height = lh + 'px'; el.style.transform = 'none'; if (rvl) rvl.style.height = lh + 'px';
      el._lh = lh;
      y += lh + 4;
    });
    while (content.children.length > 1 && y > 124) { var f0 = content.firstChild; y -= ((f0._lh || 34) + 4); f0.remove(); }
    var ty = 0;
    for (var ci = 0; ci < content.children.length; ci++) { var ce = content.children[ci]; ce.style.top = ty + 'px'; ty += (ce._lh || 34) + 4; }
    y = ty;
    content.style.height = Math.max(132, y) + 'px';
    if (view) { view.style.height = '132px'; view.style.top = '0px'; view.style.bottom = 'auto'; view.style.transform = 'none'; view.style.overflowY = 'hidden'; view.style.overflowX = 'hidden'; try { view.scrollTop = 0; } catch (e) { } }
  }

  /* ---------------- 天数选择弹窗 ---------------- */
  function wireDaysSlider(h, ud) {
    var sliderNode = q(ud, 'New Slider');
    var input = document.createElement('input');
    input.type = 'range'; input.min = 1; input.max = 30; input.value = 1; input.step = 1;
    input.style.cssText = 'position:absolute;left:0;top:-10px;width:100%;height:44px;margin:0;accent-color:#d8b36a;cursor:pointer;';
    sliderNode.appendChild(input);
    input.addEventListener('input', function () {
      if (!PEND) return;
      PEND.days = parseInt(input.value, 10);
      h.setText('node_use_days/label_cur', '本次' + PEND.key + PEND.days + '天');
    });
  }
  function showUseDays(a) {
    var h = hall, ud = h.find('node_use_days');
    var key = a.form === 2 ? '修炼' : a.form === 4 ? '采药' : '进入';
    PEND = { act: a, days: 1, key: key };
    var input = q(ud, 'New Slider').querySelector('input[type=range]');
    input.min = 1; input.max = S.actInfo.totalDays; input.value = 1;
    h.setText('node_use_days/label_min', '1天');
    h.setText('node_use_days/label_max', S.actInfo.totalDays + '天');
    h.setText('node_use_days/label_cur', '本次' + key + '1天');
    h.setText('node_use_days/label_des', ({ 1: '进入藏经阁可获得功法', 2: '修炼时间越长，获得修为越多', 3: '进入时间越长，越容易发现极品灵兽', 4: '采药时间越长，收获越多', 7: '进入拍卖会可参与竞拍', 17: '进入宗门禁地有机会获得神器' })[a.form] || '');
    ud.style.display = '';
  }
  function showUseDays2(a) {
    var h = hall, ud = h.find('node_use_days2');
    PEND = { act: a };
    h.setText('node_use_days2/label_title', a.name);
    h.setText('node_use_days2/lay_des/label_cur/label_cur', '每次耗时' + a.days + '天');
    h.setText('node_use_days2/lay_des/label_des/label_des', ({ 1: '进入藏经阁可获得功法', 2: '修炼时间越长，获得修为越多', 3: '进入时间越长，越容易发现极品灵兽', 4: '采药时间越长，收获越多', 7: '进入拍卖会可参与竞拍', 17: '进入宗门禁地有机会获得神器' })[a.form] || '');
    ud.style.display = '';
  }

  /* ---------------- 行动入口 ---------------- */
  function onCardClick(a) {
    if (a.form === 15) return startXuanbang(a);
    if (a.form === 12) return startLeitai(a);
    if (a.form === 18) return startXddh(a);
    if (a.form === 19) return startBaifang(a);
    if (a.form === 9) return startYouli(a);
    if (a.form === 11) return startMijing(a);
    if (a.form === 10) return startZongmensl(a);
    if (a.form === 13) return startCangbaoge(a);
    if (a.form === 14) return startZongmenchanye(a);
    if (a.form === 16) return startShenyuan(a);
    if (a.form === 17 && S.jdInfo && S.jdInfo.state === 1) return startZmjd(a);
    if (a.form === 7 && S.pmhInfo && S.pmhInfo.state === 1) return startPaimaihang(a);
    if (E.UNSUPPORTED[a.form]) return msg('未复刻', '「' + E.UNSUPPORTED[a.form] + '」在原版依赖 NPC / 独立子系统，本次复刻未包含（点击不消耗天数）。');
    if (a.form === 5) return winLiandf1(a);
    if (a.form === 6) return winDuanzaofan1(a);
    if (a.form === 8) return startRenwu(a);
    if (a.days_add === 0) showUseDays2(a); else showUseDays(a);
  }

  function execAction(a, days) {
    var res;
    if (a.form === 1) {
      res = E.startAction(S, a.id); if (!res.ok) return msg('提示', res.msg);
      save(); var w1 = winCangjg(res); refreshHall(); return w1;
    }
    if (a.form === 2) {
      res = E.startAction(S, a.id, { days: days }); if (!res.ok) return msg('提示', res.msg);
      save(); var w2 = winLiangf(res); refreshHall(); return w2;
    }
    if (a.form === 3) {
      res = E.startAction(S, a.id, { days: days }); if (!res.ok) return msg('提示', res.msg);
      save(); var w3 = winLocal(res, days); refreshHall(); return w3;
    }
    if (a.form === 4) {
      res = E.startAction(S, a.id, { days: days }); if (!res.ok) return msg('提示', res.msg);
      save(); var w4 = winCaiyao(res); refreshHall(); return w4;
    }
    if (a.form === 7) return startPaimaihang(a);
    if (a.form === 17) return startZmjd(a);
    msg('提示', '该行动尚未接入');
  }
  function finishActRefresh() { save(); refreshHall(); }

  /* ---------------- 下月 ---------------- */
  function showXiayue() {
    var h = addLayer('WXiayue');
    h.setText('node_gf/label_name', '本月尚有' + S.actInfo.totalDays + '天未安排任何行动，您确定要进入下月吗？');
    h.on('btn_confirm', function () { removeLayer(h); doNextMonth(); });
    h.on('btn_over', function () { removeLayer(h); });
  }
  function doNextMonth() {
    var prev = S.dialog.splice(0);
    E.nextMonth(S);
    var cur = S.dialog.splice(0);
    save(); refreshHall();
    var lines = prev.concat(cur).map(dialogLine).filter(Boolean);
    msg('第' + (S.base.gameTime - 1) + '月结算', lines.length ? lines.join('\n') : '平静的一个月。');
  }

  /* ================= 信息窗口 WXinxi ================= */
  function winXinxi() {
    var h = addLayer('WXinxi');
    var b = S.base, bd = E.bodyOf(S), st = E.stRow(S), info = E.breakInfo(S);
    setLabel(h.find('node_info/lay_info/node_name/label_name'), b.mz);
    setLabel(h.find('node_info/lay_info/node_power/label_power'), showVal(E.power(S)));
    setLabel(h.find('node_info/lay_info/node_lucky/label_lucky'), b.lucky);
    setRich(h.find('node_info/lay_info/node_linggen/label_linggen'), itemStr(pinText(bd.pin) + bd.name, bd.grade));
    setRich(h.find('node_info/lay_info/node_state/label_state'), itemStr(st.name, st.grade));
    setLabel(h.find('node_info/lay_info/node_xiuwei/lay_xw/label_cur'), showVal(b.xiuwei));
    setLabel(h.find('node_info/lay_info/node_xiuwei/lay_xw/label_total'), info.max ? '' : '/' + showVal(info.cost));
    setLabel(h.find('node_info/node_pj/label_rate'), '成功率 ' + ((info.rate + b.pjAdd + (info.modBreak || 0)) / 100) + '%');
    h.show('node_info/node_pj', !info.max); h.show('node_info/node_max', !!info.max);
    var zr = E.zmRow(S, b.zhiwei) || D.zmPos[0];
    setLabel(h.find('node_zm/lay/label_zm/label_zm'), S.zm.zmmz);
    setRich(h.find('node_zm/lay/label_pos/label_pos'), itemStr(zr.shenfen, zr.grade));
    setLabel(h.find('node_zm/lay/label_salary/lay_salary/label_salary'), showVal(b.salary + b.cysalary));
    var dEl = h.find('node_zm/label_des/label_des'); setLabel(dEl, b.desc || ''); var dl = labelNode(dEl); dl.style.whiteSpace = 'pre-wrap'; dl.style.height = 'auto'; dl.style.alignItems = 'flex-start';
    var lb = 'lay_bag/';
    setLabel(h.find(lb + 'total_gf/label_num'), S.gf.list.length + '本'); setLabel(h.find(lb + 'cur_gf/label_num'), S.gf.list.filter(function (x) { return x.use === 1; }).length + '本');
    setLabel(h.find(lb + 'total_ls/label_num'), S.ls.list.length + '只'); setLabel(h.find(lb + 'cur_ls/label_num'), S.ls.list.filter(function (x) { return x.use === 1; }).length + '只');
    setLabel(h.find(lb + 'total_lq/label_num'), S.lq.list.length + '件'); setLabel(h.find(lb + 'cur_lq/label_num'), S.lq.list.filter(function (x) { return x.use === 1; }).length + '件');
    setLabel(h.find(lb + 'total_dy/label_num'), Object.keys(S.dy).length + '枚'); setLabel(h.find(lb + 'cur_dy/label_num'), b.useDy + '枚');
    h.on('node_info/lay_info/node_linggen/label_linggen', function () { msg('灵根', bd.name + '（' + pinText(bd.pin) + '）\n' + bd.des.split('|').map(function (x) { return x.split('&')[1] || x; }).join('\n')); });
    h.on('node_info/lay_info/node_name/btn_name', function () { msg('改名', '改名功能未接入复刻版。'); });
    h.on('node_info/node_pj/btn_pj', function () { removeLayer(h); winXinxi1(); });
    h.on('btn_back', function () { removeLayer(h); refreshHall(); });
    return h;
  }

  /* ================= 破境窗口 WXinxi1 ================= */
  function winXinxi1() {
    var h = addLayer('WXinxi1');
    function render() {
      var info = E.breakInfo(S), b = S.base, st = E.stRow(S);
      setRich(h.find('node_top/node_cur/label_name'), info.max ? itemStr(st.name, st.grade) : itemStr(st.name, st.grade));
      h.show('node_top/node_next', !info.max);
      h.show('btn_confirm', !info.max);
      if (info.max) { setRich(h.find('node_top/node_cur/label_name'), itemStr(st.name, st.grade) + '（已满境）'); return; }
      var nx = info.next;
      setRich(h.find('node_top/node_next/label_name'), itemStr(nx.name, nx.grade));
      setRich(h.find('node_power/lay_item/label_power'), '+' + showVal(nx.power)); // 境界基础战力增加
      var upStr = function (now, before) { return now + ' [+' + (now - before) + ']'; };
      setRich(h.find('node_gf/lay_item/label_num'), '可修炼功法上限 ' + upStr(nx.gong_num, st.gong_num));
      setRich(h.find('node_ls/lay_item/label_num'), '可出战灵兽上限 ' + upStr(nx.shou_num, st.shou_num));
      setRich(h.find('node_lq/lay_item/label_num'), '可使用灵器上限 ' + upStr(nx.lingq_num, st.lingq_num));
      var pmh = h.find('node_pmh/lay_item/label_num'); if (pmh) setRich(pmh, '可进入拍卖会场次 ' + upStr(nx.pmh_num, st.pmh_num));
      setLabel(h.find('node_cost/lay_item/label_xw'), showVal(info.cost));
      setLabel(h.find('node_rate/lay_item/label_rate'), '破境成功率 ' + ((info.rate + b.pjAdd + (info.modBreak || 0) + info.extra) / 100) + '%');
      setLabel(h.find('node_gf/label_des'), '破境失败境界不变');
    }
    h.show('node_top/node_next/label_name', true);
    render();
    h.on('node_rate/btn_pj', function () {
      var info = E.breakInfo(S);
      if (info.max) return;
      if (info.pillMax <= 0) return msg('提示', info.pills ? '当前突破成功率已满，无需再服用破境丹' : '没有破境丹（可在炼丹时随机获得）');
      winXinxi2(function () { save(); render(); });
    });
    h.on('btn_confirm', function () {
      var before = E.power(S);
      var r = E.doBreak(S);
      if (!r.ok) return msg('提示', r.msg);
      removeLayer(h);
      var after = E.power(S);
      if (r.success) {
        var h3 = addLayer('WXinxi3');
        setRich(h3.find('node_info/node_name/label_name'), '恭喜境界提升至' + itemStr(r.stateName, D.states[r.newState - 1].grade));
        setRich(h3.find('node_power/lay_item/label_power'), '+' + showVal(Math.max(0, after - before)));
        var ns = D.states[r.newState - 1];
        setRich(h3.find('node_gf/lay_item/label_num'), '可修炼功法上限 ' + ns.gong_num);
        setRich(h3.find('node_ls/lay_item/label_num'), '可出战灵兽上限 ' + ns.shou_num);
        setRich(h3.find('node_lq/lay_item/label_num'), '可使用灵器上限 ' + ns.lingq_num);
        var p3 = h3.find('node_pmh/lay_item/label_num'); if (p3) setRich(p3, '可进入拍卖会场次 ' + ns.pmh_num);
        h3.on('btn_over', function () { removeLayer(h3); save(); refreshHall(); });
      } else {
        var h4 = addLayer('WXinxi4');
        h4.on('btn_over', function () { removeLayer(h4); save(); refreshHall(); });
      }
    });
    h.on('btn_back', function () { removeLayer(h); });
    return h;
  }

  /* ================= 功法窗口 WGongfa ================= */
  function winGongfa() {
    var h = addLayer('WGongfa');
    ['node_sy', 'node_wsy'].forEach(function (k) { h.find(k + '/New ScrollView/view/content').dataset.manual = '1'; });
    h.find('node_rh/lay_value').dataset.manual = '1';
    var tplCard = h.find('node_clone_sy').cloneNode(true);
    h.hide('node_clone_sy');
    h.hide('node_rh');
    var fuseSel = [], curTab = 'sy';
    var listView = { sy: null, wsy: null };
    function tabs() {
      ['sy', 'wsy', 'rh'].forEach(function (k) {
        var t = h.find('node_btn/btn_' + k); if (!t) return;
        q(t, 'spr_wxz').style.display = (k === curTab) ? 'none' : '';
        var rd = q(t, 'node_red'); if (rd) rd.style.display = 'none';
        t.style.opacity = (k === curTab) ? 1 : 0.82;
      });
      h.show('node_sy', curTab === 'sy'); h.show('node_wsy', curTab === 'wsy'); h.show('node_rh', curTab === 'rh');
    }
    function descText() {
      var bd = E.bodyOf(S);
      return pinText(bd.pin) + bd.name + '：' + bd.des.split('|').map(function (x) { return x.split('&')[1] || x; }).filter(function (x) { return /功法|属性/.test(x); }).join('；');
    }
    function card(el, it, cfg, equipped) {
      var g = cfg.gong, up = D.gongUp[it.id];
      setRich(q(el, 'label_name'), itemStr(g.name, g.grade));
      setLabel(q(el, 'label_pin'), kindText(g.kind, g.pin));
      setLabel(q(el, 'label_lv'), it.lv > 0 ? ('第' + it.lv + '层') : '未修炼');
      setLabel(q(el, 'label_power'), showVal(it.lv > 0 ? up[it.lv - 1].power : up[0].power));
      var btn = q(el, 'btn_xiulian'), red = q(btn, 'node_red');
      red.style.display = cfg.can ? '' : 'none';
      spanOf(labelNode(q(btn, 'Label'))).textContent = it.lv === 0 ? '修炼' : '升层';
      btn.style.opacity = cfg.can ? 1 : 0.5;
      btn.style.pointerEvents = 'auto'; btn.style.cursor = 'pointer';
      var lx = q(el, 'lay_xiuwei'), maxEl = q(el, 'spr_max'), lm = q(el, 'label_max');
      if (it.lv === 0) {
        maxEl.style.display = 'none';
        if (cfg.typeOk) { lx.style.display = ''; setLabel(q(el, 'label_xiuwei'), showVal(cfg.cost)); lm.style.display = 'none'; }
        else { lx.style.display = 'none'; lm.style.display = ''; setRich(lm, '该功法属性与自身灵根不匹配'); }
      } else if (cfg.max) {
        lx.style.display = 'none'; maxEl.style.display = ''; spanOf(labelNode(q(maxEl, 'Label'))).textContent = '已满';
        lm.style.display = ''; setRich(lm, '最多可修炼至' + E.bodyOf(S).gongfa_lv + '层');
      } else {
        lx.style.display = ''; maxEl.style.display = 'none'; lm.style.display = 'none';
        setLabel(q(el, 'label_xiuwei'), showVal(cfg.cost));
      }
      q(el, 'btn_yiwang').style.display = 'none'; // 遗忘未接入
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        var r = it.lv === 0 ? E.practiceGong(S, it.sid) : E.levelGong(S, it.sid);
        if (!r.ok) return msg('提示', r.msg, { onClose: function () { refreshList(); } });
        save(); refreshList(); refreshHall();
      });
      el.style.pointerEvents = 'auto';
    }
    function renderList(which) {
      var panel = 'node_' + which, mode = which === 'sy' ? 1 : 0;
      var content = h.find(panel + '/New ScrollView/view/content');
      var view = h.find(panel + '/New ScrollView/view');
      content.innerHTML = '';
      var items = S.gf.list.filter(function (x) { return x.use === mode; });
      content.style.transform = 'translateY(0px)';
      var off = 0, maxOff = Math.max(0, items.length * 178 - 880);
      items.forEach(function (it, idx) {
        var el = tplCard.cloneNode(true); el.style.display = '';
        el.style.left = '-43px'; el.style.bottom = 'auto'; el.style.top = (idx * 178) + 'px';
        card(el, it, E.gongCfg(S, it.sid), which);
        content.appendChild(el);
      });
      if (!items.length) { /* 空列表时保留 desc 提示 */ }
      view.style.overflowY = 'auto'; view.style.overflowX = 'hidden';
      // 让内容可滚动：把 content 高度撑开以便原生滚动
      content.style.height = Math.max(890, items.length * 178) + 'px';
      content.style.bottom = 'auto'; content.style.top = '0px';
      setLabel(h.find(panel + '/label_desc'), descText() + (items.length ? '' : '（暂无）')); richTop(h.find(panel + '/label_desc'));
      listView[which] = view;
    }
    function refreshList() { if (curTab === 'sy' || curTab === 'wsy') renderList(curTab); else renderFuse(); }
    function renderFuse() {
      var lay = h.find('node_rh/lay_value');
      var clones = Array.prototype.slice.call(lay.children);
      var tpl = clones[0]; clones.forEach(function (c) { c.style.display = 'none'; });
      // 清掉旧的动态卡片
      Array.prototype.slice.call(lay.querySelectorAll('[data-dyn="1"]')).forEach(function (c) { c.remove(); });
      var items = S.gf.list.filter(function (x) { return x.use === 0; });
      fuseSel = fuseSel.filter(function (sid) { return items.some(function (x) { return x.sid === sid; }); });
      items.forEach(function (it, idx) {
        var g = D.gong[it.id];
        var el = tpl.cloneNode(true); el.style.display = ''; el.dataset.dyn = '1';
        var col = idx % 2, row = Math.floor(idx / 2);
        el.style.left = (col === 0 ? -66 : 214) + 'px'; el.style.bottom = 'auto'; el.style.top = (row * 212) + 'px';
        el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
        el.style.filter = fuseSel.indexOf(it.sid) >= 0 ? 'drop-shadow(0 0 8px #ffd27a)' : '';
        var nm = el.querySelector('[data-name="label_name"]'); setRich(nm, itemStr(g.name, g.grade));
        setRich(el.querySelector('[data-name="label_pin"]'), '印记 ' + g.mark);
        var addBtn = q(el, 'node_add'); addBtn.style.pointerEvents = 'auto';
        el.addEventListener('click', function () {
          var i = fuseSel.indexOf(it.sid); if (i >= 0) fuseSel.splice(i, 1); else fuseSel.push(it.sid);
          renderFuse();
        });
        lay.appendChild(el);
      });
      var btn = h.find('node_rh/btn_rh'); btn.style.pointerEvents = 'auto'; btn.style.opacity = fuseSel.length >= 2 ? 1 : 0.5;
      setLabel(h.find('node_rh/label_jl'), fuseSel.length ? '已选' + fuseSel.length + '本，总印记' + fuseSel.reduce(function (a, sid) { var it = S.gf.list.filter(function (x) { return x.sid === sid; })[0]; return a + (it ? D.gong[it.id].mark : 0); }, 0) : '进行融合最少需要2本功法');
    }
    ['sy', 'wsy', 'rh'].forEach(function (k) {
      h.on('node_btn/btn_' + k, function () { curTab = k; tabs(); if (k === 'rh') renderFuse(); else renderList(k); });
    });
    h.on('node_rh/btn_add_all', function () { fuseSel = S.gf.list.filter(function (x) { return x.use === 0; }).map(function (x) { return x.sid; }); renderFuse(); });
    h.on('node_rh/btn_rh', function () {
      if (fuseSel.length < 2) return msg('提示', '进行融合最少需要2本功法');
      var r = E.fuse(S, 1, fuseSel.slice());
      if (!r.ok) return msg('提示', r.msg);
      fuseSel = []; save(); refreshHall(); renderFuse();
      winFuseResult(1, r);
    });
    h.on('btn_back', function () { removeLayer(h); refreshHall(); });
    tabs(); renderList('sy');
    return h;
  }

  /* ---------------- 确认弹窗（PActRes：取消 / 确定） ---------------- */
  function confirmBox(title, text, onOk) {
    var h = addLayer('PActRes');
    h.setText('New Label', title);
    var tl = h.find('New Label'); tl.style.left = '-300px'; tl.style.width = '600px';
    var rt = richNode(h.find('richText_clone'));
    /*fixActRes*/ void 0;
    var sp = spanOf(rt); sp.style.width = '100%'; sp.style.textAlign = 'center'; sp.innerHTML = UI.richToHtml(text);
    fixActRes(h);
    var vd = h.find('btn_vedio');
    spanOf(labelNode(q(h.find('btn_exit'), 'Label'))).textContent = '取 消';
    spanOf(labelNode(q(vd, 'Label'))).textContent = '确 定';
    var lm = q(vd, 'label_mul'); if (lm) lm.style.display = 'none'; var z = q(vd, 'zjt02'); if (z) z.style.display = 'none';
    h.on('btn_exit', function () { removeLayer(h); });
    h.on('btn_vedio', function () { removeLayer(h); if (onOk) onOk(); });
    return h;
  }
  function richTop(el) { // 多行描述文本从盒子顶部向下排（保留水平居中所需的 translateX）
    var r = richNode(el); if (!r) return;
    r.style.top = '0px'; r.style.bottom = 'auto';
    var tf = (r.style.transform || '').replace(/translateY\(-50%\)/, '').trim();
    r.style.transform = tf || 'none';
  }
  function bodyLines(bd, re) { return bd.des.split('|').map(function (x) { return x.split('&')[1] || x; }).filter(function (x) { return re.test(x); }); }

  /* ---------------- 灵兽 WLingshou / 灵器 WLingqi（共用结构） ---------------- */
  function winBagList(kind) {
    var isLs = kind === 'ls', name = isLs ? 'WLingshou' : 'WLingqi';
    var h = addLayer(name);
    var tplCard = h.find('node_clone_sy').cloneNode(true);
    h.hide('node_clone_sy'); h.hide('node_rh');
    h.find('node_sy/New ScrollView/view/content').dataset.manual = '1';
    h.find('node_wsy/New ScrollView/view/content').dataset.manual = '1';
    h.find('node_rh/lay_value').dataset.manual = '1';
    var curTab = 'sy', fuseSel = [];
    var table = isLs ? D.shou : D.lingq, pool = isLs ? D.shouPool : D.lingqPool;
    var upRow = function (id, lv) { return isLs ? E.shouUpRow(id, lv) : E.lingqUpRow(id, lv); };
    var list = function () { return isLs ? S.ls.list : S.lq.list; };
    var cfgOf = function (sid) { return isLs ? E.lsCfg(S, sid) : E.lqCfg(S, sid); };
    function tabs() {
      ['sy', 'wsy', 'rh'].forEach(function (k) {
        var t = h.find('node_btn/btn_' + k); if (!t) return;
        q(t, 'spr_wxz').style.display = (k === curTab) ? 'none' : '';
        var rd = q(t, 'node_red'); if (rd) rd.style.display = 'none';
        t.style.opacity = (k === curTab) ? 1 : 0.82;
      });
      h.show('node_sy', curTab === 'sy'); h.show('node_wsy', curTab === 'wsy'); h.show('node_rh', curTab === 'rh');
    }
    function refresh() { save(); refreshHall(); if (curTab === 'rh') renderFuse(); else renderList(curTab); }
    function card(el, it, equipped) {
      var c = cfgOf(it.sid), o = table[it.id], up = upRow(it.id, it.lv);
      setRich(q(el, 'label_name'), itemStr(o.name, o.grade));
      setLabel(q(el, 'label_pin'), kindText(o.kind, o.pin));
      setLabel(q(el, 'label_lv'), it.lv + '阶');
      setLabel(q(el, 'label_power'), showVal(up ? up.power : 0));
      var show = function (kk, on) { var e = q(el, kk); if (e) e.style.display = on ? '' : 'none'; };
      var bind = function (kk, fn) { var e = q(el, kk); if (!e) return; e.style.pointerEvents = 'auto'; e.style.cursor = 'pointer'; e.addEventListener('click', function (ev) { ev.stopPropagation(); fn(ev); }); };
      ['btn_xiulian', 'lay_lingshi', 'spr_max', 'label_max', 'btn_chuzhan', 'btn_xiu', 'btn_fang', 'btn_shou', 'btn_hui', 'btn_shiyong'].forEach(function (kk) { show(kk, false); });
      if (equipped) {
        // 已出战/已使用
        if (isLs) { show('btn_xiu', true); show('btn_fang', true); }
        else { show('btn_shou', true); show('btn_hui', true); }
        var r = E.promoteInfo ? null : null;
        if (c.max) { show('spr_max', true); }
        else {
          show('btn_xiulian', true); show('lay_lingshi', true);
          setLabel(q(el, 'label_lingshi'), showVal(c.cost.value));
          var red = q(q(el, 'btn_xiulian'), 'node_red'); if (red) red.style.display = c.can ? '' : 'none';
          q(el, 'btn_xiulian').style.opacity = c.can ? 1 : 0.55;
          bind('btn_xiulian', function () {
            var r2 = isLs ? E.levelLs(S, it.sid) : E.levelLq(S, it.sid);
            if (!r2.ok) return msg('提示', r2.msg, { onClose: refresh });
            refresh();
          });
        }
        if (isLs) bind('btn_xiu', function () { E.equipLs(S, it.sid, false); refresh(); });
        else bind('btn_shou', function () { E.equipLq(S, it.sid, false); refresh(); });
        bind(isLs ? 'btn_fang' : 'btn_hui', function () {
          confirmBox(isLs ? '放生' : '销毁', '确定要' + (isLs ? '放生' : '销毁') + ' ' + itemStr(o.name, o.grade) + ' 吗？', function () {
            var L2 = list(); var i = L2.indexOf(it); if (i >= 0) L2.splice(i, 1);
            E.recalc(S); refresh();
          });
        });
      } else {
        // 未出战/未使用
        var st = E.stRow(S);
        var full = equippedCount() >= (isLs ? st.shou_num : st.lingq_num);
        var mismatch = !isLs && !c.typeOk; // 灵器属性不匹配
        if (!mismatch && !full) { show(isLs ? 'btn_chuzhan' : 'btn_shiyong', true); bind(isLs ? 'btn_chuzhan' : 'btn_shiyong', function () {
          var r3 = isLs ? E.equipLs(S, it.sid, true) : E.equipLq(S, it.sid, true);
          if (!r3.ok) return msg('提示', r3.msg, { onClose: refresh });
          curTab = 'sy'; tabs(); refresh();
        }); }
        else {
          show('label_max', true);
          setRich(q(el, 'label_max'), mismatch ? '该灵器属性与自身灵根不匹配' : (itemStr(st.name, st.grade) + '最多可以' + (isLs ? '出战' : '使用') + (isLs ? st.shou_num : st.lingq_num) + (isLs ? '只灵兽' : '件灵器')));
        }
        if (isLs) show('btn_fang', true); else show('btn_hui', true);
        bind(isLs ? 'btn_fang' : 'btn_hui', function () {
          confirmBox(isLs ? '放生' : '销毁', '确定要' + (isLs ? '放生' : '销毁') + ' ' + itemStr(o.name, o.grade) + ' 吗？', function () {
            var L2 = list(); var i = L2.indexOf(it); if (i >= 0) L2.splice(i, 1);
            E.recalc(S); refresh();
          });
        });
      }
      q(el, 'label_type').style.display = 'none'; // 属性小图标未映射，隐藏占位
    }
    function equippedCount() { return list().filter(function (x) { return x.use === 1; }).length; }
    function renderList(which) {
      var panel = 'node_' + which;
      var content = h.find(panel + '/New ScrollView/view/content');
      var view = h.find(panel + '/New ScrollView/view');
      content.innerHTML = '';
      var items = list().filter(function (x) { return x.use === (which === 'sy' ? 1 : 0); });
      items.forEach(function (it, idx) {
        var el = tplCard.cloneNode(true); el.style.display = '';
        el.style.left = '-43px'; el.style.bottom = 'auto'; el.style.top = (idx * 178) + 'px';
        card(el, it, which === 'sy');
        content.appendChild(el);
      });
      content.style.height = Math.max(890, items.length * 178) + 'px';
      content.style.bottom = 'auto'; content.style.top = '0px';
      view.style.overflowY = 'auto'; view.style.overflowX = 'hidden';
      var st = E.stRow(S), bd = E.bodyOf(S);
      if (which === 'sy') {
        if (isLs) {
          setRich(h.find('node_sy/label_desc'), '当前境界 ' + itemStr(st.name, st.grade) + ' 可出战灵兽' + items.length + '/' + st.shou_num + '只'); richTop(h.find('node_sy/label_desc'));
          setLabel(h.find('node_sy/label_fit'), '出战灵兽总契合度' + S.ls.point + '[出战灵兽战力+' + S.ls.add + '%]');
        } else {
          setRich(h.find('node_sy/label_desc'), '当前境界 ' + itemStr(st.name, st.grade) + ' 可使用灵器' + items.length + '/' + st.lingq_num + '件');
        }
      } else {
        var lines = bodyLines(bd, isLs ? /灵兽|契合/ : /灵器/);
        setRich(h.find('node_wsy/label_desc'), itemStr(pinText(bd.pin) + bd.name, bd.grade) + '\n' + lines.join('\n')); richTop(h.find('node_wsy/label_desc'));
      }
    }
    function renderFuse() {
      var lay = h.find('node_rh/lay_value');
      var clones = Array.prototype.slice.call(lay.children);
      var tpl = clones[0]; clones.forEach(function (c) { c.style.display = 'none'; });
      Array.prototype.slice.call(lay.querySelectorAll('[data-dyn="1"]')).forEach(function (c) { c.remove(); });
      var items = list().filter(function (x) { return x.use === 0; });
      fuseSel = fuseSel.filter(function (sid) { return items.some(function (x) { return x.sid === sid; }); });
      items.forEach(function (it, idx) {
        var g = table[it.id];
        var el = tpl.cloneNode(true); el.style.display = ''; el.dataset.dyn = '1';
        var col = idx % 2, row = Math.floor(idx / 2);
        el.style.left = (col === 0 ? -66 : 214) + 'px'; el.style.bottom = 'auto'; el.style.top = (row * 212) + 'px';
        el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
        el.style.filter = fuseSel.indexOf(it.sid) >= 0 ? 'drop-shadow(0 0 8px #ffd27a)' : '';
        setRich(el.querySelector('[data-name="label_name"]'), itemStr(g.name, g.grade));
        setRich(el.querySelector('[data-name="label_pin"]'), '印记 ' + g.mark);
        el.addEventListener('click', function () { var i = fuseSel.indexOf(it.sid); if (i >= 0) fuseSel.splice(i, 1); else fuseSel.push(it.sid); renderFuse(); });
        lay.appendChild(el);
      });
      var btn = h.find('node_rh/btn_rh'); btn.style.pointerEvents = 'auto'; btn.style.opacity = fuseSel.length >= 2 ? 1 : 0.5;
      setLabel(h.find('node_rh/label_jl'), fuseSel.length ? '已选' + fuseSel.length + '只，总印记' + fuseSel.reduce(function (a, sid) { var it = list().filter(function (x) { return x.sid === sid; })[0]; return a + (it ? table[it.id].mark : 0); }, 0) : '进行融合最少需要2只');
    }
    ['sy', 'wsy', 'rh'].forEach(function (k) { h.on('node_btn/btn_' + k, function () { curTab = k; tabs(); if (k === 'rh') renderFuse(); else renderList(k); }); });
    h.on('node_rh/btn_add_all', function () { fuseSel = list().filter(function (x) { return x.use === 0; }).map(function (x) { return x.sid; }); renderFuse(); });
    h.on('node_rh/btn_rh', function () {
      if (fuseSel.length < 2) return msg('提示', '进行融合最少需要2只');
      var r = E.fuse(S, isLs ? 2 : 3, fuseSel.slice());
      if (!r.ok) return msg('提示', r.msg);
      fuseSel = []; refresh();
      winFuseResult(isLs ? 2 : 3, r);
    });
    h.on('btn_exit', function () { removeLayer(h); refreshHall(); });
    tabs(); renderList('sy');
    return h;
  }

  /* ---------------- 丹药 WDanyao ---------------- */
  function winDanyao() {
    var h = addLayer('WDanyao');
    var tpl = h.find('node_clone_sy').cloneNode(true); h.hide('node_clone_sy'); h.hide('node_des');
    var content = h.find('node_wsy/New ScrollView/view/content'); content.dataset.manual = '1';
    var view = h.find('node_wsy/New ScrollView/view'); view.style.overflowY = 'auto'; view.style.overflowX = 'hidden';
    var bd = E.bodyOf(S);
    function render() {
      content.innerHTML = '';
      var ids = Object.keys(S.dy).map(Number).sort(function (a, b) { return a - b; });
      setRich(h.find('node_wsy/label_desc'), itemStr(pinText(bd.pin) + bd.name, bd.grade) + '\n' + bodyLines(bd, /丹药/).join('\n') + (ids.length ? '' : '（暂无丹药）')); richTop(h.find('node_wsy/label_desc'));
      ids.forEach(function (id, idx) {
        var c = E.dyCfg(S, id), d = c.dany; if (!d) return;
        var el = tpl.cloneNode(true); el.style.display = '';
        el.style.left = '-43px'; el.style.bottom = 'auto'; el.style.top = (idx * 178) + 'px';
        setRich(q(el, 'label_name'), itemStr(d.name, d.grade));
        setLabel(q(el, 'label_num'), c.owned + '枚');
        var isSpecial = d.form === 4 || d.form === 5;
        var show = function (k, on) { var e = q(el, k); if (e) e.style.display = on ? '' : 'none'; };
        show('label_eft', !isSpecial); show('label_state', !isSpecial); show('label_tp', isSpecial);
        var tpEl = qp(el, 'label_tp/label_st');
        show('btn_one', !isSpecial); show('btn_all', !isSpecial);
        if (!isSpecial) {
          setLabel(q(el, 'label_state'), d.need_state > 0 ? D.states[d.need_state - 1].name + '可服用' : '服用不限境界');
          var eft = d.form === 1 ? '服用后修为+' + (d.value * (S.base.xiuweiRadio / 100)) : d.form === 2 ? '服用后战力+' + d.value : '服用后气运+' + d.value;
          setLabel(q(el, 'label_eft'), eft);
          var after = function () { save(); refreshHall(); render(); };
          var b1 = q(el, 'btn_one'), b2 = q(el, 'btn_all');
          b1.style.pointerEvents = 'auto'; b2.style.pointerEvents = 'auto'; b1.style.cursor = 'pointer'; b2.style.cursor = 'pointer';
          b1.style.opacity = c.usable ? 1 : 0.5; b2.style.opacity = c.usable ? 1 : 0.5;
          b1.addEventListener('click', function (e) { e.stopPropagation(); var r = E.useDany(S, id); if (!r.ok) return msg('提示', r.msg, { onClose: after }); msg('提示', r.msg, { onClose: after }); });
          b2.addEventListener('click', function (e) {
            e.stopPropagation(); var last = null, n = 0;
            while (S.dy[id] && S.dy[id].num > 0) { var r = E.useDany(S, id); if (!r.ok) { if (!n) return msg('提示', r.msg, { onClose: after }); break; } last = r; n++; }
            if (n) msg('提示', '服用 ' + d.name + ' ×' + n + '，' + last.msg.split('，')[1] || '', { onClose: after });
          });
        } else if (d.form === 5) {
          setRich(tpEl, '受到' + ['轻伤', '重伤', '致命伤'][d.id - 45001] + '时,使用' + d.name + '可立即恢复伤势');
          el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
          el.addEventListener('click', function () {
            var r = E.healDany(S, id);
            if (!r.ok) return msg('提示', S.hurtInfo.state > 0 ? r.msg : '当前未受伤');
            msg('提示', r.msg, { onClose: function () { save(); refreshHall(); render(); } });
          });
        } else {
          setRich(tpEl, '突破境界时，可使用提升成功率');
        }
        content.appendChild(el);
      });
      content.style.height = Math.max(994, ids.length * 178) + 'px';
      content.style.top = '0px'; content.style.bottom = 'auto';
    }
    h.on('btn_exit', function () { removeLayer(h); refreshHall(); });
    render();
    return h;
  }

  /* ---------------- 宗门 WZongmen ---------------- */
  function winZongmen() {
    var h = addLayer('WZongmen');
    var tplAct = h.find('node_clone').cloneNode(true); h.hide('node_clone');
    h.hide('label_xb');
    h.find('node_mid/lay/node_name/label_name').querySelector('span').style.whiteSpace = 'nowrap';
    // 宗门活动卡片（原版 node_clone 模板）
    var acts = D.actions.filter(function (a) { return a.zm_level > 0 && a.zm_level <= S.zm.zmlv; });
    var scrHost = h.find('node_down/scr'); scrHost.innerHTML = '';
    var scroller = document.createElement('div');
    scroller.style.cssText = 'position:absolute;inset:0;overflow-y:auto;overflow-x:hidden;pointer-events:auto;';
    var inner = document.createElement('div');
    inner.style.cssText = 'position:relative;width:100%;height:' + (Math.ceil(acts.length / 3) * 390 + 20) + 'px;';
    scroller.appendChild(inner); scrHost.appendChild(scroller);
    acts.forEach(function (a, idx) {
      var el = tplAct.cloneNode(true); el.style.display = '';
      var col = idx % 3, row = Math.floor(idx / 3);
      el.style.left = (40 + col * 220) + 'px'; el.style.top = (10 + row * 390) + 'px'; el.style.bottom = 'auto';
      el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
      setLabel(q(el, 'label_name'), a.name);
      setLabel(q(el, 'label_cd'), a.cd_m > 1 ? '每' + a.cd_m + '个月开启1次' : (a.open_m1 > 0 ? '第' + (a.open_m1 + 1) + '月后开启' : '常驻活动'));
      el.addEventListener('click', function () { msg(a.name, '「' + a.name + '」会在每月行动池中随机出现（第 ' + (a.open_m1 + 1) + ' 月后解锁' + (a.cd_m > 1 ? '，每 ' + a.cd_m + ' 个月开启 1 次' : '') + '）。请在主大厅「本月行动」中选择。'); });
      inner.appendChild(el);
    });
    function render() {
      var b = S.base, zr = E.zmRow(S, b.zhiwei) || D.zmPos[0], pi = E.promoteInfo(S);
      setLabel(h.find('label_zm'), S.zm.zmmz);
      var zm = S.zm.obj[S.zm.zmid] || S.zm.obj[1] || { zmRole: [], role: {} };
      for (var i = 11; i >= 1; i--) setLabel(h.find('node_top/lay/' + i + '/label_num'), ((zm.zmRole[i - 1] || 0) + '人'));
      var zzId = zm.role && zm.role[10] && zm.role[10][0], zzEl = h.find('node_top/node_zz/label_name');
      if (zzId && S.role.obj[zzId]) {
        var zz = S.role.obj[zzId], zst = D.states[zz.state - 1] || D.states[0];
        if (richNode(zzEl)) setRich(zzEl, '宗主 ' + esc(zz.mz) + '[' + itemStr(zst.name, zst.grade) + ']'); else setLabel(zzEl, '宗主 ' + zz.mz + '[' + zst.name + ']');
      } else setLabel(zzEl, '宗主 暂未开放');
      h.setText('node_top/node_zz/label_lv', S.zm.zmlv + '级宗门');
      var nm = h.find('node_mid/lay/node_name/label_name'); nm.querySelector('span').innerHTML = esc(b.mz) + '[自己]';
      setLabel(h.find('node_mid/lay/node_salary/lay_salary/label_num'), showVal(b.salary + b.cysalary));
      setRich(h.find('node_mid/lay/node_zw/label_pos'), itemStr(zr.shenfen, zr.grade));
      setLabel(h.find('node_mid/lay/node_gx/lay_gx/label_cur'), showVal(b.devote));
      setLabel(h.find('node_mid/lay/node_gx/lay_gx/label_total'), pi.max ? '' : '/' + showVal(pi.next.devote));
      var js = h.find('node_mid/btn_js'); js.style.opacity = pi.can ? 1 : 0.5; js.style.pointerEvents = 'auto'; js.style.cursor = 'pointer';
      js.onclick = null; js.addEventListener('click', function handler() {
        var r = E.doPromote(S);
        if (!r.ok) return msg('提示', r.msg);
        save(); refreshHall(); render();
        msg('宗门晋升', r.msg);
      });
    }
    h.on('btn_exit', function () { removeLayer(h); refreshHall(); });
    render();
    return h;
  }

  /* ---------------- 储物戒 WChuwj ---------------- */
  function winChuwj() {
    var h = addLayer('WChuwj');
    var TABS = [['lc', '灵草'], ['zc', '铸材'], ['lh', '兽核'], ['bw', '宝物'], ['sq', '神器'], ['yh', '异火'], ['ly', '灵源']];
    var tplRh = h.find('node_clone_rh').cloneNode(true);
    ['node_clone_rh', 'node_clone_rh2', 'node_clone_sy', 'node_clone_yh', 'node_clone_sq', 'node_clone_ly'].forEach(function (k) { h.hide(k); });
    h.find('node_btn/scr').innerHTML = '';
    var cur = 'lc';
    function renderTabs() {
      var bar = h.find('node_btn/scr');
      bar.innerHTML = '<div style="display:flex;gap:6px;justify-content:center;align-items:center;height:76px;width:690px;">' + TABS.map(function (t) {
        var on = t[0] === cur;
        return '<button data-tab="' + t[0] + '" style="flex:1;height:58px;border-radius:10px;border:1px solid ' + (on ? '#e3c282' : '#8fb0c8') + ';background:' + (on ? 'linear-gradient(180deg,#e3c282,#b98f4a)' : '#d6e6f2') + ';color:' + (on ? '#1b1409' : '#1c3a54') + ';font-size:24px;font-weight:600;font-family:inherit;cursor:pointer;">' + t[1] + '</button>';
      }).join('') + '</div>';
      Array.prototype.forEach.call(bar.querySelectorAll('button'), function (b) { b.onclick = function () { cur = b.dataset.tab; render(); }; });
    }
    function countOf(k) {
      if (k === 'bw') return Object.keys(S.bw).length; if (k === 'sq') return Object.keys(S.sq).length;
      if (k === 'yh') return S.yh.list.length; if (k === 'ly') return Object.keys(S.ly).length;
      return Object.keys(S[k]).length;
    }
    function render() {
      TABS.forEach(function (t) { h.show('node_' + t[0], t[0] === cur); });
      renderTabs();
      var panel = 'node_' + cur, content = h.find(panel + '/New ScrollView/view/content');
      content.dataset.manual = '1'; content.innerHTML = '';
      var view = h.find(panel + '/New ScrollView/view'); view.style.overflowY = 'auto'; view.style.overflowX = 'hidden';
      var items = [];
      if (cur === 'lc' || cur === 'zc' || cur === 'lh') {
        var bag = S[cur], table = cur === 'lc' ? D.lingc : cur === 'zc' ? D.zhuc : D.shouhe;
        Object.keys(bag).forEach(function (id) {
          var o = table[id]; if (!o) return;
          var el = tplRh.cloneNode(true); el.style.display = '';
          var idx = items.length, col = idx % 3, row = Math.floor(idx / 3);
          el.style.left = (12 + col * 229) + 'px'; el.style.top = (10 + row * 214) + 'px'; el.style.bottom = 'auto';
          setRich(q(el, 'label_name'), itemStr(o.name, o.grade) + 'x' + bag[id].num);
          setLabel(q(el, 'label_pin'), kindText(o.kind, o.pin));
          content.appendChild(el); items.push(el);
        });
      } else if (cur === 'ly') {
        Object.keys(S.ly).forEach(function (id) {
          var o = E.lingyInfo(Number(id)); if (!o) return;
          var el = tplRh.cloneNode(true); el.style.display = '';
          var idx = items.length, col = idx % 3, row = Math.floor(idx / 3);
          el.style.left = (12 + col * 229) + 'px'; el.style.top = (10 + row * 214) + 'px'; el.style.bottom = 'auto';
          setRich(q(el, 'label_name'), itemStr(o.name, o.grade) + 'x' + S.ly[id].num);
          setLabel(q(el, 'label_pin'), '服之 +战力');
          el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
          el.title = '点击服用 1 枚';
          el.addEventListener('click', function () {
            var ratio = E.bodyOf(S).lingy_ratio || 100;
            var add = Math.floor(o.power * ratio / 100);
            S.base.power += add; S.ly[id].num--; if (S.ly[id].num <= 0) delete S.ly[id];
            save(); refreshHall(); render();
            msg('灵源', '服用 ' + itemStr(o.name, o.grade) + '，战力 +' + add + '（灵源效果 ' + ratio + '%）');
          });
          content.appendChild(el); items.push(el);
        });
      } else if (cur === 'yh') {
        S.yh.list.forEach(function (id) {
          var o = D.yih[id]; if (!o) return;
          var el = tplRh.cloneNode(true); el.style.display = '';
          var idx = items.length, col = idx % 3, row = Math.floor(idx / 3);
          el.style.left = (12 + col * 229) + 'px'; el.style.top = (10 + row * 214) + 'px'; el.style.bottom = 'auto';
          setRich(q(el, 'label_name'), itemStr(o.name, o.grade));
          setLabel(q(el, 'label_pin'), '已炼化 +' + o.power);
          el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer'; el.title = '点击炼化异火：永久 +' + (o.lh_power || 0) + ' 根基战力';
          el.addEventListener('click', function () {
            confirmBox('炼化异火', '确定炼化 ' + itemStr(o.name, o.grade) + ' 吗？\n炼化后永久获得 <color=#36A800>+' + (o.lh_power || 0) + '</color> 战力，异火消失', function () {
              var i = S.yh.list.indexOf(id); if (i >= 0) S.yh.list.splice(i, 1);
              S.base.power += (o.lh_power || 0); S.base.useDy = S.base.useDy || 0;
              E.recalc(S); save(); refreshHall(); render();
              msg('炼化成功', '炼化 ' + itemStr(o.name, o.grade) + '，战力 +' + (o.lh_power || 0));
            });
          });
          content.appendChild(el); items.push(el);
        });
      } else if (cur === 'bw') {
        Object.keys(S.bw).forEach(function (id) {
          var o = D.baow[id], t = S.bw[id], ups = D.baowUp[id]; if (!o || !ups) return;
          var el = tplRh.cloneNode(true); el.style.display = '';
          var idx = items.length, col = idx % 3, row = Math.floor(idx / 3);
          el.style.left = (12 + col * 229) + 'px'; el.style.top = (10 + row * 214) + 'px'; el.style.bottom = 'auto';
          var curUp = ups[t.lv - 1], nxUp = ups[t.lv];
          setRich(q(el, 'label_name'), itemStr(o.name, o.grade) + ' ' + t.lv + '阶');
          setLabel(q(el, 'label_pin'), curUp ? curUp.des.slice(0, 12) : '');
          if (nxUp) { el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer'; el.title = '消耗 ' + nxUp.num + ' 件同名宝物升阶（重复 x' + t.num + '）'; el.addEventListener('click', function () { if (t.num < nxUp.num) return msg('提示', '重复宝物不足：需要 ' + nxUp.num + ' 件，当前 ' + t.num + ' 件'); t.num -= nxUp.num; t.lv++; E.recalc(S); save(); refreshHall(); render(); }); }
          content.appendChild(el); items.push(el);
        });
      } else if (cur === 'sq') {
        Object.keys(S.sq).forEach(function (id) {
          var o = D.shenq[id], t = S.sq[id], ups = D.shenqUp[id]; if (!o || !ups) return;
          var el = tplRh.cloneNode(true); el.style.display = '';
          var idx = items.length, col = idx % 3, row = Math.floor(idx / 3);
          el.style.left = (12 + col * 229) + 'px'; el.style.top = (10 + row * 214) + 'px'; el.style.bottom = 'auto';
          var curUp = ups[t.lv - 1], nxUp = ups[t.lv];
          setRich(q(el, 'label_name'), itemStr(o.name, o.grade) + ' ' + t.lv + '阶');
          setLabel(q(el, 'label_pin'), curUp ? '战力 +' + curUp.power : '');
          if (nxUp) { var hn = D.shouhe[nxUp.need]; el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer'; el.title = '消耗 ' + nxUp.num + ' 枚' + (hn ? hn.name : nxUp.need) + '升阶'; el.addEventListener('click', function () { var have = S.lh[nxUp.need] ? S.lh[nxUp.need].num : 0; if (have < nxUp.num) return msg('提示', '材料不足：需要 ' + (hn ? hn.name : nxUp.need) + ' ×' + nxUp.num + '，当前 ' + have); S.lh[nxUp.need].num -= nxUp.num; if (S.lh[nxUp.need].num <= 0) delete S.lh[nxUp.need]; t.lv++; E.recalc(S); save(); refreshHall(); render(); }); }
          content.appendChild(el); items.push(el);
        });
      }
      var cols = 3, rows = Math.ceil(items.length / cols);
      content.style.height = Math.max(208, rows * 214 + 16) + 'px'; content.style.top = '0px'; content.style.bottom = 'auto';
      if (!items.length) {
        var hint = document.createElement('div');
        hint.style.cssText = 'position:absolute;left:12px;top:40px;font-size:28px;color:#41607a;';
        hint.textContent = '暂无' + (TABS.filter(function (t) { return t[0] === cur; })[0] || ['', ''])[1];
        content.appendChild(hint);
      }
    }
    h.on('btn_exit', function () { removeLayer(h); refreshHall(); });
    render();
    return h;
  }

  /* ---------------- 受伤 WHurt ---------------- */
  function winHurt() {
    var h = addLayer('WHurt');
    var wrap = document.createElement('div'); wrap.dataset.dynwrap = '1'; wrap.style.cssText = 'position:absolute;left:0;top:0;width:750px;height:1334px;pointer-events:none;'; h.stage.appendChild(wrap);
    var names = ['', '轻伤', '重伤', '致命伤'], pct = ['', 30, 50, 70], days = ['', 1, 2, 4], pills = ['', 45001, 45002, 45003], pn = ['', '回春丹', '还元丹', '九阳还魂丹'];
    var tpl = h.find('node_clone').cloneNode(true); h.hide('node_clone');
    var sel = null;
    function render() {
      var st = S.hurtInfo.state;
      setLabel(h.find('label_state'), st > 0 ? '受到' + names[st] : '当前未受伤');
      setLabel(h.find('label_text'), st > 0 ? '战力削减为原来的' + pct[st] + '%，' + days[st] + '个月后恢复' : '');
      setLabel(h.find('label_text2'), st > 0 ? '使用' + pn[st] + '可立即恢复伤势' : '');
      Array.prototype.slice.call(wrap.querySelectorAll('[data-dyn="1"]')).forEach(function (e) { e.remove(); });
      if (st <= 0) { h.hide('btn_confirm'); return; }
      var cands = [];
      for (var k = st; k <= 3; k++) { var id = pills[k]; if (S.dy[id] && S.dy[id].num > 0) cands.push(id); }
      if (sel == null && cands.length) sel = cands[0];
      cands.forEach(function (id, idx) {
        var d = E.danyInfo(id), num = S.dy[id].num;
        var el = tpl.cloneNode(true); el.style.display = ''; el.dataset.dyn = '1';
        el.style.left = (375 + (idx - (cands.length - 1) / 2) * 156 - 94) + 'px'; el.style.top = '700px'; el.style.bottom = 'auto'; el.style.transform = 'scale(0.72)'; el.style.transformOrigin = 'top center'; el.style.width = '188px'; el.style.height = '98px'; el.style.position = 'absolute';
        el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
        el.style.boxShadow = sel === id ? 'inset 0 0 0 2px #d9a84e' : ''; el.style.borderRadius = '12px';
        setRich(el.querySelector('[data-name="label_name"]'), itemStr(d.name, d.grade));
        setLabel(el.querySelector('[data-name="label_num"]'), num + '枚');
        el.addEventListener('click', function () { sel = id; render(); });
        wrap.appendChild(el);
      });
      var btn = h.find('btn_confirm'); btn.style.opacity = cands.length ? 1 : 0.5;
    }
    h.on('btn_confirm', function () {
      if (!sel) return msg('提示', '没有可用的疗伤丹');
      var r = E.healDany(S, sel); if (!r.ok) return msg('提示', r.msg);
      save(); refreshHall(); msg('提示', r.msg, { onClose: function () { wrap.remove(); removeLayer(h); } });
    });
    h.on('btn_over', function () { wrap.remove(); removeLayer(h); });
    render();
    return h;
  }

  /* ================= 各行动专属原版窗口 ================= */
  function relayout(h) { try { UI.applyLayouts(h.stage); UI.fitShrink(h.stage); } catch (e) { } }
  // 事件行 Label 的 prefab 占位盒很窄（如 196×40），原版靠自动扩节点显示长句；这里把节点盒加宽并保持居中，避免被过度缩字
  function widen(el, w) { if (!el) return; el.style.width = w + 'px'; el.style.left = '50%'; el.style.marginLeft = (-w / 2) + 'px'; var _el = el, _w = w; requestAnimationFrame(function () { _shrinkVis(labelNode(_el) || richNode(_el), _w - 20, 18); }); }
  // 还原 prefab 编辑态位置并停用该节点上的布局器（用于原版“子节点靠编辑器手摆、布局器只会横向重排”的小部件）
  function restoreAuthored(el) {
    if (!el || !el._base) return;
    function fix(node) { node.style.left = node._base.leftNum + 'px'; node.style.bottom = node._base.bottomNum + 'px'; node.style.top = 'auto'; node.style.width = node._nd.w + 'px'; node.style.height = node._nd.h + 'px'; node._curW = null; node._curH = null; }
    el.dataset.manual = '1';
    fix(el);
    Array.prototype.forEach.call(el.children, function (c) { if (c.classList && c.classList.contains('og-node') && c._base) fix(c); });
  }
  function layoutKids(h) { return Array.prototype.filter.call(h.find('node_layout').children, function (c) { return c.classList && c.classList.contains('og-node'); }); }
  function stepDriver(h, count, onFinish, contPath) {
    var kids = Array.prototype.filter.call(h.find(contPath || 'node_layout').children, function (c) { return c.classList && c.classList.contains('og-node'); });
    kids.forEach(function (k) { k.style.display = 'none'; });
    var idx = 0, total = Math.min(count, kids.length);
    var btnNext = h.find('btn_next');
    function finish() { if (btnNext) btnNext.style.display = 'none'; onFinish(); relayout(h); }
    function next() {
      if (idx < total) { kids[idx].style.display = ''; idx++; relayout(h); return; }
      finish();
    }
    if (btnNext) h.on('btn_next', next, false);
    if (btnNext) { btnNext.style.pointerEvents = 'auto'; btnNext.style.cursor = 'pointer'; }
    next();
    return { next: next };
  }

  // 藏经阁 WCangjg
  function winCangjg(res) {
    var h = addLayer('WCangjg');
    h.hide('node_reward'); h.hide('btn_confirm');
    var kids = layoutKids(h);
    kids.forEach(function (k, i) { var el = k.querySelector('[data-name="New Label"]'); if (el) { widen(el, 560); if (res.lines[i] !== undefined) setLabel(el, res.lines[i]); } });
    stepDriver(h, res.lines.length, function () {
      h.show('node_reward'); h.show('btn_confirm'); h.hide('btn_next');
      var g = res.gong;
      setRich(h.find('node_reward/label_name'), itemStr('[' + g.name + ']', g.grade));
      setLabel(h.find('node_reward/label_pin'), kindText(g.kind, g.pin));
      var gid = res.gongId || (res.item && res.item.id);
      setLabel(h.find('node_reward/New Layout/label_power'), showVal(D.gongUp[gid][0].power));
      var eq = S.gf.list.some(function (x) { return x.use === 1 && x.id === gid; });
      setLabel(h.find('node_reward/label_desc'), !res.match ? '该功法属性与自身灵根不匹配，无法修炼' : (eq ? '已修炼该功法' : '可修炼该功法'));
    });
    h.on('btn_confirm', function () { removeLayer(h); refreshHall(); });
    return h;
  }

  // 练功房 WLiangf
  function winLiangf(res) {
    var h = addLayer('WLiangf');
    h.hide('node_reward'); h.hide('lay_btn'); h.hide('btn_next');
    var lines = res.buffs.map(function (b) { return esc(b.name) + b.num + '次'; });
    lines.push('综合评估 ' + itemStr(res.desc, res.grade));
    var kids = layoutKids(h);
    kids.forEach(function (k, i) { var el = k.querySelector('[data-name="New Label"]'); if (el) { widen(el, 560); if (lines[i] !== undefined) setRich(el, lines[i]); } });
    var canVideo = S.base.gameTime >= 6, done = false;
    stepDriver(h, lines.length, function () {
      h.show('node_reward'); h.show('lay_btn'); h.hide('btn_next');
      setLabel(h.find('node_reward/lay_rwd/label_rwd'), showVal(res.rwd));
      h.show('lay_btn/btn_confirm');
      if (canVideo) { h.show('lay_btn/btn_vedio'); setLabel(h.find('lay_btn/btn_vedio/label_mul'), '修为x3'); }
      else h.hide('lay_btn/btn_vedio');
    });
    h.on('lay_btn/btn_confirm', function () { if (done) return; done = true; removeLayer(h); refreshHall(); });
    h.on('lay_btn/btn_vedio', function () {
      if (done) return; done = true;
      S.base.xiuwei += res.rwd * 2; save(); removeLayer(h); refreshHall();
      msg('提示', '观看视频成功，修为额外 +' + showVal(res.rwd * 2));
    });
    return h;
  }

  // 地点探索 WLocal
  function winLocal(enc, days) {
    var h = addLayer('WLocal');
    h.hide('node_res'); h.hide('node_js'); h.hide('node_bz'); h.hide('btn_next');
    setLabel(h.find('label_local'), enc.local ? enc.local.name : '');
    var kids = layoutKids(h);
    kids.forEach(function (k, i) { var el = k.querySelector('[data-name="New Label"]'); if (el) { widen(el, 560); if (enc.lines[i] !== undefined) setLabel(el, enc.lines[i]); } });
    var idx = 0, total = enc.lines.length, btnNext = h.find('btn_next'), done = false;
    function closeAll() { if (done) return; done = true; removeLayer(h); refreshHall(); }
    function next() {
      if (idx < total) { kids[idx].style.display = ''; idx++; relayout(h); return; }
      btnNext.style.display = 'none'; h.show('node_res');
      if (!enc.found) { h.show('node_res/node_notfind'); relayout(h); return; }
      h.show('node_res/node_find');
      var sh = enc.shou;
      setRich(h.find('node_res/node_find/label_name'), itemStr('[' + sh.name + ']', sh.grade));
      setLabel(h.find('node_res/node_find/label_pin'), kindText(sh.kind, sh.pin));
      setLabel(h.find('node_res/node_find/lay_power/label_power'), showVal(D.shouUp[enc.shouId][0].power));
      setLabel(h.find('node_res/node_find/label_jsrate'), '成功率' + Math.floor(enc.killRate) / 100 + '%');
      setLabel(h.find('node_res/node_find/label_bzrate'), '成功率' + Math.floor(enc.catchRate) / 100 + '%');
      relayout(h);
    }
    h.on('btn_next', next, false); btnNext.style.pointerEvents = 'auto'; btnNext.style.cursor = 'pointer';
    next();
    h.on('node_res/node_find/btn_ws', function () { E.exploreResolve(S, 'skip'); save(); refreshHall(); closeAll(); });
    h.on('node_res/node_find/btn_bz', function () {
      var r = E.exploreResolve(S, 'catch'); save(); refreshHall();
      h.hide('node_res'); h.hide('node_js'); h.show('node_bz');
      setLabel(h.find('node_bz/label_title'), r.success ? '捕捉灵兽成功' : '捕捉灵兽失败');
      h.show('node_bz/label_sus', r.success); h.show('node_bz/node_sus', r.success); h.show('node_bz/label_fail', !r.success);
      if (r.success) {
        setRich(h.find('node_bz/node_sus/label_name'), itemStr('[' + enc.shou.name + ']', enc.shou.grade));
        setLabel(h.find('node_bz/node_sus/label_pin'), kindText(enc.shou.kind, enc.shou.pin));
        setLabel(h.find('node_bz/node_sus/lay_power/label_power'), showVal(D.shouUp[enc.shouId][0].power));
      }
      relayout(h);
    });
    h.on('node_res/node_find/btn_js', function () {
      var r = E.exploreResolve(S, 'kill'); save(); refreshHall();
      h.hide('node_res'); h.hide('node_bz'); h.show('node_js');
      if (r.success) {
        setLabel(h.find('node_js/label_title'), '成功击杀灵兽！');
        if (r.lhId) setRich(h.find('node_js/label_desc'), '挖到' + itemStr('[' + r.lh.name + ']', r.lh.grade) + '!!!');
        else setLabel(h.find('node_js/label_desc'), '什么都没挖到！！！');
      } else if (r.hurt) {
        var titles = ['', '灵兽强大，击杀失败！', '灵兽突然狂暴，击杀失败！', '与灵兽死战时遭人偷袭，击杀失败！'];
        setLabel(h.find('node_js/label_title'), titles[r.hurt]);
        setRich(h.find('node_js/label_desc'), '你身受<color=#f53838>' + ['', '轻伤', '重伤', '致命伤'][r.hurt] + '</color>！！！');
      } else { setLabel(h.find('node_js/label_title'), '灵兽逃走，击杀失败！'); setLabel(h.find('node_js/label_desc'), '你毫发无伤！'); }
      relayout(h);
    });
    h.on('node_res/node_notfind/btn_confirm', closeAll);
    h.on('node_js/btn_confirm', closeAll);
    h.on('node_bz/btn_confirm', closeAll);
    return h;
  }

  // 采药 WCaiyao
  function winCaiyao(res) {
    var h = addLayer('WCaiyao');
    h.hide('btn_confirm');
    setLabel(h.find('label_days/New Label'), '本次采药' + res.days + '天');
    var kids = layoutKids(h);
    kids.forEach(function (k, i) { var ld = k.querySelector('[data-name="label_des"]'); if (ld && res.events[i] !== undefined) setRich(ld, res.events[i]); });
    stepDriver(h, res.events.length, function () { h.show('btn_confirm'); h.hide('btn_next'); relayout(h); });
    h.on('btn_confirm', function () { removeLayer(h); refreshHall(); });
    return h;
  }

  // 炼丹选择 WLiandf1
  function winLiandf1(a) {
    var h = addLayer('WLiandf1');
    var kids = layoutKids(h);
    var selIdx = 0;
    var total = 0; Object.keys(S.lc).forEach(function (id) { total += S.lc[id].num; });
    setLabel(h.find('label_cur/label_cur'), '当前共有灵材 ' + total + '份');
    function refresh() {
      kids.forEach(function (k, i) { k.style.filter = i === selIdx ? 'drop-shadow(0 0 8px #ffd27a)' : ''; });
      var btn = h.find('btn_confirm'); btn.style.opacity = total >= 20 ? 1 : 0.5;
    }
    kids.forEach(function (k, i) { k.style.pointerEvents = 'auto'; k.style.cursor = 'pointer'; k.addEventListener('click', function () { selIdx = i; refresh(); }); });
    refresh();
    h.on('btn_confirm', function () {
      if (total < 20) return msg('提示', '最少需准备20份灵材');
      var mode = [0, 2, 1][selIdx] || 0; // 0随机 / 1先低 / 2先高（界面顺序：随机、优先高级、优先低级）
      var res = E.startAction(S, a.id, { mode: mode });
      if (!res.ok) { removeLayer(h); return msg('炼丹失败', res.msg || '炼制失败，未消耗天数与灵材'); }
      save(); winLiandf(res); removeLayer(h); refreshHall();
    });
    h.on('btn_exit', function () { removeLayer(h); });
    return h;
  }

  // 炼丹结果 WLiandf
  function winLiandf(res) {
    var h = addLayer('WLiandf');
    h.hide('node_reward'); h.hide('btn_confirm'); h.hide('node_clone_rh');
    var pools = ['在丹炉前坐下|用意念操控灵材放入丹炉|控制地火提炼精华|飘起浓郁的药香之气', '仔细甄别灵材属性|按照特定的顺序将灵材放入丹炉|开始以奇怪的姿势炼丹|丹炉猛然震动了一下'];
    var lines = pools[Math.floor(Math.random() * 2)].split('|');
    var kids = layoutKids(h);
    kids.forEach(function (k, i) { var el = k.querySelector('[data-name="New Label"]'); if (el) { widen(el, 560); if (lines[i] !== undefined) setRich(el, lines[i]); } });
    stepDriver(h, 4, function () {
      h.show('node_reward'); h.show('btn_confirm'); h.hide('btn_next');
      var clones = Array.prototype.slice.call(h.find('node_reward/lay_clone').children).filter(function (c) { return c.classList && c.classList.contains('og-node'); });
      clones.forEach(function (el, i) {
        var o = res.out[i]; if (!o) { el.style.display = 'none'; return; }
        el.style.display = '';
        var ln = el.querySelector('[data-name="label_name"]'); if (ln) setRich(ln, itemStr(o.name, o.grade));
        var lnum = el.querySelector('[data-name="label_num"]'); if (lnum) setLabel(lnum, o.num + '枚');
      });
      relayout(h);
    });
    h.on('btn_confirm', function () { removeLayer(h); refreshHall(); });
    return h;
  }

  // 炼器选择 WDuanzaofan1
  function winDuanzaofan1(a) {
    var h = addLayer('WDuanzaofan1');
    var dzType = 1;
    var tplRow = h.find('node_zc_clone').cloneNode(true); h.hide('node_zc_clone');
    h.find('node_top/node_slc').style.display = 'none';
    var scr = h.find('node_scr');
    var host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:0;right:0;top:186px;bottom:0;overflow-y:auto;overflow-x:hidden;pointer-events:auto;';
    scr.appendChild(host);
    var slcItems = h.find('node_top/node_slc').querySelectorAll('[data-name="label"]');
    // 只取每项的按钮容器（data-path 含 item_clone 的节点）
    var tierBtns = Array.prototype.slice.call(h.find('node_top/node_slc').querySelectorAll('.og-node')).filter(function (el) { return /item_clone$/.test(el.dataset.name || ''); });
    var tierLabels = ['黄级灵器', '玄级灵器', '地级灵器', '天级灵器', '帝级灵器'];
    function rowsData() {
      var out = [];
      Object.keys(S.zc).forEach(function (id) { if (D.zhuc[id].kind === dzType) out.push({ kind: 'zc', id: Number(id), name: D.zhuc[id].name, grade: D.zhuc[id].grade, num: S.zc[id].num }); });
      Object.keys(S.lh).forEach(function (id) { if (D.shouhe[id].kind === dzType) out.push({ kind: 'lh', id: Number(id), name: D.shouhe[id].name, grade: D.shouhe[id].grade, num: S.lh[id].num }); });
      return out;
    }
    function render() {
      h.setText('node_top/btn_slc/New Label', (['黄', '玄', '地', '天', '帝'][dzType - 1]) + '级灵器');
      host.innerHTML = '';
      var rows = rowsData();
      rows.forEach(function (r) {
        var el = tplRow.cloneNode(true); el.style.display = '';
        el.style.cssText += ';position:relative;left:0;bottom:auto;top:0;width:660px;height:64px;margin:4px auto;';
        setRich(el.querySelector('[data-name="label_name"]'), itemStr(r.name, r.grade));
        setLabel(el.querySelector('[data-name="label_total"]'), r.num);
        setLabel(el.querySelector('[data-name="label_cur"]'), r.num);
        ['btn_add', 'btn_red', 'btn_edit'].forEach(function (k) { var e = el.querySelector('[data-name="' + k + '"]'); if (e) e.style.display = 'none'; });
        host.appendChild(el);
      });
      host.style.display = rows.length ? '' : 'none';
      h.show('node_scr/lay_zero', rows.length === 0);
      var btn = h.find('btn_confirm'), btn2 = h.find('btn_confirm2');
      btn.style.opacity = rows.length ? 1 : 0.5; btn2.style.opacity = rows.length ? 1 : 0.5;
      relayout(h);
    }
    tierBtns.forEach(function (el, i) {
      el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
      el.addEventListener('click', function () { dzType = i + 1; h.hide('node_top/node_slc'); render(); });
    });
    h.on('node_top/btn_slc', function () { var s = h.find('node_top/node_slc'); s.style.display = (s.style.display === 'none') ? '' : 'none'; });
    function go(useLh) {
      if (!rowsData().length) return msg('提示', '没有可用材料');
      var res = E.startAction(S, a.id, { dzType: dzType, useLh: useLh });
      if (!res.ok) return msg('铸造失败', res.msg || '铸造失败，未消耗材料');
      save(); winDuanzaofan(res); removeLayer(h); refreshHall();
    }
    h.on('btn_confirm', function () { go(false); });
    h.on('btn_confirm2', function () { go(true); });
    h.on('btn_exit', function () { removeLayer(h); });
    render();
    return h;
  }

  // 炼器结果 WDuanzaofan
  function winDuanzaofan(res) {
    var h = addLayer('WDuanzaofan');
    h.hide('node_reward'); h.hide('btn_confirm'); h.hide('node_clone_rh');
    var lines = ['仔细清扫铸造台，不留杂质', '抡起铸造锤猛砸', '控制力道的同时找准铸造节奏', '淬炼灵器'];
    var kids = layoutKids(h);
    kids.forEach(function (k, i) { var el = k.querySelector('[data-name="New Label"]'); if (el) { widen(el, 560); if (lines[i] !== undefined) setRich(el, lines[i]); } });
    stepDriver(h, 4, function () {
      h.show('node_reward'); h.show('btn_confirm'); h.hide('btn_next');
      var clones = Array.prototype.slice.call(h.find('node_reward/lay_clone').children).filter(function (c) { return c.classList && c.classList.contains('og-node'); });
      clones.forEach(function (el, i) {
        var o = res.out[i]; if (!o) { el.style.display = 'none'; return; }
        el.style.display = '';
        var ln = el.querySelector('[data-name="label_name"]'); if (ln) setRich(ln, itemStr(o.name, o.grade || 1));
      });
      relayout(h);
    });
    h.on('btn_confirm', function () { removeLayer(h); refreshHall(); });
    return h;
  }

  // 宗门任务选择 WZongmenrenwu1
  function startRenwu(a) {
    var res = E.startAction(S, a.id); if (!res.ok) return msg('提示', res.msg);
    var h = addLayer('WZongmenrenwu1');
    var clones = Array.prototype.filter.call(h.find('node_rw/node_layout').children, function (c) { return c.classList && c.classList.contains('og-node'); });
    var sel = [], offer = res.offer;
    h.hide('node_rw/node_no');
    clones.forEach(function (el, i) {
      var o = offer[i];
      if (!o) { el.style.display = 'none'; return; }
      el.style.display = ''; el.dataset.mid = o.id;
      setLabel(qp(el, 'label_day'), '耗时' + o.days + '天');
      setRich(qp(el, 'label_rw'), itemStr(o.content, o.grade));
      setLabel(qp(el, 'label_ls'), showVal(o.award1[1]));
      setLabel(qp(el, 'label_gx'), o.award1[5] + '点贡献');
      el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
      el.addEventListener('click', function () { toggle(o.id); });
    });
    function usedDays() { return sel.reduce(function (sum, id) { var o = offer.filter(function (x) { return x.id === id; })[0]; return sum + (o ? o.days : 0); }, 0); }
    function refresh() {
      clones.forEach(function (el) { if (!el.dataset.mid) return; el.style.filter = sel.indexOf(Number(el.dataset.mid)) >= 0 ? 'drop-shadow(0 0 8px #ffd27a)' : ''; });
      var btn = h.find('btn_confirm'); btn.style.opacity = sel.length ? 1 : 0.5;
      relayout(h);
    }
    function toggle(id) {
      var o = offer.filter(function (x) { return x.id === id; })[0]; var i = sel.indexOf(id);
      if (i >= 0) sel.splice(i, 1);
      else { if (usedDays() + o.days > S.actInfo.totalDays) return msg('提示', '本月剩余行动天数不足'); sel.push(id); }
      refresh();
    }
    refresh();
    h.on('btn_confirm', function () {
      if (!sel.length) return msg('提示', '请至少选择一项任务');
      var r = E.renwuResolve(S, sel.slice()); if (!r.ok) return msg('提示', r.msg);
      save(); winRenwuResult(r); removeLayer(h); refreshHall();
    });
    h.on('btn_exit', function () { removeLayer(h); });
    return h;
  }

  // 宗门任务结果 WZongmenrenwu
  function winRenwuResult(r) {
    var h = addLayer('WZongmenrenwu');
    h.hide('node_reward'); h.hide('btn_exit'); h.hide('btn_next');
    var clones = Array.prototype.filter.call(h.find('node_layout').children, function (c) { return c.classList && c.classList.contains('og-node'); });
    var total = Math.min(r.details.length, clones.length);
    clones.forEach(function (el, i) {
      el.style.display = 'none';
      var d = r.details[i]; if (!d) return;
      setLabel(qp(el, 'label_suc'), d.success ? '任务完成' : '任务失败');
      setRich(qp(el, 'lay_rw/label_rw'), itemStr(d.content, 2));
      var yy = qp(el, 'lay_rw/label_yy');
      if (yy) { if (d.success) yy.style.display = 'none'; else { yy.style.display = ''; setRich(yy, '失败原因: 任务失利，未获得奖励'); } }
    });
    var idx = 0, btnNext = h.find('btn_next');
    function next() {
      if (idx < total) { clones[idx].style.display = ''; idx++; relayout(h); return; }
      btnNext.style.display = 'none'; h.show('node_reward'); h.show('btn_exit');
      setLabel(h.find('node_reward/node_ls/lay_rwd/label_num'), showVal(r.ls));
      setLabel(h.find('node_reward/node_gx/lay_rwd/label_num'), showVal(r.gx));
      relayout(h);
    }
    btnNext.style.display = ''; btnNext.style.pointerEvents = 'auto'; btnNext.style.cursor = 'pointer';
    h.on('btn_next', next, false); next();
    h.on('btn_exit', function () { removeLayer(h); refreshHall(); });
    return h;
  }

  // 破境丹选择枚数 WXinxi2
  function winXinxi2(onDone) {
    var info = E.breakInfo(S);
    var maxCount = info.pillMax || 0;
    if (!(maxCount >= 1)) { if (onDone) onDone(); return msg('提示', '没有可服用的破境丹，或当前突破成功率已满'); }
    var h = addLayer('WXinxi2');
    setLabel(h.find('label_cur'), '当前境界每枚破境丹 成功率+' + (info.rateDany / 100) + '%');
    setLabel(h.find('label_min'), '1枚'); setLabel(h.find('label_max'), maxCount + '枚');
    var slider = h.find('slider') || h.find('New Slider');
    var input = document.createElement('input'); input.type = 'range'; input.min = 1; input.max = maxCount; input.value = 1; input.step = 1;
    input.style.cssText = 'position:absolute;left:0;top:-10px;width:100%;height:44px;margin:0;accent-color:#d8b36a;cursor:pointer;z-index:2;';
    slider.appendChild(input);
    function upd() {
      var n = parseInt(input.value, 10) || 1;
      setLabel(h.find('label_count'), '已选择' + n + '枚破境丹');
      setLabel(h.find('label_res'), '成功率+' + (n * info.rateDany / 100) + '%');
    }
    input.addEventListener('input', upd); upd();
    h.on('btn_confirm', function () {
      var n = parseInt(input.value, 10) || 1;
      var r = E.usePojing(S, n); removeLayer(h); if (onDone) onDone();
      msg('破境丹', r.ok ? r.msg : (r.msg || '无法服用'));
    });
    h.on('btn_over', function () { removeLayer(h); });
    return h;
  }

  // 融合结果 WGongfa2 / WLingshou2 / WLingqi2
  function winFuseResult(form, r) {
    var layerName = ['', 'WGongfa2', 'WLingshou2', 'WLingqi2'][form];
    var h = addLayer(layerName);
    var o = r.table[r.newId];
    var up = form === 1 ? D.gongUp[r.newId] : form === 2 ? D.shouUp[r.newId] : D.lingqUp[r.newId];
    setRich(h.find('node_gf/label_name'), itemStr(o.name, o.grade));
    if (up && up[0]) setLabel(h.find('node_gf/lay_power/label_power'), '+' + showVal(up[0].power));
    setLabel(h.find('node_gf/label_pin'), kindText(r.target.kind, r.target.pin));
    restoreAuthored(h.find('node_gf/lay_power')); // 战力图标+数值保持在右侧底框内
    h.on('btn_exit', function () { removeLayer(h); });
    return h;
  }

  /* ================= NPC 社交：角色卡 / 新交往弹窗 WXinjiaow / 突发事件信件 WTufa / 交往 WJiaowang ================= */
  function setPhotoIn(el, role) {
    if (!el) return;
    var img = el.querySelector('img');
    if (img) { img.src = 'art/icon/' + role.photo + 'rr.png'; return; }
    var sv = el.querySelector('.og-sprite');
    if (sv) { sv.style.background = 'url(art/icon/' + role.photo + 'rr.png) center/100% 100% no-repeat'; sv.style.backgroundColor = 'transparent'; sv.style.webkitMaskImage = 'none'; sv.style.maskImage = 'none'; }
  }
  function rolePhoto(h, path, role) { setPhotoIn(h.find(path), role); }
  function fillRoleCard(h, role, rootKey) {
    var rootP = rootKey || 'node_role';
    rolePhoto(h, rootP + '/node_spr/spr_photo', role);
    var zm = S.zm.obj[role.zmid] || { zmmz: '散修', zmlv: 1 };
    var posRow = E.zmPosRow(zm.zmlv || 1, role.zmpos) || D.zmPos[0];
    var bd = D.bodies.filter(function (b) { return b.id === role.linggen; })[0] || D.bodies[0];
    var st = D.states[role.state - 1] || D.states[0];
    var jq = E.roleJqName(role.jq || 0);
    setLabel(h.find(rootP + '/lay_info/label_mz/label_mz'), role.mz);
    setLabel(h.find(rootP + '/lay_info/label_power/label_power'), showVal(role.power));
    setLabel(h.find(rootP + '/lay_info/label_lucky/label_lucky'), role.lucky);
    setLabel(h.find(rootP + '/lay_info/label_jq/label_jq'), role.jq);
    setRich(h.find(rootP + '/lay_info/label_lg/label_lg'), itemStr(pinText(bd.pin) + bd.name, bd.grade));
    setRich(h.find(rootP + '/lay_info/label_state/label_state'), itemStr(st.name, st.grade));
    setLabel(h.find(rootP + '/lay_info/label_zm/label_zm'), zm.zmmz);
    setRich(h.find(rootP + '/lay_info/label_zm/label_pos'), itemStr(posRow.shenfen, posRow.grade));
    setRich(h.find(rootP + '/lay_info/label_gx/label_gx'), itemStr(jq.name, jq.grade));
    var gm = h.find(rootP + '/lay_info/label_mz/btn_gm'); if (gm) gm.style.display = 'none';
  }
  function openJwPopup(pj) {
    var role = S.role.obj[pj.roleId]; if (!role) return null;
    var h = addLayer('WXinjiaow');
    fillRoleCard(h, role);
    setRich(h.find('label_event'), pj.text);
    h.on('btn_exit', function () { removeLayer(h); });
    return h;
  }
  function openTufa() {
    var tf = S.tfData; if (!tf) return null;
    var role = S.role.obj[tf.roleId]; if (!role) { S.tfData = null; return null; }
    var h = addLayer('WTufa');
    h.hide('node_res'); h.show('node_role'); h.hide('btn_exit');
    fillRoleCard(h, role);
    setRich(h.find('label_event'), E.eventContent(S, tf.table.content, role, tf.delta));
    var opts = D.tfsjXz[tf.table.id] || [];
    opts.slice(0, 2).forEach(function (xz, i) {
      var btn = h.find('btn_xz' + (i + 1)); if (!btn) return;
      var lab = q(btn, 'Label'); if (lab) setLabel(lab, xz.content);
      btn.style.pointerEvents = 'auto'; btn.style.cursor = 'pointer';
      btn.onclick = null;
      btn.addEventListener('click', function () {
        var r = E.applyTufaChoice(S, xz.choice); if (!r) return;
        S.tfData = null; save(); refreshHall();
        h.hide('btn_xz1'); h.hide('btn_xz2'); h.show('btn_exit');
        h.hide('node_role'); h.show('node_res');
        rolePhoto(h, 'node_res/node_spr/spr_photo', role);
        setRich(h.find('label_event'), r.text);
        relayout(h);
      });
    });
    h.on('btn_exit', function () { removeLayer(h); });
    return h;
  }
  function winJiaowang() {
    var h = addLayer('WJiaowang');
    var tplBtn = h.find('btn_sy').cloneNode(true); h.hide('btn_sy');
    var tplEv = h.find('node_event_clone').cloneNode(true); h.hide('node_event_clone');
    var SORTS = ['按交情从高到低排序', '按交情从低到高排序', '按战力从高到低排序', '按战力从低到高排序', '按境界从高到低排序', '按境界从低到高排序'];
    var pageIdx = 0, sortType = 0, selId = null;
    // 注意：本 prefab 里有两处 scr/view/content（左侧角色列表 & 角色卡下的过往列表），必须用带层名的完整路径查找
    var listContent = h.find('WJiaowang/scr/view/content'); listContent.dataset.manual = '1';
    var evContent = h.find('WJiaowang/node_role/scr/view/content'); evContent.dataset.manual = '1';
    [listContent, evContent].forEach(function (c) { c.style.top = '0px'; c.style.left = '0px'; c.style.bottom = 'auto'; });
    h.find('WJiaowang/scr/view').style.overflowY = 'auto'; h.find('WJiaowang/scr/view').style.overflowX = 'hidden';
    h.find('WJiaowang/node_role/scr/view').style.overflowY = 'auto'; h.find('WJiaowang/node_role/scr/view').style.overflowX = 'hidden';
    h.hide('node_top/node_slc');
    var TAB_NAME = ['btn_my', 'btn_sj', 'btn_jb', 'btn_yl'];
    function groups() {
      var g = [[], [], [], []];
      S.role.list.forEach(function (id) {
        var r = S.role.obj[id]; if (!r) return;
        if (r.die) { g[3].push(r); return; }
        if (r.jb) g[2].push(r);
        if (r.zmid === S.zm.zmid) g[0].push(r); else g[1].push(r);
      });
      return g;
    }
    function sortList(arr) {
      var f = [
        function (a, b) { return b.jq - a.jq; }, function (a, b) { return a.jq - b.jq; },
        function (a, b) { return b.power - a.power; }, function (a, b) { return a.power - b.power; },
        function (a, b) { return b.state - a.state; }, function (a, b) { return a.state - b.state; }
      ][sortType];
      return arr.slice().sort(f);
    }
    function renderTabs() {
      var g = groups();
      TAB_NAME.forEach(function (nm, i) {
        var t = h.find('node_btn/' + nm); if (!t) return;
        t.style.opacity = i === pageIdx ? 1 : 0.78;
        var rd = q(t, 'node_red'); if (rd) rd.style.display = (g[i] || []).some(function (r) { return !r.first; }) ? '' : 'none';
        t.style.pointerEvents = 'auto'; t.style.cursor = 'pointer';
      });
    }
    function renderList() {
      var lists = groups(), arr = sortList(lists[pageIdx] || []);
      listContent.innerHTML = '';
      arr.forEach(function (r, idx) {
        var el = tplBtn.cloneNode(true); el.style.display = '';
        el.style.position = 'absolute'; el.style.left = '13px'; el.style.top = (idx * 70 + 4) + 'px'; el.style.bottom = 'auto';
        el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
        el.style.filter = r.id === selId ? 'drop-shadow(0 0 6px #ffd27a)' : '';
        var red = q(el, 'node_red'); if (red) red.style.display = (!r.first && !r.die) ? '' : 'none';
        var lab = q(el, 'Label'); if (lab) setLabel(lab, r.mz);
        el.addEventListener('click', function () { selId = r.id; r.first = true; renderList(); renderDetail(); });
        listContent.appendChild(el);
      });
      listContent.style.height = Math.max(942, arr.length * 70 + 8) + 'px';
      if (!arr.length) { selId = null; }
      if (selId == null && arr.length) { selId = arr[0].id; arr[0].first = true; }
      renderTabs();
    }
    function renderDetail() {
      var r = selId != null ? S.role.obj[selId] : null;
      if (!r) return;
      fillRoleCard(h, r);
      evContent.innerHTML = '';
      var jw = (r.jw || []).slice().reverse();
      jw.forEach(function (line, idx) {
        var el = tplEv.cloneNode(true); el.style.display = '';
        el.style.position = 'absolute'; el.style.left = '0px'; el.style.top = (idx * 100 + 4) + 'px'; el.style.bottom = 'auto'; el.style.width = '506px'; el.style.height = '96px';
        var rv = richNode(el.querySelector('[data-name="label_event"]')) || labelNode(el.querySelector('[data-name="label_event"]'));
        var sp = spanOf(rv); if (sp) { sp.innerHTML = UI.richToHtml(line); sp.style.whiteSpace = 'normal'; rv.style.whiteSpace = 'normal'; rv.style.height = 'auto'; }
        evContent.appendChild(el);
      });
      evContent.style.height = Math.max(456, jw.length * 100 + 8) + 'px';
      relayout(h);
    }
    TAB_NAME.forEach(function (nm, i) { h.on('node_btn/' + nm, function () { pageIdx = i; selId = null; renderTabs(); renderList(); renderDetail(); }); });
    var slcBtns = h.find('node_top/node_slc').querySelectorAll('.og-node');
    var sortEls = Array.prototype.filter.call(slcBtns, function (el) { return /item_clone$/.test(el.dataset.name || ''); });
    sortEls.forEach(function (el, i) {
      el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
      el.addEventListener('click', function () { sortType = i; setLabel(h.find('node_top/btn_slc/label_slc'), SORTS[i]); h.hide('node_top/node_slc'); selId = null; renderList(); renderDetail(); });
    });
    h.on('node_top/btn_slc', function () { var s = h.find('node_top/node_slc'); s.style.display = (s.style.display === 'none') ? '' : 'none'; });
    h.on('btn_exit', function () { removeLayer(h); });
    setLabel(h.find('node_top/btn_slc/label_slc'), SORTS[0]);
    renderTabs(); renderList(); renderDetail();
    return h;
  }

  /* ================= 玄榜：WXuanbang1（榜单/挑战入口）/ WXuanbang（对决）/ WXuanbang2（结果）/ WXbjl（排名奖励） ================= */
  function startXuanbang(a) {
    E.xbEnsure(S);
    var r = E.beginZeroAct(S, a.id); if (!r.ok) return msg('提示', r.msg);
    save(); var h = winXuanbang1(); refreshHall(); return h;
  }
  function winXbjl() {
    var h = addLayer('WXbjl');
    var tpl = h.find('node_clone').cloneNode(true); h.hide('node_clone');
    var host = h.find('lay_sv'); host.dataset.manual = '0';
    function render() {
      host.innerHTML = '';
      E.xbjlList(S).forEach(function (row) {
        var el = tpl.cloneNode(true); el.style.display = '';
        setLabel(qp(el, 'lay_info/label_pm/label_pm'), '玄榜进入前' + row.rank + '名');
        setLabel(qp(el, 'lay_info/label_jl/label_jl'), row.des);
        var btn = qp(el, 'lay_info/btn_lq');
        if (btn) {
          var lab = q(btn, 'Label'); if (lab) setLabel(lab, row.claimed ? '已领取' : '领取');
          var red = q(btn, 'node_red'); if (red) red.style.display = row.can ? '' : 'none';
          btn.style.opacity = row.can ? 1 : 0.5;
          btn.style.pointerEvents = row.can ? 'auto' : 'none';
          btn.style.cursor = row.can ? 'pointer' : 'default';
          btn.addEventListener('click', function () {
            var r = E.claimXbjl(S, row.id); if (!r.ok) return msg('提示', r.msg);
            save(); refreshHall(); render();
            msg('领取成功', r.text || '已领取');
          });
        }
        host.appendChild(el);
      });
      relayout(h);
    }
    h.on('btn_exit', function () { removeLayer(h); });
    render();
    return h;
  }
  function winXuanbang1() {
    var h = addLayer('WXuanbang1');
    var xb = E.xbEnsure(S);
    var tplRow = h.find('WXuanbang1/node_info').cloneNode(true); h.hide('WXuanbang1/node_info');
    var content = h.find('WXuanbang1/scr/view/content'); content.dataset.manual = '1';
    content.style.left = '0px'; content.style.top = '0px'; content.style.bottom = 'auto'; content.style.width = '656px';
    var view = h.find('WXuanbang1/scr/view'); view.style.overflowY = 'auto'; view.style.overflowX = 'hidden';
    var pageIdx = 0, pageMax = 0;
    function curIdx() {
      var e = 1;
      if ((S.base.zhiwei || 1) < 6) {
        e = xb.role.length;
        if (S.base.xbpm) { for (var i = 0; i < xb.role.length; i++) { var t = xb.role[i].rank || 99999999999; if (S.base.xbpm < t) { e = i; break; } } if (e <= 0) e = 1; }
      }
      return e;
    }
    function render() {
      setLabel(h.find('WXuanbang1/node_cur/label_cur'), (S.base.zhiwei || 1) < 6 ? ('自己排名 ' + (S.base.xbpm || '无')) : '无法进行玄榜挑战');
      var n = xb.role.length;
      pageMax = Math.max(0, Math.floor((n - 1) / 10));
      if (pageIdx > pageMax) pageIdx = pageMax;
      content.innerHTML = '';
      for (var k = pageIdx * 10; k < pageIdx * 10 + 10 && k < n; k++) {
        var entry = xb.role[k], role = S.role.obj[entry.id]; if (!role) continue;
        var el = tplRow.cloneNode(true); el.style.display = '';
        el.style.position = 'absolute'; el.style.left = '18px'; el.style.top = ((k - pageIdx * 10) * 252) + 'px'; el.style.bottom = 'auto';
        setPhotoIn(qp(el, 'lay_info/node_spr/spr_photo'), role);
        setLabel(qp(el, 'lay_info/label_name/label_name'), role.mz);
        setLabel(qp(el, 'lay_info/label_power/label_power'), showVal(role.power));
        setLabel(qp(el, 'lay_info/label_jq/label_jq'), role.jq);
        var rst = D.states[role.state - 1] || D.states[0]; setRich(qp(el, 'lay_info/label_state/label_state'), itemStr(rst.name, rst.grade));
        var bd = D.bodies.filter(function (b) { return b.id === role.linggen; })[0] || D.bodies[0]; setRich(qp(el, 'lay_info/label_lg/label_lg'), itemStr(pinText(bd.pin) + bd.name, bd.grade));
        var jq = E.roleJqName(role.jq || 0); setRich(qp(el, 'lay_info/label_gx/label_gx'), itemStr(jq.name, jq.grade));
        setLabel(qp(el, 'lay_info/label_pm/label_pm'), entry.rank || '无');
        var ks = entry.state || 0;
        if (ks === 0 && S.base.xbpm && entry.rank > S.base.xbpm) ks = -1;
        if ((S.base.zhiwei || 1) >= 6) ks = 1;
        var btn = qp(el, 'lay_info/btn_yz'), resN = qp(el, 'lay_info/node_res');
        if (btn) btn.style.display = ks === 0 ? '' : 'none';
        if (resN) resN.style.display = ks === 2 ? '' : 'none';
        if (btn && ks === 0) {
          btn.style.pointerEvents = 'auto'; btn.style.cursor = 'pointer';
          btn.addEventListener('click', function () { removeLayer(h); winXuanbang(entry); });
        }
        content.appendChild(el);
      }
      // 空名单提示
      Array.prototype.slice.call(content.querySelectorAll('[data-hint="1"]')).forEach(function (x) { x.remove(); });
      if (!n) { var hint = document.createElement('div'); hint.dataset.hint = '1'; hint.style.cssText = 'position:absolute;left:10px;top:40px;width:620px;font-size:26px;line-height:38px;color:#1c3a54;'; hint.textContent = '本宗暂无已登场弟子可上榜。在行动中结交同门（随机行动事件/交往）后，弟子会登上玄榜供你挑战。'; content.appendChild(hint); }
      content.style.height = Math.max(770, Math.ceil(n / 10) * 252) + 'px';
      var pgn = h.find('WXuanbang1/node_page'); pgn.style.display = pageMax > 0 ? '' : 'none';
      if (pageMax > 0) setLabel(h.find('WXuanbang1/node_page/label_page'), (pageIdx + 1) + '/' + (pageMax + 1) + '页');
      relayout(h);
    }
    h.on('WXuanbang1/node_page/btn_left', function () { if (pageIdx > 0) { pageIdx--; render(); } });
    h.on('WXuanbang1/node_page/btn_right', function () { if (pageIdx < pageMax) { pageIdx++; render(); } });
    h.on('WXuanbang1/btn_xbjl', function () { winXbjl(); });
    h.on('WXuanbang1/btn_exit', function () { removeLayer(h); refreshHall(); });
    pageIdx = Math.floor((curIdx() - 1) / 10);
    render();
    return h;
  }
  function winXuanbang(entry) {
    var r = E.xbFight(S, entry.id); if (!r.ok) return msg('提示', r.msg);
    save();
    var h = addLayer('WXuanbang');
    var opp = S.role.obj[entry.id];
    var sides = [{ photo: S.base.photo, mz: S.base.mz, power: r.myPower, state: S.base.state }, { photo: opp.photo, mz: opp.mz, power: opp.power, state: opp.state }];
    ['1', '2'].forEach(function (slot, i) {
      var d = sides[i], p = 'WXuanbang/node_role/' + slot + '/';
      setPhotoIn(h.find(p + 'spr_photo'), { photo: d.photo });
      setLabel(h.find(p + 'label_name/label_name'), d.mz);
      setLabel(h.find(p + 'label_power/label_power'), showVal(d.power));
      var st = D.states[d.state - 1] || D.states[0];
      setRich(h.find(p + 'label_state/label_state'), itemStr(st.name, st.grade));
    });
    h.hide('btn_confirm');
    var kids = Array.prototype.filter.call(h.find('WXuanbang/node_des/label_des/lay_des').children, function (c) { return c.classList && c.classList.contains('og-node'); });
    kids.forEach(function (k, i) { var el = k.querySelector('[data-name="label_des"]'); if (el && r.lines[i] !== undefined) { setLabel(el, r.lines[i]); } });
    stepDriver(h, r.lines.length, function () { h.show('btn_confirm'); h.hide('btn_next'); }, 'node_des/label_des/lay_des');
    h.on('btn_confirm', function () {
      var h2 = addLayer('WXuanbang2');
      var txt = r.res === 3 ? '你获胜了\n玄榜排名上升至' + (S.base.xbpm || '无') + '名' : '你遗憾落败';
      setRich(h2.find('node_res/label_res'), txt);
      h2.on('btn_over', function () { removeLayer(h2); removeLayer(h); winXuanbang1(); });
    });
    return h;
  }

  /* ================= 擂台战：WLeitai1（挑战者列表）/ WLeitai（对决）/ WLeitai2（结果） ================= */
  function startLeitai(a) {
    E.ltEnsure(S);
    if (!S.lt.role.length) return msg('提示', '本月暂无擂台挑战者');
    save(); var h = winLeitai1(a); refreshHall(); return h;
  }
  function fillLeitaiCard(h, k, entry) {
    var p = 'WLeitai1/node_info' + k + '/lay_info/';
    var role = entry.role, table = E.leitRow(entry.table);
    setPhotoIn(h.find(p + 'node_spr/spr_photo'), role);
    setLabel(h.find(p + 'label_name/label_name'), role.mz);
    setLabel(h.find(p + 'label_power/label_power'), showVal(role.power));
    setLabel(h.find(p + 'label_lucky/label_lucky'), role.lucky);
    setLabel(h.find(p + 'label_jq/label_jq'), role.jq);
    var st = D.states[role.state - 1] || D.states[0]; setRich(h.find(p + 'label_state/label_state'), itemStr(st.name, st.grade));
    var bd = D.bodies.filter(function (b) { return b.id === role.linggen; })[0] || D.bodies[0]; setRich(h.find(p + 'label_lg/label_lg'), itemStr(pinText(bd.pin) + bd.name, bd.grade));
    var zm = S.zm.obj[role.zmid] || { zmmz: '散修', zmlv: 1 }; var posRow = E.zmPosRow(zm.zmlv || 1, role.zmpos) || D.zmPos[0];
    setLabel(h.find(p + 'label_zm/label_zm'), zm.zmmz);
    setRich(h.find(p + 'label_zm/label_pos'), itemStr(posRow.shenfen, posRow.grade));
    var jq = E.roleJqName(role.jq || 0); setRich(h.find(p + 'label_gx/label_gx'), itemStr(jq.name, jq.grade));
    setRich(h.find(p + 'label_des/label_des'), esc(table.content));
    var stake = table.stake > 0 ? table.stake * (role.state || 1) : 0;
    setRich(h.find(p + 'label_ct/label_ct'), stake > 0 ? String(stake) : '无');
    h.show(p + 'label_ct/spr_ls', stake > 0);
    var resOn = entry.state > 0;
    h.find(p + 'node_res').style.display = resOn ? '' : 'none';
    h.show(p + 'btn_ws', entry.state === 0); h.show(p + 'btn_yz', entry.state === 0);
    if (resOn) {
      setLabel(h.find(p + 'node_res/label_res'), entry.state === 1 ? '获胜' : entry.state === 2 ? '落败' : '已无视');
      h.show(p + 'node_res/spr_win', entry.state === 1);
      h.show(p + 'node_res/spr_lose', entry.state === 2);
      h.show(p + 'node_res/spr_ws', entry.state === 3);
    }
    var canAct = (S.actInfo.totalDays || 0) > 0 && entry.state === 0;
    [p + 'btn_ws', p + 'btn_yz'].forEach(function (path) {
      var b = h.find(path); b.style.opacity = canAct ? 1 : 0.45;
      b.style.pointerEvents = canAct ? 'auto' : 'none'; b.style.cursor = canAct ? 'pointer' : 'default';
    });
  }
  function winLeitai1(a) {
    var h = addLayer('WLeitai1');
    E.ltEnsure(S);
    function render() {
      var lt = S.lt || { role: [] };
      ['1', '2'].forEach(function (k, idx) {
        var card = h.find('WLeitai1/node_info' + k), entry = lt.role[idx];
        if (!entry) { card.style.display = 'none'; return; }
        card.style.display = '';
        fillLeitaiCard(h, k, entry);
        var p = 'WLeitai1/node_info' + k + '/lay_info/';
        var ws = h.find(p + 'btn_ws'), yz = h.find(p + 'btn_yz');
        if (!ws._bound) {
          ws._bound = true;
          ws.addEventListener('click', function () {
            if ((S.actInfo.totalDays || 0) <= 0) return msg('提示', '本月剩余行动天数不足');
            var r = E.ltIgnore(S, idx); if (!r.ok) return msg('提示', r.msg);
            save(); render();
          });
        }
        if (!yz._bound) {
          yz._bound = true;
          yz.addEventListener('click', function () {
            if ((S.actInfo.totalDays || 0) <= 0) return msg('提示', '本月剩余行动天数不足');
            removeLayer(h); winLeitai(idx, a);
          });
        }
      });
      relayout(h);
    }
    h.on('btn_exit', function () {
      removeLayer(h);
      var r = E.beginZeroAct(S, a.id); if (r.ok) save();
      refreshHall();
    });
    render();
    return h;
  }
  function winLeitai(idx, a) {
    var r = E.ltFight(S, idx); if (!r.ok) return msg('提示', r.msg);
    save();
    var h = addLayer('WLeitai');
    var opp = r.opp;
    var sides = [{ photo: S.base.photo, mz: S.base.mz, power: r.myPower, state: S.base.state }, { photo: opp.photo, mz: opp.mz, power: opp.power, state: opp.state }];
    ['1', '2'].forEach(function (slot, i) {
      var d = sides[i], p = 'WLeitai/node_role/' + slot + '/';
      setPhotoIn(h.find(p + 'spr_photo'), { photo: d.photo });
      setLabel(h.find(p + 'label_name/label_name'), d.mz);
      setLabel(h.find(p + 'label_power/label_power'), showVal(d.power));
      var st = D.states[d.state - 1] || D.states[0]; setRich(h.find(p + 'label_state/label_state'), itemStr(st.name, st.grade));
    });
    h.hide('btn_confirm');
    var kids = Array.prototype.filter.call(h.find('WLeitai/node_des/label_des/lay_des').children, function (c) { return c.classList && c.classList.contains('og-node'); });
    kids.forEach(function (k, i) { var el = k.querySelector('[data-name="label_des"]'); if (el && r.lines[i] !== undefined) setLabel(el, r.lines[i]); });
    stepDriver(h, r.lines.length, function () { h.show('btn_confirm'); h.hide('btn_next'); }, 'node_des/label_des/lay_des');
    h.on('btn_confirm', function () {
      var h2 = addLayer('WLeitai2');
      var txt = (r.res === 1 ? '你获胜了，' : '你落败了，') + '与' + esc(opp.mz) + '交情<color=' + (r.delta >= 0 ? '#36A800' : '#f53838') + '>' + (r.delta > 0 ? '+' : '') + r.delta + '</color>';
      if (r.stakeWin > 0) txt += '，对方添彩' + r.stakeWin + '灵石归你所有';
      setRich(h2.find('node_res/label_res'), txt);
      h2.on('btn_over', function () { removeLayer(h2); removeLayer(h); winLeitai1(a); });
    });
    refreshHall();
    return h;
  }

  /* ================= 仙道大会：WXddh1（三选一/场次）/ WXddh（对决）/ WXddh2（战果）/ WXddh3（奖励） ================= */
  function startXddh(a) {
    E.xdStart(S);
    S.actInfo.curAction = a; // 原版 startAct 记录当前行动；关闭时按 state==3 决定是否从行动列表移除
    save(); var h = winXddh1(a); refreshHall(); return h;
  }
  function fillXddhCard(h, k, entry) {
    var p = 'WXddh1/node_info' + k + '/lay_info/';
    var role = entry.role;
    setPhotoIn(h.find(p + 'node_spr/spr_photo'), role);
    setLabel(h.find(p + 'label_name/label_name'), role.mz);
    setLabel(h.find(p + 'label_power/label_power'), showVal(role.power));
    setLabel(h.find(p + 'label_lucky/label_lucky'), role.lucky);
    setLabel(h.find(p + 'label_jq/label_jq'), role.jq);
    var st = D.states[role.state - 1] || D.states[0]; setRich(h.find(p + 'label_state/label_state'), itemStr(st.name, st.grade));
    var bd = D.bodies.filter(function (b) { return b.id === role.linggen; })[0] || D.bodies[0]; setRich(h.find(p + 'label_lg/label_lg'), itemStr(pinText(bd.pin) + bd.name, bd.grade));
    var zm = S.zm.obj[role.zmid] || { zmmz: '散修', zmlv: 1 }; var posRow = E.zmPosRow(zm.zmlv || 1, role.zmpos) || D.zmPos[0];
    setLabel(h.find(p + 'label_zm/label_zm'), zm.zmmz);
    setRich(h.find(p + 'label_zm/label_pos'), itemStr(posRow.shenfen, posRow.grade));
    var jq = E.roleJqName(role.jq || 0); setRich(h.find(p + 'label_gx/label_gx'), itemStr(jq.name, jq.grade));
  }
  function winXddh1(a) {
    var h = addLayer('WXddh1');
    E.xdStart(S);
    function render() {
      var xd = E.xdEnsure(S), over = E.xdIsOver(S);
      setLabel(h.find('WXddh1/label_cur/label_cur'), '当前第' + xd.cur + '/3场');
      setLabel(h.find('WXddh1/label_power/label_power'), '本次仙道大会战力剩余' + showVal(xd.power));
      for (var k = 1; k <= 3; k++) {
        var card = h.find('WXddh1/node_info' + k), entry = xd.role[k - 1];
        if (!entry) { card.style.display = 'none'; continue; }
        card.style.display = '';
        if (!entry.role.new && S.role.obj[entry.role.id]) entry.role = S.role.obj[entry.role.id];
        fillXddhCard(h, k, entry);
        var p = 'WXddh1/node_info' + k + '/lay_info/';
        h.find(p + 'node_res').style.display = entry.state > 0 ? '' : 'none';
        h.show(p + 'btn_yz', entry.state === 0);
        h.show(p + 'node_res/spr_lose', entry.state === 2);
        h.show(p + 'node_res/spr_win', entry.state === 1);
        setLabel(h.find(p + 'node_res/label_res'), entry.state === 1 ? '获胜' : entry.state === 2 ? '落败' : '');
        var canAct = (S.actInfo.totalDays || 0) > 0 && !over && entry.state === 0;
        var b = h.find(p + 'btn_yz');
        b.style.opacity = canAct ? 1 : 0.45; b.style.pointerEvents = canAct ? 'auto' : 'none'; b.style.cursor = canAct ? 'pointer' : 'default';
      }
      h.find('WXddh1/node_info1').style.display = xd.role[0] ? '' : 'none';
      h.find('WXddh1/node_info2').style.display = xd.role[1] ? '' : 'none';
      h.find('WXddh1/node_info3').style.display = xd.role[2] ? '' : 'none';
      setLabel(h.find('WXddh1/btn_next/Label'), xd.state === 2 ? '完成' : '下一场');
      var nb = h.find('WXddh1/btn_next');
      nb.style.opacity = over ? 1 : 0.45; nb.style.pointerEvents = over ? 'auto' : 'none'; nb.style.cursor = over ? 'pointer' : 'default';
      relayout(h);
    }
    [1, 2, 3].forEach(function (k) {
      h.find('WXddh1/node_info' + k + '/lay_info/btn_yz').addEventListener('click', function () {
        var e = E.xdEnsure(S).role[k - 1];
        if (!e || e.state !== 0) return;
        if ((S.actInfo.totalDays || 0) <= 0) return msg('提示', '本月剩余行动天数不足');
        if (E.xdIsOver(S)) return;
        removeLayer(h); winXddh(k - 1, a);
      });
    });
    h.on('WXddh1/btn_next', function () {
      if (!E.xdIsOver(S)) return;
      var r = E.xdNext(S); if (!r.ok) return msg('提示', r.msg || '当前无法继续');
      save();
      if (r.kind === 'next') { render(); return; }
      winXddh3(a, function () {
        removeLayer(h);
        var c = E.xdClose(S); if (c.ok) save();
        refreshHall();
      });
    });
    h.on('WXddh1/btn_exit', function () {
      removeLayer(h);
      var c = E.xdClose(S); if (c.ok) save();
      refreshHall();
    });
    render();
    return h;
  }
  function winXddh(idx, a) {
    var r = E.xdFight(S, idx); if (!r.ok) return msg('提示', r.msg);
    save();
    var h = addLayer('WXddh');
    var xd = E.xdEnsure(S), opp = S.role.obj[r.roleId] || xd.role[idx].role;
    var sides = [{ photo: S.base.photo, mz: S.base.mz, power: r.myPower, state: S.base.state }, { photo: opp.photo, mz: opp.mz, power: r.oppPower, state: opp.state }];
    ['1', '2'].forEach(function (slot, i) {
      var d = sides[i], p = 'WXddh/node_role/' + slot + '/';
      setPhotoIn(h.find(p + 'spr_photo'), { photo: d.photo });
      setLabel(h.find(p + 'label_name/label_name'), d.mz);
      setLabel(h.find(p + 'label_power/label_power'), showVal(d.power));
      var st = D.states[d.state - 1] || D.states[0]; setRich(h.find(p + 'label_state/label_state'), itemStr(st.name, st.grade));
    });
    h.hide('btn_confirm');
    var kids = Array.prototype.filter.call(h.find('WXddh/node_des/label_des/lay_des').children, function (c) { return c.classList && c.classList.contains('og-node'); });
    kids.forEach(function (k, i) { var el = k.querySelector('[data-name="label_des"]'); if (el && r.lines[i] !== undefined) setLabel(el, r.lines[i]); });
    stepDriver(h, r.lines.length, function () { h.show('btn_confirm'); h.hide('btn_next'); }, 'node_des/label_des/lay_des');
    h.on('WXddh/btn_confirm', function () {
      var h2 = addLayer('WXddh2');
      setRich(h2.find('node_res/label_res'), r.text);
      h2.on('btn_over', function () { removeLayer(h2); removeLayer(h); winXddh1(a); });
    });
    refreshHall();
    return h;
  }
  function winXddh3(a, onDone) {
    var info = E.xdGrant(S); save();
    var h = addLayer('WXddh3');
    var suc = h.find('WXddh3/node_res/node_suc'), fail = h.find('WXddh3/node_res/node_fail');
    suc.style.display = info.wins > 0 ? '' : 'none';
    fail.style.display = info.wins > 0 ? 'none' : '';
    if (info.wins > 0) {
      setRich(h.find('WXddh3/node_res/node_suc/label_res'), '本次仙道大会共取得' + info.wins + '胜');
      if (info.ok) {
        var aw = info.award;
        setRich(h.find('WXddh3/node_res/node_suc/label_name'), itemStr(aw.name, aw.grade));
        setSpriteSrc(h.find('WXddh3/node_res/node_suc/spr_type'), 'ui', 'wx0' + aw.type);
        setLabel(h.find('WXddh3/node_res/node_suc/lay_power/label_power'), '+' + showVal(aw.power));
        setLabel(h.find('WXddh3/node_res/node_suc/label_num'), 'x' + aw.count);
      }
    } else {
      setRich(h.find('WXddh3/node_res/node_fail/label_res'), '本次仙道大会没有取得胜利');
    }
    h.on('WXddh3/btn_confirm', function () { removeLayer(h); if (onDone) onDone(); });
    relayout(h);
    return h;
  }

  /* ================= 拜访：WBaifang6（进入确认）/ WBaifang1（拜访对象）/ WYouli2（选人）/ WBaifang2（结果）/ WBaifang3-5,7（确认） ================= */
  function startBaifang(a) {
    var r = E.bfStart(S, a.id); if (!r.ok) return msg('提示', r.msg);
    save();
    var h = r.needInit ? winBaifang6(a) : winBaifang1(a);
    refreshHall(); return h;
  }
  function bfSetBtn(btn, cond) {
    if (!btn) return;
    btn.style.opacity = cond ? 1 : 0.45;
    btn.style.pointerEvents = cond ? 'auto' : 'none';
    btn.style.cursor = cond ? 'pointer' : 'default';
  }
  function winBaifang6(a) {
    var h = addLayer('WBaifang6');
    setLabel(h.find('label_title'), '拜访');
    setLabel(h.find('lay_text/label_zm/label_text'), '拜访耗时3天');
    setLabel(h.find('lay_text/label_num/label_text'), '可拜访已登场的修士');
    h.on('btn_confirm', function () {
      var r = E.bfConfirm(S); if (!r.ok) return msg('提示', r.msg);
      save(); removeLayer(h); winBaifang1(a); refreshHall();
    });
    h.on('btn_exit', function () { E.bfCancel(S); save(); removeLayer(h); refreshHall(); });
    return h;
  }
  function bfShowResult(title, text) {
    var h = addLayer('WBaifang2');
    setLabel(h.find('label_title'), title);
    setRich(h.find('node_res/label_res'), text);
    h.on('btn_over', function () { removeLayer(h); });
    return h;
  }
  function bfAsk(layerName, text, onOk) {
    var h = addLayer(layerName);
    if (text != null) setRich(h.find('node_res/label_res'), text);
    h.on('btn_over', function () { removeLayer(h); });
    h.on('btn_confirm', function () { removeLayer(h); onOk(); });
    return h;
  }
  // 通用选人器（原版 WYouli2）：拜访（type=2）与游历邀请（type=1）共用
  function openRolePicker(opts) {
    var h = addLayer('WYouli2');
    setLabel(h.find('lbl_title'), opts.title || '拜访');
    var tpl = h.find('node_clone').cloneNode(true); h.hide('node_clone');
    var content = h.find('WYouli2/node_rh/scr/view/content'); content.dataset.manual = '1';
    content.style.left = '0px'; content.style.top = '0px'; content.style.bottom = 'auto'; content.style.width = '612px'; content.style.height = 'auto';
    var view = h.find('WYouli2/node_rh/scr/view'); view.style.overflowY = 'auto'; view.style.overflowX = 'hidden';
    h.hide('node_top/node_slc');
    var SORTS = ['按交情从高到低排序', '按交情从低到高排序', '按战力从高到低排序', '按战力从低到高排序', '按境界从高到低排序', '按境界从低到高排序'];
    var pageIdx = 0, sortType = 0;
    function sorted(ids) {
      var f = [
        function (a, b) { return b.jq - a.jq; }, function (a, b) { return a.jq - b.jq; },
        function (a, b) { return b.power - a.power; }, function (a, b) { return a.power - b.power; },
        function (a, b) { return b.state - a.state; }, function (a, b) { return a.state - b.state; }
      ][sortType];
      return ids.map(function (id) { return S.role.obj[id]; }).filter(Boolean).sort(f);
    }
    function render() {
      var lists = opts.lists(), arr = sorted(pageIdx === 0 ? lists.same : lists.other);
      var w0 = h.find('node_btn/btn_my/spr_wxz'), w1 = h.find('node_btn/btn_sj/spr_wxz');
      if (w0) w0.style.opacity = pageIdx === 0 ? '0' : '1';
      if (w1) w1.style.opacity = pageIdx === 1 ? '0' : '1';
      content.innerHTML = '';
      arr.forEach(function (r, i) {
        var el = tpl.cloneNode(true); el.style.display = '';
        el.style.position = 'absolute'; el.style.left = ((i % 4) * 153 + 6) + 'px'; el.style.top = (Math.floor(i / 4) * 282 + 6) + 'px'; el.style.bottom = 'auto';
        el.style.width = '147px'; el.style.height = '264px';
        setPhotoIn(qp(el, 'spr_photo'), r);
        setLabel(qp(el, 'label_name'), r.mz + '[' + (r.sex === 1 ? '男' : '女') + ']');
        var mark = opts.mark ? opts.mark(r.id) : 0;
        var b0 = qp(el, 'btn_0'), b1 = qp(el, 'btn_1'), b2 = qp(el, 'btn_2');
        setLabel(qp(el, 'btn_0/lbl_text'), opts.btnText || '拜访');
        if (b0) b0.style.display = mark === 0 ? '' : 'none';
        if (b1) b1.style.display = mark === 1 ? '' : 'none';
        if (b2) b2.style.display = mark === 2 ? '' : 'none';
        if (b0 && mark === 0) {
          b0.style.pointerEvents = 'auto'; b0.style.cursor = 'pointer';
          b0.addEventListener('click', function () {
            if (opts.onPick(r.id, { close: function () { removeLayer(h); }, render: render })) removeLayer(h);
          });
        }
        content.appendChild(el);
      });
      var rows = Math.ceil(arr.length / 4);
      content.style.height = Math.max(770, rows * 282 + 12) + 'px';
      relayout(h);
    }
    h.on('node_btn/btn_my', function () { pageIdx = 0; render(); });
    h.on('node_btn/btn_sj', function () { pageIdx = 1; render(); });
    var sortEls = Array.prototype.filter.call(h.find('node_top/node_slc').querySelectorAll('.og-node'), function (el) { return /item_clone$/.test(el.dataset.name || ''); });
    sortEls.forEach(function (el, i) {
      el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
      el.addEventListener('click', function () { sortType = i; setLabel(h.find('node_top/btn_slc/label_slc'), SORTS[i]); h.hide('node_top/node_slc'); render(); });
    });
    h.on('node_top/btn_slc', function () { var s = h.find('node_top/node_slc'); s.style.display = (s.style.display === 'none') ? '' : 'none'; });
    h.on('btn_exit', function () { removeLayer(h); });
    setLabel(h.find('node_top/btn_slc/label_slc'), SORTS[0]);
    render();
    return h;
  }
  function openBaifangPicker(onPick) {
    return openRolePicker({ title: '拜访', btnText: '拜访', lists: function () { return E.bfList(S); }, onPick: function (id) { onPick(id); return true; } });
  }
  function winBaifang1(a) {
    var h = addLayer('WBaifang1');
    function fillTarget() {
      var c = E.bfInfoOf(S); if (!c) return;
      var role = c.role, p = 'node_info1/lay_info/';
      setPhotoIn(h.find(p + 'node_spr/spr_photo'), role);
      setLabel(h.find(p + 'label_name/label_name'), role.mz);
      setLabel(h.find(p + 'label_power/label_power'), showVal(role.power));
      setLabel(h.find(p + 'label_lucky/label_lucky'), role.lucky);
      setLabel(h.find(p + 'label_jq/label_jq'), role.jq);
      var st = D.states[role.state - 1] || D.states[0]; setRich(h.find(p + 'label_state/label_state'), itemStr(st.name, st.grade));
      var bd = D.bodies.filter(function (b) { return b.id === role.linggen; })[0] || D.bodies[0]; setRich(h.find(p + 'label_lg/label_lg'), itemStr(pinText(bd.pin) + bd.name, bd.grade));
      setLabel(h.find(p + 'label_zm/label_zm'), c.zm.zmmz);
      setRich(h.find(p + 'label_zm/label_pos'), itemStr(c.posRow.shenfen, c.posRow.grade));
      var jq = E.roleJqName(role.jq || 0); setRich(h.find(p + 'label_gx/label_gx'), itemStr(jq.name, jq.grade));
    }
    function render() {
      var info = S.bfInfo || { role: 0, count: 0 };
      var has = !!(info.role && S.role.obj[info.role]);
      h.find('node_info1/lay_info').style.display = has ? '' : 'none';
      h.find('node_info2').style.display = has ? '' : 'none';
      var add = h.find('node_info1/btn_add'); add.style.display = has ? 'none' : '';
      if (has) {
        fillTarget();
        setLabel(h.find('node_info2/lbl_count/lbl_count'), '行动次数：' + (info.count || 0));
        setLabel(h.find('node_info2/btn_xx/lay_xx/lbl_xx'), String(E.BF_COST));
        var b = E.bfBtns(S);
        bfSetBtn(h.find('node_info2/btn_xx'), b.refresh);
        bfSetBtn(h.find('node_info2/btn_wh'), b.can);
        bfSetBtn(h.find('node_info2/btn_qc'), b.can);
        bfSetBtn(h.find('node_info2/btn_jb'), b.alive);
        bfSetBtn(h.find('node_info2/btn_tx'), b.alive);
        bfSetBtn(h.find('node_info2/btn_txi'), b.alive);
        bfSetBtn(h.find('node_info2/btn_js'), b.alive);
      }
      relayout(h);
    }
    function afterAct(kind) {
      var r = E.bfDo(S, kind); if (!r.ok) return msg('提示', r.msg);
      save(); render(); refreshHall();
      bfShowResult(r.title, r.text);
    }
    function askOrDo(kind) {
      var info = S.bfInfo || {}; var role = S.role.obj[info.role]; if (!role) return;
      var b = E.bfBtns(S);
      if (!b.can || (role.jb && kind !== 'wh' && kind !== 'qc')) return;
      if (kind === 'txi' || kind === 'js') {
        if (kind === 'txi' && role.jq > -100) return msg('提示', '交情不满足条件');
        if (kind === 'js' && role.jq > -500) return msg('提示', '交情不满足条件');
        if (kind === 'js' && role.zmid === S.zm.zmid) return msg('提示', '不可击杀本门修士');
        var p = kind === 'txi' ? E.bfTxiChance(S).p : E.bfJsChance(S).p;
        var txt = kind === 'txi'
          ? '当前偷袭成功率' + p + '%，偷袭成功会使对方战力降低，偷袭失败自身会受伤，是否进行偷袭？'
          : '当前击杀成功率' + p + '%，击杀成功对方会陨落，击杀失败自身会受伤，是否进行击杀？';
        return bfAsk(kind === 'txi' ? 'WBaifang5' : 'WBaifang7', txt, function () { afterAct(kind); });
      }
      if (kind === 'qc' || kind === 'jb') {
        if (kind === 'qc' && role.jq < 100) return msg('提示', '交情不满足条件');
        if (kind === 'jb' && role.jq < 500) return msg('提示', '交情不满足条件');
        return bfAsk(kind === 'qc' ? 'WBaifang3' : 'WBaifang4', null, function () { afterAct(kind); });
      }
      afterAct(kind);
    }
    h.find('node_info1/btn_add').addEventListener('click', function () {
      if ((S.bfInfo || {}).role) return;
      openBaifangPicker(function (roleId) {
        var r = E.bfSetRole(S, roleId); if (!r.ok) return msg('提示', r.msg);
        save(); render();
      });
    });
    h.on('btn_xx', function () { var r = E.bfRefresh(S); if (!r.ok) return msg('提示', r.msg); save(); render(); });
    h.on('btn_wh', function () { askOrDo('wh'); });
    h.on('btn_qc', function () { askOrDo('qc'); });
    h.on('btn_jb', function () { askOrDo('jb'); });
    h.on('btn_tx', function () { askOrDo('tx'); });
    h.on('btn_txi', function () { askOrDo('txi'); });
    h.on('btn_js', function () { askOrDo('js'); });
    h.on('btn_exit', function () { removeLayer(h); E.bfClose(S); save(); refreshHall(); });
    render();
    return h;
  }

  /* ================= 拍卖会：WPaimaihang（主窗口）/ WPaimaihang1（拍卖结果） ================= */
  function startPaimaihang(a) {
    var r = E.pmhEnter(S, a.id); if (!r.ok) return msg('提示', r.msg);
    save(); var h = winPaimaihang(a); refreshHall(); return h;
  }
  function winPaimaihang(a) {
    var h = addLayer('WPaimaihang');
    var st = E.pmhStage(S);
    var cards = st.cards.map(function (c) { return { c: c, checked: false }; });
    var content = h.find('WPaimaihang/node_reward/New ScrollView/view/content');
    var svView = h.find('WPaimaihang/node_reward/New ScrollView/view'); svView.style.overflowY = 'auto'; svView.style.overflowX = 'hidden';
    var els = Array.prototype.filter.call(content.children, function (x) { return x.classList && x.classList.contains('og-node'); });
    var curCost = [0, 0];
    function bal(t) { return t === 2 ? S.base.lingshi : S.base.xianyu; }
    function afford(it) {
      var c = it.c, idx = c.needType === 2 ? 0 : 1;
      return it.checked || bal(c.needType) >= curCost[idx] + c.needVal;
    }
    function refresh() {
      curCost = [0, 0];
      cards.forEach(function (it) { if (it.checked) curCost[it.c.needType === 2 ? 0 : 1] += it.c.needVal; });
      cards.forEach(function (it, i) {
        var el = els[i]; if (!el) return;
        var can = afford(it);
        var tg = qp(el, 'New Toggle');
        if (tg) {
          tg.style.display = can ? '' : 'none';
          tg.style.pointerEvents = can ? 'auto' : 'none';
          tg.style.cursor = can ? 'pointer' : 'default';
          var ck = q(tg, 'checkmark'); if (ck) ck.style.display = it.checked ? '' : 'none';
        }
        var topProb = Array.prototype.filter.call(el.children, function (x) { return x.dataset && x.dataset.name === 'label_prob'; })[0];
        if (topProb) { topProb.style.display = can ? 'none' : ''; if (!can) setLabel(topProb, it.c.needType === 2 ? '灵石不足' : '仙玉不足'); }
      });
      var totOn = curCost[0] > 0 || curCost[1] > 0, lsOn = curCost[0] > 0, xyOn = curCost[1] > 0;
      h.show('node_total', totOn);
      [['node_total/lay_total/label_ls', lsOn], ['node_total/lay_total/spr_ls', lsOn], ['node_total/lay_total/label_xy', xyOn], ['node_total/lay_total/spr_xy', xyOn]].forEach(function (p) { h.show(p[0], p[1]); });
      if (lsOn) setLabel(h.find('node_total/lay_total/label_ls'), ' ' + showVal(curCost[0]));
      if (xyOn) setLabel(h.find('node_total/lay_total/label_xy'), ' ' + showVal(curCost[1]));
      var bc = h.find('WPaimaihang/btn_confirm');
      bc.style.opacity = totOn ? 1 : 0.5; bc.style.pointerEvents = totOn ? 'auto' : 'none'; bc.style.cursor = totOn ? 'pointer' : 'default';
      relayout(h);
    }
    cards.forEach(function (it, i) {
      var el = els[i]; if (!el) return;
      var c = it.c;
      setRich(qp(el, 'node_gf/label_name'), '<u>' + itemStr(c.item.name, c.item.grade) + '</u>x' + c.num);
      setLabel(qp(el, 'node_gf/label_pin'), kindText(c.item.kind, c.item.pin));
      setLabel(qp(el, 'node_gf/lay_cost/label_cost'), showVal(c.needVal));
      var sls = qp(el, 'node_gf/lay_cost/spr_ls'), sxy = qp(el, 'node_gf/lay_cost/spr_xy');
      if (sls) sls.style.display = c.needType === 2 ? '' : 'none';
      if (sxy) sxy.style.display = c.needType === 3 ? '' : 'none';
      setLabel(qp(el, 'node_gf/label_prob'), '成功率' + c.rate + '%');
      var tg = qp(el, 'New Toggle');
      if (tg) tg.addEventListener('click', function (ev) {
        if (ev && ev.stopPropagation) ev.stopPropagation();
        if (!afford(it)) return;
        it.checked = !it.checked;
        refresh();
      });
    });
    setLabel(h.find('node_reward/label_title'), '第' + st.stage + '场');
    setRich(h.find('node_reward/label_des/label_des'), st.nextState ? itemStr(st.nextState.name, st.nextState.grade) + '可参加第' + (st.stage + 1) + '场' : '');
    var bn = h.find('WPaimaihang/btn_next');
    bn.style.display = st.nextState ? '' : 'none';
    bn.style.opacity = st.canNext ? 1 : 0.5; bn.style.pointerEvents = st.canNext ? 'auto' : 'none'; bn.style.cursor = st.canNext ? 'pointer' : 'default';
    h.on('btn_confirm', function () {
      var picks = cards.filter(function (it) { return it.checked; }).map(function (it) { return it.c; });
      if (!picks.length) return;
      var r = E.pmhConfirm(S, picks); if (!r.ok) return msg('提示', r.msg);
      save(); removeLayer(h); winPaimaihang1(a, r); refreshHall();
    });
    h.on('btn_next', function () {
      if (!st.canNext) return;
      var r = E.pmhNext(S); if (!r.ok) return msg('提示', r.msg);
      save(); removeLayer(h); winPaimaihang(a); refreshHall();
    });
    h.on('btn_exit', function () {
      E.pmhExit(S); save(); removeLayer(h); refreshHall();
    });
    refresh();
    return h;
  }
  function winPaimaihang1(a, r) {
    var h = addLayer('WPaimaihang1');
    setLabel(h.find('node_gf/label_des'), r.labelDes);
    var cont = h.find('WPaimaihang1/node_gf/node_layout');
    var slots = Array.prototype.filter.call(cont.children, function (x) { return x.classList && x.classList.contains('og-node'); });
    slots.forEach(function (slot, i) {
      var res = r.results[i];
      if (!res) { slot.style.display = 'none'; return; }
      slot.style.display = '';
      setRich(qp(slot, 'lay_item/label_name'), res.text);
      var ls = qp(slot, 'lay_item/spr_ls'), xy = qp(slot, 'lay_item/spr_xy');
      if (ls) ls.style.display = (!res.win && res.needType === 2) ? '' : 'none';
      if (xy) xy.style.display = (!res.win && res.needType === 3) ? '' : 'none';
    });
    h.on('btn_exit', function () {
      removeLayer(h);
      if (r.final) refreshHall(); else { winPaimaihang(a); refreshHall(); }
    });
    relayout(h);
    return h;
  }

  /* ================= 游历：WYouli1（选同伴）/ WYouli（事件，无退出）/ WYouli4（奖励汇总）/ WYouli3（拒绝）/ WYouli2（邀请选人） ================= */
  function startYouli(a) {
    var r = E.ylBegin(S, a.id); if (!r.ok) return msg('提示', r.msg);
    save();
    var h = r.state === 0 ? winYouli1(a) : winYouli(a);
    refreshHall(); return h;
  }
  function fillYouliCard(h, k, roleId) {
    var p = 'WYouli1/node_info' + k + '/', q = p + 'lay_info/';
    var card = h.find('WYouli1/node_info' + k), info = h.find(p + 'lay_info'), add = h.find(p + 'spr_add');
    var role = roleId ? S.role.obj[roleId] : null;
    card.style.display = '';
    if (!role) { info.style.display = 'none'; add.style.display = ''; return; }
    info.style.display = ''; add.style.display = 'none';
    setPhotoIn(h.find(q + 'node_spr/spr_photo'), role);
    setLabel(h.find(q + 'label_name/label_name'), role.mz);
    setLabel(h.find(q + 'label_power/label_power'), showVal(role.power));
    setLabel(h.find(q + 'label_lucky/label_lucky'), role.lucky);
    setLabel(h.find(q + 'label_jq/label_jq'), role.jq);
    var st = D.states[role.state - 1] || D.states[0]; setRich(h.find(q + 'label_state/label_state'), itemStr(st.name, st.grade));
    var bd = D.bodies.filter(function (b) { return b.id === role.linggen; })[0] || D.bodies[0]; setRich(h.find(q + 'label_lg/label_lg'), itemStr(pinText(bd.pin) + bd.name, bd.grade));
    var zm = S.zm.obj[role.zmid] || { zmmz: '散修', zmlv: 1 }; var posRow = E.zmPosRow(zm.zmlv || 1, role.zmpos) || D.zmPos[0];
    setLabel(h.find(q + 'label_zm/label_zm'), zm.zmmz);
    setRich(h.find(q + 'label_zm/label_pos'), itemStr(posRow.shenfen, posRow.grade));
    var jq = E.roleJqName(role.jq || 0); setRich(h.find(q + 'label_gx/label_gx'), itemStr(jq.name, jq.grade));
  }
  function winYouli1(a) {
    var h = addLayer('WYouli1');
    h.hide('WYouli1/node_event_clone'); // prefab 残留模板（位于舞台外），原版未使用
    function render() {
      var yl = E.ylEnsure(S);
      setLabel(h.find('WYouli1/label_title'), '每次游历耗时' + (yl.days || 15) + '天');
      for (var k = 1; k <= 3; k++) fillYouliCard(h, k, yl.role[k - 1]);
      relayout(h);
    }
    for (var k = 0; k < 3; k++) {
      (function (slot) {
        h.on('WYouli1/node_info' + (slot + 1) + '/spr_add', function () {
          var yl = E.ylEnsure(S);
          if (yl.role[slot]) return;
          var lists = E.ylInviteList(S);
          var avail = lists.same.concat(lists.other).filter(function (id) { return yl.role.indexOf(id) < 0 && yl.refuse.indexOf(id) < 0; });
          if (!avail.length) return msg('提示', '没有可以邀请的同伴');
          openRolePicker({
            title: '邀请', btnText: '邀请',
            lists: function () { return E.ylInviteList(S); },
            mark: function (id) { var y = E.ylEnsure(S); return y.role.indexOf(id) >= 0 ? 1 : y.refuse.indexOf(id) >= 0 ? 2 : 0; },
            onPick: function (id, api) {
              var r = E.ylInvite(S, slot, id); if (!r.ok) return false;
              save();
              if (r.accepted) { render(); return true; }
              var h3 = addLayer('WYouli3');
              setLabel(h3.find('WYouli3/Label'), r.text || '对方找了个理由，拒绝了你的邀请');
              h3.on('btn_over', function () { removeLayer(h3); api.render(); });
              return false;
            }
          });
        });
      })(k);
    }
    h.on('WYouli1/btn_confirm', function () {
      var yl = E.ylEnsure(S);
      yl.state = 1; E.ylOpen(S); save();
      removeLayer(h); winYouli(a); refreshHall();
    });
    h.on('WYouli1/btn_exit', function () { E.ylCancel(S); save(); removeLayer(h); refreshHall(); });
    render();
    return h;
  }
  function winYouli(a) {
    var h = addLayer('WYouli');
    E.ylOpen(S); save();
    var tplRow = h.find('WYouli/node_clone').cloneNode(true); h.hide('WYouli/node_clone');
    var tplLabel = h.find('WYouli/label_clone').cloneNode(true); h.hide('WYouli/label_clone');
    var rowHost = h.find('WYouli/node_reward/scr/view/content'); rowHost.dataset.manual = '1';
    rowHost.style.left = '0px'; rowHost.style.top = '0px'; rowHost.style.height = '315px';
    var rowView = h.find('WYouli/node_reward/scr/view'); rowView.style.overflowX = 'auto'; rowView.style.overflowY = 'hidden';
    var desHost = h.find('WYouli/node_reward/label_des/scr/view/content'); desHost.dataset.manual = '1';
    desHost.style.left = '0px'; desHost.style.top = '0px'; desHost.style.width = '600px';
    var desView = h.find('WYouli/node_reward/label_des/scr/view'); desView.style.overflowY = 'auto'; desView.style.overflowX = 'hidden';
    function scrollEnd() { try { rowView.scrollLeft = rowView.scrollWidth; desView.scrollTop = desView.scrollHeight; } catch (e) { } }
    function render() {
      var yl = E.ylEnsure(S);
      rowHost.innerHTML = ''; desHost.innerHTML = '';
      var count = yl.event.length + (yl.state !== 2 && yl.pending ? 1 : 0);
      for (var i = 0; i < count; i++) {
        var isHistory = i < yl.event.length;
        var row = isHistory ? yl.event[i] : yl.pending;
        var el = tplRow.cloneNode(true); el.style.display = '';
        el.style.position = 'absolute'; el.style.left = (i * 160 + 2) + 'px'; el.style.top = '0px'; el.style.bottom = 'auto';
        el.style.width = '150px'; el.style.height = '315px';
        for (var k = 0; k < 3; k++) {
          (function (kk) {
            var btn = qp(el, 'lay_total/' + kk);
            if (!btn) return;
            var slot = row ? row[kk] : null;
            if (!slot) { btn.style.display = 'none'; return; }
            btn.style.display = '';
            var rr = E.ylRateRow(slot.id);
            if (rr && rr.pic) { var icon = qp(btn, 'icon'); if (icon) setSpriteSrc(icon, 'icon', rr.pic); }
            var yn = qp(btn, 'y'), nn = qp(btn, 'n');
            if (yn) yn.style.display = slot.state === 1 ? '' : 'none';
            if (nn) nn.style.display = slot.state === 2 ? '' : 'none';
            var can = slot.state === 0 && !isHistory;
            btn.style.pointerEvents = can ? 'auto' : 'none'; btn.style.cursor = can ? 'pointer' : 'default';
            if (can) btn.addEventListener('click', function () {
              var r2 = E.ylPick(S, kk); if (!r2.ok) return;
              save(); render(); refreshHall(); scrollEnd();
            });
          })(k);
        }
        var tip = qp(el, 'tip'); if (tip) tip.style.display = isHistory ? '' : 'none';
        rowHost.appendChild(el);
      }
      rowHost.style.width = Math.max(150, count * 160) + 'px';
      var sc = 1; try { sc = (h.stage.getBoundingClientRect().width / 750) || 1; } catch (e) { }
      var y = 0;
      for (var j = 0; j < yl.des.length; j++) {
        var l = tplLabel.cloneNode(true); l.style.display = '';
        l.style.position = 'absolute'; l.style.left = '20px'; l.style.top = y + 'px'; l.style.bottom = 'auto';
        setRich(l, yl.des[j]);
        desHost.appendChild(l);
        var vis = l.querySelector('.og-richtext') || l.querySelector('.og-label');
        var sp = vis ? (vis._textSpan || vis.querySelector('span') || vis) : null;
        var th = sp ? (sp.getBoundingClientRect().height / sc) : 28;
        var lh = Math.max(30, Math.ceil(th) + 4);
        l.style.height = lh + 'px';
        if (vis) vis.style.height = lh + 'px';
        y += lh + 6;
      }
      desHost.style.height = Math.max(256, y) + 'px';
      setLabel(h.find('WYouli/node_day/label_day'), '本次游历已进行' + yl.day + '/' + yl.days + '天');
      var bc = h.find('WYouli/btn_confirm'), done = yl.state === 2;
      bc.style.opacity = done ? 1 : 0.45; bc.style.pointerEvents = done ? 'auto' : 'none'; bc.style.cursor = done ? 'pointer' : 'default';
      relayout(h);
    }
    h.on('WYouli/btn_confirm', function () { if (E.ylEnsure(S).state !== 2) return; winYouli4(); });
    render();
    scrollEnd();
    return h;
  }
  function winYouli4() {
    var h = addLayer('WYouli4');
    var lblTotal = h.find('WYouli4/node_suc/scr_label/view/content/label_total');
    setRich(lblTotal, E.ylSummary(S) || '');
    var rnTotal = richNode(lblTotal); if (rnTotal) rnTotal.style.whiteSpace = 'normal';
    var view = h.find('WYouli4/node_suc/scr_label/view'); view.style.overflowY = 'auto'; view.style.overflowX = 'hidden';
    h.on('btn_over', function () {
      E.ylEnd(S); save(); removeLayer(h);
      L.slice().forEach(function (x) { if (x.name === 'WYouli') removeLayer(x); });
      refreshHall();
    });
    relayout(h);
    return h;
  }

  /* ================= 秘境：WMijing1（列表）/ WMijing（探索）/ WMijing2（破阵）/ WMijing3（开箱）/ WMijing4（遇怪） ================= */
  function startMijing(a) {
    E.mjEnsure(S);
    if (S.mjInfo.state === 0) E.mjSetData(S);
    save();
    var h = S.mjInfo.state === 0 ? winMijing1(a) : winMijing(a);
    refreshHall();
    return h;
  }
  function winMijing1(a) {
    var h = addLayer('WMijing1');
    E.mjEnsure(S);
    var content = h.find('WMijing1/node_rh/scr/view/content'); content.dataset.manual = '1';
    content.style.left = '0px'; content.style.top = '0px'; content.style.height = '632px';
    var view = h.find('WMijing1/node_rh/scr/view'); view.style.overflowY = 'auto'; view.style.overflowX = 'hidden';
    var cards = Array.prototype.filter.call(content.children, function (c) { return c.classList && c.classList.contains('og-node'); }).slice(0, 6);
    function render() {
      var list = E.mjListInfo(S);
      cards.forEach(function (card, i) {
        var info = list[i];
        if (!info) { card.style.display = 'none'; return; }
        card.style.display = '';
        card.style.position = 'absolute'; card.style.left = ((i % 3) * 206) + 'px'; card.style.top = (Math.floor(i / 3) * 316) + 'px'; card.style.bottom = 'auto'; card.style.right = 'auto';
        var row = info.row;
        setRich(qp(card, 'node_gf/label_name'), itemStr(row.name, row.grade));
        var st = D.states[row.min_state - 1] || D.states[0];
        setRich(qp(card, 'node_gf/label_des'), itemStr(st.name, row.grade) + '及以上境界可进入');
        setLabel(qp(card, 'node_gf/label_day'), '进入' + row.days + '天后关闭');
        var btn = qp(card, 'btn_jr'), lr = qp(card, 'btn_jr/label_jr');
        setLabel(lr, info.disp === 1 ? '已探索' : '进入');
        btn.style.opacity = info.canEnter ? 1 : 0.45;
        btn.style.pointerEvents = info.canEnter ? 'auto' : 'none';
        btn.style.cursor = info.canEnter ? 'pointer' : 'default';
        btn.onclick = function () {
          if (!info.canEnter) return;
          var r = E.mjEnter(S, info.idx); if (!r.ok) return msg('提示', r.msg);
          save(); removeLayer(h); winMijing(a); refreshHall();
        };
      });
      content.style.height = Math.max(632, Math.ceil(Math.min(list.length, 6) / 3) * 316) + 'px';
      relayout(h);
    }
    h.on('btn_exit', function () { removeLayer(h); refreshHall(); });
    render();
    return h;
  }
  function winMijing(a) {
    var h = addLayer('WMijing');
    E.mjEnsure(S); save();
    var tplNode = h.find('WMijing/label_clone'); var tplLabel = tplNode.cloneNode(true); tplNode.style.display = 'none';
    var desHost = h.find('WMijing/node_des/label_des/scr/view/content'); desHost.dataset.manual = '1';
    desHost.style.left = '0px'; desHost.style.top = '0px'; desHost.style.width = '600px';
    var desView = h.find('WMijing/node_des/label_des/scr/view'); desView.style.overflowY = 'auto'; desView.style.overflowX = 'hidden';
    function scrollEnd() { try { desView.scrollTop = desView.scrollHeight; } catch (e) { } }
    var titlePaths = { 2: 'label_title2', 3: 'label_title3', 4: 'label_title4', 5: 'label_title5' };
    function render() {
      var mm = E.mjEnsure(S);
      desHost.innerHTML = '';
      var y = 0, sc = 1; try { sc = (h.stage.getBoundingClientRect().width / 750) || 1; } catch (e) { }
      mm.event.forEach(function (ev) {
        var l = tplLabel.cloneNode(true); l.style.display = ''; l.style.position = 'absolute'; l.style.left = '0px'; l.style.top = y + 'px'; l.style.bottom = 'auto';
        desHost.appendChild(l);
        setRich(l, ev[0] || '');
        var vis = l.querySelector('.og-richtext') || l.querySelector('.og-label');
        var sp = vis ? (vis._textSpan || vis.querySelector('span') || vis) : null;
        var th = sp ? (sp.getBoundingClientRect().height / sc) : 28;
        var lh = Math.max(30, Math.ceil(th) + 4);
        l.style.height = lh + 'px'; if (vis) vis.style.height = lh + 'px'; y += lh + 6;
      });
      desHost.style.height = Math.max(256, y) + 'px';
      setLabel(h.find('WMijing/node_day/label_day'), '本次秘境探索已进行' + mm.day + '/' + mm.days + '天');
      [2, 3, 4, 5].forEach(function (k) { var el = h.find('WMijing/' + titlePaths[k]); if (el) el.style.display = (mm.state === k) ? '' : 'none'; });
      var done = mm.state >= 2;
      var bc = h.find('WMijing/btn_confirm');
      bc.style.opacity = done ? 1 : 0.45; bc.style.pointerEvents = done ? 'auto' : 'none'; bc.style.cursor = done ? 'pointer' : 'default';
      relayout(h);
      scrollEnd();
    }
    function openDir() {
      var mm = E.mjEnsure(S);
      if (mm.state >= 2) { if (mm.state === 4) msg('提示', '本次战力已消耗完毕，请点击「完成」退出秘境'); return; }
      var type = E.mjEventType(S);
      if (type === 1) winMijing2(a, render);
      else if (type === 6) winMijing3(a, render);
      else winMijing4(a, type, render);
    }
    [1, 2, 3, 4].forEach(function (k) {
      var btn = h.find('WMijing/node_dir/' + k);
      btn.style.cursor = 'pointer';
      btn.addEventListener('click', openDir);
    });
    h.on('WMijing/btn_confirm', function () {
      if (E.mjEnsure(S).state < 2) return;
      E.mjFinish(S); save(); removeLayer(h); refreshHall();
    });
    render();
    return h;
  }
  function winMijing2(a, onClose) {
    var pz = E.mjPozInfo(S);
    if (!pz) { msg('提示', '没有破阵事件'); return null; }
    var h = addLayer('WMijing2');
    setSpriteSrc(h.find('WMijing2/icon'), 'icon', pz.pic);
    [1, 2, 3].forEach(function (k) {
      var btn = h.find('WMijing2/btn_confirm' + k);
      var lab = q(btn, 'Label'); if (lab) setLabel(lab, pz.answers[k - 1]);
      btn.style.cursor = 'pointer';
      btn.addEventListener('click', function () {
        var r = E.mjPozRes(S, k); if (!r.ok) return msg('提示', r.msg);
        save(); removeLayer(h); if (onClose) onClose(); refreshHall();
      });
    });
    relayout(h);
    return h;
  }
  function winMijing3(a, onClose) {
    var h = addLayer('WMijing3');
    ['btn_confirm1', 'btn_confirm2'].forEach(function (nm) {
      var btn = h.find('WMijing3/' + nm);
      btn.style.cursor = 'pointer';
      btn.addEventListener('click', function () {
        var r = E.mjBoxRes(S); if (!r.ok) return msg('提示', r.msg);
        save(); removeLayer(h); if (onClose) onClose(); refreshHall();
      });
    });
    relayout(h);
    return h;
  }
  function winMijing4(a, type, onClose) {
    var pk = E.mjPkInfo(S, type);
    if (!pk) { msg('提示', '没有遭遇事件'); return null; }
    var h = addLayer('WMijing4');
    setLabel(h.find('WMijing4/label_title'), pk.title);
    setLabel(h.find('WMijing4/label_event/label_event'), pk.name);
    var rateEl = h.find('WMijing4/label_rate'); rateEl.style.display = 'none';
    var lay = h.find('WMijing4/lay_event');
    var rows = Array.prototype.filter.call(lay.children, function (c) { return c.classList && c.classList.contains('og-node'); });
    rows.forEach(function (r) { r.style.display = 'none'; });
    if (rows[0]) { rows[0].style.display = ''; var pw = qp(rows[0], 'label_power'); if (pw) setLabel(pw, showVal(pk.power)); }
    var rowIdx = 1;
    pk.fits.forEach(function (fit) {
      if (fit.type === 3) { rateEl.style.display = ''; setLabel(rateEl, '成功率 ' + fit.rate + '%'); }
      else {
        var r = rows[rowIdx++]; if (!r) return;
        r.style.display = '';
        setLabel(qp(r, 'label_cur'), fit.name + '需消耗战力');
        setLabel(qp(r, 'label_power'), showVal(fit.curPower));
      }
    });
    [1, 2].forEach(function (k) {
      var btn = h.find('WMijing4/btn_confirm' + k), fit = pk.fits[k - 1];
      if (!fit) { btn.style.display = 'none'; return; }
      btn.style.display = ''; btn.style.cursor = 'pointer';
      var lab = q(btn, 'Label'); if (lab) setLabel(lab, fit.name);
      btn.addEventListener('click', function () {
        var r = E.mjPkRes(S, k - 1); if (!r.ok) return msg('提示', r.msg);
        save(); removeLayer(h); if (onClose) onClose(); refreshHall();
      });
    });
    relayout(h);
    return h;
  }

  /* ================= 宗门试炼：WZongmensl1（开始）/ WZongmensl（闯关）/ WZongmensl2（失败提示）/ WZongmensl3（奖励结算） ================= */
  function startZongmensl(a) {
    E.slEnsure(S);
    S.actInfo.curAction = a;
    save();
    var h = S.slInfo.state === 0 ? winZongmensl1(a) : winZongmensl(a);
    refreshHall();
    return h;
  }
  function winZongmensl1(a) {
    var h = addLayer('WZongmensl1');
    var info = E.slRankInfo(S);
    if (!info.ok) { removeLayer(h); return msg('提示', info.msg || '当前无法进行宗门试炼'); }
    setLabel(h.find('WZongmensl1/lay_text/label_zmlv/label_text'), info.zmlvText);
    setRich(h.find('WZongmensl1/lay_text/label_state/label_text'), '当前境界 ' + info.stateRich);
    setLabel(h.find('WZongmensl1/lay_text/label_rank/label_text'), info.rankText);
    h.on('WZongmensl1/btn_confirm', function () {
      var r = E.slBegin(S); if (!r.ok) return msg('提示', r.msg || '当前无法进行宗门试炼');
      save(); removeLayer(h); winZongmensl(a); refreshHall();
    });
    h.on('WZongmensl1/btn_exit', function () { S.actInfo.curAction = null; save(); removeLayer(h); refreshHall(); });
    return h;
  }
  function winZongmensl2() {
    var h = addLayer('WZongmensl2');
    setLabel(h.find('label_res'), '闯关失败');
    h.on('btn_exit', function () { removeLayer(h); });
    return h;
  }
  function winZongmensl3(a, mainH) {
    var h = addLayer('WZongmensl3');
    h.hide('node_fail'); h.hide('lay_btn/btn_vedio');
    setRich(h.find('node_suc/scr_label/view/content/label_total'), E.slRewardText(S.slInfo.rwd) || '');
    var sv = h.find('node_suc/scr_label/view'); if (sv) { sv.style.overflowY = 'auto'; sv.style.overflowX = 'hidden'; }
    h.on('lay_btn/btn_cofirm', function () {
      E.slGrant(S);
      E.slEnd(S);
      save(); removeLayer(h); if (mainH) removeLayer(mainH); refreshHall();
    });
    return h;
  }
  function winZongmensl(a) {
    var h = addLayer('WZongmensl');
    function render() {
      var st = E.slStage(S);
      if (!st.ok) { msg('提示', st.msg || '试炼数据缺失'); return; }
      setLabel(h.find('WZongmensl/label_rank'), '第' + st.cur + '关');
      setLabel(h.find('WZongmensl/lay_content/1/label_content'), st.content1 || '');
      setRich(h.find('WZongmensl/lay_content/2/label_content'), st.subRich || '');
      setRich(h.find('WZongmensl/node_cur/label_cur'), st.rewardText || '');
      setRich(h.find('WZongmensl/node_total/scr_label/view/content/label_total'), st.totalText || '');
      var sv = h.find('WZongmensl/node_total/scr_label/view'); if (sv) { sv.style.overflowY = 'auto'; sv.style.overflowX = 'hidden'; }
      h.show('WZongmensl/lay_btn/btn_next', st.state === 1);
      h.show('WZongmensl/label_tip_max', st.state === 2);
      h.show('WZongmensl/label_tip_fail', st.state === 3);
      h.show('WZongmensl/label_rate', st.state === 1);
      if (st.state === 1) setLabel(h.find('WZongmensl/label_rate'), st.rateText || '成功率 0%');
    }
    function doExit() {
      E.slEnd(S);
      save(); removeLayer(h); refreshHall();
    }
    h.on('WZongmensl/lay_btn/btn_next', function () {
      var r = E.slNext(S); if (!r.ok) return msg('提示', r.msg || '当前无法闯关');
      save(); render(); refreshHall();
      if (!r.win) winZongmensl2();
    });
    h.on('WZongmensl/lay_btn/btn_end', function () {
      var s = S.slInfo;
      if (s.start === s.cur) return doExit();
      winZongmensl3(a, h);
    });
    h.on('WZongmensl/btn_exit', doExit);
    render();
    return h;
  }

  /* ================= 藏宝阁：WCangbaoge1（进入）/ WCangbaoge（摸宝）/ WCangbaoge2（摸宝结果） ================= */
  function startCangbaoge(a) {
    E.cbgEnsure(S);
    S.actInfo.curAction = a; save();
    var h = S.cbgInfo.count < 0 ? winCangbaoge1(a) : winCangbaoge(a);
    refreshHall();
    return h;
  }
  function winCangbaoge1(a) {
    var h = addLayer('WCangbaoge1');
    var p = E.cbgPos(S), zm = (S.zm.obj && (S.zm.obj[S.zm.zmid] || S.zm.obj[1])) || { zmmz: '宗门' };
    setRich(h.find('WCangbaoge1/lay_text/label_zm/label_text'), '当前' + String(zm.zmmz || '') + p.richName);
    setLabel(h.find('WCangbaoge1/lay_text/label_num/label_text'), '每次进入可摸宝' + p.baowNum + '次');
    h.on('WCangbaoge1/btn_confirm', function () {
      E.cbgConfirm(S); save(); removeLayer(h); winCangbaoge(a); refreshHall();
    });
    h.on('WCangbaoge1/btn_exit', function () {
      S.actInfo.curAction = null; save(); removeLayer(h); refreshHall();
    });
    return h;
  }
  function cbgRowEl(tpl, it) {
    var el = tpl.cloneNode(true); el.style.display = '';
    var b = D.baow[it[0]] || { name: '', grade: 1 };
    var up = D.baowUp[it[0]] || [];
    setRich(qp(el, 'label_name'), itemStr(b.name, b.grade));
    setLabel(qp(el, 'label_des'), (up[0] && up[0].des) || '');
    var sm = qp(el, 'spr_max');
    if (sm) sm.style.display = it[1] > 0 ? '' : 'none';
    if (it[1] > 0) setLabel(qp(el, 'spr_max/lay/label_num'), '折算' + it[1]);
    return el;
  }
  function winCangbaoge(a) {
    var h = addLayer('WCangbaoge');
    E.cbgEnsure(S); save();
    var tpl = h.find('WCangbaoge/node_clone').cloneNode(true); h.hide('node_clone');
    var content = h.find('WCangbaoge/scr/view/content'); content.dataset.manual = '1';
    content.style.left = '0px'; content.style.top = '0px'; content.style.width = '690px';
    var view = h.find('WCangbaoge/scr/view'); view.style.overflowY = 'auto'; view.style.overflowX = 'hidden';
    function updateBtn() {
      var c = S.cbgInfo, leave = !c.isVideo && c.count === 0;
      h.show('WCangbaoge/lay_btn/btn_back', leave);
      h.show('WCangbaoge/lay_btn/btn_video', leave);
      h.show('WCangbaoge/lay_btn/btn_next', !leave);
      setLabel(h.find('WCangbaoge/label_num'), '剩余' + c.count + '次');
      var lab = q(h.find('WCangbaoge/lay_btn/btn_next'), 'Label');
      if (lab) setLabel(lab, c.count > 0 ? '摸宝' : '离开');
    }
    function render() {
      content.innerHTML = '';
      S.cbgInfo.rwd.forEach(function (it, i) {
        var el = cbgRowEl(tpl, it);
        el.style.position = 'absolute'; el.style.left = '25px'; el.style.top = (i * 164) + 'px'; el.style.bottom = 'auto';
        content.appendChild(el);
      });
      content.style.height = Math.max(154, S.cbgInfo.rwd.length * 164) + 'px';
      updateBtn();
      try { view.scrollTop = view.scrollHeight; } catch (e) { }
      relayout(h);
    }
    function finish() {
      E.cbgEnd(S); save(); removeLayer(h); refreshHall();
    }
    h.on('WCangbaoge/lay_btn/btn_next', function () {
      if (S.cbgInfo.count > 0) {
        var r = E.cbgDraw(S); if (!r.ok) return msg('提示', r.msg);
        save(); updateBtn();
        winCangbaoge2(a, r, render);
      } else finish();
    });
    h.on('WCangbaoge/lay_btn/btn_back', finish);
    h.on('WCangbaoge/lay_btn/btn_video', function () {
      var r = E.cbgVideo(S); if (!r.ok) return;
      save(); updateBtn();
    });
    render();
    return h;
  }
  function winCangbaoge2(a, r, onOk) {
    var h = addLayer('WCangbaoge2');
    setRich(h.find('WCangbaoge2/node_clone_sy/label_name'), itemStr(r.name, r.grade));
    setLabel(h.find('WCangbaoge2/node_clone_sy/label_des'), r.desc || '');
    var nm = h.find('WCangbaoge2/node_max');
    if (r.returnJade > 0) {
      nm.style.display = '';
      setLabel(h.find('WCangbaoge2/node_max/label_num'), '因该宝物已可升至满阶，折算为' + r.returnJade + '仙玉');
    } else nm.style.display = 'none';
    h.on('WCangbaoge2/btn_over', function () {
      removeLayer(h); if (onOk) onOk(); refreshHall();
    });
    return h;
  }

  /* ================= 宗门产业：WZongmenchanye（主窗）/ WZongmenchanye1（结果） ================= */
  function startZongmenchanye(a) {
    var info = E.cyBegin(S);
    if (!info || !info.ok) return msg('提示', (info && info.msg) || '宗门产业数据缺失');
    S.actInfo.curAction = a;
    save();
    var h = winZongmenchanye(a);
    refreshHall();
    return h;
  }
  function winZongmenchanye(a) {
    var h = addLayer('WZongmenchanye');
    var info = E.cyCur(S);
    if (!info) { removeLayer(h); return msg('提示', '宗门产业数据缺失'); }
    setLabel(h.find('WZongmenchanye/lay_content/1/label_content'), info.event);
    setLabel(q(h.find('WZongmenchanye/lay_btn/btn_next'), 'Label'), info.labor);
    setLabel(h.find('WZongmenchanye/label_rate'), info.rateText);
    h.on('WZongmenchanye/lay_btn/btn_end', function () {
      E.cySkip(S); save(); removeLayer(h); refreshHall();
    });
    h.on('WZongmenchanye/lay_btn/btn_next', function () {
      var r = E.cyFight(S); if (!r.ok) return msg('提示', r.msg);
      save(); winZongmenchanye1(a, r, h);
    });
    relayout(h);
    return h;
  }
  function winZongmenchanye1(a, r, mainH) {
    var h = addLayer('WZongmenchanye1');
    setLabel(h.find('WZongmenchanye1/label_res'), r.win ? '成功' : '失败');
    h.show('WZongmenchanye1/node_gf/lay_win', !!r.win);
    h.show('WZongmenchanye1/node_gf/lay_lose', !r.win);
    if (r.win && r.data) {
      setLabel(h.find('WZongmenchanye1/node_gf/lay_win/label_gx'), '+' + r.data[0]);
      setLabel(h.find('WZongmenchanye1/node_gf/lay_win/label_salary'), '+' + r.data[1]);
    }
    h.show('WZongmenchanye1/lay_btn/btn_video', !!r.win);
    function closeAll() { removeLayer(h); if (mainH) removeLayer(mainH); refreshHall(); }
    h.on('WZongmenchanye1/lay_btn/btn_confirm', function () {
      E.cySettle(S, r.win, r.data); save(); closeAll();
    });
    h.on('WZongmenchanye1/lay_btn/btn_video', function () {
      if (!r.win || !r.data) return;
      E.cySettle(S, true, [r.data[0] * 3, r.data[1] * 3]); save(); closeAll();
    });
    relayout(h);
    return h;
  }

  /* ================= 深渊魔窟：WSymk1（列表）/ WSymk（战斗）/ WSymk2（逃跑结果）/ WSymk3（击杀结果）/ WSymk4（异火）/ WSymk5（炼化确认） ================= */
  function startShenyuan(a) {
    E.mkEnsure(S);
    var h = S.mkInfo.state === 0 ? winShenyuan1(a) : winShenyuan(a);
    refreshHall();
    return h;
  }
  function finishShenyuan() {
    E.mkFinish(S); save();
    L.slice().forEach(function (x) { if (/^WSymk/.test(x.name)) removeLayer(x); });
    refreshHall();
  }
  function winShenyuan1(a) {
    var h = addLayer('WSymk1');
    E.mkEnsure(S);
    var content = h.find('WSymk1/node_rh/scr/view/content'); content.dataset.manual = '1';
    content.style.left = '0px'; content.style.top = '0px'; content.style.width = '610px';
    var view = h.find('WSymk1/node_rh/scr/view'); view.style.overflowY = 'auto'; view.style.overflowX = 'hidden';
    var cards = Array.prototype.filter.call(content.children, function (c) { return c.classList && c.classList.contains('og-node'); });
    var cw = (cards[0] && parseFloat(cards[0].style.width)) || 198, chh = (cards[0] && parseFloat(cards[0].style.height)) || 308;
    var gap = 8, colW = cw + gap, rowH = chh + gap;
    function render() {
      var list = E.mkListInfo(S);
      cards.forEach(function (card, i) {
        var info = list[i];
        if (!info) { card.style.display = 'none'; return; }
        card.style.display = ''; card.style.position = 'absolute'; card.style.left = ((i % 3) * colW) + 'px'; card.style.top = (Math.floor(i / 3) * rowH) + 'px'; card.style.bottom = 'auto';
        setRich(qp(card, 'node_gf/label_name'), itemStr(info.row.name, info.row.grade));
        setRich(qp(card, 'node_gf/label_des'), itemStr((D.states[info.row.min_state - 1] || D.states[0]).name, info.row.grade) + '及以上境界可进入');
        setLabel(qp(card, 'node_gf/label_day'), '进入耗时' + info.row.days + '天');
        var lab = qp(card, 'btn_jr/label_jr') || qp(card, 'label_jr');
        if (lab) setLabel(lab, info.disp === 1 ? '已探索' : '进入');
        var b = qp(card, 'btn_jr');
        if (b) {
          b.style.opacity = info.canEnter ? 1 : 0.45; b.style.pointerEvents = info.canEnter ? 'auto' : 'none'; b.style.cursor = info.canEnter ? 'pointer' : 'default';
          b.onclick = function () {
            if (!info.canEnter) return;
            var r = E.mkEnter(S, info.idx); if (!r.ok) return msg('提示', r.msg);
            save(); removeLayer(h); winShenyuan(a); refreshHall();
          };
        }
      });
      content.style.height = Math.max(632, Math.ceil(Math.min(list.length, 6) / 3) * rowH) + 'px';
      relayout(h);
    }
    h.on('WSymk1/btn_exit', function () { removeLayer(h); refreshHall(); });
    render();
    return h;
  }
  function winShenyuan(a) {
    var h = addLayer('WSymk');
    var c = E.mkCur(S); if (!c.ok) { removeLayer(h); return msg('提示', c.msg); }
    var xm = c.xm;
    setLabel(h.find('WSymk/node_role/1/label_name/label_name'), xm.name);
    setRich(h.find('WSymk/node_role/1/label_state/label_state'), itemStr(c.stateName, c.stateGrade));
    setLabel(h.find('WSymk/node_role/1/label_power/label_power'), showVal(xm.power));
    setRich(h.find('WSymk/node_role/1/label_des/label_des'), esc(xm.des));
    var mySt = D.states[(S.base.state || 1) - 1] || D.states[0];
    setRich(h.find('WSymk/node_role/2/label_state/label_state'), itemStr(mySt.name, mySt.grade));
    setLabel(h.find('WSymk/node_role/2/label_power/label_power'), showVal(c.myPower));
    setLabel(h.find('WSymk/node_res/label_rate1'), c.rate1Text);
    setLabel(h.find('WSymk/node_res/label_rate2'), c.rate2Text);
    h.on('WSymk/node_res/btn_js', function () {
      var r = E.mkKill(S); if (!r.ok) return msg('提示', r.msg);
      save(); removeLayer(h); winShenyuan3(a, r); refreshHall();
    });
    h.on('WSymk/node_res/btn_tp', function () {
      var r = E.mkEscape(S); if (!r.ok) return msg('提示', r.msg);
      save(); removeLayer(h); winShenyuan2(a, r); refreshHall();
    });
    return h;
  }
  function winShenyuan2(a, r) {
    var h = addLayer('WSymk2');
    setLabel(h.find('WSymk2/label_0'), r.label);
    setRich(h.find('WSymk2/node_res/label_res'), r.text);
    h.on('WSymk2/btn_over', function () { finishShenyuan(); });
    return h;
  }
  function winShenyuan3(a, r) {
    var h = addLayer('WSymk3');
    setLabel(h.find('WSymk3/label_title'), '击杀邪魔' + (r.win ? '成功' : '失败'));
    h.show('WSymk3/node_res/node_suc', r.win);
    h.show('WSymk3/node_res/node_fail', !r.win);
    if (r.win) {
      var y = r.yh || {};
      setRich(h.find('WSymk3/node_res/node_suc/label_name'), itemStr(y.name || '', y.grade || 1));
      setLabel(h.find('WSymk3/node_res/node_suc/label_pin'), r.pinText || '');
      setLabel(h.find('WSymk3/node_res/node_suc/lay_power/label_power'), showVal(y.power || 0));
      setLabel(h.find('WSymk3/node_res/node_suc/label_power2'), '战力 +' + showVal(y.lh_power || 0));
      var updateCur = function () {
        var st = D.states[(S.base.state || 1) - 1] || D.states[0];
        setLabel(h.find('WSymk3/node_res/node_suc/label_cur'), '当前拥有 ' + S.yh.list.length + '/' + (st.yih_num || 0) + '异火');
      };
      updateCur();
      h.on('WSymk3/node_res/node_suc/btn_sf', function () {
        var sr = E.mkShoufu(S); if (!sr.ok) return msg('提示', sr.msg);
        if (!sr.full) { save(); updateCur(); finishShenyuan(); }
        else { winShenyuan4(updateCur); }
      });
      h.on('WSymk3/node_res/node_suc/btn_lh', function () {
        winShenyuan5(r.award, y.lh_power || 0, function () { E.mkLihuaNew(S); save(); finishShenyuan(); });
      });
    } else {
      setRich(h.find('WSymk3/node_res/node_fail/label_res'), r.text);
      h.on('WSymk3/node_res/node_fail/btn_confirm', function () { finishShenyuan(); });
    }
    return h;
  }
  function winShenyuan4(onClose) {
    var h = addLayer('WSymk4');
    var info = E.mkYhInfo(S);
    setRich(h.find('WSymk4/node_scr/label_desc'), info.desc);
    var tpl = h.find('WSymk4/node_clone').cloneNode(true); h.hide('node_clone');
    var content = h.find('WSymk4/node_scr/New ScrollView/view/content'); content.dataset.manual = '1';
    content.style.left = '0px'; content.style.top = '0px'; content.style.width = '692px';
    var view = h.find('WSymk4/node_scr/New ScrollView/view'); view.style.overflowY = 'auto'; view.style.overflowX = 'hidden';
    function render() {
      setRich(h.find('WSymk4/node_scr/label_desc'), info.desc);
      content.innerHTML = '';
      info.list.forEach(function (it, i) {
        var el = tpl.cloneNode(true); el.style.display = '';
        el.style.position = 'absolute'; el.style.left = '0px'; el.style.top = (i * 178) + 'px'; el.style.bottom = 'auto';
        setRich(qp(el, 'label_name/label_name'), itemStr(it.name, it.grade));
        setLabel(qp(el, 'label_pin/label_pin'), it.pinText);
        setLabel(qp(el, 'label_power/label_power'), showVal(it.power));
        var b = qp(el, 'btn_xiulian');
        if (b) b.onclick = function () {
          var lid = it.id, lh = it.lh_power;
          winShenyuan5(lid, lh, function () { E.mkLihuaOwn(S, lid); save(); info = E.mkYhInfo(S); render(); });
        };
        content.appendChild(el);
      });
      content.style.height = Math.max(710, info.list.length * 178) + 'px';
      relayout(h);
    }
    h.on('WSymk4/btn_exit', function () { removeLayer(h); if (onClose) onClose(); refreshHall(); });
    render();
    return h;
  }
  function winShenyuan5(id, lhPower, onOk) {
    var h = addLayer('WSymk5');
    setRich(h.find('WSymk5/node_res/label_res'), '炼化后，异火消失，战力+' + showVal(lhPower) + '%，你确定要将该异火炼化吗？');
    h.on('WSymk5/btn_confirm', function () { removeLayer(h); if (onOk) onOk(); refreshHall(); });
    h.on('WSymk5/btn_over', function () { removeLayer(h); refreshHall(); });
    return h;
  }

  /* ================= 宗门禁地：WZmjd（主窗）/ WZmjd1（击杀妖魔）/ WZmjd2（破阵）/ WSymk2（逃跑结果复用） ================= */
  function startZmjd(a) {
    var r = E.jdBegin(S); if (!r.ok) return msg('提示', r.msg);
    save();
    var h = winZmjd(a); refreshHall();
    return h;
  }
  function closeZmjdLayers() {
    L.slice().forEach(function (x) { if (/^(WZmjd|WSymk2)/.test(x.name)) removeLayer(x); });
    refreshHall();
  }
  function winZmjd(a) {
    var h = addLayer('WZmjd');
    var lines = E.jdLines(S);
    var jn = E.jdEnsure(S);
    var lay = h.find('WZmjd/node_layout');
    var items = Array.prototype.filter.call(lay.children, function (c) { return c.classList && c.classList.contains('og-node'); });
    items.forEach(function (el, i) {
      if (i >= lines.length) { el.style.display = 'none'; return; }
      var lb = q(el, 'New Label');
      if (lb) setRich(lb, lines[i]);
      el.style.display = 'none';
    });
    h.show('WZmjd/node_res', false);
    for (var zk = 1; zk <= 5; zk++) h.show('WZmjd/node_res/node_' + zk, false);
    var idx = 0, resShown = false;
    function paint() {
      items.forEach(function (el, i) { if (i < lines.length) el.style.display = (i <= idx ? '' : 'none'); });
      if (!resShown && idx >= lines.length - 1) { resShown = true; showRes(); }
      relayout(h);
    }
    function showRes() {
      var type = jn.type || 1;
      h.show('WZmjd/node_res', true);
      h.show('WZmjd/btn_next', false);
      for (var k = 1; k <= 5; k++) h.show('WZmjd/node_res/node_' + k, k === type);
      if (type === 2) {
        var info = E.jdType2Info(S); if (!info.ok) return;
        h.show('WZmjd/node_res/node_2/node_sz', info.sz);
        h.show('WZmjd/node_res/node_2/node_wp', !info.sz);
        if (info.sz) {
          for (var n = 1; n <= 3; n++) h.show('WZmjd/node_res/node_2/node_sz/spr' + n, n === info.d);
          setLabel(h.find('WZmjd/node_res/node_2/node_sz/label_num'), showVal(info.num));
        } else {
          var wp = info.wp || {};
          setRich(h.find('WZmjd/node_res/node_2/node_wp/label_name'), wp.name || '');
          setLabel(h.find('WZmjd/node_res/node_2/node_wp/label_pin'), wp.pinText || '');
          setLabel(h.find('WZmjd/node_res/node_2/node_wp/lay_power/label_power'), showVal(wp.power || 0));
          setSpriteSrc(h.find('WZmjd/node_res/node_2/node_wp/label_type'), 'ui', 'wx0' + (wp.type || 1));
        }
      } else if (type === 3) {
        var i3 = E.jdType3Info(S);
        setLabel(h.find('WZmjd/node_res/node_3/label_xw'), showVal(i3.xw));
        setLabel(h.find('WZmjd/node_res/node_3/label_power'), showVal(i3.power));
      } else if (type === 4) {
        var i4 = E.jdType4Info(S); if (!i4.ok) return;
        setRich(h.find('WZmjd/node_res/node_4/label_name'), itemStr(i4.ym.name, i4.ym.grade));
        setRich(h.find('WZmjd/node_res/node_4/label_state'), itemStr(i4.stateName, i4.stateGrade));
        setLabel(h.find('WZmjd/node_res/node_4/label_power'), showVal(i4.ym.power));
        setLabel(h.find('WZmjd/node_res/node_4/label_rate1'), i4.rate1Text);
        setLabel(h.find('WZmjd/node_res/node_4/label_rate2'), i4.rate2Text);
      } else if (type === 5) {
        var i5 = E.jdType5Info(S); if (!i5.ok) return;
        setLabel(h.find('WZmjd/node_res/node_5/label_rate1'), i5.rate1Text);
        setLabel(h.find('WZmjd/node_res/node_5/label_rate2'), i5.rate2Text);
      }
    }
    h.on('WZmjd/btn_next', function () {
      if (resShown) return;
      if (idx < lines.length) idx++;
      paint();
    });
    function confirmAct() {
      E.jdConfirm(S); save();
      removeLayer(h); refreshHall();
    }
    h.on('WZmjd/node_res/node_1/btn_confirm', function () { if (jn.type !== 1) return; confirmAct(); });
    h.on('WZmjd/node_res/node_2/btn_confirm', function () { if (jn.type !== 2) return; confirmAct(); });
    h.on('WZmjd/node_res/node_3/btn_confirm', function () { if (jn.type !== 3) return; confirmAct(); });
    h.on('WZmjd/node_res/node_4/btn_js', function () {
      if (jn.type !== 4) return;
      var r = E.jdYmFight(S, false); if (!r.ok) return msg('提示', r.msg);
      save(); winZmjdResult(r, 'kill'); refreshHall();
    });
    h.on('WZmjd/node_res/node_4/btn_tp', function () {
      if (jn.type !== 4) return;
      var r = E.jdYmFight(S, true); if (!r.ok) return msg('提示', r.msg);
      save(); winZmjdEscape(r); refreshHall();
    });
    h.on('WZmjd/node_res/node_5/btn_pz', function () {
      if (jn.type !== 5) return;
      var r = E.jdZfFight(S, false); if (!r.ok) return msg('提示', r.msg);
      save(); winZmjdResult(r, 'pz'); refreshHall();
    });
    h.on('WZmjd/node_res/node_5/btn_tp', function () {
      if (jn.type !== 5) return;
      var r = E.jdZfFight(S, true); if (!r.ok) return msg('提示', r.msg);
      save(); winZmjdEscape(r); refreshHall();
    });
    paint();
    return h;
  }
  function winZmjdResult(r, kind) {
    var nm = kind === 'pz' ? 'WZmjd2' : 'WZmjd1';
    var h = addLayer(nm);
    setLabel(h.find(nm + '/label_title'), (kind === 'pz' ? '破阵' : '击杀妖魔') + (r.win ? '成功' : '失败'));
    h.show(nm + '/node_res/node_suc', !!r.win);
    h.show(nm + '/node_res/node_fail', !r.win);
    if (r.win) {
      setRich(h.find(nm + '/node_res/node_suc/label_name'), itemStr(r.name || '', r.grade || 1));
      setLabel(h.find(nm + '/node_res/node_suc/lay_power/label_power'), showVal(r.power || 0));
      if (r.converted) {
        h.show(nm + '/node_res/node_suc/node_get', true);
        setRich(h.find(nm + '/node_res/node_suc/node_get/label_name'), '已拥有相同神器转化为' + r.jade + '仙玉');
      } else h.show(nm + '/node_res/node_suc/node_get', false);
    } else {
      setRich(h.find(nm + '/node_res/node_fail/label_res'), r.text || '');
    }
    h.on(nm + '/btn_exit', function () { closeZmjdLayers(); });
    return h;
  }
  function winZmjdEscape(r) {
    var h = addLayer('WSymk2');
    setLabel(h.find('WSymk2/label_0'), r.label);
    setRich(h.find('WSymk2/node_res/label_res'), r.text);
    h.on('WSymk2/btn_over', function () { closeZmjdLayers(); });
    return h;
  }

  /* ---------------- 窗口注册表 ---------------- */
  var WINS = { WXinxi: winXinxi, WGongfa: winGongfa, WLingshou: function () { winBagList('ls'); }, WLingqi: function () { winBagList('lq'); }, WDanyao: winDanyao, WChuwj: winChuwj, WZongmen: winZongmen, WHurt: winHurt, WJiaowang: winJiaowang };

  /* ---------------- 启动 ---------------- */
  S = loadSave();
  function boot() {
    try { S = loadSave(); } catch (e) { S = null; }
    if (S) { enterHall(); } else { showLinggen(); }
  }
  window.__og = {
    state: function () { return S; }, layers: function () { return L; }, msg: msg, refresh: function () { refreshHall(); },
    snapshot: function () { return S ? E.publicSnapshot(S, { nickname: S.base.mz }) : null; },
    // 审计/调试专用：用引擎在状态副本上生成真实结果后直接打开各行动窗口（不改变真实存档）
    auditOpen: function (kind) {
      var a = function (id) { return D.actions.filter(function (x) { return x.id === id; })[0]; };
      var T = function () { var c = JSON.parse(JSON.stringify(S)); c.actInfo.actList = D.actions.map(function (x) { return x.id; }); c.actInfo.totalDays = 30; c.actInfo.pending = null; c.actInfo.curAction = null; return c; };
      var t, r, i;
      if (kind === 'WCangjg') return winCangjg(E.startAction(T(), 901));
      if (kind === 'WLiangf') return winLiangf(E.startAction(T(), 902, { days: 10 }));
      if (kind === 'WLocal') {
        var enc = null;
        for (i = 0; i < 400 && !enc; i++) { t = T(); r = E.startAction(t, 904, { days: 10 }); if (r.ok && r.found) enc = r; }
        if (!enc) { t = T(); r = E.startAction(t, 904, { days: 10 }); enc = r; }
        // 置入真实待处理态：直接调用 engine 的对话接口需要 pending，这里用本地副本模拟（窗口按钮在审计里只检查界面）
        return winLocal(enc, 10);
      }
      if (kind === 'WCaiyao') return winCaiyao(E.startAction(T(), 919, { days: 10 }));
      if (kind === 'WLiandf1') { S.actInfo.actList = [920]; S.actInfo.totalDays = 30; return winLiandf1(a(920)); }
      if (kind === 'WLiandf') return winLiandf(E.startAction(T(), 920, { mode: 1 }));
      if (kind === 'WDuanzaofan1') { S.actInfo.actList = [921]; S.actInfo.totalDays = 30; return winDuanzaofan1(a(921)); }
      if (kind === 'WDuanzaofan') return winDuanzaofan(E.startAction(T(), 921, { dzType: 1, useLh: false }));
      if (kind === 'WZongmenrenwu1') return startRenwu(a(923));
      if (kind === 'WZongmenrenwu') { t = T(); r = E.startAction(t, 923); var rr = E.renwuResolve(t, r.offer.map(function (o) { return o.id; }).slice(0, 2)); return winRenwuResult(rr); }
      if (kind === 'WXinxi2') { return winXinxi2(); }
      if (kind === 'winFuse1') { t = T(); r = E.fuse(t, 1, [t.gf.list[0].sid, t.gf.list[1].sid]); return winFuseResult(1, r); }
      if (kind === 'Jiaowang') {
        if (S.role.list.length < 4) {
          var r1 = E.initNewRole(S, 1, 1, S.zm.zmid), r2 = E.initNewRole(S, 1, 2, S.zm.zmid), r3 = E.initNewRole(S, 1, 2), r4 = E.initNewRole(S, 1, 3, S.zm.zmid);
          S.role.obj[r1].jq = 120; S.role.obj[r1].first = true; S.role.obj[r1].jw = ['<color=#333>测试交往记录一</color>', '测试交往记录二，交情+5'];
          S.role.obj[r2].jq = -40; S.role.obj[r2].first = true; S.role.obj[r3].jq = 35; S.role.obj[r3].first = true; S.role.obj[r4].jq = 5; S.role.obj[r4].jb = 1; S.role.obj[r4].first = true;
        }
        return winJiaowang();
      }
      if (kind === 'Xinjiaow') {
        if (!S.role.list.length) E.initNewRole(S, 1, 1, S.zm.zmid);
        var rid = S.role.list[0];
        return openJwPopup({ roleId: rid, text: '本门' + '<color=#303030>杂役弟子</color>' + S.role.obj[rid].mz + '与你切磋了一番，你俩交情<color=#36A800>+10</color>' });
      }
      if (kind === 'Xuanbang1' || kind === 'Xbjl' || kind === 'XuanbangBattle') {
        // 先批量造出本宗多职位弟子（正常由行动事件逐个结识），确保玄榜有名单
        var need = [1, 1, 1, 2, 2, 3, 4, 5, 5, 5, 5, 5];
        need.forEach(function (p) { try { E.initNewRole(S, 1, p, S.zm.zmid); } catch (e) { } });
        if (S.base.xbpm == null) S.base.xbpm = 0;
        E.xbEnsure(S);
        if (!S.xb.role.length) S.xb.role = E.xbBuildRoles(S);
        if (kind === 'Xuanbang1') return winXuanbang1();
        if (kind === 'Xbjl') { if (!S.base.xbpm) S.base.xbpm = 5; if (!S.xbjl.list.length) S.xbjl.list = [1]; return winXbjl(); }
        if (kind === 'XuanbangBattle') {
          var target = S.xb.role.filter(function (e) { return e.state === 0; })[0] || S.xb.role[0];
          if (!target) return null;
          return winXuanbang(target);
        }
      }
      if (kind === 'Leitai1' || kind === 'LeitaiBattle') {
        var la = D.actions.filter(function (x) { return x.id === 927; })[0];
        S.actInfo.totalDays = 30; if (S.actInfo.actList.indexOf(927) < 0) S.actInfo.actList.push(927);
        if (!S.lt) S.lt = { role: [], idx: 0, first: false };
        S.lt.role = []; E.ltGetRole(S);
        if (!S.lt.role.length) { S.lt.first = false; E.ltGetRole(S); }
        if (kind === 'Leitai1') return winLeitai1(la);
        return winLeitai(0, la);
      }
      if (kind === 'Xddh1' || kind === 'XddhBattle' || kind === 'Xddh3') {
        var xa = D.actions.filter(function (x) { return x.id === 933; })[0];
        S.actInfo.totalDays = 30; if (S.actInfo.actList.indexOf(933) < 0) S.actInfo.actList.push(933);
        S.xd = null; E.xdStart(S);
        if (kind === 'Xddh1') return winXddh1(xa);
        if (kind === 'XddhBattle') return winXddh(0, xa);
        S.xd.state = 3; S.xd.cur = 3; S.xd.res = [1, 1, 2];
        S.xd.role.forEach(function (e, i) { if (e) e.state = i === 2 ? 2 : 1; });
        return winXddh3(xa, function () { });
      }
      if (kind === 'Baifang6' || kind === 'Baifang1' || kind === 'BaifangPick' || kind === 'Baifang5' || kind === 'Baifang7') {
        // 拜访需要至少几名已登场修士：没有就补 3 名本宗 + 2 名外宗
        if (S.role.list.length < 5) {
          [1, 2, 3].forEach(function (p) { try { E.initNewRole(S, 1, p, S.zm.zmid); } catch (e) { } });
          for (var kb = 0; kb < 2; kb++) { try { E.initNewRole(S, 1, 1); } catch (e) { } }
        }
        var ba = D.actions.filter(function (x) { return x.id === 934; })[0];
        S.actInfo.totalDays = 30; if (S.actInfo.actList.indexOf(934) < 0) S.actInfo.actList.push(934); S.actInfo.curAction = ba;
        var cands = S.role.list.filter(function (id) { var r = S.role.obj[id]; return r && !r.die; });
        var tid = (kind === 'BaifangPick') ? (cands.filter(function (id) { return S.role.obj[id].zmid === S.zm.zmid; })[0] || cands[0]) : cands[0];
        var target = S.role.obj[tid]; if (!target) return null;
        target.jq = 150; target.jw = ['登门拜访，与' + target.mz + '相谈甚欢，俩人交情<color=#36A800>+10</color>'];
        if (kind === 'Baifang6') { S.bfInfo = { role: 0, state: 0, count: 0 }; return winBaifang6(ba); }
        S.bfInfo = { role: target.id, state: 1, count: 3 };
        if (kind === 'Baifang5') { return bfAsk('WBaifang5', '当前偷袭成功率' + E.bfTxiChance(S).p + '%，偷袭成功会使对方战力降低，偷袭失败自身会受伤，是否进行偷袭？', function () { }); }
        if (kind === 'Baifang7') { return bfAsk('WBaifang7', '当前击杀成功率' + E.bfJsChance(S).p + '%，击杀成功对方会陨落，击杀失败自身会受伤，是否进行击杀？', function () { }); }
        var hbf = winBaifang1(ba);
        if (kind === 'BaifangPick') { target.jq = -600; return openBaifangPicker(function () { }); }
        return hbf;
      }
      if (kind === 'Paimaihang') {
        // 用结丹初期（可参加 2 场）展示：首场可「下一场」+ 竞拍 → 结果「进入下一场」→ 回到第 2 场（终场）
        S.base.state = 9; S.base.lingshi = Math.max(S.base.lingshi || 0, 500000000); S.base.xianyu = Math.max(S.base.xianyu || 0, 500000);
        S.pmhInfo = { rwd: [], state: 0, count: 0, isJp: false };
        if (S.actInfo.actList.indexOf(922) < 0) S.actInfo.actList.push(922);
        S.actInfo.totalDays = 30;
        var pa = D.actions.filter(function (x) { return x.id === 922; })[0];
        E.pmhEnter(S, 922);
        return winPaimaihang(pa);
      }
      if (kind === 'Youli1' || kind === 'Youli' || kind === 'Youli4') {
        // 游历需要若干交情>0的同伴候选
        if (S.role.list.length < 3) {
          [1, 2].forEach(function (p) { try { E.initNewRole(S, 1, p, S.zm.zmid); } catch (e) { } });
          try { E.initNewRole(S, 1, 1); } catch (e) { }
        }
        S.role.list.forEach(function (id) { var rr = S.role.obj[id]; if (rr && rr.jq <= 0) rr.jq = 60; });
        var ya = D.actions.filter(function (x) { return x.id === 924; })[0];
        S.actInfo.totalDays = 30;
        if (S.actInfo.actList.indexOf(924) < 0) S.actInfo.actList.push(924);
        S.actInfo.curAction = ya;
        S.ylInfo = { role: [], roleCount: 0, refuse: [], rwd: [], state: 0, event: [], days: 15, day: 0, des: [], sexType: 0, pending: null };
        if (kind === 'Youli1') return winYouli1(ya);
        var yids = S.role.list.filter(function (id) { var rr = S.role.obj[id]; return rr && !rr.die; }).slice(0, 3);
        S.ylInfo.role = yids.slice(); S.ylInfo.roleCount = yids.length; S.ylInfo.sexType = 3; S.ylInfo.state = 1; S.ylInfo.days = 15;
        if (kind === 'Youli4') {
          var pid = function (pool) { var ks = Object.keys(pool); return ks.length ? pool[ks[0]][0] : 1; };
          S.ylInfo.rwd = [[320], [50], [1], [20], [[pid(D.lingcPool), 2]], [[Number(Object.keys(D.shouhe)[0]), 1]], [[pid(D.zhucPool), 3]], [pid(D.gongPool)], [pid(D.lingqPool)]];
          return winYouli4();
        }
        E.ylOpen(S);
        for (var yi = 0; yi < 8 && S.ylInfo.event.length < 1; yi++) {
          var slotPick = -1;
          for (var si = 0; si < 3; si++) if (S.ylInfo.pending && S.ylInfo.pending[si]) { slotPick = si; break; }
          if (slotPick < 0) break;
          E.ylPick(S, slotPick);
        }
        if (S.ylInfo.state === 2) { S.ylInfo.state = 1; S.ylInfo.pending = E.ylMakeEvent(S); }
        return winYouli(ya);
      }
      if (kind === 'Mijing1' || kind === 'Mijing' || kind === 'Mijing2' || kind === 'Mijing3' || kind === 'Mijing4' || kind === 'MijingDone') {
        L.slice().forEach(function (x) { if (/^WMijing/.test(x.name)) removeLayer(x); });
        var ma = D.actions.filter(function (x) { return x.id === 926; })[0];
        S.actInfo.totalDays = 30; S.actInfo.curAction = ma;
        if (S.actInfo.actList.indexOf(926) < 0) S.actInfo.actList.push(926);
        S.base.state = Math.max(S.base.state || 1, 13);
        S.mjInfo = { mjList: [], state: 0, event: [], day: 0, days: 0, idx: 0, power: 0, pk: null, poz: null };
        if (kind === 'Mijing1') {
          E.mjSetData(S);
          if (S.mjInfo.mjList[1]) S.mjInfo.mjList[1].state = 1;
          return winMijing1(ma);
        }
        var mrow = E.mjRow(70013) || D.mij[0];
        S.mjInfo.mjList = [{ id: mrow.id, state: 1 }];
        S.mjInfo.idx = 0; S.mjInfo.state = 1; S.mjInfo.days = mrow.days; S.mjInfo.day = 3; S.mjInfo.power = E.power(S);
        S.mjInfo.event = [['[耗时2天]开箱得到5灵石', null], ['[耗时1天]破阵成功，修为+120', null]];
        if (kind === 'MijingDone') { S.mjInfo.state = 3; S.mjInfo.day = mrow.days; }
        var mh = winMijing(ma);
        var mReopen = function () { removeLayer(mh); winMijing(ma); refreshHall(); };
        if (kind === 'Mijing2') return winMijing2(ma, mReopen);
        if (kind === 'Mijing3') return winMijing3(ma, mReopen);
        if (kind === 'Mijing4') return winMijing4(ma, 2, mReopen);
        return mh;
      }
      if (kind === 'Zongmensl1' || kind === 'Zongmensl' || kind === 'Zongmensl2' || kind === 'Zongmensl3') {
        L.slice().forEach(function (x) { if (/^WZongmensl/.test(x.name)) removeLayer(x); });
        var slA = a(925);
        S.actInfo.totalDays = 30; S.actInfo.curAction = slA; S.actInfo.pending = null;
        if (S.actInfo.actList.indexOf(925) < 0) S.actInfo.actList.push(925);
        S.base.state = Math.max(S.base.state || 1, 13);
        S.base.zmlv = Math.max(S.base.zmlv || 1, 1);
        S.zm.zmlv = Math.max(S.zm.zmlv || 1, 1);
        S.slInfo = { start: 0, cur: 0, max: 0, rwd: [[], [], [], [], [], []], curId: 0, state: 0, maxlv: 0, localRwd: null, curRate: null };
        if (kind === 'Zongmensl1') return winZongmensl1(slA);
        S.slInfo.start = 1; S.slInfo.cur = 1; S.slInfo.max = 60; S.slInfo.state = 1;
        E.slStage(S);
        if (kind === 'Zongmensl2') {
          S.slInfo.state = 3;
          var slh2 = winZongmensl(slA);
          return winZongmensl2();
        }
        if (kind === 'Zongmensl3') {
          var lcId = Number(Object.keys(D.lingc)[0]), zcId = Number(Object.keys(D.zhuc)[0]), gfId = Number(Object.keys(D.gong)[0]), lqId = Number(Object.keys(D.lingq)[0]);
          S.slInfo.rwd = [[5], [600], [[lcId, 2]], [[zcId, 1]], [gfId], [lqId]];
          var slh3 = winZongmensl(slA);
          return winZongmensl3(slA, slh3);
        }
        return winZongmensl(slA);
      }
      if (kind === 'Cangbaoge1' || kind === 'Cangbaoge' || kind === 'Cangbaoge2') {
        L.slice().forEach(function (x) { if (/^WCangbaoge/.test(x.name)) removeLayer(x); });
        var ca = D.actions.filter(function (x) { return x.id === 928; })[0];
        S.actInfo.totalDays = 30; S.actInfo.curAction = ca; S.actInfo.pending = null;
        if (S.actInfo.actList.indexOf(928) < 0) S.actInfo.actList.push(928);
        S.zm.zmlv = Math.max(S.zm.zmlv || 1, 1);
        S.base.zhiwei = S.base.zhiwei || 1;
        S.cbgInfo = { rwd: [], count: -1, isVideo: false };
        var baowIds = Object.keys(D.baow).map(Number);
        if (kind === 'Cangbaoge1') return winCangbaoge1(ca);
        S.cbgInfo.count = 2;
        S.cbgInfo.rwd = [[baowIds[0], 0], [baowIds[1], D.baow[baowIds[1]].return || 1]];
        var cbh = winCangbaoge(ca);
        if (kind === 'Cangbaoge2') {
          var cbId = baowIds[0], cbUp = D.baowUp[cbId] || [];
          return winCangbaoge2(ca, { baowId: cbId, name: D.baow[cbId].name, grade: D.baow[cbId].grade, desc: (cbUp[0] && cbUp[0].des) || '', returnJade: 0 }, function () { });
        }
        return cbh;
      }
      if (kind === 'Zongmenchanye' || kind === 'Zongmenchanye1' || kind === 'ZongmenchanyeLose') {
        L.slice().forEach(function (x) { if (/^WZongmenchanye/.test(x.name)) removeLayer(x); });
        var cya = D.actions.filter(function (x) { return x.id === 929; })[0];
        S.actInfo.totalDays = 30; S.actInfo.curAction = cya; S.actInfo.pending = null;
        if (S.actInfo.actList.indexOf(929) < 0) S.actInfo.actList.push(929);
        S.base.zhiwei = S.base.zhiwei || 1;
        S.cyInfo = null;
        E.cyBegin(S);
        var cyMain = winZongmenchanye(cya);
        if (kind === 'Zongmenchanye') return cyMain;
        if (kind === 'Zongmenchanye1') return winZongmenchanye1(cya, { ok: true, win: true, data: [1, 45] }, cyMain);
        return winZongmenchanye1(cya, { ok: true, win: false, data: null }, cyMain);
      }
      if (kind === 'Shenyuan1' || kind === 'Shenyuan' || kind === 'ShenyuanKillWin' || kind === 'ShenyuanKillLose' || kind === 'ShenyuanEscape' || kind === 'ShenyuanYh' || kind === 'ShenyuanLh') {
        L.slice().forEach(function (x) { if (/^WSymk/.test(x.name)) removeLayer(x); });
        var sma = D.actions.filter(function (x) { return x.id === 931; })[0];
        S.actInfo.totalDays = 30; S.actInfo.curAction = sma; S.actInfo.pending = null;
        if (S.actInfo.actList.indexOf(931) < 0) S.actInfo.actList.push(931);
        S.base.state = Math.max(S.base.state || 1, 13);
        S.base.zhiwei = S.base.zhiwei || 1;
        S.mkInfo = null; E.mkEnsure(S); E.mkSetData(S);
        if (kind === 'Shenyuan1') return winShenyuan1(sma);
        var smi = E.mkListInfo(S), smIdx = 0;
        for (var sx = 0; sx < smi.length; sx++) { if (smi[sx].canEnter) { smIdx = smi[sx].idx; break; } }
        E.mkEnter(S, smIdx);
        if (kind === 'Shenyuan') return winShenyuan(sma);
        if (kind === 'ShenyuanKillWin') {
          S.yh.list = [];
          var sOld = Math.random; Math.random = function () { return 0; };
          var skr = E.mkKill(S); Math.random = sOld;
          if (!skr || !skr.win || !skr.award) {
            var yk = Object.keys(D.yih)[0]; S.mkInfo.award = Number(yk);
            skr = { ok: true, win: true, award: Number(yk), yh: D.yih[yk], count: 0, max: 5, pinText: '' };
          }
          return winShenyuan3(sma, skr);
        }
        if (kind === 'ShenyuanKillLose') {
          S.mkInfo.xm.power = 99999999;
          var sOld2 = Math.random; Math.random = function () { return 0.9; };
          var skl = E.mkKill(S); Math.random = sOld2;
          return winShenyuan3(sma, skl);
        }
        if (kind === 'ShenyuanEscape') {
          var sOld3 = Math.random; Math.random = function () { return 0; };
          var sker = E.mkEscape(S); Math.random = sOld3;
          return winShenyuan2(sma, sker);
        }
        if (kind === 'ShenyuanYh') {
          var yids = Object.keys(D.yih).slice(0, 3).map(Number);
          S.yh.list = yids;
          return winShenyuan4(function () { });
        }
        var yid0 = Object.keys(D.yih)[0];
        return winShenyuan5(Number(yid0), (D.yih[yid0] || {}).lh_power || 10, function () { });
      }
      if (kind === 'Zmjd' || kind === 'Zmjd2' || kind === 'Zmjd3' || kind === 'Zmjd4' || kind === 'Zmjd5') {
        L.slice().forEach(function (x) { if (/^(WZmjd|WSymk2)/.test(x.name)) removeLayer(x); });
        var zma = D.actions.filter(function (x) { return x.id === 932; })[0];
        S.actInfo.totalDays = 30; S.actInfo.curAction = zma; S.actInfo.pending = null;
        if (S.actInfo.actList.indexOf(932) < 0) S.actInfo.actList.push(932);
        S.base.state = Math.max(S.base.state || 1, 13);
        var zt = { Zmjd: 1, Zmjd2: 2, Zmjd3: 3, Zmjd4: 4, Zmjd5: 5 }[kind];
        var zev = {};
        if (zt === 2) zev.award = '11|1|1|1';
        if (zt === 3) { zev.xw = 1000; zev.power = 100; }
        if (zt === 4) {
          var zey = null;
          for (var zk in D.zmjdYm) { var zr = D.zmjdYm[zk]; for (var zi = 0; zi < zr.length; zi++) { if (S.base.state >= zr[zi].state1 && S.base.state <= zr[zi].state2) { zey = zr[zi]; break; } } if (zey) break; }
          if (zey) zev.ym = { id: zey.id, name: zey.name, grade: zey.grade, power: zey.power1, state: zey.state3 };
        }
        if (zt === 5) zev.zf = { id: 1, name: '冰火阵', grade: 1, rate1: 60, rate2: 80 };
        S.jdInfo = { state: 1, type: zt, days: 5, event: zev };
        return winZmjd(zma);
      }
      if (kind === 'ZmjdWin' || kind === 'ZmjdLose' || kind === 'ZmjdEscape') {
        L.slice().forEach(function (x) { if (/^(WZmjd|WSymk2)/.test(x.name)) removeLayer(x); });
        var zsid = Number(Object.keys(D.shenq)[0]);
        if (kind === 'ZmjdWin') {
          var zup = D.shenqUp[zsid] || [];
          return winZmjdResult({ ok: true, win: true, sqId: zsid, name: D.shenq[zsid].name, grade: D.shenq[zsid].grade, power: (zup[0] && zup[0].power) || 0, converted: false, jade: 0 }, 'kill');
        }
        if (kind === 'ZmjdLose') return winZmjdResult({ ok: true, win: false, text: '击杀失败，妖魔不再追击，你毫发无伤！' }, 'kill');
        return winZmjdEscape({ ok: true, kind: 'escape', win: true, label: '逃跑成功', text: '逃跑成功，你毫发无伤' });
      }
      if (kind === 'HallA' || kind === 'HallB' || kind === 'HallC') {
        var hth = kind.slice(4).toLowerCase();
        try { localStorage.setItem('xxrs_hall_theme', hth); } catch (e) { }
        L.forEach(function (x) { x.outer.classList.remove('hall-a', 'hall-b', 'hall-c'); x.outer.classList.add('hall-theme', 'hall-' + hth); });
        var hh = null; L.forEach(function (x) { if (x.name === 'VHall') hh = x; });
        return hh || hall;
      }
      if (kind === 'Tufa') {
        if (!S.role.list.length) E.initNewRole(S, 1, 1, S.zm.zmid);
        var rid2 = S.role.list[0];
        var rows = D.tfsj[S.base.zhiwei] || D.tfsj[1];
        var row = rows.filter(function (x) { return x.is_appear == 0 || (S.role.obj[rid2] && (x.is_zm == 1)); })[0] || rows[0];
        S.tfData = { roleId: rid2, table: { id: row.id, content: row.content }, delta: 5 };
        return openTufa();
      }
      return null;
    }
  };
  var rst = document.getElementById('btn-reset');
  if (rst) rst.onclick = function () { if (confirm('确定清空存档并返回择灵根？')) { try { localStorage.removeItem(KEY); } catch (e) { } location.reload(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
