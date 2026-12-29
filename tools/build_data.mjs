// 把从 APK 解包提取的原始数据表 (tools/source/tables.json) 压缩成网页使用的 data.js。
// 用法: node tools/build_data.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const raw = JSON.parse(readFileSync(join(here, 'source/tables.json'), 'utf8'));
const rows = (t) => Object.values(raw['xxrs_' + t]);
const ints = (s) => String(s).split('|').map(Number);
const needOf = (s) => (s && s !== 0 ? ints(s) : [0, 0]);
const D = {};

// 境界
D.states = rows('state').map((r) => {
  const n = needOf(r.need);
  return { id: r.id, name: r.name, grade: r.grade, need: n[1] | 0, power: r.power, gong_num: r.gong_num, shou_num: r.shou_num, lingq_num: r.lingq_num, pmh_num: r.pmh_num, yih_num: r.yih_num, rate: r.rate, rate_dany: r.rate_dany, xianyu_num: r.xianyu_num };
});

// 灵根 (50 条 = 10 形态 × 5 品阶)
D.bodies = rows('body').map((r) => ({
  id: r.id, name: r.name, form: r.form, type: ints(r.type), dan_type: ints(r.dan_type), lingq_type: ints(r.lingq_type), lingy_type: ints(r.lingy_type),
  pin: r.pin, grade: r.grade, state_ratio: r.state_ratio, gongfa_ratio: r.gongfa_ratio, dany_ratio: r.dany_ratio, lingy_ratio: r.lingy_ratio,
  gongfa_lv: r.gongfa_lv, num: r.num, reborn_point: r.reborn_point, des: r.des,
}));

// 月度行动
D.actions = rows('action').map((r) => ({ id: r.id, form: r.form, target: r.target, order: r.order, zm_level: r.zm_level, name: r.name, pic: r.pic, days: r.days, days_add: r.days_add, only_m: r.only_m, cd_m: r.cd_m, open_m1: r.open_m1, open_m2: r.open_m2, rate: r.rate }));

// 藏经阁
D.cangjg = {};
for (const r of rows('cangjg')) {
  const k = r.state1 + '_' + r.state2;
  (D.cangjg[k] ||= { list: [], maxRate: 0 });
  D.cangjg[k].list.push({ des: r.des.split('|'), award: ints(r.award), rate1: r.rate1, rate2: r.rate2 });
  D.cangjg[k].maxRate = Math.max(D.cangjg[k].maxRate, r.rate2);
}

const groupBy = (list, keyFn) => { const m = {}; for (const r of list) (m[keyFn(r)] ||= []).push(r); return m; };
const pool = (list) => { const m = {}; for (const r of list) ((m[r.kind + '_' + r.pin]) ||= []).push(r.id); return m; };

// 功法
const gongRows = rows('gong');
D.gong = Object.fromEntries(gongRows.map((r) => [r.id, { name: r.name, type: r.type, kind: r.kind, mark: r.mark, pin: r.pin, grade: r.grade }]));
D.gongPool = pool(gongRows);
D.gongUp = Object.fromEntries(Object.entries(groupBy(rows('gong_up'), (r) => r.gongfa_id)).map(([id, l]) => [id, l.sort((a, b) => a.lv - b.lv).map((r) => ({ need: needOf(r.need)[1], power: r.power }))]));
D.ronghe = groupBy(rows('ronghe'), (r) => r.form);
for (const f in D.ronghe) D.ronghe[f].sort((a, b) => a.id - b.id);

// 练功房
D.liangfBuff = groupBy(rows('liangf_buff'), (r) => r.days);
for (const k in D.liangfBuff) D.liangfBuff[k] = D.liangfBuff[k].map((r) => [r.name, r.num1, r.num2, r.mark]);
D.liangfEffect = groupBy(rows('liangf_effect'), (r) => r.state + '_' + r.days);
for (const k in D.liangfEffect) D.liangfEffect[k] = D.liangfEffect[k].sort((a, b) => a.mark1 - b.mark1).map((r) => [r.mark1, r.mark2, needOf(r.award)[1], r.des, r.grade]);

// 地点探索
D.locals = rows('local').map((r) => ({ id: r.id, name: r.name, place: r.place }));
D.localFind = {};
for (const r of rows('local_find').sort((a, b) => a.local_id - b.local_id || a.days - b.days)) {
  (D.localFind[r.local_id] ||= [])[r.days - 1] = { kind: r.kind, rates: [r.pin_rate1, r.pin_rate2, r.pin_rate3, r.pin_rate4], des1: r.des1.split('|'), des2: r.des2.split('|') };
}

// 灵兽
const shouRows = rows('shou');
D.shou = Object.fromEntries(shouRows.map((r) => [r.id, { name: r.name, type: r.type, kind: r.kind, mark: r.mark, pin: r.pin, grade: r.grade, award: ints(r.award) }]));
D.shouPool = pool(shouRows);
D.shouUp = Object.fromEntries(Object.entries(groupBy(rows('shou_up'), (r) => r.shou_id)).map(([id, l]) => [id, l.sort((a, b) => a.lv - b.lv).map((r) => ({ need: needOf(r.need)[1], power: r.power }))]));
D.shouPk = groupBy(rows('shou_pk'), (r) => r.form + '_' + r.kind + '_' + r.pin);
for (const k in D.shouPk) D.shouPk[k].sort((a, b) => a.multiple1 - b.multiple1);
D.shouFit = Object.fromEntries(Object.entries(groupBy(rows('shou_fit'), (r) => r.body_id)).map(([id, l]) => [id, l.map((r) => [r.form, r.type1_num, r.type2_num, r.type3_num, r.type4_num, r.type5_num, r.fit_point])]));
D.shouFitAdd = rows('shou_fitadd').sort((a, b) => a.fit_point1 - b.fit_point1).map((r) => [r.fit_point1, r.fit_point2, r.add]);
D.shouhe = Object.fromEntries(rows('shouhe').map((r) => [r.id, { name: r.name, kind: r.kind, mark: r.mark, grade: r.grade }]));

// 采药 / 灵草
D.caiy = rows('caiy').map((r) => ({ state1: r.state1, state2: r.state2, des: r.des.split('|'), award: ints(r.award), rate1: r.rate1, rate2: r.rate2 }));
D.caiyDays = groupBy(rows('caiy_days'), (r) => r.days);
for (const k in D.caiyDays) D.caiyDays[k] = D.caiyDays[k].sort((a, b) => a.rate1 - b.rate1).map((r) => [r.num, r.rate1, r.rate2]);
const mat = (t) => Object.fromEntries(rows(t).map((r) => [r.id, { name: r.name, type: r.type, kind: r.kind, mark: r.mark, pin: r.pin, grade: r.grade }]));
D.lingc = mat('lingc'); D.lingcPool = pool(rows('lingc'));
D.zhuc = mat('zhuc'); D.zhucPool = pool(rows('zhuc'));
D.lingq = mat('lingq'); D.lingqPool = pool(rows('lingq'));
D.lingqTier = groupBy(rows('lingq'), (r) => r.kind);
for (const k in D.lingqTier) D.lingqTier[k] = D.lingqTier[k].map((r) => r.id);
D.lingqUp = Object.fromEntries(Object.entries(groupBy(rows('lingq_up'), (r) => r.lingq_id)).map(([id, l]) => [id, l.sort((a, b) => a.lv - b.lv).map((r) => ({ need: needOf(r.need)[1], power: r.power }))]));

// 丹药
D.dany = rows('dany').map((r) => ({ id: r.id, name: r.name, type: r.type, lv: r.lv, mark: r.mark, form: r.form, grade: r.grade, need_state: r.need_state, liand_state1: r.liand_state1, liand_state2: r.liand_state2, value: r.value }));

// 储物戒
D.lingy = rows('lingy').map((r) => ({ id: r.id, name: r.name, type: r.type, grade: r.grade, power: r.power }));
D.yih = Object.fromEntries(rows('yih').map((r) => [r.id, { name: r.name, kind: r.kind, pin: r.pin, grade: r.grade, power: r.power, lh_power: r.lh_power }]));
D.shenq = Object.fromEntries(rows('shenq').map((r) => [r.id, { name: r.name, grade: r.grade, return: r.return }]));
D.shenqUp = Object.fromEntries(Object.entries(groupBy(rows('shenq_up'), (r) => r.shenq_id)).map(([id, l]) => [id, l.sort((a, b) => a.lv - b.lv).map((r) => ({ need: r.need, num: r.num, power: r.power }))]));
D.baow = Object.fromEntries(rows('baow').map((r) => [r.id, { name: r.name, grade: r.grade, type: r.type, return: r.return }]));
D.baowUp = Object.fromEntries(Object.entries(groupBy(rows('baow_up'), (r) => r.baow_id)).map(([id, l]) => [id, l.sort((a, b) => a.lv - b.lv).map((r) => ({ value: r.value, num: r.num, des: r.des }))]));

// 宗门任务
D.renw = groupBy(rows('renw'), (r) => r.zm_level);
for (const k in D.renw) D.renw[k] = D.renw[k].map((r) => ({ id: r.id, content: r.content, grade: r.grade, days: r.days, fail_rate: r.fail_rate, is_jiaow: r.is_jiaow, award1: ints(r.award1), award2: r.award2 ? ints(r.award2) : null }));

// 气运
D.lucky = groupBy(rows('lucky'), (r) => r.type);
for (const k in D.lucky) D.lucky[k] = D.lucky[k].sort((a, b) => a.lucky1 - b.lucky1).map((r) => [r.lucky1, r.lucky2, r.rate]);

// 出身 / 姓名 / 宗门 / 头像
D.shenfen = rows('shenfen').map((r) => ({ id: r.id, xb: r.xb, power1: r.power1, power2: r.power2, lucky1: r.lucky1, lucky2: r.lucky2, des: r.des }));
D.zmPos = rows('zm_position').map((r) => ({ id: r.id, shenfen: r.shenfen, grade: r.grade, shenfen_lv: r.shenfen_lv, devote: r.devote, level: r.level, baow_num: r.baow_num, num1: r.num1, num2: r.num2, power1: r.power1, power2: r.power2, lucky1: r.lucky1, lucky2: r.lucky2, state1: r.state1, state2: r.state2, salary1: r.salary1, salary2: r.salary2 }));
D.mz = groupBy(rows('mz'), (r) => r.xb);
for (const k in D.mz) D.mz[k] = D.mz[k].map((r) => [r.mz1, r.mz2]);
D.zmmz = rows('zmmz').map((r) => [r.mz1, r.mz2]);
D.photos = groupBy(rows('photo').filter((r) => r.use), (r) => r.sex);
for (const k in D.photos) D.photos[k] = D.photos[k].map((r) => r.id);

// NPC / 交情 / 随机事件 / 月事件
D.jiaoq = rows('jiaoq').map((r) => ({ id: r.id, name: r.name, grade: r.grade, jiaoq1: r.jiaoq1, jiaoq2: r.jiaoq2 }));
D.actionEvent = groupBy(rows('action_event'), (r) => r.action_id);
D.tfsj = groupBy(rows('tfsj'), (r) => r.shenfen_lv);
D.tfsjXz = groupBy(rows('tfsj_xz'), (r) => r.tfsj_id);

// 玄榜 / 擂台（行动事件描述按 type 分组：3=胜、4=负；擂台另有 1/2/5/6）
D.leitDes = groupBy(rows('leit_des'), (r) => r.type);
for (const k in D.leitDes) D.leitDes[k] = D.leitDes[k].map((r) => ({ id: r.id, type: r.type, des: r.des }));
D.xbjl = rows('xbjl').map((r) => ({ id: r.id, rank: r.rank, des: r.des, award: r.award }));
D.leit = rows('leit').map((r) => ({ id: r.id, is_appear: r.is_appear, jq1: r.jq1, jq2: r.jq2, shenfen_lv1: r.shenfen_lv1, shenfen_lv2: r.shenfen_lv2, stake: r.stake, content: r.content, jiaow_content1: r.jiaow_content1, jiaow_content2: r.jiaow_content2, award1: r.award1, award2: r.award2 }));
D.xddh = rows('xddh').map((r) => ({ id: r.id, is_appear: r.is_appear, is_zm: r.is_zm, jq1: r.jq1, jq2: r.jq2, shenfen_lv1: r.shenfen_lv1, shenfen_lv2: r.shenfen_lv2, jiaow_content1: r.jiaow_content1, jiaow_content2: r.jiaow_content2, award1: r.award1, award2: r.award2 }));
D.xddhJl = rows('xddh_jl').map((r) => ({ id: r.id, shenfen: r.shenfen, award1: r.award1, award2: r.award2, award3: r.award3 }));
// 拍卖会 / 气运加成（xxrs_pmh 65 行按 num 1..5 分场；xxrs_lucky 按 type 分组，type 3=拍卖成功率加成）
D.pmh = rows('pmh').map((r) => ({ id: r.id, num: r.num, award: ints(r.award), need: ints(r.need), rate: r.rate }));
D.lucky = groupBy(rows('lucky'), (r) => r.type);
for (const k in D.lucky) D.lucky[k] = D.lucky[k].map((r) => ({ lucky1: r.lucky1, lucky2: r.lucky2, rate: r.rate }));
// 游历（xxrs_youl 按 type 分组；xxrs_youl_rate 10 行：1~8 为 form=1 选项图标/区间，9=交情、10=意外）
D.youl = groupBy(rows('youl'), (r) => r.type);
for (const k in D.youl) D.youl[k] = D.youl[k].map((r) => ({ id: r.id, type: r.type, form: r.form, is_sex: r.is_sex, state1: r.state1, state2: r.state2, day: r.day, content: r.content, shou_id: r.shou_id, is_end: r.is_end, award: r.award, jiaow_content: r.jiaow_content }));
D.youlRate = rows('youl_rate').map((r) => ({ id: r.id, type: r.type, form: r.form, min_day: r.min_day, rate1: r.rate1, rate2: r.rate2, pic: r.pic }));
// 秘境（mij 27 行；type 6 行；poz/pk_fit/box 按品阶等分组；pk 按 grade_type 分组）
D.mij = rows('mij').map((r) => ({ id: r.id, name: r.name, grade: r.grade, min_state: r.min_state, days: r.days, rate: r.rate }));
D.mijType = rows('mij_type').map((r) => ({ id: r.id, type: r.type, name: r.name, rate1: r.rate1, rate2: r.rate2 }));
D.mijPoz = groupBy(rows('mij_poz'), (r) => r.mij_grade);
for (const k in D.mijPoz) D.mijPoz[k] = D.mijPoz[k].map((r) => ({ id: r.id, mij_grade: r.mij_grade, name: r.name, day: r.day, answer1: r.answer1, answer2: r.answer2, answer3: r.answer3, right: r.right, pic: r.pic, award: r.award }));
D.mijPk = groupBy(rows('mij_pk'), (r) => r.mij_grade + '_' + r.type);
for (const k in D.mijPk) D.mijPk[k] = D.mijPk[k].map((r) => ({ id: r.id, mij_grade: r.mij_grade, name: r.name, type: r.type }));
D.mijPkFit = groupBy(rows('mij_pk_fit'), (r) => r.pk_id);
for (const k in D.mijPkFit) D.mijPkFit[k] = D.mijPkFit[k].map((r) => ({ id: r.id, pk_id: r.pk_id, type: r.type, name: r.name, power1: r.power1, power2: r.power2, day: r.day, rate: r.rate, award: r.award, content1: r.content1, content2: r.content2 }));
D.mijBox = groupBy(rows('mij_box'), (r) => r.mij_grade);
for (const k in D.mijBox) D.mijBox[k] = D.mijBox[k].map((r) => ({ id: r.id, mij_grade: r.mij_grade, award: r.award, rate1: r.rate1, rate2: r.rate2 }));
// 宗门试炼：xxrs_shilian 按 num(关卡) 分组；xxrs_shilian_fit 按 shilian_id 分组
D.shilian = groupBy(rows('shilian'), (r) => r.num);
for (const k in D.shilian) D.shilian[k] = D.shilian[k].map((r) => ({ id: r.id, min_state: r.min_state, num: r.num, form: r.form, zm_lv: r.zm_lv, content1: r.content1, content2: r.content2, shou_id: r.shou_id, award1: r.award1, award2: r.award2, award3: r.award3 }));
D.shilianFit = groupBy(rows('shilian_fit'), (r) => r.shilian_id);
for (const k in D.shilianFit) D.shilianFit[k] = D.shilianFit[k].map((r) => ({ id: r.id, shilian_id: r.shilian_id, power1: r.power1, power2: r.power2, rate1: r.rate1, rate2: r.rate2 }));
// 藏宝阁：xxrs_cangbg 按 zm_lv1_zm_lv2 分组
D.cangbg = groupBy(rows('cangbg'), (r) => r.zm_lv1 + '_' + r.zm_lv2);
for (const k in D.cangbg) D.cangbg[k] = D.cangbg[k].map((r) => ({ id: r.id, zm_lv1: r.zm_lv1, zm_lv2: r.zm_lv2, baow_id: r.baow_id, rate1: r.rate1, rate2: r.rate2 }));
// 宗门产业：xxrs_zmcy 按 shenfen_lv 分组
D.zmcy = groupBy(rows('zmcy'), (r) => r.shenfen_lv);
for (const k in D.zmcy) D.zmcy[k] = D.zmcy[k].map((r) => ({ id: r.id, shenfen_lv: r.shenfen_lv, event: r.event, labor: r.labor, multiple: r.multiple, award: r.award, salary1: r.salary1, salary2: r.salary2 }));

// 深渊魔窟：xxrs_symk 按 min_state 分组；xxrs_symk_xm 按 mk_id 分组；异火池按 kind_pin 分组
D.symk = groupBy(rows('symk'), (r) => r.min_state);
for (const k in D.symk) D.symk[k] = D.symk[k].map((r) => ({ id: r.id, name: r.name, grade: r.grade, min_state: r.min_state, days: r.days, rate: r.rate }));
D.symkXm = groupBy(rows('symk_xm'), (r) => r.mk_id);
for (const k in D.symkXm) D.symkXm[k] = D.symkXm[k].map((r) => ({ id: r.id, mk_id: r.mk_id, name: r.name, grade: r.grade, power1: r.power1, power2: r.power2, state1: r.state1, state2: r.state2, des: r.des, award1: r.award1, award2: r.award2 }));
D.yihPool = {};
rows('yih').forEach((r) => { const k = r.kind + '_' + r.pin; (D.yihPool[k] = D.yihPool[k] || []).push(r.id); });

// 宗门禁地：xxrs_zmjd（事件类型）；bh/lgbd/ym/zf 按 state1_state2 分组；ymjl 按 ym_id；pz 按 zf_id；shenq 按 grade 分组
D.zmjd = rows('zmjd').map((r) => ({ id: r.id, type: r.type, rate1: r.rate1, rate2: r.rate2 }));
D.zmjdBh = groupBy(rows('zmjd_bh'), (r) => r.state1 + '_' + r.state2);
D.zmjdLgbd = groupBy(rows('zmjd_lgbd'), (r) => r.state1 + '_' + r.state2);
D.zmjdYm = groupBy(rows('zmjd_ym'), (r) => r.state1 + '_' + r.state2);
D.zmjdYmL = Object.fromEntries(rows('zmjd_ymjl').map((r) => [r.ym_id, r]));
D.zmjdZf = groupBy(rows('zmjd_zf'), (r) => r.state1 + '_' + r.state2);
D.zmjdPz = groupBy(rows('zmjd_pz'), (r) => r.zf_id);
D.shenqGrade = groupBy(rows('shenq'), (r) => r.grade);

const js = '// 自动生成: node tools/build_data.mjs (数据来源 tools/source/tables.json)\nwindow.GAME_DATA = ' + JSON.stringify(D) + ';\n';
writeFileSync(join(here, '../data.js'), js);
console.log('data.js bytes:', js.length, 'tables:', Object.keys(D).length);
