/* 修仙模拟器复刻 —— 纯逻辑引擎（无 DOM 依赖，可在 Node 中测试）
 * 规则按原版反编译代码 1:1 移植；带 S.mod 的分支是「改造模式」新增内容。
 */
(function (root) {
  'use strict';
  var D = root.GAME_DATA;
  if (!D) throw new Error('GAME_DATA missing: load data.js before engine.js');

  var BODY = {};
  D.bodies.forEach(function (b) { BODY[b.id] = b; });

  var U = {
    rnd: function (a, b) { if (b === undefined) { b = a; a = 1; } return a + Math.floor(Math.random() * (b - a + 1)); },
    pick: function (arr) { return arr[Math.floor(Math.random() * arr.length)]; },
    shuffle: function (arr) { var a = arr.slice(); for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; },
    clone: function (o) { return JSON.parse(JSON.stringify(o)); },
    clamp: function (v, a, b) { return Math.max(a, Math.min(b, v)); }
  };

  function bodyOf(S) { return BODY[S.base.linggen]; }
  function stRow(S) { return D.states[S.base.state - 1]; }
  function zmRow(S, id) { return D.zmPos[id - 1]; }
  function gongUpRow(id, lv) { return D.gongUp[id] && D.gongUp[id][lv - 1]; }
  function shouUpRow(id, lv) { return D.shouUp[id] && D.shouUp[id][lv - 1]; }
  function lingqUpRow(id, lv) { return D.lingqUp[id] && D.lingqUp[id][lv - 1]; }
  function danyInfo(id) { for (var i = 0; i < D.dany.length; i++) if (D.dany[i].id === id) return D.dany[i]; return null; }
  function lingyInfo(id) { for (var i = 0; i < D.lingy.length; i++) if (D.lingy[i].id === id) return D.lingy[i]; return null; }
  function needCost(need) { // data.js 已把 need 解析成数字（值为所需数量）；兼容 "type|value" 字符串
    if (need === 0 || need === '0' || need == null) return null;
    if (typeof need === 'number') return { value: need };
    var p = String(need).split('|').map(Number);
    if (p.length < 2 || !isFinite(p[1])) return { value: p[0] };
    return { type: p[0], value: p[1] };
  }
  function payNeed(S, need) {
    var c = needCost(need);
    if (!c) return true;
    if (c.type === 2) { if (S.base.lingshi < c.value) return false; S.base.lingshi -= c.value; return true; }
    if (c.type === 1) { if (S.base.xiuwei < c.value) return false; S.base.xiuwei -= c.value; return true; }
    return false;
  }

  function newState() {
    return {
      v: 1,
      base: {
        linggen: 0, mz: '', sex: 1, power: 10, lucky: 10, zongming: '', zhiwei: 1, salary: 0,
        xiuwei: 0, state: 1, xianyu: 0, lingshi: 0, xiuweiRadio: 300, revivePoint: 20, reviveTv: 20,
        gameTime: 1, isInit: 0, pjnum: 0, devote: 0, desc: '', pjAdd: 0, zmlv: 1, playCount: 0,
        useDy: 0, photo: 0, bpower: 0, cysalary: 0, xbpm: 0, guideId: 1000
      },
      zm: { zmmz: '', zmid: 1, zmlv: 1, zmRole: [], role: {}, list: [1], obj: {} },
      role: { list: [], obj: {} },
      tfData: null, pendingJw: null,
      xb: { state: 0, role: [], curRole: 0 }, xbjl: { list: [] }, lt: { role: [], idx: 0, first: false }, xd: null,
      bfInfo: { role: 0, state: 0, count: 0 }, pmhInfo: { rwd: [], state: 0, count: 0, isJp: false },
      ylInfo: { role: [], roleCount: 0, refuse: [], rwd: [], state: 0, event: [], days: 0, day: 0, des: [], sexType: 0, pending: null },
      mjInfo: { mjList: [], state: 0, event: [], day: 0, days: 0, idx: 0, power: 0, pk: null, poz: null },
      slInfo: { start: 0, cur: 0, max: 0, rwd: [[], [], [], [], [], []], curId: 0, state: 0, maxlv: 0 },
      cbgInfo: { rwd: [], count: -1, isVideo: false },
      cyInfo: null,
      mkInfo: null,
      jdInfo: { state: 0, type: 0, days: 0, event: {} },
      gf: { list: [], first: false, power: 0 },
      ls: { list: [], power: 0, point: 0, add: 0 },
      lq: { list: [], power: 0 },
      yh: { list: [], power: 0 },
      sq: {}, bw: {}, ly: {}, lc: {}, zc: {}, lh: {}, dy: {},
      radio: [0, 0, 0, 0, 0, 0, 0, 0],
      seq: 0,
      actInfo: { totalDays: 30, actList: [], useList: [], nextAct: null, pending: null },
      hurtInfo: { state: 0, rate: 0, day: 0 },
      dialog: [],
      mod: { on: true, points: 0, wd: { xiuwei: 0, lucky: 0, break: 0, power: 0 }, wuji: false }
    };
  }

  /* ---------------- 角色创建 ---------------- */
  function rollCandidates(S, n) {
    n = n || 3;
    var out = [];
    var sexes = [1, 2, U.rnd(1, 2)];
    sexes = U.shuffle(sexes).slice(0, n);
    for (var i = 0; i < n; i++) {
      var sex = sexes[i];
      var names = D.mz[sex]; var nm = U.pick(names);
      var sf = U.pick(D.shenfen.filter(function (r) { return r.xb === sex; }));
      var pow = U.rnd(sf.power1, sf.power2), luck = U.rnd(sf.lucky1, sf.lucky2);
      var sect = U.pick(D.zmmz);
      var row1 = D.zmPos[0];
      out.push({
        sex: sex, mz: nm[0] + nm[1], shenfenId: sf.id, shenfenDesc: sf.des,
        power: pow, lucky: luck, sect: sect[0] + sect[1], photo: U.pick(D.photos[sex]),
        zhiwei: 1, salary: U.rnd(row1.salary1, row1.salary2)
      });
    }
    return out;
  }

  function confirmCandidate(S, cand, opts) {
    S.base.linggen = opts.linggen;
    S.base.sex = cand.sex; S.base.mz = cand.mz; S.base.zongming = cand.sect;
    S.base.power = cand.power; S.base.lucky = cand.lucky; S.base.desc = cand.shenfenDesc;
    S.base.photo = cand.photo; S.base.zhiwei = cand.zhiwei; S.base.salary = cand.salary;
    S.base.isInit = 1; S.base.gameTime = 1; S.base.state = 1; S.base.xiuwei = 0; S.base.lingshi = 0;
    S.base.xiuweiRadio = 300; S.base.pjAdd = 0; S.base.devote = 0; S.base.pjnum = 0;
    S.zm.zmmz = cand.sect; S.zm.zmid = 1; S.zm.zmlv = 1;
    S.zm.zmRole = zmRoleCounts(1); S.zm.role = {}; S.zm.list = [1];
    S.zm.obj = {}; S.zm.obj[1] = { zmmz: cand.sect, zmid: 1, zmlv: 1, zmRole: S.zm.zmRole, role: {} };
    S.role = { list: [], obj: {} }; S.tfData = null; S.pendingJw = null;
    S.gf.first = false;
    S.mod.on = opts.modOn !== false;
    S.mod.points = S.mod.on ? 1 : 0;
    S.mod.wd = { xiuwei: 0, lucky: 0, break: 0, power: 0 };
    S.mod.wuji = S.mod.on; // 改造特权：无极灵根，可直接选择全部 10 种灵根形态
    recalc(S);
    rollActions(S);
    return S;
  }

  /* ---------------- 数值重算 ---------------- */
  function recalc(S) {
    var b = bodyOf(S);
    var radio = [0, 0, 0, 0, 0, 0, 0, 0];
    for (var id in S.bw) {
      var t = S.bw[id]; var up = D.baowUp[id]; if (!up || !up[t.lv - 1]) continue;
      radio[D.baow[id].type - 1] += up[t.lv - 1].value;
    }
    S.radio = radio;

    var gp = 0;
    S.gf.list.forEach(function (g) { if (g.use === 1) { var r = gongUpRow(g.id, g.lv); if (r) gp += r.power; } });
    S.gf.power = Math.floor(gp * b.gongfa_ratio / 100);

    var sp = 0, counts = [0, 0, 0, 0, 0, 0];
    S.ls.list.forEach(function (t) { if (t.use === 1) { var r = shouUpRow(t.id, t.lv); if (r) sp += r.power; counts[D.shou[t.id].type]++; } });
    var rows = D.shouFit[S.base.linggen] || [];
    var best = {}, k;
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], ok = true;
      for (var d = 1; d <= 5; d++) { if (counts[d] < r[d]) { ok = false; break; } }
      if (ok && (!best[r[0]] || r[6] > best[r[0]])) best[r[0]] = r[6];
    }
    var point = 0; for (k in best) point += best[k];
    var add = 0;
    for (var j = 0; j < D.shouFitAdd.length; j++) {
      var fa = D.shouFitAdd[j];
      if (point >= fa[0] && point <= fa[1]) { add = fa[2]; break; }
    }
    S.ls.point = point; S.ls.add = add;
    S.ls.power = Math.floor(sp * (1 + add / 100));

    var qp = 0;
    S.lq.list.forEach(function (t) { if (t.use === 1) { var r = lingqUpRow(t.id, t.lv); if (r) qp += r.power; } });
    S.lq.power = qp;

    var yp = 0;
    S.yh.list.forEach(function (yid) { var y = D.yih[yid]; if (y) yp += y.power; });
    S.yh.power = yp;

    var sqp = 0;
    for (var sid in S.sq) { var up2 = D.shenqUp[sid]; var lv = S.sq[sid].lv; if (up2 && up2[lv - 1]) sqp += up2[lv - 1].power; }
    S.sq.power = sqp;
    return S;
  }

  function power(S) {
    var st = S.base.state, i, sum = 0;
    for (i = 0; i < st; i++) sum += D.states[i].power;
    var r = S.radio || [0, 0, 0, 0, 0, 0, 0, 0];
    var total = sum + S.base.power
      + Math.floor(S.gf.power * (1 + r[1] / 100))
      + Math.floor(S.ls.power * (1 + r[2] / 100))
      + Math.floor(S.lq.power * (1 + r[3] / 100))
      + Math.floor(S.yh.power) + Math.floor(S.sq.power);
    if (S.hurtInfo.state > 0) total = Math.floor(total * [0.7, 0.5, 0.3][S.hurtInfo.state - 1]);
    if (S.mod.on && S.mod.wd.power > 0) total = Math.floor(total * (1 + 0.05 * S.mod.wd.power));
    return total;
  }

  function luckyRate(S, type) {
    // D.lucky 在拍卖会一轮改为对象行 {lucky1,lucky2,rate}；兼容旧数组行，避免概率变 NaN
    var rows = D.lucky[type] || [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i], a = r.lucky1 != null ? r.lucky1 : r[0], b = r.lucky2 != null ? r.lucky2 : r[1], rt = r.rate != null ? r.rate : r[2];
      if (S.base.lucky >= a && S.base.lucky <= b) return rt / 100;
    }
    return 0;
  }

  /* ---------------- 月循环 / 行动池 ---------------- */
  function rollActions(S) {
    var b = S.base, ai = S.actInfo;
    ai.useList = []; ai.pending = null; ai.totalDays = 30;
    S.xd = xdBlank(); // 原版：新月份重置仙道大会进度（initXdInfo）
    S.bfInfo = { role: 0, state: 0, count: 0 }; // 原版：新月份重置拜访状态（dealActInfo）
    S.pmhInfo = { rwd: [], state: 0, count: 0, isJp: false }; // 原版：新月份重置拍卖会（initPmhInfo）
    S.ylInfo = ylBlank(); // 原版：新月份重置游历（initYlInfo）
    S.mjInfo = mjBlank(); // 原版：新月份重置秘境（initMjInfo）
    S.slInfo = slResetMonth(S); // 原版：新月份重置宗门试炼（initSlInfo，保留 maxlv）
    S.cbgInfo = { rwd: [], count: -1, isVideo: false }; // 原版：新月份重置藏宝阁（cbgInfo.count = -1）
    S.cyInfo = null;
    S.mkInfo = mkBlank();
    var picked = [], locked = null;
    for (var l = 0; l <= b.zmlv; l++) {
      var rows = D.actions.filter(function (a) { return a.zm_level === l; });
      var byForm = {}, f;
      for (var i = 0; i < rows.length; i++) {
        var a = rows[i];
        if (a.open_m1 < b.gameTime && (a.open_m2 === 999999 || a.open_m2 > b.gameTime)) {
          if (a.cd_m > 1 && (b.gameTime - 1 - a.open_m1) % a.cd_m !== 0) continue;
          (byForm[a.form] = byForm[a.form] || []).push(a);
        } else if (a.open_m2 > b.gameTime) {
          if (!locked || a.open_m1 < locked.open_m1) locked = a;
        }
      }
      for (f in byForm) {
        var pa = U.pick(byForm[f]);
        // 原版：抽中 form 12（擂台战）时触发 getLtRole 生成本月挑战者，没人应战则不放入行动池
        if (pa.form === 12) { ltGetRole(S); if (!S.lt || !S.lt.role.length) continue; }
        picked.push(pa);
      }
    }
    picked.sort(function (x, y) { return x.order - y.order; });
    ai.actList = picked.map(function (a) { return a.id; });
    ai.actions = picked;
    ai.nextAct = locked ? { id: locked.id, name: locked.name, months: locked.open_m1 + 1 - b.gameTime } : null;
    return ai;
  }

  function pushDialog(S, o) { S.dialog.push(o); if (S.dialog.length > 60) S.dialog.shift(); }

  function endAct(S, days, removeIf) {
    var ai = S.actInfo;
    ai.totalDays -= days;
    ai.pending = null;
    var cur = ai.curAction;
    if (cur && cur.only_m === 1 && removeIf !== false) ai.actList = ai.actList.filter(function (id) { return id !== cur.id; });
    // 原版：行动结束有 100*rand < action.rate 概率触发一次「行动事件」（与修士交往，改变交情）
    if (cur && cur.rate && (S.base.guideId || 1000) >= 1000 && 100 * Math.random() < cur.rate) {
      var jw = dealEvent(S, cur.form);
      if (jw) S.pendingJw = { roleId: jw.roleId, text: jw.text };
    }
    ai.curAction = null;
    ai.justEnded = true;
  }

  function nextMonth(S) {
    var b = S.base;
    b.gameTime++;
    S.actInfo.actList = []; S.actInfo.useList = []; S.actInfo.pending = null; S.actInfo.curAction = null;
    recalc(S);
    var salary = b.salary + b.cysalary;
    b.lingshi += salary;
    pushDialog(S, { key: 100, val: salary });
    var xw = Math.floor(100 * (S.radio[6] / 100));
    var ls = Math.floor(100 * (S.radio[7] / 100));
    if (xw > 0) b.xiuwei += xw;
    if (ls > 0) b.lingshi += ls;
    if (xw > 0 || ls > 0) pushDialog(S, { key: 201, xiuwei: xw, lingshi: ls });
    if (S.hurtInfo.state > 0) { S.hurtInfo.day--; if (S.hurtInfo.day <= 0) { S.hurtInfo.state = 0; S.hurtInfo.rate = 0; S.hurtInfo.day = 0; } }
    // 原版：每月 100*rand < ht.tf.rate(20) 触发一封「突发事件」书信（次月主界面闪烁，点开可回信）
    if ((S.base.guideId || 1000) >= 1000 && 100 * Math.random() < 20) { S.tfData = dealTufa(S); } else S.tfData = null;
    rollActions(S);
    return S;
  }

  /* ---------------- NPC / 交情 / 随机事件 / 月事件（MData + MHall.dealEvent/dealJw/dealTufa） ---------------- */
  var ZMPOS_TXT = ['杂役弟子', '外门弟子', '内门弟子', '亲传弟子', '荣耀弟子', '外门护法', '外门长老', '内门护法', '内门长老', '宗主', '老祖'];
  function zmRoleCounts(zmlv) {
    return D.zmPos.filter(function (r) { return r.level === zmlv; }).map(function (r) { return U.rnd(r.num1, r.num2); });
  }
  function zmPosRow(zmlv, pos) { return D.zmPos[(zmlv - 1) * 11 + (pos - 1)]; }
  function getMzName(sex) { var n = U.pick(D.mz[sex] || D.mz[1]); return n[0] + n[1]; }
  function getPhotoId(sex, lv) {
    // 原版 getPhoto(sex, lv)：lv=1 时 sex1 随机 301..310/321..323 中 use=1；lv=2 时取 sex_2（留作社交大头像，目前与 lv1 同源）
    return U.pick(D.photos[sex] || D.photos[1]);
  }
  function setZmData(S, zmlv, name) {
    var zm = { zmmz: name || (function () { var n = U.pick(D.zmmz); return n[0] + n[1]; })(), zmid: S.zm.list.length + 1, zmlv: zmlv, zmRole: zmRoleCounts(zmlv), role: {} };
    S.zm.list.push(zm.zmid); S.zm.obj[zm.zmid] = zm; return zm;
  }
  function setZmRole(S, zmid, roleId, pos, add) {
    var zm = S.zm.obj[zmid]; if (!zm) return false;
    var arr = zm.role[pos] || (zm.role[pos] = []);
    var cap = zm.zmRole[pos - 1]; if (cap == null) cap = 1;
    if (arr.length >= cap) return false;
    if (arr.indexOf(roleId) >= 0) return false;
    if (add !== false) arr.push(roleId);
    return true;
  }
  function initNewRole(S, zmlv, pos, zmid, save) {
    zmlv = zmlv || 1; pos = pos || 1; if (zmid === undefined) zmid = null;
    var id = S.role.list.length + 1;
    while (S.role.obj[id]) id++;
    var sex = U.rnd(1, 2);
    var photo = getPhotoId(sex, (pos <= 6 || pos === 8) ? 2 : 1);
    var posRow = zmPosRow(zmlv, pos) || zmPosRow(1, 1);
    var role = {
      id: id, sex: sex, mz: getMzName(sex), state: U.rnd(posRow.state1, posRow.state2), power: U.rnd(posRow.power1, posRow.power2),
      lucky: U.rnd(posRow.lucky1, posRow.lucky2), linggen: U.pick(D.bodies).id, jq: 0, zmpos: pos, jw: [], photo: photo, first: false, jb: 0, die: 0
    };
    if (zmid != null) {
      var zm0 = S.zm.obj[zmid]; if (!zm0) return null;
      if (!setZmRole(S, zm0.zmid, id, pos, save !== false)) return null;
      role.zmid = zm0.zmid;
    } else {
      var zm = setZmData(S, zmlv); role.zmid = zm.zmid;
      setZmRole(S, zm.zmid, id, pos, save !== false);
    }
    if (save === false) return role;
    S.role.list.push(id); S.role.obj[id] = role; return id;
  }
  function setRoleProp(S, roleId, prop, v) {
    var r = S.role.obj[roleId]; if (!r) return;
    if (Array.isArray(r[prop])) { r[prop].push(v); return; }
    if (prop === 'jq') { v = Math.max(-999, Math.min(999, v)); }
    if (prop === 'power' && v < 0) v = 0;
    r[prop] = v;
  }
  function roleJqName(jq) {
    for (var i = 0; i < D.jiaoq.length; i++) if (D.jiaoq[i].jiaoq1 <= jq && D.jiaoq[i].jiaoq2 >= jq) return D.jiaoq[i];
    return D.jiaoq[0];
  }
  function dealJwSex(tpl, sex) { return String(tpl).replace(/q%/g, sex === 1 ? '他' : '她'); }
  function fmtArgs(tpl, args) { // 原版 String.prototype.format：按 % 顺序位置替换（每个 % 吃掉前一个字符）
    var parts = String(tpl).split('%'), out = '';
    for (var t = 0; t < parts.length - 1; t++) { if (args[t] != null) out += parts[t].slice(0, -1) + args[t]; else out += parts[t] + '%'; }
    return out + parts[parts.length - 1];
  }
  function jwDeltaStr(d) { return d > 0 ? '+' + d : String(d); }
  function jwContent(t, dl, sex) { // 简短版（存入角色 jw 历史）
    var tpl = dealJwSex(t.jiaow_content, sex);
    return fmtArgs(tpl, [jwDeltaStr(dl)]);
  }
  function jwContent2(S, t, role, dl) { // 详细版（弹窗显示：含宗门、职位、名字）
    var k = dealJwSex(t.jiaow_content1, role.sex);
    var zm = S.zm.obj[role.zmid] || { zmmz: '散修', zmlv: 1 };
    var posRow = zmPosRow(zm.zmlv || 1, role.zmpos) || D.zmPos[0];
    var posStr = itemStrCls(ZMPOS_TXT[role.zmpos - 1] || '', posRow.grade);
    var dlStr = jwDeltaStr(dl);
    if (k.indexOf('y%') >= 0) return fmtArgs(k, [zm.zmmz, posStr, role.mz, dlStr]);
    return fmtArgs(k, [posStr, role.mz, dlStr]);
  }
  function checkJq(least, jq) { // least = [type, value]; type 1: jq >= v; type 2: jq <= v
    return least[0] === 1 ? jq >= least[1] : jq <= least[1];
  }
  // 处理一条事件表（action_event / tfsj 通用）：创建或抽取角色 → 改交情 → 写 jw 历史 → 返回 {roleId, text(详细), text1(简短)}
  function jwApplyRow(S, t) {
    var a = null;
    if (t.is_appear == 0) {
      var n, r;
      if (t.is_zm == 0) { n = U.rnd(t.shenfen_lv1, t.shenfen_lv2); r = U.clamp((S.zm.zmlv || 1) + U.rnd(-1, 2), 1, 9); a = initNewRole(S, r, n); }
      else if (t.is_zm == 1) { n = U.rnd(t.shenfen_lv1, t.shenfen_lv2); a = initNewRole(S, S.zm.zmlv || 1, n, S.zm.zmid); }
      else if (t.is_zm == 9 && S.zm.list.length > 1) { n = U.rnd(t.shenfen_lv1, t.shenfen_lv2); r = S.zm.list[U.rnd(1, S.zm.list.length - 1)]; a = initNewRole(S, S.zm.obj[r].zmlv || 1, n, r); }
    } else {
      var least = String(t.least_jq).split('|').map(Number);
      var cands = S.role.list.filter(function (id) {
        var d = S.role.obj[id]; if (!d || d.die) return false;
        if (t.is_zm == 1) return d.zmid === S.zm.zmid && checkJq(least, d.jq);
        if (t.is_zm == 9) return S.zm.list.length > 1 && d.zmid !== S.zm.zmid && checkJq(least, d.jq);
        return false;
      });
      if (cands.length) a = U.pick(cands);
    }
    if (!a) return null;
    var role = S.role.obj[a];
    var aw = String(t.award).split('|').map(Number); // [6, jqDelta, ...]
    var dl = aw[1] || 0;
    setRoleProp(S, a, 'jq', (role.jq || 0) + dl);
    var text1 = jwContent(t, dl, role.sex);
    var text2 = jwContent2(S, t, role, dl);
    setRoleProp(S, a, 'jw', text1);
    return { roleId: a, delta: dl, text: text2, text1: text1 };
  }
  function dealEvent(S, form) {
    var list = D.actionEvent[form]; if (!list) return null;
    var cands = list.filter(function (o) { return o.shenfen_lv == S.base.zhiwei; });
    if (!cands.length) return null;
    return jwApplyRow(S, U.pick(cands));
  }
  function dealTufa(S) {
    var list = D.tfsj[S.base.zhiwei] || D.tfsj[1] || []; if (!list.length) return null;
    var row = U.pick(list);
    var jw = jwApplyRow(S, row);
    if (!jw) return null;
    return { roleId: jw.roleId, table: { id: row.id, content: row.content }, delta: jw.delta, text: jw.text };
  }
  // 玩家在 WTufa 回信选择：应用交情变化/奖励/结果文本
  function applyTufaChoice(S, choice) {
    var tf = S.tfData; if (!tf) return null;
    var role = S.role.obj[tf.roleId]; if (!role) return null;
    var opts = D.tfsjXz[tf.table.id] || [];
    var xz = opts.filter(function (x) { return x.choice === choice; })[0]; if (!xz) return null;
    var aw = String(xz.award).split('|'); var dl = Number(aw[1]) || 0;
    role.jq = Math.max(-999, Math.min(999, (role.jq || 0) + dl));
    var text = fmtArgs(fmtArgs(dealJwSex(xz.result, role.sex), [jwDeltaStr(dl), xz.award1 !== 0 ? '' : '']), [jwDeltaStr(dl)]); // 结果文本（含 k%）
    var textResult = (function () { var s0 = dealJwSex(xz.result, role.sex); return fmtArgs(s0, [jwDeltaStr(dl)]); })();
    // 原版 dealEventContent(s.result, o, delta): 替换 y%/z%/x%/k% 后 dealJwSex
    var full = eventContent(S, xz.result, role, dl);
    var reward = null, rewardText = '';
    if (String(xz.award1) !== '0' && xz.award1 != null) {
      var parts = String(xz.award1).split('|').map(Number);
      var type = parts[0];
      if (type === 2 || type === 1 || type === 3) {
        var val = parts[1]; rewardText = (type === 1 ? '修为' : type === 2 ? '灵石' : '仙缘') + val;
        if (type === 1) S.base.xiuwei += val; else if (type === 2) S.base.lingshi += val; else S.base.xianyu += val;
      } else if (type === 12 || type === 13) {
        var pool = (type === 12 ? D.lingcPool : D.zhucPool)[parts[1] + '_' + parts[2]];
        var rid = U.pick(pool);
        var o = (type === 12 ? D.lingc : D.zhuc)[rid];
        addCl(S, type === 12 ? 'lc' : 'zc', rid, 1);
        rewardText = itemStrCls(o.name, o.grade) + 'x1';
      }
    }
    if (rewardText) full = full + '，获得' + rewardText;
    // 简短版写入角色 jw 历史
    var shortText = eventContent(S, xz.jiaow_content, role, dl);
    role.jw = role.jw || []; role.jw.push(shortText);
    return { text: full };
  }
  function itemStrCls(name, grade) {
    var cols = ['#000000', '#303030', '#36A800', '#2651AC', '#AC108D', '#DF8703', '#BE423D'];
    return '<color=' + cols[Math.max(0, Math.min(6, grade | 0))] + '>' + name + '</color>';
  }
  // 原版 dealEventContent：替换 y%(宗门名) z%(职位) x%(名字) q%(他/她) k%(交情变化)
  function eventContent(S, tpl, role, dl) {
    var d = String(tpl);
    var zm = S.zm.obj[role.zmid] || { zmmz: '散修', zmlv: 1 };
    if (d.indexOf('y%') >= 0) d = d.replace('y%', zm.zmmz);
    if (d.indexOf('z%') >= 0) d = d.replace('z%', ZMPOS_TXT[role.zmpos - 1] || '');
    if (d.indexOf('x%') >= 0) d = d.replace('x%', role.mz);
    d = dealJwSex(d, role.sex);
    if (dl && d.indexOf('k%') >= 0) d = d.replace('k%', jwDeltaStr(dl));
    return d;
  }

  /* ---------------- 通用掉落 ---------------- */
  function addGong(S, id) {
    var it = { sid: ++S.seq, id: id, lv: 0, use: 0 };
    S.gf.list.push(it); return it;
  }
  function addLs(S, id) {
    var it = { sid: ++S.seq, id: id, lv: 1, use: 0 };
    S.ls.list.push(it); return it;
  }
  function addLq(S, id) {
    var it = { sid: ++S.seq, id: id, lv: 1, use: 0 };
    S.lq.list.push(it); return it;
  }
  function addCl(S, kind, id, num) {
    var bag = S[kind]; if (!bag[id]) bag[id] = { id: id, num: 0 };
    bag[id].num += num; return bag[id];
  }
  function addDy(S, id, num) {
    if (!S.dy[id]) S.dy[id] = { id: id, num: 0 };
    S.dy[id].num += num; return S.dy[id];
  }
  function redCl(S, kind, list) {
    var bag = S[kind];
    list.forEach(function (it) { if (bag[it.id]) { bag[it.id].num -= it.num; if (bag[it.id].num <= 0) delete bag[it.id]; } });
  }

  function drawGongId(S, kind, pin) {
    var pool = D.gongPool[kind + '_' + pin] || [];
    if (!S.gf.first) {
      S.gf.first = true;
      var body = bodyOf(S);
      pool = pool.filter(function (id) { return body.type.indexOf(D.gong[id].type) >= 0; });
    }
    return U.pick(pool);
  }

  /* ---------------- 1 藏经阁 ---------------- */
  function doCangjg(S, a) {
    var st = S.base.state, rows = null, k;
    for (k in D.cangjg) {
      var p = k.split('_').map(Number);
      if (st >= p[0] && st <= p[1]) { rows = D.cangjg[k]; break; }
    }
    if (!rows) return { ok: false, msg: '藏经阁无可用层数' };
    var o = U.rnd(1, rows.maxRate);
    var row = rows.list.filter(function (r) { return o >= r.rate1 && o <= r.rate2; })[0] || rows.list[rows.list.length - 1];
    var gid = drawGongId(S, row.award[1], row.award[2]);
    var item = addGong(S, gid);
    var g = D.gong[gid];
    var body = bodyOf(S);
    pushDialog(S, { key: 11, name: g.name });
    endAct(S, a.days);
    return { ok: true, kind: 'cangjg', days: a.days, lines: row.des, gongId: gid, gong: g, item: item, match: body.type.indexOf(g.type) >= 0 };
  }

  /* ---------------- 2 练功房 ---------------- */
  function doLiangf(S, a, days, opts) {
    opts = opts || {};
    if (!(days >= 1 && days <= S.actInfo.totalDays)) return { ok: false, msg: '天数不合法' };
    var buffs = D.liangfBuff[days]; if (!buffs) return { ok: false, msg: '天数不合法' };
    var k = U.rnd(1, 3);
    var chosen = U.shuffle(buffs).slice(0, k);
    var i = 0, picked = [];
    chosen.forEach(function (b) { var n = U.rnd(b[1], b[2]); i += b[3] * n; picked.push({ name: b[0], mark: b[3], num: n }); });
    var effs = D.liangfEffect[S.base.state + '_' + days];
    var eff = effs.filter(function (e) { return i >= e[0] && i <= e[1]; })[0] || effs[effs.length - 1];
    var base = eff[2] * S.base.xiuweiRadio / 100;
    var rwd = Math.floor(base * (1 + S.radio[0] / 100));
    if (S.mod.on && S.mod.wd.xiuwei > 0) rwd = Math.floor(rwd * (1 + 0.10 * S.mod.wd.xiuwei));
    var mul = 1;
    if (opts.video && S.base.gameTime >= 6) { mul = 3; rwd = rwd * mul; }
    S.base.xiuwei += rwd;
    pushDialog(S, { key: 1, days: days, val: rwd });
    endAct(S, days);
    return { ok: true, kind: 'liangf', days: days, buffs: picked, total: i, desc: eff[3], grade: eff[4], effXiuwei: eff[2], rwd: rwd, mul: mul };
  }

  /* ---------------- 3 地点探索 ---------------- */
  function exploreStart(S, a, days) {
    if (!(days >= 1 && days <= S.actInfo.totalDays)) return { ok: false, msg: '天数不合法' };
    var rows = D.localFind[a.target]; if (!rows || !rows[days - 1]) return { ok: false, msg: '地点数据缺失' };
    var n = rows[days - 1];
    var local = D.locals.filter(function (l) { return l.id === a.target; })[0];
    var r = Math.random() * 10000, pin = 0;
    for (var s = 4; s >= 1; s--) if (r <= n.rates[s - 1]) { pin = s; break; }
    if (!pin) {
      S.actInfo.curAction = a;
      endAct(S, days);
      return { ok: true, found: false, kind: 'explore', days: days, local: local, lines: n.des2, actionId: a.id };
    }
    var sid = U.pick(D.shouPool[n.kind + '_' + pin]);
    var sh = D.shou[sid];
    var p = power(S) / D.shouUp[sid][0].power * 100;
    function pk(w) { var row = (D.shouPk[w + '_' + n.kind + '_' + pin] || []).filter(function (x) { return p >= x.multiple1 && p <= x.multiple2; })[0]; return row ? row.rate : 0; }
    var enc = {
      found: true, days: days, local: local, lines: n.des1, shouId: sid, shou: sh, powerRatio: p,
      catchRate: pk(1), killRate: pk(2), kind: n.kind, pin: pin
    };
    S.actInfo.pending = { actionId: a.id, enc: enc };
    return Object.assign({ ok: true, kind: 'explore', actionId: a.id }, enc);
  }

  function exploreResolve(S, choice) {
    var pend = S.actInfo.pending; if (!pend) return { ok: false, msg: '没有待处理的探索' };
    var enc = pend.enc, a = D.actions.filter(function (x) { return x.id === pend.actionId; })[0] || { id: pend.actionId };
    var res = { ok: true, kind: 'explore-result', choice: choice, days: enc.days, shouId: enc.shouId, shou: enc.shou };
    if (choice === 'skip') {
      // 无视：不捕捉也不击杀，直接结束行动
      S.actInfo.curAction = a; endAct(S, enc.days); recalc(S); return res;
    }
    if (choice === 'catch') {
      var okc = Math.random() < enc.catchRate / 10000 + luckyRate(S, 1);
      res.success = okc;
      if (okc) { res.item = addLs(S, enc.shouId); }
    } else if (choice === 'kill') {
      var okk = Math.random() < enc.killRate / 10000 + luckyRate(S, 2);
      res.success = okk;
      if (okk) {
        var aw = enc.shou.award; // [4, fallback, shouheId, pct]
        if (100 * Math.random() < aw[3]) { addCl(S, 'lh', aw[2], 1); res.lhId = aw[2]; res.lh = D.shouhe[aw[2]]; }
      } else {
        var rr = Math.random(), e = 0;
        if (rr < 0.1) e = 3; else if (rr < 0.3) e = 2; else if (rr > 0.8) e = 1;
        if (e > 0) { S.hurtInfo.state = e; S.hurtInfo.day = [1, 2, 4][e - 1]; S.hurtInfo.rate = [0.3, 0.5, 0.7][e - 1]; res.hurt = e; }
      }
    }
    S.actInfo.curAction = a;
    endAct(S, enc.days);
    recalc(S);
    return res;
  }

  /* ---------------- 4 采药 ---------------- */
  function doCaiyao(S, a, days) {
    if (!(days >= 1 && days <= S.actInfo.totalDays)) return { ok: false, msg: '天数不合法' };
    var st = S.base.state;
    var r = U.rnd(1, 10000);
    var row = D.caiy.filter(function (c) { return st >= c.state1 && st <= c.state2 && r >= c.rate1 && r <= c.rate2; })[0];
    if (!row) return { ok: false, msg: '采药表数据缺失' };
    var c = U.rnd(1, 4), gains = [];
    var pDays = [];
    for (var k = 0; k < c; k++) pDays.push(U.rnd(1, days));
    pDays.sort(function (a, b) { return a - b; });
    for (var i = 0; i < c; i++) {
      var d = pDays[i];
      var n = U.rnd(1, 10000);
      var cd = (D.caiyDays[days] || []).filter(function (x) { return n >= x[1] && n <= x[2]; })[0];
      var num = cd ? cd[0] : 1;
      var lcId;
      if (row.award.length > 2) lcId = U.pick(D.lingcPool[row.award[1] + '_' + row.award[2]]);
      else lcId = row.award[1];
      addCl(S, 'lc', lcId, num);
      var lc = D.lingc[lcId];
      var desLine = row.des[i] || row.des[0];
      var kindStr = (['黄', '玄', '地', '天', '帝'][lc.kind - 1] || lc.kind) + '级' + (['下品', '中品', '上品', '极品', '变异'][lc.pin - 1] || '');
      var itemStr = '<color=' + ['#000000', '#303030', '#36A800', '#2651AC', '#AC108D', '#DF8703', '#BE423D'][lc.grade] + '>' + lc.name + '</color>*' + num;
      gains.push({ id: lcId, num: num, day: d, kindStr: kindStr, line: '第' + d + '天 ' + desLine.replace('[x%]', kindStr).replace('y%', itemStr) });
    }
    // 合并同名显示
    var merged = {};
    gains.forEach(function (g) { merged[g.id] = (merged[g.id] || 0) + g.num; });
    var list = Object.keys(merged).map(function (id) { return { id: Number(id), name: D.lingc[id].name, num: merged[id], type: D.lingc[id].type }; });
    var text = gains[0].line;
    pushDialog(S, { key: 12, days: days, val: list });
    endAct(S, days);
    return { ok: true, kind: 'caiyao', days: days, events: gains.map(function (g) { return g.line; }), text: text, list: list };
  }

  /* ---------------- 5 炼丹 ---------------- */
  function lcBagSorted(S) {
    var ids = Object.keys(S.lc).map(Number);
    ids.sort(function (x, y) {
      var a = D.lingc[x], b = D.lingc[y];
      if (a.mark !== b.mark) return a.mark - b.mark;
      if (S.lc[x].num !== S.lc[y].num) return S.lc[x].num - S.lc[y].num;
      return y - x;
    });
    return ids;
  }
  function getLcNeed(S, e) { // e: 1 random, 2 first(low), 3 last(high)
    var a = lcBagSorted(S);
    if (!a.length) return null;
    // 原版 g_data.lc.count 是灵草总份数（Σ num），最多取 100 份进入丹炉
    var totalCopies = 0; for (var ci = 0; ci < a.length; ci++) totalCopies += S.lc[a[ci]].num;
    var t = Math.min(100, totalCopies);
    var d = { list: [], mark: 0, typeOrder: [1, 2, 3, 4, 5].map(function (ty) { return { type: ty, mark: 0 }; }) };
    for (var i = 0; i < t && a.length > 0;) {
      var n = 0;
      if (e === 1) n = U.rnd(0, a.length - 1); else if (e === 2) n = 0; else n = a.length - 1;
      var r = a[n], o = D.lingc[r], s = { id: r, num: 0 };
      var over = S.lc[r].num + i - t;
      if (over > 0) { i = t; s.num = S.lc[r].num - over; } else { i += S.lc[r].num; s.num = S.lc[r].num; }
      d.list.push(s);
      d.mark += s.num * o.mark;
      d.typeOrder[o.type - 1].mark += s.num * o.mark;
      a.splice(n, 1);
    }
    d.typeOrder.sort(function (x, y) { return x.mark === y.mark ? (Math.random() < 0.5 ? 1 : -1) : y.mark - x.mark; });
    return d;
  }

  // 炼丹：返回 {out:[{id,num}], consumed:[{id,num}]}
  function alchemyCalc(S, mode) {
    var st = S.base.state;
    var cands = D.dany.filter(function (d) { return st >= d.liand_state1 && st <= d.liand_state2; });
    cands = U.shuffle(cands);
    var n = getLcNeed(S, mode + 1);
    if (!n || n.mark <= 0) return { out: [], consumed: [], mark: 0 };
    var lists = [[], [], [], [], []], len = 0;
    var r = 0, s = -1;
    while (n.mark > 0 && cands.length) {
      if (r > cands.length - 1) { r = 0; if (s < 0 || n.mark < s) { n.mark = 0; break; } }
      var a = cands[r];
      if (s < 0 || s > a.mark) s = a.mark;
      if (n.mark >= a.mark) {
        var L = lists[a.type - 1];
        var t = L.filter(function (x) { return x.id === a.id; })[0];
        if (t) t.num++; else { L.push({ id: a.id, num: 1, mark: a.mark, lv: a.lv, type: a.type }); len++; }
        n.mark -= a.mark;
      }
      r++;
    }
    if (len === 0) return { out: [], consumed: n.list, mark: 0, mark0: n.mark };
    var out = [];
    if (len > 6) {
      lists.forEach(function (L) { L.sort(function (x, y) { return y.lv - x.lv; }); });
      out = lists[5].slice(0, 6).map(function (x) { return { id: x.id, num: x.num }; });
      if (out.length <= 6) {
        outer: for (var i = 0; i < n.typeOrder.length; i++) {
          var m = n.typeOrder[i];
          for (var j = 0; j < lists[m.type - 1].length; j++) {
            var g = lists[m.type - 1][j];
            if (m.type === g.type || g.type === 6) { out.push({ id: g.id, num: g.num }); if (out.length >= 6) break outer; }
          }
        }
      }
    } else {
      lists.forEach(function (L) { L.forEach(function (x) { out.push({ id: x.id, num: x.num }); }); });
    }
    return { out: out, consumed: n.list, mark0: n.mark, inputMark: n.list.reduce(function (acc, it) { return acc + it.num * D.lingc[it.id].mark; }, 0) };
  }

  function doLiandf(S, a, days, mode) {
    if (!(days >= 1 && days <= S.actInfo.totalDays)) return { ok: false, msg: '天数不合法' };
    mode = mode || 0;
    var res = alchemyCalc(S, mode);
    if (!res.out.length) return { ok: false, kind: 'liandf', msg: '炼丹失败：灵材分数不足，未消耗任何灵材' };
    res.out.forEach(function (o) { addDy(S, o.id, o.num); });
    redCl(S, 'lc', res.consumed);
    pushDialog(S, { key: 9, days: days, val: res.out });
    endAct(S, days);
    return {
      ok: true, kind: 'liandf', days: days, out: res.out.map(function (o) { var d = danyInfo(o.id); return { id: o.id, num: o.num, name: d.name, grade: d.grade, form: d.form, lv: d.lv }; }),
      consumed: res.consumed.map(function (c) { return { id: c.id, num: c.num, name: D.lingc[c.id].name }; })
    };
  }

  /* ---------------- 6 炼器 ---------------- */
  function zhucBagSorted(S, kind) {
    var ids = Object.keys(S.zc).map(Number).filter(function (id) { return D.zhuc[id].kind === kind; });
    ids.sort(function (x, y) {
      var a = D.zhuc[x], b = D.zhuc[y];
      if (a.mark !== b.mark) return a.mark - b.mark;
      if (S.zc[x].num !== S.zc[y].num) return S.zc[x].num - S.zc[y].num;
      return y - x;
    });
    return ids;
  }
  function forgingCalc(S, dzType, useLh) {
    var cands = [];
    Object.keys(D.lingqPool).forEach(function (k) { if (Number(k.split('_')[0]) === dzType) cands = cands.concat(D.lingqPool[k]); });
    cands = cands.map(function (id) { return Object.assign({}, D.lingq[id], { id: id }); });
    cands = U.shuffle(cands);
    var sel = [];
    zhucBagSorted(S, dzType).forEach(function (id) { sel.push({ id: id, num: S.zc[id].num, type: 13, kind: dzType }); });
    if (useLh) Object.keys(S.lh).map(Number).filter(function (id) { return D.shouhe[id].kind === dzType; }).forEach(function (id) { sel.push({ id: id, num: S.lh[id].num, type: 4, kind: dzType }); });
    var mark = 0, typeOrder = [1, 2, 3, 4, 5].map(function (ty) { return { type: ty, mark: 0 }; });
    sel.forEach(function (s) {
      var o = s.type === 4 ? D.shouhe[s.id] : D.zhuc[s.id];
      var v = o.mark * s.num; mark += v;
      if (s.type !== 4 && o.type) typeOrder[o.type - 1].mark += v;
    });
    typeOrder.sort(function (x, y) { return x.mark === y.mark ? (Math.random() < 0.5 ? 1 : -1) : y.mark - x.mark; });
    if (mark <= 0) return { out: [], sel: sel, mark: 0 };
    var lists = [[], [], [], [], []], len = 0;
    var r = 0, s = -1;
    while (mark > 0 && cands.length) {
      if (r > cands.length - 1) { r = 0; if (s < 0 || mark < s) { mark = 0; break; } }
      var a = cands[r];
      if (s < 0 || s > a.mark) s = a.mark;
      if (mark >= a.mark) { lists[a.type - 1].push({ id: a.id, num: 1, mark: a.mark, type: a.type, name: a.name, kind: a.kind, pin: a.pin, grade: a.grade }); len++; mark -= a.mark; }
      r++;
    }
    if (len === 0) return { out: [], sel: sel, mark: 0 };
    var out = [];
    if (len > 6) {
      lists.forEach(function (L) { L.sort(function (x, y) { return y.mark - x.mark; }); });
      out = lists[5].slice(0, 6);
      outer: for (var i = 0; i < typeOrder.length; i++) {
        var m = typeOrder[i];
        for (var j = 0; j < lists[m.type - 1].length; j++) {
          var g = lists[m.type - 1][j];
          if (m.type === g.type || g.type === 6) { out.push(g); if (out.length >= 6) break outer; }
        }
      }
    } else {
      lists.forEach(function (L) { L.forEach(function (x) { out.push(x); }); });
    }
    return { out: out, sel: sel, mark: mark };
  }

  function doDuanzao(S, a, days, opts) {
    opts = opts || {};
    if (!(days >= 1 && days <= S.actInfo.totalDays)) return { ok: false, msg: '天数不合法' };
    var dzType = opts.dzType || 1;
    var res = forgingCalc(S, dzType, !!opts.useLh);
    if (!res.out.length) return { ok: false, kind: 'duanzao', msg: res.sel.length ? '锻造失败：铸材分数不足，未消耗任何材料' : '没有可用于炼器的铸材/兽核' };
    var added = [];
    res.out.forEach(function (o) { for (var i = 0; i < o.num; i++) addLq(S, o.id); added.push({ id: o.id, num: o.num, name: o.name, kind: o.kind, pin: o.pin, type: o.type, grade: o.grade }); });
    var zcUsed = [], lhUsed = [];
    res.sel.forEach(function (s) { (s.type === 4 ? lhUsed : zcUsed).push({ id: s.id, num: s.num }); });
    redCl(S, 'zc', zcUsed); redCl(S, 'lh', lhUsed);
    pushDialog(S, { key: 14, days: days, val: added });
    endAct(S, days);
    return { ok: true, kind: 'duanzao', days: days, out: added };
  }

  /* ---------------- 8 宗门任务 ---------------- */
  function renwuOffer(S, a) {
    var rows = (D.renw[S.zm.zmlv] || []).filter(function (r) { return r.days <= S.actInfo.totalDays; });
    var k = rows.length >= 3 ? U.rnd(1, 3) : U.rnd(1, Math.max(1, rows.length));
    var pool = U.shuffle(rows).slice(0, k);
    S.actInfo.pending = { actionId: a.id, offer: pool };
    return { ok: true, kind: 'renwu-offer', actionId: a.id, offer: pool };
  }
  function renwuResolve(S, ids) {
    var pend = S.actInfo.pending; if (!pend || !pend.offer) return { ok: false, msg: '没有可处理的宗门任务' };
    var sel = [];
    pend.offer.forEach(function (r) { if (ids.indexOf(r.id) >= 0) sel.push(r); });
    if (!sel.length) return { ok: false, msg: '请至少勾选一项任务' };
    var total = sel.reduce(function (acc, r) { return acc + r.days; }, 0);
    if (total > S.actInfo.totalDays) return { ok: false, msg: '本月剩余行动天数不足' };
    var okN = 0, failN = 0, ls = 0, gx = 0, details = [];
    sel.forEach(function (r) {
      var success = !(100 * Math.random() < r.fail_rate);
      var aw = success ? r.award1 : (r.award2 || null);
      // 原版失败且 is_jiaow=1 会去拉 NPC 交情；复刻无 NPC 系统，按成功处理
      if (!success && r.award2 == null && r.is_jiaow === 1) { success = true; aw = r.award1; }
      if (success) okN++; else failN++;
      if (aw) { ls += aw[1]; gx += aw[5]; }
      details.push({ id: r.id, content: r.content, days: r.days, success: success, lingshi: aw ? aw[1] : 0, devote: aw ? aw[5] : 0 });
    });
    S.base.lingshi += ls; S.base.devote += gx;
    S.actInfo.curAction = D.actions.filter(function (x) { return x.id === pend.actionId; })[0];
    endAct(S, total);
    pushDialog(S, { key: 'renwu', days: total, ok: okN, fail: failN, gx: gx, ls: ls });
    return { ok: true, kind: 'renwu-res', days: total, total: total, okN: okN, failN: failN, gx: gx, ls: ls, details: details };
  }

  /* ---------------- 行动入口 ---------------- */
  var UNSUPPORTED = {
  };

  function startAction(S, actionId, opts) {
    opts = opts || {};
    var a = D.actions.filter(function (x) { return x.id === actionId; })[0];
    if (!a) return { ok: false, msg: '未知行动' };
    if (S.actInfo.actList.indexOf(actionId) < 0) return { ok: false, msg: '本月行动列表中已无此项' };
    var days = opts.days;
    if (a.days_add > 0) { days = days == null ? 1 : days; } else { days = a.days; }
    if (a.form === 5 || a.form === 6) days = a.days;
    if (a.form === 8) return renwuOffer(S, a);
    if (a.form !== 8 && days > S.actInfo.totalDays) return { ok: false, msg: '本月剩余行动天数不足' };
    S.actInfo.curAction = a;
    switch (a.form) {
      case 1: return doCangjg(S, a);
      case 2: return doLiangf(S, a, days, opts);
      case 3: return exploreStart(S, a, days);
      case 4: return doCaiyao(S, a, days);
      case 5: return doLiandf(S, a, days, opts.mode || 0);
      case 6: return doDuanzao(S, a, days, { dzType: opts.dzType || 1, useLh: !!opts.useLh });
      default:
        S.actInfo.curAction = null;
        return { ok: false, unsupported: true, msg: '「' + (UNSUPPORTED[a.form] || a.name) + '」玩法在原版依赖 NPC/其他子系统，本次复刻未包含（点击不会消耗天数）。' };
    }
  }

  /* ---------------- 功法 ---------------- */
  function gongCfg(S, sid) {
    var it = S.gf.list.filter(function (x) { return x.sid === sid; })[0]; if (!it) return null;
    var g = D.gong[it.id], b = bodyOf(S), st = stRow(S);
    var eq = S.gf.list.filter(function (x) { return x.use === 1; });
    var out = { item: it, gong: g, typeOk: b.type.indexOf(g.type) >= 0, slotFull: eq.length >= st.gong_num, dup: eq.some(function (x) { return x.id === it.id; }) };
    if (it.lv === 0) {
      out.cost = D.gongUp[it.id][0].need;
      out.can = out.typeOk && !out.dup && !out.slotFull && S.base.xiuwei >= out.cost;
    } else {
      out.max = it.lv >= b.gongfa_lv;
      out.cost = out.max ? null : D.gongUp[it.id][it.lv].need;
      out.can = !out.max && S.base.xiuwei >= out.cost;
    }
    return out;
  }
  function practiceGong(S, sid) {
    var c = gongCfg(S, sid); if (!c) return { ok: false, msg: '没有该功法' };
    if (c.item.lv > 0) return { ok: false, msg: '已在修炼中' };
    if (!c.typeOk) return { ok: false, msg: '该功法属性与自身灵根不匹配' };
    if (c.dup) return { ok: false, msg: '已修炼同名功法' };
    if (c.slotFull) return { ok: false, msg: '功法栏已满（最多 ' + stRow(S).gong_num + ' 种）' };
    if (S.base.xiuwei < c.cost) return { ok: false, msg: '修为不足' };
    S.base.xiuwei -= c.cost; c.item.lv = 1; c.item.use = 1; recalc(S);
    return { ok: true, item: c.item };
  }
  function levelGong(S, sid) {
    var c = gongCfg(S, sid); if (!c) return { ok: false, msg: '没有该功法' };
    if (c.item.lv === 0) return { ok: false, msg: '尚未修炼' };
    if (c.max) return { ok: false, msg: '已达灵根上限 ' + bodyOf(S).gongfa_lv + ' 层' };
    if (S.base.xiuwei < c.cost) return { ok: false, msg: '修为不足' };
    S.base.xiuwei -= c.cost; c.item.lv++; recalc(S);
    return { ok: true, item: c.item };
  }

  /* ---------------- 灵兽 / 灵器 ---------------- */
  function lsCfg(S, sid) {
    var it = S.ls.list.filter(function (x) { return x.sid === sid; })[0]; if (!it) return null;
    var eq = S.ls.list.filter(function (x) { return x.use === 1; });
    var out = { item: it, shou: D.shou[it.id], slotFull: eq.length >= stRow(S).shou_num };
    var up = D.shouUp[it.id]; var nx = up[it.lv];
    if (nx) { var c = needCost(nx.need); out.cost = c; out.can = S.base.lingshi >= c.value; } else out.max = true;
    return out;
  }
  function equipLs(S, sid, on) {
    var it = S.ls.list.filter(function (x) { return x.sid === sid; })[0]; if (!it) return { ok: false, msg: '没有该灵兽' };
    if (on) {
      var eq = S.ls.list.filter(function (x) { return x.use === 1; });
      if (it.use !== 1 && eq.length >= stRow(S).shou_num) return { ok: false, msg: '灵兽栏已满（最多 ' + stRow(S).shou_num + ' 只）' };
    }
    it.use = on ? 1 : 0; recalc(S); return { ok: true, item: it };
  }
  function levelLs(S, sid) {
    var c = lsCfg(S, sid); if (!c) return { ok: false, msg: '没有该灵兽' };
    if (c.item.use !== 1) return { ok: false, msg: '只有出战中的灵兽才能升级' };
    if (c.max) return { ok: false, msg: '已达最高等级' };
    if (S.base.lingshi < c.cost.value) return { ok: false, msg: '灵石不足' };
    S.base.lingshi -= c.cost.value; c.item.lv++; recalc(S); return { ok: true, item: c.item };
  }
  function lqCfg(S, sid) {
    var it = S.lq.list.filter(function (x) { return x.sid === sid; })[0]; if (!it) return null;
    var b = bodyOf(S), eq = S.lq.list.filter(function (x) { return x.use === 1; });
    var q = D.lingq[it.id];
    var out = { item: it, lingq: q, typeOk: b.type.indexOf(q.type) >= 0, slotFull: eq.length >= stRow(S).lingq_num };
    var up = D.lingqUp[it.id]; var nx = up[it.lv];
    if (nx) { var c = needCost(nx.need); out.cost = c; out.can = S.base.lingshi >= c.value; } else out.max = true;
    return out;
  }
  function equipLq(S, sid, on) {
    var c = lqCfg(S, sid); if (!c) return { ok: false, msg: '没有该灵器' };
    if (on) {
      if (!c.typeOk) return { ok: false, msg: '该灵器属性与自身灵根不匹配' };
      var eq = S.lq.list.filter(function (x) { return x.use === 1; });
      if (c.item.use !== 1 && eq.length >= stRow(S).lingq_num) return { ok: false, msg: '灵器栏已满（最多 ' + stRow(S).lingq_num + ' 件）' };
    }
    c.item.use = on ? 1 : 0; recalc(S); return { ok: true, item: c.item };
  }
  function levelLq(S, sid) {
    var c = lqCfg(S, sid); if (!c) return { ok: false, msg: '没有该灵器' };
    if (c.item.use !== 1) return { ok: false, msg: '只有装备中的灵器才能升级' };
    if (c.max) return { ok: false, msg: '已达最高等级' };
    if (S.base.lingshi < c.cost.value) return { ok: false, msg: '灵石不足' };
    S.base.lingshi -= c.cost.value; c.item.lv++; recalc(S); return { ok: true, item: c.item };
  }

  /* ---------------- 融合 ---------------- */
  function fuse(S, form, sids) {
    if (form !== 1 && form !== 2 && form !== 3) return { ok: false, msg: '未知融合类型' };
    var list = form === 1 ? S.gf.list : form === 2 ? S.ls.list : S.lq.list;
    var table = form === 1 ? D.gong : form === 2 ? D.shou : D.lingq;
    var pool = form === 1 ? D.gongPool : form === 2 ? D.shouPool : D.lingqPool;
    var items = sids.map(function (sid) { return list.filter(function (x) { return x.sid === sid; })[0]; });
    if (items.some(function (x) { return !x; })) return { ok: false, msg: '物品不存在' };
    if (items.some(function (x) { return x.use !== 0; })) return { ok: false, msg: '只能融合未装备/未修炼的物品' };
    if (items.length < 2) return { ok: false, msg: '至少选择 2 个物品' };
    var total = items.reduce(function (acc, x) { return acc + table[x.id].mark; }, 0);
    var rows = D.ronghe[form], row = rows[0];
    for (var i = 0; i < rows.length; i++) { if (total >= rows[i].need_mark) row = rows[i]; else break; }
    var roll = Math.random() * 10000;
    var p = roll < row.add2_rate ? 2 : roll < row.add1_rate ? 1 : 0;
    var target = rows.filter(function (r) { return r.id === row.id + p; })[0] || row;
    var newId = U.pick(pool[target.kind + '_' + target.pin]);
    var remove = {}; items.forEach(function (x) { remove[x.sid] = true; });
    if (form === 1) S.gf.list = S.gf.list.filter(function (x) { return !remove[x.sid]; });
    else if (form === 2) S.ls.list = S.ls.list.filter(function (x) { return !remove[x.sid]; });
    else S.lq.list = S.lq.list.filter(function (x) { return !remove[x.sid]; });
    var item = form === 1 ? addGong(S, newId) : form === 2 ? addLs(S, newId) : addLq(S, newId);
    recalc(S);
    return { ok: true, newId: newId, item: item, mark: total, baseRow: row, target: target, bonus: p, pool: pool, table: table };
  }

  /* ---------------- 丹药 ---------------- */
  function dyCfg(S, id) {
    var d = danyInfo(id); var owned = S.dy[id] ? S.dy[id].num : 0;
    var out = { dany: d, owned: owned, usable: false, msg: '', effect: '' };
    if (!d || owned <= 0) { out.msg = '未拥有'; return out; }
    if (d.form === 4) { out.msg = '破境丹：请在「破境」界面使用'; out.effect = '突破时提升成功率'; return out; }
    if (d.form === 5) { out.msg = '疗伤丹：受伤时使用'; out.effect = '治愈伤势'; out.usable = false; return out; }
    if (d.need_state > S.base.state) { out.msg = '需境界达到「' + D.states[d.need_state - 1].name + '」才能服用'; return out; }
    out.usable = true;
    if (d.form === 1) {
      var v = Math.floor(d.value * S.base.xiuweiRadio / 100);
      var b = bodyOf(S);
      if (b.dan_type.indexOf(d.type) >= 0) v = Math.floor(v * b.dany_ratio / 100);
      v = Math.floor(v * (1 + S.radio[4] / 100));
      if (S.mod.on && S.mod.wd.xiuwei > 0) v = Math.floor(v * (1 + 0.10 * S.mod.wd.xiuwei));
      out.effect = '修为 +' + v; out.gain = v;
    } else if (d.form === 2) {
      var v2 = d.value; var b2 = bodyOf(S);
      if (b2.dan_type.indexOf(d.type) >= 0) v2 = Math.floor(v2 * b2.dany_ratio / 100);
      v2 = Math.floor(v2 * (1 + S.radio[5] / 100));
      out.effect = '战力 +' + v2; out.gain = v2;
    } else if (d.form === 3) { out.effect = '气运 +' + d.value; out.gain = d.value; }
    return out;
  }
  function useDany(S, id) {
    var c = dyCfg(S, id); if (!c.usable) return { ok: false, msg: c.msg || '无法服用' };
    var d = c.dany;
    if (d.form === 1) S.base.xiuwei += c.gain;
    else if (d.form === 2) S.base.power += c.gain;
    else if (d.form === 3) S.base.lucky += c.gain;
    S.dy[id].num--; if (S.dy[id].num <= 0) delete S.dy[id];
    S.base.useDy++;
    return { ok: true, msg: '服用 ' + d.name + '，' + c.effect };
  }
  function healDany(S, id) { // 疗伤丹
    var d = danyInfo(id); if (!d || d.form !== 5 || !S.dy[id] || S.dy[id].num <= 0) return { ok: false, msg: '未拥有' };
    var need = d.id - 45000; // 45001 轻伤, 45002 重伤, 45003 致命伤
    if (S.hurtInfo.state <= 0) return { ok: false, msg: '当前未受伤' };
    if (S.hurtInfo.state > need) return { ok: false, msg: '伤势过重，需要更高级的疗伤丹' };
    S.hurtInfo.state = 0; S.hurtInfo.day = 0; S.hurtInfo.rate = 0;
    S.dy[id].num--; if (S.dy[id].num <= 0) delete S.dy[id];
    recalc(S);
    return { ok: true, msg: '服用 ' + d.name + '，伤势痊愈' };
  }

  /* ---------------- 突破 ---------------- */
  function breakInfo(S) {
    var st = stRow(S), b = bodyOf(S), next = D.states[S.base.state];
    var out = { max: !next, state: st, rate: st.rate, pjAdd: S.base.pjAdd, rateDany: st.rate_dany, modBreak: 0, extra: 0 };
    if (!next) return out;
    out.next = next;
    out.cost = Math.floor(next.need * b.state_ratio / 100);
    out.modBreak = S.mod.on ? 200 * S.mod.wd.break : 0;
    out.extra = 2000; // 原版固定 +20%
    out.totalRate = Math.min(10000, st.rate + S.base.pjAdd + out.modBreak + out.extra);
    out.pills = S.dy[44001] ? S.dy[44001].num : 0;
    out.pillMax = st.rate_dany > 0 ? Math.min(out.pills, Math.ceil((10000 - st.rate - S.base.pjAdd) / st.rate_dany)) : 0;
    return out;
  }
  function usePojing(S, n) {
    var info = breakInfo(S);
    if (info.max) return { ok: false, msg: '已至最高境界' };
    if (S.base.xiuwei < info.cost) return { ok: false, msg: '修为不足' };
    if (S.base.pjAdd >= 10000 - info.rate) return { ok: false, msg: '突破成功率已满' };
    if (!info.pills) return { ok: false, msg: '没有破境丹' };
    n = U.clamp(Math.floor(n || 1), 1, info.pillMax);
    if (info.pillMax <= 0) return { ok: false, msg: '无法再服用破境丹' };
    // 对齐原版：按 rate 计算上限
    var maxByRate = Math.ceil((10000 - info.rate - S.base.pjAdd) / info.rateDany);
    n = Math.min(n, maxByRate);
    S.dy[44001].num -= n; if (S.dy[44001].num <= 0) delete S.dy[44001];
    S.base.pjAdd = Math.min(10000 - info.rate, S.base.pjAdd + n * info.rateDany);
    return { ok: true, msg: '服用破境丹 ' + n + ' 枚，突破成功率 +' + (n * info.rateDany / 100).toFixed(0) + '%', pjAdd: S.base.pjAdd };
  }
  function doBreak(S) {
    var info = breakInfo(S);
    if (info.max) return { ok: false, msg: '已至最高境界' };
    if (S.base.xiuwei < info.cost) return { ok: false, msg: '修为不足，需要 ' + info.cost };
    S.base.xiuwei -= info.cost;
    var success = 10000 * Math.random() < info.totalRate;
    S.base.pjAdd = 0;
    var res = { ok: true, success: success, cost: info.cost, rate: info.totalRate, oldState: S.base.state };
    if (success) {
      S.base.state++;
      var gained = 0;
      if (S.mod.on && S.base.state < 36) { S.mod.points++; gained = 1; S.mod.justGained = true; }
      res.newState = S.base.state;
      res.stateName = D.states[S.base.state - 1].name;
      res.modPoint = gained;
      // 晋升检查（原版晋升是单独按钮，这里只提示）
      var info2 = promoteInfo(S);
      res.canPromote = info2.can;
    } else {
      res.stateName = D.states[S.base.state - 1].name;
    }
    return res;
  }

  /* ---------------- 宗门晋升 ---------------- */
  function promoteInfo(S) {
    var b = S.base;
    if (b.zhiwei >= 9) return { can: false, max: true, msg: '已达可晋升的最高职位（内门长老）' };
    var cur = zmRow(S, b.zhiwei), next = zmRow(S, b.zhiwei + 1);
    if (!next) return { can: false, max: true, msg: '无更高职位' };
    return { can: b.devote >= next.devote, need: next.devote, have: b.devote, cur: cur, next: next, msg: b.devote >= next.devote ? '' : '贡献不足，需要 ' + next.devote };
  }
  function doPromote(S) {
    var info = promoteInfo(S);
    if (!info.can) return { ok: false, msg: info.msg || '尚不能晋升' };
    var next = info.next;
    S.base.devote -= next.devote;
    S.base.zhiwei++;
    S.base.salary = U.rnd(next.salary1, next.salary2);
    return { ok: true, msg: '晋升为「' + next.shenfen + '」，月俸调整为 ' + S.base.salary + ' 灵石', row: next };
  }

  /* ---------------- 改造模式：悟道 ---------------- */
  var MOD_CAPS = { xiuwei: 10, lucky: 10, break: 10, power: 10 };
  var MOD_INFO = {
    xiuwei: { name: '修炼真意', desc: '每点：练功房与丹药获得的修为 +10%' },
    lucky: { name: '天命所归', desc: '每点：气运 +5（提升捕捉/击杀灵兽成功率）' },
    break: { name: '破境心得', desc: '每点：突破成功率 +2%' },
    power: { name: '战意', desc: '每点：最终战力 +5%' }
  };
  function modAdd(S, key, n) {
    n = n || 1;
    if (!S.mod.on) return { ok: false, msg: '改造模式未开启' };
    if (!(key in MOD_CAPS)) return { ok: false, msg: '未知悟道分支' };
    var cap = MOD_CAPS[key];
    if (S.mod.wd[key] >= cap) return { ok: false, msg: '该分支已满（' + cap + ' 点）' };
    n = Math.min(n, cap - S.mod.wd[key], S.mod.points);
    if (n <= 0) return { ok: false, msg: '悟道点不足' };
    S.mod.points -= n; S.mod.wd[key] += n;
    if (key === 'lucky') S.base.lucky += 5 * n;
    recalc(S);
    return { ok: true, msg: '「' + MOD_INFO[key].name + '」提升至 ' + S.mod.wd[key] + ' 点' };
  }

  /* ---------------- 玄榜（WXuanbang / WXuanbang1 / WXuanbang2 / WXbjl） ---------------- */
  function xbRankList(S, pos) { // pos 1..5：该职位在玄榜上的名次区间 [最差名次, 最好名次]（对齐 WXuanbang1.getRankList）
    var zm = S.zm.obj[1] || { zmRole: [] }, a = zm.zmRole || [], t = [0, 0], d, i;
    for (d = pos - 1; d < 5; d++) t[0] += a[d] || 0;
    for (i = pos; i < 5; i++) t[1] += a[i] || 0;
    if (t[1] === 0) t[1] = 1; else t[1] += 1;
    return t;
  }
  function xbNumberArr(lo, hi) { var out = []; for (var x = lo; x <= hi; x++) out.push(x); return out; }
  // 按原版 getXbRole：只用本宗职位 1~5 的已登场弟子（按职位 power 区间归组），给每档随机分配名次
  function xbBuildRoles(S) {
    var zm = S.zm.obj[1] || { role: {}, zmlv: 1 }, roles = zm.role || {}, out = [];
    for (var pos = 1; pos <= 5; pos++) {
      var rk = xbRankList(S, pos);
      var posRow = D.zmPos[(((zm.zmlv || 1) - 1) * 11) + (pos - 1)]; if (!posRow) continue;
      var p2 = pos === 5 ? 99999999999 : posRow.power2;
      var n = [];
      Object.keys(roles).forEach(function (k) {
        if (Number(k) >= 6) return;
        (roles[k] || []).forEach(function (rid) {
          var m = S.role.obj[rid]; if (!m) return;
          if (m.power >= posRow.power1 && m.power <= p2) n.push(m.id);
        });
      });
      if (n.length) {
        var y = xbNumberArr(rk[1], rk[0]);
        if ((S.base.zhiwei || 1) < 6 && S.base.xbpm) { var ix = y.indexOf(S.base.xbpm); if (ix >= 0) y.splice(ix, 1); }
        var c = Math.min(y.length, n.length), yp = U.shuffle(y).slice(0, c), np = U.shuffle(n).slice(0, c);
        for (var g = 0; g < c; g++) out.push({ id: np[g], rank: yp[g], state: 0 });
      }
    }
    out.sort(function (a, b) { return a.rank - b.rank; });
    return out;
  }
  function xbEnsure(S) {
    if (!S.xb) S.xb = { state: 0, role: [], curRole: 0 };
    if (!S.xb.state) { S.xb.role = xbBuildRoles(S); S.xb.curRole = 0; S.xb.state = 1; }
    return S.xb;
  }
  // 战力比 → 胜率（原版 dealWin）：<0.5 必败；0.5~0.9 → 20%；0.9~1 → 50%；≥1 → 110%
  function xbWinChance(myPower, oppPower) {
    var d = myPower / Math.max(1, oppPower);
    if (d < 0.5) return -1; if (d < 0.9) return 0.2; if (d < 1) return 0.5; return 1.1;
  }
  // 发起玄榜挑战：写 state（1 胜 / 2 负），胜则交换排名；返回对决数据（3=胜 4=负 的剧情行）
  function xbFight(S, roleId) {
    var xb = xbEnsure(S);
    var entry = xb.role.filter(function (x) { return x.id === roleId; })[0];
    if (!entry) return { ok: false, msg: '玄榜名单中没有该弟子' };
    if (entry.state !== 0) return { ok: false, msg: '该弟子已挑战过' };
    if ((S.base.zhiwei || 1) >= 6) return { ok: false, msg: '当前职位无法进行玄榜挑战' };
    if (S.base.xbpm && entry.rank > S.base.xbpm) return { ok: false, msg: '只能挑战排名比自己高的弟子' };
    var opp = S.role.obj[roleId]; if (!opp) return { ok: false, msg: '对手不存在' };
    var myPower = power(S), t = xbWinChance(myPower, opp.power);
    var res = Math.random() < t ? 3 : 4;
    entry.state = res - 2;
    if (entry.state === 1) { var tr = entry.rank; entry.rank = S.base.xbpm || null; S.base.xbpm = tr; }
    xb.curRole = roleId;
    var pool = D.leitDes[res] || D.leitDes[3] || [];
    var row = U.pick(pool);
    return { ok: true, res: res, win: res === 3, lines: row ? row.des.split('|') : [], roleId: roleId, myPower: myPower, oppPower: opp.power, rank: S.base.xbpm || null };
  }
  function xbjlList(S) {
    var list = (S.xbjl && S.xbjl.list) || [];
    return D.xbjl.map(function (r) {
      var claimed = list.indexOf(r.id) >= 0;
      var can = !claimed && !!S.base.xbpm && S.base.xbpm <= r.rank;
      return { id: r.id, rank: r.rank, des: r.des, award: r.award, claimed: claimed, can: can };
    });
  }
  function claimXbjl(S, id) {
    var row = D.xbjl.filter(function (r) { return r.id === id; })[0]; if (!row) return { ok: false, msg: '无此奖励' };
    if (!S.xbjl) S.xbjl = { list: [] };
    if (S.xbjl.list.indexOf(id) >= 0) return { ok: false, msg: '已领取过该奖励' };
    if (!S.base.xbpm || S.base.xbpm > row.rank) return { ok: false, msg: '玄榜排名不足（需进入前 ' + row.rank + ' 名）' };
    var parts = String(row.award).split('|').map(Number), type = parts[0], got = [];
    if (type === 11 || type === 14 || type === 15) {
      var pool = (type === 11 ? D.gongPool : type === 14 ? D.lingqPool : D.shouPool)[parts[1] + '_' + parts[2]] || [];
      var table = type === 11 ? D.gong : type === 14 ? D.lingq : D.shou;
      for (var i = 0; i < (parts[3] || 1); i++) {
        var rid = U.pick(pool); if (!rid) continue;
        if (type === 11) addGong(S, rid); else if (type === 14) addLq(S, rid); else addLs(S, rid);
        var o = table[rid]; got.push(o ? o.name : '');
      }
    }
    S.xbjl.list.push(id);
    return { ok: true, text: '恭喜获得' + got.join('、'), names: got };
  }
  // 0 天行动（玄榜/擂台/仙道大会等）从行动列表进入：直接结算行动（扣 0 天、only_m 移除、可能触发事件）
  function beginZeroAct(S, actionId) {
    var a = D.actions.filter(function (x) { return x.id === actionId; })[0]; if (!a) return { ok: false, msg: '未知行动' };
    if (S.actInfo.actList.indexOf(actionId) < 0) return { ok: false, msg: '本月行动列表中已无此项' };
    S.actInfo.curAction = a; endAct(S, a.days || 0); return { ok: true };
  }

  /* ---------------- 擂台战（WLeitai1 列表 / WLeitai 对决 / WLeitai2 结果；xxrs_leit + xxrs_leit_des） ---------------- */
  function leitRow(id) { for (var i = 0; i < D.leit.length; i++) if (D.leit[i].id === id) return D.leit[i]; return null; }
  function ltNewRole(S, table) { // 临时挑战者（原版 initNewRole(..., save=false)：结算应战时才入册）
    var zm = S.zm.obj[S.zm.zmid] || S.zm.obj[1];
    var n = (S.base.zhiwei || 1) + U.rnd(table.shenfen_lv1, table.shenfen_lv2);
    n = Math.max(1, Math.min(9, n));
    var role = initNewRole(S, zm.zmlv || 1, n, zm.zmid, false);
    if (!role) return null;
    role.new = true;
    return role;
  }
  // 原版 WLeitai1.getLtRole（由 MHall.initActInfo 抽中 form 12 时触发，每月刷新）
  function ltGetRole(S) {
    var prev = S.lt || { role: [], idx: 0, first: false };
    var out = [];
    if (prev.first) {
      // getLtRole1：本宗已登场弟子（非陨落），岗位偏移 + 交情区间匹配 is_appear=1 的台词行
      var objs1 = D.leit.filter(function (r) { return r.is_appear == 1; });
      S.role.list.forEach(function (id) {
        var n = S.role.obj[id]; if (!n || n.die || n.zmid !== S.zm.zmid) return;
        var rs = [];
        objs1.forEach(function (w) {
          if (w.jq1 <= n.jq && w.jq2 >= n.jq && (S.base.zhiwei || 1) + w.shenfen_lv1 <= n.zmpos && (S.base.zhiwei || 1) + w.shenfen_lv2 >= n.zmpos && n.zmpos <= 5) rs.push({ role: n, table: w.id, state: 0 });
        });
        if (rs.length) out.push(U.pick(rs));
      });
      var dmax = U.rnd(1, 2);
      if (out.length > dmax) out = U.shuffle(out).slice(0, dmax);
      if (out.length < 2) { // getLtRole2：补 1 名新建挑战者（is_appear=0 行）
        var pool0 = D.leit.filter(function (r) { return r.is_appear == 0; });
        var t2 = U.pick(pool0);
        if (t2) { var nr = ltNewRole(S, t2); if (nr) out.push({ role: nr, table: t2.id, state: 0 }); }
      }
    } else { // getLtRole3：首次固定从 27/28 号新角色行抽 1 个
      var t3 = leitRow(U.rnd(27, 28));
      if (t3) { var nr3 = ltNewRole(S, t3); if (nr3) out.push({ role: nr3, table: t3.id, state: 0 }); }
    }
    S.lt = { role: out, idx: 0, first: !!prev.first };
    return S.lt;
  }
  function ltEnsure(S) { if (!S.lt || !S.lt.role || !S.lt.role.length) ltGetRole(S); return S.lt; }
  function ltIgnore(S, i) {
    var e = S.lt && S.lt.role[i]; if (!e) return { ok: false, msg: '没有该挑战者' };
    if (e.state !== 0) return { ok: false, msg: '该挑战已处理' };
    e.state = 3; return { ok: true };
  }
  function saveTempRole(S, role) { // 原版 saveRole：结算时把临时挑战者入册
    if (S.role.obj[role.id]) return role.id;
    if (role.new) delete role.new;
    S.role.list.push(role.id); S.role.obj[role.id] = role;
    setZmRole(S, role.zmid, role.id, role.zmpos, true);
    return role.id;
  }
  // 应战：dealWin 同玄榜（1=胜 / 2=负）→ 结算（入册、交情、jw、赌注灵石、state、first=true、本月行动天数 -1）
  function ltFight(S, i) {
    var lt = S.lt; var entry = lt && lt.role[i];
    if (!entry) return { ok: false, msg: '没有该挑战者' };
    if (entry.state !== 0) return { ok: false, msg: '该挑战已处理' };
    if ((S.actInfo.totalDays || 0) <= 0) return { ok: false, msg: '本月剩余行动天数不足' };
    var table = leitRow(entry.table); if (!table) return { ok: false, msg: '擂台数据缺失' };
    var opp = entry.role;
    var myPower = power(S), ratio = myPower / Math.max(1, opp.power);
    var t = ratio < 0.5 ? -1 : ratio < 0.9 ? 0.2 : ratio < 1 ? 0.5 : 1.1;
    var res = Math.random() < t ? 1 : 2;
    var saved = !!S.role.obj[opp.id];
    if (!saved) saveTempRole(S, opp);
    var parts = String(table['award' + res]).split('|'); var dl = Number(parts[1]) || 0;
    var newJq = Math.max(-999, Math.min(999, (opp.jq || 0) + dl));
    setRoleProp(S, opp.id, 'jq', newJq);
    var r = fmtArgs(String(table['jiaow_content' + res]), [dl > 0 ? '+' + dl : String(dl)]);
    setRoleProp(S, opp.id, 'jw', r);
    var stakeWin = 0;
    if (table.stake > 0 && res === 1) { stakeWin = table.stake * (opp.state || 1); S.base.lingshi += stakeWin; }
    entry.state = res; lt.first = true; lt.idx = i;
    S.actInfo.totalDays -= 1;
    var pool = D.leitDes[res] || D.leitDes[1] || [];
    var row = U.pick(pool);
    return { ok: true, res: res, win: res === 1, lines: row ? row.des.split('|') : [], roleId: opp.id, opp: opp, table: table, delta: dl, stakeWin: stakeWin, myPower: myPower, saved: saved };
  }

  /* ---------------- 仙道大会（WXddh1 名单 / WXddh 对决 / WXddh2 结果 / WXddh3 奖励；xxrs_xddh + xxrs_xddh_jl） ---------------- */
  function xdBlank() { return { role: [], idx: 0, state: 0, cur: 1, power: 0, old: [], res: [], awarded: false }; }
  function xdEnsure(S) { if (!S.xd || !Array.isArray(S.xd.role)) S.xd = xdBlank(); return S.xd; }
  function xdRow(id) { for (var i = 0; i < D.xddh.length; i++) if (D.xddh[i].id === id) return D.xddh[i]; return null; }
  // 原版 WXddh1.getXtRole2：在 is_appear=0 的 4 行里抽 1 行，据此新建 count 名临时对手（不入册）
  function xdNewBatch(S, count) {
    var out = []; if (count <= 0) return out;
    var pool = D.xddh.filter(function (x) { return x.is_appear == 0; });
    var row = U.pick(pool); if (!row) return out;
    var zhi = S.base.zhiwei || 1;
    for (var i = 0; i < count; i++) {
      var n = zhi + U.rnd(row.shenfen_lv1, row.shenfen_lv2); n = Math.max(1, Math.min(9, n));
      var zmlv = 1, zmid = null;
      if (row.is_zm == 9) {
        var others = (S.zm.list || []).filter(function (id) { return id != 1; });
        if (others.length) { zmid = U.pick(others); zmlv = (S.zm.obj[zmid] || {}).zmlv || 1; }
      }
      var r = initNewRole(S, zmlv, n, zmid, false);
      if (!r) continue;
      r.new = true;
      if (S.xd.old.indexOf(r.id) < 0) S.xd.old.push(r.id);
      out.push({ role: r, table: row.id, state: 0 });
    }
    return out;
  }
  // 原版 WXddh1.getXtRole1：外宗已登场未陨落弟子（>2 人时）按交情/职位匹配，抽 1 名不重复的旧识
  function xdOldRoles(S) {
    var xd = S.xd, out = [];
    var zhi = S.base.zhiwei || 1;
    var others = (S.role.list || []).filter(function (id) { var r = S.role.obj[id]; return r && !r.die && r.zmid !== S.zm.zmid; });
    if (others.length > 2) {
      var rows = D.xddh.filter(function (x) { return x.is_appear == 1; });
      others.forEach(function (id) {
        var r = S.role.obj[id], cand = [];
        rows.forEach(function (w) {
          if (w.jq1 <= r.jq && w.jq2 >= r.jq && zhi + w.shenfen_lv1 <= r.zmpos && zhi + w.shenfen_lv2 >= r.zmpos && r.zmpos <= 9) cand.push({ role: r, table: w.id, state: 0 });
        });
        if (cand.length) out.push(U.pick(cand));
      });
      if (out.length > 1) {
        out = [U.pick(out)];
        if (xd.old.indexOf(out[0].role.id) >= 0) return [];
        xd.old.push(out[0].role.id);
      }
    }
    return out;
  }
  function xdGetXtRole(S) {
    var xd = xdEnsure(S);
    var a = xdOldRoles(S);
    var b = xdNewBatch(S, 3 - a.length);
    xd.role = a.concat(b);
    return xd;
  }
  // 进入 WXddh1（init）：state 0 → 1，抽 3 名对手，记录本次仙道大会起始战力
  function xdStart(S) {
    var xd = xdEnsure(S);
    if (xd.state === 0) {
      xd.state = 1; xd.old = [];
      xdGetXtRole(S);
      if (xd.cur === 1 && xd.res.length < xd.cur) xd.power = power(S);
    }
    return xd;
  }
  function xdIsOver(S) { var xd = xdEnsure(S); return xd.res.length >= xd.cur || xd.state === 2; }
  function xdNext(S) { // WXddh1.btn_next
    var xd = xdEnsure(S);
    if (xd.state === 1) { xd.cur++; xdGetXtRole(S); return { ok: true, kind: 'next' }; }
    if (xd.state === 2) { xd.state = 3; return { ok: true, kind: 'award' }; }
    return { ok: false, msg: '当前无法继续' };
  }
  function xdSaveRole(S, role) {
    if (role.new) delete role.new;
    if (S.role.obj[role.id] || S.role.list.indexOf(role.id) >= 0) {
      var nid = S.role.list.length + 1; while (S.role.obj[nid]) nid++;
      role.id = nid;
    }
    S.role.list.push(role.id); S.role.obj[role.id] = role;
    setZmRole(S, role.zmid, role.id, role.zmpos, true);
    return role.id;
  }
  // WXddh.init + getRwd：立即结算胜负、入册、交情、剩余战力扣减、天数 -1、结局态
  function xdFight(S, idx) {
    var xd = xdEnsure(S), entry = xd.role[idx];
    if (!entry) return { ok: false, msg: '没有该对手' };
    if (entry.state !== 0) return { ok: false, msg: '该对手已挑战' };
    if (xd.state !== 1) return { ok: false, msg: '当前无法挑战' };
    if (xdIsOver(S)) return { ok: false, msg: '本场已结束' };
    if ((S.actInfo.totalDays || 0) <= 0) return { ok: false, msg: '本月剩余行动天数不足' };
    if (!(xd.power > 0)) xd.power = power(S);
    var table = xdRow(entry.table) || { id: 0, jiaow_content1: '与其交情%', jiaow_content2: '与其交情%', award1: '6|0|0|0', award2: '6|0|0|0' };
    var opp = entry.role, myPower = xd.power;
    var ratio = myPower / Math.max(1, opp.power);
    var t = ratio < 0.5 ? -1 : ratio < 0.9 ? 0.2 : ratio < 1 ? 0.5 : 1.1;
    var res = Math.random() < t ? 5 : 6; // 5 胜 / 6 负（对应 xxrs_leit_des type 5/6）
    var e = res - 4; // 1 胜 / 2 负
    var pool = D.leitDes[res] || D.leitDes[1] || [];
    var ld = U.pick(pool);
    var lines = ld ? ld.des.split('|') : [];
    if (S.role.list.indexOf(opp.id) < 0) xdSaveRole(S, opp);
    var parts = String(table['award' + e]).split('|');
    var n = Number(parts[1]) || 0;
    setRoleProp(S, opp.id, 'jq', (opp.jq || 0) + n);
    var rtext = fmtArgs(String(table['jiaow_content' + e]), [n > 0 ? '+' + n : String(n)]);
    setRoleProp(S, opp.id, 'jw', rtext);
    entry.role = S.role.obj[opp.id] || opp;
    entry.state = e;
    xd.res.push(e);
    if (e === 2) { xd.power = 0; xd.state = 2; }
    else {
      var k = U.rnd(88, 99);
      if (xd.power >= opp.power) xd.power -= opp.power * k / 100; else xd.power -= xd.power * k / 100;
      xd.power = Math.floor(xd.power); if (xd.power < 1) xd.power = 1;
      if (xd.cur === 3) xd.state = 2;
    }
    S.actInfo.totalDays -= 1;
    if (S.actInfo.totalDays <= 0) xd.state = 2;
    return { ok: true, res: res, win: res === 5, e: e, lines: lines, roleId: opp.id, myPower: myPower, oppPower: opp.power, text: rtext, delta: n, cur: xd.cur, power: xd.power, xdState: xd.state };
  }
  // WXddh3.init：按胜场结算奖励（xxrs_xddh_jl[zhiwei].award{wins} → xxrs_lingy 按 type 分组随机 1 种 × count）
  function xdAwardInfo(S) {
    var xd = xdEnsure(S);
    var wins = 0; xd.res.forEach(function (r) { if (r === 1) wins++; });
    var out = { wins: wins, ok: false, award: null };
    if (wins > 0) {
      var z = Math.max(1, Math.min(9, S.base.zhiwei || 1));
      var row = D.xddhJl.filter(function (x) { return x.id === z; })[0] || D.xddhJl[0];
      var parts = String(row ? row['award' + wins] : '').split('|');
      var kind = Number(parts[1]) || 1, count = Number(parts[3]) || 0;
      var pool = D.lingy.filter(function (x) { return x.type === kind; });
      if (pool.length && count > 0) {
        var ly = U.pick(pool);
        out.ok = true; out.award = { id: ly.id, name: ly.name, grade: ly.grade, type: ly.type, power: ly.power, count: count, kind: kind };
      }
    }
    return out;
  }
  function xdGrant(S) {
    var xd = xdEnsure(S);
    var info = xdAwardInfo(S);
    if (!xd.awarded && info.ok) {
      var a = info.award;
      S.ly[a.id] = S.ly[a.id] || { num: 0 };
      S.ly[a.id].num += a.count;
      xd.awarded = true;
    }
    return info;
  }
  function xdClose(S) { // WXddh1.btn_exit → 原版 endAct(0)：不扣天数；state==3 才从行动列表移除
    var xd = xdEnsure(S);
    var a = D.actions.filter(function (x) { return x.form === 18; })[0];
    if (!a || S.actInfo.actList.indexOf(a.id) < 0) return { ok: false };
    S.actInfo.curAction = a;
    endAct(S, 0, xd.state === 3);
    return { ok: true, removed: xd.state === 3 };
  }

  /* ---------------- 拜访（WBaifang6 进入确认 / WBaifang1 拜访对象 / WBaifang2 结果 / WBaifang3-5,7 确认） ---------------- */
  var BF_COST = 5; // 原版 ht.bfCount：加一次拜访行动消耗 5 仙玉
  function bfRow() { return D.actions.filter(function (x) { return x.form === 19; })[0] || null; }
  function bfStart(S, actionId) {
    var a = D.actions.filter(function (x) { return x.id === actionId; })[0];
    if (!a || a.form !== 19) return { ok: false, msg: '未知行动' };
    if (S.actInfo.actList.indexOf(actionId) < 0) return { ok: false, msg: '本月行动列表中已无此项' };
    if (!S.bfInfo) S.bfInfo = { role: 0, state: 0, count: 0 };
    if (S.bfInfo.state === 0 && (S.actInfo.totalDays || 0) < (a.days || 3)) return { ok: false, msg: '本月剩余行动天数不足' };
    S.actInfo.curAction = a;
    return { ok: true, needInit: S.bfInfo.state === 0 };
  }
  function bfConfirm(S) { // WBaifang6 确定：首次进入扣 3 天，置 state=1,count=1（role 清空待选）
    if (!S.actInfo.curAction || S.actInfo.curAction.form !== 19) return { ok: false, msg: '未进入拜访行动' };
    if ((S.actInfo.totalDays || 0) < 3) return { ok: false, msg: '本月剩余行动天数不足' };
    S.bfInfo.state = 1; S.bfInfo.count = 1; S.bfInfo.role = 0;
    S.actInfo.totalDays -= 3;
    return { ok: true };
  }
  function bfCancel(S) { S.actInfo.curAction = null; return { ok: true }; }
  function bfClose(S) { // WBaifang1 退出：endAct(0)；only_m 规则：count>0 时行动留在本月行动列表
    var a = (S.actInfo.curAction && S.actInfo.curAction.form === 19) ? S.actInfo.curAction : bfRow();
    S.actInfo.curAction = a;
    var keep = !!(S.bfInfo && S.bfInfo.count > 0);
    endAct(S, 0, !keep);
    return { ok: true, removed: !keep };
  }
  function bfSetRole(S, id) {
    var r = S.role.obj[id]; if (!r || r.die) return { ok: false, msg: '无法拜访该修士' };
    S.bfInfo.role = id; return { ok: true };
  }
  function bfRefresh(S) {
    if ((S.base.xianyu || 0) < BF_COST) return { ok: false, msg: '仙玉不足' };
    S.base.xianyu -= BF_COST; S.bfInfo.count = (S.bfInfo.count || 0) + 1;
    return { ok: true, count: S.bfInfo.count, cost: BF_COST };
  }
  function bfList(S) { // WYouli2 拜访选人：本宗/外宗，过滤已陨落（原版过滤 1 号宗主；本复刻宗主不占 1 号 NPC 位）
    var same = [], other = [];
    S.role.list.forEach(function (id) {
      var r = S.role.obj[id]; if (!r || r.die) return;
      if (r.zmid === S.zm.zmid) same.push(id); else other.push(id);
    });
    return { same: same, other: other };
  }
  function bfInfoOf(S) {
    var info = S.bfInfo || {}; var role = S.role.obj[info.role]; if (!role) return null;
    var zm = S.zm.obj[role.zmid] || { zmmz: '散修', zmlv: 1 };
    var posRow = zmPosRow(zm.zmlv || 1, role.zmpos) || D.zmPos[0];
    return { info: info, role: role, zm: zm, posRow: posRow, posStr: itemStrCls(ZMPOS_TXT[role.zmpos - 1] || '', posRow.grade) };
  }
  function bfBtns(S) {
    var c = bfInfoOf(S), info = S.bfInfo || {};
    var on = !!(c && info.count > 0 && !c.role.die), alive = on && !c.role.jb;
    return { can: on, alive: alive, refresh: (S.base.xianyu || 0) >= BF_COST, count: info.count || 0, cost: BF_COST };
  }
  function bfChanceT(my, opp) {
    var d = my / Math.max(1, opp), t = 0;
    if (d < 0.5) t = -1; else if (d < 0.9) t = 0.2; else if (d < 1) t = 0.5; else t = 1.1;
    return t;
  }
  function bfShowVal(e) { // 原版 MPData.getShowValue（含 >=1e5 时按 1e4 记「万」的原版行为）
    var a = 0, t = ''; e = parseFloat(e);
    if (e >= 1e20 || e <= -1e20) { a = e / 1e20; t = '垓'; }
    else if (e >= 1e16 || e <= -1e16) { a = e / 1e16; t = '京'; }
    else if (e >= 1e12 || e <= -1e12) { a = e / 1e12; t = '兆'; }
    else if (e >= 1e8 || e <= -1e8) { a = e / 1e8; t = '亿'; }
    else if (e >= 1e5 || e <= -1e5) { a = e / 1e4; t = '万'; }
    else { if (e.toString().indexOf('.') === -1) return String(e); a = e; }
    var d = a.toString().split('.');
    if (d.length > 1 && d[1].length > 1 && parseInt(d[1][1]) > 0) return d[0] + '.' + d[1][0] + d[1][1] + t;
    if (d.length > 1 && d[1].length > 0 && parseInt(d[1][0]) > 0) return d[0] + '.' + d[1][0] + t;
    return d[0] + t;
  }
  function bfHurtText(k) { return '<color=#f53838>' + (['轻伤', '重伤', '致命伤'][k - 1] || '轻伤') + '</color>'; }
  function bfHurtSelf(S, k) { S.hurtInfo.state = k; S.hurtInfo.rate = [0.7, 0.5, 0.3][k - 1]; S.hurtInfo.day = [1, 2, 4][k - 1]; }
  function bfTxiChance(S) { // 原版 btn_txi 成功率
    var c = bfInfoOf(S); if (!c) return { ok: false, p: 0 };
    var my = power(S), p = 0;
    if (my >= c.role.power / 2) p = Math.min(Math.floor(my / c.role.power * 100), 100);
    return { ok: true, p: p };
  }
  function bfJsChance(S) { // 原版 btn_js 成功率
    var c = bfInfoOf(S); if (!c) return { ok: false, p: 0 };
    var my = power(S), p = 0;
    if (my >= c.role.power) p = Math.min(Math.floor(my / c.role.power / 2 * 100), 100);
    return { ok: true, p: p };
  }
  function bfDo(S, kind) { // wh / qc / jb / tx / txi / js：改交情、写交往历史、战力/受伤/陨落，返回弹窗文案
    var c = bfInfoOf(S); if (!c) return { ok: false, msg: '尚未选择拜访对象' };
    var y = c.role, info = c.info;
    if ((info.count || 0) <= 0) return { ok: false, msg: '拜访行动次数已用完，可消耗仙玉增加次数' };
    if (y.die) return { ok: false, msg: '该修士已陨落' };
    if ((kind === 'tx' || kind === 'txi' || kind === 'js') && y.jb) return { ok: false, msg: '已结拜的修士不可挑衅、偷袭或击杀' };
    if (kind === 'qc' && y.jq < 100) return { ok: false, msg: '交情不满足条件' };
    if (kind === 'jb' && y.jq < 500) return { ok: false, msg: '交情不满足条件' };
    if (kind === 'txi' && y.jq > -100) return { ok: false, msg: '交情不满足条件' };
    if (kind === 'js' && y.jq > -500) return { ok: false, msg: '交情不满足条件' };
    if (kind === 'js' && y.zmid === S.zm.zmid) return { ok: false, msg: '不可击杀本门修士' };
    if (['wh', 'qc', 'jb', 'tx', 'txi', 'js'].indexOf(kind) < 0) return { ok: false, msg: '未知拜访行为' };
    var pre = [c.zm.zmmz, c.posStr, y.mz];
    var dlt = function (n) { return n > 0 ? '+' + n : String(n); };
    var pop = function (tpl, args) { return fmtArgs(dealJwSex(tpl, y.sex), args); };
    var hist = function (tpl, args) { setRoleProp(S, y.id, 'jw', pop(tpl, args || [])); };
    info.count--;
    if (kind === 'wh') {
      setRoleProp(S, y.id, 'jq', y.jq + 10);
      hist('登门拜访，上前对q%亲切问候，俩人交情k%', ['+10']);
      return { ok: true, kind: kind, title: '问候', text: pop('拜访[a%]b%c%，上前对q%亲切问候，俩人交情k%', pre.concat(['+10'])) };
    }
    if (kind === 'qc') {
      var win = Math.random() < bfChanceT(power(S), y.power);
      var d = Math.min(U.rnd(30, 50) * (y.state + S.base.state), 2000);
      setRoleProp(S, y.id, 'jq', y.jq + 20);
      setRoleProp(S, y.id, 'power', y.power + d);
      S.base.power += d;
      hist(win ? '登门拜访，与q%进行切磋，获得胜利，俩人交情k%' : '登门拜访，与q%进行切磋，不幸落败，俩人交情k%', ['+20']);
      var tpl = win ? '拜访[a%]b%c%，与q%进行切磋，获得胜利，俩人战力均+d%，俩人交情k%' : '拜访[a%]b%c%，与q%进行切磋，不幸落败，俩人战力均+d%，俩人交情k%';
      return { ok: true, kind: kind, title: '切磋', win: win, deltaPower: d, text: pop(tpl, pre.concat([String(d), '+20'])) };
    }
    if (kind === 'jb') {
      var s = Math.min(U.rnd(80, 120) * (y.state + S.base.state), 5000);
      setRoleProp(S, y.id, 'jq', y.jq + 50);
      setRoleProp(S, y.id, 'power', y.power + s);
      S.base.power += s;
      setRoleProp(S, y.id, 'jb', 1);
      hist('登门拜访，与q%进行结拜，俩人交情k%', ['+50']);
      return { ok: true, kind: kind, title: '结拜', deltaPower: s, text: pop('拜访[a%]b%c%，与q%进行结拜，两人战力均+d%，俩人交情k%', pre.concat([String(s), '+50'])) };
    }
    if (kind === 'tx') {
      setRoleProp(S, y.id, 'jq', y.jq - 10);
      hist('登门拜访，上前挑衅q%，俩人交情k%', ['-10']);
      return { ok: true, kind: kind, title: '挑衅', text: pop('拜访[a%]b%c%，上前挑衅q%，俩人交情k%', pre.concat(['-10'])) };
    }
    // 偷袭/击杀共用的受伤等级与战力折损随机
    var rollHurt = function () {
      var k = 3, l = 0.3 * y.power, w = 100 * Math.random();
      if (w < 50) { k = 1; l = 0.1 * y.power; } else if (w < 80) { k = 2; l = 0.2 * y.power; }
      return { k: k, l: Math.floor(l) };
    };
    if (kind === 'txi') {
      var tc = bfTxiChance(S).p, okT = 100 * Math.random() < tc, h1 = rollHurt();
      setRoleProp(S, y.id, 'jq', y.jq - 20);
      if (okT) {
        setRoleProp(S, y.id, 'power', y.power - h1.l);
        hist('登门拜访，对q%进行偷袭，偷袭成功，俩人交情k%', ['-20']);
        return { ok: true, kind: kind, title: '偷袭', win: true, hurt: h1.k, loss: h1.l, text: pop('拜访[a%]b%c%，对q%进行偷袭，偷袭成功，对方受到e%战力降低d%，俩人交情k%', pre.concat([bfHurtText(h1.k), bfShowVal(h1.l), '-20'])) };
      }
      bfHurtSelf(S, h1.k);
      hist('登门拜访，对q%进行偷袭，偷袭失败，俩人交情k%', ['-20']);
      return { ok: true, kind: kind, title: '偷袭', win: false, hurt: h1.k, text: pop('拜访[a%]b%c%，对q%进行偷袭，偷袭失败，自身受到e%，俩人交情k%', pre.concat([bfHurtText(h1.k), '-20'])) };
    }
    // js 击杀
    var jc = bfJsChance(S).p, e = 1;
    if (!(100 * Math.random() < jc)) e = jc <= 0 ? 2 : (Math.random() < 0.5 ? 2 : 3);
    if (e === 1) {
      setRoleProp(S, y.id, 'die', 1);
      hist('登门拜访，对q%进行击杀，击杀成功，q%最终陨落');
      return { ok: true, kind: kind, title: '击杀', win: true, dead: true, text: pop('拜访[a%]b%c%，对q%进行击杀，击杀成功，对方陨落', pre) };
    }
    var h2 = rollHurt();
    setRoleProp(S, y.id, 'jq', y.jq - 50);
    hist('登门拜访，对q%进行击杀，击杀失败，俩人交情k%', ['-50']);
    if (e === 2) {
      bfHurtSelf(S, h2.k);
      return { ok: true, kind: kind, title: '击杀', win: false, hurt: h2.k, text: pop('拜访[a%]b%c%，对q%进行击杀，击杀失败，自身受到e%，俩人交情k%', pre.concat([bfHurtText(h2.k), '-50'])) };
    }
    setRoleProp(S, y.id, 'power', y.power - h2.l);
    return { ok: true, kind: kind, title: '击杀', win: false, hurt: h2.k, loss: h2.l, text: pop('拜访[a%]b%c%，对q%进行击杀，虽击杀失败，但对方受到e%战力降低d%，后侥幸让q%逃跑，俩人交情k%', pre.concat([bfHurtText(h2.k), bfShowVal(h2.l), '-50'])) };
  }

  /* ---------------- 拍卖会（WPaimaihang 主窗口 / WPaimaihang1 结果；xxrs_pmh + xxrs_lucky[3]） ---------------- */
  function pmhRow() { return D.actions.filter(function (x) { return x.form === 7; })[0] || null; }
  function pmhMax(S) { var st = D.states[(S.base.state || 1) - 1] || D.states[0]; return st.pmh_num || 1; }
  function pmhLuckyRate(S) { // 原版 getLuckyRate(3)：气运落在 xxrs_lucky[type=3] 区间 → 成功率加成（小数）
    var rows = D.lucky[3] || [];
    for (var i = 0; i < rows.length; i++) { var r = rows[i]; if (r.lucky1 <= S.base.lucky && r.lucky2 >= S.base.lucky) return r.rate / 100; }
    return 0;
  }
  function pmhTables(type) {
    return type === 11 ? [D.gongPool, D.gong] : type === 12 ? [D.lingcPool, D.lingc] : type === 13 ? [D.zhucPool, D.zhuc] : type === 14 ? [D.lingqPool, D.lingq] : type === 15 ? [D.shouPool, D.shou] : [null, null];
  }
  function pmhRandAward(award) { // 原版 randAward：按 award[0] 选表、kind_pin 分组随机一件
    var tb = pmhTables(award[0]); if (!tb[0]) return null;
    var id = U.pick(tb[0][award[1] + '_' + award[2]] || []); if (id == null) return null;
    var o = tb[1][id]; if (!o) return null;
    return { type: award[0], id: id, name: o.name, kind: o.kind, pin: o.pin, grade: o.grade };
  }
  function pmhGrant(S, type, id, num) { // 原版 getTableAward：2 灵石 / 3 仙玉 / 11 功法 / 12 灵草 / 13 筑材 / 14 灵器 / 15 灵兽
    num = num || 1;
    if (type === 2) { S.base.lingshi += id; return; }
    if (type === 3) { S.base.xianyu += id; return; }
    if (type === 11) { for (var i = 0; i < num; i++) addGong(S, id); return; }
    if (type === 12 || type === 13) { addCl(S, type === 12 ? 'lc' : 'zc', id, num); return; }
    if (type === 14) { for (var j = 0; j < num; j++) addLq(S, id); return; }
    if (type === 15) { for (var k = 0; k < num; k++) addLs(S, id); return; }
  }
  // WPaimaihang.init：首次进入扣 3 天并置 state=1（再次进入当前拍卖会不重复扣）
  function pmhEnter(S, actionId) {
    var a = D.actions.filter(function (x) { return x.id === actionId; })[0];
    if (!a || a.form !== 7) return { ok: false, msg: '未知行动' };
    if (S.actInfo.actList.indexOf(actionId) < 0) return { ok: false, msg: '本月行动列表中已无此项' };
    if (!S.pmhInfo) S.pmhInfo = { rwd: [], state: 0, count: 0, isJp: false };
    if (S.pmhInfo.state !== 1) {
      if ((S.actInfo.totalDays || 0) < (a.days || 3)) return { ok: false, msg: '本月剩余行动天数不足' };
      S.pmhInfo.state = 1; S.pmhInfo.count = 0; S.pmhInfo.rwd = []; S.pmhInfo.isJp = false;
      S.actInfo.totalDays -= (a.days || 3);
    }
    S.actInfo.curAction = a;
    return { ok: true, first: true };
  }
  // WPaimaihang.dealShowData：当前场（第 count+1 场）6 张商品卡（每卡独立从该场商品池抽一行，按 need 升序）
  function pmhStage(S) {
    var info = S.pmhInfo || (S.pmhInfo = { rwd: [], state: 0, count: 0, isJp: false });
    var e = info.count + 1, max = pmhMax(S);
    var rows = D.pmh.filter(function (r) { return r.num === e; });
    var picks = [];
    for (var i = 0; i < 6; i++) { var r = U.pick(rows); if (r) picks.push(r); }
    picks.sort(function (x, y) { return x.need[1] - y.need[1]; });
    var cards = picks.map(function (r) {
      var it = pmhRandAward(r.award) || { type: r.award[0], id: 0, name: '未知物品', kind: r.award[1], pin: r.award[2], grade: 1 };
      return { item: it, needType: r.need[0], needVal: r.need[1], rate: r.rate, type: r.award[0], num: r.award[3] || 1 };
    });
    var next = D.states.filter(function (x) { return x.pmh_num === info.count + 2; })[0] || null;
    return { stage: e, max: max, cards: cards, nextState: next ? { id: next.id, name: next.name, grade: next.grade } : null, canNext: e < max };
  }
  // 原版 WPaimaihang.endAct：dealRwd（写日志 104）→ initPmhInfo → endAct(0)（移除行动、触发行动事件）
  function pmhEndAct(S) {
    var info = S.pmhInfo || { rwd: [], state: 0, count: 0, isJp: false };
    var dialogText = '';
    if (info.isJp) {
      var d = [0, 0], items = [];
      info.rwd.forEach(function (rw) {
        d[rw.costIdx] += rw.cost;
        var f = items.filter(function (x) { return x.key === rw.item.key && x.id === rw.item.id; })[0];
        if (f) f.num += rw.item.num; else items.push({ key: rw.item.key, id: rw.item.id, num: rw.item.num, name: rw.item.name, grade: rw.item.grade, kind: rw.item.kind, pin: rw.item.pin });
      });
      dialogText = '本次拍卖消耗' + (d[0] > 0 ? ' ' + d[0] + '灵石' : '') + (d[1] > 0 ? ' ' + d[1] + '仙玉' : '') + '得到' + items.map(function (it) {
        return '[' + KIND_TXT[it.kind - 1] + '级' + PIN_TXT[it.pin - 1] + ']' + itemStrCls(it.name, it.grade) + '*' + it.num;
      }).join('，');
      pushDialog(S, { key: 104, val: [d, items] });
    }
    S.pmhInfo = { rwd: [], state: 0, count: 0, isJp: false };
    var a = pmhRow();
    if (a && S.actInfo.actList.indexOf(a.id) >= 0) { S.actInfo.curAction = a; endAct(S, 0); }
    return dialogText;
  }
  var KIND_TXT = ['黄', '玄', '地', '天', '帝'], PIN_TXT = ['下品', '中品', '上品', '极品', '变异'];
  // WPaimaihang.btn_confirm → WPaimaihang1.init：扣款 → count++ → 逐张判定（成功发奖并记 rwd，失败返还）→ 终场 endAct
  function pmhConfirm(S, picks) {
    var info = S.pmhInfo;
    if (!info || info.state !== 1) return { ok: false, msg: '当前不在拍卖会中' };
    if (!picks || !picks.length) return { ok: false, msg: '请先选择要竞拍的物品' };
    var cost = [0, 0];
    picks.forEach(function (c) { cost[c.needType === 2 ? 0 : 1] += c.needVal; });
    if (cost[0] > S.base.lingshi) return { ok: false, msg: '灵石不足' };
    if (cost[1] > S.base.xianyu) return { ok: false, msg: '仙玉不足' };
    S.base.lingshi -= cost[0]; S.base.xianyu -= cost[1];
    info.count++;
    info.isJp = true;
    var lucky = pmhLuckyRate(S);
    var results = picks.map(function (c) {
      var win = Math.random() < c.rate / 100 + lucky;
      if (win) {
        pmhGrant(S, c.type, c.item.id, c.num);
        info.rwd.push({ costIdx: c.needType - 2, cost: c.needVal, item: { key: c.type, id: c.item.id, num: c.num, name: c.item.name, grade: c.item.grade, kind: c.item.kind, pin: c.item.pin } });
      } else pmhGrant(S, c.needType, c.needVal, 1);
      return { win: win, needType: c.needType, needVal: c.needVal, name: c.item.name, grade: c.item.grade, num: c.num, text: '竞拍' + itemStrCls(c.item.name, c.item.grade) + '*' + c.num + (win ? '成功' : '失败返还' + c.needVal) };
    });
    var max = pmhMax(S), count = info.count, final = count >= max;
    var labelDes = final ? (count >= 5 ? '本次拍卖会结束,离开拍卖会' : '当前境界无法进入下一场，离开拍卖会') : '进入下一场';
    var dialogText = '';
    if (final) { info.state = 2; dialogText = pmhEndAct(S); }
    return { ok: true, results: results, labelDes: labelDes, final: final, count: count, max: max, dialogText: dialogText };
  }
  function pmhNext(S) { // WPaimaihang.btn_next：count++ 进入下一场
    var info = S.pmhInfo;
    if (!info || info.state !== 1) return { ok: false, msg: '当前不在拍卖会中' };
    if (info.count + 1 >= pmhMax(S)) return { ok: false, msg: '当前境界无法进入下一场' };
    info.count++;
    return { ok: true };
  }
  function pmhExit(S) { // WPaimaihang.btn_exit：进行中退出 → endAct；否则无操作
    var info = S.pmhInfo;
    if (!info || info.state !== 1) return { ok: true, ended: false };
    info.state = 2;
    return { ok: true, ended: true, dialogText: pmhEndAct(S) };
  }

  /* ---------------- 游历（WYouli1 同伴 / WYouli 事件 / WYouli4 汇总；xxrs_youl + xxrs_youl_rate） ---------------- */
  var YL_REFUSE = ['对方找了个理由，拒绝了你的邀请', '对方以身体不适为由，拒绝了你的邀请', '对方以另有要事处理，拒绝了你的邀请', '对方认为最近天气糟糕，拒绝了你的邀请', '对方犹豫再三后，拒绝了你的邀请'];
  function ylBlank() {
    return { role: [], roleCount: 0, refuse: [], rwd: [], state: 0, event: [], days: 0, day: 0, des: [], sexType: 0, pending: null };
  }
  function ylEnsure(S) {
    if (!S.ylInfo || typeof S.ylInfo.state !== 'number') S.ylInfo = ylBlank();
    var y = S.ylInfo, arr = ['role', 'refuse', 'rwd', 'event', 'des'];
    arr.forEach(function (k) { if (!Array.isArray(y[k])) y[k] = []; });
    if (!('pending' in y)) y.pending = null;
    if (typeof y.roleCount !== 'number') y.roleCount = 0;
    if (typeof y.day !== 'number') y.day = 0;
    if (typeof y.days !== 'number') y.days = 0;
    if (typeof y.sexType !== 'number') y.sexType = 0;
    return y;
  }
  function ylRateRow(id) { for (var i = 0; i < D.youlRate.length; i++) if (D.youlRate[i].id === id) return D.youlRate[i]; return null; }
  // 原版 gtable.xxrs_youl_rate.getById(form, 1)：按 form 分组取该组第 1 行（form=3→id10 意外，form=2→id9 交情）
  function ylRateByForm(form) { for (var i = 0; i < D.youlRate.length; i++) if (D.youlRate[i].form === form) return D.youlRate[i]; return null; }
  function ylAction() { return D.actions.filter(function (x) { return x.form === 9; })[0] || null; }
  function ylBegin(S, actionId) { // WYouli1.init：打开出发前选同伴窗口（不扣天）
    var a = D.actions.filter(function (x) { return x.id === actionId; })[0];
    if (!a || a.form !== 9) return { ok: false, msg: '未知行动' };
    if (S.actInfo.actList.indexOf(actionId) < 0) return { ok: false, msg: '本月行动列表中已无此项' };
    var yl = ylEnsure(S);
    S.actInfo.curAction = a;
    if (yl.state === 0) yl.days = a.days || 15;
    return { ok: true, state: yl.state, days: yl.days };
  }
  function ylCancel(S) { if (S.actInfo.curAction && S.actInfo.curAction.form === 9) S.actInfo.curAction = null; return { ok: true }; }
  function ylInviteList(S) { // 原版 WYouli1.getRoleList：本宗/外宗中交情 > 0 的已登场修士
    var same = [], other = [];
    S.role.list.forEach(function (id) {
      var r = S.role.obj[id]; if (!r || r.die) return;
      if ((r.jq || 0) <= 0) return;
      (r.zmid === S.zm.zmid ? same : other).push(id);
    });
    return { same: same, other: other };
  }
  function ylInvite(S, slotIdx, roleId) { // WYouli2→WYouli1.setInvite：checkInvite 概率 + 性别类型记录
    var yl = ylEnsure(S), role = S.role.obj[roleId];
    if (!role || role.die) return { ok: false, msg: '对方无法同行' };
    if ((role.jq || 0) <= 0) return { ok: false, msg: '交情不足' };
    if (!(slotIdx >= 0 && slotIdx <= 2)) return { ok: false, msg: '同伴位置无效' };
    if (yl.role[slotIdx]) return { ok: false, msg: '该位置已有同伴' };
    if (yl.role.indexOf(roleId) >= 0 || yl.refuse.indexOf(roleId) >= 0) return { ok: false, msg: '已邀请过该同伴' };
    if ((yl.roleCount || 0) >= 3) return { ok: false, msg: '同伴已满' };
    var t = Math.abs((role.state || 1) - (S.base.state || 1));
    var d = t <= 4 ? 0.2 : t <= 8 ? 0.4 : t <= 12 ? 0.6 : t <= 16 ? 0.8 : 0.99;
    if (Math.random() < d) {
      yl.role[slotIdx] = roleId;
      var same = role.sex === S.base.sex;
      if (yl.sexType === 0) yl.sexType = same ? 1 : 2;
      else if (yl.sexType === 1) { if (!same) yl.sexType = 3; }
      else if (yl.sexType === 2) { if (same) yl.sexType = 3; }
      yl.roleCount = (yl.roleCount || 0) + 1;
      return { ok: true, accepted: true, roleId: roleId, role: role, sexType: yl.sexType };
    }
    yl.refuse.push(roleId);
    return { ok: true, accepted: false, roleId: roleId, role: role, text: U.pick(YL_REFUSE) };
  }
  function ylMakeEvent(S) { // 原版 getNewEvent：随机 1~3 个 form=1 图标槽 → 洗牌成 3 槽
    var ev = [null, null, null];
    var a = U.rnd(1, 3), pool = D.youlRate.filter(function (r) { return r.form === 1; });
    for (var t = 0; t < a; t++) {
      var d = U.rnd(1, 10000), row = null;
      for (var i = 0; i < pool.length; i++) if (pool[i].rate1 <= d && d <= pool[i].rate2) { row = pool[i]; break; }
      if (row) ev[t] = { id: row.id, state: 0 };
    }
    return U.shuffle(ev);
  }
  function ylOpen(S) { // WYouli.init：未结束时生成新一批待选事件；已结束时清空待选
    var yl = ylEnsure(S);
    yl.pending = yl.state === 2 ? null : ylMakeEvent(S);
    return yl;
  }
  function ylRewardInfo(S, a, shouId) { // 原版 MData.dealRewardInfo2
    switch (a[0]) {
      case 1: return a[1] * ((S.base.xiuweiRadio || 0) / 100);
      case 2: case 3: case 5: case 6: return a[1];
      case 4: { var sh = D.shou[shouId]; return sh ? [sh.award[2], a[1]] : null; }
      case 11: { var g = [], i; for (i = 0; i < a[3]; i++) { var gp = D.gongPool[a[1] + '_' + a[2]] || []; if (gp.length) g.push(U.pick(gp)); } return g; }
      case 12: { var lp = D.lingcPool[a[1] + '_' + a[2]] || []; return lp.length ? [U.pick(lp), a[3]] : null; }
      case 13: { var zp = D.zhucPool[a[1] + '_' + a[2]] || []; return zp.length ? [U.pick(zp), a[3]] : null; }
      case 14: { var q = [], j; for (j = 0; j < a[3]; j++) { var qp2 = D.lingqPool[a[1] + '_' + a[2]] || []; if (qp2.length) q.push(U.pick(qp2)); } return q; }
      case 16: { var yy = [], z; for (z = 0; z < a[3]; z++) { var yp = D.yihPool[a[1] + '_' + a[2]] || []; if (yp.length) yy.push(U.pick(yp)); } return yy; }
    }
    return null;
  }
  function ylAddRwd(yl, idx) { if (!yl.rwd) yl.rwd = []; if (!yl.rwd[idx]) yl.rwd[idx] = []; return yl.rwd[idx]; }
  function ylGrant(S, type, val, n, yl) { // 原版 WYouli.getRwd + getTableAward
    if (val == null) return;
    switch (type) {
      case 1: S.base.xiuwei += val; ylAddRwd(yl, 0).push(val); break;
      case 2: S.base.lingshi += val; ylAddRwd(yl, 1).push(val); break;
      case 3: S.base.xianyu += val; ylAddRwd(yl, 2).push(val); break;
      case 4: addCl(S, 'lh', val[0], val[1]); ylAddRwd(yl, 5).push([val[0], val[1]]); break;
      case 5: S.base.power += val; ylAddRwd(yl, 3).push(val); break;
      case 6: if (n != null && S.role.obj[n]) setRoleProp(S, n, 'jq', (S.role.obj[n].jq || 0) + val); break;
      case 11: val.forEach(function (id) { addGong(S, id); ylAddRwd(yl, 7).push(id); }); break;
      case 12: addCl(S, 'lc', val[0], val[1]); ylAddRwd(yl, 4).push([val[0], val[1]]); break;
      case 13: addCl(S, 'zc', val[0], val[1]); ylAddRwd(yl, 6).push([val[0], val[1]]); break;
      case 14: val.forEach(function (id) { addLq(S, id); ylAddRwd(yl, 8).push(id); }); break;
    }
  }
  function ylItemInfo(type, id) {
    switch (type) {
      case 4: return D.shouhe[id]; case 11: return D.gong[id]; case 12: return D.lingc[id]; case 13: return D.zhuc[id]; case 14: return D.lingq[id];
    }
    return null;
  }
  function ylEventText(S, r, val, n) { // 原版 WYouli.getEventText（替换 k%/t%/m%/b%/d%/p%）
    var d = String(r.content), type = r.type;
    if (d.indexOf('k%') >= 0) d = d.replace('k%', typeof val === 'number' ? String(val) : (val && val[1] != null ? String(val[1]) : ''));
    if (d.indexOf('t%') >= 0) {
      var sh = D.shou[r.shou_id]; if (sh) d = d.replace('t%', itemStrCls(sh.name, sh.grade));
    }
    if (d.indexOf('m%') >= 0 && n != null) {
      var cr = S.role.obj[n]; if (cr) d = d.replace(/m%/g, '<u>' + itemStrCls(cr.mz, 1) + '</u>');
    }
    if (d.indexOf('b%') >= 0) {
      var it = ylItemInfo(type, val && val[0] != null ? val[0] : val);
      if (it) {
        var nm = itemStrCls(it.name, it.grade);
        if (it.kind && it.pin) nm = '[' + KIND_TXT[it.kind - 1] + '级' + PIN_TXT[it.pin - 1] + ']' + nm;
        d = d.replace('b%', nm);
      }
    }
    if (d.indexOf('d%') >= 0 && Array.isArray(val)) d = d.replace('d%', String(val[1]));
    if (d.indexOf('p%') >= 0) d = d.replace('p%', itemStrCls('游历结束', 6));
    return d;
  }
  function ylPick(S, e) { // 原版 WYouli.dealEvent：点选待选槽 → 判定事件 → 发奖/文本/耗时/受伤/下一批
    var yl = ylEnsure(S);
    if (yl.state === 2) return { ok: false, msg: '本次游历已结束' };
    if (!yl.pending) yl.pending = ylMakeEvent(S);
    var pending = yl.pending, slot = pending[e];
    if (!slot) return { ok: false };
    // 先按原版判定是否把本槽替换：form=3 组第 1 行 id10（意外/受伤，需 day>=min_day；10%）→ 否则 form=2 组第 1 行 id9（同伴交情，需有同伴；10%）
    var a = 3, t, d3 = ylRateByForm(3);
    if (d3 && yl.day >= d3.min_day) { t = U.rnd(1, 10000); if (d3.rate1 <= t && t <= d3.rate2) slot.id = d3.id; else a--; } else a--;
    if (a === 2) {
      if ((yl.roleCount || 0) > 0) { var d2 = ylRateByForm(2); t = U.rnd(1, 10000); if (d2 && d2.rate1 <= t && t <= d2.rate2) slot.id = d2.id; else a--; } else a--;
    }
    var rr = ylRateRow(slot.id); if (!rr) return { ok: false };
    var type = rr.type, pool = D.youl[type] || [];
    var o = type === 6 ? yl.sexType : 3;
    var st = S.base.state || 1;
    var cands = pool.filter(function (r) {
      return r.state1 <= st && st <= r.state2 && (yl.days - yl.day) >= r.day && ((yl.roleCount || 0) + 1) === r.form && (o === 3 || r.is_sex === o);
    });
    if (!cands.length) return { ok: false, msg: '没有合适的事件' }; // 原版：无候选时本次点击无效、不消耗
    var r = U.pick(cands);
    for (var k = 0; k < pending.length; k++) if (pending[k]) pending[k].state = k === e ? 1 : 2;
    yl.event.push(pending);
    // 原版 dealRwd：is_end==0 才发奖；form>1 时选同伴
    var a2 = String(r.award).split('|').map(Number), val = null, n = null;
    if (r.is_end === 0) {
      val = ylRewardInfo(S, a2, r.shou_id);
      if (r.form > 1) {
        var rs = (yl.role || []).filter(function (x) { return x != null && S.role.obj[x]; });
        if (r.is_sex === 1) rs = rs.filter(function (id) { return S.role.obj[id].sex === S.base.sex; });
        else if (r.is_sex === 2) rs = rs.filter(function (id) { return S.role.obj[id].sex !== S.base.sex; });
        if (rs.length) n = rs[U.rnd(0, rs.length - 1)];
      }
      ylGrant(S, type, val, n, yl);
      if (type === 6 && n != null) setRoleProp(S, n, 'jw', String(r.jiaow_content)); // 原版 setRoleProp(n,'jw',s[2])
    }
    var text = ylEventText(S, r, val, n);
    yl.des.push(text);
    S.actInfo.totalDays -= (r.day || 0);
    yl.day += (r.day || 0);
    if (yl.day >= yl.days || r.is_end > 0) yl.state = 2;
    if (r.is_end > 1) bfHurtSelf(S, r.is_end - 1);
    yl.pending = yl.state === 2 ? null : ylMakeEvent(S);
    return { ok: true, text: text, round: pending, isEnd: r.is_end, state: yl.state, day: yl.day, days: yl.days, row: r, type: type, picked: e };
  }
  function ylSummary(S) { // 原版 WYouli4.setRwdText
    var yl = ylEnsure(S), w = yl.rwd || [], p = '', i, j;
    function sum(arr) { var t2 = 0; for (var k = 0; k < arr.length; k++) t2 += (Number(arr[k]) || 0); return t2; }
    var labels = ['修为', '灵石', '仙玉', '宗门贡献'];
    for (i = 0; i < 4; i++) { if (w[i] && w[i].length) { var v = sum(w[i]); if (v > 0) p += v + labels[i] + ' '; } }
    var KEY = { 4: 12, 5: 4, 6: 13, 7: 11, 8: 14 };
    for (var idx = 4; idx <= 8; idx++) {
      var d = w[idx]; if (!d || !d.length) continue;
      var items = [];
      if (idx <= 6) {
        for (j = 0; j < d.length; j++) {
          var a = d[j]; if (!a) continue;
          var f = null; for (i = 0; i < items.length; i++) if (items[i].id === a[0]) { f = items[i]; break; }
          if (f) f.num += a[1]; else items.push({ key: KEY[idx], id: a[0], num: a[1] });
        }
      } else {
        for (j = 0; j < d.length; j++) if (d[j]) items.push({ key: KEY[idx], id: d[j], num: 0 });
      }
      var s = '';
      for (i = 0; i < items.length; i++) {
        var it = items[i];
        var tb = it.key === 12 ? D.lingc : it.key === 4 ? D.shouhe : it.key === 13 ? D.zhuc : it.key === 11 ? D.gong : D.lingq;
        var row = tb[it.id]; if (!row) continue;
        s += itemStrCls(row.name, row.grade) + (it.num ? '*' + it.num : '') + ' ';
      }
      if (s) p += s;
    }
    return p;
  }
  function ylEnd(S) { // 原版 WYouli.endYl：清空游历状态 + endAct(0)（0 天、only_m 移除 924、可能触发行动事件）
    S.ylInfo = ylBlank();
    var a = ylAction();
    if (a && S.actInfo.actList.indexOf(a.id) >= 0) S.actInfo.curAction = a;
    endAct(S, 0);
    return { ok: true };
  }

  /* ---------------- 秘境（WMijing1 列表 / WMijing 探索 / WMijing2 破阵 / WMijing3 开箱 / WMijing4 遇怪·老怪·遭遇·遇险） ---------------- */
  function mjBlank() { return { mjList: [], state: 0, event: [], day: 0, days: 0, idx: 0, power: 0, pk: null, poz: null }; }
  function mjEnsure(S) {
    if (!S.mjInfo || typeof S.mjInfo.state !== 'number') S.mjInfo = mjBlank();
    var m = S.mjInfo;
    if (!Array.isArray(m.mjList)) m.mjList = [];
    if (!Array.isArray(m.event)) m.event = [];
    ['day', 'days', 'idx', 'power'].forEach(function (k) { if (typeof m[k] !== 'number') m[k] = 0; });
    if (m.pk === undefined) m.pk = null;
    if (m.poz === undefined) m.poz = null;
    if (m.state > 0 && m.state < 3 && (S.actInfo.totalDays || 0) <= 0) m.state = 3; // 原版 WMijing.updateDay
    return m;
  }
  function mjAction() { return D.actions.filter(function (x) { return x.form === 11; })[0] || null; }
  function mjRow(id) { for (var i = 0; i < D.mij.length; i++) if (D.mij[i].id === id) return D.mij[i]; return null; }
  function mjCur(S) { var m = mjEnsure(S); return mjRow(m.mjList[m.idx] && m.mjList[m.idx].id); }
  function mjSetData(S) { // 原版 WMijing1.setMjData：1 个已解锁秘境必出 + 其余按 rate 概率最多 5 个
    var m = mjEnsure(S);
    if (m.mjList.length) return m.mjList;
    var st = S.base.state || 1;
    var a = D.mij.filter(function (r) { return r.min_state <= st; });
    var t = a.length ? U.pick(a).id : 1;
    var e = [];
    D.mij.forEach(function (r) { if (r.id !== t && 100 * Math.random() < r.rate) e.push(r.id); });
    var w = Math.min(5, e.length);
    e = U.shuffle(e).slice(0, w);
    m.mjList = [{ id: t, state: 0 }].concat(e.map(function (id) { return { id: id, state: 0 }; }));
    return m.mjList;
  }
  function mjListInfo(S) {
    var m = mjEnsure(S); mjSetData(S);
    var out = [];
    m.mjList.forEach(function (slot, idx) {
      var row = mjRow(slot.id); if (!row) return;
      var i = slot.state;
      if (i === 0 && ((S.base.state || 1) < row.min_state || (S.actInfo.totalDays || 0) < row.days)) i = 2;
      out.push({ idx: idx, id: slot.id, row: row, state: slot.state, disp: i, canEnter: i === 0 });
    });
    return out;
  }
  function mjEnter(S, idx) {
    var m = mjEnsure(S); mjSetData(S);
    var slot = m.mjList[idx]; if (!slot) return { ok: false, msg: '没有该秘境' };
    var row = mjRow(slot.id); if (!row) return { ok: false, msg: '秘境数据缺失' };
    if (slot.state !== 0) return { ok: false, msg: '该秘境已探索过' };
    if ((S.base.state || 1) < row.min_state) return { ok: false, msg: '境界不足，无法进入' };
    if ((S.actInfo.totalDays || 0) < row.days) return { ok: false, msg: '本月剩余行动天数不足' };
    slot.state = 1; m.idx = idx; m.days = row.days; m.day = 0; m.state = 1; m.power = power(S); m.event = []; m.pk = null; m.poz = null;
    var a = mjAction(); if (a && S.actInfo.actList.indexOf(a.id) >= 0) S.actInfo.curAction = a;
    return { ok: true, row: row, days: row.days, power: m.power };
  }
  function mjEventType(S) { // 原版 WMijing.dealEvent：1e4 随机落在 xxrs_mij_type 的 rate1..rate2
    var d = U.rnd(1, 10000);
    for (var i = 0; i < D.mijType.length; i++) { var r = D.mijType[i]; if (r.rate1 <= d && d <= r.rate2) return r.type; }
    return 1;
  }
  function mjItemText(S, type, val, isBox) { // 原版 WMijing3/4.getEventText 的 x% 替换片段
    if (val == null) return '';
    if (typeof val === 'number') {
      if (!isBox) return String(val);
      var suf = type === 1 ? '修为' : type === 2 ? '灵石' : type === 3 ? '仙玉' : '';
      return String(val) + suf;
    }
    var it = ylItemInfo(type, val[0]); if (!it) return '';
    var nm = itemStrCls(it.name, it.grade);
    if (it.kind && it.pin) nm = '[' + KIND_TXT[it.kind - 1] + '级' + PIN_TXT[it.pin - 1] + ']' + nm;
    if (isBox) { if (val[1] && val[1] > 0) nm += '*' + val[1]; }
    else if (type === 12 || type === 13) nm += 'x' + val[1];
    return nm;
  }
  function mjGrant(S, type, val) { // 原版 WMijing3/4.getRwd + getTableAward
    if (val == null) return;
    switch (type) {
      case 1: S.base.xiuwei += val; break;
      case 2: S.base.lingshi += val; break;
      case 3: S.base.xianyu += val; break;
      case 4: addCl(S, 'lh', val[0], val[1]); break;
      case 5: S.base.power += val; break;
      case 11: val.forEach(function (id) { addGong(S, id); }); break;
      case 12: addCl(S, 'lc', val[0], val[1]); break;
      case 13: addCl(S, 'zc', val[0], val[1]); break;
      case 14: val.forEach(function (id) { addLq(S, id); }); break;
    }
  }
  function mjEndEvent(S, text, a, failCode) { // 原版 WMijing.endEvent
    var m = mjEnsure(S), ai = S.actInfo;
    var d = a;
    if (d > ai.totalDays) d = ai.totalDays;
    m.event.push([text, null]);
    if (m.day + d >= m.days) { d = m.days - m.day; m.state = 3; }
    m.day += d; ai.totalDays -= d;
    var st = m.state;
    if (ai.totalDays <= 0) { ai.totalDays = 0; m.state = 3; }
    if (failCode && st < failCode) m.state = failCode;
    return { added: d, state: m.state, day: m.day };
  }
  function mjPozInfo(S) { // 原版 WMijing2.init
    var m = mjEnsure(S), mij = mjCur(S); if (!mij) return null;
    var all = D.mijPoz[String(mij.grade)] || [];
    var pool = all.filter(function (r) { return (m.days - m.day) >= r.day; });
    if (!pool.length) pool = all;
    if (!pool.length) return null;
    var r = U.pick(pool);
    var aw = String(r.award).split('|').map(Number);
    var xiuwei = ylRewardInfo(S, aw);
    m.poz = { id: r.id, day: r.day, right: r.right, xiuwei: xiuwei };
    return { id: r.id, name: r.name, day: r.day, answers: [r.answer1, r.answer2, r.answer3], right: r.right, pic: r.pic, xiuwei: xiuwei };
  }
  function mjPozRes(S, i) { // 原版 WMijing2.dealRes
    var m = mjEnsure(S), pz = m.poz; if (!pz) return { ok: false, msg: '没有破阵事件' };
    var win = i === pz.right, txt, fail = null;
    if (win) { S.base.xiuwei += pz.xiuwei; txt = '[耗时' + pz.day + '天]破阵成功，修为+' + pz.xiuwei; }
    else { fail = 2; txt = '[耗时' + pz.day + '天]破阵失败，被传送至秘境外'; }
    m.poz = null;
    var r = mjEndEvent(S, txt, pz.day, fail);
    return { ok: true, win: win, text: txt, day: pz.day, fail: fail, state: r.state, added: r.added };
  }
  function mjBoxRes(S) { // 原版 WMijing3.dealRes
    var m = mjEnsure(S), mij = mjCur(S); if (!mij) return { ok: false, msg: '秘境数据缺失' };
    var pool = D.mijBox[String(mij.grade)] || []; if (!pool.length) return { ok: false, msg: '没有宝箱数据' };
    var d = U.rnd(1, 10000);
    var row = pool.filter(function (r) { return r.rate1 <= d && d <= r.rate2; })[0] || pool[0];
    var aw = String(row.award).split('|').map(Number), type = aw[0];
    var val = ylRewardInfo(S, aw);
    if (type !== 0) mjGrant(S, type, val);
    var n = 1;
    var text = '[耗时' + n + '天]开箱得到' + (type === 0 ? '' : mjItemText(S, type, val, true));
    var r = mjEndEvent(S, text, n, null);
    return { ok: true, text: text, day: n, type: type, val: val, state: r.state, added: r.added };
  }
  var MJ_PK_TITLE = ['遇怪', '老怪', '遭遇', '遇险'];
  function mjPkInfo(S, type) { // 原版 WMijing4.init + updateUI
    var m = mjEnsure(S), mij = mjCur(S); if (!mij) return null;
    var pool = D.mijPk[mij.grade + '_' + type] || []; if (!pool.length) return null;
    var pk = U.pick(pool);
    var fits = (D.mijPkFit[pk.id] || []).map(function (f) {
      return { id: f.id, type: f.type, name: f.name, day: f.day, rate: f.rate, award: f.award, content1: f.content1, content2: f.content2, power1: f.power1, power2: f.power2, curPower: f.type === 3 ? 0 : U.rnd(f.power1, f.power2) };
    });
    m.pk = { pkId: pk.id, type: type, fits: fits.map(function (f) { return { id: f.id, curPower: f.curPower }; }) };
    return { pkId: pk.id, name: pk.name, title: MJ_PK_TITLE[type - 2] || '遇怪', fits: fits, power: m.power };
  }
  function mjPkRes(S, btnIdx) { // 原版 WMijing4.dealRes
    var m = mjEnsure(S), pk = m.pk; if (!pk) return { ok: false, msg: '没有遭遇事件' };
    var raw = (D.mijPkFit[pk.pkId] || [])[btnIdx], cached = pk.fits[btnIdx];
    if (!raw || !cached) return { ok: false, msg: '没有该选项' };
    var i = raw.day, fail = null;
    if (raw.type === 1 || raw.type === 2) {
      if (m.day + i > m.days) { i = m.days - m.day; fail = 3; }
      if (m.power - cached.curPower < 0) fail = 4;
      m.power -= cached.curPower;
    } else if (raw.type === 3) {
      if (100 * Math.random() > raw.rate) fail = 5;
    }
    var r = '[耗时' + i + '天]', val = null, type = 0;
    if (fail) r += raw.content2;
    else {
      if (String(raw.award) !== '0' && String(raw.award) !== '') {
        var o = String(raw.award).split('|').map(Number);
        val = ylRewardInfo(S, o); type = Number(o[0]);
        if (type !== 0) mjGrant(S, type, val);
      }
      r += val == null ? String(raw.content1) : String(raw.content1).replace('x%', mjItemText(S, type, val, false));
    }
    m.pk = null;
    var res = mjEndEvent(S, r, raw.day, fail);
    return { ok: true, text: r, fail: fail, day: raw.day, added: res.added, state: res.state, win: !fail, type: raw.type, val: val };
  }
  function mjFinish(S) { // 原版 WMijing.endMj：清空本次探索 + endAct(0)（移除 926、可能触发行动事件）；mjList 保留到月初
    var m = mjEnsure(S);
    m.state = 0; m.event = []; m.day = 0; m.days = 0; m.idx = 0; m.power = 0; m.pk = null; m.poz = null;
    var a = mjAction();
    if (a && S.actInfo.actList.indexOf(a.id) >= 0) S.actInfo.curAction = a;
    endAct(S, 0);
    return { ok: true };
  }

  /* ---------------- 宗门试炼（WZongmensl1 开始 / WZongmensl 主窗 / WZongmensl2 失败 / WZongmensl3 领奖；xxrs_shilian + xxrs_shilian_fit） ---------------- */
  function slBlank(maxlv) { return { start: 0, cur: 0, max: 0, rwd: [[], [], [], [], [], []], curId: 0, state: 0, maxlv: maxlv || 0 }; }
  function slEnsure(S) {
    if (!S.slInfo || typeof S.slInfo.state !== 'number') S.slInfo = slBlank();
    var s = S.slInfo;
    if (typeof s.maxlv !== 'number') s.maxlv = 0;
    if (!Array.isArray(s.rwd) || s.rwd.length !== 6) s.rwd = [[], [], [], [], [], []];
    ['start', 'cur', 'max', 'curId', 'state'].forEach(function (k) { if (typeof s[k] !== 'number') s[k] = 0; });
    return s;
  }
  function slResetMonth(S) { var s = slEnsure(S); return slBlank(s.maxlv); } // 原版 initSlInfo：重置但保留 maxlv
  function slAction() { return D.actions.filter(function (x) { return x.form === 10; })[0] || null; }
  function slShilian(id) {
    for (var k in D.shilian) { var arr = D.shilian[k]; for (var i = 0; i < arr.length; i++) if (arr[i].id === id) return arr[i]; }
    return null;
  }
  function slRankInfo(S) {
    var s = slEnsure(S), zm = (S.zm && S.zm.obj && (S.zm.obj[S.zm.zmid] || S.zm.obj[1])) || null;
    var zmlv = (zm && zm.zmlv) || 1, st = stRow(S);
    var a = Math.max(1, s.maxlv - 10), t = 0;
    var keys = Object.keys(D.shilian).map(Number).sort(function (x, y) { return x - y; });
    for (var i = 0; i < keys.length; i++) {
      var arr = D.shilian[keys[i]]; if (!arr || !arr.length) continue;
      var first = arr[0];
      if (!(zmlv >= first.zm_lv && (S.base.state || 1) >= first.min_state)) break;
      t = first.num;
    }
    if (!t) t = a;
    return { ok: true, zmlv: zmlv, state: S.base.state || 1, zmlvText: '当前宗门 ' + zmlv + '级', stateRich: itemStrCls(st ? st.name : '', st ? st.grade : 0), a: a, t: t, rankText: '本次可闯第' + a + '~' + t + '关', maxlv: s.maxlv };
  }
  function slBegin(S) {
    var s = slEnsure(S), r = slRankInfo(S);
    s.start = r.a; s.cur = r.a; s.max = r.t; s.state = 1; s.curId = 0; s.localRwd = null;
    var a = slAction(); if (a && S.actInfo.actList.indexOf(a.id) >= 0) S.actInfo.curAction = a;
    return { ok: true, start: s.start, cur: s.cur, max: s.max };
  }
  function slSetRwd(arr, type, val) {
    var t = 0;
    if (type === 1) t = 1; else if (type === 12) t = 2; else if (type === 13) t = 3; else if (type === 11) t = 4; else if (type === 14) t = 5;
    if (!arr[t]) arr[t] = [];
    if (type < 10) arr[t].push(val);
    else if (t > 3) { for (var i = 0; i < val.length; i++) arr[t].push(val[i]); }
    else arr[t].push(val);
  }
  function slRowReward(S, row) {
    var list = [[], [], [], [], [], []], items = [];
    for (var k = 1; k <= 3; k++) {
      var raw = row['award' + k];
      if (!raw || String(raw) === '0') continue;
      var t = String(raw).split('|').map(Number), v = ylRewardInfo(S, t);
      if (v == null) continue;
      slSetRwd(list, t[0], v); items.push({ type: t[0], val: v });
    }
    return { list: list, items: items };
  }
  function slRewardText(rwd) {
    if (!rwd) return '';
    var parts = [];
    function sum(a) { var n = 0; for (var i = 0; i < (a || []).length; i++) if (a[i]) n += a[i]; return n; }
    var s0 = sum(rwd[0]); if (s0 > 0) parts.push(s0 + '宗门贡献');
    var s1 = sum(rwd[1]); if (s1 > 0) parts.push(s1 + '修为');
    function merged(list, tbl) {
      var by = {}, order = [];
      (list || []).forEach(function (p) { if (!p) return; var id = p[0], num = p[1] || 0; if (by[id] == null) { by[id] = 0; order.push(id); } by[id] += num; });
      order.forEach(function (id) { var it = tbl[id]; if (!it) return; var nm = itemStrCls(it.name, it.grade); if (by[id]) nm += '*' + by[id]; parts.push(nm); });
    }
    merged(rwd[2], D.lingc); merged(rwd[3], D.zhuc);
    (rwd[4] || []).forEach(function (id) { if (id == null) return; var it = D.gong[id]; if (it) parts.push(itemStrCls(it.name, it.grade)); });
    (rwd[5] || []).forEach(function (id) { if (id == null) return; var it = D.lingq[id]; if (it) parts.push(itemStrCls(it.name, it.grade)); });
    return parts.join(' ');
  }
  function slRate(S) {
    var s = slEnsure(S), p = power(S), fits = D.shilianFit[s.curId] || [];
    for (var i = 0; i < fits.length; i++) {
      var f = fits[i];
      if (p >= f.power1 && p <= f.power2) return { rate: U.rnd(f.rate1, f.rate2) / 100, row: f };
    }
    return { rate: 0, row: null };
  }
  function slStage(S) { // 原版 WZongmensl.init + updateCurData
    var s = slEnsure(S);
    var totalText = slRewardText(s.rwd);
    if (s.state !== 1 && s.state !== 2 && s.state !== 3) {
      return { ok: true, state: s.state, cur: s.cur, max: s.max, curId: s.curId, row: null, content1: '', subRich: '', form: 0, reward: [[], [], [], [], [], []], rewardText: '', totalText: totalText, totalRwd: s.rwd, rate: 0, ratePct: 0, rateText: '' };
    }
    if (s.curId <= 0) {
      var pool = D.shilian[String(s.cur)] || []; if (!pool.length) return { ok: false, msg: '试炼数据缺失' };
      s.curId = U.pick(pool).id;
    }
    var row = slShilian(s.curId); if (!row) return { ok: false, msg: '试炼数据缺失' };
    var rr = slRowReward(S, row);
    if (s.state === 1) {
      var local = JSON.parse(JSON.stringify(s.rwd));
      rr.items.forEach(function (it) { slSetRwd(local, it.type, it.val); });
      s.localRwd = local;
    }
    var r = s.state === 1 ? slRate(S) : { rate: 0, row: null }, pct = Math.round(100 * r.rate);
    if (s.state === 1) s.curRate = r.rate;
    var subRich = '', shou = null;
    if (row.form === 1) {
      shou = D.shou[row.shou_id] || null;
      if (shou) subRich = '[' + KIND_TXT[shou.kind - 1] + '级' + PIN_TXT[shou.pin - 1] + ']' + itemStrCls(shou.name, shou.grade) + '幻象';
    } else subRich = String(row.content2 || '');
    return { ok: true, state: s.state, cur: s.cur, max: s.max, curId: s.curId, row: row, content1: String(row.content1 || ''), subRich: subRich, form: row.form, shou: shou, reward: rr.list, rewardText: slRewardText(rr.list), totalText: totalText, totalRwd: s.rwd, rate: r.rate, ratePct: pct, rateText: s.state === 1 ? ('成功率 ' + pct + '%') : '' };
  }
  function slNext(S) { // 原版 WZongmensl 的 btn_next 判定与结算
    var s = slEnsure(S);
    if (s.state !== 1) return { ok: false, msg: '当前无法闯关' };
    var rate = typeof s.curRate === 'number' ? s.curRate : slRate(S).rate, win = Math.random() < rate; s.curRate = null;
    if (win) {
      if (s.localRwd) s.rwd = JSON.parse(JSON.stringify(s.localRwd));
      s.cur += 1;
      if (s.cur <= s.max) { s.curId = 0; s.state = 1; }
      else { s.cur = s.max; s.state = 2; }
    } else s.state = 3;
    s.localRwd = null;
    return { ok: true, win: win, state: s.state, cur: s.cur, max: s.max, curId: s.curId, rate: rate, ratePct: Math.round(100 * rate) };
  }
  function slGrant(S) { // 原版 WZongmensl3.getRwd
    var s = slEnsure(S), rwd = s.rwd || [], got = { devote: 0, xiuwei: 0, lc: 0, zc: 0, gf: 0, lq: 0 };
    function sum(a) { var n = 0; for (var i = 0; i < (a || []).length; i++) if (a[i]) n += a[i]; return n; }
    var d0 = sum(rwd[0]); if (d0 > 0) { S.base.devote += d0; got.devote = d0; }
    var d1 = sum(rwd[1]); if (d1 > 0) { S.base.xiuwei += d1; got.xiuwei = d1; }
    (rwd[2] || []).forEach(function (p) { if (p) { addCl(S, 'lc', p[0], p[1]); got.lc += p[1] || 0; } });
    (rwd[3] || []).forEach(function (p) { if (p) { addCl(S, 'zc', p[0], p[1]); got.zc += p[1] || 0; } });
    (rwd[4] || []).forEach(function (id) { if (id != null) { addGong(S, id); got.gf++; } });
    (rwd[5] || []).forEach(function (id) { if (id != null) { addLq(S, id); got.lq++; } });
    return { ok: true, got: got, text: slRewardText(rwd) };
  }
  function slEnd(S) { // 原版 WZongmensl.btn_exit：日志 105 + 更新 maxlv + 重置 slInfo + endAct（扣 5 天、移除行动 925、可触发行动事件）
    var s = slEnsure(S);
    var e = s.cur - 1; if (s.state === 2) e = s.cur;
    var v0 = s.start, v1 = e;
    pushDialog(S, { key: 105, val: [v0, v1] });
    if (s.maxlv < e) s.maxlv = e;
    var maxlv = s.maxlv;
    S.slInfo = slBlank(maxlv);
    var a = slAction();
    if (a) { S.actInfo.curAction = a; endAct(S, 5); }
    return { ok: true, start: v0, end: v1, maxlv: maxlv, text: v0 > v1 ? '本次宗门试炼，未通过任何关卡' : (v0 === v1 ? '本次宗门试炼，通过第' + v0 + '关' : '本次宗门试炼，通过第' + v0 + '~' + v1 + '关') };
  }

  /* ---------------- 藏宝阁（WCangbaoge1 进入 / WCangbaoge 摸宝 / WCangbaoge2 结果） ---------------- */
  function cbgAction() { return D.actions.filter(function (x) { return x.form === 13; })[0] || null; }
  function cbgBlank() { return { rwd: [], count: -1, isVideo: false }; }
  function cbgEnsure(S) {
    if (!S.cbgInfo || typeof S.cbgInfo.count !== 'number') S.cbgInfo = cbgBlank();
    var c = S.cbgInfo;
    if (!Array.isArray(c.rwd)) c.rwd = [];
    if (typeof c.isVideo !== 'boolean') c.isVideo = false;
    return c;
  }
  function cbgPos(S) { // 原版 zwInfo（xxrs_zm_position 当前职位行）
    var pos = zmPosRow(S.zm.zmlv || 1, S.base.zhiwei || 1) || D.zmPos[0];
    return { pos: pos, baowNum: pos.baow_num || 0, richName: itemStrCls(pos.shenfen || '', pos.grade || 1), shenfen: pos.shenfen || '' };
  }
  function cbgBaowUp(id) { // 对齐 MTable xxrs_baow_up 分组：list / maxLv / num = 1 + Σnum
    var list = D.baowUp[id] || [], t = 1;
    list.forEach(function (u) { t += u.num || 0; });
    return { list: list, maxLv: list.length, num: t };
  }
  function cbgConfirm(S) { // WCangbaoge1.btn_confirm
    var c = cbgEnsure(S), p = cbgPos(S);
    c.rwd = []; c.count = p.baowNum; c.isVideo = false;
    return { ok: true, count: c.count };
  }
  function cbgDraw(S) { // WCangbaoge.getRwd
    var c = cbgEnsure(S);
    if (c.count <= 0) return { ok: false, msg: '没有可摸宝次数' };
    if (!c.rwd.length && (S.actInfo.totalDays || 0) < 5) return { ok: false, msg: '本月剩余行动天数不足' }; // shortcut: 原版直接减为负；这里在首次摸宝前拦住
    var zmlv = S.zm.zmlv || 1, pool = null, kk;
    for (kk in D.cangbg) { var n = kk.split('_'); if (zmlv >= Number(n[0]) && zmlv <= Number(n[1])) { pool = D.cangbg[kk]; break; } }
    if (!pool || !pool.length) return { ok: false, msg: '藏宝阁数据缺失' };
    var e = U.pick(pool).baow_id;
    var s = D.baow[e]; if (!s) return { ok: false, msg: '宝物数据缺失' };
    var o = S.bw[e], lv = o ? (o.lv || 1) : 1, k = (o ? (o.num || 0) : 0) + 1;
    var up = cbgBaowUp(e), w = true;
    if (lv < up.maxLv) { for (var m = 0; m < lv; m++) k += (up.list[m] && up.list[m].num) || 0; if (k < up.num) w = false; }
    var r = 0, got = null;
    if (w) { r = s.return || 0; S.base.xianyu += r; }
    else { if (S.bw[e]) S.bw[e].num = (S.bw[e].num || 0) + 1; else S.bw[e] = { id: e, num: 0, lv: 1 }; got = S.bw[e]; }
    if (!c.rwd.length) S.actInfo.totalDays -= 5; // 原版：首次摸宝才扣 5 天
    c.rwd.push([e, r]);
    c.count -= 1;
    var desc = (up.list[0] && up.list[0].des) || '';
    return { ok: true, baowId: e, name: s.name, grade: s.grade, desc: desc, returnJade: r, bw: got, count: c.count, rwdLen: c.rwd.length, totalDays: S.actInfo.totalDays };
  }
  function cbgVideo(S) { // WCangbaoge.lay_btn/btn_video 回调（本复刻无广告：直接 +2 次，每次进入仅一次）
    var c = cbgEnsure(S);
    if (c.isVideo || c.count !== 0) return { ok: false, msg: '当前不能增加摸宝次数' };
    c.isVideo = true; c.count = 2;
    return { ok: true, count: c.count };
  }
  function cbgEnd(S) { // WCangbaoge.endAct：写日志 15 + 重置 + endAct(0)（移除 928、可触发行动事件）
    var c = cbgEnsure(S), txt = '进入藏宝阁，摸宝得到';
    c.rwd.forEach(function (it, i) { var b = D.baow[it[0]]; if (!b) return; txt += (i > 0 ? '，' : '') + itemStrCls(b.name, b.grade); });
    pushDialog(S, { key: 15, val: txt });
    c.rwd = []; c.count = -1; c.isVideo = false;
    var a = cbgAction();
    if (a && S.actInfo.actList.indexOf(a.id) >= 0) S.actInfo.curAction = a;
    endAct(S, 0);
    return { ok: true, text: txt };
  }

  /* ---------------- 宗门产业（WZongmenchanye 主窗 / WZongmenchanye1 结果；xxrs_zmcy） ---------------- */
  function cyAction() { return D.actions.filter(function (x) { return x.form === 14; })[0] || null; }
  function cyRow(id) {
    for (var k in D.zmcy) { var a = D.zmcy[k] || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; }
    return null;
  }
  function cyRate(S, multiple) { // 原版 getCurRate：min(1, floor(100 * 战力 / (境界标准战力 * 倍率)) / 100)
    var st = stRow(S) || { power: 1 };
    var base = st.power || 1;
    var r = power(S) / (base * (multiple || 1));
    r = Math.floor(100 * r) / 100;
    if (r > 1) r = 1;
    return r;
  }
  function cyCur(S) {
    var c = S.cyInfo; if (!c) return null;
    var row = cyRow(c.id); if (!row) return null;
    var pct = Math.round(100 * c.rate);
    return { ok: true, id: c.id, row: row, event: row.event, labor: row.labor, multiple: row.multiple, award: row.award, rate: c.rate, ratePct: pct, rateText: '成功率' + pct + '%', day: c.day };
  }
  function cyBegin(S) { // WZongmenchanye.init：按当前职位抽一条产业事件
    var zhiwei = S.base.zhiwei || 1;
    var pool = D.zmcy[zhiwei] || D.zmcy[String(zhiwei)];
    if (!pool || !pool.length) { S.cyInfo = null; return { ok: false, msg: '宗门产业数据缺失' }; }
    var row = U.pick(pool);
    var rate = cyRate(S, row.multiple);
    var a = cyAction();
    S.cyInfo = { id: row.id, rate: rate, day: a ? a.days : 3 };
    return cyCur(S);
  }
  function cyFight(S) { // 原版 getRwd：Math.random() < 成功率 + 气运(4)加成
    var c = S.cyInfo; if (!c) return { ok: false, msg: '请先开始宗门产业' };
    var row = cyRow(c.id); if (!row) return { ok: false, msg: '宗门产业数据缺失' };
    var win = Math.random() < c.rate + luckyRate(S, 4);
    var data = null;
    if (win) {
      var aw = String(row.award).split('|').map(Number);
      data = [ylRewardInfo(S, aw), U.rnd(row.salary1, row.salary2)];
    }
    return { ok: true, win: win, data: data, id: c.id, row: row, rate: c.rate, ratePct: Math.round(100 * c.rate) };
  }
  function cySettle(S, win, data) { // 原版 actBack：日志 16 + 贡献/月俸 + endAct(day)
    var c = S.cyInfo; if (!c) return { ok: false, msg: '没有进行中的宗门产业' };
    var row = cyRow(c.id); if (!row) return { ok: false, msg: '宗门产业数据缺失' };
    var d = row.event + '，' + row.labor + (win ? '成功，' : '失败，');
    var got = 0, sal = 0;
    if (win) {
      got = Number(data && data[0]) || 0; sal = Number(data && data[1]) || 0;
      S.base.devote += got; S.base.cysalary = (S.base.cysalary || 0) + sal;
      d += '宗门贡献+' + got + '，月俸+' + sal;
    } else d += '请提升战力增加成功率';
    pushDialog(S, { key: 16, val: d });
    var day = c.day || 3; S.cyInfo = null;
    var a = cyAction(); if (a && S.actInfo.actList.indexOf(a.id) >= 0) S.actInfo.curAction = a;
    endAct(S, day);
    return { ok: true, text: d, devote: got, salary: sal, day: day };
  }
  function cySkip(S) { // 原版 lay_btn/btn_end：day=0 → endAct(0)（移除行动 929，不扣天）
    S.cyInfo = null;
    var a = cyAction(); if (a && S.actInfo.actList.indexOf(a.id) >= 0) S.actInfo.curAction = a;
    endAct(S, 0);
    return { ok: true };
  }

  /* ---------------- 深渊魔窟（WSymk1 列表 / WSymk 战斗 / WSymk2 逃跑 / WSymk3 击杀 / WSymk4 异火 / WSymk5 炼化；xxrs_symk + xxrs_symk_xm） ---------------- */
  function mkBlank() { return { mkList: [], state: 0, event: [], idx: 0, xm: null, curDay: 0, rate1: 0, rate2: 0, award: 0 }; }
  function mkEnsure(S) {
    if (!S.mkInfo || typeof S.mkInfo.state !== 'number') S.mkInfo = mkBlank();
    var m = S.mkInfo;
    if (!Array.isArray(m.mkList)) m.mkList = [];
    if (!Array.isArray(m.event)) m.event = [];
    if (m.xm === undefined) m.xm = null;
    if (m.award === undefined) m.award = 0;
    ['idx', 'curDay', 'rate1', 'rate2'].forEach(function (k) { if (typeof m[k] !== 'number') m[k] = 0; });
    return m;
  }
  function mkAction() { return D.actions.filter(function (x) { return x.form === 16; })[0] || null; }
  function mkAll() { var out = []; for (var k in D.symk) out = out.concat(D.symk[k]); return out; }
  function mkRow(id) { var all = mkAll(); for (var i = 0; i < all.length; i++) if (all[i].id === id) return all[i]; return null; }
  function mkSetData(S) { // 原版 WSymk1.setMkData：同秘境 setMjData
    var m = mkEnsure(S); if (m.mkList.length) return m.mkList;
    var st = S.base.state || 1, cand = [];
    for (var k in D.symk) { if (Number(k) <= st) { var a = D.symk[k]; for (var i = 0; i < a.length; i++) cand.push(a[i].id); } }
    var t = cand.length ? U.pick(cand) : 1;
    var e = [];
    mkAll().forEach(function (r) { if (r.id !== t && 100 * Math.random() < r.rate) e.push(r.id); });
    var w = Math.min(5, e.length); e = U.shuffle(e).slice(0, w);
    m.mkList = [{ id: t, state: 0 }].concat(e.map(function (id) { return { id: id, state: 0 }; }));
    return m.mkList;
  }
  function mkListInfo(S) {
    var m = mkEnsure(S); mkSetData(S);
    var out = [];
    m.mkList.forEach(function (slot, idx) {
      var row = mkRow(slot.id); if (!row) return;
      var i = slot.state;
      if (i === 0 && ((S.base.state || 1) < row.min_state || (S.actInfo.totalDays || 0) < row.days)) i = 2;
      out.push({ idx: idx, id: slot.id, row: row, state: slot.state, disp: i, canEnter: i === 0 });
    });
    return out;
  }
  function mkCur(S) { // 原版 WSymk.init：成败率 = 战力/敌战力*100（逃跑 ×2），上限 100
    var m = mkEnsure(S); if (!m.xm) return { ok: false, msg: '没有进行中的魔窟战斗' };
    var e = m.xm, myP = power(S), opp = Math.max(1, e.power || 1);
    var r1 = Math.floor(myP / opp * 100); if (r1 > 100) r1 = 100;
    var r2 = Math.floor(myP / opp * 100 * 2); if (r2 > 100) r2 = 100;
    m.rate1 = r1; m.rate2 = r2;
    var st = D.states[Math.max(1, Math.min(D.states.length, e.state || 1)) - 1] || D.states[0];
    return { ok: true, xm: e, stateName: st.name, stateGrade: st.grade, stateRich: itemStrCls(st.name, st.grade), myPower: myP, rate1: r1, rate2: r2, rate1Text: '成功率 ' + r1 + '%', rate2Text: '成功率 ' + r2 + '%' };
  }
  function mkEnter(S, idx) { // 原版 WSymk1 btn_jr：扣 days 天 + 随机生成敌人 xm
    var m = mkEnsure(S); mkSetData(S);
    var slot = m.mkList[idx]; if (!slot) return { ok: false, msg: '没有该魔窟' };
    var row = mkRow(slot.id); if (!row) return { ok: false, msg: '魔窟数据缺失' };
    if (slot.state !== 0) return { ok: false, msg: '该魔窟已探索过' };
    if ((S.base.state || 1) < row.min_state) return { ok: false, msg: '境界不足，无法进入' };
    if ((S.actInfo.totalDays || 0) < row.days) return { ok: false, msg: '本月剩余行动天数不足' };
    var pool = D.symkXm[slot.id] || []; if (!pool.length) return { ok: false, msg: '魔窟数据缺失' };
    var t = U.pick(pool);
    var awStr = Math.random() < 0.5 ? t.award1 : t.award2;
    m.state = 1; m.idx = idx; slot.state = 1;
    m.xm = { id: t.id, mk_id: t.mk_id, name: t.name, grade: t.grade, state: U.rnd(t.state1, t.state2), power: U.rnd(t.power1, t.power2), award: String(awStr).split('|').map(Number), des: t.des };
    m.curDay = row.days; m.award = 0;
    S.actInfo.totalDays -= row.days;
    var a = mkAction(); if (a && S.actInfo.actList.indexOf(a.id) >= 0) S.actInfo.curAction = a;
    return mkCur(S);
  }
  function mkKill(S) { // 原版 WSymk dealRes(1) → WSymk3
    var c = mkCur(S); if (!c.ok) return c;
    var m = mkEnsure(S), win = 100 * Math.random() < m.rate1;
    if (win) {
      var v = ylRewardInfo(S, m.xm.award);
      var id = v && v.length ? v[0] : 0;
      m.award = id;
      var y = id ? D.yih[id] : null, st = stRow(S) || {};
      return { ok: true, win: true, award: id, yh: y || null, count: S.yh.list.length, max: st.yih_num || 0, pinText: y ? (KIND_TXT[y.kind - 1] + '级' + PIN_TXT[y.pin - 1]) : '' };
    }
    var hurt = Math.random() < 0.5;
    if (hurt) bfHurtSelf(S, 2);
    return { ok: true, win: false, hurt: hurt, text: hurt ? '击杀失败，你身受<color=#f53838>重伤</color>' : '击杀失败，邪魔不再追击，你毫发无伤！' };
  }
  function mkEscape(S) { // 原版 WSymk dealRes(2) → WSymk2
    var c = mkCur(S); if (!c.ok) return c;
    var m = mkEnsure(S), win = 100 * Math.random() < m.rate2;
    if (!win) bfHurtSelf(S, 2);
    return { ok: true, win: win, text: win ? '逃跑成功，你毫发无伤' : '逃跑失败，身受<color=#f53838>重伤</color>', label: win ? '逃跑成功' : '逃跑失败' };
  }
  function mkShoufu(S) { // 原版 WSymk3 btn_sf：未满 → 收服异火入包；已满 → 走异火列表炼化
    var m = mkEnsure(S), id = m.award, y = id ? D.yih[id] : null;
    if (!y) return { ok: false, msg: '没有可收服的异火' };
    var st = stRow(S) || {}, max = st.yih_num || 0;
    if (S.yh.list.length < max) {
      S.yh.list.push(id); recalc(S);
      return { ok: true, full: false, id: id, yh: y, count: S.yh.list.length, max: max };
    }
    return { ok: true, full: true, id: id, yh: y, count: S.yh.list.length, max: max };
  }
  function mkLihuaNew(S) { // 原版 WSymk3 btn_lh：未入包的异火直接炼化为战力
    var m = mkEnsure(S), id = m.award, y = id ? D.yih[id] : null;
    if (!y) return { ok: false, msg: '没有可炼化的异火' };
    S.base.power += (y.lh_power || 0); recalc(S);
    return { ok: true, id: id, power: y.lh_power || 0, name: y.name };
  }
  function mkYhInfo(S) { // 原版 WSymk4.init
    var st = stRow(S) || {};
    var list = S.yh.list.map(function (id) { var y = D.yih[id]; if (!y) return null; return { id: id, name: y.name, grade: y.grade, kind: y.kind, pin: y.pin, power: y.power, lh_power: y.lh_power, pinText: KIND_TXT[y.kind - 1] + '级' + PIN_TXT[y.pin - 1] }; }).filter(Boolean);
    var max = st.yih_num || 0, rich = itemStrCls(st.name || '', st.grade || 1);
    return { ok: true, list: list, count: list.length, max: max, stateRich: rich, desc: rich + '境界最多可拥有 ' + list.length + '/' + max + '异火' };
  }
  function mkLihuaOwn(S, id) { // 原版 WChuwj.redYh：移除已有异火并加战力
    var y = D.yih[id]; if (!y) return { ok: false, msg: '异火数据缺失' };
    var i = S.yh.list.indexOf(id); if (i < 0) i = S.yh.list.indexOf(Number(id));
    if (i < 0) return { ok: false, msg: '未拥有该异火' };
    S.yh.list.splice(i, 1);
    S.base.power += (y.lh_power || 0); recalc(S);
    return { ok: true, id: id, power: y.lh_power || 0, name: y.name, count: S.yh.list.length };
  }
  function mkFinish(S) { // 原版 WSymk.btn_exit：initMkInfo + endAct(0)
    mkEnsure(S);
    var a = mkAction();
    S.mkInfo = mkBlank();
    if (a && S.actInfo.actList.indexOf(a.id) >= 0) S.actInfo.curAction = a;
    endAct(S, 0);
    return { ok: true };
  }

  /* ---------------- 宗门禁地（WZmjd 主窗 / WZmjd1 击杀妖魔 / WZmjd2 破阵；xxrs_zmjd* + 神器） ---------------- */
  var JD_TXT = [
    '进入禁地/被宗主发现/被其臭骂了一顿/罚你面壁{0}天',
    '进入禁地/触发隐藏机关/意外发现神秘宝盒/上前查看',
    '进入禁地/四处摸索/发现一处练功宝地/在此修炼上{0}天',
    '进入禁地/封印在禁地的妖魔/突然挣脱了封印/出现在你面前',
    '进入禁地/误入先辈所布下的/诛仙剑阵/陷入危机'
  ];
  function jdBlank() { return { state: 0, type: 0, days: 0, event: {} }; }
  function jdEnsure(S) {
    if (!S.jdInfo || typeof S.jdInfo.state !== 'number') S.jdInfo = jdBlank();
    var j = S.jdInfo;
    if (typeof j.type !== 'number') j.type = 0;
    if (typeof j.days !== 'number') j.days = 0;
    if (!j.event || typeof j.event !== 'object') j.event = {};
    return j;
  }
  function jdAction() { return D.actions.filter(function (x) { return x.form === 17; })[0] || null; }
  function jdInGroup(key, st) { var n = String(key).split('_'); return st >= Number(n[0]) && st <= Number(n[1]); }
  function jdGroupPick(S, table) {
    var st = S.base.state || 1;
    for (var k in table) { if (jdInGroup(k, st)) return table[k]; }
    return null;
  }
  function jdRatePick(rows, c1, c2) {
    if (!rows || !rows.length) return null;
    var a = U.rnd(1, 10000);
    for (var i = 0; i < rows.length; i++) { if (rows[i][c1] <= a && a <= rows[i][c2]) return rows[i]; }
    return null;
  }
  function jdEventType(S) {
    var a = U.rnd(1, 10000);
    for (var i = 0; i < D.zmjd.length; i++) { var r = D.zmjd[i]; if (r.rate1 <= a && a <= r.rate2) return r.id; }
    return 1;
  }
  function jdDealEvent(S) { // 原版 WZmjd.dealEvent
    var e = jdEventType(S), ev = {}, st = S.base.state || 1;
    if (e === 2) {
      ev.award = null;
      var hit = jdRatePick(jdGroupPick(S, D.zmjdBh), 'rate1', 'rate2');
      if (hit) ev.award = hit.award;
    } else if (e === 3) {
      ev.power = null; ev.xw = null;
      var hit3 = jdRatePick(jdGroupPick(S, D.zmjdLgbd), 'rate1', 'rate2');
      if (hit3) {
        var aw3 = String(hit3.award).split('|').map(Number);
        ev.xw = ylRewardInfo(S, aw3); ev.power = hit3.power;
      }
    } else if (e === 4) {
      ev.ym = {};
      var rows4 = jdGroupPick(S, D.zmjdYm);
      if (rows4 && rows4.length) {
        var p = U.pick(rows4);
        ev.ym = { id: p.id, name: p.name, grade: p.grade, power: U.rnd(p.power1, p.power2), state: U.rnd(p.state3, p.state4) };
      }
    } else if (e === 5) {
      ev.zf = { id: 1, name: '', grade: 1, rate1: 0, rate2: 0 };
      var rows5 = jdGroupPick(S, D.zmjdZf);
      if (rows5 && rows5.length) {
        var h5 = U.pick(rows5);
        ev.zf.id = h5.id; ev.zf.name = h5.name; ev.zf.grade = h5.grade;
        var pzs = D.zmjdPz[h5.id] || [];
        var p0 = power(S);
        for (var z = 0; z < pzs.length; z++) {
          if (p0 >= pzs[z].power1 && p0 <= pzs[z].power2) { ev.zf.rate1 = U.rnd(pzs[z].rate3, pzs[z].rate4); ev.zf.rate2 = U.rnd(pzs[z].rate1, pzs[z].rate2); break; }
        }
      }
    }
    return { type: e, event: ev };
  }
  function jdBegin(S) { // WZmjd.init：state==0 时触发事件、扣 5 天
    var j = jdEnsure(S);
    if (j.state === 0) {
      var a = jdAction();
      j.state = 1;
      var de = jdDealEvent(S);
      j.type = de.type; j.event = de.event;
      j.days = a ? a.days : 5;
      S.actInfo.totalDays -= j.days;
      if (a && S.actInfo.actList.indexOf(a.id) >= 0) S.actInfo.curAction = a;
    }
    return { ok: true, state: j.state, type: j.type, days: j.days, event: j.event };
  }
  function jdLines(S) {
    var j = jdEnsure(S), tpl = JD_TXT[Math.max(0, Math.min(4, (j.type || 1) - 1))];
    return tpl.split('/').map(function (s, i) {
      var out = s.replace('{0}', String(j.days || 0));
      if (j.event && j.event.zf && i === 2) out = itemStrCls(j.event.zf.name || '', j.event.zf.grade || 1);
      return out;
    });
  }
  function jdType2Info(S) {
    var j = jdEnsure(S), award = j.event && j.event.award;
    if (!award) return { ok: false, msg: '神盒数据缺失' };
    var t = String(award).split('|').map(Number);
    var d = t[0], i = ylRewardInfo(S, t);
    if (d <= 3) return { ok: true, sz: true, d: d, num: i, award: award };
    var id = Array.isArray(i) ? i[0] : i;
    var row = null, up = null;
    if (d === 11) { row = D.gong[id]; up = D.gongUp ? D.gongUp[id] : null; }
    else if (d === 14) { row = D.lingq[id]; up = D.lingqUp ? D.lingqUp[id] : null; }
    else if (d === 12) { row = D.lingc[id]; }
    else if (d === 13) { row = D.zhuc[id]; }
    if (!row) return { ok: true, sz: false, d: d, id: id, wp: { name: '', type: 1, pinText: '', power: 0 } };
    var pw = 0;
    if (up) { var u0 = Array.isArray(up) ? up[0] : null; if (u0) pw = u0.power || 0; }
    return { ok: true, sz: false, d: d, id: id, wp: { name: itemStrCls(row.name || '', row.grade || 1), type: row.type || 1, kind: row.kind || 0, pin: row.pin || 0, pinText: (row.kind ? KIND_TXT[row.kind - 1] + '级' + PIN_TXT[row.pin - 1] : ''), power: pw } };
  }
  function jdType3Info(S) {
    var j = jdEnsure(S), ev = j.event || {};
    return { ok: true, xw: ev.xw || 0, power: ev.power || 0 };
  }
  function jdType4Info(S) {
    var j = jdEnsure(S), ym = j.event && j.event.ym;
    if (!ym) return { ok: false, msg: '妖魔数据缺失' };
    var st = D.states[Math.max(1, Math.min(D.states.length, ym.state || 1)) - 1] || D.states[0];
    var p = power(S), opp = Math.max(1, ym.power || 1);
    var r1 = Math.floor(p / opp * 100); if (r1 > 100) r1 = 100;
    var r2 = Math.floor(p / opp * 100 * 2); if (r2 > 100) r2 = 100;
    return { ok: true, ym: ym, stateName: st.name, stateGrade: st.grade, rate1: r1, rate2: r2, rate1Text: '成功率 ' + r1 + '%', rate2Text: '成功率 ' + r2 + '%', myPower: p };
  }
  function jdType5Info(S) {
    var j = jdEnsure(S), zf = j.event && j.event.zf;
    if (!zf) return { ok: false, msg: '剑阵数据缺失' };
    return { ok: true, zf: zf, rate1: zf.rate1 || 0, rate2: zf.rate2 || 0, rate1Text: '成功率 ' + (zf.rate1 || 0) + '%', rate2Text: '成功率 ' + (zf.rate2 || 0) + '%' };
  }
  function jdRewardByType(S, d, i) {
    switch (d) {
      case 1: S.base.xiuwei += i; break;
      case 2: S.base.lingshi += i; break;
      case 3: S.base.xianyu += i; break;
      case 4: if (i) addCl(S, 'lh', i[0], i[1]); break;
      case 5: S.base.power += i; break;
      case 6: S.base.lucky = (S.base.lucky || 0) + i; break;
      case 11: (i || []).forEach(function (id) { addGong(S, id); }); break;
      case 12: if (i) addCl(S, 'lc', i[0], i[1]); break;
      case 13: if (i) addCl(S, 'zc', i[0], i[1]); break;
      case 14: (i || []).forEach(function (id) { addLq(S, id); }); break;
      case 15: (i || []).forEach(function (id) { addLs(S, id); }); break;
    }
  }
  function jdEnd(S, hide) {
    var j = jdEnsure(S);
    j.state = 0;
    var a = jdAction();
    if (a && S.actInfo.actList.indexOf(a.id) >= 0) S.actInfo.curAction = a;
    endAct(S, 0);
    return { ok: true, hidden: hide !== false };
  }
  function jdConfirm(S) {
    var j = jdEnsure(S);
    if (j.type === 2) {
      var info = jdType2Info(S);
      if (info.ok && j.event.award) {
        var t = String(j.event.award).split('|').map(Number);
        jdRewardByType(S, t[0], ylRewardInfo(S, t));
      }
    } else if (j.type === 3) {
      var ev = j.event || {};
      S.base.xiuwei += (ev.xw || 0); S.base.power += (ev.power || 0);
    }
    jdEnd(S, true);
    return { ok: true };
  }
  function jdPickSq(S, weightRow) {
    if (!weightRow) return 0;
    var total = 0, i, ws = [];
    for (i = 1; i <= 6; i++) { var w = Number(weightRow['award_grade' + i + '_rate']) || 0; ws.push(w); total += w; }
    if (total <= 0) return 0;
    var r = U.rnd(1, total), acc = 0, grade = 1;
    for (i = 0; i < 6; i++) { acc += ws[i]; if (r <= acc) { grade = i + 1; break; } }
    var pool = D.shenqGrade[grade] || D.shenqGrade[String(grade)] || [];
    if (!pool.length) return 0;
    return U.pick(pool).id;
  }
  function jdZfRow(id) {
    for (var k in D.zmjdZf) { var a = D.zmjdZf[k]; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; }
    return null;
  }
  function jdResult(S, win, sqId, kind) {
    if (win) {
      var d = D.shenq[sqId];
      if (!d) return { ok: false, msg: '神器数据缺失' };
      var ups = D.shenqUp[sqId] || [];
      var power0 = (ups[0] && ups[0].power) || 0;
      var owned = !!S.sq[sqId];
      var jade = 0;
      if (owned) { jade = d.return || 0; S.base.xianyu += jade; }
      else { S.sq[sqId] = { id: sqId, lv: 1 }; recalc(S); }
      return { ok: true, win: true, sqId: sqId, name: d.name, grade: d.grade, power: power0, converted: owned, jade: jade };
    }
    var hurt = Math.random() < 0.5;
    if (hurt) bfHurtSelf(S, 2);
    var text;
    if (kind === 'pz') text = hurt ? '破阵失败，你身受<color=#f53838>重伤</color>' : '破阵失败，被同门救下，你毫发无伤！';
    else text = hurt ? '击杀失败，你身受<color=#f53838>重伤</color>' : '击杀失败，妖魔不再追击，你毫发无伤！';
    return { ok: true, win: false, hurt: hurt, text: text };
  }
  function jdYmFight(S, escape) {
    var j = jdEnsure(S), ym = j.event && j.event.ym;
    if (!ym) return { ok: false, msg: '妖魔数据缺失' };
    var c = jdType4Info(S);
    if (escape) {
      var winE = 100 * Math.random() < c.rate2;
      if (!winE) bfHurtSelf(S, 2);
      var rr = { ok: true, kind: 'escape', win: winE, label: winE ? '逃跑成功' : '逃跑失败', text: winE ? '逃跑成功，你毫发无伤' : '逃跑失败，身受<color=#f53838>重伤</color>' };
      jdEnd(S, false);
      return rr;
    }
    var win = 100 * Math.random() < c.rate1;
    var res;
    if (win) res = jdResult(S, true, jdPickSq(S, D.zmjdYmL[ym.id] || D.zmjdYmL[String(ym.id)]), 'kill');
    else res = jdResult(S, false, 0, 'kill');
    res.kind = 'result'; res.source = 'kill';
    jdEnd(S, false);
    return res;
  }
  function jdZfFight(S, escape) {
    var j = jdEnsure(S), zf = j.event && j.event.zf;
    if (!zf) return { ok: false, msg: '剑阵数据缺失' };
    if (escape) {
      var winE = 100 * Math.random() < (zf.rate2 || 0);
      if (!winE) bfHurtSelf(S, 2);
      var rr = { ok: true, kind: 'escape', win: winE, label: winE ? '逃跑成功' : '逃跑失败', text: winE ? '逃跑成功，你毫发无伤' : '逃跑失败，身受<color=#f53838>重伤</color>' };
      jdEnd(S, false);
      return rr;
    }
    var win = 100 * Math.random() < (zf.rate1 || 0);
    var res;
    if (win) res = jdResult(S, true, jdPickSq(S, jdZfRow(zf.id)), 'pz');
    else res = jdResult(S, false, 0, 'pz');
    res.kind = 'result'; res.source = 'pz';
    jdEnd(S, false);
    return res;
  }

  /* ---------------- 玩家公开快照（在线排行榜/擂台/拜访等公共数据的最小集合；格式见 docs/snapshot-format.md） ---------------- */
  function publicSnapshot(S, extra) {
    extra = extra || {};
    var b = S.base, bd = bodyOf(S), st = stRow(S);
    var zr = zmPosRow(S.zm.zmlv || 1, b.zhiwei) || D.zmPos[0];
    return {
      schema: 'xxrs.snapshot/1',
      uid: extra.uid || null,
      nickname: extra.nickname || b.mz,
      updatedAt: extra.now || Date.now(),
      month: b.gameTime,
      realm: { id: st.id, name: st.name, grade: st.grade },
      power: power(S),
      lucky: b.lucky,
      linggen: { id: bd.id, form: bd.form, name: bd.name, pin: bd.pin, grade: bd.grade },
      sect: { zmid: 1, name: S.zm.zmmz, level: S.zm.zmlv, positionId: b.zhiwei, position: zr.shenfen, grade: zr.grade },
      loadout: {
        gong: S.gf.list.filter(function (x) { return x.use === 1; }).map(function (x) { return { id: x.id, lv: x.lv }; }),
        shou: S.ls.list.filter(function (x) { return x.use === 1; }).map(function (x) { return { id: x.id, lv: x.lv }; }),
        lingqi: S.lq.list.filter(function (x) { return x.use === 1; }).map(function (x) { return { id: x.id, lv: x.lv }; })
      },
      flags: { hurt: S.hurtInfo.state, mod: S.mod && S.mod.on ? 1 : 0, gameVersion: '1.0.7', client: extra.client || 'web' }
    };
  }

  /* ---------------- 导出 ---------------- */
  var E = {
    D: D, U: U,
    newState: newState, rollCandidates: rollCandidates, confirmCandidate: confirmCandidate,
    recalc: recalc, power: power, luckyRate: luckyRate, bodyOf: bodyOf, stRow: stRow, zmRow: zmRow,
    gongUpRow: gongUpRow, shouUpRow: shouUpRow, lingqUpRow: lingqUpRow, danyInfo: danyInfo, lingyInfo: lingyInfo,
    needCost: needCost, payNeed: payNeed,
    rollActions: rollActions, nextMonth: nextMonth, startAction: startAction,
    exploreStart: exploreStart, exploreResolve: exploreResolve,
    renwuOffer: renwuOffer, renwuResolve: renwuResolve,
    gongCfg: gongCfg, practiceGong: practiceGong, levelGong: levelGong,
    lsCfg: lsCfg, equipLs: equipLs, levelLs: levelLs,
    lqCfg: lqCfg, equipLq: equipLq, levelLq: levelLq,
    fuse: fuse,
    dyCfg: dyCfg, useDany: useDany, healDany: healDany,
    breakInfo: breakInfo, usePojing: usePojing, doBreak: doBreak,
    promoteInfo: promoteInfo, doPromote: doPromote,
    modAdd: modAdd, MOD_CAPS: MOD_CAPS, MOD_INFO: MOD_INFO,
    initNewRole: initNewRole, setRoleProp: setRoleProp, roleJqName: roleJqName, zmPosRow: zmPosRow, ZMPOS_TXT: ZMPOS_TXT,
    xbEnsure: xbEnsure, xbFight: xbFight, xbBuildRoles: xbBuildRoles, xbWinChance: xbWinChance, xbjlList: xbjlList, claimXbjl: claimXbjl, beginZeroAct: beginZeroAct,
    ltGetRole: ltGetRole, ltEnsure: ltEnsure, ltIgnore: ltIgnore, ltFight: ltFight, leitRow: leitRow,
    xdStart: xdStart, xdNext: xdNext, xdFight: xdFight, xdGrant: xdGrant, xdAwardInfo: xdAwardInfo, xdClose: xdClose, xdEnsure: xdEnsure, xdGetXtRole: xdGetXtRole, xdRow: xdRow, xdIsOver: xdIsOver,
    bfStart: bfStart, bfConfirm: bfConfirm, bfCancel: bfCancel, bfClose: bfClose, bfSetRole: bfSetRole, bfRefresh: bfRefresh, bfList: bfList, bfBtns: bfBtns, bfInfoOf: bfInfoOf, bfTxiChance: bfTxiChance, bfJsChance: bfJsChance, bfDo: bfDo, 
    pmhEnter: pmhEnter, pmhStage: pmhStage, pmhConfirm: pmhConfirm, pmhNext: pmhNext, pmhExit: pmhExit, pmhLuckyRate: pmhLuckyRate, pmhMax: pmhMax,BF_COST: BF_COST,
    ylBegin: ylBegin, ylCancel: ylCancel, ylInviteList: ylInviteList, ylInvite: ylInvite, ylOpen: ylOpen, ylMakeEvent: ylMakeEvent, ylPick: ylPick, ylSummary: ylSummary, ylEnd: ylEnd, ylRateRow: ylRateRow, ylEnsure: ylEnsure,
    mjEnsure: mjEnsure, mjSetData: mjSetData, mjListInfo: mjListInfo, mjEnter: mjEnter, mjEventType: mjEventType, mjPozInfo: mjPozInfo, mjPozRes: mjPozRes, mjBoxRes: mjBoxRes, mjPkInfo: mjPkInfo, mjPkRes: mjPkRes, mjEndEvent: mjEndEvent, mjFinish: mjFinish, mjCur: mjCur, mjRow: mjRow,
    slEnsure: slEnsure, slResetMonth: slResetMonth, slRate: slRate, slRankInfo: slRankInfo, slBegin: slBegin, slStage: slStage, slNext: slNext, slGrant: slGrant, slEnd: slEnd, slRewardText: slRewardText,
    cbgEnsure: cbgEnsure, cbgPos: cbgPos, cbgConfirm: cbgConfirm, cbgDraw: cbgDraw, cbgVideo: cbgVideo, cbgEnd: cbgEnd, cbgAction: cbgAction,
    mkEnsure: mkEnsure, mkSetData: mkSetData, mkListInfo: mkListInfo, mkEnter: mkEnter, mkCur: mkCur, mkKill: mkKill, mkEscape: mkEscape, mkShoufu: mkShoufu, mkLihuaNew: mkLihuaNew, mkYhInfo: mkYhInfo, mkLihuaOwn: mkLihuaOwn, mkFinish: mkFinish, mkAction: mkAction,
    jdEnsure: jdEnsure, jdAction: jdAction, jdBegin: jdBegin, jdLines: jdLines, jdType2Info: jdType2Info, jdType3Info: jdType3Info, jdType4Info: jdType4Info, jdType5Info: jdType5Info, jdConfirm: jdConfirm, jdYmFight: jdYmFight, jdZfFight: jdZfFight, jdEnd: jdEnd, jdResult: jdResult, jdPickSq: jdPickSq, jdDealEvent: jdDealEvent, jdEventType: jdEventType,
    cyAction: cyAction, cyBegin: cyBegin, cyCur: cyCur, cyFight: cyFight, cySettle: cySettle, cySkip: cySkip, cyRow: cyRow,
    applyTufaChoice: applyTufaChoice, eventContent: eventContent, publicSnapshot: publicSnapshot,
    addGong: addGong, addLs: addLs, addLq: addLq, addCl: addCl, addDy: addDy,
    UNSUPPORTED: UNSUPPORTED
  };
  root.XXRS = E;
})(typeof window !== 'undefined' ? window : globalThis);
