# 原版 UI 复刻方案（Cocos prefab → DOM）

目标：不用自绘 UI，直接把原版 APK 里的 Cocos Creator prefab、贴图、文本摆回 750×1334 舞台，用原版视觉 + 我们的规则引擎（`engine.js`）驱动。

## 1. 资源从哪来

原版 APK `assets/res/`：

- `raw-assets/resources/textures/{ui,icon,devil,differ}/*.png`（279 张，`art/` 是它们的拷贝）
- `raw-internal/image/default_*.png`（引擎默认图，`art/internal/`）
- `import/xx/<pack>.json`：每个文件是一组子资源（SpriteFrame / 嵌套的 `[cc.Prefab, ...nodes]`）
- `assets/src/out_settings/encrypt.js`（`window._CCSettings`，拷贝在 `tools/source/ccsettings.json`）：
  - `uuids[i]` 资源 uuid 表；`rawAssets.assets[i] = [路径, 类型]`（类型 4=prefab，5=贴图）
  - `packedAssets[<pack>] = [uuid 下标...]`，与对应 import 文件顶层子资源**顺序一一对应**（SpriteFrame 的 uuid 就是它 `content.name` 对应 png 的 uuid）

`tools/prefab_export.mjs` 做上述映射，导出 `ui-prefabs.js`：
`window.ORIG_FRAMES`（uuid → `{name, rect, offset, originalSize, capInsets, png, pngSize}`）与 `window.ORIG_PREFABS`（名字 → 归一化节点树，字段见 exporter）。

```bash
node tools/prefab_export.mjs --res <extracted/assets/res> --settings tools/source/ccsettings.json \
  --names VHall,WLinggen,... --out . --art art
node tools/prefab_dump.mjs WLinggen [maxDepth] [子路径]   # 看节点树
node tools/prefab_list.mjs WGongfa                        # 只列带文字/按钮的节点
```

## 2. prefab JSON 的坑（已处理）

- **省略零值**：`_position`: `{y:-92}` → x=0；`_anchorPoint` 整个字段缺失才是默认 (0.5,0.5)，存在但缺 x 时 x=0；`_color` 缺分量=0（`{__type__:"cc.Color"}` 是黑色），a 默认 255；节点级 `_opacity` 缺省 255、`_scaleX/_scaleY` 缺省 1、`_active` 缺省 true。
- **坐标**：子节点坐标相对**父节点锚点**（不是父节点左下角）。DOM：`left = parent.ax*parent.w + x - ax*w`，`bottom = parent.ay*parent.h + y - ay*h`（用 CSS bottom 免翻转 y 轴）。根节点放在舞台 (375,667)（即 750×1334 正中），世界结点 `.og-stage` 由 JS `fitStage()` 等比缩放居中。
- **九宫格**：`capInsets` 顺序是 `[left, top, right, bottom]`（见 jsb_polyfill `_deserialize`），用 CSS `border-image`。
- **缺图帧**：`default_btn_*` / `default_sprite_splash` 来自 raw-internal；`8855/VlrRKd6H0MSRnFxAU`（VHall node_time 背景）原包就没有可读 png，直接跳过。
- **文字溢出**：原版 Label/RichText 默认不裁剪；只有 `_N$overflow` 为 1/2 时才 `overflow:hidden`。富文本内容由内部拼接，`richToHtml` 直接转换 `<color=#xxxxxx>`、`<u>`，不再二次转义。
- **动态节点**：列表卡片用 prefab 自带的模板节点（如 VHall `node_clone_select`、WGongfa `node_clone_sy`、`node_rh/lay_value/node_clone_rh`）`cloneNode(true)` 后手工定位；`cloneNode` 不会带走 JS 扩展属性，所以取 span 一律 `spanOf(vis) = vis._textSpan || vis.querySelector('span')`。

## 3. 运行时结构

| 文件 | 作用 |
|---|---|
| `ui-prefabs.js` | 导出的 prefab + SpriteFrame 数据（生成物） |
| `orig-render.js` | `OrigUI.render(name, opts)` → DOM 句柄 `{root, stage, outer, find(p), byName, on(p, fn), setText, show, hide, clone, fit, fitStage}`。`find(p)` 支持原版 `╱` 及"路径后缀"匹配（`node_top/node_xiuwei/New Label` 即可）。所有层 `pointer-events:none`，只有 `on()` 绑定的节点设为 `auto` |
| `orig-game.js` | 游戏胶水：图层栈 `L`（`addLayer/removeLayer/fit`）、存档 `localStorage['xxrs_orig_v1']`（与 engine 的 `S` 同构，`modOn:false`）、创建流程、VHall、行动流、弹窗（`msg`/`choice` 复用 PActRes）、`WINS` 窗口注册表 |
| `orig.css` | 只负责全屏舞台与重置按钮 |
| `orig-preview.html?p=PrefabName` | 单独渲染任意 prefab 的调试页（`tools/shot.mjs` 可截图） |
| `tools/og_flow.mjs` | 无头 Chrome 交互自检：创建 → VHall → 练功房 → 藏经阁 → 信息/破境 → 功法修炼，逐步截图 |

### VHall 关键节点（原版 VHall.js/MHall.js 对应）

- 顶栏：`node_top/node_time/label_year|label_month`（年=ceil(月/12)，月=月%12 或 12）、`node_xiuwei|node_lingshi|node_xianyu/New Label`（`showVal` 复刻 MPData.getShowValue 的 万/亿/兆/京/垓）、`node_state/New RichText`（`名字[境界]`，原 prefab 的红色底 sprite 被隐藏）、`node_power/lay_power/New Label` + `btn_hurt`、`node_lucky/New Label`。
- 行动卡片：内容容器 `node_top/node_action_select/New ScrollView/view/content`，模板 `node_clone_select`；列表 = `[nextAct] + actList`（锁定卡显示 `node_lock/label_lock='N个月后解锁'`）。点击顺序复刻 VHall.js：forms {5,6,8..19} 直接执行；`days_add==0` → `node_use_days2`（固定天数确认：`label_title`、`lay_des/label_cur/label_cur='每次耗时N天'`、`lay_des/label_des/label_des` 提示语来自 MText.getJinruTishi）；否则 `node_use_days`（滑杆选 1..剩余天数，`label_cur='本次进入/修炼/采药N天'`，`ixnx` 取消，`btn_confirm` 开始）。`New Slider` 里注入真实 `<input type=range>`。
- 本月记事：`node_dialog/New ScrollView/view/content`，模板是根级 `richText_clone`（不是 node_dialog_clone——后者只有 Layout 组件），显示最后 2 条。
- 底部按钮 `node_down/lay_btn/btn_xx|gf|ls|jw|zm|lq|dy|cwj|xy|bz|tf`：信息→WXinxi、功法→WGongfa、交往→提示未复刻、宗门→WZongmen、灵兽→WLingshou、灵器→WLingqi、丹药→WDanyao、储物→WChuwj、下月 `btn_xy`（有剩余天数弹 WXiayue，否则直接结算）、评价 `btn_bz` 与突发事件 `btn_tf` 未复刻（tf 隐藏）。

### 已接入的原版窗口

- `WLinggen`（10 形态开关 clone 自 `node_up/item_mod`，5 品阶用 `node_select_page` 自带 5 个 item_mod；锁定条件 `num > pjnum(=0)`；`btn_video` 重生点+20；`btn_next` → `WShenfen`）
- `WShenfen`（`node_select` 自带 3 张 `node_clone` 卡：照片 `art/icon/<photo>rr.png`、名字/战力/气运/月俸/简介/消耗；`node_up/label_reborn` 显示当前重生点；`btn_rand`/`btn_next`）
- `VHall`（见上）
- `PActRes`（`msg`/`choice` 通用弹窗：标题 `New Label`、正文 `richText_clone` 改为居中多行、`btn_exit`/`btn_vedio` 可改字，`btn_vedio` 在练功房结果里做"广告 x3修为"）
- `WXiayue`（进入下月确认）、`WXinxi`（信息全部字段 + 破境入口）、`WXinxi1`（破境界面：当前/下一境界、上限变化、消耗修为、成功率、破境丹按钮 `node_rate/btn_pj`、`btn_confirm` → `WXinxi3` 成功 / `WXinxi4` 失败；成功后 `btn_over` 回 VHall）、`WGongfa`（已修炼/未修炼两列表用 `node_clone_sy` 克隆：`label_name`(富文本)/`label_pin`/`label_lv`/`label_power`/`lay_xiuwei/label_xiuwei`/`btn_xiulian`(修炼/升层)+`node_red`/`spr_max`/`label_max`；融合页用 `node_rh/lay_value/node_clone_rh` 模板；`btn_yiwang`(遗忘) 隐藏）

### 尚未接入（点击会提示，用原版 PActRes 弹窗显示）

`WLingshou`（灵兽，结构同 WGongfa：`node_sy/node_wsy/node_rh` + `node_clone_sy` + label_fit）、`WLingqi`（灵器，同构）、`WDanyao`（丹药）、`WChuwj`（储物戒多页签：宝物/神器/异火/灵源/灵草/铸材/兽核/功法/灵兽/灵器/丹药）、`WZongmen`（宗门职位/贡献/月俸/晋升 `node_mid/btn_js` + 宗门活动列表 `node_clone`）、`WHurt`（受伤说明）。另外 `WXinxi2`（破境丹选择枚数）暂用每次 +1 枚直接服用来替代。

行动结果目前统一用 `PActRes` 文本弹窗；原版各行动专属窗口（`WLiangf`、`WCangjg`、`WLocal`、`WCaiyao`、`WLiandf1/WLiandf`、`WDuanzaofan1/WDuanzaofan`、`WZongmenrenwu1/WZongmenrenwu`、`WLiandf1` 模式选择等）已导出在 `ui-prefabs.js` 里，可按同样方式接线，把 `execAction` 里的结果弹窗替换成对应窗口。

## 4. 与引擎（engine.js）的对应

- 忠实模式：`confirmCandidate(S, cand, {linggen, modOn:false})`；不显示任何"悟道/改造"入口。
- 行动入口 `execAction(a, days)`：`E.startAction`（forms 1,2,4,5,6,8；3 用 `startAction` 拿遭遇 + `E.exploreResolve(S,'catch'|'kill')` 走 `choice` 两按钮）。炼丹/炼器/宗门任务原版会先进各自的参数窗口，目前直接按默认参数（随机取灵草 / 1 级灵器 / 自动勾选放得下的宗门任务）执行。
- `E.nextMonth(S)` 前把旧 `S.dialog` 取出，结算后合并 `第N月结算` 弹窗内容。
- 体力/天数等全部取自 `engine.js`，UI 不重复实现规则。


## 5. 文案/布局自检（第二轮补充）

用户反馈"文案超出范围"后补上的系统能力，全部在 `orig-render.js` / `orig-game.js` / `tools/og_audit.mjs`：

1. **cc.Label 溢出模式**（原版 `_N$overflow` 字段）：
   - 缺省/0 NONE：不换行；按对齐方式在节点盒内定位；文字超过盒宽时由 fitShrink 等比缩字号（原版是节点随文字自动变大，视觉结果等价且不会越出盒子）。
   - 1 CLAMP：盒内换行并裁剪（`white-space: pre-wrap; overflow: hidden`）。
   - 2 SHRINK：单行 + fitShrink 缩字号到盒内。
   - 3 RESIZE_HEIGHT：盒宽内换行、高度自适应；按 `anchorY` 决定向上/向下/居中生长。
   - 缺省字号：`_fontSize` 缺省时按原版 `Label._fontSize = 40` 处理（如"请选择灵根/请选择身份/继续游戏"等标题字）。
2. **RichText**：`maxWidth>0` 才换行（定宽 = maxWidth，文本超宽也不会越界）；`maxWidth` 缺省不换行，按 `align` 贴左/居中/贴右于节点盒；无 maxWidth 的富文本同样参与 fitShrink 缩字。
3. **cc.Layout 布局**（`orig-render.js` 的 `applyLayouts/layoutEl`）：HORIZONTAL(1)/VERTICAL(2)/GRID(3)，padding/spacing/cellSize；`_resize===1` 时容器按内容缩小并保持锚点（`el._base` 存原始 left/bottom/w/h，可重复计算）。`data-manual="1"` 的容器（VHall 卡片/记事、WGongfa 列表/融合格）由游戏代码自己定位，布局器跳过。
4. **fitShrink**：遍历舞台内全部可见 `.og-label/.og-richtext`；按 Range 量取**该行文字并集宽度**（同一行被多个 `<span>` 分段时取 min-left/max-right），用 `rect.width/offsetWidth` 折算祖先缩放（克隆卡片在缩放 0.56 的模板内也能量准）；与节点盒宽比较，超宽则按比例缩小 `font-size/line-height`（最多 5 轮，最低 6px）。每次调用先回到 `data-fs/data-lh` 基准，可重复调用。触发时机：`addLayer`、`setLabel/setRich`（rAF 合并）、`h.setText`（`OrigUI.onTextChange` 钩子）、窗口 resize。
5. **模板节点**：VHall 的 `richText_clone`、`node_clone_select` 等模板在接线时隐藏，避免越出舞台。
6. **自检脚本 `tools/og_audit.mjs`**：无头 Chrome 走 20 个画面状态（灵根、命格、大厅、消息弹窗、练功房天数弹窗/结果、藏经阁确认/结果、信息、破境、功法三页签、融合选中、下月确认、月结、未接入提示），每步调用注入页面的 `__audit()`：
   - 对每个可见文字（Range 的每一行矩形）检查是否越出 **所在 og-node 盒子**（左右 > 2px）或**舞台边界**（> 2px）；
   - 顶层若有全屏 `node_mask` 弹窗则只审该层；输出 `[STAGE/NODE-left/NODE-right, 像素] 层/路径/文本`；
   - 结果写入 `<截图目录>/audit-report.json`，有违规时退出码 2。
   - 当前基线：**20 个状态，0 违规，0 JS 异常**。以后接入新窗口（灵兽/灵器/丹药/储物/宗门）时把对应点击步骤加进 `og_audit.mjs` 一起查。


## 6. 第二轮接入的窗口与实现备注

- `WLingshou`/`WLingqi` 共用 `winBagList(kind)`：`node_clone_sy` 克隆成列表卡片（`node_sy`/`node_wsy` 的 `New ScrollView/view/content` 设 `data-manual`，JS 绝对定位 + view 设 `overflow-y:auto` + content 高度撑开实现原生滚动）；`btn_xiulian/lay_lingshi/spr_max/label_max/btn_chuzhan/btn_xiu/btn_fang`（灵兽）与 `btn_shou/btn_hui/btn_shiyong`（灵器）按原版 `setSyItem/setWsyItem` 的显隐规则切换；放生/销毁用 `confirmBox`（PActRes 双按钮改造）；融合页与 WGongfa 同一套 `node_rh/lay_value/node_clone_rh` 模板逻辑。
- `WDanyao`：`node_clone_sy` 卡片 `label_name(富文本)/label_num/label_state/label_eft/label_tp>label_st`（嵌套子节点在克隆里用 `qp(el,'label_tp/label_st')` 按 data-path 后缀找，`q()` 只按 data-name 精确匹配）；特殊丹（form 4/5）隐藏普通按钮与效果/境界行，显示 `label_tp`。
- `WChuwj`：prefab 的页签是运行时生成的，这里在 `node_btn/scr` 内自绘一排 7 个原版配色页签按钮（data-tab），面板 `node_lc/zc/lh/bw/sq/yh/ly` 各自显示/隐藏；物品网格复用 `node_clone_rh` 模板（3 列 × 229px 间距），宝物升阶消耗重复件 `baowUp[lv].num`、神器升阶消耗 `shenqUp[lv].need` 兽核、灵源按 `lingy_ratio` 加战力并消耗。
- `WZongmen`：`node_clone` 活动卡放进 `node_down/scr` 内新建的可滚动容器（每行 3 张，行高 390）；各职位人数用宗门名做哈希在 `num1~num2` 间取值；`node_mid/btn_js` 晋升后重掷月俸并刷新。
- `WHurt`：`node_clone` 药丸卡克隆到根节点（根盒子 0×0 居中，用相对中心的负偏移 `left=(idx-(n-1)/2)*180-75; bottom:120px` 定位）。
- 描述富文本（`node_wsy/label_desc` 等，多行）用 `richTop()` 把视觉层改为从盒顶向下排（只去掉 `translateY(-50%)`，保留 `translateX(-50%)` 居中）。
- 审计脚本升级：计算每个文本的"裁剪祖先"（overflow auto/scroll/hidden，排除 stage 自己），完全被裁剪的行不计、部分可见的行按可见区域判断 STAGE 越界；滚动容器里的卡片列表因此不会被误报，但真的露出舞台的仍会报。
- 当前审计覆盖 37 个状态（新增：种子物品后的 hall、灵兽三页签、灵器三页签、丹药、储物戒七页签、宗门、受伤状态 hall、WHurt），基线 0 违规。


## 7. 第三轮：行动专属窗口、破境丹选枚数、融合结果

- **事件步进窗口模式**（`WCangjg/WLiangf/WLocal/WCaiyao/WLiandf/WDuanzaofan/WZongmenrenwu`）：原版靠 `btn_next`（1000×2000 的透明按钮盖住全屏）逐行显示 `node_layout` 下的 `node_event_clone`，显示完才激活 `node_reward` 与确认按钮。`stepDriver(h, count, onFinish)` 统一实现：先全部隐藏（并通过 `relayout(h)` 让 `cc.Layout` 重排），第一次 `next()` 显示第 1 行，之后每次 `btn_next` 前进一行，`count` 行后调用 `onFinish`（显示奖励区/按钮）。`node_layout` 的子节点不设 `data-manual`，显示时 `applyLayouts` 会把可见行重新上下排布。
- **事件行加宽**：`WCangjg/WLocal/WLiandf/WDuanzaofan` 的事件 Label 在 prefab 里占位盒很窄（168~196px，编辑器自动扩节点），现在用 `widen(el, 560)`（`left:50%; margin-left:-280px`）加宽后再参与 `fitShrink`，避免被过度缩字。
- **WLocal 选项面板**：`node_res/node_find`（发现灵兽：`[名字]`带色、等级品阶、1 级战力、`label_jsrate/label_bzrate = '成功率' + Math.floor(rate)/100 + '%'`）三按钮：`btn_ws` 无视（`E.exploreResolve(S,'skip')` 仅 `endAct`）、`btn_js` 击杀 → `node_js`、`btn_bz` 捕捉 → `node_bz`；`node_notfind`（没有任何发现）。每个结果面板自己的 `btn_confirm` 关闭窗口。`exploreResolve` 在引擎里新增 `'skip'` 分支。
- **采药事件行**：引擎 `doCaiyao` 现在逐次返回 `events: ['第N天 ' + des(含 [x%]→等级品阶、y%→带色灵草名*数量), ...]`（保持 `list/text` 兼容）；原版按天排序的随机天数也在引擎里实现。
- **炼丹选择 `WLiandf1`**：三选一（随机 / 优先高级 / 优先低级 → 引擎 mode 0 / 2 / 1）；门槛"灵材总份数 ≥ 20"（`Σ num`，原版 `g_data.lc.count` 是份数）。**引擎修正**：`getLcNeed` 原先误把 `t` 取成灵草"种类数"，实为总份数 `min(100, Σ num)`（这也是为什么只带 2 种灵草时曾炼不出丹）。
- **炼器选择 `WDuanzaofan1`**：`btn_slc` 展开 `node_top/node_slc` 的 5 个 `item_clone` 选项切换 1~5 级；材料行克隆 `node_zc_clone`（自建滚动容器挂在 `node_scr` 内，隐藏加减按钮，显示拥有数）；`btn_confirm` → 只用铸材，`btn_confirm2` → 连同兽核（`useLh`）；无材料时 `lay_zero` 可见。
- **宗门任务**：`WZongmenrenwu1` 三个 `node_event_clone` 复用，点击切换选中（`drop-shadow` 高亮），超天数提示；确认后 `renwuResolve` 得逐项结果交给 `WZongmenrenwu`：`btn_next` 逐条显示完成/失败与内容（失败显示 `label_yy`），最后显示灵石/贡献总计与 `btn_exit`。
- **`WXinxi2`**：`slider` 节点内注入 `<input type=range>`；`maxCount` 用引擎 `breakInfo().pillMax`；确定走 `E.usePojing(S,n)` 并回调重绘 `WXinxi1`。
- **融合结果**：`winFuseResult(form, r)` 打开 `WGongfa2/WLingshou2/WLingqi2`；`lay_power` 是原版横向 Layout（容器高 0，运行时会把战力挪到框外），这里用 `restoreAuthored()` 还原 prefab 编辑态坐标并停用该节点布局器，使"战力 +N"落在右侧底框内；`label_power` 是 Label 用 `setLabel` 赋值。
- **修复**：`OrigUI.render` 的 `handle.show(p, on)` 单参数调用原先会被当成隐藏（`on` undefined），现默认显示（仅 `on === false` 时隐藏）。
- **审计扩展**：`og_audit.mjs` 增至 61 个画面状态（新增 29 个：WLocal 事件/发现/结果面板、WCaiyao、WLiandf1、WLiandf 事件/奖励、WDuanzaofan1/下拉/结果/奖励、WZongmenrenwu1/结果/奖励、WXinxi2/最大档/结果、WGongfa2/WLingshou2/WLingqi2 融合结果），并加入 `window.__og.auditOpen(kind)` 审计钩子（用引擎在存档副本上生成真实结果后直接开窗，不污染真实存档）。基线：61 状态 0 违规 0 JS 异常。

- 补：储物戒·异火页签点击可"炼化"（弹出确认框 → 扣除异火并永久加 `lh_power` 到根基战力）。


## 8. 第四轮：NPC / 交情 / 随机事件 / 月事件

- 引擎新增（对齐 `MData.js` + `MHall.js`）：`zm.obj[zmid]={zmmz,zmlv,zmRole[11],role{pos:[ids]}}`、`role.obj[id]={id,sex,mz,state,power,lucky,linggen,jq,zmpos,jw[],photo,first,jb,die}`；`initNewRole(S, zmlv, pos, zmid?, save?)`（随机性别/姓名/`getPhoto`/职位区间 state·power·lucky/随机灵根；`zmid` 空则 `setZmData` 新建一个宗门 `zm.list.length+1` 并随机宗门名）；`setRoleProp`（`jq` 夹到 ±999、`power ≥ 0`、数组成员 `jw` push）；`roleJqName(jq)` 查 `xxrs_jiaoq`（13 档：恨之入骨…不分彼此）。
- `endAct`：行动结束后 `100*rand < action.rate` 且 `guideId≥1000` → `dealEvent(form)`：`xxrs_action_event.objs[form]` 中筛 `shenfen_lv == base.zhiwei` 的行（表按 `action_id` 分组，每 form 90~234 行 × 9 档职位），`jwApplyRow` 按 `is_appear`（0 新角色：`is_zm` 0/1/9 → 他宗随机等级/本宗/其他已存宗门；1 已有角色：`least_jq` 类型 1 `≥` / 2 `≤` 过滤同宗或他宗）→ `jq += award[1]` → 详细文本（`jiaow_content1`，含宗门/职位/名字，`getJwContent2`）进 `S.pendingJw`，简短文本（`jiaow_content`，`getJwContent`）push 到 `role.jw`。
- `nextMonth`：20% → `dealTufa(S)`：`xxrs_tfsj.objs[base.zhiwei]`（按 `shenfen_lv` 分组，1~9）随机一行 → 同上创建/抽取角色 → `S.tfData = {roleId, table:{id,content}, delta}`。`applyTufaChoice(S, 1|2)`：`xxrs_tfsj_xz.objs[tfsj_id]` 取选项 → `jq += award[1]`；`award1` 形如 `2|40` / `12|k|p` 等给奖励（灵石/修为/仙缘/灵草/铸材）；`result` 经 `eventContent` 生成结果文本；`jiaow_content` 生成简短历史写入 `role.jw`。
- 文案占位：`fmtArgs` 复刻原版 `String.prototype.format`（按 `%` 顺序吃掉前一个字符替换，所以模板里的字母只是占位符顺序标签：`y%`宗门名、`z%`职位、`x%`名字、`k%`交情、`q%`他/她）。`eventContent` 按原版 `dealEventContent` 先做 `y%/z%/x%` 再 `dealJwSex` 再 `k%`。
- UI：`refreshHall` 控制 `btn_tf` 显隐；只有顶层只剩 VHall 时才会把 `S.pendingJw` 弹出为 `WXinjiaow`（所以执行窗口打开期间不会误弹，关闭窗口调用 `refreshHall()` 后再弹）；`winJiaowang` 的左右两个列表容器都叫 `…/scr/view/content`（左侧 `WJiaowang/scr/view/content`、过往 `WJiaowang/node_role/scr/view/content`），必须用带层名的完整路径 `find`，并把 content 的 `top:0;bottom:auto` 改到 view 顶部，否则克隆按钮会跑到可视区上方。
- 快照：`publicSnapshot(S, extra)` 与 `docs/snapshot-format.md`（`xxrs.snapshot/1`）；`__og.snapshot()` 调试。


## 9. 第五轮：玄榜（WXuanbang1 / WXuanbang / WXuanbang2 / WXbjl）

- 数据：`xxrs_leit_des` 按 `type` 分组（3=胜、4=负的 4 句战况）；`xxrs_xbjl` 12 条（rank 门槛 + des + award `14|kind|pin|count`）。
- 引擎：`xb.role = [{id, rank, state}]`（state 0 未挑战 / 1 胜 / 2 负）；`base.xbpm` 我的名次（0=无）。`xbBuildRoles` 复刻 `WXuanbang1.getXbRole`：遍历本宗 `zm.role` 中职位 1~5 的弟子，按职位 t 的 power 区间（t=5 上限无穷）归组 → 用 `getRankList(t)` 得到名次区间 → 剔除已被我占据的名次 → 随机配对。`xbFight` 复刻 `dealWin` 与 `WXuanbang.getRwd`：`res`=3 胜 / 4 负、`entry.state = res-2`、胜则 `swap(entry.rank, base.xbpm)`。
- UI 细节：`WXuanbang1` 的行模板 `node_info` 克隆进 `scr/view/content`（manual，每行 252px，content 宽改 656 对齐 view）；行内 photo 用 `lay_info/node_spr/spr_photo`，`label_lg/label_state/label_gx` 为富文本；`btn_yz` 仅当 `state==0 且（无排名或对手 rank < 我）` 时可见；`node_res` 表示落败；`zhiwei>=6` 时全部隐藏挑战并显示"无法进行玄榜挑战"。`WXuanbang` 对决窗口用 `stepDriver(..., 'node_des/label_des/lay_des')` 步进 4 句；`WXuanbang2.btn_over` 关闭结果与对决并重新打开 `WXuanbang1`。`WXbjl` 把 `node_clone` 克隆进 `lay_sv`（竖向 Layout, resize=1），所以渲染器布局器现在兼容克隆节点（读内联宽高代替 `_nd`），并修正了 `layoutEl` 过滤孩子时误要求 `_nd` 的问题。
- 行动入口：form 15（id 930）在 `onCardClick` 里走 `startXuanbang`：`xbEnsure` → `beginZeroAct`（0 天、only_m 移除、事件判定）→ 打开 `WXuanbang1`。


## 10. 第六轮：擂台战（WLeitai1 / WLeitai / WLeitai2）

- `xxrs_leit` 28 行：1~26 为 is_appear=1（老角色台词，带 jq 区间与岗位偏移 shenfen_lv1..2、stake 赌注、award1/award2（6|交情变化）、jiaow_content1/2）；27~28 为 is_appear=0（新角色邀请）。
- `rollActions`：去掉原先对 form 12 的跳过；在某分组抽中 form 12 时调用 `ltGetRole(S)` 刷新挑战者，若 `lt.role` 为空则该组本月不出擂台战（对齐原版 `if (12==n.form) { dispatch getLtRole; r = ltInfo.role.length>0 }`）。
- `initNewRole(S, zmlv, pos, zmid, save=false)` 生成临时角色（id 复用 `role.list.length+1`，未入册、`role.new=true`），`ltFight` 结算时 `saveTempRole` 入册并补登 `zm.role[pos]`。
- 对决窗口 `WLeitai` 与玄榜 `WXuanbang` 同构（共享 `stepDriver(contPath)`、`setPhotoIn`）；结果 `WLeitai2` 文本在引擎外拼装：`(胜/落败) + 与{名字}交情±N + （彩头）对方添彩{stake×境界}灵石归你所有`。
- `WLeitai1` 两个固定槽位 `node_info1/node_info2`（620×300），非模板克隆；`btn_ws/btn_yz` 在 `state===0` 且 `totalDays>0` 时可见可点，`node_res`（spr_ws/spr_lose/spr_win + label_res 已无视/获胜/落败）在结算后显示。

## 11. 第七轮：仙道大会（WXddh1 / WXddh / WXddh2 / WXddh3）

- 表：`xxrs_xddh` 12 行（1~8 is_appear=1：jq 区间、职位偏移、`jiaow_content1/2`、`award1/2`（6|交情变化）；9~12 is_appear=0：补建临时对手用的模板行，`is_zm=9` 表示可归属已有外宗，0 表示新建宗门）；`xxrs_xddh_jl` 9 行（按 `id=shenfen` 对应 `base.zhiwei`，award1/2/3 = `17|type|0|count`）；`xxrs_lingy` 30 行按 `type` 1~5 分组（金木水火土灵源）。
- 状态：`S.xd = {role:[{role,table,state}], idx, state, cur, power, old:[], res:[], awarded}`；state 0 未开始 / 1 进行中 / 2 可完成 / 3 已完成。`rollActions` 每月重置为 null（原版 `initXdInfo`）。
- 流程：`xdStart`（进入即 state 0→1、`xdGetXtRole` 抽 3 人、`power = power(S)`）→ 每场选 1 人 `xdFight`（`xd.power` 与对手战力比决定胜率，5 胜/6 负；立即结算并 `totalDays -= 1`；胜且 cur==3 或天数≤0 → state 2，负 → state 2 且 power 0）→ `WXddh2` 确定回列表 → `isOver = res.length >= cur || state==2` 时 `btn_next` 可点：state 1 则 `xdNext` 场次 +1 换 3 人；state 2 则转 state 3 开 `WXddh3` 发灵源（`xdGrant`，`awarded` 防重复；`getShowValue` 显示使用后战力）。关闭 `WXddh1` 走 `xdClose`：`endAct(0)`，`state==3` 才移除行动 933。
- 角色 id 注意：`initNewRole(..., save=false)` 给临时角色的 id 都是 `list.length+1`，可能撞号；`xdSaveRole` 在原版 `saveRole` 基础上，遇 id 已被占用时重新分配 `list.length+1` 起的空号并回写 `role.id`（对局列表用同一对象，后续 setRoleProp/卡片读取都取新 id）。
- 界面要点：`WXddh1` 3 个固定槽位 `node_info1..3`（非克隆），`btn_yz` 在 state==0 且 `totalDays>0 && !isOver` 时可用；`node_res` 显示获胜/落败（spr_win/spr_lose）。`WXddh`/`WXddh2` 与玄榜同构复用 `stepDriver` + `setPhotoIn`；`WXddh3` 的 `node_res/node_suc` 与 `node_res/node_fail` 二选一显示，灵源类型图标用 `setSpriteSrc(el,'ui','wx0'+type)`（原版 setTypePic → ui/wx01..06）。

## 12. 第八轮：拜访（WBaifang6 / WBaifang1 / WYouli2 / WBaifang2~7）

- 数据：`xxrs_ai` 表（1800 行，按 body_id 分组）本模块未直接用到；拜访行为文案/阈值全部来自原版 `WBaifang1.js` 的硬编码。
- 状态：`S.bfInfo = { role, state, count }`（state 0 未进入 / 1 已进入；role 0 = 未选拜访对象；count = 剩余拜访次数）；`rollActions` 每月重置（对齐原版 `dealActInfo → bfInfo.state=0`）。
- 流程：行动卡（form 19 / id 934，耗时 3 天，第 121 月起每 3 个月可出）→ `bfStart` → 首次 `WBaifang6` 确认（`bfConfirm`：扣 3 天、count=1、state=1、role=0）→ `WBaifang1`。`state=1` 且行动仍在行动列表时可直接重进 `WBaifang1`。
  - 退出：`bfClose` = `endAct(S, 0, !(count > 0))`，即原版 `MHall.endAct` 对 form 19 的 `only_m` 规则：还有剩余次数则行动保留，次数为 0 才移除（不额外扣天，3 天已在确认时扣）。
- 选人：`node_info1/btn_add` → `WYouli2`（原版 `setCloneItem/checkBaifang`）：页签 `btn_my`(本宗)/`btn_sj`(修真界) = `bfList` 的 same/other（过滤 die，按 sex 不分页）；排序下拉 6 项与 `WJiaowang` 相同；克隆 `node_clone`（147×264，photo/ixk11/label_name/btn_0，隐藏 btn_1/btn_2）4 列网格排入 `node_rh/scr/view/content`（manual），点 `btn_0` → `bfSetRole` → 回到 `WBaifang1` 重绘。
- 面板：`node_info1/lay_info`（头像/名字/战力/气运/交情/境界/灵根/宗门+职位/关系）与 `node_info2`（行动次数、`btn_xx` +5 仙玉 +1 次、六个按钮 + 静态门槛说明「需交情>=100 / >=500 / <=-100 / <=-500」）。
  - `btn_xx` → `bfRefresh`（`ht.bfCount`=5 仙玉）；`btn_wh`/`btn_qc`/`btn_jb`/`btn_tx`/`btn_txi`/`btn_js` 的启用条件与原版 `setBtnState` 一致（count>0、!die，且 tx/txi/js 需 !jb），不满足门槛时点击 `msg('提示','交情不满足条件')`；击杀本宗另提示「不可击杀本门修士」。
  - 确认弹窗：`WBaifang3`（切磋，默认文案）、`WBaifang4`（结拜，默认文案）——注意这两个 prefab 内嵌 `WBaifang3` 节点，路径以 `WBaifang3/` 开头；`WBaifang5`（偷袭）/`WBaifang7`（击杀）在 `node_res/label_res` 写入含成功率的提示（530×108 rich）。`btn_over` 取消、`btn_confirm` 执行。
  - 结果弹窗 `WBaifang2`：`label_title` = 问候/切磋/结拜/挑衅/偷袭/击杀，`node_res/label_res` = `bfDo` 生成的富文本（含 `<color=#36A800>` 或 `#f53838>` 的交情变化、受伤文本、`bfShowVal` 数字格式）；`btn_over` 关闭。
- `bfDo` 六种行为（围栏在引擎，按钮只调用）：与原版逐行对应；其中切磋胜负同玄榜胜率（`Math.random() < t`，t=-1/0.2/0.5/1.1）；切磋/结拜双方战力增加同时加 `S.base.power`（原版 `getTableAward([5, s])`）；偷袭/击杀共用随机受伤等级与折损（w<50 轻伤 10%、w<80 重伤 20%、否则致命伤 30%）；击杀成功不改交情，失败 −50。
- 自检：auditOpen 新增 `Baifang6 / Baifang1 / BaifangPick / Baifang5 / Baifang7`；og_audit 步骤 59~67（审计时给首个候选设 jq=150、次数 3 以覆盖多分支）；`test_engine.mjs` 追加拜访断言块。审计 96 状态 0 违规 0 JS 异常。


## 13. 第九轮：拍卖会（WPaimaihang / WPaimaihang1）

- 数据：`D.pmh`（65 行 `{id,num,award:[类型,kind,pin,数量],need:[2|3,值],rate}`）；`D.lucky`（按 `type` 分组，`type=3` 为拍卖成功率加成：气运区间 → `rate/100`）。
- 引擎：`S.pmhInfo = {rwd, state, count, isJp}`（`newState`/`rollActions` 重置）；`pmhEnter(S,922)` 首次进入 `state 0→1` 且 `totalDays -= 3`（对齐 `WPaimaihang.init`；第二次进不扣）；`pmhStage(S)` 每次显示主窗口都重抽 6 张卡（该场 `xxrs_pmh` 池每张独立随机抽一行 + `randAward` 按 `kind_pin` 抽物品，按 `need[1]` 升序）；`pmhConfirm(S,picks)` 先扣总额（对齐 `btn_confirm` 的 `lostTableNeed`），再 `count++`，逐张按 `Math.random() < rate/100 + pmhLuckyRate` 判成败：成功 `pmhGrant(type,id,num)` 入包并记 `rwd`，失败 `pmhGrant(needType,needVal)` 返还；`count >= pmhMax` 为终场：`label_des` 按原版（count>=5 用「本次拍卖会结束,离开拍卖会」，否则「当前境界无法进入下一场，离开拍卖会」），`pmhEndAct` 写日志 key 104（`本次拍卖消耗 N灵石 M仙玉得到[玄级下品]名字*N`）并 `endAct(0)`；`pmhNext(S)` 仅在 `count+1 < pmhMax` 时 `count++`；`pmhExit(S)` 进行中退出直接结算（`dealRwd` + 重置 + `endAct(0)`）。
- 原版细节对齐：原版 `dealRwd` 中 `d[a[0]] += a[1]`（`a[0]` 为 `[costIdx, amount]` 数组）存在 NaN 隐患，这里按意图改为按 `costIdx` 累加消耗并合并同 id 物品；`WPaimaihang` 的 `New ScrollView` 在渲染器里默认不裁剪，UI 给 `view` 设 `overflowY:auto` 恢复滚动；卡内勾选态用原版 `New Toggle` 节点 + `checkmark` 角标，DOM 点击事件挂在 `New Toggle` 上并设 `pointerEvents`；`label_prob` 同后缀两个节点（`node_gf/label_prob` 为成功率、卡根 `label_prob` 为余额不足提示），余额不足提示用直接子节点定位。
- 入口：form 7（922）首次点击走 `showUseDays2` 确认；`execAction` 分支 `startPaimaihang`；进行中（`state==1`）点行动卡直接回主窗口。
- 自检：引擎测试补齐 6 卡/扣款/入包/失败返还/终场/下一场/气运加成；审计新增 68~73（主窗口、勾选、第 1 场结果、第 2 场、终场结果、回大厅），共 103 状态 0 违规 0 JS 异常。

## 14. 第十轮：游历（WYouli1 / WYouli2 邀请 / WYouli3 / WYouli / WYouli4）

- 数据：`D.youl`（`xxrs_youl` 2028 行按 `type` 分组；字段 `id,type,form,is_sex,state1,state2,day,content,shou_id,is_end,award,jiaow_content`；type 1 修为 / 2 灵石 / 3 仙玉 / 4 灵花（`shou.award[2]` 兽核） / 6 同伴交情 / 11 功法 / 12 灵草 / 13 筑材 / 14 灵器 / 99 意外：`is_end` 1 结束、2 轻伤、3 重伤）、`D.youlRate`（`xxrs_youl_rate` 10 行：`form=1` 为 8 种选项图标 `1tttt~14tttt` 及区间；`form=2` 仅 id9 交情事件、`form=3` 仅 id10 意外事件）。
- 原版关键细节：`dealEvent` 里 `gtable.xxrs_youl_rate.getById(a, 1)` 是「按 form 分组取该组第 1 行」（form=3 → id10 意外，`day>=min_day=5` 且随机 1..1000 时命中；form=2 → id9 同伴交情，有同伴且随机 1..1000 命中）。`getNewEvent` 只从 `objs[1]`（form=1 的 8 行）抽 1~3 个槽再洗牌 3 槽。`dealRewardInfo2`：type1 `a[1]*xiuweiRadio/100`；type4 得 `[shou.award[2], a[1]]`；11/14 按次数从池随机 id 列表；12/13 得 `[随机id, a[3]]`。`getRwd`：1/2/3/5/6 直接加、4/12/13 入背包（rwd 下标 5/4/6）、11/14 入列表（rwd 7/8）；`is_end != 0` 不发奖。`getEventText` 占位符 `k%/t%/m%/b%/d%/p%`；type6 把 `jiaow_content` 写进同伴 `jw`。`endYl` = 清空 ylInfo + `endAct(0)`。
- 引擎（`ylEnsure / ylBlank / ylBegin / ylCancel / ylInviteList / ylInvite / ylOpen / ylMakeEvent / ylPick / ylSummary / ylEnd / ylRateRow / ylRateByForm`，`S.ylInfo={role,roleCount,refuse,rwd,state,event,days,day,des,sexType,pending}` 新月份 `rollActions` 重置）：完全对齐上面规则；`ylPick` 无候选时返回 `{ok:false}` 不消耗（原版也仅 log）；`ylEnd` 会先把 form 9 行动设为 `curAction` 再 `endAct(0)`，确保 only_m 行动被移除；`UNSUPPORTED` 去掉 9。
- 顺带修复：`luckyRate(S,type)` 仍按数组下标读取 `D.lucky`，在拍卖会一轮把 `D.lucky` 改为对象行后返回 NaN（探索捕捉/击杀概率失效）；改为同时兼容对象行与旧数组行。
- 界面：`WYouli1`（隐藏残留模板 `node_event_clone`）3 个 `node_info1..3` 复用 `fillYouliCard`（`lay_info/node_spr/spr_photo`、名字/战力/气运/交情/境界/灵根/宗门+职位/关系）；空槽 `spr_add` → `openRolePicker`（由 `openBaifangPicker` 泛化出的通用 `WYouli2` 选人器：`opts={title,btnText,lists,mark,onPick}`，已邀请 mark=1 / 已拒绝 mark=2 显示原版 `btn_1/btn_2`）→ `ylInvite`；被拒开 `WYouli3`（`WYouli3/Label` + `btn_over` 后 `api.render()` 刷新选人列表）；接受则回到 `WYouli1` 重绘。`btn_confirm` 设 `state=1` 并 `ylOpen` → `winYouli`。
- `WYouli`：把 `node_clone`/`label_clone` 克隆进 `node_reward/scr/view/content`（manual，行距 160px，宽 150×高 315）与 `node_reward/label_des/scr/view/content`（manual，宽 600）；每行 3 个 `lay_total/k` 按 `slot` 显示/隐藏、`icon` 用 `setSpriteSrc(icon,'icon',rr.pic)`、`y`/`n` 按 state 1/2 显隐、`tip` 仅历史行显示；可点条件 `slot.state===0 && 当前待选行`；点后 `ylPick` → save → 重绘并滚到最右/最底；文本行用内层 `span.getBoundingClientRect().height`（除以舞台缩放）算实际折行高度再排下一行，避免长文本折行重叠；`btn_confirm` 仅 `state===2` 可点 → `winYouli4`。`winYouli4`：`E.ylSummary` 写入 `node_suc/scr_label/view/content/label_total`，`btn_over` 执行 `ylEnd`、save、移除 `WYouli4` 与下方 `WYouli` 层、`refreshHall`（与原版 `endYl` 隐藏 WYouli 一致）。
- 自检：`test_engine.mjs` 追加游历断言块（见 README 第九轮）；`og_audit.mjs` 新增 74~78（`Youli1 → spr_add → WYouli2 邀请 → [WYouli3 拒绝] → 开始游历 → 连点选项直到结束 → WYouli4 → 回大厅`，`ev` 点克隆按钮；若随机接受/拒绝两分支都能走通），共 111 个画面状态，0 违规 0 JS 异常。


## 15. 第十一轮：秘境（WMijing1 / WMijing / WMijing2 / WMijing3 / WMijing4）

- 数据（build_data → data.js 61 表）：`D.mij`（27 条：id/name/grade/min_state/days/rate）、`D.mijType`（6 条随机事件权重）、`D.mijPoz`（按 grade 分组，72 条破阵题）、`D.mijPk`（按 `grade_type` 分组）、`D.mijPkFit`（按 pk_id 分组，每只怪 2 个应对选项）、`D.mijBox`（按 grade 分组，96 条宝箱奖励）。
- 引擎（engine.js 秘境段）：`mjBlank / mjEnsure`（字段兜底；state 1/2 且 totalDays<=0 → state=3，对齐 WMijing.updateDay）；`mjSetData`（对齐 setMjData：境界可达秘境中随机 1 个必出 + 所有秘境各 20% 概率后抽最多 5 个）；`mjListInfo`（disp 0 可进 / 1 已探索 / 2 不可进）；`mjEnter`（校验并初始化本次探索：days、day、state=1、power=power(S)、curAction=926，不扣天）；`mjEventType`（1e4 随机落 mij_type 区间）；`mjPozInfo / mjPozRes`（破阵：答对加修为，答错 fail=2 被传送）；`mjBoxRes`（开箱：按 1e4 权重选 box 行、发奖、耗时 1 天）；`mjPkInfo / mjPkRes`（遇怪：缓存 2 个选项的随机 curPower；type 1/2 扣战力并按 day/power 判定 fail=3/4；type 3 按 rate 判定 fail=5；成功发奖并替换 content1 的 `x%`）；`mjEndEvent`（原版 endEvent：天数封顶、状态 3、failCode 覆盖）；`mjItemText`（box 追加 `*count` 与 修为/灵石/仙玉 后缀；遭遇仅 12/13 追加 `xcount`）；`mjGrant`（1/2/3 数值、11 addGong、12/13 addCl、14 addLq、4 lh、5 power）；`mjFinish`（清空本次探索 + `endAct(0)` 移除 926，保留 mjList 到月初）；rollActions 月初重置 `S.mjInfo = mjBlank()`；UNSUPPORTED 去掉 11。
- 界面（orig-game.js）：form 11（926）在 `onCardClick` 走 `startMijing`（`state==0` → `WMijing1` 否则 `WMijing`）。`WMijing1` 复用 6 个既有 `node_clone` 槽位（content 设 manual，3 列×2 行 198×308、间距 top 316，宽 206），填 `node_gf/label_name`（rich 彩色）、`label_des`（`XX初期及以上境界可进入`）、`label_day`（`进入N天后关闭`）与 `btn_jr/label_jr`（`进入` / `已探索` / 置灰）。`WMijing` 将 `label_clone` 克隆进 `node_des/label_des/scr/view/content`（manual、600 宽、按 span 折行高排版、overflowY 滚动到底），`node_day/label_day` 显示进度，`label_title2..5` 按 state 显示（注意 `label_title2` 的子节点名是 `label_title`），4 个方向按钮触发 `mjEventType` 打开对应弹窗，`btn_confirm` 仅 state>=2 可点并调用 `mjFinish`。`WMijing2` 填 `icon` 与 3 个答案按钮、`WMijing3` 两个锁孔按钮、`WMijing4` 3 行 `lay_event/ixk05`（首行战力剩余、其余 2 行按 fits 显示 `需消耗战力` 或 `label_rate` 成功率），弹窗关闭后由父窗 render 重绘事件历史。
- 自检：`test_engine.mjs` 增加秘境断言块（见 README 第十轮）；`og_audit.mjs` 新增 79~88（`Mijing1 → 进入 → Mijing → Mijing2 → 破阵后 → Mijing3 → 开箱后 → Mijing4 → 遇怪后 → MijingDone → 完成回大厅`）；`auditOpen` 的 `Mijing*` 场景先清理旧 `WMijing*` 层，弹窗关闭回调会重开一个 `WMijing` 以展示结算后的事件历史。审计 121 个画面状态，0 违规 0 JS 异常。


## 16. 第十二轮：宗门试炼（WZongmensl1 / WZongmensl / WZongmensl2 / WZongmensl3）

- 数据（build_data → data.js 63 表）：`D.shilian`（按 `num` 分组，1~90 关，每关 4 条：form=1 灵兽幻象 + `shou_id` / form=2 描述、`zm_lv`/`min_state`/`content1`/`content2`/`award1..3`）、`D.shilianFit`（按 `shilian_id` 分组，每关 1~N 条 `power1..power2` → `rate1..rate2`）。
- 引擎（engine.js 宗门试炼段）：`slBlank/slEnsure/slResetMonth`（保留 `maxlv`）；`slRankInfo` 对齐 WZongmensl1.init：`a=max(1, maxlv-10)`，按 `D.shilian` 键升序遍历每关首行，满足 `zm.zmlv >= zm_lv && stInfo.id >= min_state` 才继续，`t=num`；`slBegin` 写 start/cur/max/state=1；`slStage` 对齐 WZongmensl.init/updateCurData/updateCurRwd：`curId<=0` 时从 `D.shilian[cur]` 随机事件，`form=1` 生成 `[X级X品]xxx幻象`（`D.shou[shou_id]`），本关奖励 `slRowReward` 累计进 `s.localRwd`，`slRate` 取第一条命中战力区间的 `rate1..rate2` 随机值为成功率并写入 `curRate`；state 2/3 仍返回当前关内容但成功率为 0（对齐原版 state!=1 仍显示当前关与累计奖励）；`slNext` 用 `curRate` 判定（不再重抽）：胜 → `rwd=localRwd`、`cur++`（≤max → `curId=0,state=1`；否则 `cur=max,state=2`）；败 → `state=3`；`slGrant` 发 6 槽（贡献/修为/lc/zc/功法/灵器）；`slEnd` 对齐 btn_exit：`e = state==2 ? cur : cur-1`，`pushDialog({key:105,val:[start,e]})`，`maxlv=max(maxlv,e)`，重置 slInfo，`curAction=925` 后 `endAct(S,5)`（扣 5 天、移除 925、rate 20% 行动事件）。
- 界面（orig-game.js）：form 10 在 `onCardClick` 走 `startZongmensl`（`state==0 → WZongmensl1`，否则 `WZongmensl`）。`WZongmensl1` 写宗门等级/境界/可闯关卡；`WZongmensl` 写第 N 关、两行内容、本关奖励、累计奖励、成功率、按 state 切换 `btn_next`/`label_tip_max`/`label_tip_fail`/`label_rate`；`btn_next` 胜则重绘、败弹 `WZongmensl2`（闯关失败）；`结束试炼` 在 `start==cur` 时直接 `slEnd`，否则弹 `WZongmensl3`（显示累计奖励，确定 → `slGrant`+`slEnd` 回大厅）。
- 踩坑：prefab 数据里 WZongmensl1 的根节点路径是 `WA1/...`、WZongmensl 是 `WDuanzaofan/...`，但渲染器 `render(name)` 的 DOM `data-path` 以**层名**（`WZongmensl1/`、`WZongmensl/`）为前缀（`build()` 的 parentPath 从 name 开始）；用 prefab 根名写 `h.find/h.on` 会全部落空（静默不绑定）。改为层名前缀后审计通过。
- 自检：`og_audit.mjs` 新增 89~93（`Zongmensl1 → 确定 → WZongmensl → 设 curRate=1 点闯关 → 第 2 关 → Zongmensl2 失败弹窗 → 关闭 → Zongmensl3 奖励 → 确定回大厅`），共 129 个画面状态，0 违规 0 JS 异常。

## 17. 第十三轮：藏宝阁（WCangbaoge1 / WCangbaoge / WCangbaoge2）

- 数据：`tools/build_data.mjs` 新增 `D.cangbg`（`xxrs_cangbg` 按 `zm_lv1_zm_lv2` 分组）；复用既有 `D.baow`（`xxrs_baow`：name/grade/type/return）与 `D.baowUp`（`xxrs_baow_up` 按宝物 `lv` 升序的 `{value,num,des}` 数组）。满阶阈值对齐原版 MTable 分组：`num = 1 + Σ(所有行 num)`，`maxLv = 行数`。
- 引擎：`cbgInfo = {rwd:[], count:-1, isVideo:false}`（`count<0` 表示本月尚未进入；月初 `rollActions` 重置 `count=-1`）。`cbgConfirm`、`cbgDraw`、`cbgVideo`、`cbgEnd` 逐字复刻 `WCangbaoge.getRwd/endAct`：首次摸宝才扣 5 天（`if rwd.length===0`）、满阶（或本次累计达到阈值）折算仙玉、`endAct(0)` 移除行动 928（20% 行动事件）。
- 界面：`WCangbaoge1` 开始窗（`当前{宗门}{职位}` rich、`每次进入可摸宝N次`）；`WCangbaoge` 主窗（`scr/view/content` manual 列表、`node_clone` 模板克隆行、满阶标记 `spr_max`、`label_num` 剩余次数；`!isVideo && count===0` 时显示 `离开`+`+2次` 并隐藏 `摸宝`；`isVideo=true` 时恢复 `离开`）；`WCangbaoge2`（克隆节点 `node_clone_sy` 直接显示当前宝物，不用模板）。`dialogLine` 新增 `case 15` 直接返回日志文本。
- 踩坑：从 `WCangbaoge1` 确认进入会把次数重置为当前职位的 `baow_num`（如杂役弟子=1），审计脚本在第一次摸宝后应直接走 `+2次` 视频分支出两次摸宝，而不是在 `count=0` 时点隐藏的 `摸宝`（`click()` 不检查可见性）。
- 自检：`node tools/test_engine.mjs`（新增藏宝阁断言）、`node tools/og_flow.mjs`、`node tools/og_audit.mjs`（137 状态 0 违规 0 JS 异常）。

## 18. 第十四轮：宗门产业（WZongmenchanye / WZongmenchanye1）

- 数据：`xxrs_zmcy` 87 行按 `shenfen_lv` 分组（`D.zmcy`，键 1..9），行字段 `event / labor / multiple / award / salary1 / salary2`。
- 引擎：`S.cyInfo` 存当前事件（`id / rate / day`，月初清理）；`cyBegin(S)` 按 `base.zhiwei` 取组随机一行并算成功率 `min(1, floor(100 × 战力 / (境界标准战力 × multiple)) / 100)`；`cyFight(S)` 以 `Math.random() < 成功率 + luckyRate(S, 4)` 判胜，胜则 `data = [ylRewardInfo(award), rnd(salary1, salary2)]`；`cySettle(S, win, data)` 写日志 key 16、成功加 `base.devote` 与 `base.cysalary`、`endAct(3)`（扣 3 天、only_m 移除行动 929）；`cySkip(S)` 无视：0 天，移除行动 929。
- 界面：`WZongmenchanye` 主窗（事件、劳作按钮、成功率、无视/劳作，无退出按钮）；`WZongmenchanye1` 结果弹窗（成功：宗门贡献 +N、月俸 +M，「奖励x3」在无广告条件下直接执行原版回调（数据 ×3）后结算，或「确定」；失败：请提升战力增加成功率，仅「确定」）。`dialogLine` 增加 key 16。
- 自检：143 状态 0 违规 0 JS 异常（99 主窗 / 99b 无视 / 100 成功 / 100b 奖励x3 / 101 失败 / 102 回大厅）。


## 19. 第十五轮：深渊魔窟（WSymk1 / WSymk / WSymk2 / WSymk3 / WSymk4 / WSymk5）

- 数据：`xxrs_symk`（27 行按 `min_state` 分组）与 `xxrs_symk_xm`（81 行按 `mk_id` 分组，每魔窟 3 个邪魔，奖励 `16|kind|pin|count` 异火）；`D.yihPool` 按 `kind+'_'+pin` 分组异火 id 池。
- 引擎：`mkInfo`（月初 `rollActions` 重置）；`mkSetData` 对齐原版 `setMkData`；`mkEnter` 进入即扣魔窟 `days` 并设 `curAction=931`；`mkCur` 计算成功率（击杀 `floor(power/opp*100)`，逃跑 `×2`，≤100）；`mkKill/mkEscape` 结算（异火奖励、50% 重伤、`setHurtInfo(2)`）；`mkShoufu` 收服异火（`S.yh.list` 上限 `stInfo.yih_num`，超限转 `WSymk4` 炼化已有异火）；`mkLihuaNew` 击杀所得直接炼化；`mkYhInfo/mkLihuaOwn` 异火列表/炼化已有（`redYh` 语义：移出列表并战力量加 `lh_power`）；`mkFinish` 重置并 `endAct(0)` 移除 931。`ylRewardInfo` 新增 case 16（异火池）。
- 界面：`WSymk1`（6 卡列表）→ `WSymk`（发现/自己/成功率1/成功率2/逃跑/击杀）→ `WSymk3` 击杀结果（成功：异火名/品阶/战力/收服/炼化；失败：随机文案+重伤）或 `WSymk2` 逃跑结果 → `WSymk4` 异火满时炼化选择 → `WSymk5` 炼化确认。数据路径前缀以层名为准（WSymk1/... 等）。
- 踩坑：`WSymk` 无 `btn_exit` 节点（`callWindow('WSymk/btn_exit')` 由代码触发：`initMkInfo + endAct(0)`）；`WSymk4` 列表容器在 `node_scr/New ScrollView/view/content`；`WSymk3` 的 `node_res/node_suc|node_fail` 默认隐藏需按结果显隐。


## 20. 第十六轮：宗门禁地（WZmjd / WZmjd1 / WZmjd2）

- 数据：`xxrs_zmjd`（5 类事件按 `type`）、`zmjd_bh`/`zmjd_lgbd`/`zmjd_ym`/`zmjd_zf`（按 `state1_state2`）、`zmjd_ymjl`（按 `ym_id`）、`zmjd_pz`（按 `zf_id`）、`shenq`（按 `grade`）与 `shenq_up`（按 `shenq_id`，升序 lv）。
- 引擎：`jdInfo {state,type,days,event}`（`jdBegin` 首次进入扣 5 天并抽事件；`jdEnd` 重置 state 并以 0 天 `endAct` 移除 932）；事件 1~5：剧情、宝盒（`jdType2Info` sz/wp 两形态）、练功宝地（`+修为 +战力`）、妖魔/剑阵（成功率来自 `floor(power/opp*100)` 与 `*2`，上限 100；剑阵按 `zmjd_pz` 的 `power` 区间取 `rate3..4` 与 `rate1..2`）；胜利用 `jdPickSq` 按 `award_grade1..6_rate` 权重选神器品阶再随机神器，已有则转化 `return` 仙玉；失败 50% 重伤（`bfHurtSelf(S,2)`）；逃跑复用 `WSymk2` 文案。
- 界面：`WZmjd` 主窗（`node_layout` 逐行显示 4 段剧情，`btn_next` 推进；`node_res/node_1..5` 初始全隐藏，4 行结束后只显示当前事件面板）；`WZmjd1` 击杀妖魔结果 / `WZmjd2` 破阵结果（`node_suc`/`node_fail`、`node_get` 重复转化提示）；`WSymk2` 逃跑结果。行动卡：`jdInfo.state==1` 直接进；否则 `node_use_days2` 固定天数确认后 `execAction` 分支 form 17。
- 踩坑：`node_res/node_5` 底部按钮在 prefab 中默认显示，需在 `winZmjd` 初始化时把 `node_res` 与 `node_1..5` 全部隐藏，`showRes()` 才重新显示 `node_res` 与当前 type 面板。
- 自检：`og_audit.mjs` 扩到 171 个画面状态（110~118b）0 违规 0 JS 异常；`test_engine.mjs` 宗门禁地段全部通过。


## 21. 角色创建界面重构（WLinggen / WShenfen；unslop 风格修正）

- 输入：unslop skill（heydamir/unslop）的 passes 与 cjk 规则——一套带色调中性色阶、三种文字角色、单一 accent、4px 间距、无装饰光晕/渐变字、中文用为文字设计的字体并保持原本文案。
- 根因：`WLinggen`/`WShenfen` prefab 的 `spr_bg` 节点色 [133,215,247]（浅青）、文字 [32,32,32]/[0,0,0] 深色，以及 `drop-shadow(#ffd27a)` 选中光晕 → 灵根名深字压深色芯片几乎不可读、提示语在浅青底上近乎隐形。
- 主题（`orig.css` `.cr-root` 规则 + `showLinggen/showShenfen` 的 `.is-active` 类与 `crCss`）：
  - 背景 `spr_bg > .og-sprite` → 墨蓝渐变 `#102131 → #0b1622 → #09131e`；面板 `New Sprite(Splash) > .og-sprite` 去 9-slice 边框图后 → `#13283d` + 1px 内描边；`ixwl06` 两张纸面板 `img` 隐藏、底色 `#0e2030` 圆角 14。
  - 文字：纸白 `#F2E8D5`（标题 600、重生点）、次级 `#93A6B8`；描述 `.og-richtext #E8DFCE`；身份卡宣纸米白 `#efe6d6`（选中 `#f8f1e2` + 2px `#d9a84e` 内描边），标签墨色 `#1c2734` / 次级 `#4a5c6e`。
  - 灵根芯片 `ixk11`：`#1a3249`（选中 `#26496a` + 金框、标签 `#ffe7b0`），去除 form 的复选框与锁；5×2 手动网格（`selectEl.dataset.manual='1'`）。
  - 品阶行 `ixk07`：去 9-slice 图，`#152b40` 圆角 12（选中 `#24445f` + 金框）；文字用浅色品阶色表与 `#8CA0B3` 的消耗提示，隐藏 `New Toggle` 复选框。
  - 身份卡隐藏 `New Toggle`，卡片选中不再用 `drop-shadow`，改 `.is-active`。
- 踩坑：label 颜色/文字在子 `.og-label`/`.og-richtext`（有自身 inline style），sprite 背景与 mask 在子 `.og-sprite`；CSS 必须命中子层；9-slice 边框图会盖住 background-color 需 `border-image-source:none`；`og_audit` 原本对 `01b-linggen-pin` 没有 `shot()`（旧图残留），已补上。
- 自检：`og_audit.mjs` 171 个画面状态 0 违规 0 JS 异常；`test_engine.mjs`、`og_flow.mjs` 全过；重新截图的 01/01b/02 可读性确认。
