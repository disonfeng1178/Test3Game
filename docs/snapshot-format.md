# 玩家公开快照格式 `xxrs.snapshot/1`

> 目的：给未来的在线玩法（玄榜 / 擂台战 / 仙道大会 / 拜访 / 拍卖会）提供**最小、公开、可校验**的玩家数据单元。客户端本地存档 `S` 仍然完整保存在本机（localStorage）与云存档里；服务器只需要保存/暴露这里的字段。
> 代码：`engine.js` 的 `XXRS.publicSnapshot(S, { uid, nickname, now, client })`；浏览器控制台/调试可用 `window.__og.snapshot()`。

## 1. 示例

```json
{
  "schema": "xxrs.snapshot/1",
  "uid": "tap-8f3a...c21",
  "nickname": "韩枫",
  "updatedAt": 1798446709503,
  "month": 128,
  "realm": { "id": 13, "name": "元婴初期", "grade": 4 },
  "power": 62110,
  "lucky": 100,
  "linggen": { "id": 1101, "form": 1, "name": "金灵根", "pin": 1, "grade": 1 },
  "sect": { "zmid": 1, "name": "风月武府", "level": 1, "positionId": 1, "position": "杂役弟子", "grade": 1 },
  "loadout": {
    "gong":  [{ "id": 11007, "lv": 6 }],
    "shou":  [{ "id": 21001, "lv": 3 }],
    "lingqi": [{ "id": 51001, "lv": 2 }]
  },
  "flags": { "hurt": 0, "mod": 0, "gameVersion": "1.0.7", "client": "web" }
}
```

## 2. 字段定义

| 字段 | 类型 | 说明 | 谁可用 |
|---|---|---|---|
| `schema` | string | 固定 `xxrs.snapshot/1`；不兼容变更时升版本号 | 全部 |
| `uid` | string \| null | 平台账号唯一 id（TapTap 登录后由平台给出；本地单机为 null）。**排名/奖励的主键** | 全部 |
| `nickname` | string | 展示名。在线时**不以此字段为准**，优先用平台昵称接口实时查（快照里只作离线兜底/征兆） | 玄榜/擂台/拜访 |
| `updatedAt` | number | 快照生成时间（ms）。用于"最后活跃"、过期判定、合并冲突 | 全部 |
| `month` | number | 游戏内月份（`base.gameTime`），用于展示"道龄/修炼了多少月" | 玄榜/拜访 |
| `realm` | object | `{id(1..36), name, grade(1..6)}` 境界 | 全部 |
| `power` | number | 最终战力（`getPower()` 含装备/受伤/改造修正） | 玄榜排序、擂台/大会匹配、拜访展示 |
| `lucky` | number | 气运（部分玩法会参考） | 擂台/拜访 |
| `linggen` | object | 灵根：`id(1101..)`、`form(1..10)`、`name`、`pin(1..5)`、`grade` | 拜访展示、匹配 |
| `sect` | object | `{zmid, name, level, positionId(职位 id), position(称谓), grade}`。在线社交里 zmid 只有自己/自建宗门，展示用 | 拜访、玄榜、大会 |
| `loadout` | object | 出战/装备摘要：`gong` 已修炼功法 `[{id,lv}]`、`shou` 出战灵兽 `[{id,lv}]`、`lingqi` 装备灵器 `[{id,lv}]`（只放公开可见的搭配；不含背包明细） | 擂台/大会（对局校验）、拜访 |
| `flags.hurt` | number | 受伤状态 0/1/2/3；受伤时 `power` 已按 -30%/-50%/-70% 折算，服务端复核时请注意 | 擂台 |
| `flags.mod` | number | 是否开启过改造模式（0/1，仅作标记；官方线上模式默认关闭） | 可选 |
| `flags.gameVersion` | string | 规则版本 `1.0.7`；服务端校验时用对应版本的 `engine.js` 复核 | 全部 |
| `flags.client` | string | `web` / `taptap-minigame` / … | 统计 |

生成时 `XXRS.publicSnapshot(S, { uid, nickname, now, client })` 的 `extra` 可覆盖 `uid/nickname/updatedAt/client`。

## 3. 各在线玩法怎么用这份快照

| 玩法 | 需要的快照字段 | 服务端存储/索引 | 说明 |
|---|---|---|---|
| 玄榜（排行榜） | `power, realm, uid, nickname, updatedAt` | `leaderboard(power desc)`：由服务端从上报快照算好写进有序集合（或平台 `clientCloud.SetInt('power')` + `GetRankList`） | 显示"第 N 名 / 前 50"；昵称从平台实时查；我方用 `GetUserRank(uid)` |
| 擂台战（异步 PvP） | 防守方 `uid, power, realm, loadout, flags.hurt`；挑战方安全为本机状态 | `arena_defense(uid, snapshot, season)`、`arena_logs`、`arena_score` | 配对上"同段位"或"我的排名 ±N"；服务端拿双方快照重算或复核胜负（同一 `engine.js` 版本）；每日次数、冷却在服务端 |
| 仙道大会（赛季） | 同擂台，另加赛季积分 | `season`, `brackets`, `scores` | 服务端定时开/结算轮次；玩家异步报名，无需同时在线 |
| 拜访 | `uid, nickname, month, realm, power, linggen, sect, loadout` | `profiles(uid → snapshot)`，`visit_logs` | 看到的是对方"最后上传时的镜像"，不是实时；互动（切磋/点赞/留言）走服务端限次 |
| 拍卖会 | 不在快照里（需要背包/货币）；只用 `uid/nickname` 做展示 | `auction_lots / bids`（服务端权威） | 挂单/扣款/成交全在服务端，客户端只显示 |

> 客户端本地存档 `S`（含背包、货币、所有进度）不上传公开；如需云存档，走平台"云存档"能力私有保存（同样以 `uid` 为主键，不进排行榜/快照）。

## 4. 防作弊与版本规则（服务端实现约定）

1. **服务端重算**：收到快照后服务端用对应 `flags.gameVersion` 的 `engine.js` + 快照里的 `realm/linggen/loadout` 重算一次 `power`，与上报值不符则拒收/降权并打日志。
2. **频率限制**：快照上报 ≥ 30s/次；擂台挑战/FuTufa 回复等有每日次数与冷却；超限不处理。
3. **数值边界**：`power ≥ 0` 的整数；`realm.id ∈ [1,36]`；`month ≥ 1`；`updatedAt` 用服务器时间覆盖客户端值；不信任客户端给任意字段。
4. **昵称**：按 `uid` 从平台（TapTap）昵称接口读取并缓存，不直接信任快照里的 `nickname`；内容过滤/举报由平台与业务规则处理。
5. **版本**：`schema` 变化 → 新字段；旧客户端上报按旧 schema 收（可选），前端只展示已知字段。
6. **隐私**：快照只包含展示用公开信息，不包含 uid 以外的账号信息、背包、货币、好友/交情 jw 记录（交情只属于本机单机内容）；提供"隐藏我的档案"开关（在快照 `flags` 增加 `hidden:1` 时服务端不展示）。

## 5. 服务器表结构建议（Postgres/MySQL 或云数据库）

```sql
players(uid PK, nickname, snapshot jsonb, power bigint, realm_id smallint, updated_at timestamptz, hidden boolean default false)
leaderboard_power(uid PK, power bigint, updated_at timestamptz)          -- 索引 (power desc)
arena_defense(uid PK, season int, snapshot jsonb, score int, updated_at)
arena_logs(id, attacker_uid, defender_uid, win boolean, created_at)
season_scores(season int, uid, points int, PRIMARY KEY(season, uid))
auction_lots(id PK, seller_uid, item jsonb, qty int, start_price int, buyout_price int, ends_at, status)
auction_bids(lot_id, bidder_uid, price int, created_at)
```

## 6. 当前仓库内的落点

- `engine.js`: `publicSnapshot(S, extra)` 生成对象；导出在 `XXRS.publicSnapshot`。
- `orig-game.js`: `window.__og.snapshot()` 可在浏览器控制台直接看当前存档快照（实现时传入 `{nickname: S.base.mz}`）。
- 单机阶段：没有任何网络请求；快照只用于本地调试/未来上报。
