/* 修仙模拟器复刻版 —— 界面层（原生 DOM，无依赖） */
(function () {
  'use strict';
  var E = window.XXRS, D = E.D;
  var KEY = 'xxrs_clone_v1';
  var app = document.getElementById('app');
  var toastEl = document.getElementById('toast');
  var S = null;
  var ui = freshUi();
  var toastTimer = null;

  function freshUi() {
    return {
      screen: 'create', tab: 'act', selForm: 1, selPin: 1, cands: null, chosen: -1, createMod: true,
      modal: null, days: {}, mode: {}, dzType: 1, useLh: false, video: false,
      bagTab: 'gong', fuseSel: { 1: [], 2: [], 3: [] }, renwuSel: []
    };
  }

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function fmt(n) { return Math.round(n).toLocaleString('en-US'); }
  function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 2400); }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* 忽略存储失败 */ } }
  function commit() { save(); render(); }

  var ELEM = { 1: '金', 2: '木', 3: '水', 4: '火', 5: '土', 6: '通用' };
  var PIN = ['下品', '中品', '上品', '极品', '变异'];
  var KIND = ['一', '二', '三', '四', '五'];
  function elName(t) { return ELEM[t] || ('属性' + t); }
  function elTag(t) { return '<span class="chip e' + t + '">' + elName(t) + '</span>'; }
  function gCls(g) { return 'g' + Math.max(1, Math.min(6, g || 1)); }
  function kindText(kind, pin) { return (KIND[kind - 1] || kind) + '级' + (PIN[pin - 1] || (pin + '品')); }
  function actOf(id) { return D.actions.filter(function (a) { return a.id === id; })[0]; }
  var DESC = {
    1: '在藏经阁中寻觅功法。每次 5 天，每月一次，获得 1 本随机功法。',
    2: '闭关修炼，自选天数。随机顺/逆 buff 综合评估，决定修为倍率。',
    3: '探索地点，可能遭遇灵兽。可捕捉为灵兽，或击杀取兽核；击杀失败会受伤。',
    4: '采集灵草，自选天数。灵草是炼丹的材料。',
    5: '消耗灵草炼制丹药（5 天）。丹药可提升修为、战力、气运或助破境。',
    6: '消耗铸材/兽核铸造灵器（5 天）。灵器可装备提升战力。',
    8: '从宗门任务中挑选处理，获得贡献与灵石。贡献可晋升职位、提高月俸。'
  };

  /* ================= 读档 ================= */
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      var s0 = JSON.parse(raw);
      if (s0 && s0.v === 1 && s0.base && s0.base.isInit) { S = s0; ui.screen = 'game'; }
    }
  } catch (e) { /* ignore */ }

  /* ================= 渲染入口 ================= */
  function render() {
    app.innerHTML = (ui.screen === 'create' ? renderCreate() : renderGame()) + renderModal();
  }
  window.addEventListener('DOMContentLoaded', render);
  if (document.readyState !== 'loading') render(); else window.addEventListener('load', render);

  /* ================= 角色创建 ================= */
  function formsList() {
    var out = [], seen = {};
    D.bodies.forEach(function (b) { if (!seen[b.form]) { seen[b.form] = true; out.push({ form: b.form, name: b.name, num: b.num, pins: [] }); } });
    out.forEach(function (f) { f.pins = D.bodies.filter(function (b) { return b.form === f.form; }); });
    return out;
  }
  function formUnlocked(f) { return ui.createMod || f.num <= 0; }
  function selectedBody() { return D.bodies.filter(function (b) { return b.form === ui.selForm && b.pin === ui.selPin; })[0] || D.bodies[0]; }

  function renderCreate() {
    var forms = formsList();
    var cur = forms.filter(function (f) { return f.form === ui.selForm; })[0] || forms[0];
    if (!formUnlocked(cur)) { cur = forms[0]; ui.selForm = 1; ui.selPin = 1; }
    var pin = cur.pins.filter(function (p) { return p.pin === ui.selPin; })[0] || cur.pins[0];
    var html = '<div class="topbar"><div class="brand"><h1>自定义修仙模拟器</h1><span class="sub">复刻版 · 依据原版 1.0.7 数据表与规则重建</span></div></div>';

    html += '<div class="card create">';
    html += '<div class="spread"><h2>壹 · 择灵根</h2><label class="ck"><input type="checkbox" data-role="createMod" ' + (ui.createMod ? 'checked' : '') + '> <span class="gold">改造模式</span>（开启后可选全部 10 种灵根形态，并启用「悟道」成长）</label></div>';
    html += '<p class="muted small">灵根决定：可修炼的功法/灵器属性、灵兽契合度、丹药加成、灵源效果、突破所需修为倍率与功法层数上限。原版中雷/冰/风/地/天灵根需灵根评价（pjnum）达到 5/10/20 解锁。</p>';
    html += '<div class="formgrid">';
    forms.forEach(function (f) {
      var locked = !formUnlocked(f);
      html += '<button class="fbtn ' + (f.form === ui.selForm ? 'on' : '') + (locked ? ' locked' : '') + '" data-act="pickForm" data-id="' + f.form + '">' +
        esc(f.name) + (locked ? ' 🔒' : '') + '<small>' + (locked ? '需评价 ' + f.num + ' 解锁' : '突破修为 ×' + f.pins[0].state_ratio + '% · 功法至 ' + f.pins[0].gongfa_lv + ' 层') + '</small></button>';
    });
    html += '</div>';
    html += '<div class="pingrid">';
    cur.pins.forEach(function (p) {
      html += '<button class="pin ' + (p.pin === pin.pin ? 'on' : '') + '" data-act="pickPin" data-id="' + p.pin + '">' +
        '<b class="' + gCls(p.grade) + '">' + esc(p.name) + ' · ' + (PIN[p.pin - 1] || '') + '</b><small>品阶 ' + p.grade + ' 级 · 突破修为×' + p.state_ratio + '% · 功法战力×' + p.gongfa_ratio + '% · 丹药效果×' + p.dany_ratio + '% · 灵源效果×' + p.lingy_ratio + '% · 功法上限 ' + p.gongfa_lv + ' 层</small></button>';
    });
    html += '</div>';
    html += '<div class="note jade"><b>' + esc(pin.name) + '（' + (PIN[pin.pin - 1] || '') + '）</b><br>' + pin.des.split('|').map(function (x) { return esc(x.split('&')[1] || x); }).join('；') + '</div>';

    if (ui.cands) {
      html += '<hr class="sep"><div class="spread"><h2>贰 · 择命格</h2><span class="muted small">三道命格随机推演，择一入世</span></div>';
      html += '<div class="candgrid">';
      ui.cands.forEach(function (c, i) {
        var zr = D.zmPos[0];
        html += '<div class="cand" style="' + (ui.chosen === i ? 'border-color:var(--gold);box-shadow:0 0 0 1px var(--gold) inset' : '') + '">' +
          '<div class="row"><div class="avatar">' + esc(c.mz[0]) + '</div><div><div style="font-size:17px;font-weight:600" class="gold">' + esc(c.mz) + '</div><div class="muted small">' + (c.sex === 1 ? '男' : '女') + ' · ' + esc(c.sect) + ' · ' + esc(zr.shenfen) + '</div></div></div>' +
          '<div class="small muted">天赋：' + esc(c.shenfenDesc) + '</div>' +
          '<div class="small">先天战力 <b class="gold">' + c.power + '</b> · 气运 <b class="gold">' + c.lucky + '</b> · 月俸 <b>' + c.salary + '</b> 灵石</div>' +
          '<button class="btn ' + (ui.chosen === i ? 'primary' : '') + '" data-act="chooseCand" data-id="' + i + '">' + (ui.chosen === i ? '已选此命格' : '选择此命格') + '</button>' +
          '</div>';
      });
      html += '</div>';
      html += '<div class="row" style="margin-top:14px"><button class="btn" data-act="reroll">重新推演</button><button class="btn" data-act="backToLinggen">重选灵根</button><button class="btn primary" data-act="enterWorld" ' + (ui.chosen < 0 ? 'disabled' : '') + '>以此命格踏入仙途</button></div>';
    } else {
      html += '<div class="row" style="margin-top:16px"><button class="btn primary" data-act="rollCands">推演命格 →</button></div>';
    }
    html += '</div>';
    return html;
  }

  /* ================= 主界面 ================= */
  function tabs() {
    var list = [['act', '行动'], ['bag', '储物戒'], ['break', '破境'], ['sect', '宗门'], ['mod', '改造 · 悟道'], ['help', '说明']];
    return '<div class="tabs">' + list.map(function (t) {
      var dot = (t[0] === 'break' && canBreakNow()) ? '<span class="dot"></span>' : '';
      return '<button class="tab ' + (ui.tab === t[0] ? 'on' : '') + '" data-act="tab" data-id="' + t[0] + '">' + t[1] + dot + '</button>';
    }).join('') + '</div>';
  }
  function canBreakNow() {
    var i = E.breakInfo(S);
    return !i.max && S.base.xiuwei >= i.cost;
  }

  function renderGame() {
    var b = S.base, bd = E.bodyOf(S), st = E.stRow(S);
    var zp = D.zmPos[b.zhiwei - 1] || D.zmPos[0];
    var p = E.power(S);
    var r = S.radio || [0, 0, 0, 0, 0, 0, 0, 0];
    var stTotal = 0; for (var i = 0; i < b.state; i++) stTotal += D.states[i].power;
    if (S.hurtInfo.state > 0) stTotal = 0; // 受伤时只显示最终值，构成明细从略
    var hurt = S.hurtInfo.state > 0 ? '<span class="chip red">' + ['', '轻伤', '重伤', '致命伤'][S.hurtInfo.state] + ' · 战力-' + [30, 50, 70][S.hurtInfo.state - 1] + '% · 余 ' + S.hurtInfo.day + ' 月</span>' : '';
    var html = '<div class="topbar"><div class="brand"><h1>自定义修仙模拟器</h1><span class="sub">复刻版 · 数据与规则来自原版 1.0.7</span></div>' +
      '<div class="row">' + (S.mod.on ? '<span class="chip gold">改造模式 · 悟道</span>' : '<span class="chip">原版规则</span>') +
      '<button class="btn small" data-act="reset">重修</button></div></div>';

    html += '<div class="card hero"><div class="spread">' +
      '<div class="row"><div class="avatar">' + esc((b.mz || '修')[0]) + '</div><div>' +
      '<div class="name">' + esc(b.mz) + ' <span class="chip gold">' + esc(zp.shenfen) + '</span> <span class="chip">' + esc(S.zm.zmmz) + '</span> ' + hurt + '</div>' +
      '<div class="muted small">' + esc(bd.name) + ' · 第 ' + b.gameTime + ' 月 · 本月剩余 ' + S.actInfo.totalDays + ' 天</div></div></div>' +
      '<div style="text-align:right"><div class="power">' + fmt(p) + '<small>战力</small></div><div class="muted small">' + esc(st.name) + '</div></div></div>';

    html += '<div class="stats">' +
      statCell('修为', fmt(b.xiuwei)) + statCell('灵石', fmt(b.lingshi)) + statCell('贡献', fmt(b.devote)) +
      statCell('气运', fmt(b.lucky)) + statCell('月俸', fmt(b.salary + b.cysalary)) + statCell('储物戒加成', '修+' + Math.floor(r[6]) + ' 石+' + Math.floor(r[7])) + '</div>';
    if (S.hurtInfo.state === 0) {
      html += '<div class="bd">战力构成：境界 ' + fmt(stTotal) + ' + 根基 ' + fmt(b.power) +
        ' + 功法 ' + fmt(Math.floor(S.gf.power * (1 + r[1] / 100))) + (r[1] ? '(' + r[1] + '%)' : '') +
        ' + 灵兽 ' + fmt(Math.floor(S.ls.power * (1 + r[2] / 100))) + (r[2] ? '(' + r[2] + '%)' : '') + (S.ls.point ? ' [契合 ' + S.ls.point + '→+' + S.ls.add + '%]' : '') +
        ' + 灵器 ' + fmt(Math.floor(S.lq.power * (1 + r[3] / 100))) + (r[3] ? '(' + r[3] + '%)' : '') +
        ' + 异火 ' + fmt(S.yh.power) + ' + 神器 ' + fmt(S.sq.power) +
        (S.mod.on && S.mod.wd.power ? ' <span class="gold">× 战意 +' + (5 * S.mod.wd.power) + '%</span>' : '') + '</div>';
    }
    html += '</div>';

    html += tabs();
    switch (ui.tab) {
      case 'act': html += renderAct(); break;
      case 'bag': html += renderBag(); break;
      case 'break': html += renderBreak(); break;
      case 'sect': html += renderSect(); break;
      case 'mod': html += renderMod(); break;
      case 'help': html += renderHelp(); break;
    }
    return html;
  }
  function statCell(k, v) { return '<div class="stat"><div class="k">' + k + '</div><div class="v">' + v + '</div></div>'; }

  /* ---------- 本月行动 ---------- */
  function maxDays(a) {
    var avail = S.actInfo.totalDays;
    if (a.days_add > 0) return Math.min(avail, a.days + a.days_add);
    return a.days;
  }
  function curDays(a) {
    var max = maxDays(a); var d = ui.days[a.id];
    if (!d || d > max) d = Math.min(max, 10);
    if (d < 1) d = 1;
    return d;
  }
  function renderAct() {
    var ai = S.actInfo, remain = ai.totalDays;
    var actions = ai.actList.map(actOf).filter(Boolean);
    var html = '<div class="card"><div class="spread"><div><b>本月行动</b> <span class="muted small">每月 30 天，每次行动占用天数；未用完的天数月末作废</span></div>' +
      '<div class="small">剩余 <b class="gold">' + remain + '</b> / 30 天</div></div>' +
      '<div class="progress"><i style="width:' + Math.round(remain / 30 * 100) + '%"></i></div>' +
      (ai.nextAct ? '<div class="small muted">新行动预告：' + esc(ai.nextAct.name) + '（' + ai.nextAct.months + ' 个月后解锁）</div>' : '') + '</div>';

    html += '<div class="act-grid">';
    if (!actions.length) html += '<div class="card muted">本月已无可用行动，点击下方「结束本月」进入下月。</div>';
    actions.forEach(function (a) {
      var unsup = !!E.UNSUPPORTED[a.form];
      var minD = a.days_add > 0 ? 1 : (a.form === 8 ? 0 : a.days);
      var lack = !unsup && remain < minD;
      var loc = a.form === 3 ? D.locals.filter(function (l) { return l.id === a.target; })[0] : null;
      var title = esc(a.name) + (loc ? ' <span class="muted small">' + esc(loc.name) + '·' + esc(loc.place) + '</span>' : '');
      var daysText = a.days_add > 0 ? '占用 1~' + Math.min(remain, a.days + a.days_add) + ' 天' : (a.form === 8 ? '按任务耗时' : '耗时 ' + a.days + ' 天');
      var desc = unsup ? '原版依赖 NPC / 独立子系统，本次复刻未包含（点击不消耗天数）。' : (DESC[a.form] || '');
      html += '<div class="act ' + (unsup ? 'unsup' : '') + '">' +
        '<div class="spread"><h4>' + title + '</h4>' + (unsup ? '<span class="chip">未复刻</span>' : '<span class="chip ' + (a.only_m ? 'gold' : '') + '">' + daysText + '</span>') + '</div>' +
        '<div class="desc">' + desc + '</div>' +
        '<div class="foot">' +
        (unsup ? '<button class="btn small disabled" data-act="actUnsup" data-id="' + a.id + '">未复刻</button>'
          : '<button class="btn small primary" data-act="actStart" data-id="' + a.id + '" ' + (lack ? 'disabled title="本月剩余天数不足"' : '') + '>' + (lack ? '天数不足' : '前 往') + '</button>') +
        '<span class="dim small">' + (unsup ? '' : (a.only_m ? '每月一次' : '可重复')) + '</span></div></div>';
    });
    html += '</div>';

    html += '<div class="card" style="margin-top:14px"><div class="spread"><b>本月记事</b>' +
      '<button class="btn primary" data-act="endMonth">结束本月 →</button></div>' +
      (S.dialog.length ? '<ul class="log">' + S.dialog.map(function (d) { return '<li>' + dialogLine(d) + '</li>'; }).join('') + '</ul>' : '<div class="dim small" style="margin-top:8px">本月尚未留下记录。</div>') +
      '</div>';
    return html;
  }

  function dialogLine(d) {
    switch (d.key) {
      case 1: return '练功房修炼 ' + d.days + ' 天，修为 +' + fmt(d.val);
      case 11: return '进入藏经阁，发现【' + esc(d.name) + '】';
      case 12: return '采药 ' + d.days + ' 天，得到 ' + d.val.map(function (v) { return esc(v.name) + '×' + v.num; }).join('、');
      case 9: return '炼丹 ' + d.days + ' 天，得到 ' + d.val.map(function (v) { return esc(v.name) + '×' + v.num; }).join('、');
      case 14: return '锻造 ' + d.days + ' 天，得到 ' + d.val.map(function (v) { return esc(v.name) + '×' + v.num; }).join('、');
      case 100: return '发放月俸 ' + fmt(d.val) + ' 灵石';
      case 201: return '本月储物戒宝物效果：修为 +' + d.xiuwei + '，灵石 +' + d.lingshi;
      case 'renwu': return '耗时 ' + d.days + ' 天处理 ' + (d.ok + d.fail) + ' 项宗门任务：' + d.ok + ' 项成功、' + d.fail + ' 项失败，获得 ' + d.gx + ' 贡献、' + d.ls + ' 灵石';
    }
    return '';
  }

  /* ---------- 储物戒 ---------- */
  function renderBag() {
    var b = S.base, bd = E.bodyOf(S), st = E.stRow(S);
    var counts = {
      gong: S.gf.list.length, ls: S.ls.list.length, lq: S.lq.list.length, dy: Object.keys(S.dy).length,
      mat: Object.keys(S.lc).length + Object.keys(S.zc).length + Object.keys(S.lh).length, other: S.yh.list.length + Object.keys(S.sq).length + Object.keys(S.bw).length + Object.keys(S.ly).length
    };
    var T = [['gong', '功法'], ['ls', '灵兽'], ['lq', '灵器'], ['dy', '丹药'], ['mat', '材料'], ['other', '其他']];
    var html = '<div class="card"><div class="subtabs">' + T.map(function (t) {
      return '<button class="subtab ' + (ui.bagTab === t[0] ? 'on' : '') + '" data-act="bagTab" data-id="' + t[0] + '">' + t[1] + ' <span class="dim">' + counts[t[0]] + '</span></button>';
    }).join('') + '</div>';
    html += '<div class="small muted" style="margin-bottom:10px">功法栏 ' + S.gf.list.filter(function (x) { return x.use === 1; }).length + '/' + st.gong_num +
      ' · 灵兽栏 ' + S.ls.list.filter(function (x) { return x.use === 1; }).length + '/' + st.shou_num +
      ' · 灵器栏 ' + S.lq.list.filter(function (x) { return x.use === 1; }).length + '/' + st.lingq_num +
      ' · 灵根：' + esc(bd.name) + '（可修功法属性 ' + bd.type.map(elName).join('/') + '）</div>';

    if (ui.bagTab === 'gong') {
      html += renderGongList();
    } else if (ui.bagTab === 'ls') {
      html += renderLsList();
    } else if (ui.bagTab === 'lq') {
      html += renderLqList();
    } else if (ui.bagTab === 'dy') {
      html += renderDyList();
    } else if (ui.bagTab === 'mat') {
      html += '<div class="small muted" style="margin-bottom:8px">灵草（炼丹材料）</div>' + renderMatGroup(S.lc, D.lingc);
      html += '<div class="small muted" style="margin:14px 0 8px">铸材（炼器材料）</div>' + renderMatGroup(S.zc, D.zhuc);
      html += '<div class="small muted" style="margin:14px 0 8px">兽核（炼器材料 / 神器升级）</div>' + renderMatGroup(S.lh, D.shouhe);
    } else {
      html += renderOtherBag();
    }
    html += '</div>';
    return html;
  }
  function renderMatGroup(bag, table) {
    var ids = Object.keys(bag);
    if (!ids.length) return '<div class="dim small">暂无</div>';
    return '<div class="matlist">' + ids.map(function (id) {
      var o = table[id]; if (!o) return '';
      return '<div class="mat"><span class="' + (o.type ? 'e' + o.type : '') + '">' + esc(o.name) + '</span>' + (o.pin ? '<span class="x">' + kindText(o.kind || o.kind, o.pin) + '</span>' : '') + '<span class="x">印记 ' + (o.mark || 0) + '</span><b>×' + bag[id].num + '</b></div>';
    }).join('') + '</div>';
  }

  /* 功法 */
  function renderGongList() {
    var html = '<div class="items">';
    if (!S.gf.list.length) html += '<div class="dim small">还没有功法。去「藏经阁」寻觅一本吧。</div>';
    S.gf.list.forEach(function (it) {
      var c = E.gongCfg(S, it.sid), g = c.gong;
      var nextRow = it.lv === 0 ? D.gongUp[it.id][0] : (D.gongUp[it.id][it.lv] || null);
      var status = '';
      if (it.lv === 0) {
        if (!c.typeOk) status = '<span class="red">属性不匹配：需要 ' + elName(g.type) + ' 或通用灵根</span>';
        else if (c.dup) status = '<span class="red">已修炼同名功法</span>';
        else if (c.slotFull) status = '<span class="red">功法栏已满（' + E.stRow(S).gong_num + ' 种）</span>';
        else status = '修炼后：第 1 层 · 战力 +' + nextRow.power + ' · 消耗修为 ' + c.cost;
      } else if (c.max) {
        status = '<span class="gold">已达灵根上限（最多 ' + E.bodyOf(S).gongfa_lv + ' 层）</span>';
      } else {
        status = '升至第 ' + (it.lv + 1) + ' 层：战力 ' + nextRow.power + '（+' + (nextRow.power - D.gongUp[it.id][it.lv - 1].power) + '）· 消耗修为 ' + c.cost;
      }
      html += '<div class="item"><div class="nm ' + gCls(g.grade) + '">' + esc(g.name) + ' ' + elTag(g.type) + ' <span class="chip">' + kindText(g.kind, g.pin) + '</span>' + (it.use === 1 ? ' <span class="chip jade">已修炼 · 第 ' + it.lv + ' 层</span>' : ' <span class="chip">未修炼</span>') + '</div>' +
        '<div class="meta">印记 ' + g.mark + ' · 当前战力 ' + (it.use === 1 && D.gongUp[it.id][it.lv - 1] ? D.gongUp[it.id][it.lv - 1].power : 0) + '<br>' + status + '</div>' +
        '<div class="ops">' + (it.lv === 0
          ? '<button class="btn small primary" data-act="practice" data-id="' + it.sid + '" ' + (c.can ? '' : 'disabled') + '>修炼</button>'
          : '<button class="btn small primary" data-act="levelGong" data-id="' + it.sid + '" ' + (c.can ? '' : 'disabled') + '>升 层</button>') +
        '</div></div>';
    });
    html += '</div>';
    var eqCount = S.gf.list.filter(function (x) { return x.use === 1; }).length;
    html += fuseBox(1, '未修炼功法', '融合消耗 2 本以上未修炼功法，按总印记得到更高品阶功法（有概率额外跳一阶）', S.gf.list.filter(function (x) { return x.use === 0; }), function (x) { return D.gong[x.id]; });
    return html;
  }
  function fuseBox(form, label, tip, list, tbl) {
    var sel = ui.fuseSel[form] || (ui.fuseSel[form] = []);
    sel = sel.filter(function (sid) { return list.some(function (x) { return x.sid === sid; }); });
    ui.fuseSel[form] = sel;
    var html = '<div class="fuse-box"><div class="spread"><b>融合 · ' + label + '</b><span class="small muted">' + tip + '</span></div>';
    if (!list.length) { html += '<div class="dim small" style="margin-top:8px">没有可用于融合的物品。</div></div>'; return html; }
    html += '<div class="items" style="margin-top:10px">';
    list.forEach(function (x) {
      var o = tbl(x), on = sel.indexOf(x.sid) >= 0;
      html += '<div class="item ' + (on ? 'sel' : '') + '" data-act="fusePick" data-form="' + form + '" data-id="' + x.sid + '"><div class="nm ' + gCls(o.grade) + '">' + esc(o.name) + (o.type ? ' ' + elTag(o.type) : '') + ' <span class="chip">' + (o.kind ? kindText(o.kind, o.pin) : kindText(1, o.pin)) + '</span></div><div class="meta">印记 ' + o.mark + (x.lv ? ' · 当前 ' + x.lv + ' 级' : '') + ' · ' + (on ? '<span class="gold">已选</span>' : '点击选择') + '</div></div>';
    });
    html += '</div>';
    var total = 0; sel.forEach(function (sid) { var x = list.filter(function (y) { return y.sid === sid; })[0]; if (x) total += tbl(x).mark; });
    html += '<div class="row" style="margin-top:10px"><span class="small">已选 ' + sel.length + ' 件，总印记 <b class="gold">' + total + '</b></span><span class="grow"></span><button class="btn small" data-act="fuseClear" data-id="' + form + '" ' + (sel.length ? '' : 'disabled') + '>清空</button><button class="btn small primary" data-act="fuseGo" data-id="' + form + '" ' + (sel.length >= 2 ? '' : 'disabled') + '>融 合</button></div></div>';
    return html;
  }

  /* 灵兽 */
  function renderLsList() {
    var st = E.stRow(S);
    var html = '<div class="items">';
    if (!S.ls.list.length) html += '<div class="dim small">还没有灵兽。去「云雾森林/万兽山脉/群星湖/神墟谷」探索，遭遇后选择捕捉。</div>';
    S.ls.list.forEach(function (it) {
      var c = E.lsCfg(S, it.sid), sh = c.shou;
      var cur = E.shouUpRow(it.id, it.lv), nx = D.shouUp[it.id][it.lv];
      html += '<div class="item"><div class="nm ' + gCls(sh.grade) + '">' + esc(sh.name) + ' ' + elTag(sh.type) + ' <span class="chip">' + kindText(sh.kind, sh.pin) + '</span>' + (it.use === 1 ? ' <span class="chip jade">出战中</span>' : '') + '</div>' +
        '<div class="meta">等级 ' + it.lv + ' · 战力 ' + (cur ? cur.power : 0) + (nx ? ' → 升级后 ' + nx.power + '（需 ' + nx.need + ' 灵石）' : ' · 已满级') + '<br>' +
        (it.use === 1 ? '出战提供战力；灵根契合度按出战灵兽的属性数量计算。' : '未出战（不提供战力）。') + '</div>' +
        '<div class="ops">' +
        '<button class="btn small" data-act="' + (it.use === 1 ? 'lsOff' : 'lsOn') + '" data-id="' + it.sid + '" ' + (it.use === 0 && S.ls.list.filter(function (x) { return x.use === 1; }).length >= st.shou_num ? 'disabled title="灵兽栏已满"' : '') + '>' + (it.use === 1 ? '召回' : '出 战') + '</button>' +
        (it.use === 1 ? '<button class="btn small primary" data-act="levelLs" data-id="' + it.sid + '" ' + (c.max || !c.can ? 'disabled' : '') + '>' + (c.max ? '已满级' : '升级（' + c.cost.value + ' 灵石）') + '</button>' : '') +
        '</div></div>';
    });
    html += '</div>';
    html += fuseBox(2, '灵兽', '把未出战的灵兽融合为更高品阶灵兽（印记 = 灵兽表 mark，每次翻倍）', S.ls.list.filter(function (x) { return x.use === 0; }), function (x) { return D.shou[x.id]; });
    return html;
  }

  /* 灵器 */
  function renderLqList() {
    var st = E.stRow(S);
    var html = '<div class="items">';
    if (!S.lq.list.length) html += '<div class="dim small">还没有灵器。去「铸造坊」用铸材炼器。</div>';
    S.lq.list.forEach(function (it) {
      var c = E.lqCfg(S, it.sid), q = c.lingq;
      var cur = E.lingqUpRow(it.id, it.lv), nx = D.lingqUp[it.id][it.lv];
      var tag = it.use === 1 ? ' <span class="chip jade">已装备</span>' : '';
      var warn = !c.typeOk ? ' <span class="chip red">属性不匹配</span>' : '';
      html += '<div class="item"><div class="nm ' + gCls(q.grade) + '">' + esc(q.name) + ' ' + elTag(q.type) + ' <span class="chip">' + kindText(q.kind, q.pin) + '</span>' + tag + warn + '</div>' +
        '<div class="meta">等级 ' + it.lv + ' · 战力 ' + (cur ? cur.power : 0) + (nx ? ' → 升级后 ' + nx.power + '（需 ' + nx.need + ' 灵石）' : ' · 已满级') + '<br>' +
        (c.typeOk ? '' : '<span class="red">该灵器属性与自身灵根不匹配，无法装备</span>') + '</div>' +
        '<div class="ops">' +
        '<button class="btn small" data-act="' + (it.use === 1 ? 'lqOff' : 'lqOn') + '" data-id="' + it.sid + '" ' + (it.use === 0 && (!c.typeOk || (S.lq.list.filter(function (x) { return x.use === 1; }).length >= st.lingq_num)) ? 'disabled' : '') + '>' + (it.use === 1 ? '卸 下' : '装 备') + '</button>' +
        (it.use === 1 ? '<button class="btn small primary" data-act="levelLq" data-id="' + it.sid + '" ' + (c.max || !c.can ? 'disabled' : '') + '>' + (c.max ? '已满级' : '升级（' + c.cost.value + ' 灵石）') + '</button>' : '') +
        '</div></div>';
    });
    html += '</div>';
    html += fuseBox(3, '灵器', '把未装备的灵器融合为更高品阶灵器（印记 = 灵器表 mark，每次翻倍）', S.lq.list.filter(function (x) { return x.use === 0; }), function (x) { return D.lingq[x.id]; });
    return html;
  }

  /* 丹药 */
  function renderDyList() {
    var ids = Object.keys(S.dy).map(Number).sort(function (a, b) { return a - b; });
    if (!ids.length) {
      return '<div class="dim small">还没有丹药。先去「采药」获得灵草，再去「炼丹房」炼制。</div>' +
        '<div class="note">丹药类型：修为丹（提升修为）、战力丹（永久提升根基战力）、气运丹（提升气运）、破境丹（突破时服用，+突破成功率）、疗伤丹（治愈外伤）。</div>';
    }
    var html = '<div class="items">';
    ids.forEach(function (id) {
      var c = E.dyCfg(S, id), d = c.dany; if (!d) return;
      var op = '';
      if (d.form === 5) {
        var need = d.id - 45000;
        var can = S.hurtInfo.state > 0 && need >= S.hurtInfo.state;
        op = '<button class="btn small primary" data-act="healDy" data-id="' + id + '" ' + (can ? '' : 'disabled') + '>' + (S.hurtInfo.state <= 0 ? '未受伤' : '疗 伤') + '</button>';
      } else {
        op = '<button class="btn small primary" data-act="useDy" data-id="' + id + '" ' + (c.usable ? '' : 'disabled') + '>服 用</button>';
      }
      html += '<div class="item"><div class="nm ' + gCls(d.grade) + '">' + esc(d.name) + ' <span class="chip">' + ['', '修为丹', '战力丹', '气运丹', '破境丹', '疗伤丹'][d.form] + '</span> <span class="chip gold">×' + c.owned + '</span></div>' +
        '<div class="meta">' + (c.usable || d.form === 5 ? '<span class="jade">' + c.effect + '</span>' : c.msg) + (d.need_state > 1 ? ' · 需境界 ' + esc(D.states[d.need_state - 1].name) : '') + (c.usable && d.form === 1 ? '（已含灵根/宝物/改造加成）' : '') + '</div>' +
        '<div class="ops">' + op + '</div></div>';
    });
    html += '</div>';
    return html;
  }

  function renderOtherBag() {
    var html = '';
    function listBlock(title, arr) { return '<div class="small muted" style="margin:12px 0 6px">' + title + '</div>' + (arr.length ? '<div class="matlist">' + arr.join('') + '</div>' : '<div class="dim small">暂无</div>'); }
    var ly = Object.keys(S.ly).map(function (id) { var o = E.lingyInfo(Number(id)) || {}; return '<div class="mat"><span>' + esc(o.name || id) + '</span><span class="x">战力 +' + (o.power || 0) + '</span><b>×' + S.ly[id].num + '</b></div>'; });
    var yh = S.yh.list.map(function (id) { var o = D.yih[id] || {}; return '<div class="mat e' + o.kind + '"><span>' + esc(o.name || id) + '</span><b>+' + (o.power || 0) + ' 战力</b></div>'; });
    var sq = Object.keys(S.sq).map(function (id) { var o = D.shenq[id] || {}; return '<div class="mat"><span>' + esc(o.name || id) + '</span><span class="x">' + S.sq[id].lv + ' 阶</span></div>'; });
    var bw = Object.keys(S.bw).map(function (id) { var o = D.baow[id] || {}; return '<div class="mat"><span>' + esc(o.name || id) + '</span><span class="x">' + S.bw[id].lv + ' 阶</span><b>重复×' + S.bw[id].num + '</b></div>'; });
    html += listBlock('灵源（消耗品：使用后永久 +战力，灵根匹配有倍率）', ly);
    html += listBlock('异火（拥有即 +战力）', yh);
    html += listBlock('神器（消耗兽核升阶）', sq);
    html += listBlock('宝物（储物戒加成：练功房修为/功法/灵兽/灵器/丹药/月结修为灵石）', bw);
    html += '<div class="note">这些物品在原版来自宗门藏宝阁、秘境、游历、深渊魔窟等未复刻玩法，因此在复刻版中通常为空。</div>';
    return html;
  }

  /* ---------- 破境 ---------- */
  function renderBreak() {
    var info = E.breakInfo(S), b = S.base;
    var html = '<div class="card"><div class="spread"><div><div class="muted small">当前境界</div><div class="big-num">' + esc(info.state.name) + '</div></div>' +
      (info.max ? '<div class="gold">已至最高境界 · 渡劫大圆满</div>' : '<div style="text-align:right"><div class="muted small">下一境界</div><div class="big-num">' + esc(info.next.name) + '</div></div>') + '</div>';
    if (!info.max) {
      html += '<div class="kv">' +
        '<div class="cell"><div class="k">突破所需修为（已含灵根倍率 ' + E.bodyOf(S).state_ratio + '%）</div><div class="v ' + (b.xiuwei >= info.cost ? 'jade' : 'red') + '">' + fmt(info.cost) + '</div></div>' +
        '<div class="cell"><div class="k">当前修为</div><div class="v">' + fmt(b.xiuwei) + '</div></div>' +
        '<div class="cell"><div class="k">基础成功率（境界表 rate）</div><div class="v">' + (info.rate / 100).toFixed(0) + '%</div></div>' +
        '<div class="cell"><div class="k">破境丹加成</div><div class="v">+' + (info.pjAdd / 100).toFixed(1) + '%</div></div>' +
        '<div class="cell"><div class="k">原版固定加成</div><div class="v">+20%</div></div>' +
        (info.modBreak ? '<div class="cell"><div class="k gold">改造 · 破境心得</div><div class="v gold">+' + (info.modBreak / 100).toFixed(0) + '%</div></div>' : '') +
        '<div class="cell"><div class="k">最终成功率</div><div class="v gold">' + (info.totalRate / 100).toFixed(2) + '%</div></div>' +
        '</div>';
      html += '<div class="note">突破会消耗「所需修为」。原版公式：10000×rand &lt; 境界 rate + 破境丹加成 + 2000（固定 20%），成功后境界 +1；失败只消耗修为、无其他惩罚。破境丹每次突破后加成清零。</div>';
      html += '<div class="row" style="margin-top:10px">' +
        '<button class="btn" data-act="usePojing" ' + (info.pillMax > 0 && b.xiuwei >= info.cost ? '' : 'disabled') + '>服用破境丹 ×1（持有 ' + info.pills + ' · 每枚 +' + (info.rateDany / 100) + '%' + (info.rateDany ? '' : '，当前境界无效') + '）</button>' +
        '<button class="btn primary" data-act="doBreak" ' + (b.xiuwei >= info.cost ? '' : 'disabled') + '>尝 试 破 境</button>' +
        (b.xiuwei < info.cost ? '<span class="red small">修为不足，还差 ' + fmt(info.cost - b.xiuwei) + '</span>' : '') + '</div>';
    } else {
      html += '<div class="note jade">你已站在此界之巅。</div>';
    }
    html += '</div>';
    return html;
  }

  /* ---------- 宗门 ---------- */
  function renderSect() {
    var b = S.base, cur = D.zmPos[b.zhiwei - 1], pi = E.promoteInfo(S);
    var html = '<div class="card"><div class="spread"><div><div class="muted small">所属宗门</div><div class="big-num">' + esc(S.zm.zmmz) + '</div></div>' +
      '<div style="text-align:right"><div class="muted small">当前职位（第 ' + cur.level + ' 级宗门 · ID ' + cur.id + '）</div><div class="big-num">' + esc(cur.shenfen) + '</div></div></div>';
    html += '<div class="kv"><div class="cell"><div class="k">月俸</div><div class="v">' + fmt(b.salary + b.cysalary) + ' 灵石</div></div>' +
      '<div class="cell"><div class="k">贡献</div><div class="v">' + fmt(b.devote) + '</div></div>' +
      '<div class="cell"><div class="k">下一职位</div><div class="v">' + (pi.next && !pi.max ? esc(pi.next.shenfen) : '—') + '</div></div>' +
      '<div class="cell"><div class="k">晋升所需贡献</div><div class="v">' + (pi.next && !pi.max ? fmt(pi.next.devote) : '—') + '</div></div></div>';
    if (pi.max) html += '<div class="note">' + esc(pi.msg) + '</div>';
    else {
      html += '<div class="progress"><i style="width:' + Math.min(100, Math.round(b.devote / Math.max(1, pi.need) * 100)) + '%"></i></div>';
      html += '<div class="row" style="margin-top:10px"><button class="btn primary" data-act="promote" ' + (pi.can ? '' : 'disabled') + '>晋升为 ' + esc(pi.next.shenfen) + '</button>' +
        '<span class="small ' + (pi.can ? 'jade' : 'muted') + '">' + (pi.can ? '晋升后扣除 ' + pi.need + ' 贡献，月俸在 ' + pi.next.salary1 + '~' + pi.next.salary2 + ' 灵石间重掷' : '尚差 ' + fmt(pi.need - b.devote) + ' 贡献（可做「宗门任务」获取）') + '</span></div>';
    }
    html += '<div class="note">原版规则：当 zhiwei &lt; 9 且贡献 ≥ 下一职位 devote 时可晋升，晋升后 zhiwei+1、扣除下一职位所需贡献、月俸重掷。因此可晋升到的最高职位为 ID 9（内门长老）；宗主、老祖不可晋升（原版另有职位 5「外门护法」的 xbpm 特殊逻辑，复刻未含）。</div>';
    html += '</div>';

    html += '<div class="card" style="margin-top:14px"><b>宗门职位表（第 1 级宗门）</b><div class="items" style="margin-top:10px">';
    D.zmPos.slice(0, 11).forEach(function (r) {
      var state = r.id < b.zhiwei ? '<span class="chip jade">已任</span>' : r.id === b.zhiwei ? '<span class="chip gold">现任</span>' :
        (r.id <= 9 ? '<span class="chip">需贡献 ' + r.devote + '</span>' : '<span class="chip">不可晋升</span>');
      html += '<div class="item"><div class="nm ' + gCls(r.grade) + '">' + esc(r.shenfen) + ' ' + state + '</div><div class="meta">月俸 ' + r.salary1 + '~' + r.salary2 + ' · 需贡献 ' + r.devote + ' · 职位品阶 ' + r.grade + '</div></div>';
    });
    html += '</div></div>';
    return html;
  }

  /* ---------- 改造 ---------- */
  function renderMod() {
    var m = S.mod;
    var html = '<div class="card"><div class="spread"><div><div class="muted small">改造玩法</div><h2 style="font-size:22px;color:var(--gold2)">悟道</h2></div>' +
      '<label class="ck"><input type="checkbox" data-role="toggleMod" ' + (m.on ? 'checked' : '') + '> 启用改造模式</label></div>';
    html += '<div class="note jade">这是相对原版的<b>改造</b>：原版没有任何外部成长——境界提升只涨数值。改造版加入「悟道点」：每次突破成功 +1 点（开局赠 1 点），可投入四条流派分支，让每一轮重修都有不同的成长路线；同时在创建角色时直接解锁全部 10 种灵根形态（无极灵根）。</div>';
    if (!m.on) html += '<div class="note red">改造模式已关闭：悟道加成全部暂停（已分配点数保留），重新勾选即可恢复。</div>';
    html += '<div class="row" style="margin:12px 0"><span class="muted">可用悟道点</span><b class="big-num" style="font-size:26px">' + m.points + '</b><span class="muted small">（突破成功次数 ' + (S.base.state - 1) + '）</span></div>';
    var keys = ['xiuwei', 'lucky', 'break', 'power'];
    keys.forEach(function (k) {
      var info = E.MOD_INFO[k], lv = m.wd[k], cap = E.MOD_CAPS[k];
      var pips = ''; for (var i = 0; i < cap; i++) pips += '<i class="' + (i < lv ? 'on' : '') + '"></i>';
      html += '<div class="branch"><div><b class="gold">' + info.name + '</b> <span class="chip">' + lv + ' / ' + cap + '</span><div class="small muted">' + info.desc + '</div><div class="pips">' + pips + '</div>' +
        (k === 'power' && lv ? '<div class="small jade">当前生效：最终战力 ×' + (1 + 0.05 * lv).toFixed(2) + '</div>' : '') +
        (k === 'break' && lv ? '<div class="small jade">当前生效：突破成功率 +' + (2 * lv) + '%</div>' : '') +
        (k === 'xiuwei' && lv ? '<div class="small jade">当前生效：练功房/丹药修为 +' + (10 * lv) + '%</div>' : '') +
        (k === 'lucky' && lv ? '<div class="small jade">已直接计入气运 +' + (5 * lv) + '</div>' : '') +
        '</div><button class="btn small primary" data-act="addMod" data-id="' + k + '" ' + (m.on && m.points > 0 && lv < cap ? '' : 'disabled') + '>加 点</button></div>';
    });
    html += '<div class="note">改造设计原则：不删除原版任何规则——关闭改造模式即回到 1:1 原版；开启后原版加成（灵根倍率、破境丹上限、气运阈值、境界 rate 表）全部保留，只做乘法/加法叠加。</div>';
    html += '</div>';
    return html;
  }

  /* ---------- 说明 ---------- */
  function renderHelp() {
    var imp = [1, 2, 3, 4, 5, 6, 8].map(function (f) { return { 1: '藏经阁', 2: '练功房', 3: '地点探索（捕捉/击杀灵兽）', 4: '采药', 5: '炼丹', 6: '炼器', 8: '宗门任务' }[f]; });
    var un = Object.keys(E.UNSUPPORTED).map(function (k) { return E.UNSUPPORTED[k]; });
    return '<div class="card"><h2 style="font-size:20px;color:var(--gold2)">玩法要点（原版规则）</h2>' +
      '<ul class="log" style="margin-top:10px">' +
      '<li><b>时间</b>：每月 30 天，每次行动占用天数；月末结算月俸，未用完天数作废。每月按（宗门等级 × 行动类型）各随机抽 1 个行动进入行动池。</li>' +
      '<li><b>修为与突破</b>：练功房 / 修为丹获得修为；突破消耗修为（已乘灵根 state_ratio%），成功率 = 境界 rate + 破境丹 + 20%；失败无惩罚。</li>' +
      '<li><b>功法</b>：藏经阁获得；只能修炼属性与灵根匹配（或通用）的功法；同名只能修 1 本；上限 = 境界 gong_num 个栏位、灵根 gongfa_lv 层；每层加战力，乘灵根 gongfa_ratio%。0 层未修炼的功法可融合（印记翻倍递进，有概率跳阶）。</li>' +
      '<li><b>灵兽</b>：地点探索遭遇后捕捉（气运加成功率）或击杀取兽核；出战后按属性数量与灵根计算契合度，契合档位再加成；消耗灵石升级。</li>' +
      '<li><b>灵器</b>：铸造坊消耗铸材（可掺兽核）铸造；属性必须匹配灵根才可装备；消耗灵石升级。</li>' +
      '<li><b>丹药</b>：灵草炼丹（失败不消耗），按灵根 dan_type 匹配获得 dany_ratio% 效果；修为丹受 xiuweiRadio=300% 与宝物加成；破境丹只用于突破；疗伤丹治伤。</li>' +
      '<li><b>采药 / 炼丹 / 炼器</b>：采药按境界区间与天数出现 1~4 次灵草；炼丹/炼器把灵草/铸材视作「分数」，按分数消耗换区间的同属性物品，最多 6 种，分数溢出时优先通用/高分属性。</li>' +
      '<li><b>受伤</b>：击杀灵兽失败 10% 致命伤(-70%, 4 月) / 20% 重伤(-50%, 2 月) / 50% 轻伤(-30%, 1 月) / 20% 无伤；一个月后自愈，可用疗伤丹。</li>' +
      '</ul>' +
      '<hr class="sep"><h2 style="font-size:20px;color:var(--gold2)">复刻范围</h2>' +
      '<div class="small muted" style="margin-top:8px">已按原版 1.0.7 数据表与反编译代码 1:1 实现：' + imp.join('、') + '、功法/灵兽/灵器装备与升级与融合、丹药、破境、宗门晋升、月结。数据表共 ' + Object.keys(D).length + ' 组，全部来自原版。</div>' +
      '<div class="note">未复刻（行动页中标注「未复刻」，点击不消耗天数）：' + un.join('、') + '。这些玩法在原版深度依赖 NPC 交情/信件、祈祷事件、独立战斗或商店子系统；复刻版不含 NPC 系统，故也去掉了随机拜访/突发事件。装备栏上限、action 池等都保留原版数值。</div>' +
      '<hr class="sep"><h2 style="font-size:20px;color:var(--gold2)">与原版的差异（故意）</h2>' +
      '<ul class="log" style="margin-top:8px"><li>画风与交互重做（原版为 Cocos 竖屏手游，此地为网页版复刻），文本与数值保持原样。</li>' +
      '<li>广告/看视频选项改成直接勾选「观看视频加成」（原版第 6 月起解锁）。</li>' +
      '<li>改造模式「悟道」为新增玩法，默认开启；取消勾选即纯原版体验。</li></ul>' +
      '</div>';
  }

  /* ================= 弹窗 ================= */
  function renderModal() {
    if (!ui.modal) return '';
    var m = ui.modal, inner = '';
    if (m.kind === 'result') {
      inner = '<h3>' + m.title + '</h3><div class="body">' + m.html + '</div><div class="foot"><button class="btn primary" data-act="closeModal">' + (m.btn || '确 认') + '</button></div>';
    } else if (m.kind === 'month') {
      inner = '<h3>第 ' + m.month + ' 月 · 月结</h3><div class="body">' + (m.lines.length ? '<ul class="log">' + m.lines.map(function (l) { return '<li>' + l + '</li>'; }).join('') + '</ul>' : '<p class="muted">平静的一个月。</p>') +
        '<p class="small muted" style="margin-top:10px">' + (S.mod.on ? '悟道点 ' + S.mod.points + ' · 新的一月行动已刷新。' : '新的一月行动已刷新。') + '</p></div><div class="foot"><button class="btn primary" data-act="closeModal">知道了</button></div>';
    } else if (m.kind === 'setup-liangf') {
      var a = actOf(m.id), max = maxDays(a), d = curDays(a), canVideo = S.base.gameTime >= 6;
      var modXw = S.mod.on && S.mod.wd.xiuwei ? ' · 修炼真意 +' + (10 * S.mod.wd.xiuwei) + '%' : '';
      inner = '<h3>练功房 · 闭关修炼</h3><div class="body"><p class="muted">选择闭关天数（占用本月行动天数）。每次随机抽 1~3 条顺/逆 buff，它们的加权分决定本次修炼的「综合评估」，从而决定修为倍率。剩余行动 ' + S.actInfo.totalDays + ' 天。</p>' +
        '<div class="setrow"><span>修炼天数</span><input type="range" min="1" max="' + max + '" value="' + d + '" data-role="days" data-id="' + a.id + '"><b class="gold" id="daysLabel">' + d + ' 天</b></div>' +
        (canVideo ? '<label class="ck"><input type="checkbox" data-role="video" ' + (ui.video ? 'checked' : '') + '> 观看视频加成 ×3（模拟原版广告双倍；第 6 月起解锁）</label>' : '<div class="dim small">观看视频加成将在第 6 个月解锁</div>') +
        '<div class="note">修为 = 效果值 × 300%（xiuweiRadio）×（1 + 练功房宝物加成' + modXw + '）</div></div>' +
        '<div class="foot"><button class="btn" data-act="closeModal">取消</button><button class="btn primary" data-act="confirmLiangf">开始修炼</button></div>';
    } else if (m.kind === 'setup-explore') {
      var ae = actOf(m.id), maxE = maxDays(ae), dE = curDays(ae);
      var loc = D.locals.filter(function (l) { return l.id === ae.target; })[0] || { name: ae.name, place: '' };
      var nrow = D.localFind[ae.target][dE - 1];
      inner = '<h3>' + esc(ae.name) + '</h3><div class="body"><p class="muted">' + esc(loc.name) + ' · ' + esc(loc.place) + '。探索可能空手而归；遭遇灵兽后可选择捕捉或击杀，击杀失败会受伤。剩余行动 ' + S.actInfo.totalDays + ' 天。</p>' +
        '<div class="setrow"><span>探索天数</span><input type="range" min="1" max="' + maxE + '" value="' + dE + '" data-role="days" data-id="' + ae.id + '"><b class="gold" id="daysLabel">' + dE + ' 天</b></div>' +
        '<div class="note">按当前天数，遭遇灵兽概率（累计）：' + [1, 2, 3, 4].map(function (s) { return ['一', '二', '三', '四'][s - 1] + '品 ' + (nrow.rates[s - 1] / 100).toFixed(0) + '%'; }).join(' · ') + '；灵兽种类池：' + nrow.kind + ' 级</div></div>' +
        '<div class="foot"><button class="btn" data-act="closeModal">取消</button><button class="btn primary" data-act="confirmExplore">出发探索</button></div>';
    } else if (m.kind === 'setup-caiyao') {
      var ac = actOf(m.id), maxC = maxDays(ac), dC = curDays(ac);
      inner = '<h3>采药</h3><div class="body"><p class="muted">分配采药天数，将随机进行 1~4 次采药，每次获得若干灵草（品阶与境界/天数相关）。剩余行动 ' + S.actInfo.totalDays + ' 天。</p>' +
        '<div class="setrow"><span>采药天数</span><input type="range" min="1" max="' + maxC + '" value="' + dC + '" data-role="days" data-id="' + ac.id + '"><b class="gold" id="daysLabel">' + dC + ' 天</b></div></div>' +
        '<div class="foot"><button class="btn" data-act="closeModal">取消</button><button class="btn primary" data-act="confirmCaiyao">开始采药</button></div>';
    } else if (m.kind === 'setup-liandf') {
      var lcIds = Object.keys(S.lc);
      var lcMark = 0; lcIds.forEach(function (id) { lcMark += S.lc[id].num * D.lingc[id].mark; });
      var mode = ui.mode[920] || 0;
      inner = '<h3>炼丹房 · 炼制丹药</h3><div class="body"><p class="muted">耗时 5 天。把背包里的灵草当作「分数」投入丹炉：按所选顺序取用灵草，分数够某个丹方就炼出一枚，最多 6 种；炼成后扣除投入的灵草，分数不足则失败且不消耗。</p>' +
        '<div class="row"><span class="small">当前灵草：' + lcIds.length + ' 种，总分数 ' + lcMark + '</span></div>' +
        '<div class="setrow" style="flex-direction:column;align-items:flex-start;gap:6px">' +
        [[0, '随机取用'], [1, '先耗低分灵草'], [2, '先耗高分灵草']].map(function (o) {
          return '<label class="ck"><input type="radio" name="ldmode" data-role="ldmode" value="' + o[0] + '" ' + (mode === o[0] ? 'checked' : '') + '> ' + o[1] + '</label>';
        }).join('') + '</div>' +
        '<div class="note">可炼丹方由当前境界决定（丹方 liand_state1~2 覆盖当前境界）；丹药属性受灵根匹配影响。</div></div>' +
        '<div class="foot"><button class="btn" data-act="closeModal">取消</button><button class="btn primary" data-act="confirmLiandf">开始炼丹</button></div>';
    } else if (m.kind === 'setup-duanzao') {
      var dzT = ui.dzType || 1;
      var zcIds = Object.keys(S.zc).filter(function (id) { return D.zhuc[id].kind === dzT; });
      var lhIds = Object.keys(S.lh).filter(function (id) { return D.shouhe[id].kind === dzT; });
      var zcMark = 0; zcIds.forEach(function (id) { zcMark += S.zc[id].num * D.zhuc[id].mark; });
      inner = '<h3>铸造坊 · 铸造灵器</h3><div class="body"><p class="muted">耗时 5 天。选择要铸造的灵器等级，消耗对应等级的铸材（可选掺入同等级兽核）；与炼丹同样的「分数」机制，最多 6 件；失败不消耗。</p>' +
        '<div class="setrow"><span>目标等级</span>' + [1, 2, 3].map(function (t) { return '<button class="btn small ' + (dzT === t ? 'primary' : '') + '" data-act="dzType" data-id="' + t + '">' + KIND[t - 1] + '级灵器</button>'; }).join('') + '</div>' +
        '<div class="small">该等级铸材：<b>' + zcIds.length + '</b> 种，总分数 <b>' + zcMark + '</b>；兽核 ' + lhIds.length + ' 种' + (zcIds.length + lhIds.length === 0 ? '（没有可用材料，无法铸造）' : '') + '</div>' +
        '<label class="ck" style="margin-top:8px"><input type="checkbox" data-role="useLh" ' + (ui.useLh ? 'checked' : '') + ' ' + (lhIds.length ? '' : 'disabled') + '> 同时投入该等级兽核作为铸材（会全部消耗，含神器升级用的兽核）</label>' +
        '<div class="note">灵器属性随机（金木水火土通用）；装备需灵根属性匹配，栏位上限 = 境界 lingq_num。</div></div>' +
        '<div class="foot"><button class="btn" data-act="closeModal">取消</button><button class="btn primary" data-act="confirmDuanzao">开始铸造</button></div>';
    } else if (m.kind === 'explore') {
      var r = m.res, sh = r.shou;
      var bz = Math.min(100, (r.catchRate / 100 + E.luckyRate(S, 1) * 100)), js = Math.min(100, (r.killRate / 100 + E.luckyRate(S, 2) * 100));
      inner = '<h3>探索遭遇 · ' + esc(sh.name) + '</h3><div class="body"><div class="story">' + r.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>' +
        '<div class="item" style="margin-top:12px"><div class="nm ' + gCls(sh.grade) + '">' + esc(sh.name) + ' ' + elTag(sh.type) + ' <span class="chip">' + kindText(sh.kind, sh.pin) + '</span></div>' +
        '<div class="meta">1 级战力 ' + D.shouUp[r.shouId][0].power + ' · 你的战力是它的 <b>' + r.powerRatio.toFixed(0) + '%</b><br>捕捉成功率 <b class="jade">' + bz.toFixed(2) + '%</b>（基础 ' + (r.catchRate / 100).toFixed(2) + '% + 气运 ' + (E.luckyRate(S, 1) * 100).toFixed(0) + '%） · 击杀成功率 <b class="gold">' + js.toFixed(2) + '%</b>（基础 ' + (r.killRate / 100).toFixed(2) + '% + 气运 ' + (E.luckyRate(S, 2) * 100).toFixed(0) + '%）</div></div>' +
        '<div class="note">捕捉成功：获得该灵兽（初始 1 级）。击杀成功：有概率挖到兽核。击杀失败：10% 致命伤 / 20% 重伤 / 50% 轻伤 / 20% 无伤。无论结果都会结束本次行动（消耗 ' + r.days + ' 天）。</div></div>' +
        '<div class="foot"><button class="btn primary" data-act="expCatch">捕 捉</button><button class="btn" data-act="expKill">击 杀</button></div>';
    } else if (m.kind === 'renwu') {
      var offer = m.res.offer, remain = S.actInfo.totalDays;
      var used = 0; ui.renwuSel.forEach(function (id) { var o = offer.filter(function (x) { return x.id === id; })[0]; if (o) used += o.days; });
      inner = '<h3>宗门任务 · 挑选处理</h3><div class="body"><p class="muted">本月剩余行动 ' + remain + ' 天。可勾选多项，总耗时不能超过剩余天数。任务成功得全额奖励，失败按说明处理（复刻版不含 NPC 拜访，涉及的按成功处理）。</p>';
      offer.forEach(function (o) {
        var on = ui.renwuSel.indexOf(o.id) >= 0;
        var a1 = o.award1, a2 = o.award2;
        inner += '<div class="opt ' + (on ? 'on' : '') + '" data-act="rwToggle" data-id="' + o.id + '"><input type="checkbox" ' + (on ? 'checked' : '') + ' tabindex="-1"><div class="t"><b>' + esc(o.content) + '</b><div class="small muted">耗时 ' + o.days + ' 天 · 成功率 ' + (100 - o.fail_rate) + '% · 成功：+' + a1[5] + ' 贡献 +' + a1[1] + ' 灵石' + (a2 ? ' · 失败：+' + a2[5] + ' 贡献 +' + a2[1] + ' 灵石' : ' · 失败：无奖励') + '</div></div><span class="chip">' + o.days + ' 天</span></div>';
      });
      inner += '</div><div class="foot"><span class="small muted" style="margin-right:auto">已选 ' + ui.renwuSel.length + ' 项 · 共 ' + used + ' / ' + remain + ' 天</span><button class="btn" data-act="closeModal">取消</button><button class="btn primary" data-act="confirmRenwu" ' + (ui.renwuSel.length && used <= remain ? '' : 'disabled') + '>执行任务</button></div>';
    } else if (m.kind === 'setup') {
      inner = '';
    }
    return '<div class="mask" data-act="maskClose"><div class="modal">' + inner + '</div></div>';
  }

  /* ================= 事件 ================= */
  function onClick(e) {
    var t = e.target.closest('[data-act]');
    if (!t) return;
    var act = t.dataset.act, id = t.dataset.id;
    if (act === 'maskClose') { if (e.target.classList.contains('mask')) { ui.modal = null; render(); } return; }
    if (act === 'actUnsup') { toast('「' + (E.UNSUPPORTED[actOf(Number(id)).form] || '该玩法') + '」在原版依赖 NPC/其他子系统，本次复刻未包含（点击不消耗天数）'); return; }
    switch (act) {
      /* --- create --- */
      case 'pickForm': ui.selForm = Number(id); ui.selPin = 1; render(); return;
      case 'pickPin': ui.selPin = Number(id); render(); return;
      case 'rollCands': ui.cands = E.rollCandidates(E.newState()); ui.chosen = -1; render(); return;
      case 'reroll': ui.cands = E.rollCandidates(E.newState()); ui.chosen = -1; render(); return;
      case 'backToLinggen': ui.cands = null; ui.chosen = -1; render(); return;
      case 'chooseCand': ui.chosen = Number(id); render(); return;
      case 'enterWorld': {
        if (ui.chosen < 0) return toast('请先选择一道命格');
        var body = selectedBody();
        S = E.newState();
        E.confirmCandidate(S, ui.cands[ui.chosen], { linggen: body.id, modOn: ui.createMod });
        ui.screen = 'game'; ui.tab = 'act'; ui.modal = null;
        ui.modal = {
          kind: 'result', title: '踏入仙途', btn: '开 始',
          html: '<p>你以「<b class="gold">' + esc(body.name) + '（' + (PIN[body.pin - 1] || '') + '）</b>」之资，拜入『<b class="gold">' + esc(S.zm.zmmz) + '</b>』，成为一名' + esc(D.zmPos[0].shenfen) + '。</p>' +
            '<p class="muted">每月 30 天，先在「行动」里安排本月：去<b>练功房</b>闭关攒修为，修为够了到「破境」尝试突破；<b>藏经阁</b>每月可寻一本功法。' + (S.mod.on ? '<br>你开启了<b class="gold">改造模式 · 悟道</b>：获得 <b>' + S.mod.points + '</b> 点悟道点，可在「改造 · 悟道」页分配；每次突破成功还会 +1 点。' : '<br>你选择了原版规则体验（可在「改造 · 悟道」页随时开启改造模式）。') + '</p>'
        };
        commit(); return;
      }
      case 'tab': ui.tab = id; ui.modal = null; render(); return;
      case 'reset': if (confirm('确定重修（删除当前存档）？')) { try { localStorage.removeItem(KEY); } catch (err) { } S = null; ui = freshUi(); render(); } return;

      /* --- actions --- */
      case 'actStart': return handleActionStart(Number(id));
      case 'endMonth': return endMonth();
      case 'closeModal': ui.modal = null; render(); return;
      case 'confirmLiangf': return confirmLiangf();
      case 'confirmExplore': return confirmExplore();
      case 'confirmCaiyao': return confirmCaiyao();
      case 'confirmLiandf': return confirmLiandf();
      case 'confirmDuanzao': return confirmDuanzao();
      case 'expCatch': return expResolve('catch');
      case 'expKill': return expResolve('kill');
      case 'rwToggle': {
        var mid = Number(id), i = ui.renwuSel.indexOf(mid);
        if (i >= 0) ui.renwuSel.splice(i, 1); else ui.renwuSel.push(mid);
        render(); return;
      }
      case 'confirmRenwu': return confirmRenwu();
      case 'dzType': ui.dzType = Number(id); render(); return;

      /* --- bag --- */
      case 'bagTab': ui.bagTab = id; render(); return;
      case 'practice': { var r = E.practiceGong(S, Number(id)); if (!r.ok) return toast(r.msg); toast('修炼成功：' + D.gong[r.item.id].name + ' 第 1 层'); commit(); return; }
      case 'levelGong': { var r2 = E.levelGong(S, Number(id)); if (!r2.ok) return toast(r2.msg); toast(D.gong[r2.item.id].name + ' 升至第 ' + r2.item.lv + ' 层'); commit(); return; }
      case 'lsOn': { var r3 = E.equipLs(S, Number(id), true); if (!r3.ok) return toast(r3.msg); commit(); return; }
      case 'lsOff': { E.equipLs(S, Number(id), false); commit(); return; }
      case 'levelLs': { var r4 = E.levelLs(S, Number(id)); if (!r4.ok) return toast(r4.msg); toast(D.shou[r4.item.id].name + ' 升至 ' + r4.item.lv + ' 级'); commit(); return; }
      case 'lqOn': { var r5 = E.equipLq(S, Number(id), true); if (!r5.ok) return toast(r5.msg); commit(); return; }
      case 'lqOff': { E.equipLq(S, Number(id), false); commit(); return; }
      case 'levelLq': { var r6 = E.levelLq(S, Number(id)); if (!r6.ok) return toast(r6.msg); toast(D.lingq[r6.item.id].name + ' 升至 ' + r6.item.lv + ' 级'); commit(); return; }
      case 'useDy': { var r7 = E.useDany(S, Number(id)); if (!r7.ok) return toast(r7.msg); toast(r7.msg); commit(); return; }
      case 'healDy': { var r8 = E.healDany(S, Number(id)); if (!r8.ok) return toast(r8.msg); toast(r8.msg); commit(); return; }
      case 'fusePick': {
        var form = Number(t.dataset.form), sid = Number(id), arr = ui.fuseSel[form];
        var i2 = arr.indexOf(sid); if (i2 >= 0) arr.splice(i2, 1); else arr.push(sid);
        render(); return;
      }
      case 'fuseClear': ui.fuseSel[Number(id)] = []; render(); return;
      case 'fuseGo': return doFuse(Number(id));

      /* --- break / sect / mod --- */
      case 'usePojing': { var r9 = E.usePojing(S, 1); if (!r9.ok) return toast(r9.msg); toast(r9.msg); commit(); return; }
      case 'doBreak': return doBreak();
      case 'promote': { var r10 = E.doPromote(S); if (!r10.ok) return toast(r10.msg); ui.modal = { kind: 'result', title: '宗门晋升', html: '<p>' + esc(r10.msg) + '</p>' }; commit(); return; }
      case 'addMod': { var r11 = E.modAdd(S, id, 1); if (!r11.ok) return toast(r11.msg); toast(r11.msg); commit(); return; }
    }
  }

  function onChange(e) {
    var el = e.target, role = el.dataset ? el.dataset.role : '';
    if (!role) return;
    if (role === 'createMod') { ui.createMod = el.checked; if (!ui.createMod && ui.selForm > 5) { ui.selForm = 1; ui.selPin = 1; } render(); return; }
    if (role === 'days') { ui.days[Number(el.dataset.id)] = Number(el.value); render(); return; }
    if (role === 'video') { ui.video = el.checked; render(); return; }
    if (role === 'ldmode') { ui.mode[920] = Number(el.value); return; }
    if (role === 'useLh') { ui.useLh = el.checked; render(); return; }
    if (role === 'toggleMod') { S.mod.on = el.checked; if (S.mod.on && !S.mod.wuji) S.mod.wuji = true; save(); render(); return; }
  }
  function onInput(e) {
    var el = e.target, role = el.dataset ? el.dataset.role : '';
    if (role === 'days') {
      var lab = document.getElementById('daysLabel');
      if (lab) lab.textContent = el.value + ' 天';
    }
  }
  document.addEventListener('click', onClick);
  document.addEventListener('change', onChange);
  document.addEventListener('input', onInput);

  /* ================= 动作处理 ================= */
  function handleActionStart(id) {
    var a = actOf(id); if (!a) return;
    if (E.UNSUPPORTED[a.form]) return toast('「' + E.UNSUPPORTED[a.form] + '」尚未复刻（点击不消耗天数）');
    if (a.form === 1) {
      var res = E.startAction(S, id);
      if (!res.ok) return toast(res.msg);
      ui.modal = {
        kind: 'result', title: '藏经阁 · 寻得功法',
        html: '<div class="story">' + res.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div>' +
          '<div class="item" style="margin-top:12px"><div class="nm ' + gCls(res.gong.grade) + '">' + esc(res.gong.name) + ' ' + elTag(res.gong.type) + ' <span class="chip">' + kindText(res.gong.kind, res.gong.pin) + '</span></div>' +
          '<div class="meta">品阶 ' + res.gong.grade + ' 级 · 印记 ' + res.gong.mark + ' · ' + (res.match ? '<span class="jade">与你的灵根相合，可修炼（去储物戒→功法）</span>' : '<span class="red">与你的灵根属性不匹配，无法修炼，可用于融合</span>') + '</div></div>'
      };
      commit(); return;
    }
    if (a.form === 2) { ui.modal = { kind: 'setup-liangf', id: id }; render(); return; }
    if (a.form === 3) { ui.modal = { kind: 'setup-explore', id: id }; render(); return; }
    if (a.form === 4) { ui.modal = { kind: 'setup-caiyao', id: id }; render(); return; }
    if (a.form === 5) { ui.modal = { kind: 'setup-liandf', id: id }; render(); return; }
    if (a.form === 6) { ui.modal = { kind: 'setup-duanzao', id: id }; render(); return; }
    if (a.form === 8) {
      var r = E.startAction(S, id); if (!r.ok) return toast(r.msg);
      ui.renwuSel = [];
      var used = 0;
      r.offer.forEach(function (o) { if (used + o.days <= S.actInfo.totalDays) { ui.renwuSel.push(o.id); used += o.days; } });
      ui.modal = { kind: 'renwu', res: r }; render(); return;
    }
    toast('该行动尚未复刻');
  }

  function confirmLiangf() {
    var id = ui.modal.id, a = actOf(id), days = curDays(a);
    var video = !!ui.video && S.base.gameTime >= 6;
    var res = E.startAction(S, id, { days: days, video: video });
    if (!res.ok) return toast(res.msg);
    var h = '<p>本次闭关 <b>' + res.days + ' 天</b>，闭关途中：</p><ul class="log">' +
      res.buffs.map(function (b) { return '<li>' + esc(b.name) + ' ×' + b.num + '（印记 ' + (b.mark >= 0 ? '+' : '') + b.mark + '）</li>'; }).join('') + '</ul>' +
      '<div class="note ' + (res.grade >= 3 ? 'jade' : '') + '">加权总分 <b>' + res.total + '</b> → 综合评估：<b>' + esc(res.desc) + '</b>（' + res.grade + ' 级）</div>' +
      '<p>修为 <b class="gold">+' + fmt(res.rwd * (res.mul > 1 ? 1 : 1)) + '</b>' + (res.mul > 1 ? '（含视频加成 ×' + res.mul + '，共 +' + fmt(res.rwd) + '）' : '') + '</p>';
    ui.modal = { kind: 'result', title: '练功房 · 修炼 ' + res.days + ' 天', html: h };
    commit();
  }

  function confirmExplore() {
    var id = ui.modal.id, a = actOf(id), days = curDays(a);
    var res = E.startAction(S, id, { days: days });
    if (!res.ok) return toast(res.msg);
    if (!res.found) {
      ui.modal = { kind: 'result', title: '探索 · 空手而归', html: '<div class="story">' + res.lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div><p class="muted small" style="margin-top:8px">消耗 ' + res.days + ' 天。</p>' };
      commit(); return;
    }
    ui.modal = { kind: 'explore', res: res };
    commit();
  }

  function expResolve(choice) {
    var r = E.exploreResolve(S, choice);
    if (!r.ok) return toast(r.msg);
    var h = '';
    if (choice === 'catch') {
      h = r.success ? '<p>你出手如电，成功以灵契收服了 <b class="' + gCls(D.shou[r.shouId].grade) + '">【' + esc(D.shou[r.shouId].name) + '】</b>！</p><p class="muted small">它已进入储物戒→灵兽，可出战并消耗灵石升级。</p>'
        : '<p>捕捉失败，<b>' + esc(D.shou[r.shouId].name) + '</b> 挣脱灵契遁走了。</p>';
    } else {
      if (r.success) {
        h = '<p>成功击杀 <b>' + esc(D.shou[r.shouId].name) + '</b>！</p>' + (r.lhId ? '<p>挖到 <b class="gold">【' + esc(r.lh.name) + '】</b> ×1（去储物戒→材料查看）。</p>' : '<p class="muted">可惜什么都没挖到。</p>');
      } else if (r.hurt) {
        var names = ['', '轻伤', '重伤', '致命伤'], pct = ['', 30, 50, 70], days = ['', 1, 2, 4];
        h = '<p class="red">击杀失败！你身受 <b>' + names[r.hurt] + '</b>（战力 -' + pct[r.hurt] + '%，持续 ' + days[r.hurt] + ' 个月）。</p><p class="muted small">可服用疗伤丹立即治愈，或等其自愈。</p>';
      } else h = '<p>击杀失败，但你毫发无伤地脱身了。</p>';
    }
    h += '<p class="muted small">本次探索共消耗 ' + r.days + ' 天。</p>';
    ui.modal = { kind: 'result', title: '探索结果', html: h };
    commit();
  }

  function confirmCaiyao() {
    var id = ui.modal.id, a = actOf(id), days = curDays(a);
    var res = E.startAction(S, id, { days: days });
    if (!res.ok) return toast(res.msg);
    var h = '<div class="story"><p>' + esc(res.text) + '</p></div><div class="matlist" style="margin-top:10px">' +
      res.list.map(function (g) { return '<div class="mat"><span class="e' + g.type + '">' + esc(g.name) + '</span><b>×' + g.num + '</b></div>'; }).join('') + '</div><p class="muted small" style="margin-top:8px">消耗 ' + res.days + ' 天 · 灵草可用于炼丹。</p>';
    ui.modal = { kind: 'result', title: '采药 · ' + res.days + ' 天', html: h };
    commit();
  }

  function confirmLiandf() {
    var id = ui.modal.id, mode = ui.mode[920] || 0;
    var res = E.startAction(S, id, { mode: mode });
    if (!res.ok) {
      ui.modal = { kind: 'result', title: '炼丹失败', html: '<p>' + esc(res.msg || '炼制失败') + '</p><p class="muted small">未消耗行动天数与灵草。</p>' };
      commit(); return;
    }
    var h = '<p>丹炉开，丹香四溢：</p><div class="items" style="margin-top:8px">' +
      res.out.map(function (o) { return '<div class="item"><div class="nm ' + gCls(o.grade) + '">' + esc(o.name) + ' <span class="chip gold">×' + o.num + '</span></div><div class="meta">' + ['', '修为丹', '战力丹', '气运丹', '破境丹', '疗伤丹'][o.form] + ' · 品阶 ' + o.grade + ' 级</div></div>'; }).join('') + '</div>' +
      '<p class="small muted" style="margin-top:8px">消耗灵草：' + res.consumed.map(function (c) { return esc(c.name) + '×' + c.num; }).join('、') + ' · 消耗 ' + res.days + ' 天</p>';
    ui.modal = { kind: 'result', title: '炼丹 · 得丹', html: h };
    commit();
  }

  function confirmDuanzao() {
    var id = ui.modal.id, dzType = ui.dzType || 1;
    var res = E.startAction(S, id, { dzType: dzType, useLh: !!ui.useLh });
    if (!res.ok) {
      ui.modal = { kind: 'result', title: '铸造失败', html: '<p>' + esc(res.msg || '铸造失败') + '</p><p class="muted small">未消耗行动天数与材料。</p>' };
      commit(); return;
    }
    var h = '<p>炉火纯青，铸成：</p><div class="items" style="margin-top:8px">' +
      res.out.map(function (o) { return '<div class="item"><div class="nm ' + gCls(o.kind) + '">' + esc(o.name) + ' ' + elTag(o.type) + ' <span class="chip gold">×' + o.num + '</span></div><div class="meta">' + kindText(o.kind, o.pin) + ' · 去储物戒→灵器装备</div></div>'; }).join('') + '</div>' +
      '<p class="small muted" style="margin-top:8px">消耗 ' + res.days + ' 天 · 全部该等级铸材/兽核已投入。</p>';
    ui.modal = { kind: 'result', title: '铸造 · 得灵器', html: h };
    commit();
  }

  function confirmRenwu() {
    var r = E.renwuResolve(S, ui.renwuSel.slice());
    if (!r.ok) return toast(r.msg);
    var h = '<div class="items">' + r.details.map(function (d) {
      return '<div class="item"><div class="nm">' + (d.success ? '<span class="chip jade">成功</span>' : '<span class="chip red">失败</span>') + ' ' + esc(d.content) + '</div><div class="meta">耗时 ' + d.days + ' 天 · 灵石 +' + d.lingshi + ' · 贡献 +' + d.devote + '</div></div>';
    }).join('') + '</div>';
    ui.modal = { kind: 'result', title: '宗门任务完成', html: h + '<p style="margin-top:10px">共耗时 <b>' + r.total + ' 天</b>：成功 ' + r.okN + ' 项、失败 ' + r.failN + ' 项，获得 <b class="gold">' + r.gx + ' 贡献</b>、<b class="gold">' + r.ls + ' 灵石</b>。</p>' };
    commit();
  }

  function doFuse(form) {
    var res = E.fuse(S, form, ui.fuseSel[form].slice());
    if (!res.ok) return toast(res.msg);
    ui.fuseSel[form] = [];
    var name = res.table[res.newId].name;
    var info = res.table[res.newId];
    var h = '<p>融合成功！总印记 <b>' + res.mark + '</b>' + (res.bonus ? '，触发<b class="gold">额外加成</b>（跳阶）' : '') + '，获得：</p>' +
      '<div class="item" style="margin-top:10px"><div class="nm ' + gCls(info.grade) + '">' + esc(name) + (info.type ? ' ' + elTag(info.type) : '') + ' <span class="chip">' + kindText(res.target.kind, res.target.pin) + '</span></div><div class="meta">印记 ' + info.mark + ' · 品阶 ' + info.grade + ' 级</div></div>';
    ui.modal = { kind: 'result', title: '融合 · ' + ['', '功法', '灵兽', '灵器'][form], html: h };
    commit();
  }

  function doBreak() {
    var res = E.doBreak(S);
    if (!res.ok) return toast(res.msg);
    var h;
    if (res.success) {
      h = '<p>气海翻涌，经脉重塑——<b class="gold">破境成功！</b></p><div class="big-num" style="margin:10px 0">' + esc(res.stateName) + '</div>' +
        '<p class="muted small">消耗修为 ' + fmt(res.cost) + ' · 本次成功率 ' + (res.rate / 100).toFixed(2) + '%</p>' +
        (res.modPoint ? '<div class="note jade">改造 · 悟道：突破成功获得 <b>1 点悟道点</b>（现有 ' + S.mod.points + ' 点），可到「改造 · 悟道」分配。</div>' : '') +
        (res.canPromote ? '<div class="note">宗门贡献已足够，可到「宗门」页晋升职位、提高月俸。</div>' : '');
    } else {
      h = '<p class="red">冲关失败，气机溃散。</p><p>当前境界仍为 <b>' + esc(res.stateName) + '</b>，消耗的修为不予返还。</p><p class="muted small">本次成功率 ' + (res.rate / 100).toFixed(2) + '%，继续积累修为再试吧。</p>';
    }
    ui.modal = { kind: 'result', title: res.success ? '破境成功' : '破境失败', html: h };
    commit();
  }

  function endMonth() {
    if (S.actInfo.totalDays > 0 && !confirm('本月还剩 ' + S.actInfo.totalDays + ' 天行动天数，进入下月后作废。确定结束本月？')) return;
    var prev = S.dialog.splice(0);
    E.nextMonth(S);
    var cur = S.dialog.splice(0);
    ui.modal = { kind: 'month', month: S.base.gameTime - 1, lines: prev.concat(cur).map(dialogLine) };
    commit();
  }

  /* ================= 启动 ================= */
  window.__xxrs = { state: function () { return S; }, ui: ui, render: render }; // 供自动化测试/调试读取
  // 若脚本在 DOMContentLoaded 之后才执行，立即渲染一次
  if (document.readyState !== 'loading') render();
})();
