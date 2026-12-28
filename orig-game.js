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
  function msg(title, html, opts) {
    opts = opts || {};
    var h = addLayer('PActRes');
    h.setText('New Label', title);
    var tl = h.find('New Label'); tl.style.left = '-300px'; tl.style.width = '600px';
    var rt = richNode(h.find('richText_clone'));
    rt.style.top = '0px'; rt.style.bottom = 'auto'; rt.style.height = '150px'; rt.style.display = 'flex'; rt.style.alignItems = 'center'; rt.style.justifyContent = 'center';
    var rsp = spanOf(rt); rsp.style.width = '100%'; rsp.style.textAlign = 'center';
    rsp.innerHTML = UI.richToHtml(html);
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
    rt.style.top = '0px'; rt.style.bottom = 'auto'; rt.style.height = '150px'; rt.style.display = 'flex'; rt.style.alignItems = 'center'; rt.style.justifyContent = 'center';
    var rsp2 = spanOf(rt); rsp2.style.width = '100%'; rsp2.style.textAlign = 'center';
    rsp2.innerHTML = UI.richToHtml(html);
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

  /* ================= 角色创建：WLinggen ================= */
  function showLinggen() {
    CR.cands = null; CR.chosen = -1; CR.revive = 20;
    var h = addLayer('WLinggen');
    var rb1 = h.find('node_up/label_reborn'); if (rb1) rb1.style.width = '260px';
    var forms = [], seen = {};
    D.bodies.forEach(function (b) { if (!seen[b.form]) { seen[b.form] = true; forms.push({ form: b.form, name: b.name, num: b.num, pins: D.bodies.filter(function (x) { return x.form === b.form; }) }); } });
    h.hide('node_up/item_mod'); // 模板
    var selectEl = h.find('node_up/node_select');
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
        el.style.filter = (CR.form === f.form && !locked) ? 'drop-shadow(0 0 6px #ffd27a)' : '';
        el.style.opacity = locked ? 0.55 : 1;
        var des = qp(el, 'node_des'); if (des) des.style.opacity = 0;
      });
    }
    function renderPins() {
      var f = curForm();
      pinEls.forEach(function (el, i) {
        var p = f.pins[i];
        elText(qp(el, 'New RichText'), itemStr(pinText(p.pin) + p.name, p.grade) + '[消耗' + p.reborn_point + '重生点]', itemStr(pinText(p.pin) + p.name, p.grade) + '[消耗' + p.reborn_point + '重生点]');
        el.style.filter = (CR.pin === p.pin) ? 'drop-shadow(0 0 6px #ffd27a)' : '';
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
      el.style.cssText = 'position:absolute;width:240px;height:86px;transform-origin:left bottom;transform:scale(0.56);cursor:pointer;';
      var colI = idx % 5, rowI = Math.floor(idx / 5);
      el.style.left = (7 + colI * 143) + 'px';
      el.style.bottom = (rowI === 0 ? 90 : 32) + 'px';
      if (f.num > 0) el.style.opacity = 0.55;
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
    var rb2 = h.find('node_up/label_reborn'); if (rb2) rb2.style.width = '260px';
    CR.cands = E.rollCandidates(E.newState()); CR.chosen = 0;
    var selectEl = h.find('node_up/node_select');
    var cards = Array.prototype.slice.call(selectEl.children).filter(function (el) { return el.dataset.name === 'node_clone'; });
    var lockRow = D.zmPos[0];
    function render() {
      cards.forEach(function (el, i) {
        var c = CR.cands[i]; if (!c) { el.style.display = 'none'; return; }
        el.style.display = '';
        el.style.filter = CR.chosen === i ? 'drop-shadow(0 0 8px #ffd27a)' : '';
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
      case 'renwu': return '耗时' + d.days + '天，处理' + (d.ok + d.fail) + '项宗门任务，' + d.ok + '项成功、' + d.fail + '项失败，获得' + d.gx + '贡献、' + d.ls + '灵石';
      case 'tip': return d.text;
    }
    return '';
  }

  function enterHall() {
    L.forEach(function (h) { h.destroy(); }); L = []; hall = null; PEND = null;
    hall = addLayer('VHall');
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
    h.hide('node_down/lay_btn/btn_tf'); // 突发事件（未复刻）
    h.hide('node_top/node_action_select/btn_youjian');
    // 底部按钮
    h.on('node_down/lay_btn/btn_xx', function () { openWin('WXinxi'); });
    h.on('node_down/lay_btn/btn_gf', function () { openWin('WGongfa'); });
    h.on('node_down/lay_btn/btn_ls', function () { openWin('WLingshou'); });
    h.on('node_down/lay_btn/btn_jw', function () { msg('交往', '「交往」玩法在原版依赖同门 NPC、交情与信件系统，本次复刻未包含。'); });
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
    content.innerHTML = '';
    var tpl = h.find('richText_clone'); if (!tpl) return; // 原版对话框行模板（VHall.js 的 richText_clone）
    var lines = S.dialog.map(dialogLine).filter(Boolean);
    var show = lines.slice(-2);
    show.forEach(function (line, i) {
      var el = tpl.cloneNode(true); el.style.display = '';
      el.style.left = '0px'; el.style.right = 'auto'; el.style.bottom = 'auto'; el.style.top = (i * 34) + 'px'; el.style.width = '700px'; el.style.whiteSpace = 'normal'; el.style.height = '34px';
      var rvl = richNode(el) || labelNode(el);
      rvl.style.whiteSpace = 'normal'; rvl.style.height = 'auto';
      spanOf(rvl).innerHTML = UI.richToHtml(line); spanOf(rvl).style.whiteSpace = 'normal';
      content.appendChild(el);
    });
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
    h.setText('node_use_days/label_des', ({ 1: '进入藏经阁可获得功法', 2: '修炼时间越长，获得修为越多', 3: '进入时间越长，越容易发现极品灵兽', 4: '采药时间越长，收获越多' })[a.form] || '');
    ud.style.display = '';
  }
  function showUseDays2(a) {
    var h = hall, ud = h.find('node_use_days2');
    PEND = { act: a };
    h.setText('node_use_days2/label_title', a.name);
    h.setText('node_use_days2/lay_des/label_cur/label_cur', '每次耗时' + a.days + '天');
    h.setText('node_use_days2/lay_des/label_des/label_des', ({ 1: '进入藏经阁可获得功法', 2: '修炼时间越长，获得修为越多', 3: '进入时间越长，越容易发现极品灵兽', 4: '采药时间越长，收获越多' })[a.form] || '');
    ud.style.display = '';
  }

  /* ---------------- 行动入口 ---------------- */
  function onCardClick(a) {
    if (E.UNSUPPORTED[a.form]) return msg('未复刻', '「' + E.UNSUPPORTED[a.form] + '」在原版依赖 NPC / 独立子系统，本次复刻未包含（点击不消耗天数）。');
    if ([5, 6, 8].indexOf(a.form) >= 0) { execAction(a, a.form === 8 ? 0 : a.days); return; }
    if (a.days_add === 0) showUseDays2(a); else showUseDays(a);
  }

  function execAction(a, days) {
    var res, title = a.name, html = '';
    if (a.form === 1) {
      res = E.startAction(S, a.id);
      if (!res.ok) return msg('提示', res.msg);
      html = res.lines.join('\n') + '\n发现功法：' + itemStr(res.gong.name, res.gong.grade) + ' ' + '[' + kindText(res.gong.kind, res.gong.pin) + ']' + (res.match ? '' : '\n<color=#f53838>该功法属性与自身灵根不匹配，无法修炼</color>');
      title = '藏经阁';
    } else if (a.form === 2) {
      res = E.startAction(S, a.id, { days: days });
      if (!res.ok) return msg('提示', res.msg);
      title = '练功房 · 修炼' + res.days + '天';
      html = res.buffs.map(function (b) { return b.name + 'x' + b.num; }).join('  ') + '\n综合评估：' + res.desc + '\n修为+' + showVal(res.rwd);
      PEND = { videoRwd: (S.base.gameTime >= 6 && res.mul === 1) ? null : null };
    } else if (a.form === 3) {
      res = E.startAction(S, a.id, { days: days });
      if (!res.ok) return msg('提示', res.msg);
      if (!res.found) {
        finishActRefresh();
        return msg(a.name, res.lines.join('\n') + '\n<color=#9aa>未发现灵兽</color>');
      }
      var sh = res.shou;
      var bz = Math.min(100, res.catchRate / 100 + E.luckyRate(S, 1) * 100), js = Math.min(100, res.killRate / 100 + E.luckyRate(S, 2) * 100);
      var htm = res.lines.join('\n') + '\n遭遇灵兽：' + itemStr(sh.name, sh.grade) + ' [' + kindText(sh.kind, sh.pin) + ']\n捕捉成功率 ' + bz.toFixed(2) + '% · 击杀成功率 ' + js.toFixed(2) + '%';
      choice('遭遇灵兽', htm, '捕 捉', '击 杀', function () {
        var r = E.exploreResolve(S, 'catch');
        finishActRefresh();
        msg('捕捉结果', r.success ? '捕捉成功！获得 ' + itemStr(sh.name, sh.grade) : '捕捉失败，' + sh.name + '逃走了');
      }, function () {
        var r = E.exploreResolve(S, 'kill');
        finishActRefresh();
        if (r.success) msg('击杀结果', '成功击杀！' + (r.lhId ? '挖到 ' + itemStr(r.lh.name, r.lh.grade) + ' x1' : '可惜什么都没挖到'));
        else if (r.hurt) msg('击杀结果', '<color=#f53838>击杀失败！身受' + hurtNames[r.hurt] + '</color>\n战力-' + [0, 30, 50, 70][r.hurt] + '%，持续' + [0, 1, 2, 4][r.hurt] + '个月');
        else msg('击杀结果', '击杀失败，你毫发无伤地逃走了');
      });
      return;
    } else if (a.form === 4) {
      res = E.startAction(S, a.id, { days: days });
      if (!res.ok) return msg('提示', res.msg);
      title = '采药 · ' + res.days + '天';
      html = res.text + '\n' + res.list.map(function (g) { return itemStr(g.name, g.grade) + 'x' + g.num; }).join('  ');
    } else if (a.form === 5) {
      res = E.startAction(S, a.id, { mode: 0 });
      title = '炼丹';
      if (!res.ok) html = '<color=#f53838>' + res.msg + '</color>';
      else html = res.out.map(function (o) { return itemStr(o.name, o.grade) + 'x' + o.num; }).join('\n') + '\n消耗灵草：' + res.consumed.map(function (c) { return c.name + 'x' + c.num; }).join('、');
    } else if (a.form === 6) {
      res = E.startAction(S, a.id, { dzType: 1, useLh: false });
      title = '铸造';
      if (!res.ok) html = '<color=#f53838>' + res.msg + '</color>';
      else html = res.out.map(function (o) { return itemStr(o.name, Math.max(1, o.kind)) + ' ' + kindText(o.kind, o.pin); }).join('\n');
    } else if (a.form === 8) {
      res = E.startAction(S, a.id);
      if (!res.ok) return msg('提示', res.msg);
      var used = 0, ids = [];
      res.offer.forEach(function (o) { if (used + o.days <= S.actInfo.totalDays) { ids.push(o.id); used += o.days; } });
      var rr = E.renwuResolve(S, ids);
      title = '宗门任务';
      html = rr.details.map(function (d) { return (d.success ? '<color=#36A800>[成功]</color>' : '<color=#f53838>[失败]</color>') + d.content + '（' + d.days + '天）'; }).join('\n') + '\n获得 ' + rr.gx + ' 贡献、' + rr.ls + ' 灵石（耗时' + rr.total + '天）';
    } else {
      return msg('未复刻', '该玩法尚未复刻');
    }
    finishActRefresh();
    if (a.form === 2 && S.base.gameTime >= 6) {
      // 练功房：第 6 月起原版可看广告 x3 修为（复刻版用弹窗按钮模拟）
      var gain = res.rwd;
      choice(title, html, '确 定', '', function () { if (res && res.rwd && S.base.gameTime >= 6) { /* nothing */ } }, null, null);
      // 自定义：把右侧按钮改回普通按钮并设为“广告 x3修为”
      var top = L[L.length - 1];
      var el = top.find('btn_vedio'); var lm = q(el, 'label_mul'); if (lm) elText(lm, 'x 3修为'); var z = q(el, 'zjt02'); if (z) z.style.display = ''; var lab = q(el, 'Label'); if (lab) elText(lab, '广告');
      el.style.pointerEvents = 'auto';
      top.on('btn_vedio', function () { S.base.xiuwei += gain * 2; save(); refreshHall(); removeLayer(top); });
      return;
    }
    msg(title, html);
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
      var r = E.usePojing(S, 1); if (!r.ok) return msg('提示', r.msg);
      save(); render(); msg('破境丹', r.msg, { onClose: function () { render(); } });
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
      msg('融合结果', '恭喜获得\n' + itemStr(r.table[r.newId].name, r.table[r.newId].grade) + '  [' + kindText(r.target.kind, r.target.pin) + ']' + (r.bonus ? '\n触发额外加成，跳阶！' : ''));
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
    rt.style.top = '0px'; rt.style.bottom = 'auto'; rt.style.height = '150px'; rt.style.display = 'flex'; rt.style.alignItems = 'center'; rt.style.justifyContent = 'center';
    var sp = spanOf(rt); sp.style.width = '100%'; sp.style.textAlign = 'center'; sp.innerHTML = UI.richToHtml(text);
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
      msg('融合结果', '恭喜获得\n' + itemStr(r.table[r.newId].name, r.table[r.newId].grade) + '  [' + kindText(r.target.kind, r.target.pin) + ']' + (r.bonus ? '\n触发额外加成，跳阶！' : ''));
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
      var hash = 0; for (var ci = 0; ci < S.zm.zmmz.length; ci++) hash = (hash * 31 + S.zm.zmmz.charCodeAt(ci)) % 9973;
      for (var i = 11; i >= 1; i--) {
        var row = D.zmPos[i - 1]; if (!row) continue;
        var num = Math.max(0, row.num1 + ((hash + i * 37) % Math.max(1, row.num2 - row.num1 + 1)));
        setLabel(h.find('node_top/lay/' + i + '/label_num'), num + '人');
      }
      h.setText('node_top/node_zz/label_name', '宗主 暂未开放');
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
    var names = ['', '轻伤', '重伤', '致命伤'], pct = ['', 30, 50, 70], days = ['', 1, 2, 4], pills = ['', 45001, 45002, 45003], pn = ['', '回春丹', '还元丹', '九阳还魂丹'];
    var tpl = h.find('node_clone').cloneNode(true); h.hide('node_clone');
    var sel = null;
    function render() {
      var st = S.hurtInfo.state;
      setLabel(h.find('label_state'), st > 0 ? '受到' + names[st] : '当前未受伤');
      setLabel(h.find('label_text'), st > 0 ? '战力削减为原来的' + pct[st] + '%，' + days[st] + '个月后恢复' : '');
      setLabel(h.find('label_text2'), st > 0 ? '使用' + pn[st] + '可立即恢复伤势' : '');
      Array.prototype.slice.call(h.root.querySelectorAll('[data-dyn="1"]')).forEach(function (e) { e.remove(); });
      if (st <= 0) { h.hide('btn_confirm'); return; }
      var cands = [];
      for (var k = st; k <= 3; k++) { var id = pills[k]; if (S.dy[id] && S.dy[id].num > 0) cands.push(id); }
      if (sel == null && cands.length) sel = cands[0];
      cands.forEach(function (id, idx) {
        var d = E.danyInfo(id), num = S.dy[id].num;
        var el = tpl.cloneNode(true); el.style.display = ''; el.dataset.dyn = '1';
        el.style.left = ((idx - (cands.length - 1) / 2) * 180 - 75) + 'px'; el.style.bottom = '120px'; el.style.top = 'auto';
        el.style.pointerEvents = 'auto'; el.style.cursor = 'pointer';
        el.style.filter = sel === id ? 'drop-shadow(0 0 8px #ffd27a)' : '';
        setRich(el.querySelector('[data-name="label_name"]'), itemStr(d.name, d.grade));
        setLabel(el.querySelector('[data-name="label_num"]'), num + '枚');
        el.addEventListener('click', function () { sel = id; render(); });
        h.root.appendChild(el);
      });
      var btn = h.find('btn_confirm'); btn.style.opacity = cands.length ? 1 : 0.5;
    }
    h.on('btn_confirm', function () {
      if (!sel) return msg('提示', '没有可用的疗伤丹');
      var r = E.healDany(S, sel); if (!r.ok) return msg('提示', r.msg);
      save(); refreshHall(); msg('提示', r.msg, { onClose: function () { removeLayer(h); } });
    });
    h.on('btn_over', function () { removeLayer(h); });
    render();
    return h;
  }

  /* ---------------- 窗口注册表 ---------------- */
  var WINS = { WXinxi: winXinxi, WGongfa: winGongfa, WLingshou: function () { winBagList('ls'); }, WLingqi: function () { winBagList('lq'); }, WDanyao: winDanyao, WChuwj: winChuwj, WZongmen: winZongmen, WHurt: winHurt };

  /* ---------------- 启动 ---------------- */
  S = loadSave();
  function boot() {
    try { S = loadSave(); } catch (e) { S = null; }
    if (S) { enterHall(); } else { showLinggen(); }
  }
  window.__og = { state: function () { return S; }, layers: function () { return L; }, msg: msg, refresh: function () { refreshHall(); } };
  var rst = document.getElementById('btn-reset');
  if (rst) rst.onclick = function () { if (confirm('确定清空存档并返回择灵根？')) { try { localStorage.removeItem(KEY); } catch (e) { } location.reload(); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
