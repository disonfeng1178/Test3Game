# 自定义修仙模拟器 · 原版 UI 复刻版

对 TapTap 手游《自定义修仙模拟器》（`com.sky.xxrs.xxt`，1.0.7）的**原版界面 + 原版规则**复刻：直接加载 APK 里的 Cocos Creator prefab、原始贴图与文本布局，把原版 750×1334 的界面（灵根选择、命格选择、主大厅 VHall、功法/信息/破境等窗口、天数弹窗、结算弹窗）还原到网页里，规则用从原版反编译代码移植的 `engine.js`。

> 之前那版自绘 UI 已移到 `legacy/`（不再使用）。改造玩法「悟道」本版默认关闭、不在界面中出现——按你的要求先把原版复刻好。

- 原版美术/布局来源与渲染器说明：[`docs/orig-ui-rebuild.md`](docs/orig-ui-rebuild.md)
- 原版玩法规则/公式/数据表：[`docs/gameplay.md`](docs/gameplay.md)

## 运行

```bash
cd /Users/dison/Test4
python3 -m http.server 8123
# 浏览器打开 http://127.0.0.1:8123/index.html （需刷新旧页面）
```
直接用浏览器打开 `index.html` 也可以（`file://` 下贴图与 localStorage 均可用）。右上角小按钮「重置」用于清档重来（原版设置窗口未接入，重置按钮是额外加的便利入口）。

## 当前的复刻状态

已用原版 prefab 还原并可玩通的流程：

1. **择灵根 `WLinggen`**：10 种形态开关 + 5 品阶列表（"下品金灵根[消耗0重生点]"、"提升境界所需修为*60%"…）+ 重生点 + 重生点+20 按钮 + 继续游戏。雷/冰/风/地/天按原版 `pjnum` 锁死。
2. **择命格 `WShenfen`**：三张命格卡（原版头像、名字、战力、气运、宗门、月俸、天赋简介）、重新随机、重生点、继续游戏。
3. **主大厅 `VHall`**：原版顶栏（第X年X月、修为/灵石/仙玉、名字[境界]、战力[受伤]、气运、本月剩余 N 天）、原版行动卡片网格（图标来自 `icon/<action.pic>.png`、耗时/自选时间/未解锁遮罩）、本月记事（`richText_clone`）、底部 8 个圆形按钮 + 下月。
4. **行动流程**：
   - 点卡片 → 原版 `node_use_days`（滑杆自选天数：练功房/探索/采药）或 `node_use_days2`（固定天数确认：藏经阁）→ 执行；
   - 结果用原版 `PActRes` 弹窗；练功房第 6 月起出现原版"广告 x3修为"按钮；探索遭遇用 `PActRes` 双按钮（捕捉/击杀）；
   - 已实现行动：藏经阁、练功房、地点探索（捕捉/击杀/受伤）、采药、炼丹、炼器、宗门任务、玄榜、擂台战、仙道大会、拜访、拍卖会、游历、秘境、宗门试炼、藏宝阁、宗门产业、深渊魔窟、宗门禁地（原版行动玩法已全部接入）；
   - 下月：有剩余天数时弹原版 `WXiayue` 确认；月结弹窗显示月俸与本月记事。
5. **信息 `WXinxi`**：全部字段（名字/战力/气运/灵根/境界/修为进度/成功率/宗门/月俸/简介/背包统计）→ 破境进入 **`WXinxi1`**：当前→下一境界、上限变化、消耗修为、成功率、破境丹（每次 +1 枚）、破境按钮 → 原版 `WXinxi3`（成功）或 `WXinxi4`（失败）。
6. **功法 `WGongfa`**：已修炼/未修炼/融合三个页签；卡片（原版 `node_clone_sy` 模板）：属性图标、名字、品阶、层数、战力、修为消耗、修炼/升层按钮+红点、已满/属性不匹配提示；融合页用原版模板选择未修炼功法融合。
7. 存档自动写入 `localStorage['xxrs_orig_v1']`。

**第二轮已接入的原版窗口**（同样用原版 prefab + 原版标题/页签/卡片模板）：

- **灵兽 `WLingshou`**：已出战/未出战/融合三页签；卡片含名字、品阶、阶数、战力、升阶（灵石消耗+红点/已满）、出战/休息、放生（确认框）、融合（原版模板）；`当前境界 X 可出战灵兽 a/b 只`、`出战灵兽总契合度x[战力+yy%]`、灵根契合度说明。
- **灵器 `WLingqi`**：已使用/未使用/融合；升阶、使用/收回、销毁、属性不匹配/栏位已满提示、融合。
- **丹药 `WDanyao`**：丹药卡片（品阶/数量/效果/境界要求）、服用一枚/全部服用、破境丹与疗伤丹的特殊说明、疗伤丹点击可使用。
- **储物戒 `WChuwj`**：七个页签（灵草/铸材/兽核/宝物/神器/异火/灵源）原版网格卡片（名字x数量 + 等级品阶）；灵源点击服用（按灵根倍率加战力）、宝物/神器点击升阶（消耗重复件/兽核）、异火列表。
- **宗门 `WZongmen`**：宗门名、各职位人数、宗主/宗门等级、自己（名字/月俸/职位/贡献进度）、晋升按钮（可点时高亮，晋升后重掷月俸）、宗门活动卡片（原版 `node_clone`，列出宗门任务/宗门试炼/擂台战/宗门产业/玄榜/宗门禁地及冷却）。
- **受伤 `WHurt`**：伤势程度、战力削减与恢复月数、可选疗伤丹列表（选中高亮）与"使用"按钮。
- 时间弹窗类：`WXiayue`、`PActRes`（含确认框 `confirmBox`）。

**第三轮已接入的原版窗口（行动专属窗口 + 破境丹 + 融合结果）**：

- **藏经阁 `WCangjg`**：4 行剧情步进（`btn_next` 全屏点击）→ 恭喜获得（功法名带品阶色、等级品阶、1 层战力）→ 可修炼/已修炼/属性不匹配提示 → 确定。
- **练功房 `WLiangf`**：buff 行 + 综合素质评估（带品阶色）步进 → 恭喜获得修为；第 6 月起显示原版「广告 修为x3」按钮（点广告额外 +2 倍修为）。
- **地点探索 `WLocal`**：地点标题与 4 行剧情 → `node_res`：未发现（没有任何发现 + 确定）/ 发现灵兽（发现横幅、名字、品阶、1 级战力、击杀/捕捉成功率）→「无视 / 击杀 / 捕捉」三按钮；捕捉显示 `node_bz`（成功展示灵兽 / 失败），击杀显示 `node_js`（成功挖到兽核或什么都没挖到 / 各类失败标题与伤势文案），无视直接结束行动。
- **采药 `WCaiyao`**：「本次采药N天」+ 逐日事件行（第N天 … 带颜色灵草名*数量）步进 → 确定。
- **炼丹 `WLiandf1` → `WLiandf`**：模式选择窗口（随机 / 优先高级 / 优先低级三选一高亮；「当前共有灵材 N份」；不足 20 份时提示至少 20 份）→ 失败弹原版样式提示且不扣天数 → 成功进入炼丹房窗口：4 行随机剧情步进 → 恭喜获得（最多 6 种丹药，名字带品阶色 + 数量枚）+ 确定。
- **炼器 `WDuanzaofan1` → `WDuanzaofan`**：铸造选择窗口（「本次铸造 黄/玄/地/天/帝级灵器」下拉可切换；可用材料列表复用 `node_zc_clone` 行显示铸材/兽核名称、总数、选用数；「铸造」只用铸材、「全部使用」连同同阶兽核一起投入；无材料时显示 `lay_zero` 提示）→ 铸造坊窗口：4 行剧情 → 恭喜获得（最多 6 件灵器）+ 确定。
- **宗门任务 `WZongmenrenwu1` → `WZongmenrenwu`**：任务选择窗口（最多 3 个候选，点击勾选高亮，总天数超剩余天数时提示；显示耗时、内容、灵石、贡献）→ 任务结果窗口（逐条显示 任务完成/任务失败 + 内容 + 失败原因；全部展示后显示 恭喜获得 灵石/贡献 + 确定）。
- **破境丹选枚数 `WXinxi2`**：`WXinxi1` 点破境丹按钮打开；显示当前境界每枚加成、1~maxCount 滑杆（`maxCount = min(持有数, ceil((10000-基础成功率-已加)/每枚加成))`）、已选枚数与成功率增量、确定后按枚数服用并回到破境窗口。
- **融合结果 `WGongfa2 / WLingshou2 / WLingqi2`**：功法/灵兽/灵器融合成功后展示原版结果窗口（恭喜获得 + 名字/品阶/1 级战力/等级品阶 + 确定）。

**仍未复刻**：`WLiandf1` 按份数精确选择投入灵草的交互（原版可选择具体份数；当前为引擎的"按顺序取用至多 100 份"自动预算）、`WDuanzaofan1` 材料加/减/输入框逐项调节（当前为全选或只选铸材）、功法遗忘 `WGongfa3`（仍隐藏）、`PLoading` 等启动流程。

**第四轮已补：NPC / 交情 / 随机事件 / 月事件 / 交往窗口 / 公开快照**

- 引擎：`initNewRole / setZmData / setZmRole / setRoleProp`（NPC 令牌：性别、姓名、境界、战力、气运、灵根、照片、职位、交情 −999~999）；`endAct` 按行动 `rate`（多为 20%）触发**行动事件** `xxrs_action_event`（按行动 form + 当前职位筛行，创建或抽取修士、改交情、写交往历史、弹出 `WXinjiaow`）；`nextMonth` 按 20% 触发**突发事件书信** `xxrs_tfsj`（`WTufa` 主界面闪烁，回信选项 `xxrs_tfsj_xz` 改变交情并给奖励）；文案模板按原版 `String.format` 的位置占位规则（`y%` 宗门 / `z%` 职位 / `x%` 名字 / `q%` 他她 / `k%` 交情变化）还原。
- 界面：`WXinjiaow`（新的交往事件：角色卡 + 事件文本）、`WTufa`（突发事件：角色卡 + 来信 + 两个回信按钮 → 结果与奖励）、`WJiaowang`（交往：本宗 / 修真界 / 结拜 / 陨落四页签、排序下拉 6 种、左侧名单、角色卡、过往记录）；VHall 突发事件按钮 `btn_tf` 有信时出现；`WZongmen` 的职位人数改用真实 `zmRole` 计数、宗主位置显示真实 NPC。
- **公开快照格式**：`XXRS.publicSnapshot(S, {uid, nickname})` → `schema: 'xxrs.snapshot/1'`（uid/昵称/时间/月份/境界/战力/灵根/宗门/神通灵兽灵器摘要/标记），定义见 [`docs/snapshot-format.md`](docs/snapshot-format.md)；浏览器可用 `__og.snapshot()` 查看。
- 自检：`test_engine.mjs` 新增 NPC 生成、交情上下限、强制触发行动事件、回信、快照字段断言；`og_audit.mjs` 扩到 70 个画面状态（交往四页签/排序下拉、WXinjiaow、WTufa 回信前后），全部 0 违规 0 JS 异常。
**第五轮已补：玄榜（`WXuanbang1` 榜单 / `WXuanbang` 对决 / `WXuanbang2` 结果 / `WXbjl` 排名奖励）**

- 引擎：`xbEnsure / xbBuildRoles`（按原版 `getXbRole`：只用本宗职位 1~5 的已登场弟子、按职位 power 区间归组、按 `getRankList` 人数区间随机发名次）、`xbFight`（战力比 → 胜率 `<0.5` 必败 / `0.5~0.9` 20% / `0.9~1` 50% / `≥1` 110%；胜则与对手交换名次，每人只能挑战一次；`zhiwei≥6` 不可挑战）、`xbjlList / claimXbjl`（12 档排名奖励：进入前 500/400/300/200/100/50/10/5/4/3/2/1 名 → 对应品阶灵器/灵兽/功法，领取后置灰）、`beginZeroAct`（0 天行动：扣 0 天、only_m 移除，可能触发行动事件）。
- 界面：玄榜行动卡（form 15）→ `WXuanbang1`（自己排名、排行奖励入口、每页 10 人卡片：头像/排名/名字/境界/战力/灵根/交情/关系、挑战/落败/不可挑战状态、分页）；`挑战` → `WXuanbang`（玄榜画卷 + 对战双方角色卡「战力/境界」+ `xxrs_leit_des[3胜/4负]` 四行战况步进）→ `WXuanbang2`（你获胜了，玄榜排名上升至 N 名 / 你遗憾落败）→ 回到榜单；`WXbjl` 排名奖励窗口（12 行：名次/奖励/领取按钮+红点）。
- 自检：`test_engine.mjs` 新增玄榜名单/必胜必败/换名次/重复挑战拒绝/领奖与重复领取拒绝/0 天行动断言；`og_audit.mjs` 扩到 75 个画面状态（玄榜榜单、排名奖励、对决第 1 行、对决完成、结果、战后榜单），0 违规 0 JS 异常；修复 `orig-render.js` 布局器对克隆节点缺 `_nd` 的问题（`WXbjl` 行列表 / 卡片用布局器排布）。
**第六轮已补：擂台战（`WLeitai1` 挑战者列表 / `WLeitai` 对决 / `WLeitai2` 结果）**

- 引擎：`ltGetRole`（每月抽中 form 12 时触发，对齐 `WLeitai1.getLtRole`：首次从 27/28 号新角色行生成 1 名临时挑战者 `new=true`；之后先从本宗已登场弟子按 `jq1..jq2` + `zhiwei+shenfen_lv1..2` + `zmpos<=5` 匹配 `xxrs_leit`（is_appear=1）最多 2 人，不足 2 再补 1 名新建挑战者）；`ltFight`（胜率同玄榜；1=胜/2=负；结算时把临时角色入册并加入宗门名册、按 `award{1|2}` 改交情、`jiaow_content{1|2}` 写入交往历史、胜利且 `stake>0` 得 `stake × 对手境界` 灵石彩头、`state` 记录结果、`first=true`、本月行动天数 −1）；`ltIgnore`（state=3）；`ltEnsure / ltSave`。
- 行动入口：form 12（927 擂台战）在 `rollActions` 抽中时刷新挑战者并（无人则不放回池）；主界面点击擂台行动卡 → `WLeitai1`（最多 2 张挑战者卡：头像/名字/战力/气运/灵根/宗门职位/交情/关系/台词/对方添彩/无视/应战；无剩余天数时按钮置灰不可点）→ 应战 → `WLeitai` 对决（双方角色卡 + 战况 4 行步进）→ `WLeitai2` 结果（胜/负 + 与某某交情 ±N + 彩头灵石）→ 确定回列表；关闭列表时 `beginZeroAct(927)`（0 天、only_m 移除）。
- 自检：`test_engine.mjs` 新增擂台挑战者生成/应战/入册/彩头/不可重复应战/无视/行动池出现 927 等断言；`og_audit.mjs` 扩到 81 个画面状态（挑战者列表、对决、对决完成、结果、战后列表），0 违规 0 JS 异常。
**第七轮已补：仙道大会（`WXddh1` 三选一/三场 / `WXddh` 对决 / `WXddh2` 战果 / `WXddh3` 奖励）**

- 引擎：`xdStart / xdGetXtRole`（原版 `getXtRole1/2`：外宗已登场未陨落弟子 >2 人时按 `jq1..jq2` + `zhiwei+shenfen_lv1..2` 匹配 `xxrs_xddh` is_appear=1 行抽 1 名不重复旧识；不足 3 人从 is_appear=0 的 4 行随机 1 行补建临时对手，`is_zm=9` 时从非 1 号宗门抽一个作为所属，否则新建宗门）；`xdFight`（与原版 `WXddh.getRwd` 一致：胜率同玄榜→5 胜/6 负；临时对手入册、按 `award{1|2}` 改交情、`jiaow_content{1|2}` 写交往记录；胜则剩余战力扣掉对手战力×88%~99%（不足则扣剩余战力×88%~99%，至少 1）；负则战力清零并结束；第 3 场后结束；每场耗时 1 天，天数耗尽也结束）；`xdNext`（下一场：场次+1 刷新 3 人；完成：state 2→3）；`xdGrant / xdAwardInfo`（`xxrs_xddh_jl` 按 `base.zhiwei` 与胜场取 `award1/2/3` → `17|type|0|count` 从 `xxrs_lingy` 该 type 组随机 1 种灵源 ×count 入 `S.ly`，同一届只发一次）；`xdClose`（原版 `endAct(0)`：不扣天数，仅 state==3 才从行动列表移除，未完成关闭可再进入继续）。
- 行动入口：form 18（933，第 85 月起每 12 个月解锁）→ `startXddh`；`rollActions` 每月重置 `S.xd`（对齐原版 `initXdInfo`）。
- 界面：`WXddh1`（当前第 N/3 场、本次仙道大会战力剩余、3 张固定槽位对手卡：头像/名字/战力/气运/交情/境界/灵根/宗门+职位/关系、挑战或「获胜/落败」状态、下一场/完成按钮按结束态置灰）；`挑战` → `WXddh`（双方角色卡以 `xd.power` 剩余战力出战 + `xxrs_leit_des[5胜/6负]` 四行步进）→ `WXddh2`（`jiaow_content{胜|负}` 战果文案）→ 确定回 `WXddh1`；`完成` → `WXddh3`（有胜场：本次共取得 N 胜 + 灵源名称/类型图标 `ui/wx0X`/使用后战力/数量；无胜场：未取得胜利）→ 确定关闭并结束行动。
- 自检：`test_engine.mjs` 新增仙道大会断言（对手生成 1~3 人且为临时角色、必胜 5/必败 6、入册/交情/交往记录/4 行战况、剩余战力扣减、天数−1、场次推进、完成后发灵源且不重复、未完成关闭保留行动、0 胜/3 胜奖励档位）；`og_audit.mjs` 扩到 86 个画面状态（三选一列表、对决、对决完成、战果、战后列表、奖励面板），0 违规 0 JS 异常。
**第七轮已补：拜访（`WBaifang6` 进入确认 / `WBaifang1` 拜访面板 / `WYouli2` 选人 / `WBaifang2` 结果 / `WBaifang3-5,7` 确认）**

- 引擎：`S.bfInfo = {role, state, count}`（新月份重置）；`bfStart`（首次进入校验天数≥3，之后可直接进入）、`bfConfirm`（首次确认扣 3 天、`state=1,count=1,role=0`，对齐 `WBaifang6`）、`bfClose`（对齐 `MHall.endAct(0)`：`only_m` 规则下 `count>0` 时行动留在本月行动列表，次数用完才移除）、`bfCancel`；`bfList`（本宗/外宗两组、过滤陨落，供 `WYouli2` 选人）、`bfSetRole`、`bfRefresh`（5 仙玉 +1 次，原版 `ht.bfCount`）；`bfBtns`（按钮可用态）；`bfTxiChance / bfJsChance`（偷袭/击杀成功率：`power>=对手/2` → `min(floor(power/对手*100),100)`；击杀 `power>=对手` → `min(floor(power/对手/2*100),100)`）；`bfDo(S, kind)` 六种行为：问候（交情+10）、切磋（需交情≥100，同玄榜胜率，双方战力+`min(rnd(30,50)×(双方境界和),2000)`，交情+20）、结拜（需交情≥500，双方战力+`min(rnd(80,120)×境界和,5000)`，交情+50，`jb=1`）、挑衅（交情−10）、偷袭（需交情≤−100、未结拜；成功对方战力−10%/20%/30% 按 roll <50/<80/else；失败自身受伤 轻/重伤/致命伤 对应 `hurtInfo` 概率 0.7/0.5/0.3、持续 1/2/4 月；交情−20）、击杀（需交情≤−500、未结拜、非本宗；成功 `die=1`；失败 1/2 自身受伤、1/2 对方战力−比例；交情−50）；文案与交往记录逐字复刻 `WBaifang1`（`dealJwSex` 的 `q%` → 他/她，`getShowValue` 的原版数字格式）。
- 行动入口：form 19（934，第 121 月起每 3 个月，耗时 3 天）→ `startBaifang`：`state==0` 时打开 `WBaifang6` 确认（取消不扣天、不消耗行动），确认后扣 3 天并开 `WBaifang1`；已确认过（本月 `count>0` 保留在行动池）直接进 `WBaifang1`。
- 界面：`WBaifang1` 未选人时只显示「+」按钮（`node_info1/btn_add`）→ `WYouli2` 选人（本宗/修真界页签、6 种排序下拉、4 列网格卡片：头像/名字[性别]/拜访按钮，`btn_1/btn_2` 隐藏）；选定后显示原版角色卡（头像、名字、战力、气运、交情、境界、灵根、宗门+职位、关系）与行动次数、+1 次（5 仙玉）和六个行为按钮（无次数/已陨落/已结拜/仙玉不足时按原版置灰不可点）；`问候/挑衅` 直接出 `WBaifang2` 结果；`切磋/结拜` 先出 `WBaifang3/4` 确认；`偷袭/击杀` 先出 `WBaifang5/7`（显示当前成功率）确认，确定后 `WBaifang2` 弹窗显示结果文案；退出时 `bfClose` 结算。
- 自检：`test_engine.mjs` 新增拜访断言（首次确认扣 3 天/次数 1、再次进入不再确认、本宗/外宗选人过滤陨落、六种行为与前置条件、切磋胜/战力增加、结拜与结拜后限制、偷袭成败/自身受伤、击杀成功/本宗不可击杀、仙玉刷新、退出时 count>0 保留行动 / count=0 移除、新月份重置）；`og_audit.mjs` 扩到 96 个画面状态（进入确认、空态、选人窗口、拜访面板、问候结果、切磋确认/结果、挑衅结果、偷袭/击杀确认），0 违规 0 JS 异常。
**第八轮已补：拍卖会（`WPaimaihang` 竞拍主窗口 / `WPaimaihang1` 拍卖结果）**

- 数据：`xxrs_pmh` 65 行（`num` 1~5 场，每场商品池 13 行：`award` 为 `类型|kind|pin|数量`，类型 11 功法/12 灵草/13 筑材/14 灵器/15 灵兽；`need` 为 `2|灵石` 或 `3|仙玉`；`rate` 成功率）；`xxrs_state.pmh_num` 决定可参加场数（练气~筑基 1 场、结丹~元婴 2 场、化神~炼虚 3 场、合体~大乘 4 场、渡劫 5 场）；`xxrs_lucky[type=3]` 气运对拍卖成功率的加成（气运 1~80 +2%、81~100 +4% … 501~99999 +46%）。
- 引擎（`pmhEnter / pmhStage / pmhConfirm / pmhNext / pmhExit / pmhLuckyRate / pmhMax`，`S.pmhInfo={rwd,state,count,isJp}` 新月份重置）：`pmhEnter` 对齐 `WPaimaihang.init`——首次进入 `state=1` 并扣 3 天（进行中再次进入不重复扣）；`pmhStage` 对齐 `dealShowData`——当前场（`count+1`）6 张商品卡各自从该场商品池随机抽一行、按竞拍需求升序、`randAward` 按 `kind_pin` 抽真实物品，`nextState` 取 `pmh_num===count+2` 的境界行；`pmhConfirm` 对齐 `btn_confirm`+`WPaimaihang1.init`——校验余额→扣灵石/仙玉→`count++`→逐张按 `rate/100 + luckyRate(3)` 判定：成功发放物品（`getTableAward`：功法入功法列表、灵草/筑材入背包、灵器/灵兽入列表）并记入 `rwd`，失败原路返还→若 `count >= pmh_num` 为终场：`label_des` 为「本次拍卖会结束,离开拍卖会」（`count>=5`）或「当前境界无法进入下一场，离开拍卖会」，随后 `dealRwd`（汇总消耗与物品写日志 key 104）→ 重置 `pmhInfo` → `endAct(0)` 移除行动并触发 20% 行动事件（与玄榜/擂台共用 0 天结算）；非终场 `label_des='进入下一场'`；`pmhNext` 对齐 `btn_next`（`count+1 < pmh_num` 时 `count++` 跳到下一场，否则禁用）；`pmhExit` 对齐 `btn_exit`（进行中退出即结算并移除行动）。
- 行动入口：form 7（922，第 25 月起每 4 个月，耗时 3 天、`only_m`）→ 首次点行动卡走原版 `showUseDays2` 确认框（「进入拍卖会可参与竞拍」）→ `startPaimaihang`；本月拍卖会进行中再次点卡直接回到 `WPaimaihang`。
- 界面：`WPaimaihang` 原版主窗口——标题「第 N 场」、下档境界提示「XX可参加第 N+1 场」、`New ScrollView` 可滚动 3×2 商品卡（可点击的富文本下划线物品名「名字x数量」、品阶「黄/玄/地/天/帝级·下品~变异」、竞拍需 `showVal` 金额 + 灵石/仙玉图标、成功率；勾选后显示原版勾选角标与底部「本场竞拍累计需 N 灵石 N 仙玉」；余额不足时隐藏勾选框显示「灵石不足/仙玉不足」，已选中的仍可取消）、`离开/竞拍/下一场`（竞拍无勾选时置灰；下一场到上限时置灰）；`WPaimaihang1` 拍卖结果——原版结果面板、每张中拍/失败条目（成功「竞拍XX*N成功」；失败「竞拍XX*N失败返还N」+ 灵石/仙玉图标）、底部「进入下一场 / 本次拍卖会结束,离开拍卖会 / 当前境界无法进入下一场，离开拍卖会」与确定按钮（非终场回主窗口下一场，终场回大厅）。
- 自检：`test_engine.mjs` 新增拍卖会断言（首次进入扣 3 天、6 张卡/升序/真实物品、余额不足与未勾选拒绝、成功扣款与五种物品入包、成交记录、第 2 场失败返还、终场文案/移除行动/不额外扣天/写日志 104、中途退出、下一场与上限拒绝、气运加成档位）；`og_audit.mjs` 扩到 103 个画面状态（主窗口、勾选与合计、第 1 场结果、第 2 场主窗口、勾选、终场结果、结束回大厅），0 违规 0 JS 异常。
**第九轮已补：游历（`WYouli1` 出发前选同伴 / `WYouli2` 邀请选人 / `WYouli3` 邀请失败 / `WYouli` 游历事件 / `WYouli4` 奖励汇总）**

- 数据：`xxrs_youl` 2028 行按 `type` 分组（1 修为、2 灵石、3 仙玉、4 灵花、6 同伴交情、11 功法、12 灵草、13 筑材、14 灵器、99 意外/受伤），按 `form` 1~4（同行人数+1）、`is_sex`（type 6 按同行者性别构成）、`state1..state2`（境界区间）、`day`（耗时）、`is_end`（0 普通 / 1 结束 / 2 受伤 / 3 重伤）；`xxrs_youl_rate` 10 行（`form=1` 8 种选项图标 `1tttt~14tttt` 与区间，`form=2` 第 1 行 id9 = 同伴交情事件 10%，`form=3` 第 1 行 id10 = 第 5 天后 10% 意外事件）。
- 引擎（`ylBegin / ylCancel / ylInviteList / ylInvite / ylOpen / ylMakeEvent / ylPick / ylSummary / ylEnd / ylEnsure`，`S.ylInfo = {role, roleCount, refuse, rwd, state, event, days, day, des, sexType, pending}`，每月 `rollActions` 重置）：`ylBegin` 对齐 `WYouli1.init`（出发前不扣天，只记 `days=15`）；`ylInviteList` 本宗/外宗中 `jq>0` 的未陨落修士；`ylInvite` 对齐 `checkInvite`（`|双方境界差|` ≤4→20%、≤8→40%、≤12→60%、≤16→80%、否则 99% 接受；拒绝给 5 句随机文案并记录 `refuse`；`sexType` 同/异性构成）；`ylMakeEvent` 对齐 `getNewEvent`（随机 1~3 个 `form=1` 图标槽并洗牌 3 槽）；`ylPick` 对齐 `dealEvent`（先按 `ylRateByForm(3/2)` 判定题 10 号意外 / 9 号同伴交情事件 → 按 `type` 池筛 `state1<=境界<=state2`、剩余天数≥`day`、`roleCount+1==form`、type6 按 `sexType` 筛 `is_sex` → 随机事件行 → 标记选中/未选 → 发奖 `dealRewardInfo2`+`getTableAward`（修为按 `xiuweiRadio/100`、灵石、仙玉、灵花/灵草/筑材入包、战功、功法、灵器、同伴交情、`is_end==0` 才发奖）、文本占位符替换 `k%/t%/m%/b%/d%/p%`、`type 6` 写同伴交往记录、action 耗时 `totalDays-=day`、`day+=day`、`day>=days` 或 `is_end>0` → `state=2`、`is_end>1` → 受伤（轻/重/致命））；`ylSummary` 对齐 `WYouli4.setRwdText`（修为/灵石/仙玉/宗门贡献累计 + 物品按 id 合并数量）；`ylEnd` 清空状态并 `endAct(0)`（不扣天、移除 924、触发 rate 事件）。
- 行动入口：form 9（924，第 10 月起每 4 个月，耗时 15 天、`only_m`）→ 点击行动卡 `startYouli`：`state==0` 打开 `WYouli1`，`state>0`（中途刷新/重进）直接回到 `WYouli`。
- 界面：`WYouli1`（`每次游历耗时15天`、`可邀请3位交情>0的同伴一起游历`、3 个角色槽/空槽「+」按钮：头像、名字、战力、气运、交情、境界、灵根、宗门+职位、关系；`开始游历`/关闭）；空槽点「+」→ `WYouli2` 选人（`邀请` 标题、本宗/修真界页签、6 种排序、4 列卡片；已邀请/已拒绝者显示原版 `btn_1/btn_2` 不可再点；无可用候选提示「没有可以邀请的同伴」）；被拒 → `WYouli3`「邀请失败」+ 随机拒绝文案 → 确定回选人窗口并刷新；`WYouli` 原版游历画卷（无退出按钮：3 列选项卡片横向滚动：图标/选中「y」/未选「n」/历史「tip」，底部文本行按实际换行高度自动排布并可滚动、`本次游历已进行N/15天`；点选项 → 立即结算并进入下一批，直到 `day>=15` 或意外结束；`完成` 仅在结束时可用）→ `WYouli4`「本次游历获得」奖励汇总富文本（`确定` → `ylEnd` 并关闭 `WYouli`/回大厅）。
- 自检：`test_engine.mjs` 新增游历断言（出发前不扣天、邀请接受/拒绝/重复/交情门槛、待选 3 槽、修为/功法/灵草/筑材/灵器入包与汇总、同伴交情事件 id9、第 5 天后意外事件 id10 结束与受伤、满 15 天自然结束、汇总文案、`ylEnd` 移除 924 且不额外扣天、月初重置）；`og_audit.mjs` 扩到 111 个画面状态（出发前选同伴、邀请选人、邀请失败、同伴入队、游历事件、多轮结算、奖励汇总、结束回大厅），0 违规 0 JS 异常。另修复 `luckyRate` 在 `D.lucky` 改为对象行后出现 `NaN` 的概率计算隐患。

**第十轮已补：秘境（`WMijing1` 秘境列表 / `WMijing` 探索 / `WMijing2` 破阵 / `WMijing3` 开箱 / `WMijing4` 遇怪·老怪·遭遇·遇险）**

- 数据：`xxrs_mij`（27 条：名称/品阶/min_state/探索天数/出现率）、`xxrs_mij_type`（6 种随机事件：破阵/遇怪/老怪/遭遇/遇险/开箱及其 1~10000 权重区间）、`xxrs_mij_poz`（72 条破阵题：图、3 个答案、正确项、耗时、修为奖励）、`xxrs_mij_pk`（30 条怪物与 4 类遭遇）、`xxrs_mij_pk_fit`（60 条应对选项：消耗战力量或成功率、耗时、奖惩文案与奖励）、`xxrs_mij_box`（96 条宝箱奖励与权重）。
- 引擎（`mjEnsure / mjSetData / mjListInfo / mjEnter / mjEventType / mjPozInfo / mjPozRes / mjBoxRes / mjPkInfo / mjPkRes / mjEndEvent / mjFinish / mjCur / mjRow`，`S.mjInfo = {mjList, state, event, day, days, idx, power, pk, poz}`）：月初 `rollActions` 重置；`mjSetData` 对齐原版 `setMjData`（每个可达 min_state 的首个必出 + 其余按 20% 概率最多 5 个）；`mjEnter` 校验未探索/境界/剩余天数并记录本次战力；`mjEventType` 按 `xxrs_mij_type` 权重抽事件；破阵答对加修为、答错被传送（state=2）与耗时推进；开箱耗时 1 天发奖（修为/灵石/仙玉/功法/灵草/筑材/灵器）；遇怪 2 个选项分别按消耗战力（不足 state=4 / 超时 state=3）或成功率（失败 state=5）判定；每次事件 `mjEndEvent` 扣除行动天数、写事件历史、探索天数耗尽或总天数耗尽则关闭秘境（state=3）；`mjFinish` 清空探索并 `endAct(0)` 移除 926 行动、可触发 20% 随机事件。
- 行动入口：form 11（926，第 20 月起每 4 个月，0 天、`only_m`）→ 点击行动卡 `startMijing`：`state==0` 打开 `WMijing1` 秘境列表，`state>0`（中途刷新/重进）直接回到 `WMijing` 探索窗。
- 界面：`WMijing1`（`本次可探索以下秘境`、3×2 卡片：秘境名/`XX初期及以上境界可进入`/`进入N天后关闭`/`进入` 按钮；已达境界可进、已探索显示灰色「已探索」、境界或天数不足按钮置灰；`btn_exit` 关闭列表）；`WMijing`（秘境图 + 4 方向按钮 + 事件历史滚动区 + `本次秘境探索已进行N/M天` + 状态横幅「被传送至秘境外 / 秘境已关闭 / 剩余战力为0 / 逃跑失败」+ `完成` 仅在结束时可用；state=4 点方向提示「本次战力已消耗完毕，请点击「完成」退出秘境」）；`WMijing2`（破阵：题目图 + 3 个答案按钮，点后回探索窗并追加结果）；`WMijing3`（开箱：左/右锁孔按钮，点后结算并追加结果）；`WMijing4`（遇怪/老怪/遭遇/遇险：名称、本次战力剩余、2 个选项所需战力或成功率、选项按钮，结算后追加结果）。
- 自检：`test_engine.mjs` 新增秘境断言（列表 1~6 个、首个境界可达、境界不足不可进、进入不扣天并设置本次战力、事件类型 1~6、破阵答对加修为/推进天数、答错 state=2、开箱耗时 1 天发奖、遇怪选项战力区间、消耗战力成功/成功率成功/失败 state=5、战力不足 state=4、天数耗尽 state=3、完成移除 926 不扣天并保留列表、月初重置、行动池可出 926）；`og_audit.mjs` 扩到 121 个画面状态（秘境列表、进入探索、探索窗、破阵、破阵后、开箱、开箱后、遇怪、遇怪后、秘境已关闭、完成回大厅），0 违规 0 JS 异常。

**第十一轮已补：宗门试炼（`WZongmensl1` 开始 / `WZongmensl` 试炼 / `WZongmensl2` 结果 / `WZongmensl3` 奖励）**

- 数据：`xxrs_shilian`（360 条，按关卡 `num` 1~90 分组：每关 4 个候选事件，字段 form=1 灵兽幻象（`shou_id`）/form=2 描述、`zm_lv`、`min_state`、`content1/content2`、`award1..3`）、`xxrs_shilian_fit`（2880 条，按 `shilian_id` 分组：每关战力区间 `power1..power2` 与成功率区间 `rate1..rate2`）。
- 引擎（`slEnsure / slResetMonth / slRankInfo / slBegin / slStage / slNext / slGrant / slEnd / slRewardText / slRate`，`S.slInfo = {start, cur, max, rwd[6], curId, state, maxlv}`）：`slRankInfo` 按宗门等级与境界从 1~90 关中取可达最高关 `t`，可闯区间 `[max(1, maxlv-10), t]`；`slStage` 当前关随机事件与灵兽幻象/描述、本关奖励（换算修为后）+ 已累计奖励、按战力区间命中 `rate1..rate2` 随机成功率；`slNext` 按显示的成功率判定：胜把本关奖励并入 `rwd` 并进入下一关（超过上限 → state=2），败 → state=3；`slGrant` 发放 6 槽奖励（宗门贡献/修为/灵草/筑材/功法/灵器）；`slEnd` 写日志 105（通过关卡区间）、更新 `maxlv`、重置状态并扣 5 天 + 移除行动 925（rate 20% 可触发行动事件）。月初 `rollActions` 重置但保留 `maxlv`。
- 行动入口：form 10（925，第 49 月起每 10 个月，耗时 5 天、`only_m`）→ 点击行动卡 `startZongmensl`：`state==0` 打开 `WZongmensl1` 开始窗；`state>0` 直接回到 `WZongmensl` 试炼窗。
- 界面：`WZongmensl1`（本次试炼耗时 5 天、当前宗门等级、当前境界、本次可闯第 a~t 关、确定/关闭）；`WZongmensl`（第 N 关、事件 `content1` + 灵兽幻象`[X级X品]名字幻象`或描述、本关奖励、本次试炼累计奖励、成功率、`闯关`/`结束试炼`、已至本次最高关卡/闯关失败提示）；`WZongmensl2` 闯关失败结果弹窗；`WZongmensl3` 本次试炼奖励汇总弹窗（确定 → `slGrant`+`slEnd` 回大厅）。
- 自检：`test_engine.mjs` 新增宗门试炼断言（可闯关区间 `[1,t]`、`slBegin`、`slStage` 概率与奖励、`slRate`、`slNext` 强制胜/败分支、连闯到上限 state=2、失败 state=3、`slStage` 在 state 2/3 仍返回当前关内容、`slGrant` 发奖、`slEnd` 日志 105/扣 5 天/移除 925/更新 maxlv/重置、月初重置保留 maxlv、行动池 90 月内可出现 925）；`og_audit.mjs` 扩到 129 个画面状态（宗门试炼开始、试炼主窗、一次闯关成功后的第 2 关、闯关失败弹窗、奖励结算窗、结算回大厅），0 违规 0 JS 异常。
**第十二轮已补：藏宝阁（`WCangbaoge1` 进入 / `WCangbaoge` 摸宝 / `WCangbaoge2` 摸宝结果）**

- 数据：`xxrs_cangbg` 180 行按 `zm_lv1_zm_lv2` 分组（`1_3`/`4_5`/`6_7`/`8_9` 四段，覆盖宗门 1~9 级）；`xxrs_baow` 60 件宝物（名称/品阶/类型/满阶折算仙玉）；`xxrs_baow_up` 180 行按 `baow_id` 分组（按 `lv` 升序，满阶阈值 `1+Σnum`）。
- 引擎：`cbgEnsure / cbgPos`（当前职位 `zmPosRow` → `baow_num` 摸宝次数）；`cbgConfirm`（进入主窗：清空本次记录、`count = baow_num`、`isVideo=false`）；`cbgDraw`（按宗门等级段随机抽宝物 → 玩家宝物背包 `S.bw[id] = {id,lv,num}` 不存在则 `{lv:1,num:0}`，否则 `num+1`；若本次摸宝后 `k = num+1+Σ前 lv 阶 num` 达到满阶阈值 `1+Σnum`（或已满阶）则折算为 `D.baow[id].return` 仙玉直接入账；**首次摸宝扣 5 天**（仅一次）；`count-1`）；`cbgVideo`（本复刻无广告：`count===0 && !isVideo` 时直接 `count=2,isVideo=true`）；`cbgEnd`（拼「进入藏宝阁，摸宝得到」+ 宝物名（品阶色），写日志 key 15、清空 `rwd`/`count=-1`，`endAct(0)` 移除行动 928 并判定 20% 行动事件）。
- 界面：藏宝阁行动卡（form 13 → id 928）→ `WCangbaoge1`（当前宗门+职位 / 每次进入可摸宝 N 次 / 确定，关闭则取消不扣天）→ `WCangbaoge`（主窗：累计摸宝列表（名称、描述、满阶折算标记）；`剩余N次`；`摸宝`/`离开`/`+2次 广告（直接获得）` 按钮按原版 `!isVideo && count===0` 切换）→ `WCangbaoge2`（恭喜摸到：宝物名称+首级描述；满阶折算时显示「因该宝物已可升至满阶，折算为N仙玉」；确定后把该行加入主窗列表）。
- 自检：`test_engine.mjs` 新增藏宝阁断言（进入 count=baow_num、首次摸宝扣 5 天且仅一次、宝物入包 num 递增、满阶折算仙玉不再入包、无次数/天数不足拒绝、视频 +2 次且仅一次、结束日志 15 与移除 928、月初重置 `cbgInfo`、行动池可出现 928）；`og_audit.mjs` 扩到 137 个画面状态（藏宝阁进入确认、主窗、摸宝结果、列表、+2次后、两次摸宝结果与离开回大厅），0 违规 0 JS 异常；顺带修掉游历汇总 `WYouli4` 长文本在换行时空格悬挂导致 8px 右溢出的问题（`white-space: normal`）。
**第十三轮已补：宗门产业（`WZongmenchanye` 主窗 / `WZongmenchanye1` 结果）**

- 数据：`D.zmcy`（`xxrs_zmcy` 87 行按 `shenfen_lv` 分组：事件文案、劳作文案、倍数、奖励 `award`、月俸区间 `salary1..salary2`）。
- 引擎：`cyInfo`（当前事件 `curId / rate / day`，月初重置）；`cyBegin`（按当前职位 `base.zhiwei` 随机一个产业，`成功率 = min(1, floor(100 × 战力 / (境界标准战力 × multiple)) / 100)`）；`cyFight`（`Math.random() < 成功率 + 气运加成(4)`；成功奖励 `[ylRewardInfo(award), rnd(salary1, salary2)]`）；`cySettle`（成功：宗门贡献 + 月俸（`base.cysalary`）并写日志 key 16；失败：提示提升战力；均扣 3 天并移除行动 929）；`cySkip`（无视：0 天，移除行动 929）。`UNSUPPORTED` 去掉 14（现仅剩 16 深渊魔窟、17 宗门禁地）。
- 界面：行动卡（form 14）→ `WZongmenchanye`（事件文案、劳作按钮文案、成功率、无视 / 劳作）；劳作 → `WZongmenchanye1` 结果弹窗（成功：宗门贡献 +N、月俸 +M，可「奖励x3」——本复刻无广告，点击直接按原版回调 ×3 后结算——或「确定」；失败：请提升战力增加成功率，仅「确定」）→ 结算回大厅。
- 自检：`test_engine.mjs` 新增宗门产业断言（成功率公式、成功结算、失败、无视、扣天、移除行动、每月重置、行动池出现 929）；`og_audit.mjs` 扩到 143 个画面状态（99 主窗、99b 无视、100 成功、100b 奖励x3、101 失败、102 回大厅），0 违规 0 JS 异常。
**第十四轮已补：深渊魔窟（`WSymk1` 列表 / `WSymk` 战斗 / `WSymk2` 逃跑结果 / `WSymk3` 击杀结果 / `WSymk4` 异火炼化 / `WSymk5` 炼化确认）**

- 数据：`D.symk`（`xxrs_symk` 按 `min_state` 分组：27 个魔窟的 `{name,grade,min_state,days,rate}`）、`D.symkXm`（`xxrs_symk_xm` 按 `mk_id` 分组：每个魔窟 3 个邪魔 `{name,grade,power1,power2,state1,state2,des,award1,award2}`，奖励为 `16|kind|pin|count` 异火）、`D.yihPool`（按 `kind_pin` 分组的异火 id 池，供 `ylRewardInfo` case 16 使用）；`data.js` 68 张表。
- 引擎：`S.mkInfo = {mkList:[{id,state}], state, idx, xm, curDay, rate1, rate2, award}`（`mkEnsure/mkSetData` 对齐原版 `WSymk1.setMkData`：按 `D.symk` 的 `min_state` 分组筛可达候选取 1 个必出 + 其余 20% 概率最多 5 个；`state` 0 未进 / 1 已探索；`disp=2` 不可进）；`mkEnter`（校验境界与天数，随机抽 `xm`：`state=rnd(state1,state2)`、`power=rnd(power1,power2)`、`award=award1|award2`，进入即扣 `symk.days` 天并设 `curAction=931`）；`mkCur`（`rate1=min(100,floor(power/xm.power*100))`、`rate2=min(100,floor(power/xm.power*100*2))`，两行成功率）；`mkKill`（`100*random < rate1` 胜：从 `ylRewardInfo` case 16 的异火池抽 1 个 `award`；负：50% 重伤 + 两种文案）；`mkEscape`（`100*random < rate2` 胜；失败重伤）；`mkShoufu`（异火数 < `stInfo.yih_num` 入 `S.yh.list` 并 `recalc`，满则转 `WSymk4` 选炼化）；`mkLihuaNew`（击杀所得异火直接炼化：`base.power += lh_power`，不入包）；`mkYhInfo/mkLihuaOwn`（异火列表与已拥有异火炼化：从 `S.yh.list` 移除并加 `lh_power` 战力）；`mkFinish`（重置 `mkInfo` 并以 0 天调 `endAct` 移除行动 931）。
- 界面：行动卡（form 16）→ `WSymk1`（6 张魔窟卡：魔窟名、`N级以上境界可进入`、`进入耗时N天`、进入/已探索/置灰）→ `WSymk` 战斗窗（发现邪魔：名字/境界/战力/描述；自己：境界/战力；`成功率 X%` 逃跑与击杀）→ 击杀 `WSymk3`（成功：恭喜获得 异火名/黄级上品/战力/收服·炼化；失败：随机文案+重伤）或 逃跑 `WSymk2`（成功/失败）→ `WSymk4` 异火列表（`X境界最多可拥有 N/M异火`、每行异火名/品阶/战力/炼化）→ `WSymk5` 炼化确认（`炼化后，异火消失，战力+X%，你确定要将该异火炼化吗？`）。`dialogLine` 无新增 key。
- 自检：`test_engine.mjs` 新增深渊魔窟断言（列表 1~6 个/首个境界可达、进入扣对应天数、重复进入拒绝、成功率范围与文案、强制击杀胜/败、收服入包与异火战力重算、异火满转炼化、直接炼化新异火、已拥有异火炼化、逃跑胜/败与重伤、`mkFinish` 重置+移除 931、`rollActions` 重置、行动池 130 月内出现 931）；`og_audit.mjs` 扩到 154 个画面状态（103 列表、104 战斗、105 击杀成功、105b 收服后、106 击杀失败、106b、107 逃跑、107b、108 异火列表、109 炼化确认、109b），0 违规 0 JS 异常。
**第十五轮已补：宗门禁地（`WZmjd` 主窗 / `WZmjd1` 击杀妖魔 / `WZmjd2` 破阵）**

- 数据：`D.zmjd`（5 类事件类型 `{id,type,rate1,rate2}`）、`D.zmjdBh`/`D.zmjdLgbd`/`D.zmjdYm`/`D.zmjdZf`（按 `state1_state2` 分组）、`D.zmjdYmL`（按 `ym_id`）、`D.zmjdPz`（按 `zf_id`）、`D.shenqGrade`（神器按品阶分组）；`data.js` 76 张表。
- 引擎：`S.jdInfo = {state,type,days,event}`（进入扣 5 天，不按月重置，`endAct` 后 state=0）；`jdBegin`（`state==0` 时 `dealEvent` 抽事件类型并按境界区间抽候选：2 宝盒 `award`、3 练功宝地 `xw`+`power`、4 妖魔 `ym`（战力/境界）、5 剑阵 `zf`+`rate1/rate2`）；`jdLines`（`getZmjdText` 4 段剧情文案，`{0}` 替换耗天，剑阵事件第 3 段为阵名）；`jdType2Info/jdType3Info/jdType4Info/jdType5Info`、`jdConfirm`（2 发奖、3 加修为与战力，随后 `jdEnd(S,true)`）、`jdResult`（击杀/破阵胜：按 `award_grade1..6_rate` 权重抽神器品阶再随机神器，已有同神器按 `return` 转化仙玉；负：50% 重伤 + 文案）、`jdYmFight/jdZfFight`（击杀/破阵、逃跑，逃跑失败重伤；结算后 `jdEnd(S,false)` 移出行动 932）、`jdEnd`（`endAct 0` 移除 932）。
- 界面：行动卡（form 17）：`jdInfo.state==1` 直接 `startZmjd`，否则走原版 `node_use_days2` 固定天数确认（"每次耗时5天" + "进入宗门禁地有机会获得神器"）→ `WZmjd` 主窗（5 个剧情行按 `btn_next` 逐行出现，4 行后显示对应事件面板：type1 你一无所获 / type2 发现 宝盒（修为/灵石/仙玉图标或物品名/品阶/战力）/ type3 获得 修为与战力 / type4 发现 妖魔（境界/战力/成功率 逃跑/击杀）/ type5 剑阵（成功率 逃跑/破阵））→ `WZmjd1` 击杀妖魔结果 / `WZmjd2` 破阵结果（成功：恭喜获得 神器名/战力、重复神器转化仙玉；失败：文案+可能重伤），逃跑结果复用 `WSymk2`。
- 自检：`test_engine.mjs` 新增宗门禁地断言（事件类型 1~5 命中与字段、进入扣 5 天且重开不重复扣、剧情 4 段与阵名替换、type2 功法入包、type3 加修为与战力、type4 击杀得神器/重复转化/失败文案、逃跑胜败与重伤、type5 破阵得神器、行动池出现 932）；`og_audit.mjs` 扩到 171 个画面状态（110 剧情第 1 行、111 type1、112 type2、113 type3、114 妖魔、114b 结果、115 剑阵、115b 结果、116 击杀成功、117 击杀失败、118 逃跑结果），0 违规 0 JS 异常。
- 原版行动玩法已全部接入；剩余未接入的是非行动类界面/辅助功能（`PLoading`、天赐宝札、评价、内购、广告真实 SDK 等）。


**多人/社交玩法的实现方案**：见 [`docs/multiplayer-plan.md`](docs/multiplayer-plan.md)（拍卖会/擂台战/玄榜/仙道大会/拜访 的需求拆解、服务端/快照设计、TapTap 小游戏 H5 / TapTap 制造 / TapSDK 三条落地路线与对比）。

**角色创建界面重构（unslop）：灵根 `WLinggen` / 身份 `WShenfen`**

- 原 prefab 的浅青底 `spr_bg`（[133,215,247]）与深色文字（[32,32,32]/[0,0,0]）对比严重不足（灵根名几乎不可读）。按 unslop 规则改为：墨蓝渐变底 + 面板 `#13283d`；纸白主字 `#F2E8D5`、提示字 `#93A6B8`；单一鎏金 accent `#D9A84E`（只用于选中态与按钮，无渐变字/发光/彩色阴影）。
- 灵根界面：灵根芯片改为 5×2 等宽网格（`Left=12+col×142`，`scale(0.58)`），隐藏无意义复选框与锁；品阶 5 行改为深蓝圆角行（`ixk07` 去 9-slice 图，纯色 + 1px 内描边），浅色品阶色表（下/中品浅灰白、上品绿、极品蓝、变异紫）；选中态用 `.is-active`（蓝底 + 金框/金字）替代 `drop-shadow` 光晕；描述区 `ixwl06` 面板并入深色面板；标题/描述/重生点文字改纸白。
- 身份界面：3 张候选卡改为宣纸米白卡（`#efe6d6`，选中 `#f8f1e2` + 2px 鎏金内描边），卡片标签改墨色，隐藏复选框；同样去掉 `drop-shadow` 光晕。
- 自检：`og_audit.mjs` 重截 `01-linggen` / `01b-linggen-pin`（补 shot） / `02-shenfen`，171 个画面状态 0 违规 0 JS 异常；`test_engine.mjs`、`og_flow.mjs` 全过。

**原版行动玩法已全部接入**：藏经阁～宗门任务、NPC 交情/信件/突发事件、玄榜、擂台战、仙道大会、拜访、拍卖会、游历、秘境、宗门试炼、藏宝阁、宗门产业、深渊魔窟、宗门禁地；仍未接入的非行动类系统：天赐宝札、评价、内购、真实广告 SDK 等。

## 目录

```
index.html          原版 UI 版入口（加载 data.js, engine.js, ui-prefabs.js, orig-render.js, orig-game.js）
orig.css            舞台样式（仅全屏容器与重置按钮）
ui-prefabs.js       119 个原版 prefab 的归一化布局 + 138 个 SpriteFrame（tools/prefab_export.mjs 生成）
orig-render.js      prefab → DOM 渲染器（750×1334，自适应缩放）
orig-game.js        游戏胶水：图层栈、创建流程、VHall、行动流、信息/破境/功法窗口（WINS 注册表）
orig-preview.html   ?p=PrefabName 单独预览任意 prefab（调试）
art/                原版贴图（ui/ icon/ devil/ differ/ internal，来自 APK raw-assets）
data.js             55 张原版数据表（规则用）
engine.js           规则引擎（原版规则 1:1；legacy 的改造字段默认关闭）
docs/gameplay.md    原版玩法分析
docs/orig-ui-rebuild.md  原版 UI 复刻方案与接线说明
docs/snapshot-format.md  玩家公开快照格式 xxrs.snapshot/1
docs/multiplayer-plan.md 多人交互玩法与 TapTap 方案
legacy/             之前那版自绘 UI（ui.js/style.css/e2e），未在首页使用
tools/
  prefab_export.mjs   prefab 导出（--res APK解包目录 --settings tools/source/ccsettings.json）
  prefab_dump.mjs / prefab_list.mjs   查看 prefab 节点树/文字按钮
  build_data.mjs      由 tools/source/tables.json 生成 data.js
  test_engine.mjs     规则引擎自检（通过）
  og_flow.mjs         无头 Chrome 交互自检 + 截图（创建→大厅→练功房→藏经阁→信息→破境→功法）
  og_audit.mjs        文案/布局越界审计 + 逐屏截图（171 个状态，当前 0 违规）
  shot.mjs            页面截图小工具
  source/             原版 xxrs_* 表、_CCSettings（ccsettings.json）、抽取脚本
```

## 自检

```bash
node tools/build_data.mjs       # 重建 data.js
node tools/test_engine.mjs      # 规则引擎自检 + 24 个月模拟（通过）
node tools/og_flow.mjs <截图目录>   # 真实浏览器点击整个流程（通过，无 JS 报错）
node tools/og_audit.mjs <截图目录>  # 文案/布局自检：171 个画面状态，逐行检查文字是否越出节点盒/舞台（当前 0 违规）+ 每屏截图
node tools/prefab_export.mjs ...   # 重新生成 ui-prefabs.js（需要 APK 解包目录）
```

文案显示规则（对齐原版引擎）：Label 溢出模式 NONE/CLAMP/SHRINK/RESIZE_HEIGHT、原版默认字号 40、RichText 仅 maxWidth 时换行、cc.Layout 横/竖/网格布局与容器自适应、超宽文字自动等比缩字号放进原版节点盒（`fitShrink`）。越界文字会被 `og_audit.mjs` 直接报出（`[NODE-right 57px] 层 :: 路径 :: 文本`）。

## 数据来源

APK：豌豆荚镜像的 1.0.7 版（`com.sky.xxrs.xxt`，versionCode 8；TapTap 最新 1.0.8 仅加广告 SDK，玩法一致）。脚本 `project.jsc` 用 XXTEA（key `85ff44ed-5f19-40`，从 `libcocos2djs.so` 的 `jsb_set_xxtea_key` 调用取得）解密后得到 224 个模块；`docs/gameplay.md` 记录了规则结论。原始解包与解密产物在 `/private/var/folders/v8/yvq33s0d06n39ckpf4qcdkhw0000gn/T/opencode/ca-game/`。
