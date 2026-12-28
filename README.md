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
   - 已实现行动：藏经阁、练功房、地点探索（捕捉/击杀/受伤）、采药、炼丹、炼器、宗门任务；其余行动（拍卖会、游历…）卡片可点但提示"未复刻"，不扣天数；
   - 下月：有剩余天数时弹原版 `WXiayue` 确认；月结弹窗显示月俸与本月记事。
5. **信息 `WXinxi`**：全部字段（名字/战力/气运/灵根/境界/修为进度/成功率/宗门/月俸/简介/背包统计）→ 破境进入 **`WXinxi1`**：当前→下一境界、上限变化、消耗修为、成功率、破境丹（每次 +1 枚）、破境按钮 → 原版 `WXinxi3`（成功）或 `WXinxi4`（失败）。
6. **功法 `WGongfa`**：已修炼/未修炼/融合三个页签；卡片（原版 `node_clone_sy` 模板）：属性图标、名字、品阶、层数、战力、修为消耗、修炼/升层按钮+红点、已满/属性不匹配提示；融合页用原版模板选择未修炼功法融合。
7. 存档自动写入 `localStorage['xxrs_orig_v1']`。

**尚未接入原版窗口**（点击会弹原版 PActRes 样式提示"尚未接入"）：灵兽 `WLingshou`、灵器 `WLingqi`、丹药 `WDanyao`、储物戒 `WChuwj`、宗门 `WZongmen`、交往（原版 NPC 系统，本就不在规则复刻范围）、受伤说明 `WHurt`；破境丹的"选择枚数"窗口 `WXinxi2` 暂以每次 +1 枚替代；各行动的原版专属窗口（`WLiangf`/`WCangjg`/`WLocal`/`WCaiyao`/`WLiandf1`/`WDuanzaofan1`/`WZongmenrenwu1` 等）已导出在 `ui-prefabs.js`，目前结果统一走 `PActRes` 文本弹窗；炼丹/炼器/宗门任务暂按默认参数执行（不经过原版参数窗口）。上述都在 `docs/orig-ui-rebuild.md` 里写明了接线方式。

**未复刻的原版玩法**：拍卖会、游历、宗门试炼、秘境、擂台战、藏宝阁、宗门产业、玄榜、深渊魔窟、宗门禁地、仙道大会、拜访，以及 NPC 交情/信件/突发事件/天赐宝札/评价/内购等。

## 目录

```
index.html          原版 UI 版入口（加载 data.js, engine.js, ui-prefabs.js, orig-render.js, orig-game.js）
orig.css            舞台样式（仅全屏容器与重置按钮）
ui-prefabs.js       49 个原版 prefab 的归一化布局 + 107 个 SpriteFrame（tools/prefab_export.mjs 生成）
orig-render.js      prefab → DOM 渲染器（750×1334，自适应缩放）
orig-game.js        游戏胶水：图层栈、创建流程、VHall、行动流、信息/破境/功法窗口（WINS 注册表）
orig-preview.html   ?p=PrefabName 单独预览任意 prefab（调试）
art/                原版贴图（ui/ icon/ devil/ differ/ internal，来自 APK raw-assets）
data.js             43 张原版数据表（规则用）
engine.js           规则引擎（原版规则 1:1；legacy 的改造字段默认关闭）
docs/gameplay.md    原版玩法分析
docs/orig-ui-rebuild.md  原版 UI 复刻方案与接线说明
legacy/             之前那版自绘 UI（ui.js/style.css/e2e），未在首页使用
tools/
  prefab_export.mjs   prefab 导出（--res APK解包目录 --settings tools/source/ccsettings.json）
  prefab_dump.mjs / prefab_list.mjs   查看 prefab 节点树/文字按钮
  build_data.mjs      由 tools/source/tables.json 生成 data.js
  test_engine.mjs     规则引擎自检（通过）
  og_flow.mjs         无头 Chrome 交互自检 + 截图（创建→大厅→练功房→藏经阁→信息→破境→功法）
  og_audit.mjs        文案/布局越界审计 + 逐屏截图（当前 0 违规）
  shot.mjs            页面截图小工具
  source/             原版 xxrs_* 表、_CCSettings（ccsettings.json）、抽取脚本
```

## 自检

```bash
node tools/build_data.mjs       # 重建 data.js
node tools/test_engine.mjs      # 规则引擎自检 + 24 个月模拟（通过）
node tools/og_flow.mjs <截图目录>   # 真实浏览器点击整个流程（通过，无 JS 报错）
node tools/og_audit.mjs <截图目录>  # 文案/布局自检：20 个画面状态，逐行检查文字是否越出节点盒/舞台（当前 0 违规）+ 每屏截图
node tools/prefab_export.mjs ...   # 重新生成 ui-prefabs.js（需要 APK 解包目录）
```

文案显示规则（对齐原版引擎）：Label 溢出模式 NONE/CLAMP/SHRINK/RESIZE_HEIGHT、原版默认字号 40、RichText 仅 maxWidth 时换行、cc.Layout 横/竖/网格布局与容器自适应、超宽文字自动等比缩字号放进原版节点盒（`fitShrink`）。越界文字会被 `og_audit.mjs` 直接报出（`[NODE-right 57px] 层 :: 路径 :: 文本`）。

## 数据来源

APK：豌豆荚镜像的 1.0.7 版（`com.sky.xxrs.xxt`，versionCode 8；TapTap 最新 1.0.8 仅加广告 SDK，玩法一致）。脚本 `project.jsc` 用 XXTEA（key `85ff44ed-5f19-40`，从 `libcocos2djs.so` 的 `jsb_set_xxtea_key` 调用取得）解密后得到 224 个模块；`docs/gameplay.md` 记录了规则结论。原始解包与解密产物在 `/private/var/folders/v8/yvq33s0d06n39ckpf4qcdkhw0000gn/T/opencode/ca-game/`。
