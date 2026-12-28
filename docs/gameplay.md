# 《自定义修仙模拟器》玩法分析

> 对象：TapTap App 241531《自定义修仙模拟器》安卓版 1.0.7（`com.sky.xxrs.xxt`，Cocos Creator 1.8 / JavaScript）。
> 依据：从 APK 解出的 `assets/src/project.jsc`（XXTEA 密钥 `85ff44ed-5f19-40`，取自 `libcocos2djs.so` 的 `jsb_set_xxtea_key` 调用）解密后得到的 224 个 JS 模块 + 43 张 `xxrs_*` 数据表。
> 下文「模块」指解密后的脚本模块（如 `MHall.js`、`WLocal.js`），「表」指 `xxrs_*` 数据表；本仓库 `tools/source/` 保留了抽取脚本与全部原始表。

---

## 1. 一句话概括

一款**单机、离线、纯数值**的修仙「排日程」模拟器：每月 30 天，按职业（宗门职位）从行动池里抽若干行动；玩家安排这些行动消耗天数，换取修为、灵石、功法、灵兽、灵器、丹药、灵草、贡献等资源；修为满了就**突破**提升境界（36 个境界），境界决定战力基数、栏位上限与突破费用倍率；气运影响捉/杀灵兽的成功率，灵石用于升级灵兽/灵器与买不到的东西无关，贡献用于在宗门内**晋升职位**提高月俸。所有玩法围绕「**时间分配 → 资源 → 突破 → 更高层的时间分配**」这一个循环，战力只是地点探索成功率的参考值，游戏里**没有战斗界面**（`MData.getPower` 只被 `WLocal` 用来比较灵兽 1 级战力）。

没有联网玩法、没有剧情主线、没有结局动画：目标就是把境界从「练气初期」推到第 36 个「渡劫大圆满」。

---

## 2. 存档结构与基础常量

`LocalDataMgr` 把各个根 key 以 base64 存 localStorage（`XXRS` + key）。核心字段：

| 字段 | 含义 |
|---|---|
| `base.linggen` | 灵根 id（`xxrs_body` 的主键，1101~…） |
| `base.sex / mz / desc / photo` | 性别、姓名、天赋描述、头像 |
| `base.power` | 根基战力（先天 + 丹药/灵源/异火等永久加成） |
| `base.lucky` | 气运（决定幸运档位 `xxrs_lucky`） |
| `base.zhiwei / salary / zmlv` | 宗门职位（= `xxrs_zm_position` 行 id）、月俸、宗门等级（初始 1） |
| `base.state` | 境界，1~36，对应 `xxrs_state` 第 state 行 |
| `base.xiuwei / lingshi / xianyu / devote / pjAdd / pjnum` | 修为、灵石、仙缘、宗门贡献、破境丹临时加成、灵根评价数（原版留存字段） |
| `base.xiuweiRadio` | **300**（修为获取倍率 300%，`dealRewardInfo` case 1） |
| `base.gameTime` | 当前月份，从 1 开始 |
| `gf.list/obj/first` | 功法背包；`first` 表示是否已拿过第一本功法（首本必给可修炼属性） |
| `ls.list` / `lq.list` | 灵兽 / 灵器背包，每项 `{saveId, id, lv, use}`，`use=1` 表示出战/装备 |
| `dy / lc / zc / lh` | 丹药、灵草、铸材、兽核：`{id: {id, num}}` |
| `bw / sq / yh / ly` | 宝物、神器、异火、灵源 |
| `hurtInfo{state, rate, day}` | 受伤状态（1 轻伤 / 2 重伤 / 3 致命伤），`day` 为剩余月份 |
| `actInfo{totalDays, actList, useList}` | 本月剩余天数（30 起）、本月可执行行动 id、已用行动 |
| `zm{zmmz, zmid, zmlv, role}` | 宗门名、宗门 id、宗门等级、同门 NPC 列表（复刻未用） |

`g_data.radio[8]` 是储物戒宝物的实时加成数组：`radio[bw.type-1] = Σ 宝物当前阶的 value`（`WChuwj.sortBag2`），分别对应：
`[0]` 练功房修为、`[1]` 功法战力、`[2]` 灵兽战力、`[3]` 灵器战力、`[4]` 丹药修为、`[5]` 丹药战力、`[6]` 每月修炼、`[7]` 每月灵石，`getRadio(e) = radio[e-1]/100`。

其他常量（来自模块）：
- 每月 30 天（`actInfo.totalDays = 30`）。
- `ht.lgf = {lgfMonth: 6, lgfMultiple: 3}`：第 6 个月起「观看视频」可使练功房本次收益 ×3（原版为广告，复刻版做成勾选项，见 §12）。
- `ht.tf.rate = 20`：每月 20% 触发一次突发事件（`dealTufa` → `xxrs_tfsj`），与 NPC 相关，复刻未含。
- 突破固定加成 **+2000/10000 = +20%**（`WXinxi1` 判定式 `10000*rand < rate + pjAdd + 2000`）。

---

## 3. 角色创建：灵根 + 命格

### 3.1 灵根（`xxrs_body`，50 行 = 10 形态 × 5 品阶）

每个形态 5 个品阶（pin 1~5，品阶越高数值越好），形态之间是**属性组合**不同：

| form | 名称 | 可修属性 `type` | 突破倍率 `state_ratio` |
|---|---|---|---|
| 1~5 | 金 / 木 / 水 / 火 / 土灵根 | 对应属性 + 通用(6) | 60 |
| 6 | 雷灵根 | 金、水、通用 | 100 |
| 7 | 冰灵根 | 水、木、通用 | 100 |
| 8 | 风灵根 | 木、火、通用 | 100 |
| 9 | 地灵根 | 木、水、土、通用 | 120 |
| 10 | 天灵根 | 五行 + 通用 | 140 |

每行还有：`dan_type`（丹药加成属性）、`lingq_type`、`lingy_type`、`gongfa_ratio`（功法战力倍率 100~180%）、`dany_ratio`（丹药效果倍率 100~180%）、`lingy_ratio`（灵源效果 120~200%）、`gongfa_lv`（功法层数上限 5~9）、`num`（解锁所需 `base.pjnum`：单灵根 0，雷冰风 5，地 10，天 20；`pjnum` 只在原版其它玩法里增加，复刻版恒为 0 → 原版规则下只能选单灵根）、`des`（面板说明，`颜色&文字|…` 格式）。

**灵根的作用**（`MData`）：约束可修炼功法/灵器/灵根契合度/丹药加成倍率/灵源倍率；**把突破所需修为乘以 `state_ratio%`**；决定功法层数上限与功法战力倍率。单灵根突破最便宜（×60%），天灵根最贵（×140%）但全属性通吃。

### 3.2 命格（`WShenfen`）

推演 3 个候选，每个包含：性别（`xxrs_mz` 按性别取姓名）、天赋（`xxrs_shenfen` 48 行：24 男/24 女，各给出 `power1~2`、`lucky1~2` 范围与描述）→ 随机出先天战力/气运；宗门名（`xxrs_zmmz` 400 个名字片段两两拼接）；初始职位 = `xxrs_zm_position` 第 1 行「杂役弟子」，月俸在 `salary1~salary2`（60~90）间掷；头像 `xxrs_photo`（按性别）。

确认后：`base.state=1(练气初期)`、`xiuwei=0`、`lingshi=0`、`gameTime=1`、`zmlv=1`。

---

## 4. 时间与月循环（`MHall`）

### 4.1 每月行动池 `initActInfo`

1. 遍历宗门等级 `l = 0..base.zmlv` 的 `xxrs_action` 行（`zm_level` 列）。
2. 行 `a` 可入池需：`a.open_m1 < gameTime` 且（`open_m2 == 999999` 或 `open_m2 > gameTime`）；`cd_m > 1` 时还需 `(gameTime-1-open_m1) % cd_m == 0`。
3. 对每个 `(宗门等级, form)` 组合，从可入池的行里**随机取 1 行**；`form=12`（擂台战）还要求已有擂台 NPC。
4. 按 `order` 排序 → `actInfo.actList`。另记录「最近一个尚未解锁的行」→ 界面提示「N 个月后解锁」。

所以**每月行动列表是随机的、同一 form 每月只会出现一个地点/一种难度**。整理 `xxrs_action`（34 行）：

| id | 名称 | form | 天数 | 解锁月 open_m1 | 冷却 cd_m | 备注 |
|---|---|---|---|---|---|---|
| 901 | 藏经阁 | 1 | 5 | 0 | 1 | 每月一次 |
| 902 | 练功房 | 2 | 1~30 自选（`days=1, days_add=30`） | 0 | 1 | 每月一次 |
| 903~918 | 地点探索（云雾森林 111-114 / 万兽山脉 121-124 / 群星湖 131-134 / 神墟谷 141-144，各 4 区） | 3 | 1~30 自选 | 15/23/39/63… 最高 975 | — | 越深区域解锁月越晚、`open_m2` 最晚 999999 |
| 919 | 采药 | 4 | 1~30 自选 | 3（第 4 月） | 1 | |
| 920 | 炼丹房 | 5 | 5 | 5（第 6 月） | 3 | |
| 921 | 铸造坊 | 6 | 5 | 29（第 30 月） | 3 | |
| 922 | 拍卖会 | 7 | 3 | 23 | 4 | 未复刻 |
| 923 | 宗门任务 | 8 | 按任务（表内 days=0） | 1（第 2 月） | 2 | 需宗门等级 1 |
| 924 | 游历 | 9 | 15 | 8 | 4 | 未复刻 |
| 925 | 宗门试炼 | 10 | 5 | 47 | 10 | 未复刻 |
| 926 | 秘境 | 11 | 0 | 18 | 4 | 未复刻 |
| 927 | 擂台战 | 12 | 0 | 35 | 7 | 未复刻（需 NPC） |
| 928 | 藏宝阁 | 13 | 5 | 7 | 3 | 未复刻 |
| 929 | 宗门产业 | 14 | 3 | 14 | 5 | 未复刻 |
| 930 | 玄榜 | 15 | 0 | 62 | 12 | 未复刻 |
| 931 | 深渊魔窟 | 16 | 0 | 71 | 6 | 未复刻 |
| 932 | 宗门禁地 | 17 | 5 | 29 | 4 | 未复刻 |
| 933 | 仙道大会 | 18 | 3 | 83 | 12 | 未复刻 |
| 934 | 拜访 | 19 | 3 | 119 | 3 | 未复刻 |

（每月 1 个藏经阁 + 1 个练功房是保底，其余按上表出现。）

### 4.2 行动结算 `endAct(days)`

- `totalDays -= days`；`only_m == 1` 的行动用后从 `actList` 移除（12/18/19 有额外移除条件，与 NPC/活动状态有关）。
- 有 `100*rand < action.rate`（多数 20%）概率触发一次**行动事件**：从 `xxrs_action_event` 按 `base.zhiwei`（职位 id）匹配的行里随机一条，创建/更新一名同门 NPC 并加减交情 `jq`，弹「交情」提示。复刻版没有 NPC 系统，未实现。
- 行动结果都会写入「本月记事」（`addDialog`），例如「练功房修炼X天，修为+Y」。

### 4.3 月结 `nextMonth`

1. `gameTime++`；清空行动列表与已用列表。
2. 发月俸：`lingshi += base.salary + base.cysalary`；记事 `发放月俸 X 灵石`。
3. 储物戒月结：`xiuwei += radio[6]`，`lingshi += radio[7]`（`100*getRadio(7)` = `radio[6]`，原版把百分比数值当作固定点数）。
4. 20% 概率抽一条 `xxrs_tfsj`（按 `base.zhiwei` 分组）作为下月来信事件（NPC 向），未复刻。
5. 受伤计时：`hurtInfo.day--`，归零则 `hurtInfo.state = 0`。
6. 重新 `initActInfo()`。

---

## 5. 行动详解

### 5.1 藏经阁（`WCangjg`，5 天，`xxrs_cangjg`）

`xxrs_cangjg` 按 `s1_s2`（境界区间，共 4 档：1-12、9-20、17-28、25-36）分组；每组若干档位行，每行有 `rate1~rate2`（1~10000）与 `award "11|kind|pin"`、`des`（4 句剧情文本）。先掷 `o = random(1..maxRate)`，找 `rate1<=o<=rate2` 的行。`award` 走 `dealRewardInfo`：

- 第一次获得功法（`gf.first == false`）：从 `xxrs_gong` 里 `kind_pin` 池**只保留 `type ∈ 灵根属性` 的书**（保证首本可修炼），并把 `first = true`。
- 之后：从整个 `kind_pin` 池随机（属性不匹配的书只能拿来融合）。
- 例：练气阶段主出「1 级下品~中品」（kind 1 pin 2~4），境界越高档位越高。

`xxrs_gong`：240 本 = 5 档 `kind` × 4 品 `pin` × 6 属性（金木水火土通用）× 2 本。`mark` 是融合印记：从 2 起按 `kind/pin` 每档翻倍（2,4,8,16 / 32 … / 8192…）。`xxrs_gong_up`：每本书 9 层，`{need, power}`（第 1 层 power 20→第 9 层 660 量级，越高质量功法越高）。

### 5.2 练功房（`WLiangf`，天数自选 1~30）

1. 从 `xxrs_liangf_buff[days]` 池（每天 6~15 条：`name, num1, num2, mark`，如「经脉断裂 mark -4」「躺平修炼 +1」，天数越多池子越大、负面越强）中随机抽 **1~3 条不重复** buff。
2. 每条 `num = random(num1..num2)`，`总分 i = Σ mark × num`。
3. 在 `xxrs_liangf_effect['state_days']` 里找 `mark1 <= i <= mark2` 的档位（每档 6 个评价：陷入险境→天人合一），取出 `award` 的数值部分 `X`。
4. `修为 = floor( X × 300% × (1 + radio[0]/100) )`（再受改造「修炼真意」乘算）。
5. 第 6 个月起可「看视频」使**本次最终修为 ×3**（复刻版为勾选）。

奇数天数 1~30 都可选；由于 buff 是 1~3 条随机，期望收益大致随天数上升，但「坑」也更多。

### 5.3 地点探索（`WLocal`，天数自选）

`xxrs_local`：16 个地点 = 4 大区域 × 4 区，`xxrs_local_find` 每个 (地点, 天数) 一行：`kind`（灵兽等级 1~4）、`pin_rate1..4`（碰到 1~4 品灵兽的累计概率阈值，1/10000 单位）、两套剧情文本 `des1`（遇到）/ `des2`（没遇到）。掷 `r = 10000*rand`，从 4 品往 1 品找第一个 `r <= pin_rateS` 的品阶；全不中 → 空手而归（直接 `endAct`）。

遇到灵兽 `t`（从 `xxrs_shou` 的 `kind_pin` 池随机）后：

- 你的战力 `P = getPower()`；灵兽 1 级战力 `Q = xxrs_shou_up[t.id][0].power`；比值 `p = P/Q × 100`。
- 在 `xxrs_shou_pk['w_kind_pin']`（w=1 捕捉、w=2 击杀）找到 `multiple1 <= p <= multiple2` 的行 → `rate`（1/10000 单位，界面显示 `rate/100 %`）。
- **捕捉**：成功判定 `Math.random() < rate/10000 + getLuckyRate(1)`。成功 → 获得该灵兽（1 级、未出战）；失败只提示。
- **击杀**：成功判定 `Math.random() < rate/10000 + getLuckyRate(2)`。成功 → `award="4|?|兽核id|概率"`：`100*rand < award[3]` 时得到 1 枚兽核 `xxrs_shouhe[award[2]]`，否则「什么都没挖到」。
- **击杀失败**（`dealJsFail`）：`a<0.1` 致命伤（战力 -70%，`hurt.day=4`）；`0.1~0.3` 重伤（-50%，2 月）；`0.3~0.8` 无伤；`a>0.8` 轻伤（-30%，1 月）。受伤期间 `getPower()` 整体乘 `[0.7, 0.5, 0.3]`。
- 无论捕捉/击杀结果，都 `endAct(days)`。

`getLuckyRate(type)`（`MData`）：在 `xxrs_lucky[type]` 里找 `lucky1 <= 气运 <= lucky2` 的行 → `rate/100`（如气运 81~100 时 +0.04，即 +4 个百分点）。捕捉用 type 1、击杀用 type 2。

### 5.4 采药（`WCaiyao`，天数自选）

1. `xxrs_caiy` 按 `state1_state2` 分区（4 档），每区 4 行不同 `des` 与 `award "12|kind|pin"`、`rate1~2` → 先按 `random(1..10000)` 落档。
2. 次数 `c = random(1..4)`；每次 `d = random(1..days)`（展示用，不影响结果）；掷 `n=random(1..10000)` 在 `xxrs_caiy_days[days]` 里落档得到 `num`（天数越多 `num` 档位越高，表里 1 天只有 1 份，30 天可出多份）。
3. 从 `xxrs_lingc` 的 `kind_pin` 池随机一种灵草，加 `num` 份。

`xxrs_lingc`（灵草 100 行）与 `xxrs_zhuc`（铸材 100 行）、`xxrs_lingq`（灵器 100 行）、`xxrs_shou`（灵兽 200 行）都是同一套结构：`kind`（1~5 级）、`pin`（1~4 品）、`grade`（品阶 1~6）、`type`（属性 1~5 / 6 通用）、`mark`（分数，2 起步按 pin/kind 翻倍）。

### 5.5 炼丹（`WLiandf`，5 天，`getLcNeed` + `dealRwd`）

1. 候选丹方：`xxrs_dany` 中 `liand_state1 <= 当前境界 <= liand_state2` 的行，**打乱顺序**。
2. 预算 `getLcNeed(e)`（e = 界面选项 1 随机/2 先低/3 先高）：
   - 背包灵草种类列表按 `mark ↑, 数量 ↑, id ↓` 排序（`WChuwj`）；
   - 取前 `min(100, 种类数)` 种（以「份数」为上限，最后一种只取够数的份），e=1 时每次随机挑一种、e=2 从最低拿、e=3 从最高拿；
   - 累计 `budget.mark = Σ num × lingc.mark`；同时按灵草属性累计 `typeOrder[5]`，从高到低排序（平手随机）。
3. 按候选顺序循环（转到末尾就回到开头；若余分小于全程最小 mark 就停）：只要 `budget.mark >= 丹方.mark`，就产出 1 枚该丹（同种合并 num），扣 `mark`。最多产出 6 种。
   - 0 种 → **炼丹失败，不消耗灵草、不写记事、不结束行动**（原版直接 return；复刻沿用，只是本次点击不扣天）。
   - 超过 6 种时：先取「通用」栏全部（类型 6，按 `lv` 降序，截断到 6），不足再从 `typeOrder` 各属性栏中取（通用重复计入）直到 6。
4. 炼成：`addDy` 入袋、**扣除预算用到的全部灵草**、`endAct(5)`、记事「炼丹X天，得到…」。

`xxrs_dany`（95 行）：`form` 1 修为丹 / 2 战力丹 / 3 气运丹 / 4 破境丹（`44001`） / 5 疗伤丹（`45001` 轻伤、`45002` 重伤、`45003` 致命伤）；`need_state` 为可服用境界；`mark` 为丹方分数（40 起到几百分）；`value` 为效果值。

### 5.6 炼器（`WDuanzaofan` + `WDuanzaofan1`，5 天）

与炼丹同构，差异：
- 玩家在 `WDuanzaofan1` 选目标等级 `dzType ∈ {1,2,3}`（一/二/三级灵器），可勾选该等级的全部铸材（`zhuc.kind == dzType`，选中 = 全部份数）与同等级兽核（`shouhe.kind == dzType`，`type=4`）。**没有部分选取档位**；复刻版用「全选铸材 + 可选是否掺入兽核」还原。
- 预算 `mark = Σ 选中数量 × mark`；铸材参与 `typeOrder` 属性排序，兽核没有属性不参与。
- 候选：`xxrs_lingq` 中 `kind == dzType` 的全部灵器打乱。
- 产出**不去重**（每件独立 1 个），最多 6 件；超 6 时按 `mark` 降序取通用栏、再按 `typeOrder` 取，直到 6。
- 炼成 → `getNewLq` 入袋（每件 1 级、未装备）、扣除所选用铸材/兽核、`endAct(5)`。失败不消耗。`getNewLq` 生成 `{saveId, id, lv:1, use:0}`；无材料时无从下手。

### 5.7 宗门任务（`WZongmenrenwu1` + 表 `xxrs_renw`）

- 行动池来源 `xxrs_renw[zmlv]`（70 行/宗门等级）：`content, days(1~25), fail_rate(%), award1, award2`，`award = [2, 灵石, 0, 100, 5, 贡献, 0, 100]` 两条（`[1]` 灵石、`[5]` 贡献）。
- 每次进入：从 `days <= 剩余行动天数` 的任务里随机抽 `min(3, 数量)` 个候选（1~3 个），玩家勾选子集（总天数 ≤ 剩余天数；原版默认从第一个开始能装就装）。
- 逐项判定：`100*rand < fail_rate` 为失败。成功取 `award1`；失败取 `award2`（若为 null 则无奖励；若 `is_jiaow==1` 原版会去拉 NPC 交情——复刻无 NPC，按成功计）。累加灵石 + 贡献。
- `endAct(合计天数)`，记事「耗时a天，处理b项宗门任务：c项成功、d项失败，获得e贡献、f灵石」。
- 宗门任务 `days=0` 写在行动表里但实际按所选任务耗天。

### 5.8 其余行动

拍卖会、游历、宗门试炼、秘境、擂台战、藏宝阁、宗门产业、玄榜、深渊魔窟、宗门禁地、仙道大会、拜访：原版分别依赖 `xxrs_ai / xxrs_jw_event / xxrs_shilian / xxrs_youl / xxrs_mij / xxrs_leit / xxrs_cangbg / xxrs_zmcy / xxrs_xbjl / xxrs_symk / xxrs_zmjd / xxrs_xddh` 等表，且重依赖 NPC 交情/信件/战斗判定。复刻版**未实现**（行动页显示但标注「未复刻」，点击不耗时）。

---

## 6. 境界与突破（`xxrs_state` + `WXinxi1`）

`xxrs_state` 36 行 = 12 个大境界 × 4 小境界（初期/中期/后期/大圆满）：练气、筑基、结丹、元婴、化神、炼虚、合体、大乘、渡劫。每行字段：

- `need`：突破到该境界的基础修为（练气中期 200 → 渡劫大圆满 10,780,000）；
- `power`：该境界提供的战力值（200 → 1,500,000）；
- `gong_num / shou_num / lingq_num`：功法/灵兽/灵器栏位（2,2,2,2 → 4×4 → 6×4 … → 18/10/10）；`yih_num`、`xianyu_num`；
- `rate`：突破基础成功率（1/10000）：大境界 1→10000，2→9000，3→8000，4→7000，5→6000/5000/4000，6→3000/2000；`rate_dany`：每枚破境丹的加成（1 阶 0，2~3 阶 1000，4 阶 750，5 阶 500/400，6 阶 200/100）。

**突破界面**：
- `cost = 下一境界.need × 灵根.state_ratio%`；
- 成功率 `total = 当前境界.rate + base.pjAdd + 2000`（+ 改造心得）；
- 「服用破境丹」：需 `xiuwei >= cost`、`rate + pjAdd < 10000` 且持有 `dy[44001]`；可服上限 `ceil((10000 - rate - pjAdd) / rate_dany)`，每枚 `+rate_dany`，`pjAdd` 累计；
- 「突破」：`xiuwei -= cost`；`10000*rand < total` → `base.state++`（记事「破境成功…」）；失败 → 只损失修为（`base.pjAdd = 0`）。**原版没有任何「灵根评价 pjnum」的累加代码**，雷/冰/风/地/天灵根在原版实际不可解锁。

---

## 7. 功法系统（`WGongfa` + `xxrs_gong / gong_up / ronghe`）

背包每项 `{saveId, id, lv, use}`；`lv=0` 未修炼，`use=1` 已修炼（占栏位）。

- **修炼（未修炼→第 1 层）** 限制：`gong.type ∈ 灵根.type`；已修炼列表里没有同名功法；已修炼数 `< 当前境界.gong_num`；消耗 `gong_up[id][0].need` 修为 → `lv=1, use=1`。
- **升层**：`lv >= 灵根.gongfa_lv` 为上限（显示「最高可修炼至N层」）；否则消耗 `gong_up[id][lv].need` 修为 → `lv++`。
- 战力：`gf.power = floor(Σ 已修炼功法 gong_up[id][lv-1].power × 灵根.gongfa_ratio/100)`。
- **融合**（`ronghe[1]`，60 行）：仅未修炼功法，选 ≥2 本，总 `mark = Σ gong.mark`；找最大 `need_mark <= 总mark` 的行 `row`（need_mark 从 0 起翻倍：0,4,8,16,32,64,…,每次 kind 升一档）；掷 `10000*rand`：`< add2_rate` → `p=2`，`< add1_rate` → `p=1`，否则 `p=0`；目标 = `row.id + p` 的 `kind,pin`（`add1_rate` 3000 起、每行 -100；`add2_rate` 300 起、-10）→ 从 `gongPool['kind_pin']` 随机一本；消耗所选，获得新功法（`lv=0`）。`ronghe[2]`/`ronghe[3]` 分别是灵兽、灵器融合（同构）。
- 复刻版没有「装备栏满时卸下功法」的原版路径（原版功法只能修炼/升层，没有卸下按钮），所以已修炼功法不会被卸下。

## 8. 灵兽与灵器（`WLingshou` / `WLingqi`）

- 灵兽：`{id, lv(1~9), use}`。`use=1` 占 `境界.shou_num` 栏；**只有出战中的灵兽才能升级**，消耗 `shou_up[id][lv].need` 灵石（第 2 级 75 灵石量级，`need=0` 表示 1 级）。战力 `ls.power`：`Σ 出战灵兽 power`（`shou_up[id][lv-1]`），再按**契合度**放大（`MData.setLsPower / getShouFitP`）：
  - 统计出战灵兽各属性数量 `counts[1..5]`；
  - 在 `xxrs_shou_fit[灵根id]`（1300 行，每条 `[form, type1_num..type5_num, fit_point]`，形如「金灵根 × form1 需 1/2/3/4/5 只金属性 → 契合 1/2/4/8/16」）中，对每个 `form` 取满足条件且 `fit_point` 最大的一行，求和得 `point`；
  - 在 `xxrs_shou_fitadd`（`[5,9,10] [10,19,20] [20,39,30] … [600,999999,190]`）找 `point` 所在档 → `add`（+10% ~ +190%）；
  - `ls.power = floor(总战力 × (1 + add/100))`。
- 灵器：`{id, lv(1~9), use}`；`use=1` 需 `q.type ∈ 灵根.type` 且数量 `< 境界.lingq_num`；升级同样需装备中、消耗 `lingq_up[id][lv].need` 灵石；`lq.power = Σ 装备中灵器 power`。
- 融合同 §7。

## 9. 储物戒其余栏目（`WChuwj`）

- **宝物 `bw`**（`xxrs_baow` 60 行：`type` 1~8 对应 §2 的 `radio` 索引；`xxrs_baow_up` 每件 3 阶：`{value, num, des}`）：升级消耗「同名重复件」`num` 个：`getNewBw(id, a)` 首次 `num = a-1`（即多出来的都算重复件），`addBwLv(id, 下一阶.num)` 时 `lv++, num -= 下一阶.num`。效果按阶累加到 `radio`。
- **神器 `sq`**（`xxrs_shenq` 30 行；`xxrs_shenq_up` 每件 3 阶：`need` 所需兽核 id、`num` 数量、`power`）：用兽核升级，`sq.power = Σ 当前阶 power`。
- **异火 `yh`**（`xxrs_yih` 60 行）：拥有即 `yh.power += power`；可被「消耗」成 `base.power += lh_power`（`redYh`）。
- **灵源 `ly`**（`xxrs_lingy` 30 行）：消耗品，使用后加战力并受灵根 `lingy_ratio%` 加成（其使用入口在原版 `WSymk` 等未复刻模块）。
- **兽核 `lh`**（`xxrs_shouhe` 10 行，kind 1~5）、灵草 `lc`、铸材 `zc`：材料字典。

复刻版里这些栏目的来源（藏宝阁、秘境、游历、魔窟等）未实现，因此**正常游玩时通常为空**；数据结构与加成计算已按原版实现（`recalc` 会读取 `bw/sq/yh`）。

## 10. 丹药使用（`WDanyao`）

- 数量 `num`；`need_state > 当前境界` 不可服。
- 修为丹：`v = floor(value × 300%)`；若灵根 `dan_type` 含丹方属性 → `× dany_ratio%`；再 `×(1 + radio[4]/100)`（+改造修炼真意）；`xiuwei += v`。
- 战力丹：`v = value`；灵根匹配 `× dany_ratio%`；`×(1 + radio[5]/100)`；`base.power += v`。
- 气运丹：`base.lucky += value`。
- 破境丹：只用于突破界面（§6）。疗伤丹：`id - 45000` 对应可治疗的伤级（1 轻伤/2 重伤/3 致命伤），`hurt.state <= need` 时治愈，清零 `hurtInfo`。

## 11. 宗门（`WZongmen` + `xxrs_zm_position` 99 行）

- 职位按 `level`（宗门等级 1~9）分组，每组 11 个职位（杂役弟子→老祖），行 `id` 全局递增。`base.zhiwei` 存的是**行 id**；`zmlv` 是宗门等级（原版可提升，复刻版保持 1）。
- 晋升（`dealJs`）：`zhiwei < 9` 且 `devote >= 下一职位.devote`：`zhiwei++`、`devote -= 下一职位.devote`、`salary = random(下一职位.salary1..salary2)`；记事「晋升为X，月俸调整为Y灵石」。第 5 职位（外门护法）另有 `xbpm` 特殊逻辑（未复刻）。
- 各职位另有 `num1~2`（同门人数，未用）、`baow_num`、`power1~2 / lucky1~2 / state1~2`（用于生成同门 NPC）、`salary1~2`。
- 月俸 = `base.salary`（杂役 60~90；内门长老 25000 档的 salary1~2）。

---

## 12. 复刻版的「改造」：悟道

原版没有任何跨回合的外部成长：突破只涨数值与开启新行动。复刻版新增（默认开启，可在创建页/改造页关闭）：

| 改造项 | 效果 | 上限 |
|---|---|---|
| 悟道点 | 开局 1 点；每次**突破成功** +1 点（仅在改造模式下） | — |
| 修炼真意 | 每点：练功房与丹药获得的修为 `+10%`（乘算，与原版加成叠乘） | 10 点 |
| 天命所归 | 每点：`base.lucky += 5`（直接计入气运，影响捕捉/击杀成功档位） | 10 点 |
| 破境心得 | 每点：突破成功率 `+2%`（`+200/10000`，加在 `rate + pjAdd + 2000` 上，封顶 100%） | 10 点 |
| 战意 | 每点：最终战力 `× (1 + 0.05×点数)`（在 `getPower()` 所有原版计算之后乘算） | 10 点 |
| 无极灵根 | 改造模式创建角色时**直接解锁全部 10 种灵根形态**（原版需 `pjnum` 5/10/20，而原版没有获取途径） | 先天 |

设计原则：**改造不删除、不改写任何原版公式**——全部是新加项；关闭改造模式后游戏回到 1:1 原版规则（境界 1~36、数据表、行动池、成功率、经济数值一致）。所有改造逻辑集中在 `engine.js` 的 `S.mod` 与 `MOD_*` 函数中。

---

## 13. 战力汇总公式

`MData.getPower`（复刻 `engine.js` `power()`）：

```
境界总战力 = Σ states[0..state-1].power（当前境界含）
total = 境界总战力 + base.power
      + floor(gf.power × (1 + radio[1]/100))
      + floor(ls.power × (1 + radio[2]/100))
      + floor(lq.power × (1 + radio[3]/100))
      + floor(yh.power) + floor(sq.power)
若受伤（hurtInfo.state>0）：total = floor(total × [0.7, 0.5, 0.3][state-1])
改造模式：total = floor(total × (1 + 0.05 × 战意点数))
```

`gf.power = floor(Σ power × 灵根.gongfa_ratio/100)`；`ls.power = floor(Σ power × (1 + fitAdd/100))`；`lq.power = Σ`；`yh.power = Σ 异火`；`sq.power = Σ 神器当前阶`。

---

## 14. 原版残留与可疑点（复刻时如实保留 / 说明）

1. `pjnum`（灵根评价）无增量代码 → 原版雷/冰/风/地/天灵根实际锁死；改造版以「无极灵根」解锁。
2. `base.xianyu`、`xsbpm`、`isOpenShangcheng / isOpenDingyue / isOpenFenxiang` 等开关在 1.0.7 中为关闭或未接入。
3. 击杀失败受伤概率的判定顺序（`<0.1` 致命、`<0.3` 重伤、`>0.8` 轻伤）原文即如此（复刻照搬）。
4. 月结储物戒加成 `100*getRadio(7)` 实为把「百分比点数」直接当点数加到修为/灵石上（复刻照搬）。
5. 炼丹/炼器失败不消耗灵草/材料，也不结束行动（复刻照搬，UI 会提示「未消耗」）。
6. 首本功法强制保底可修炼属性（`gf.first`）。
7. 突破固定 +20% 不在任何表里，写死在 `WXinxi1`。
