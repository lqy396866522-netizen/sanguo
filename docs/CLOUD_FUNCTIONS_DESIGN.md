# 微信云开发后端设计文档（云函数与数据库）

> **文档定位**：《主公别放箭》后端唯一设计依据。后端选型已拍板为**微信云开发（CloudBase）**，不再维护仓库内 `server/`（NestJS，已与客户端脱节）。
> **状态**：设计稿，未实现。客户端接口层已在 4.10 落地（`ICloudSaveProvider`、`IRankProvider`、`IMailProvider`、`WxCloudProvider` 骨架），本文档约定云函数的入参/出参/数据表，使其与现有客户端代码一一对应。
> **适用阶段**：P1 云存档与排行榜 → P2 邮件下发 → P3 支付（随 4.7 商城一起做）。

---

## 1. 总体架构

```
小游戏客户端 ──wx.cloud.callFunction──▶ 云函数（Node.js）──▶ 云数据库
   │                                      │
   └─ 不直接读写数据库                      └─ 以 getWXContext().OPENID 作为唯一身份
```

- **身份**：云函数内用 `cloud.getWXContext().OPENID` 识别玩家，**客户端传来的 `uid` 一律不信任**（客户端 `uid` 是本地生成的，仅作为存档内标识，服务端只做“首次绑定、之后校验一致”）。
- **数据库权限**：所有集合设为「仅云函数可读写」，客户端无法直连，杜绝改榜、改存档。
- **环境**：至少两套环境 `dev`（开发/测试）和 `prod`（线上）；`WX_CLOUD_CONFIG.envId`（`assets/scripts/data/WxCloudProvider.ts`）按构建环境切换。
- **逻辑复用**：战力、关卡等计算在 `assets/scripts/core/` 里已是纯 TS 无引擎依赖，云函数构建时直接打包复用（见第 8 节），保证服务端重算与客户端口径一致。

---

## 2. 云函数清单

| 函数名 | 阶段 | 作用 | 对应客户端接口 |
|---|---|---|---|
| `cloudSave` | P1 | 云存档拉取、上传（乐观锁）、备份 | `ICloudSaveProvider.pull / push` |
| `rank` | P1 | 榜单上报、前 100、我的名次 | `IRankProvider.submitScore / fetchTop / fetchMy` |
| `mail` | P2 | 拉取全服广播与个人邮件、确认拉取 | `IMailProvider.fetchPendingMails / ackMailPulled` |
| `pay` | P3 | 创建订单、支付回调、订单查询、掉单补发 | 4.7 商城（待定义） |
| `admin` | P2 | 运营：发全服邮件、补偿邮件、改配置（仅限管理员 openid） | 无（运营端） |
| `cron`（定时触发） | P2 | 清理过期周榜数据、过期邮件、过期订单日志 | 无 |

> 每个函数用 `action` 字段分发，减少函数数量与冷启动成本。

---

## 3. 数据库集合

### 3.1 `players`（`_id = openid`）
| 字段 | 类型 | 说明 |
|---|---|---|
| `clientUid` | string | 客户端存档里的 `uid`，首次上传时绑定，之后必须一致 |
| `name` | string | 昵称（经内容安全检测后才写入榜单） |
| `createdAt` / `updatedAt` | number | 毫秒时间戳（服务端时间） |
| `banned` | boolean | 封禁标志，封禁后拒绝上传与上榜 |

### 3.2 `saves`（`_id = openid`）
| 字段 | 类型 | 说明 |
|---|---|---|
| `revision` | number | 云端版本号，单调递增（乐观锁） |
| `deviceId` | string | 最近一次上传的设备 |
| `savedAt` | number | 服务端时间 |
| `summary` | object | `{ power, maxClearedStage, name, savedAt }`，冲突弹窗展示用，**由服务端重算** |
| `data` | object | 存档正文（`PlayerSaveData` 去掉 `cloud` 字段） |

### 3.3 `save_backups`（`_id = openid_revision`）
保留每个玩家最近 3 个版本，供误覆盖时人工恢复；定时清理更早版本。

### 3.4 `rank_entries`（`_id = {board}_{weekKey}_{openid}`）
| 字段 | 类型 | 说明 |
|---|---|---|
| `board` | `'power' \| 'stage'` | 榜单 |
| `weekKey` | number | 北京时间周键（周一 0:00 起，与 `getRankWeekKey` 一致） |
| `playerId` | string | 对外展示用 ID（openid 的不可逆哈希，**不暴露 openid**） |
| `openid` | string | 内部字段，不返回客户端 |
| `name` / `score` / `at` | | 昵称、分值、首次达到该分值的时间 |

**索引**：
- 查前 100：`(board, weekKey, score desc, at asc)` 复合索引；
- 查我的名次：同索引 + 用 `count` 统计「分数更高，或同分且更早」的条数后 +1。

### 3.5 `mails_global`
全服广播邮件：`mailId`（唯一）、`type`、`title`、`content`、`sender`、`attachments`、`createdAt`、`expireAt`、`target`（`all` 或渠道/等级条件，预留）。

### 3.6 `mails_personal`
个人邮件：`mailId`（唯一）、`openid`、同上字段、`pulled`（是否已被客户端拉取确认）。周榜奖励、补偿、订单补发都写这里。

### 3.7 `orders`（P3，`_id = orderId`）
`openid`、`productId`、`amountFen`、`status`（`CREATED / PAID / DELIVERED / REFUNDED / CLOSED`）、`transactionId`、`createdAt`、`paidAt`、`deliveredAt`、`callbackRaw`（脱敏）。

### 3.8 `config`（`_id` 为配置名）
`payEnabled`（付费总开关，一键关闭过审）、`rankLimit`、`maintenance` 等运营开关；云函数读取，客户端通过 `cloudSave` 返回的 `serverConfig` 获取只读部分。

### 3.9 `audit_logs`
`openid`、`kind`、`detail`、`createdAt`；记录异常分值、版本冲突、被拒绝上传等，用于反作弊复盘。

---

## 4. 云函数接口约定

> 约定：所有返回都带 `ok: boolean`；失败返回 `{ ok: false, code, message }`。客户端对网络错误一律静默降级，不阻塞游戏（与现有 `WxCloudProvider` 行为一致）。

### 4.1 `cloudSave`
**`action: 'pull'`**
- 入参：无
- 出参：`{ ok, envelope: CloudSaveEnvelope | null, serverConfig }`
- 逻辑：按 openid 查 `saves`，`envelope.uid` 返回绑定的 `clientUid`。

**`action: 'push'`**
- 入参：`{ envelope, expectedRevision }`（`envelope` 去掉 `revision`）
- 校验：
  1. `players.banned` 为真 → `{ ok:false, code:'banned' }`；
  2. `clientUid`：库里已绑定则必须与 `envelope.uid` 一致，不一致拒绝（防止拿别人存档覆盖）；
  3. `data` 体积上限（建议 1MB），超限拒绝；
  4. 在数据库事务中比较 `revision === expectedRevision`；
- 成功：`revision + 1`，写 `saves`、`save_backups`，**用服务端重算的 `summary` 覆盖客户端自报**，返回 `{ ok:true, revision }`；
- 版本不一致：返回 `{ ok:false, reason:'conflict', remote: 最新 envelope }`（对应客户端 `CloudPushResult` 的 `conflict` 分支）。

### 4.2 `rank`
**`action: 'submit'`**，入参 `{ board, input: { name, weekKey } }`
- **不使用客户端自报的 `score`**：服务端读取该玩家 `saves.data`，重算 `power` 与 `maxClearedStage`，再写入榜单。客户端 `RankSubmitInput.score` 仅用于本地节流，服务端忽略。
- `weekKey` 必须等于服务端当前周键（允许跨周瞬间 ±1 周容差），否则拒绝。
- 分值合法性与客户端 `isValidRankScore` 同口径（正整数，战力 ≤ 10 亿，关卡 ≤ 总关卡数）。
- 昵称先经 `security.msgSecCheck`（微信内容安全）校验，不通过则用默认昵称。
- 同分保留首次达成时间（`at`）；分值降低不覆盖（榜单取本周最高值）。

**`action: 'top'`**，入参 `{ board, weekKey, limit }`（`limit ≤ 100`）
- 出参 `{ ok, entries: [{ uid: playerId, name, score, at }] }`，按 `score desc, at asc`。

**`action: 'my'`**，入参 `{ board, weekKey }`
- 出参 `{ ok, my: { rank, score } | null }`；未上榜返回 `null`。

**周结算**：本期沿用客户端口径——进入榜单页时读取上周 `my`，客户端用 `mailId = rank_{board}_w{week}_{uid}` 幂等发奖邮件（见 `PlayerStore.settleLastWeekRank`）。由于新周写入新的 `weekKey` 文档，旧周数据天然冻结。**后续优化**：改为定时触发器在周一 0 点统一写入 `mails_personal`，玩家不登录也能收到奖励，客户端只负责拉取。

### 4.3 `mail`（P2）
**`action: 'pull'`**，入参 `{ ackedGlobalIds: string[] }`
- 出参 `{ ok, mails: [...] }`：`mails_global` 中未过期且不在 `ackedGlobalIds` 的 + `mails_personal` 中本人未 `pulled` 的。
- 对应 `IMailProvider.fetchPendingMails`；客户端 `PlayerStore.syncRemoteMails` 已用 `mailId` 去重。

**`action: 'ack'`**，入参 `{ mailIds }`：把个人邮件标记为 `pulled`。对应 `ackMailPulled`。

### 4.4 `pay`（P3，随 4.7 定稿）
- `createOrder`：校验 `config.payEnabled`、商品价格表（**价格以服务端为准，不信客户端**）、每日限购；生成 `orders` 记录，返回支付所需参数。
- `payCallback`：支付结果回调（云函数 HTTP 触发/支付通知）；验签、金额与商品比对；订单状态机 `CREATED → PAID → DELIVERED`，用事务保证**只发一次货**；发货 = 写 `mails_personal`（`type: 'compensate'`/商城订单邮件）。
- `queryOrder` / `reissue`：客户端启动时查询未发货的已支付订单并补发（掉单处理）。
- ⚠️ **支付通道待确认**：微信小游戏售卖虚拟道具通常需要走微信虚拟支付（米大师），与普通微信支付的接入方式不同，iOS 另有限制，且接入需要相应资质。请以微信官方最新规则为准，在 4.7 开发前定稿；定稿前只做客户端 Mock 订单。

### 4.5 `admin`（P2）
- 仅允许白名单 openid 调用；功能：`sendGlobalMail`、`sendPersonalMail`、`setConfig`、`banPlayer`、`restoreSave`（从 `save_backups` 恢复）。

---

## 5. 安全与反作弊清单
1. 数据库权限全部「仅云函数」；客户端无法直连任何集合。
2. 身份只认 `OPENID`；`clientUid` 首次绑定后不可变。
3. 榜单分值**服务端重算**，不信客户端；异常（分值跳变过大、超上限）写 `audit_logs` 并拒绝。
4. 存档上传校验体积、`revision` 乐观锁、封禁状态；覆盖前保留备份版本。
5. 支付价格、限购全部以服务端配置为准；回调验签；发货事务幂等。
6. 对每个 openid 的函数调用做简单限频（如 `submit` 每 10 秒 1 次、`push` 每 5 秒 1 次），超限返回 `rate_limited`，客户端静默。
7. 昵称过微信内容安全；榜单对外只暴露 `playerId` 哈希，不暴露 openid。
8. 日志不记录存档全文与支付敏感字段。

---

## 6. 与现有客户端代码的对应关系
| 客户端代码 | 云端对应 |
|---|---|
| `core/types.ts`：`CloudSaveEnvelope`、`CloudPushResult`、`RankEntry`、`RankSubmitInput` | 4.1 / 4.2 的入参与出参结构 |
| `data/WxCloudProvider.ts`：`WX_CLOUD_CONFIG.saveFunction/rankFunction` | 函数名 `cloudSave` / `rank`；**需要把 `envId` 与（P2 起）`mailFunction` 补进配置** |
| `core/meta/CloudSyncSystem.ts`：`decideSync`、`calcSaveHash` | 客户端侧冲突判定，服务端只负责 `revision` 乐观锁与返回最新档 |
| `core/meta/RankSystem.ts`：周键、分值校验、奖励档位 | 服务端复用同一份周键与校验逻辑 |
| `PlayerStore.syncRemoteMails` / `IMailProvider` | `mail` 函数 |

**已知需要在客户端补的小改动（实现 P1 时一并做）**：
- `WxCloudProvider` 需要在 `push` 时只传 `envelope`，不信任 `score`；`submitScore` 的 `score` 字段保留给本地节流，不再作为榜单依据。
- `WX_CLOUD_CONFIG.envId` 按环境注入，缺失时保持“云服务暂未开放”降级。

---

## 7. 数据量与限制提示（上线前核对官方文档）
- 云函数同步调用的请求/响应体积有上限（以官方为准，通常几 MB 级），存档上传需控制体积，必要时压缩。
- 数据库单文档大小、单次查询条数、云函数并发与调用次数都有上限与计费，需按官方当前规则评估。
- 冷启动延迟：客户端所有云调用必须异步、非阻塞、带超时，失败静默（已按此设计）。

---

## 8. 工程结构建议
```
cloud/
  functions/
    cloudSave/ index.ts
    rank/      index.ts
    mail/      index.ts
    pay/       index.ts        # P3
    admin/     index.ts
    _shared/   guard.ts db.ts  # 身份、限频、审计、通用校验
  tsconfig.json
  build.mjs                    # esbuild：把 assets/scripts/core/** 打包进各云函数
```
- 云函数源码放仓库 `cloud/`，用 esbuild 打包（把 `core/` 的纯 TS 逻辑内联，避免 Node 运行时对 `.ts` 后缀导入的问题），产物上传云开发。
- **测试**：云函数的业务逻辑抽成纯函数（输入存档 → 输出摘要/分值/订单状态迁移），沿用现有 `node --experimental-strip-types --test` 单测；数据库访问层用内存假实现（类似 `MockCloudProvider`）。
- 部署：先 `dev` 环境联调，再发布 `prod`。

---

## 9. 分阶段落地计划
| 阶段 | 内容 | 触发条件 |
|---|---|---|
| P1 | 建环境、`players/saves/save_backups/rank_entries/audit_logs`、`cloudSave`、`rank`；客户端填 `envId`，把 4.10 的 Mock 换成真实 | 你开通云开发环境并提供 `envId` |
| P2 | `mail`、`admin`、定时清理、周榜奖励服务端发放 | P1 稳定后 |
| P3 | `orders`、`pay`、`config.payEnabled`；配合 4.7 商城 | 支付通道与资质定稿后 |

---

## 10. 待你确认的事项
1. **云开发环境**：是否已开通？`dev` / `prod` 两个环境的 `envId`。
2. **支付通道与资质**：虚拟支付（米大师）还是普通支付、是否已具备版号/软著等资质（决定 4.7 能否真实上线）。
3. **管理员 openid**：运营发邮件、封禁用的白名单（等你有真实环境后再填）。
4. **昵称审核**：是否接入微信内容安全（建议接入）。
5. **榜单周结算**：保持“客户端领取”还是改“服务端定时统一发”（建议 P2 改服务端）。
