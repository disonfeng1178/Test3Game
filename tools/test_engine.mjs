// 引擎自检：node tools/test_engine.mjs
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
globalThis.window = globalThis;
new Function(fs.readFileSync(path.join(rootDir, 'data.js'), 'utf8'))();
new Function(fs.readFileSync(path.join(rootDir, 'engine.js'), 'utf8'))();
const E = globalThis.XXRS;
const D = E.D;
const realRandom = Math.random;

function withRandom(value, fn) { Math.random = () => value; try { return fn(); } finally { Math.random = realRandom; } }

const S = E.newState();
const cands = E.rollCandidates(S);
assert.equal(cands.length, 3);
E.confirmCandidate(S, cands[0], { linggen: 1101, modOn: true });
assert.equal(S.base.state, 1);
assert.equal(S.base.xiuweiRadio, 300);
assert.equal(S.mod.points, 1, '改造模式开局赠送 1 点悟道点');
const p0 = E.power(S);
assert.ok(p0 >= 840 && p0 <= 1100 + 200, 'initial power ' + p0);

// 行动池：藏经阁/练功房一定出现
let ai = E.rollActions(S);
const ids = ai.actList;
assert.ok(ids.includes(901), '藏经阁 in act list');
assert.ok(ids.includes(902), '练功房 in act list');
assert.ok(!ids.includes(919), '采药 4 月才解锁');
assert.ok(ai.nextAct && ai.nextAct.months >= 1, 'nextAct exists');
console.log('month1 actions:', ai.actList.map((id) => D.actions.find((a) => a.id === id).name).join('、'));

// 藏经阁（5 天）：第一本功法必为可修炼属性
let r = E.startAction(S, 901);
assert.ok(r.ok && r.kind === 'cangjg');
assert.equal(S.actInfo.totalDays, 25);
assert.equal(S.gf.list.length, 1);
assert.ok([1, 6].includes(D.gong[r.gongId].type), 'first gong cultivable type ' + D.gong[r.gongId].type);
assert.ok(!S.actInfo.actList.includes(901), 'only_m 行动已移除');
console.log('藏经阁获得:', r.gong.name, '|', r.lines.join(' → '));

// 修炼功法：修为不足→失败；给够修为→成功
let gcfg = E.gongCfg(S, S.gf.list[0].sid);
S.base.xiuwei = gcfg.cost - 1;
r = E.practiceGong(S, S.gf.list[0].sid);
assert.equal(r.ok, false, '修为不足不能修炼: ' + r.msg);
S.base.xiuwei = gcfg.cost;
r = E.practiceGong(S, S.gf.list[0].sid);
assert.ok(r.ok && S.gf.list[0].lv === 1 && S.gf.list[0].use === 1, JSON.stringify(r));
assert.equal(S.gf.power, Math.floor(D.gongUp[r.item.id][0].power * D.bodies.find((b) => b.id === 1101).gongfa_ratio / 100));
assert.ok(E.power(S) > p0);

// 练功房（days 10）：修为 = eff.xiuwei*300%*(1+radio0)
S.base.xiuwei = 0;
const before = S.base.xiuwei;
r = E.startAction(S, 902, { days: 10 });
assert.ok(r.ok && r.kind === 'liangf');
assert.equal(S.base.xiuwei, r.rwd);
assert.equal(S.actInfo.totalDays, 15);
assert.ok(r.rwd >= Math.floor(r.effXiuwei * 3 * 0.6), 'rwd reasonable ' + r.rwd + ' eff ' + r.effXiuwei);
console.log('练功房10天:', r.buffs.map((b) => b.name + 'x' + b.num).join(' '), '总分', r.total, '→', r.desc, '修为+' + r.rwd);

// 视频加成（gameTime>=6 时 ×3）
S.base.gameTime = 6;
S.actInfo.actList.push(902); // only_m 行动用过一次后需下月刷新，这里手动放回测视频
r = E.startAction(S, 902, { days: 5, video: true });
assert.ok(r.ok, JSON.stringify(r));
assert.ok(r.ok && r.mul === 3);
S.base.gameTime = 1;

// 月结：发月俸，下月行动池重置
S.actInfo.totalDays = 15;
const sal = S.base.salary;
const ls0 = S.base.lingshi;
E.nextMonth(S);
assert.equal(S.base.gameTime, 2);
assert.equal(S.base.lingshi, ls0 + sal);
assert.equal(S.actInfo.totalDays, 30);
assert.ok(S.actInfo.actList.includes(901));
assert.ok(S.actInfo.useList.length === 0);

// 改造成果：突破获得悟道点 & 战意 +5%/点
// 先测改造加点
S.mod.points = 3;
r = E.modAdd(S, 'power', 2);
assert.ok(r.ok && S.mod.wd.power === 2);
const pBefore = E.power(S);
S.hurtInfo.state = 0;
S.mod.wd.power = 0; const pBase = E.power(S);
S.mod.wd.power = 2; const pMod = E.power(S);
assert.equal(pMod, Math.floor(pBase * 1.1));
r = E.modAdd(S, 'lucky', 1);
assert.ok(r.ok && S.mod.wd.lucky === 1 && S.base.lucky === cands[0].lucky + 5);
assert.equal(S.mod.wuji, true, '改造模式默认解锁无极灵根（全部灵根形态可选）');
assert.equal(E.modAdd(S, 'wuji').ok, false, '未知分支被拒绝');
assert.ok(S.mod.points === 0, '3 点已分配完');

// 突破：把概率钉成 100%
const info = E.breakInfo(S);
S.base.xiuwei = info.cost;
const pts0 = S.mod.points;
const br = withRandom(0, () => E.doBreak(S));
assert.ok(br.ok && br.success && S.base.state === 2);
assert.equal(S.mod.points, pts0 + 1, '突破成功 +1 悟道点');
assert.equal(S.base.xiuwei, 0);
assert.equal(S.base.pjAdd, 0);
// 练气~结丹 基础成功率+固定20% 已达 100%，失败分支在元婴期（7000+2000）测试
S.base.state = 13;
const br2 = withRandom(0.9999, () => { S.base.xiuwei = E.breakInfo(S).cost; return E.doBreak(S); });
assert.ok(br2.ok && !br2.success && S.base.state === 13 && S.base.xiuwei === 0, '失败只扣修为');
S.base.state = 2;
// 改造「破境心得」：每点 +2% 成功率（+200/10000）
S.base.state = 13;
const rateNoMod = E.breakInfo(S).totalRate;
S.mod.points = 2; E.modAdd(S, 'break', 2);
assert.equal(E.breakInfo(S).totalRate, Math.min(10000, rateNoMod + 400));
S.mod.wd.break = 0; S.base.state = 2; // 复位（点数已花掉，不影响后续断言：后面会再给点）

// 破境丹：+1000/枚 成功率（元婴期 基础 7000+2000=9000，吃 1 枚即满）
S.base.state = 13; S.base.pjAdd = 0;
S.dy[44001] = { id: 44001, num: 5 };
S.base.xiuwei = E.breakInfo(S).cost;
const b0 = E.breakInfo(S).pjAdd;
r = E.usePojing(S, 1);
assert.ok(r.ok && S.base.pjAdd === b0 + 750 && S.dy[44001].num === 4, JSON.stringify(r));
assert.equal(E.breakInfo(S).totalRate, 9750);
r = E.usePojing(S, 99);
assert.ok(r.ok && S.base.pjAdd === 3000 && S.dy[44001].num >= 0 && E.breakInfo(S).totalRate === 10000, JSON.stringify(r));
S.base.pjAdd = 0; S.base.state = 2; S.base.xiuwei = 0; S.mod.wd.break = 0;

// 地点探索：多次尝试直到遇到灵兽
S.mod.wd.power = 0;
let enc = null, act = D.actions.find((a) => a.id === 903);
for (let i = 0; i < 200 && !enc; i++) {
  const test = E.newState();
  E.confirmCandidate(test, E.rollCandidates(test)[0], { linggen: 1101, modOn: false });
  test.base.state = S.base.state;
  const res = E.exploreStart(test, act, 5);
  if (res.found) { enc = res; enc.S = test; }
}
assert.ok(enc, 'found a beast within 200 tries');
assert.ok(enc.catchRate > 0 || enc.killRate > 0);
const tS = enc.S;
r = E.exploreResolve(tS, 'catch');
assert.ok(r.ok);
assert.equal(tS.actInfo.totalDays, 25);
if (r.success) assert.ok(tS.ls.list.length === 1 || tS.ls.list.length === 0);
console.log('探索遭遇:', enc.shou.name, 'powerRatio', enc.powerRatio.toFixed(1) + '%', '捕捉率', enc.catchRate / 100 + '%', '击杀率', enc.killRate / 100 + '%');

// 灵兽：装备、升级（消耗灵石）
S.ls.list = []; S.ls.push ? 0 : 0;
S.ls = { list: [], power: 0, point: 0, add: 0 };
const lsItem = E.addLs(S, 21001); // 金属性 kind1 pin1
r = E.equipLs(S, lsItem.sid, true);
assert.ok(r.ok && lsItem.use === 1);
let cfg = E.lsCfg(S, lsItem.sid);
assert.ok(cfg.cost && cfg.cost.value === 75, 'lv2 需 75 灵石');
S.base.lingshi = 10;
r = E.levelLs(S, lsItem.sid);
assert.equal(r.ok, false);
S.base.lingshi = 100;
r = E.levelLs(S, lsItem.sid);
assert.ok(r.ok && lsItem.lv === 2 && S.base.lingshi === 25);
const lsPower = S.ls.power;
assert.ok(lsPower > 0);
// 灵根契合度：金灵根 + 1 只金属性灵兽 → 金灵根 fit rows: (form1, type1_num=1, fit_point=1) → point=1 → add=0
assert.equal(S.ls.point, 1);

// 采药（4月后）
S.base.gameTime = 5; S.actInfo.totalDays = 30; S.actInfo.actList = [919]; S.actInfo.curAction = null;
r = E.startAction(S, 919, { days: 5 });
assert.ok(r.ok && r.kind === 'caiyao');
assert.ok(r.list.length >= 1);
const lcCount = r.list.reduce((a, x) => a + x.num, 0);
assert.ok(Object.keys(S.lc).length >= 1, '获得灵草');
console.log('采药:', r.text);
assert.equal(S.actInfo.totalDays, 25);

// 炼丹：投入灵草 → 得丹药并消耗灵草；失败不消耗
const S2 = E.newState();
E.confirmCandidate(S2, E.rollCandidates(S2)[0], { linggen: 1101, modOn: false });
Object.keys(S.lc).forEach((id) => { S2.lc[id] = { id: Number(id), num: S.lc[id].num }; });
// 补足灵材预算：各品阶金/木灵草各 20 份，确保分数足够炼出丹药
['1_1', '1_2', '2_1', '2_2', '3_1'].forEach((k) => D.lingcPool[k].forEach((id) => { S2.lc[id] = { id, num: (S2.lc[id] ? S2.lc[id].num : 0) + 20 }; }));
S2.actInfo.totalDays = 30; S2.actInfo.actList = [920]; S2.actInfo.curAction = null;
const lcBefore = Object.values(S2.lc).reduce((a, x) => a + x.num, 0);
r = E.startAction(S2, 920, { mode: 1 });
assert.ok(r.ok && r.kind === 'liandf', JSON.stringify(r));
assert.ok(r.out.length >= 1 && r.out.length <= 6);
assert.ok(Object.keys(S2.dy).length >= 1);
const lcAfter = Object.values(S2.lc).reduce((a, x) => a + x.num, 0);
assert.ok(lcAfter < lcBefore, '灵草被消耗');
assert.equal(S2.actInfo.totalDays, 25);
console.log('炼丹:', r.out.map((o) => o.name + 'x' + o.num).join('、'), '| 消耗灵草', lcBefore - lcAfter);

// 丹药服用：修为丹增加修为并提升修为量受 xiuweiRadio 影响
const danyId = Number(Object.keys(S2.dy)[0]);
const dyc = E.dyCfg(S2, danyId);
assert.ok(dyc.usable);
const xw0 = S2.base.xiuwei;
r = E.useDany(S2, danyId);
assert.ok(r.ok);
if (dyc.dany.form === 1) assert.equal(S2.base.xiuwei, xw0 + dyc.gain);

// 炼器：给铸材 → 得灵器
S2.zc[61001] = { id: 61001, num: 10 };
S2.actInfo.totalDays = 30; S2.actInfo.actList = [921]; S2.actInfo.curAction = null;
r = E.startAction(S2, 921, { dzType: 1 });
assert.ok(r.ok && r.kind === 'duanzao' && r.out.length >= 1, JSON.stringify(r));
assert.ok(S2.lq.list.length >= 1);
assert.equal(S2.zc[61001] ? S2.zc[61001].num : 0, 0, '铸材被消耗');
console.log('炼器:', r.out.map((o) => o.name + 'x' + o.num).join('、'));
// 装备灵器：只有属性匹配（金/通用）才能装备，其余属性应被拒绝
const badLq = S2.lq.list.find((x) => ![1, 6].includes(D.lingq[x.id].type));
if (badLq) { r = E.equipLq(S2, badLq.sid, true); assert.equal(r.ok, false, '不匹配属性的灵器不能装备'); }
const goodLqId = Number(Object.keys(D.lingq).find((id) => [1, 6].includes(D.lingq[id].type)));
const lqItem = S2.lq.list.find((x) => [1, 6].includes(D.lingq[x.id].type)) || E.addLq(S2, goodLqId);
r = E.equipLq(S2, lqItem.sid, true);
assert.ok(r.ok && lqItem.use === 1, JSON.stringify(r));
assert.ok(S2.lq.power > 0);

// 宗门任务
S2.actInfo.totalDays = 30; S2.actInfo.actList = [923]; S2.actInfo.curAction = null;
r = E.startAction(S2, 923);
assert.ok(r.ok && r.kind === 'renwu-offer' && r.offer.length >= 1 && r.offer.length <= 3);
const picked = r.offer.filter((_, i) => i === 0).map((o) => o.id);
const dev0 = S2.base.devote, ls0b = S2.base.lingshi;
const res2 = E.renwuResolve(S2, picked);
assert.ok(res2.ok && res2.total === r.offer[0].days);
assert.ok(S2.base.devote >= dev0 && S2.base.lingshi >= ls0b);
assert.equal(S2.actInfo.totalDays, 30 - res2.total);
// 宗门晋升：贡献够了可晋升，扣贡献、涨月俸
S2.base.devote = 100;
const pi = E.promoteInfo(S2);
assert.ok(pi.can);
r = E.doPromote(S2);
assert.ok(r.ok && S2.base.zhiwei === 2 && S2.base.devote === 0);
assert.ok(S2.base.salary >= D.zmPos[1].salary1 && S2.base.salary <= D.zmPos[1].salary2);

// 功法融合：2 本未修炼功法 → 必得 1 本新功法
const S3 = E.newState();
E.confirmCandidate(S3, E.rollCandidates(S3)[0], { linggen: 1101, modOn: false });
const g1 = E.addGong(S3, 11001), g2 = E.addGong(S3, 11002);
const beforeG = S3.gf.list.length;
const fres = withRandom(0, () => E.fuse(S3, 1, [g1.sid, g2.sid]));
assert.ok(fres.ok, JSON.stringify(fres));
assert.equal(S3.gf.list.length, beforeG - 2 + 1);
assert.ok(fres.newId && D.gong[fres.newId]);
assert.equal(fres.mark, 4);
console.log('融合:', JSON.stringify(fres.table[fres.newId].name), 'mark', fres.mark, 'bonus', fres.bonus);

// 灵兽融合（form 2）
const a1 = E.addLs(S3, 21001), a2 = E.addLs(S3, 21001);
const fres2 = withRandom(0.5, () => E.fuse(S3, 2, [a1.sid, a2.sid]));
assert.ok(fres2.ok && D.shou[fres2.newId]);

// 疗伤丹
const S4 = E.newState();
E.confirmCandidate(S4, E.rollCandidates(S4)[0], { linggen: 1101, modOn: false });
S4.hurtInfo.state = 1; S4.hurtInfo.day = 2; S4.hurtInfo.rate = 0.3;
S4.dy[45001] = { id: 45001, num: 1 }; S4.dy[45002] = { id: 45002, num: 1 };
assert.equal(E.healDany(S4, 45001).ok, true);
assert.equal(S4.hurtInfo.state, 0);

// 未复刻玩法：不扣天、给出说明
S4.actInfo.actList = [922]; S4.actInfo.totalDays = 30;
r = E.startAction(S4, 922);
assert.ok(!r.ok && r.unsupported && S4.actInfo.totalDays === 30);

// 平衡性模拟：忠实模式固定策略（练功房+藏经阁+探索/采药/炼丹/炼器）跑 24 个月，不应报错且境界/战力增长
const S5 = E.newState();
E.confirmCandidate(S5, E.rollCandidates(S5)[0], { linggen: 1101, modOn: true });
let months = 0;
for (let m = 0; m < 24; m++) {
  let guard = 0;
  while (S5.actInfo.totalDays > 0 && guard++ < 20) {
    const list = S5.actInfo.actions || [];
    const pick = list.find((a) => S5.actInfo.actList.includes(a.id) && [1, 2, 4, 5, 6, 3, 8].includes(a.form) && (a.days_add === 0 ? a.days : 1) <= S5.actInfo.totalDays);
    if (!pick) { S5.actInfo.totalDays = 0; break; }
    let opts = {};
    if (pick.form === 2 || pick.form === 3 || pick.form === 4) opts.days = S5.actInfo.totalDays;
    if (pick.form === 1) opts.days = 5;
    const rr = E.startAction(S5, pick.id, opts);
    if (rr.ok && pick.form === 3 && rr.found) E.exploreResolve(S5, 'catch');
    if (!rr.ok) { S5.actInfo.actList = S5.actInfo.actList.filter((x) => x !== pick.id); if (!S5.actInfo.totalDays) break; }
    // 记账：模拟中行动都消耗天数或失败退出
    if (!rr.ok && pick.days_add === 0) { S5.actInfo.totalDays = 0; break; }
  }
  // 尝试突破
  for (let k = 0; k < 40; k++) {
    const bi = E.breakInfo(S5);
    if (bi.max || S5.base.xiuwei < bi.cost) break;
    E.doBreak(S5);
  }
  E.nextMonth(S5);
  months++;
}
assert.equal(months, 24);
assert.ok(S5.base.state > 1, 'sim reached higher state: ' + S5.base.state);
assert.ok(S5.mod.points > 0, 'mod points gained: ' + S5.mod.points);
assert.ok(S5.gf.list.length >= 1);
console.log(`24个月模拟: 境界=${D.states[S5.base.state - 1].name} 战力=${E.power(S5)} 悟道点=${S5.mod.points} 功法=${S5.gf.list.length} 灵兽=${S5.ls.list.length} 灵器=${S5.lq.list.length} 丹药=${Object.keys(S5.dy).length}`);

// ===== NPC / 交情 / 随机事件 / 月事件 / 公开快照 =====
{
  const SN = E.newState(); E.confirmCandidate(SN, E.rollCandidates(SN)[0], { linggen: 1101, modOn: false });
  const rid = E.initNewRole(SN, 1, 1, SN.zm.zmid);
  assert.ok(rid && SN.role.obj[rid], '同门 NPC 生成');
  const role = SN.role.obj[rid];
  assert.ok(role.mz && role.power > 0 && role.linggen >= 1101 && role.zmpos === 1);
  E.setRoleProp(SN, rid, 'jq', 5000); assert.equal(role.jq, 999, '交情上限 999');
  E.setRoleProp(SN, rid, 'jq', -5000); assert.equal(role.jq, -999, '交情下限 -999');
  assert.equal(E.roleJqName(120).name, '牵挂'); assert.equal(E.roleJqName(-999).name, '恨之入骨');
  // 强制触发行动事件（Math.random=0 → 100*rand < rate 且抽到第一个候选）
  Math.random = () => 0;
  SN.actInfo.actList = [902]; SN.actInfo.totalDays = 30; SN.actInfo.pending = null; SN.actInfo.curAction = null;
  E.startAction(SN, 902, { days: 1 });
  Math.random = realRandom;
  assert.ok(SN.pendingJw && SN.pendingJw.roleId && SN.pendingJw.text, '行动结束触发交往事件');
  assert.ok(SN.role.obj[SN.pendingJw.roleId].jw.length >= 1, '交往历史写入角色 jw');
  assert.ok(SN.pendingJw.text.indexOf('交情') >= 0, '事件文本含交情变化: ' + SN.pendingJw.text);
  // 突发事件来信与回信
  const tid = Number(Object.keys(D.tfsjXz)[0]);
  const jqBefore = SN.role.obj[rid].jq, jwBefore = SN.role.obj[rid].jw.length;
  SN.tfData = { roleId: rid, table: { id: tid, content: 'q%捎来书信，交情k%' }, delta: 5 };
  const tr = E.applyTufaChoice(SN, 1);
  assert.ok(tr && tr.text, '回信结果文本');
  assert.ok(SN.role.obj[rid].jq !== jqBefore, '回信改变交情');
  assert.equal(SN.role.obj[rid].jw.length, jwBefore + 1, '回信追加一条交往历史');
  // 公开快照
  const snap = E.publicSnapshot(SN, { nickname: '测试道友', uid: 'u1' });
  assert.equal(snap.schema, 'xxrs.snapshot/1'); assert.equal(snap.uid, 'u1'); assert.equal(snap.nickname, '测试道友');
  assert.ok(snap.realm.id >= 1 && snap.power > 0 && snap.linggen.id === 1101 && snap.sect.name);
  assert.ok(Array.isArray(snap.loadout.gong) && Array.isArray(snap.loadout.shou) && Array.isArray(snap.loadout.lingqi));
  assert.doesNotThrow(() => JSON.stringify(snap));
  console.log('NPC/交情/事件/月事件/快照 OK；样例事件:', SN.pendingJw.text.replace(/<[^>]+>/g, '').slice(0, 46), '| 回信:', tr.text.replace(/<[^>]+>/g, '').slice(0, 40));
}

// ===== 玄榜：名单 / 对决 / 换排名 / 排名奖励 / 0 天行动 =====
{
  const SX = E.newState(); E.confirmCandidate(SX, E.rollCandidates(SX)[0], { linggen: 1101, modOn: false });
  [1, 2, 3, 4, 5].forEach((p) => E.initNewRole(SX, 1, p, SX.zm.zmid));
  E.xbEnsure(SX);
  assert.ok(SX.xb.role.length >= 1, '玄榜名单非空');
  assert.ok(SX.xb.role.every((e) => e.rank >= 1 && e.state === 0), '名单名次有效且未挑战');
  for (let i = 1; i < SX.xb.role.length; i++) assert.ok(SX.xb.role[i - 1].rank <= SX.xb.role[i].rank, '名单按名次升序');
  const loseE = SX.xb.role[0], loseOpp = SX.role.obj[loseE.id];
  loseOpp.power = 99999999;
  const fr = withRandom(0.5, () => E.xbFight(SX, loseE.id));
  assert.ok(fr.ok && fr.win === false && fr.res === 4 && loseE.state === 2 && SX.base.xbpm === 0, '战力<对手一半必败，排名不变');
  assert.ok(fr.lines.length >= 1, '败北剧情行');
  assert.equal(E.xbFight(SX, loseE.id).ok, false, '同一弟子不能重复挑战');
  const winE = SX.xb.role.filter((e) => e.state === 0).sort((a, b) => a.rank - b.rank)[0];
  SX.role.obj[winE.id].power = 1;
  const beforeRank = winE.rank;
  const wr = withRandom(0.5, () => E.xbFight(SX, winE.id));
  assert.ok(wr.ok && wr.win === true && wr.res === 3 && winE.state === 1, '战力远高于对手必胜');
  assert.equal(SX.base.xbpm, beforeRank, '获胜后我的名次 = 对手原名次');
  assert.equal(winE.rank, null, '落败者原无名次 → 变为无');
  assert.ok(SX.base.xbpm >= 1);
  const jl = E.xbjlList(SX);
  const canRow = jl.filter((r) => r.can)[0];
  if (canRow) {
    const cr = E.claimXbjl(SX, canRow.id);
    assert.ok(cr.ok, '领取玄榜排名奖励: ' + JSON.stringify(cr));
    assert.equal(E.claimXbjl(SX, canRow.id).ok, false, '同一奖励不能重复领取');
    assert.ok(SX.xbjl.list.includes(canRow.id));
  }
  SX.actInfo.totalDays = 30; SX.actInfo.actList = [930]; SX.actInfo.curAction = null;
  const z = E.beginZeroAct(SX, 930);
  assert.ok(z.ok && !SX.actInfo.actList.includes(930) && SX.actInfo.totalDays === 30, '玄榜行动：扣 0 天、用后从行动列表移除');
  console.log('玄榜 OK：名单', SX.xb.role.length, '人；获胜名次', SX.base.xbpm, '；奖励可领数', jl.filter((r) => r.can).length);
}

// ===== 擂台战：挑战者生成 / 应战结算 / 入册 / 彩头 / 无视 / 0 天行动 =====
{
  const SL = E.newState(); E.confirmCandidate(SL, E.rollCandidates(SL)[0], { linggen: 1101, modOn: false });
  SL.actInfo.totalDays = 30; SL.actInfo.actList = [927]; SL.actInfo.curAction = null;
  E.ltGetRole(SL);
  assert.ok(SL.lt.role.length >= 1, '擂台首次有新建挑战者');
  const e0 = SL.lt.role[0], tbl = E.leitRow(e0.table);
  assert.ok(tbl && typeof tbl.stake === 'number');
  assert.equal(SL.role.obj[e0.role.id], undefined, '临时挑战者应战前不入册');
  e0.role.power = 1;
  const lr = withRandom(0.5, () => E.ltFight(SL, 0));
  assert.ok(lr.ok && lr.win === true && e0.state === 1, '应战获胜');
  assert.equal(SL.lt.first, true, '首次擂台后 first=true');
  assert.equal(SL.actInfo.totalDays, 29, '每场擂台耗时 1 天');
  assert.ok(SL.role.obj[e0.role.id], '结算后临时挑战者入册');
  if (tbl.stake > 0) assert.equal(lr.stakeWin, tbl.stake * e0.role.state, '彩头 = stake × 对手境界');
  assert.ok((e0.role.jw || []).length >= 1, '应战写入交往历史');
  assert.equal(E.ltFight(SL, 0).ok, false, '已处理的挑战者不能再应战');
  E.ltGetRole(SL);
  assert.ok(SL.lt.role.length <= 2, '每月最多 2 名擂台挑战者');
  if (SL.lt.role.length) { const ir = E.ltIgnore(SL, 0); assert.ok(ir.ok && SL.lt.role[0].state === 3, '无视 → state=3'); }
  const zt = E.beginZeroAct(SL, 927);
  assert.ok(zt.ok && SL.actInfo.totalDays === 29 && !SL.actInfo.actList.includes(927), '擂台行动结束：不额外扣天、仅移除行动');
  // 行动池：解锁月后若抽中 form 12 且挑战者非空则入池（多次模拟必然出现）
  let poolHas12 = false; const SP = E.newState(); E.confirmCandidate(SP, E.rollCandidates(SP)[0], { linggen: 1101, modOn: false });
  for (let m = 0; m < 120; m++) { SP.base.gameTime++; E.rollActions(SP); if (SP.actInfo.actList.includes(927)) { poolHas12 = true; break; } }
  assert.ok(poolHas12, '行动池在解锁后可出现擂台战(927)');
  console.log('擂台 OK：应战天数', SL.actInfo.totalDays, '；彩头', lr.stakeWin);
}

// ===== 仙道大会：对手生成 / 对决结算 / 剩余战力 / 胜场奖励 / 0 天关闭 =====
{
  const SX2 = E.newState(); E.confirmCandidate(SX2, E.rollCandidates(SX2)[0], { linggen: 1101, modOn: false });
  SX2.actInfo.totalDays = 30; SX2.actInfo.actList = [933];
  const xd = E.xdStart(SX2);
  assert.ok(xd.state === 1 && xd.role.length >= 1 && xd.role.length <= 3, '仙道大会生成 1~3 名对手');
  assert.ok(xd.power > 0, '本次仙道大会战力已记录');
  assert.ok(xd.role.every((e) => e.state === 0 && e.role.new === true), '初始对手均为未入册的临时角色');
  const t0 = xd.role[0]; t0.role.power = 1;
  const fr = withRandom(0.5, () => E.xdFight(SX2, 0));
  assert.ok(fr.ok && fr.win === true && fr.res === 5 && t0.state === 1, '战力≥对手必胜（5=胜）');
  assert.equal(SX2.actInfo.totalDays, 29, '每场比试耗时 1 天');
  assert.ok(SX2.role.obj[fr.roleId] === t0.role, '新对手结算后入册');
  assert.ok(t0.role.jq === fr.delta && (t0.role.jw || []).length === 1, '交情按 award1 变化并写入交往记录');
  assert.ok(fr.lines.length === 4 && fr.text.length > 0, '战况 4 行 + 战果文案');
  assert.ok(xd.power >= 1 && xd.power < fr.myPower, '获胜后剩余战力按 88%~99% 扣减');
  assert.equal(E.xdFight(SX2, 0).ok, false, '同一对手不能重复挑战');
  assert.ok(E.xdIsOver(SX2), '本场已结束（可进入下一场）');
  let nx = E.xdNext(SX2);
  assert.ok(nx.ok && nx.kind === 'next' && xd.cur === 2 && xd.role.length >= 1, '下一场：场次 +1 并刷新对手');
  assert.ok(!E.xdIsOver(SX2), '新一场未结束');
  xd.power = 1; xd.role[0].role.power = 999999;
  const lr2 = withRandom(0.5, () => E.xdFight(SX2, 0));
  assert.ok(lr2.ok && lr2.win === false && lr2.res === 6 && xd.state === 2 && xd.power === 0, '战力<对手一半必败并结束大会');
  assert.equal(SX2.actInfo.totalDays, 28);
  nx = E.xdNext(SX2);
  assert.ok(nx.ok && nx.kind === 'award' && xd.state === 3, '完成 → 进入奖励结算');
  const gi = E.xdGrant(SX2);
  assert.ok(gi.wins === 1 && gi.ok && gi.award && gi.award.count > 0, '按胜场获得灵源奖励');
  assert.equal(SX2.ly[gi.award.id].num, gi.award.count, '灵源进入背包');
  E.xdGrant(SX2); assert.equal(SX2.ly[gi.award.id].num, gi.award.count, '奖励不重复发放');
  const cr = E.xdClose(SX2);
  assert.ok(cr.ok && cr.removed && !SX2.actInfo.actList.includes(933), '完成后关闭：行动从列表移除');
  assert.equal(SX2.actInfo.totalDays, 28, '关闭不额外扣天');
  const SX3 = E.newState(); E.confirmCandidate(SX3, E.rollCandidates(SX3)[0], { linggen: 1101, modOn: false });
  SX3.actInfo.actList = [933]; E.xdStart(SX3);
  const cr2 = E.xdClose(SX3);
  assert.ok(cr2.ok && !cr2.removed && SX3.actInfo.actList.includes(933), '未完成关闭：行动保留、可再次进入');
  SX3.xd.res = [2, 2, 2]; assert.equal(E.xdAwardInfo(SX3).wins, 0); assert.equal(E.xdAwardInfo(SX3).ok, false);
  SX3.xd.res = [1, 1, 1]; const g3 = E.xdAwardInfo(SX3);
  assert.ok(g3.ok && g3.wins === 3 && g3.award.count >= 1 && g3.award.type >= 1 && g3.award.type <= 5, '3 胜奖励读取 xxrs_xddh_jl 对应档位');
  console.log('仙道大会 OK：首场对手', xd.role.length, '；胜场奖励', gi.award.name, 'x' + gi.award.count, '；3 胜奖励', g3.award.name, 'x' + g3.award.count);
}

// ===== 拜访：进入确认 / 选人 / 六种行为 / 刷新次数 / 退出保留行动 =====
{
  const SB = E.newState(); E.confirmCandidate(SB, E.rollCandidates(SB)[0], { linggen: 1101, modOn: false });
  SB.actInfo.totalDays = 30; SB.actInfo.actList = [934]; SB.actInfo.curAction = null;
  const a = E.initNewRole(SB, 1, 1, SB.zm.zmid), b = E.initNewRole(SB, 1, 2, SB.zm.zmid), c = E.initNewRole(SB, 1, 1), d2 = E.initNewRole(SB, 1, 1);
  SB.role.obj[d2].die = 1;
  const st0 = E.bfStart(SB, 934);
  assert.ok(st0.ok && st0.needInit === true, '拜访首次进入需要确认');
  const cf = E.bfConfirm(SB);
  assert.ok(cf.ok && SB.actInfo.totalDays === 27 && SB.bfInfo.state === 1 && SB.bfInfo.count === 1 && SB.bfInfo.role === 0, '确认后扣 3 天、次数 1、未选人');
  const list = E.bfList(SB);
  assert.ok(list.same.includes(a) && list.same.includes(b) && list.other.includes(c) && !list.other.includes(d2), '选人列表：本宗/外宗、过滤陨落');
  assert.ok(E.bfSetRole(SB, a).ok && SB.bfInfo.role === a, '选择拜访对象');
  assert.equal(E.bfStart(SB, 934).needInit, false, '已确认后再次进入直接进拜访面板');
  const r0 = E.bfDo(SB, 'wh');
  assert.ok(r0.ok && r0.title === '问候' && r0.text.indexOf('交情+10') >= 0 && SB.role.obj[a].jq === 10 && SB.bfInfo.count === 0, '问候：交情+10、次数-1');
  assert.equal(E.bfDo(SB, 'wh').ok, false, '次数用完后不可再行动');
  const y = SB.role.obj[a];
  y.jq = 120; SB.bfInfo.count = 5; SB.base.xianyu = 12;
  const rf = E.bfRefresh(SB);
  assert.ok(rf.ok && rf.count === 6 && SB.base.xianyu === 7, '5 仙玉 +1 次');
  SB.base.xianyu = 2; assert.equal(E.bfRefresh(SB).ok, false, '仙玉不足不能加次数');
  y.power = 1; const pw0 = SB.base.power;
  const qc = withRandom(0.5, () => E.bfDo(SB, 'qc'));
  assert.ok(qc.ok && qc.win === true && y.jq === 140 && y.power > 1 && SB.base.power === pw0 + qc.deltaPower, '切磋：胜、双方战力+随机、交情+20');
  y.jq = 480; assert.equal(E.bfDo(SB, 'jb').ok, false, '结拜需交情>=500');
  y.jq = 500; const jb = E.bfDo(SB, 'jb');
  assert.ok(jb.ok && y.jb === 1 && y.jq === 550, '结拜：交情+50、标记 jb');
  assert.equal(E.bfDo(SB, 'tx').ok, false, '结拜后不可挑衅');
  const y2 = SB.role.obj[b]; SB.bfInfo.role = b; SB.bfInfo.count = 5;
  const tx = E.bfDo(SB, 'tx'); assert.ok(tx.ok && y2.jq === -10, '挑衅：交情-10');
  assert.equal(E.bfDo(SB, 'txi').ok, false, '偷袭需交情<=-100');
  y2.jq = -100; y2.power = 1000; SB.base.power = 10000;
  assert.equal(E.bfTxiChance(SB).p, 100, '偷袭成功率 100%');
  const txi = withRandom(0.1, () => E.bfDo(SB, 'txi'));
  assert.ok(txi.ok && txi.win === true && y2.jq === -120 && y2.power < 1000 && SB.bfInfo.count === 3, '偷袭成功：对方战力降低、交情-20');
  y2.jq = -100; y2.power = 999999999;
  const txiF = withRandom(0.99, () => E.bfDo(SB, 'txi'));
  assert.ok(txiF.ok && txiF.win === false && SB.hurtInfo.state >= 1 && SB.hurtInfo.day >= 1, '偷袭失败：自身受伤');
  SB.hurtInfo.state = 0; SB.hurtInfo.day = 0;
  const y3 = SB.role.obj[c]; SB.bfInfo.role = c; SB.bfInfo.count = 3; y3.jq = -500; y3.power = 1; SB.base.power = 10;
  const js = withRandom(0.1, () => E.bfDo(SB, 'js'));
  assert.ok(js.ok && js.win === true && y3.die === 1, '击杀成功：对方陨落');
  const y4 = SB.role.obj[b]; y4.jb = 0; y4.die = 0; y4.jq = -500; SB.bfInfo.role = b;
  assert.equal(E.bfDo(SB, 'js').ok, false, '不可击杀本门修士');
  SB.bfInfo.count = 1; const cl = E.bfClose(SB);
  assert.ok(cl.ok && !cl.removed && SB.actInfo.actList.includes(934), '有剩余次数时关闭：行动保留');
  SB.actInfo.actList = [934]; SB.actInfo.curAction = null; SB.bfInfo.count = 0;
  const cl2 = E.bfClose(SB);
  assert.ok(cl2.removed && !SB.actInfo.actList.includes(934), '次数为 0 关闭：行动移除');
  SB.bfInfo = { role: a, state: 1, count: 2 }; E.rollActions(SB);
  assert.ok(SB.bfInfo.state === 0 && SB.bfInfo.count === 0 && SB.bfInfo.role === 0, '新月份重置拜访状态');
  console.log('拜访 OK：问候/切磋/结拜/挑衅/偷袭/击杀 六种行为与行动保留规则通过');
}

// ===== 拍卖会：进入扣天 / 6 张卡 / 余额校验 / 成功发奖 / 失败返还 / 气运加成 / 多场 / 终场结算 =====
{
  const SP = E.newState(); E.confirmCandidate(SP, E.rollCandidates(SP)[0], { linggen: 1101, modOn: false });
  SP.actInfo.actList.push(922); SP.actInfo.totalDays = 30; SP.actInfo.curAction = null;
  const en = E.pmhEnter(SP, 922);
  assert.ok(en.ok && SP.pmhInfo.state === 1 && SP.actInfo.totalDays === 27, '首次进入拍卖会扣 3 天');
  const st = E.pmhStage(SP);
  assert.ok(st.stage === 1 && st.cards.length === 6, '第 1 场抽 6 张商品卡');
  for (let i = 1; i < st.cards.length; i++) assert.ok(st.cards[i - 1].needVal <= st.cards[i].needVal, '商品卡按竞拍需求升序');
  assert.ok(st.cards.every((c) => c.item && c.item.id > 0 && c.rate >= 0 && c.num >= 1), '每张卡有真实物品/成功率/数量');
  assert.ok(st.nextState && st.nextState.name === '结丹初期', '练气期下一档为结丹初期');
  assert.equal(st.canNext, false, '练气期仅 1 场，不可下一场');
  SP.base.lingshi = 0; SP.base.xianyu = 0;
  assert.equal(E.pmhConfirm(SP, [st.cards[0]]).ok, false, '余额不足时不能竞拍');
  assert.equal(E.pmhConfirm(SP, []).ok, false, '未勾选不能竞拍');
  // 结丹初期（可参加 2 场）
  SP.base.state = 9; SP.base.lingshi = 10000000; SP.base.xianyu = 500; SP.pmhInfo = { rwd: [], state: 0, count: 0, isJp: false }; SP.actInfo.totalDays = 30;
  SP.actInfo.curAction = null; E.pmhEnter(SP, 922);
  const st2 = E.pmhStage(SP);
  assert.equal(st2.canNext, true, '结丹初期可进入第 2 场');
  assert.ok(st2.nextState && st2.nextState.name === '结丹初期', '下一档境界文案来源 xxrs_state.pmh_num=count+2');
  const pick = st2.cards[0];
  const beforeLs = SP.base.lingshi, beforeXy = SP.base.xianyu;
  const ran = Math.random; Math.random = () => 0;
  let r1; try { r1 = E.pmhConfirm(SP, [pick]); } finally { Math.random = ran; }
  assert.ok(r1.ok && r1.results.length === 1 && r1.results[0].win === true && r1.final === false && r1.labelDes === '进入下一场', '第 1 场竞拍成功，进入下一场');
  assert.equal(SP.pmhInfo.count, 1, '竞拍后场次 +1');
  if (pick.needType === 2) assert.equal(SP.base.lingshi, beforeLs - pick.needVal, '成功扣灵石'); else assert.equal(SP.base.xianyu, beforeXy - pick.needVal, '成功扣仙玉');
  if (pick.type === 11) assert.ok(SP.gf.list.some((it) => it.id === pick.item.id), '功法入包');
  else if (pick.type === 12) assert.equal(SP.lc[pick.item.id].num, pick.num, '灵草入包');
  else if (pick.type === 13) assert.equal(SP.zc[pick.item.id].num, pick.num, '筑材入包');
  else if (pick.type === 14) assert.ok(SP.lq.list.some((it) => it.id === pick.item.id), '灵器入包');
  else if (pick.type === 15) assert.ok(SP.ls.list.some((it) => it.id === pick.item.id), '灵兽入包');
  const rwdHist = SP.pmhInfo.rwd.length;
  assert.equal(rwdHist, 1, '成交记录已写入 rwd');
  // 第 2 场（count=1 → stage 2，自动终场）
  const st3 = E.pmhStage(SP);
  assert.equal(st3.stage, 2); assert.equal(st3.canNext, false, '到达境界上限后不能下一场');
  assert.ok(st3.nextState && st3.nextState.name === '化神初期', '第 2 场后下一档为化神初期');
  const failCard = st3.cards.filter((c) => c.rate < 100)[0] || st3.cards[0];
  const before2 = failCard.needType === 2 ? SP.base.lingshi : SP.base.xianyu;
  const ran2 = Math.random; Math.random = () => 0.9999;
  let r2; try { r2 = E.pmhConfirm(SP, [failCard]); } finally { Math.random = ran2; }
  const luck = E.pmhLuckyRate(SP);
  const expWin = failCard.rate / 100 + luck > 0.9999;
  assert.equal(r2.results[0].win, expWin, '结果判定符合成功率+气运');
  if (!expWin) assert.equal(failCard.needType === 2 ? SP.base.lingshi : SP.base.xianyu, before2, '失败全额返还');
  assert.ok(r2.final === true && r2.labelDes.indexOf('离开拍卖会') >= 0, '第 2 场终场并给出离开文案');
  assert.ok(!SP.actInfo.actList.includes(922), '终场后行动从列表移除');
  assert.equal(SP.pmhInfo.state, 0, '拍卖会状态重置');
  assert.equal(SP.actInfo.totalDays, 27, '结算不再额外扣天');
  assert.ok(SP.dialog.some((d) => d.key === 104), '终场写入拍卖日志(key 104)');
  // 中途退出
  SP.actInfo.actList.push(922); SP.actInfo.totalDays = 27; E.pmhEnter(SP, 922);
  assert.equal(SP.actInfo.totalDays, 24, '再次进入再扣 3 天');
  const ex = E.pmhExit(SP); assert.ok(ex.ended && SP.pmhInfo.state === 0 && !SP.actInfo.actList.includes(922), '中途退出结束拍卖会并移除行动');
  // 下一场（跳过当前场）
  const SQ = E.newState(); E.confirmCandidate(SQ, E.rollCandidates(SQ)[0], { linggen: 1101, modOn: false });
  SQ.base.state = 9; SQ.actInfo.actList.push(922); SQ.actInfo.totalDays = 30;
  E.pmhEnter(SQ, 922);
  const n1 = E.pmhNext(SQ); assert.ok(n1.ok && SQ.pmhInfo.count === 1 && E.pmhStage(SQ).stage === 2, '下一场：跳到第 2 场');
  assert.equal(E.pmhNext(SQ).ok, false, '达到可参加场数后不能继续下一场');
  // 气运加成
  SP.base.lucky = 81; assert.ok(Math.abs(E.pmhLuckyRate(SP) - 0.04) < 1e-9, '气运 81 落在 xxrs_lucky[type=3] 第二档 → 拍卖成功率 +4%');
  SP.base.lucky = 501; assert.equal(E.pmhLuckyRate(SP), 0.46, '气运 501~99999 → 成功率 +46%');
  SP.base.lucky = 999999; assert.equal(E.pmhLuckyRate(SP), 0, '气运超出表区间 → 无加成');
  console.log('拍卖会 OK：6 卡/' + '2 场；气运加成 ' + luck + '；终场日志 ' + (SP.dialog.length ? '有' : '无'));
}

// ===== 游历：同伴邀请 / 事件选择 / 奖励 / 意外受伤 / 汇总 / 结束移除 =====
{
  const SY = E.newState(); E.confirmCandidate(SY, E.rollCandidates(SY)[0], { linggen: 1101, modOn: false });
  const a1 = E.initNewRole(SY, 1, 1, SY.zm.zmid), a2 = E.initNewRole(SY, 1, 2, SY.zm.zmid), a3 = E.initNewRole(SY, 1, 1);
  SY.role.obj[a1].jq = 100; SY.role.obj[a2].jq = 100; SY.role.obj[a3].jq = 100;
  SY.base.state = 1; SY.base.lingshi = 0; SY.base.xiuwei = 0;
  SY.actInfo.totalDays = 30; SY.actInfo.actList = [924]; SY.actInfo.curAction = null;
  const yb = E.ylBegin(SY, 924);
  assert.ok(yb.ok && yb.state === 0 && yb.days === 15 && SY.actInfo.totalDays === 30, '游历出发前不扣天');
  SY.role.obj[a2].jq = 0;
  const il = E.ylInviteList(SY);
  assert.ok(il.same.includes(a1) && il.other.includes(a3) && !il.same.includes(a2), '邀请列表按本宗/外宗分组且只含交情>0');
  SY.role.obj[a2].jq = 100;
  const iv1 = withRandom(0, () => E.ylInvite(SY, 0, a1));
  assert.ok(iv1.ok && iv1.accepted && SY.ylInfo.role[0] === a1 && SY.ylInfo.roleCount === 1 && SY.ylInfo.sexType >= 1, '邀请接受写入槽位与性别类型');
  assert.equal(withRandom(0, () => E.ylInvite(SY, 1, a1)).ok, false, '已邀请不可重复');
  const iv2 = withRandom(0.9999, () => E.ylInvite(SY, 1, a2));
  assert.ok(iv2.ok && !iv2.accepted && SY.ylInfo.refuse.includes(a2) && iv2.text && iv2.text.indexOf('拒绝') >= 0, '邀请拒绝记录并给文案');
  assert.equal(withRandom(0, () => E.ylInvite(SY, 1, a2)).ok, false, '已拒绝不可重复');
  SY.role.obj[a3].jq = 0; assert.equal(withRandom(0, () => E.ylInvite(SY, 1, a3)).ok, false, '交情<=0 不可邀请'); SY.role.obj[a3].jq = 100;
  SY.ylInfo.state = 1; const yo = E.ylOpen(SY);
  assert.ok(yo.state === 1 && yo.pending && yo.pending.length === 3, '开始游历生成 3 槽待选');
  assert.ok(yo.pending.filter(Boolean).length >= 1 && yo.pending.filter(Boolean).every((x) => x.id >= 1 && x.id <= 8 && x.state === 0), '待选槽来自 form=1 的 1~8 号类型');
  const yb2 = E.ylBegin(SY, 924);
  assert.ok(yb2.ok && yb2.state === 1 && SY.actInfo.totalDays === 30, '再次进入直接回到进行中的游历');
  function resetPick(st, id) {
    st.ylInfo.state = 1; st.ylInfo.role = []; st.ylInfo.roleCount = 0; st.ylInfo.sexType = 0; st.ylInfo.day = 0; st.ylInfo.days = 15;
    st.ylInfo.pending = [{ id: id, state: 0 }, null, null]; st.actInfo.totalDays = 30;
    st.ylInfo.event = []; st.ylInfo.des = []; st.ylInfo.rwd = [];
  }
  resetPick(SY, 1); const xw0 = SY.base.xiuwei, d0 = SY.actInfo.totalDays;
  const p1 = withRandom(0.5, () => E.ylPick(SY, 0));
  assert.ok(p1.ok && p1.type === 1 && SY.ylInfo.event.length === 1 && SY.ylInfo.event[0][0].state === 1, '选中事件写入历史并标记选中');
  assert.ok(SY.base.xiuwei > xw0 && SY.ylInfo.rwd[0].length === 1, '修为事件发放修为并记入汇总');
  assert.equal(SY.actInfo.totalDays, d0 - p1.row.day, '事件耗时从本月天数扣除');
  assert.equal(SY.ylInfo.day, p1.row.day, '游历已进行天数累加');
  assert.ok(p1.text && !/(k%|t%|m%|b%|d%|p%)/.test(p1.text), '事件文本已替换全部占位符');
  resetPick(SY, 5); const g0 = SY.gf.list.length;
  const pg = withRandom(0.5, () => E.ylPick(SY, 0));
  assert.ok(pg.ok && pg.type === 11 && SY.gf.list.length > g0 && SY.ylInfo.rwd[7].length >= 1, '功法事件入包并记入汇总');
  resetPick(SY, 6);
  const pl = withRandom(0.5, () => E.ylPick(SY, 0));
  assert.ok(pl.ok && pl.type === 12 && SY.ylInfo.rwd[4] && SY.ylInfo.rwd[4][0][1] >= 1 && SY.lc[SY.ylInfo.rwd[4][0][0]], '灵草事件入包并记入汇总');
  resetPick(SY, 7);
  const pz = withRandom(0.5, () => E.ylPick(SY, 0));
  assert.ok(pz.ok && pz.type === 13 && SY.ylInfo.rwd[6] && SY.ylInfo.rwd[6].length === 1 && SY.zc[SY.ylInfo.rwd[6][0][0]], '筑材事件入包并记入汇总');
  resetPick(SY, 8); const q0 = SY.lq.list.length; const pq = withRandom(0.5, () => E.ylPick(SY, 0));
  assert.ok(pq.ok && pq.type === 14 && SY.lq.list.length > q0 && SY.ylInfo.rwd[8].length >= 1, '灵器事件入包并记入汇总');
  // 同伴交情事件（form=2 组第 1 行 id9：roleCount>0 且随机命中 1..1000 → random=0）
  {
    const c = SY.role.obj[a1]; c.sex = SY.base.sex; c.jq = 0; c.jw = [];
    SY.ylInfo.state = 1; SY.ylInfo.role = [a1]; SY.ylInfo.roleCount = 1; SY.ylInfo.sexType = 1; SY.ylInfo.day = 0; SY.ylInfo.days = 15;
    SY.ylInfo.pending = [{ id: 1, state: 0 }, null, null]; SY.actInfo.totalDays = 30; SY.ylInfo.event = []; SY.ylInfo.des = []; SY.ylInfo.rwd = [];
    const p6 = withRandom(0, () => E.ylPick(SY, 0));
    assert.ok(p6.ok && p6.type === 6 && c.jq === Number(String(p6.row.award).split('|')[1]) && c.jq > 0 && c.jw.length >= 1, '同伴事件：交情按 award 增加并写入交往记录');
    assert.ok(p6.text.indexOf('m%') < 0 && p6.text.indexOf('k%') < 0 && p6.text.indexOf(c.mz) >= 0, '同伴事件文案替换 m%/k%');
    assert.equal(SY.ylInfo.event[0][0].id, 9, '命中 form=2 组第 1 行（id9）');
  }
  // 意外/受伤事件（form=3 组第 1 行 id10：day>=5 且随机命中 1..1000 → random=0）
  {
    SY.hurtInfo = { state: 0, rate: 0, day: 0 };
    SY.ylInfo.state = 1; SY.ylInfo.role = []; SY.ylInfo.roleCount = 0; SY.ylInfo.sexType = 0; SY.ylInfo.day = 5; SY.ylInfo.days = 15;
    SY.ylInfo.pending = [{ id: 1, state: 0 }, null, null]; SY.actInfo.totalDays = 20; SY.ylInfo.event = []; SY.ylInfo.des = []; SY.ylInfo.rwd = [];
    const p99 = withRandom(0, () => E.ylPick(SY, 0));
    assert.ok(p99.ok && p99.type === 99 && SY.ylInfo.event[0][0].id === 10, '游历第 5 天后命中 form=3 组第 1 行（id10 意外）');
    assert.ok(SY.ylInfo.state === 2 && SY.ylInfo.pending === null, '意外事件（is_end>0）立即结束游历');
    assert.ok(p99.text.indexOf('游历结束') >= 0 && p99.text.indexOf('p%') < 0, '意外事件文案显示游历结束');
    if (p99.row.is_end > 1) assert.ok(SY.hurtInfo.state >= 1, 'is_end>1 触发受伤');
    assert.equal(SY.actInfo.totalDays, 20 - p99.row.day, '意外事件同样扣除耗时');
  }
  // 自然结束：持续选事件直到 15 天
  {
    SY.hurtInfo = { state: 0, rate: 0, day: 0 };
    SY.ylInfo = { role: [], roleCount: 0, refuse: [], rwd: [], state: 1, event: [], days: 15, day: 0, des: [], sexType: 0, pending: null };
    SY.actInfo.totalDays = 30; SY.actInfo.actList = [924];
    const ran = Math.random; Math.random = () => 0.5;
    try {
      E.ylOpen(SY);
      let guard = 0;
      while (SY.ylInfo.state !== 2 && guard++ < 40) {
        const slot = SY.ylInfo.pending.findIndex(Boolean);
        assert.ok(slot >= 0, '未结束时始终有待选事件');
        const rr = E.ylPick(SY, slot);
        assert.ok(rr.ok, '事件选择成功: ' + JSON.stringify(rr));
      }
    } finally { Math.random = ran; }
    assert.ok(SY.ylInfo.state === 2 && SY.ylInfo.day >= 15 && SY.ylInfo.pending === null, '游历满 15 天后自然结束');
    assert.ok(SY.ylInfo.event.length >= 5 && SY.ylInfo.des.length === SY.ylInfo.event.length, '历史事件与文本数量一致');
    const sum = E.ylSummary(SY);
    assert.ok(typeof sum === 'string' && sum.length > 0, '奖励汇总文案非空: ' + sum);
    const td = SY.actInfo.totalDays;
    E.ylEnd(SY);
    assert.ok(SY.ylInfo.state === 0 && SY.ylInfo.event.length === 0 && SY.ylInfo.rwd.length === 0, '结束游历重置状态');
    assert.ok(!SY.actInfo.actList.includes(924), '结束游历后行动移除');
    assert.equal(SY.actInfo.totalDays, td, '结束不额外扣天');
    assert.equal(SY.actInfo.curAction, null, 'curAction 清空');
  }
  SY.ylInfo.state = 1; SY.ylInfo.day = 7; E.rollActions(SY);
  assert.equal(SY.ylInfo.state, 0, '新月份 rollActions 重置游历状态');
  console.log('游历 OK：同伴邀请/事件奖励/意外结束/满 15 天结束/汇总正常');
}

// ===== 秘境：列表 / 进入 / 破阵 / 开箱 / 遭遇 / 结束 =====
{
  const SM = E.newState(); E.confirmCandidate(SM, E.rollCandidates(SM)[0], { linggen: 1101, modOn: false });
  SM.base.state = 13; SM.actInfo.totalDays = 30; SM.actInfo.actList = [926]; SM.actInfo.curAction = null;
  E.mjSetData(SM);
  assert.ok(SM.mjInfo.mjList.length >= 1 && SM.mjInfo.mjList.length <= 6, '秘境列表 1~6 个');
  const infos = E.mjListInfo(SM);
  assert.ok(infos.length === SM.mjInfo.mjList.length && infos[0].canEnter, '首个秘境可进入');
  assert.ok(infos[0].row.min_state <= SM.base.state, '首个秘境境界不高于玩家（其余可含高阶并显示不可进）');
  SM.mjInfo.mjList.push({ id: 70027, state: 0 });
  const hi = SM.mjInfo.mjList.length - 1;
  assert.equal(E.mjListInfo(SM)[hi].disp, 2, '境界不足显示不可进');
  assert.equal(E.mjEnter(SM, hi).ok, false, '境界不足不能进入');
  SM.mjInfo.mjList.pop();
  const er = E.mjEnter(SM, 0);
  assert.ok(er.ok && SM.mjInfo.state === 1 && SM.mjInfo.days === er.days && SM.mjInfo.power === E.power(SM), '进入秘境设置天数/战力');
  assert.equal(SM.actInfo.curAction.id, 926, '进入秘境设为当前行动');
  assert.equal(SM.actInfo.totalDays, 30, '进入秘境不扣天');
  for (let i = 0; i < 60; i++) { const t = E.mjEventType(SM); assert.ok(t >= 1 && t <= 6, '事件类型 1..6'); }
  // 破阵：正确 → 修为+、推进 day 天
  let pz = E.mjPozInfo(SM); assert.ok(pz && pz.answers.length === 3 && pz.right >= 1 && pz.right <= 3, '破阵题目有效');
  const xw0 = SM.base.xiuwei, td0 = SM.actInfo.totalDays, day0 = SM.mjInfo.day;
  const pr = E.mjPozRes(SM, pz.right);
  assert.ok(pr.ok && pr.win && SM.base.xiuwei === xw0 + pz.xiuwei && SM.mjInfo.day === day0 + pz.day && SM.actInfo.totalDays === td0 - pz.day, '破阵成功加修为推进天数');
  assert.ok(pr.text.includes('破阵成功') && SM.mjInfo.event.length === 1, '破阵成功文案入历史');
  // 破阵：错误 → state=2 被传送
  pz = E.mjPozInfo(SM);
  E.mjPozRes(SM, pz.right === 1 ? 2 : 1);
  assert.equal(SM.mjInfo.state, 2, '破阵失败被传送(state=2)');
  // 开箱：耗时 1 天并发奖
  SM.mjInfo.state = 1; SM.mjInfo.day = 0; SM.mjInfo.days = 15; SM.mjInfo.event = []; SM.mjInfo.power = 1000; SM.actInfo.totalDays = 30;
  const bx = E.mjBoxRes(SM);
  assert.ok(bx.ok && bx.day === 1 && SM.mjInfo.day === 1 && SM.actInfo.totalDays === 29, '开箱耗时 1 天');
  assert.ok(bx.text.startsWith('[耗时1天]开箱得到') && bx.text.length > '[耗时1天]开箱得到'.length, '开箱文案带奖励');
  // 遭遇：遇怪 type=2，2 个选项；成功加奖/推进、类型 3 用随机控制成功/失败
  SM.mjInfo.state = 1; SM.mjInfo.day = 0; SM.mjInfo.days = 50; SM.mjInfo.event = []; SM.actInfo.totalDays = 30;
  let pk = E.mjPkInfo(SM, 2);
  assert.ok(pk && pk.title === '遇怪' && pk.fits.length === 2, '遇怪 2 个选项');
  assert.ok(pk.fits.every((f) => f.type === 3 || (f.name && f.content1 && f.curPower >= Math.min(f.power1, f.power2) && f.curPower <= Math.max(f.power1, f.power2))), '选项战力在区间内');
  // 只消耗战力的选项（type 1/2）必成功：强制 power 足够大
  SM.mjInfo.power = 9999999;
  let idx12 = pk.fits.findIndex((f) => f.type !== 3);
  if (idx12 >= 0) {
    const r = E.mjPkRes(SM, idx12);
    assert.ok(r.ok && r.win && r.fail === null && r.text.startsWith('[耗时') && SM.mjInfo.event.length === 1, '遇怪成功写入历史');
  }
  // 带 type=3（逃跑/成功率）的遭遇：失败 fail=5/state=5，成功 fail=null
  let ok3 = false, ok4 = false;
  for (let k = 0; k < 30 && !(ok3 && ok4); k++) {
    for (let ty = 2; ty <= 5 && !(ok3 && ok4); ty++) {
      const inf = withRandom((k * 3571 % 9999) / 10000, () => E.mjPkInfo(SM, ty));
      const j = inf && inf.fits.findIndex((f) => f.type === 3);
      if (j < 0) continue;
      if (!ok3) {
        SM.mjInfo.state = 1; SM.mjInfo.day = 0; SM.mjInfo.days = 50; SM.mjInfo.event = []; SM.actInfo.totalDays = 30;
        const r3 = withRandom(0.999, () => E.mjPkRes(SM, j));
        assert.equal(r3.fail, 5, '成功率选项失败 fail=5'); assert.equal(SM.mjInfo.state, 5, '逃跑失败 state=5'); ok3 = true;
      }
      if (!ok4) {
        const inf2 = withRandom((k * 3571 % 9999) / 10000, () => E.mjPkInfo(SM, ty));
        const j2 = inf2.fits.findIndex((f) => f.type === 3);
        SM.mjInfo.state = 1; SM.mjInfo.day = 0; SM.mjInfo.days = 50; SM.mjInfo.event = []; SM.actInfo.totalDays = 30;
        const r4 = withRandom(0, () => E.mjPkRes(SM, j2));
        assert.ok(r4.ok && r4.win && r4.fail === null, '成功率选项成功'); ok4 = true;
      }
    }
  }
  assert.ok(ok3 && ok4, '存在带成功率选项的遭遇并已测成功/失败分支');
  // 战力不足 fail=4
  let ok5 = false;
  for (let k = 0; k < 40 && !ok5; k++) {
    for (let ty = 2; ty <= 5 && !ok5; ty++) {
      SM.mjInfo.state = 1; SM.mjInfo.day = 0; SM.mjInfo.days = 50; SM.mjInfo.event = []; SM.actInfo.totalDays = 30; SM.mjInfo.power = 0;
      const inf = withRandom((k * 1237 % 9999) / 10000, () => E.mjPkInfo(SM, ty));
      const j = inf && inf.fits.findIndex((f) => f.type !== 3 && f.curPower > 0);
      if (j >= 0) { const r5 = E.mjPkRes(SM, j); assert.equal(r5.fail, 4, '战力不足 fail=4'); assert.equal(SM.mjInfo.state, 4, '战力耗尽 state=4'); ok5 = true; }
    }
  }
  // 天数上限 → state=3
  SM.mjInfo.state = 1; SM.mjInfo.day = SM.mjInfo.days - 1; SM.mjInfo.event = []; SM.actInfo.totalDays = 30; SM.mjInfo.power = 9999999;
  let ok6 = false;
  for (let k = 0; k < 40 && !ok6; k++) {
    const inf = withRandom((k * 4099 % 9999) / 10000, () => E.mjPkInfo(SM, 2));
    const j = inf && inf.fits.findIndex((f) => f.type !== 3);
    if (j >= 0) { SM.mjInfo.state = 1; SM.mjInfo.day = SM.mjInfo.days - 1; SM.actInfo.totalDays = 30; SM.mjInfo.power = 9999999; E.mjPkRes(SM, j); assert.equal(SM.mjInfo.state, 3, '探索天数耗尽 state=3'); assert.equal(SM.mjInfo.day, SM.mjInfo.days, '探索天数封顶'); ok6 = true; }
  }
  assert.ok(ok6, '遭遇可触发天数耗尽');
  // 结束秘境：重置、移除 926、不额外扣天、保留 mjList
  const listLen = SM.mjInfo.mjList.length; SM.actInfo.totalDays = 10;
  E.mjFinish(SM);
  assert.ok(SM.mjInfo.state === 0 && SM.mjInfo.event.length === 0 && SM.mjInfo.day === 0 && SM.mjInfo.days === 0, '完成秘境重置探索状态');
  assert.equal(SM.mjInfo.mjList.length, listLen, '秘境列表保留到月初');
  assert.ok(!SM.actInfo.actList.includes(926) && SM.actInfo.totalDays === 10 && SM.actInfo.curAction === null, '完成秘境移除 926 且不扣天');
  SM.mjInfo.state = 1; SM.mjInfo.day = 3; E.rollActions(SM);
  assert.equal(SM.mjInfo.state, 0, '新月份 rollActions 重置秘境状态');
  assert.equal(SM.mjInfo.mjList.length, 0, '新月份重置秘境列表');
  // 行动池：开放月（第 20 月起）可出现 926
  let has11 = false; const SP = E.newState(); E.confirmCandidate(SP, E.rollCandidates(SP)[0], { linggen: 1101, modOn: false });
  for (let m = 0; m < 60; m++) { SP.base.gameTime++; E.rollActions(SP); if (SP.actInfo.actList.includes(926)) { has11 = true; break; } }
  assert.ok(has11, '行动池在解锁后可出现秘境(926)');
  console.log('秘境 OK：列表/破阵/开箱/遭遇/失败分支/完成与重置正常');
}

// ===== 宗门试炼：可闯关范围 / 开始 / 闯关成败 / 领奖 / 结束 / 重置 =====
{
  const SS = E.newState(); E.confirmCandidate(SS, E.rollCandidates(SS)[0], { linggen: 1101, modOn: false });
  SS.base.zmlv = 1; SS.zm.zmlv = 1; SS.base.state = 13; SS.actInfo.totalDays = 30; SS.actInfo.actList = [925]; SS.actInfo.curAction = null;
  const ri = E.slRankInfo(SS);
  assert.ok(ri.ok && ri.zmlvText.indexOf('当前宗门 1级') >= 0 && ri.stateRich.indexOf('color') >= 0, '试炼开始窗文案');
  assert.ok(ri.a === 1 && ri.rankText === '本次可闯第1~' + ri.t + '关' && ri.t >= 1, '可闯关范围 ' + ri.rankText);
  const b = E.slBegin(SS);
  assert.ok(b.ok && SS.slInfo.state === 1 && SS.slInfo.cur === SS.slInfo.start && SS.slInfo.max === ri.t && SS.slInfo.curId === 0, '开始试炼');
  assert.equal(SS.actInfo.curAction.id, 925, '开始试炼设为当前行动');
  assert.equal(SS.actInfo.totalDays, 30, '开始试炼不扣天');
  const st1 = withRandom(0, () => E.slStage(SS));
  assert.ok(st1.ok && st1.row && st1.content1 && st1.rewardText && st1.rateText.indexOf('成功率') === 0, '试炼关卡数据与成功率');
  assert.ok(SS.slInfo.curId > 0 && SS.slInfo.localRwd && st1.reward.length === 6, '选定关卡并入账 localRwd');
  const pr = withRandom(0, () => E.slRate(SS));
  assert.ok(pr.rate >= 0 && pr.rate <= 1, '成功率 0..1');
  E.slStage(SS); SS.slInfo.curRate = 1;
  const local1 = JSON.parse(JSON.stringify(SS.slInfo.localRwd));
  const n1 = E.slNext(SS);
  assert.ok(n1.ok && n1.win && SS.slInfo.cur === b.cur + 1 && JSON.stringify(SS.slInfo.rwd) === JSON.stringify(local1), '闯关成功：本关奖励入账、关数 +1');
  if (n1.state === 1) assert.equal(SS.slInfo.curId, 0, '下一关重新选关');
  let guard = 0;
  while (SS.slInfo.state === 1 && guard++ < 140) { E.slStage(SS); SS.slInfo.curRate = 1; E.slNext(SS); }
  assert.ok(SS.slInfo.state === 2 && SS.slInfo.cur === SS.slInfo.max, '闯至最高关 state=2');
  const st2 = E.slStage(SS);
  assert.ok(st2.ok && st2.row && st2.content1 && st2.rateText === '' && st2.rewardText, 'state=2 仍显示当前关内容且无成功率');
  const xw0 = SS.base.xiuwei, dv0 = SS.base.devote;
  const gr = E.slGrant(SS);
  assert.ok(gr.ok && SS.base.xiuwei >= xw0 && SS.base.devote >= dv0, '领取试炼奖励入包');
  const end = E.slEnd(SS);
  assert.ok(end.ok && SS.actInfo.totalDays === 25 && !SS.actInfo.actList.includes(925) && SS.actInfo.curAction === null, '结束试炼：扣 5 天、移除行动');
  assert.ok(SS.slInfo.state === 0 && SS.slInfo.cur === 0 && SS.slInfo.maxlv === end.maxlv && end.maxlv === ri.t, '结束重置 slInfo 并保留 maxlv');
  const dl = SS.dialog[SS.dialog.length - 1];
  assert.ok(dl.key === 105 && dl.val[0] === 1 && dl.val[1] === end.maxlv && end.text.indexOf('通过第') >= 0, '宗门试炼日志 105');
  // 失败流程
  const SF = E.newState(); E.confirmCandidate(SF, E.rollCandidates(SF)[0], { linggen: 1101, modOn: false });
  SF.base.zmlv = 1; SF.zm.zmlv = 1; SF.base.state = 13; SF.actInfo.totalDays = 30; SF.actInfo.actList = [925]; SF.actInfo.curAction = null;
  E.slBegin(SF); withRandom(0, () => E.slStage(SF));
  SF.slInfo.curRate = 0;
  const nf = E.slNext(SF);
  assert.ok(nf.ok && nf.win === false && SF.slInfo.state === 3 && SF.slInfo.cur === SF.slInfo.start, '闯关失败 state=3，关数不变');
  const stf = E.slStage(SF);
  assert.ok(stf.ok && stf.row && stf.content1 && stf.rateText === '', '失败后仍显示当前关内容');
  assert.equal(SF.slInfo.rwd[0].length + SF.slInfo.rwd[1].length + SF.slInfo.rwd[2].length + SF.slInfo.rwd[3].length + SF.slInfo.rwd[4].length + SF.slInfo.rwd[5].length, 0, '失败关奖励不入账');
  const endF = E.slEnd(SF);
  assert.ok(endF.ok && endF.end === 0 && endF.maxlv === 0 && endF.text.indexOf('未通过任何关卡') >= 0, '未过关心得日志');
  assert.equal(SF.actInfo.totalDays, 25, '失败结束也扣 5 天');
  SF.slInfo.maxlv = 7; SF.slInfo.state = 1;
  E.rollActions(SF);
  assert.ok(SF.slInfo.state === 0 && SF.slInfo.maxlv === 7, '新月份重置试炼但保留 maxlv');
  // 行动池：宗门等级 >=1 且第 49 月起能抽到 925
  let has925 = false; const SP = E.newState(); E.confirmCandidate(SP, E.rollCandidates(SP)[0], { linggen: 1101, modOn: false });
  SP.base.zmlv = 1;
  for (let m = 0; m < 90; m++) { SP.base.gameTime++; E.rollActions(SP); if (SP.actInfo.actList.includes(925)) { has925 = true; break; } }
  assert.ok(has925, '行动池在解锁后可出现宗门试炼(925)');
  console.log('宗门试炼 OK：可闯关 ' + ri.rankText + '；最高关 ' + end.maxlv + '；扣 5 天与重置正常');
}

// ===== 藏宝阁：进入 / 摸宝扣天 / 宝物入包与满阶折算 / 次数用尽 / 结束日志 / 重置 =====
{
  const SC = E.newState(); E.confirmCandidate(SC, E.rollCandidates(SC)[0], { linggen: 1101, modOn: false });
  SC.zm.zmlv = 1; SC.base.zhiwei = 1; SC.actInfo.totalDays = 30; SC.actInfo.actList = [928]; SC.actInfo.curAction = null;
  E.cbgEnsure(SC);
  const cp = E.cbgPos(SC);
  assert.equal(cp.baowNum, 1, '杂役弟子每次可摸宝 1 次');
  assert.ok(cp.richName.indexOf('杂役弟子') >= 0 && cp.richName.indexOf('color') >= 0, '职位富文本');
  const cf = E.cbgConfirm(SC);
  assert.ok(cf.ok && SC.cbgInfo.count === 1 && SC.cbgInfo.rwd.length === 0 && SC.cbgInfo.isVideo === false, '确认进入：次数=职位 baow_num');
  // 首次摸宝（强制抽到 1_3 组首行 90101 玄黄珠；lv1<maxLv3、k=1<t=7 → 得本体）
  const d0 = withRandom(0, () => E.cbgDraw(SC));
  assert.ok(d0.ok && d0.baowId === 90101 && d0.returnJade === 0, '首次摸宝得宝物 90101');
  assert.equal(SC.actInfo.totalDays, 25, '首次摸宝扣 5 天');
  assert.ok(SC.bw[90101] && SC.bw[90101].num === 0 && SC.bw[90101].lv === 1, '宝物入包 {num:0,lv:1}');
  assert.equal(SC.cbgInfo.count, 0, '次数-1');
  assert.equal(SC.cbgInfo.rwd.length, 1);
  // 继续摸宝：只耗次数不耗天；num 累加到 6 后下一次折算仙玉
  SC.cbgInfo.count = 20;
  let last = null;
  for (let i = 0; i < 6; i++) last = withRandom(0, () => E.cbgDraw(SC));
  assert.equal(SC.actInfo.totalDays, 25, '后续摸宝不再扣天');
  assert.equal(SC.bw[90101].num, 6, '重复获得 num 累加到 6');
  const xy0 = SC.base.xianyu;
  last = withRandom(0, () => E.cbgDraw(SC));
  assert.ok(last.ok && last.returnJade === D.baow[90101].return && SC.base.xianyu === xy0 + D.baow[90101].return, '满阶折算仙玉');
  assert.equal(SC.bw[90101].num, 6, '折算后不再增加宝物数量');
  assert.equal(SC.cbgInfo.rwd[SC.cbgInfo.rwd.length - 1][1], D.baow[90101].return, 'rwd 记录折算');
  // 次数为 0 时不能摸宝；视频（本复刻直接）+2 次一次
  SC.cbgInfo.count = 0; SC.cbgInfo.isVideo = false;
  assert.equal(E.cbgDraw(SC).ok, false, '次数为 0 不能摸宝');
  assert.ok(E.cbgVideo(SC).ok && SC.cbgInfo.count === 2 && SC.cbgInfo.isVideo === true, '视频回调 +2 次');
  assert.equal(E.cbgVideo(SC).ok, false, '每次进入只能看一次视频');
  // 结束：日志 key 15、行动 928 移除、不额外扣天、状态重置
  const td = SC.actInfo.totalDays;
  const ce = E.cbgEnd(SC);
  assert.ok(ce.ok && ce.text.indexOf('进入藏宝阁，摸宝得到') === 0 && ce.text.indexOf('玄黄珠') >= 0, '结束日志文案');
  const dl = SC.dialog[SC.dialog.length - 1];
  assert.ok(dl && dl.key === 15 && dl.val === ce.text, '日志 key 15');
  assert.ok(!SC.actInfo.actList.includes(928), '藏宝阁行动移除');
  assert.equal(SC.actInfo.totalDays, td, '结束不额外扣天');
  assert.equal(SC.cbgInfo.count, -1, '结束重置 count=-1');
  assert.equal(SC.cbgInfo.rwd.length, 0, '结束清空 rwd');
  assert.equal(SC.actInfo.curAction, null, 'curAction 清空');
  // 天数不足 5 时首次摸宝被拒绝（不扣成负数）
  SC.actInfo.totalDays = 3; SC.cbgInfo = { rwd: [], count: 1, isVideo: false };
  const fd = E.cbgDraw(SC);
  assert.ok(fd.ok === false && SC.actInfo.totalDays === 3 && SC.cbgInfo.count === 1 && SC.cbgInfo.rwd.length === 0, '天数不足不摸宝');
  // 月初重置 & 行动池能在 8 个月后出现 928
  SC.actInfo.totalDays = 30; SC.cbgInfo = { rwd: [[90101, 0]], count: 0, isVideo: true };
  E.rollActions(SC);
  assert.ok(SC.cbgInfo.count === -1 && SC.cbgInfo.rwd.length === 0 && SC.cbgInfo.isVideo === false, '新月份重置藏宝阁');
  let poolCbg = false; const SPC = E.newState(); E.confirmCandidate(SPC, E.rollCandidates(SPC)[0], { linggen: 1101, modOn: false });
  for (let m = 0; m < 100; m++) { SPC.base.gameTime++; E.rollActions(SPC); if (SPC.actInfo.actList.includes(928)) { poolCbg = true; break; } }
  assert.ok(poolCbg, '行动池在 8 月后可出现藏宝阁(928)');
  console.log('藏宝阁 OK：首次扣 5 天/重复入包/满阶折算仙玉/视频+2/日志 15');
}

// ===== 宗门产业：成功率 / 成功·失败结算 / 无视 / 月重置 / 行动池 =====
{
  const SC = E.newState(); E.confirmCandidate(SC, E.rollCandidates(SC)[0], { linggen: 1101, modOn: false });
  SC.base.zhiwei = 1; SC.zm.zmlv = 1; SC.base.state = 13;
  SC.actInfo.totalDays = 30; SC.actInfo.actList = [929]; SC.actInfo.curAction = null;
  const info = withRandom(0, () => E.cyBegin(SC));
  assert.ok(info.ok && info.id === 1 && info.event === '本门发现三亩灵田' && info.labor === '独自强行霸占', '宗门产业随机事件(1号灵田)');
  assert.ok(info.rate > 0 && info.rate <= 1 && /^成功率\d+%$/.test(info.rateText), '成功率 0..1 与文本');
  const cyRateExpect = Math.min(1, Math.floor(100 * E.power(SC) / (E.stRow(SC).power * 2)) / 100);
  assert.ok(Math.abs(info.rate - cyRateExpect) < 1e-9, '成功率公式与战力/境界标准战力/multiple 匹配');
  assert.equal(SC.cyInfo.id, 1, 'cyInfo 记录当前产业');
  const fr = withRandom(0, () => E.cyFight(SC));
  assert.ok(fr.ok && fr.win === true && Array.isArray(fr.data), '强制成功');
  assert.equal(fr.data[0], 1, '奖励值 dealRewardInfo2(5|1|0|100) = 1');
  assert.ok(fr.data[1] >= 35 && fr.data[1] <= 50, '月俸在 salary1..salary2');
  const dv0 = SC.base.devote || 0, cs0 = SC.base.cysalary || 0, td0 = SC.actInfo.totalDays;
  const st = E.cySettle(SC, true, [1, 35]);
  assert.ok(st.ok && SC.base.devote === dv0 + 1 && SC.base.cysalary === cs0 + 35, '成功加宗门贡献与月俸累计');
  assert.ok(SC.actInfo.totalDays === td0 - 3 && !SC.actInfo.actList.includes(929), '结算扣 3 天并移除行动 929');
  const dlg1 = SC.dialog[SC.dialog.length - 1];
  assert.ok(dlg1 && dlg1.key === 16 && dlg1.val === '本门发现三亩灵田，独自强行霸占成功，宗门贡献+1，月俸+35', '日志 16 文案');
  assert.ok(SC.actInfo.curAction === null && SC.cyInfo === null, '结算后清空 cyInfo/curAction');

  withRandom(0, () => E.cyBegin(SC)); SC.cyInfo.rate = 0; SC.base.lucky = 0;
  SC.actInfo.totalDays = 30; SC.actInfo.actList = [929]; SC.actInfo.curAction = null;
  const fl = withRandom(0.5, () => E.cyFight(SC));
  assert.ok(fl.ok && fl.win === false && fl.data === null, '成功率 0 必败');
  const dv1 = SC.base.devote, cs1 = SC.base.cysalary;
  const sl = E.cySettle(SC, false, null);
  assert.ok(sl.ok && SC.base.devote === dv1 && SC.base.cysalary === cs1, '失败不发奖');
  assert.ok(sl.text === '本门发现三亩灵田，独自强行霸占失败，请提升战力增加成功率', '失败文案');
  assert.ok(!SC.actInfo.actList.includes(929) && SC.actInfo.totalDays === 27, '失败同样扣 3 天并移除行动');

  const SK = E.newState(); E.confirmCandidate(SK, E.rollCandidates(SK)[0], { linggen: 1101, modOn: false });
  SK.base.zhiwei = 1; SK.actInfo.totalDays = 30; SK.actInfo.actList = [929]; SK.actInfo.curAction = null;
  E.cyBegin(SK);
  E.cySkip(SK);
  assert.ok(!SK.actInfo.actList.includes(929) && SK.actInfo.totalDays === 30 && SK.cyInfo === null, '无视：不扣天、移除行动');
  SK.cyInfo = { id: 1, rate: 0.5, day: 3 }; E.rollActions(SK);
  assert.equal(SK.cyInfo, null, 'rollActions 重置 cyInfo');
  const SP = E.newState(); E.confirmCandidate(SP, E.rollCandidates(SP)[0], { linggen: 1101, modOn: false });
  SP.zm.zmlv = 1; let has929 = false;
  for (let m = 0; m < 120; m++) { SP.base.gameTime++; E.rollActions(SP); if (SP.actInfo.actList.includes(929)) { has929 = true; break; } }
  assert.ok(has929, '行动池在宗门1级解锁后可出现宗门产业(929)');
  console.log('宗门产业 OK：成功率 ' + info.rateText + '；贡献+' + st.devote + ' 月俸+' + st.salary + '；失败/无视/重置正常');
}

// ===== 深渊魔窟：列表 / 进入 / 击杀 / 收服 / 炼化 / 逃跑 / 完成 =====
{
  const SM = E.newState(); E.confirmCandidate(SM, E.rollCandidates(SM)[0], { linggen: 1101, modOn: false });
  SM.base.state = 13; SM.base.zhiwei = 1; SM.actInfo.totalDays = 30; SM.actInfo.actList = [931]; SM.actInfo.curAction = null;
  E.mkEnsure(SM); E.mkSetData(SM);
  assert.ok(SM.mkInfo.mkList.length >= 1 && SM.mkInfo.mkList.length <= 6, '魔窟列表 1~6 个');
  const minfo = E.mkListInfo(SM);
  assert.ok(minfo.length === SM.mkInfo.mkList.length && minfo.some((x) => x.canEnter), '至少 1 个魔窟可进入');
  assert.ok(minfo[0].row.min_state <= SM.base.state, '首个魔窟境界不高于玩家');
  const pe = minfo.filter((x) => x.canEnter)[0];
  const er = withRandom(0, () => E.mkEnter(SM, pe.idx));
  assert.ok(er.ok && SM.mkInfo.state === 1 && SM.actInfo.totalDays === 30 - pe.row.days, '进入魔窟扣对应天数');
  assert.ok(SM.mkInfo.xm && SM.mkInfo.xm.award[0] === 16, 'xm 异火奖励类型 16');
  assert.equal(SM.actInfo.curAction.id, 931, '进入魔窟 curAction=931');
  assert.equal(E.mkEnter(SM, pe.idx).ok, false, '同一魔窟不能重复进入');
  const cur = E.mkCur(SM);
  assert.ok(cur.ok && cur.rate1 >= 0 && cur.rate1 <= 100 && cur.rate2 >= cur.rate1 && cur.rate2 <= 100, '成功率范围');
  assert.ok(cur.rate1Text.indexOf('成功率 ') === 0 && cur.rate1Text.slice(-1) === '%', 'rate1 文案');
  const kr = withRandom(0, () => E.mkKill(SM));
  assert.ok(kr.ok && kr.win === true && kr.award > 0 && kr.yh && kr.yh.name, '击杀成功获得异火');
  assert.ok(kr.pinText.indexOf('级') >= 0, '异火品阶文案');
  assert.equal(kr.count, 0, '收服前拥有 0 个异火');
  const sfr = E.mkShoufu(SM);
  assert.ok(sfr.ok && sfr.full === false && SM.yh.list.length === 1, '收服异火入包');
  assert.ok(Math.abs(SM.yh.power - (D.yih[kr.award].power || 0)) < 1e-6, '收服后异火战力重算');
  const pw0 = SM.base.power, lh0 = (D.yih[kr.award] || {}).lh_power || 0;
  const lr = E.mkLihuaNew(SM);
  assert.ok(lr.ok && SM.base.power === pw0 + lh0, '炼化新异火加战力');
  const yids = Object.keys(D.yih).map(Number);
  SM.yh.list = yids.slice(0, 5); E.recalc(SM);
  const sf2 = E.mkShoufu(SM);
  assert.ok(sf2.ok && sf2.full === true && SM.yh.list.length === 5, '异火已满时收服转炼化');
  const yi = E.mkYhInfo(SM);
  assert.ok(yi.ok && yi.list.length === 5 && yi.desc.indexOf('境界最多可拥有 5/' + yi.max + '异火') >= 0, '异火列表与上限描述');
  const rid = yi.list[0].id, rlh = yi.list[0].lh_power || 0, pw1 = SM.base.power;
  const lo = E.mkLihuaOwn(SM, rid);
  assert.ok(lo.ok && SM.yh.list.length === 4 && SM.base.power === pw1 + rlh, '炼化已有异火：移除+加战力');
  SM.mkInfo.xm.power = 1;
  const ew = withRandom(0, () => E.mkEscape(SM));
  assert.ok(ew.ok && ew.win === true && ew.label === '逃跑成功' && ew.text.indexOf('毫发无伤') >= 0, '逃跑成功');
  SM.mkInfo.xm.power = 99999999;
  SM.hurtInfo.state = 0;
  const el = withRandom(0.5, () => E.mkEscape(SM));
  assert.ok(el.ok && el.win === false && el.label === '逃跑失败' && el.text.indexOf('重伤') >= 0 && SM.hurtInfo.state === 2, '逃跑失败重伤');
  SM.hurtInfo.state = 0;
  const kl1 = withRandom(0.5, () => E.mkKill(SM));
  assert.ok(kl1.ok && kl1.win === false && kl1.text.indexOf('毫发无伤') >= 0, '击杀失败无伤文案');
  SM.hurtInfo.state = 0;
  const kl2 = withRandom(0.3, () => E.mkKill(SM));
  assert.ok(kl2.ok && kl2.win === false && kl2.text.indexOf('重伤') >= 0 && SM.hurtInfo.state === 2, '击杀失败重伤');
  SM.actInfo.totalDays = 20; SM.actInfo.actList = [931];
  const fr = E.mkFinish(SM);
  assert.ok(fr.ok && SM.mkInfo.state === 0 && SM.mkInfo.mkList.length === 0 && SM.actInfo.totalDays === 20 && !SM.actInfo.actList.includes(931) && SM.actInfo.curAction === null, '完成魔窟：重置+移除 931+不额外扣天');
  SM.mkInfo.state = 1; E.rollActions(SM);
  assert.ok(SM.mkInfo.state === 0 && SM.mkInfo.mkList.length === 0, '新月份重置 mkInfo');
  const SP = E.newState(); E.confirmCandidate(SP, E.rollCandidates(SP)[0], { linggen: 1101, modOn: false });
  let has931 = false;
  for (let m = 0; m < 130; m++) { SP.base.gameTime++; E.rollActions(SP); if (SP.actInfo.actList.includes(931)) { has931 = true; break; } }
  assert.ok(has931, '行动池在解锁后可出现 931 深渊魔窟');
  console.log('深渊魔窟 OK：击杀/收服/炼化/逃跑/完成与重置正常');
}

// ===== 宗门禁地：事件 / 确认 / 逃跑 / 神器 / 重复转化 / 完成 =====
{
  const SJ = E.newState(); E.confirmCandidate(SJ, E.rollCandidates(SJ)[0], { linggen: 1101, modOn: false });
  SJ.base.state = 13; SJ.actInfo.totalDays = 30; SJ.actInfo.actList = [932]; SJ.actInfo.curAction = null;
  E.jdEnsure(SJ);
  assert.equal(SJ.jdInfo.state, 0, 'jdInfo 初始 state=0');
  for (let i = 0; i < E.D.zmjd.length; i++) {
    const row = E.D.zmjd[i];
    const rv = (row.rate1 - 0.5) / 10000;
    assert.equal(withRandom(rv, () => E.jdEventType(SJ)), row.id, '事件类型 ' + row.id + ' 命中');
    const de = withRandom(rv, () => E.jdDealEvent(SJ));
    assert.equal(de.type, row.id, '事件 ' + row.id + ' 结算类型');
    if (de.type === 2) assert.ok(de.event.award && String(de.event.award).split('|').length === 4, 'type2 award');
    if (de.type === 3) assert.ok(de.event.xw !== null && de.event.power > 0, 'type3 xw/power');
    if (de.type === 4) assert.ok(de.event.ym && de.event.ym.id > 0, 'type4 ym');
    if (de.type === 5) assert.ok(de.event.zf && de.event.zf.id >= 1, 'type5 zf');
  }
  // jdBegin：进入扣 5 天；重复进入不再扣
  const SJ2 = E.newState(); E.confirmCandidate(SJ2, E.rollCandidates(SJ2)[0], { linggen: 1101, modOn: false });
  SJ2.base.state = 13; SJ2.actInfo.totalDays = 30; SJ2.actInfo.actList = [932]; SJ2.actInfo.curAction = null; E.jdEnsure(SJ2);
  const b2 = withRandom(0, () => E.jdBegin(SJ2));
  assert.ok(b2.ok && SJ2.jdInfo.state === 1 && SJ2.jdInfo.days === 5 && SJ2.actInfo.totalDays === 25, '进入禁地扣 5 天');
  assert.equal(SJ2.actInfo.curAction.id, 932, 'curAction=932');
  E.jdBegin(SJ2);
  assert.equal(SJ2.actInfo.totalDays, 25, '重开不重复扣天');
  // 文案 4 段
  SJ2.jdInfo.type = 1; SJ2.jdInfo.event = {}; SJ2.jdInfo.days = 5;
  const ln = E.jdLines(SJ2);
  assert.ok(ln.length === 4 && ln[0].indexOf('进入禁地') === 0 && ln[3].indexOf('5') >= 0, 'type1 文案含天数');
  // type2：award 11|1|1|1 显示与发放
  SJ2.actInfo.actList = [932]; SJ2.jdInfo = { state: 1, type: 2, days: 5, event: { award: '11|1|1|1' } };
  const i2 = E.jdType2Info(SJ2);
  assert.ok(i2.ok && i2.sz === false && i2.d === 11 && i2.wp && i2.wp.name, 'type2 物品显示');
  const g0 = SJ2.gf.list.length;
  withRandom(0, () => E.jdConfirm(SJ2));
  assert.ok(SJ2.gf.list.length === g0 + 1, 'type2 功法入包');
  assert.equal(SJ2.jdInfo.state, 0, '确认后 state=0'); assert.ok(!SJ2.actInfo.actList.includes(932), '确认后移除 932');
  // type3：加修为与战力
  SJ2.actInfo.actList = [932]; SJ2.jdInfo = { state: 1, type: 3, days: 5, event: { xw: 1000, power: 100 } };
  const i3 = E.jdType3Info(SJ2);
  const xi0 = SJ2.base.xiuwei, bp0 = SJ2.base.power, td0 = SJ2.actInfo.totalDays;
  assert.ok(i3.ok && i3.xw === 1000 && i3.power === 100, 'type3 info');
  withRandom(0, () => E.jdConfirm(SJ2));
  assert.ok(SJ2.base.xiuwei === xi0 + 1000 && SJ2.base.power === bp0 + 100, 'type3 奖励');
  assert.ok(!SJ2.actInfo.actList.includes(932) && SJ2.actInfo.totalDays === td0, 'type3 完成后 0 天移除');
  // type4 击杀胜 + 神器 + 重复转化
  const SJ3 = E.newState(); E.confirmCandidate(SJ3, E.rollCandidates(SJ3)[0], { linggen: 1101, modOn: false });
  SJ3.base.state = 13; SJ3.base.power = 1000; SJ3.actInfo.totalDays = 30; SJ3.actInfo.actList = [932]; E.jdEnsure(SJ3);
  SJ3.jdInfo = { state: 1, type: 4, days: 5, event: { ym: { id: 1, name: '骷髅精', grade: 1, power: 1, state: 13 } } };
  const i4 = E.jdType4Info(SJ3);
  assert.ok(i4.ok && i4.rate1 === 100 && i4.rate2 === 100 && i4.rate1Text === '成功率 100%', 'type4 成功率');
  const r4 = withRandom(0, () => E.jdYmFight(SJ3, false));
  assert.ok(r4.ok && r4.win && r4.sqId > 0 && SJ3.sq[r4.sqId] && SJ3.sq[r4.sqId].lv === 1, 'type4 击杀胜得神器');
  assert.ok(SJ3.sq.power > 0, '神器战力重算');
  assert.equal(SJ3.jdInfo.state, 0); assert.ok(!SJ3.actInfo.actList.includes(932), '战斗后 state=0 移除 932');
  const x0 = SJ3.base.xianyu, rr = E.jdResult(SJ3, true, r4.sqId, 'kill');
  assert.ok(rr.ok && rr.win && rr.converted && rr.jade === E.D.shenq[r4.sqId].return, '重复神器转化仙玉');
  assert.equal(SJ3.base.xianyu, x0 + rr.jade, '仙玉入账');
  const f1 = withRandom(0.9, () => E.jdResult(SJ3, false, 0, 'kill'));
  assert.ok(!f1.win && f1.hurt === false && f1.text.indexOf('毫发无伤') >= 0, '击杀失败无伤文案');
  const f2 = withRandom(0.2, () => E.jdResult(SJ3, false, 0, 'pz'));
  assert.ok(!f2.win && f2.hurt === true && f2.text.indexOf('重伤') >= 0 && SJ3.hurtInfo.state === 2, '破阵失败重伤');
  // 逃跑胜/败
  SJ3.hurtInfo.state = 0; SJ3.actInfo.actList = [932];
  SJ3.jdInfo = { state: 1, type: 4, days: 5, event: { ym: { id: 1, name: '骷髅精', grade: 1, power: 1, state: 13 } } };
  const es1 = withRandom(0, () => E.jdYmFight(SJ3, true));
  assert.ok(es1.ok && es1.win === true && es1.label === '逃跑成功' && es1.text === '逃跑成功，你毫发无伤', '逃跑成功');
  SJ3.actInfo.actList = [932];
  SJ3.jdInfo = { state: 1, type: 4, days: 5, event: { ym: { id: 1, name: '骷髅精', grade: 1, power: 1000000000, state: 13 } } };
  const es2 = withRandom(0.5, () => E.jdYmFight(SJ3, true));
  assert.ok(es2.ok && es2.win === false && es2.text.indexOf('重伤') >= 0 && SJ3.hurtInfo.state === 2, '逃跑失败重伤');
  // type5 破阵胜 + 文案第 3 段
  SJ3.hurtInfo.state = 0; SJ3.actInfo.actList = [932];
  SJ3.jdInfo = { state: 1, type: 5, days: 5, event: { zf: { id: 1, name: '冰火阵', grade: 1, rate1: 100, rate2: 100 } } };
  const i5 = E.jdType5Info(SJ3);
  assert.ok(i5.ok && i5.rate1 === 100 && i5.rate1Text === '成功率 100%', 'type5 info');
  const l5 = E.jdLines(SJ3);
  assert.ok(l5[2].indexOf('冰火阵') >= 0, 'type5 第 3 段为阵名');
  const r5 = withRandom(0, () => E.jdZfFight(SJ3, false));
  assert.ok(r5.ok && r5.win && r5.sqId > 0, 'type5 破阵胜得神器');
  // 行动池可出现 932
  const SPZ = E.newState(); E.confirmCandidate(SPZ, E.rollCandidates(SPZ)[0], { linggen: 1101, modOn: false });
  SPZ.base.zmlv = 1; let has932 = false;
  for (let m = 0; m < 80; m++) { SPZ.base.gameTime++; E.rollActions(SPZ); if (SPZ.actInfo.actList.includes(932)) { has932 = true; break; } }
  assert.ok(has932, '行动池可出现宗门禁地 932');
  console.log('宗门禁地 OK：事件 1~5/确认/逃跑/神器/重复转化/完成正常');
}

console.log('\n全部引擎自检通过 ✔');
