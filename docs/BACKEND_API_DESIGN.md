# 后端设计文档（自有服务器 · HTTPS 接口版）

> **文档定位**：《主公别放箭》后端唯一设计依据。**后端选型已拍板：使用自有服务器**（不开通微信云开发）。本文取代原 `CLOUD_FUNCTIONS_DESIGN.md`，接口语义、数据表、安全规则保持一致，只是把“云函数”换成“HTTPS REST 接口”，把“云数据库”换成 MySQL + Redis。
> **状态**：设计稿，未实现。客户端接口层已在 4.10 / 4.5 / 4.7 落地（`ICloudSaveProvider`、`IRankProvider`、`IMailProvider`、`IPaymentProvider`），后端实现后只需新增一个 `HttpProvider` 即可接入，不改玩法逻辑。
> **当前阻塞**：还没有域名。小游戏只能请求**已备案、HTTPS、并配置到小游戏后台“服务器域名”**的合法域名（见第 9 节与 `docs/LAUNCH_QUALIFICATIONS.md`）。开发联调阶段可在微信开发者工具里关闭域名校验，请求本地/内网地址。

---

## 1. 总体架构

```
小游戏客户端 ──wx.request (HTTPS, Bearer JWT)──▶ Nginx ──▶ NestJS 服务 ──▶ MySQL / Redis
                                                                  │
                                                                  └─▶ 微信服务端接口（code2session、内容安全、虚拟支付）
```

- **身份**：客户端 `wx.login()` 拿 `code`，服务端调微信 `jscode2session`（`AppID + AppSecret` 只在服务端环境变量里，**绝不进客户端**）换 `openid`，签发 JWT。之后所有接口只认 JWT 里的 `openid`；客户端存档里的 `uid`（本地生成）只做“首次绑定、之后校验一致”。
- **不暴露 `session_key`**：服务端不下发给客户端。
- **复用现有 `server/`**：保留 `auth`（JWT）、`store`（Prisma/内存双实现）、`kv`（Redis/内存）、`Dockerfile`、`docker-compose.yml`（MySQL + Redis + 服务）；**移除/重写**引用已不存在的 `PlayerDataManager`、`phase2Configs` 的 `game/`、`battle/`、`growth/`、`player/` 旧模块。
- **逻辑复用**：战力、关卡等计算在 `assets/scripts/core/` 是纯 TS 无引擎依赖，服务端构建时直接引用（`server/tsconfig.json` 的相对路径方式已有先例），保证服务端重算与客户端口径一致。

---

## 2. 接口清单（`/v1`）

| 阶段 | 方法 路径 | 作用 | 对应客户端接口 |
|---|---|---|---|
| P1 | `POST /v1/auth/login` | 登录换 JWT | 无（`HttpProvider` 内部使用） |
| P1 | `GET /v1/save` | 拉取云存档 | `ICloudSaveProvider.pull` |
| P1 | `PUT /v1/save` | 上传云存档（乐观锁） | `ICloudSaveProvider.push` |
| P1 | `POST /v1/rank/submit` | 榜单上报（服务端重算分值） | `IRankProvider.submitScore` |
| P1 | `GET /v1/rank/top` | 前 100 | `IRankProvider.fetchTop` |
| P1 | `GET /v1/rank/my` | 我的名次 | `IRankProvider.fetchMy` |
| P2 | `GET /v1/mail/pending` | 拉取全服/个人邮件 | `IMailProvider.fetchPendingMails` |
| P2 | `POST /v1/mail/ack` | 确认已拉取 | `IMailProvider.ackMailPulled` |
| P2 | 定时任务 | 周榜奖励统一发放、清理过期数据、备份 | 无 |
| P3 | `POST /v1/pay/orders` | 创建订单（服务端价格表） | `IPaymentProvider.createOrder` |
| P3 | `POST /v1/pay/notify` | 微信虚拟支付回调（公网，验签） | 无 |
| P3 | `GET /v1/pay/orders/paid` | 已支付订单列表（掉单补发） | `IPaymentProvider.listPaidOrders` |
| P2 | `/admin/*` | 运营后台：发邮件、封禁、恢复存档、改配置 | 无（独立管理员令牌 + IP 白名单） |

> 约定：成功返回 `{ ok: true, ... }`；失败返回 HTTP 4xx/5xx + `{ ok: false, code, message }`。客户端对网络错误一律静默降级，不阻塞游戏（与现有 `CloudService` 行为一致）。

---

## 3. 数据表（MySQL，Prisma 管理迁移）

| 表 | 主键 / 唯一键 | 关键字段 |
|---|---|---|
| `players` | `openid` | `clientUid`（首次绑定后不可变）、`name`、`banned`、`createdAt`、`updatedAt` |
| `saves` | `openid` | `revision`（乐观锁）、`deviceId`、`savedAt`、`summary`(JSON，服务端重算)、`data`(JSON，存档正文) |
| `save_backups` | `openid + revision` | 最近 3 个版本，其余定时清理 |
| `rank_entries` | `board + weekKey + openid` | `playerId`（openid 不可逆哈希，对外展示）、`name`、`score`、`at`；索引 `(board, weekKey, score desc, at asc)` |
| `mails_global` | `mailId` | `type`、`title`、`content`、`attachments`(JSON)、`createdAt`、`expireAt` |
| `mails_personal` | `mailId` | `openid`、同上字段、`pulled` |
| `orders`（P3） | `orderId` | `openid`、`productId`、`amountFen`、`status`(`CREATED/PAID/DELIVERED/REFUNDED/CLOSED`)、`transactionId`、`createdAt`、`paidAt`、`deliveredAt` |
| `config` | `key` | `payEnabled`（付费总开关）、`maintenance`、`rankLimit` 等 |
| `audit_logs` | 自增 | `openid`、`kind`、`detail`(JSON)、`createdAt` |

> `server/prisma/schema.prisma` 现有 `User / Profile / Battle / PayOrder / AuditLog` 需按上表重新设计迁移，旧的 `Battle`（战斗回放校验）本期不做。

---

## 4. 接口约定

### 4.1 `POST /v1/auth/login`
- 入参 `{ code }`；服务端调 `jscode2session` 得 `openid`，写/查 `players`，返回 `{ ok, token, expiresIn }`。
- **生产必须关闭 `ALLOW_DEV_LOGIN`**（现有 `auth.ts` 支持 `dev_` 伪 code，仅限本地联调）。
- JWT 有效期建议 7 天，客户端 401 时自动重新 `wx.login` 登录一次。

### 4.2 云存档
**`GET /v1/save`** → `{ ok, envelope: CloudSaveEnvelope | null, serverConfig }`（`serverConfig` 含只读开关如 `payEnabled`）。

**`PUT /v1/save`**，入参 `{ envelope, expectedRevision }`
- 校验：封禁；`clientUid` 绑定一致；请求体 ≤ 1MB；
- 事务内比较 `revision === expectedRevision`，成功 `revision + 1`，写 `saves` 与 `save_backups`，**`summary` 由服务端重算覆盖**；
- 版本不一致返回 `409 { ok:false, reason:'conflict', remote: 最新 envelope }`，对应客户端 `CloudPushResult.conflict`。

### 4.3 榜单
- **`POST /v1/rank/submit`** 入参 `{ board, name, weekKey }`：**忽略客户端分值**，服务端读 `saves.data` 重算战力/主线；`weekKey` 必须等于服务端当前周键（跨周瞬间容差 ±1）；昵称经微信内容安全（`security.msgSecCheck`，服务端用 `access_token` 调用）；同分保留首次时间，分值取本周最高。
- **`GET /v1/rank/top?board&weekKey&limit`**：`limit ≤ 100`，按 `score desc, at asc`，返回 `{ uid: playerId, name, score, at }`。
- **`GET /v1/rank/my?board&weekKey`**：`count(分数更高，或同分且更早) + 1`，未上榜返回 `null`。
- **周结算**：P1 沿用客户端领取（邮件 `rank_{board}_w{week}_{uid}` 幂等）；**P2 改服务端定时任务**：每周一 0:00（北京时间）为上一周前 100 名写 `mails_personal`，玩家不登录也能收到。

### 4.4 邮件（P2）
- `GET /v1/mail/pending?ackedGlobalIds=...`：返回未过期且不在已确认列表的全服邮件 + 本人未 `pulled` 的个人邮件；
- `POST /v1/mail/ack { mailIds }`：标记个人邮件 `pulled`；客户端 `PlayerStore.syncRemoteMails` 已按 `mailId` 去重。

### 4.5 支付（P3，随真实支付定稿）
- `POST /v1/pay/orders { productId }`：校验 `config.payEnabled`、**服务端商品价格表（不信客户端价格）**、每日限购；生成订单，返回虚拟支付所需签名参数；
- `POST /v1/pay/notify`：微信回调，**验签、金额与商品比对**，订单 `CREATED → PAID`，发货在**数据库事务**内完成并写 `mails_personal`（`DELIVERED`），保证只发一次；
- `GET /v1/pay/orders/paid`：返回已支付订单，客户端 `reconcileOrders` 据此补发。
- ⚠️ 真实支付需要**企业/个体工商户主体 + 版号 + 虚拟支付 2.0 进件 + 实名认证**，个人主体无法开通，见 `docs/LAUNCH_QUALIFICATIONS.md`。上线前 `config.payEnabled` 保持 `false`。

---

## 5. 安全与反作弊清单
1. 全站 HTTPS；Nginx 限制请求体大小，开启基础限频（按 IP + openid），JWT 密钥放环境变量。
2. 身份只认 `openid`；`clientUid` 首次绑定后不可变；客户端传来的分数、价格、`uid` 一律不信。
3. 榜单分值服务端重算；异常（跳变过大、超上限）写 `audit_logs` 并拒绝。
4. 存档上传校验体积、`revision`、封禁状态；覆盖前保留备份。
5. 支付价格、限购以服务端为准；回调验签；发货事务幂等。
6. 数据库、Redis **不对公网开放**，只监听内网/本机；服务器仅开放 80/443（和 SSH 限 IP）。
7. 昵称过微信内容安全；榜单对外只暴露 `playerId` 哈希，不暴露 openid。
8. 日志不记录存档全文、`AppSecret`、支付敏感字段；`admin` 接口独立令牌 + IP 白名单。
9. 定时备份 MySQL（每日 `mysqldump` 或云盘快照），备份文件异地保存；定期演练恢复。

---

## 6. 客户端改动清单（实现 P1 时一并做）
| 位置 | 改动 |
|---|---|
| `data/HttpProvider.ts`（新增） | 实现 `ICloudSaveProvider / IRankProvider / IMailProvider / IPaymentProvider`，基于 `wx.request`，统一超时（如 8s）、401 自动重登、网络错误静默降级 |
| `data/CloudService.ts` | 优先级：配置了 `API_BASE_URL` → `HttpProvider`；否则调试期 Mock；否则 `null` |
| `data/WxCloudProvider.ts` | 保留作为“云开发备选”，默认不启用；也可删除 |
| 榜单上报 | 不再依赖客户端 `score`（保留给本地节流） |
| 配置 | 新增 `API_BASE_URL`（按构建环境注入），为空时保持“云服务暂未开放”降级 |

---

## 7. 服务端工程结构建议（改造 `server/`）
```
server/
  src/
    main.ts app.module.ts config.ts
    auth/      login、JWT 守卫、code2session（沿用并改造）
    save/      存档
    rank/      榜单
    mail/      邮件
    pay/       支付（P3）
    admin/     运营接口
    common/    限频、审计、内容安全、周键与校验（复用 core/meta/RankSystem 等）
    store/     Prisma 与内存双实现（沿用，便于单测）
  prisma/schema.prisma
  test/        e2e（沿用 node --test，使用内存 store）
  Dockerfile docker-compose.yml   # 已有：MySQL + Redis + 服务
```
- 业务逻辑抽成纯函数，沿用 `node --test` 单测；数据库层用内存假实现，与 `MockCloudProvider` 同思路。

---

## 8. 分阶段落地计划
| 阶段 | 内容 | 触发条件 |
|---|---|---|
| P0 | 域名注册与 ICP 备案、HTTPS 证书、服务器环境（Docker、防火墙、备份）、配置小游戏后台“服务器域名”、提供 `AppID` / `AppSecret` | 你完成域名与备案（可与开发并行；备案期间用开发者工具关闭域名校验联调） |
| P1 | 改造 `server/`：`auth/save/rank`；客户端 `HttpProvider`；4.10 的 Mock 换成真实 | P0 的服务器能跑起来即可开始开发 |
| P2 | `mail`、`admin`、定时任务（周榜奖励、清理、备份）、内容安全 | P1 稳定后 |
| P3 | `pay`、订单表、虚拟支付回调 | 企业/个体户主体与支付资质具备后 |

---

## 9. 域名、备案与服务器要点（以官方与云厂商最新要求为准）
- 小游戏的 `request` 域名必须是 **HTTPS、已 ICP 备案、并在小游戏后台配置的合法域名**；备案前需要先有域名（可在云厂商注册）。
- 备案通常需要服务器在提供备案服务的云厂商处（国内机房），备案周期以管局审核为准（个人备案一般需要若干个工作日到数周，**具体周期以实际为准**）；备案期间**不能**解析到未备案服务器对外提供网站服务。
- 个人主体也可以使用自有服务器；是否影响小游戏审核以微信后台要求为准。
- 开发联调：微信开发者工具可勾选“不校验合法域名”，请求本地或内网地址；**体验版/正式版不可关闭校验**。
- 服务器建议：2 核 4G 起步即可承载 MySQL + Redis + NestJS 的小规模用户；系统盘做快照备份。

---

## 10. 待你确认的事项
1. **域名**：准备在哪家注册？服务器是否在国内机房（决定备案路径）？
2. **服务器配置**：系统（Linux 发行版）、规格、是否已装 Docker？现有的 `docker-compose.yml` 可直接用。
3. **小游戏 `AppID` / `AppSecret`**：是否已有？（`AppSecret` 只放服务器环境变量，不要发给我，也不要进仓库。）
4. **昵称审核**：已决定接入微信内容安全；周榜奖励已决定 P2 服务端统一发。
5. **管理员**：运营接口的管理员令牌与 IP 白名单（等服务器就绪后再定）。
