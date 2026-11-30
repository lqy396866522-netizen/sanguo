# 《主公别放箭》功能模块总览

> **文档定位**：一份“全局地图”——已做什么、代码在哪、模块之间怎么串、还差什么。进度的唯一真相源仍是 `docs/FEATURE_OVERVIEW.md`，单功能口径以 `docs/features/XX_*.md`（GDD）为准；本文只做**索引与横向梳理**，不替代它们。
> **整理日期**：2026-11-30（代码基线：`master`，`npm test` 167 项通过）。
> **核实说明**：文中文件路径、存档字段、红点路径、广告场景、首页入口均由当前仓库逐项核对；无法从代码直接证实的内容标注“待核实”。
> **范围说明**：本文只生成文档，不改任何代码。

---

## 1. 总览

**题材定位**：神话故事与历史人物混合的门客养成（仙神 / 妖灵 / 名将 / 奇谋四阵营 16 人），**非纯三国题材**。

**玩法循环**：主线推关（塔防 + 局内词条三选一）→ 掉资源 / 招贤抽卡 → 门客养成（升级 / 进阶 / 三魂升星 / 技能点）+ 城镇产出与科技 → 战力与策略提升 → 挑战更高关与天时。

**规模**：4 阵营 16 名门客、主线 50 关、20 波压力曲线与 20 种怪；`core/meta` 21 个系统文件、`core/configs` 23 个配置表、`view` 约 40 个界面文件；`docs/features` 30 份 GDD；`tests` 34 个测试文件。

| 里程碑 | 内容 | 状态 |
|---|---|---|
| M0 底座 | 存档与时间、货币与弹窗、红点 | ✅ 全部完成 |
| M1 养成闭环 | 门客、布阵、招贤、主线、结算、挂机、背包 | ✅ 全部完成 |
| M2 战斗深度 | 词条、集火与天时、HUD、新手引导、50 关曲线 | ✅ 全部完成 |
| M3 成长 | 城墙爵位、典故羁绊、图鉴、门客大师、主公技 | ✅ 全部完成 |
| M4 经营运营 | 4.1~4.8、4.10 已做；**4.9 活动框架未做** | 🟡 9/10 |
| M5 长线社交 | 专武、城墙机关、宝石、王国、好友、飞升 | ⬜ 全部未开发 |

**每个模块的统一字段**：定位 / 入口 / 逻辑（`core`）/ 配置 / 视图（`view`）/ 存档字段 / 测试 / GDD。路径均相对 `assets/scripts/`，测试相对仓库根目录。

---

## 2. 已完成模块清单

### 2.1 M0 底座

| # | 模块 | 逻辑 | 视图 | 存档字段 | 测试 | GDD |
|---|---|---|---|---|---|---|
| 01 | 存档版本迁移与时间校准 | `data/SaveMigrator.ts`、`data/LocalRepository.ts`、`data/PlayerStore.ts`、`core/TimeService.ts` | — | `version`、`uid`、`lastActiveAt`、`checksum` | `tests/save_and_time.test.mjs` | `01_save_and_time.md` |
| 02 | 统一货币体系与通用弹窗 | `core/ResourceManager.ts`、`core/ModalQueueCore.ts` | `view/ModalQueue.ts`、`view/UIKit.ts` | `resources`、`souls` | `tests/resource_and_modal.test.mjs` | `02_resource_and_ui_common.md` |
| 03 | 事件驱动树状红点 | `core/RedDotSystem.ts`、`core/RedDotRegistry.ts` | `view/RedDotView.ts` | —（运行时计算） | `tests/reddot_system.test.mjs` | `03_reddot_system.md` |

### 2.2 M1 养成闭环

| # | 模块 | 逻辑 / 配置 | 视图 | 存档字段 | 测试 | GDD |
|---|---|---|---|---|---|---|
| 04 | 门客列表与升级进阶 | `core/meta/GrowthSystem.ts`、`core/configs/HeroConfigs.ts` | `view/HeroTeamView.ts` | `heroes` | `tests/hero_growth.test.mjs` | `04_hero_list_and_upgrade.md` |
| 05 | 门客详情、三魂升星、技能点 | `core/meta/GrowthSystem.ts` | `view/HeroDetailView.ts`、`view/BatchStarPopup.ts` | `heroes`、`souls` | `tests/hero_star_and_detail.test.mjs` | `05_hero_detail_and_star.md` |
| 06 | 布阵、预设、阵容推荐 | `core/meta/FormationAdvisor.ts`、`core/meta/BondSystem.ts` | `view/FormationView.ts`、`view/LineupRecommendPopup.ts` | `lineups`、`team` | `tests/formation_presets.test.mjs` | `06_formation_presets.md` |
| 07 | 招贤（4 阵营池、保底、阵营商店） | `core/meta/GachaSystem.ts`、`core/configs/GachaConfigs.ts` | `view/GachaView.ts`、`view/GachaPopups.ts` | `gacha` | `tests/gacha_v1.test.mjs` | `07_gacha_system.md` |
| 08 | 主线页：章节、宝箱、引导任务条、扫荡 | `core/meta/StageManager.ts`、`core/configs/StageConfigs.ts`、`core/configs/GuideTaskConfigs.ts` | `view/HallView.ts`、`view/HallPopups.ts` | `stage`、`tasks` | `tests/main_stage_and_sweep.test.mjs` | `08_main_stage_and_sweep.md` |
| 09 | 战斗结算、星级、失败诊断、复活 | `core/battle/BattleDiagnosis.ts`、`core/meta/StageManager.ts`、`core/AdService.ts` | `view/BattleResultPopup.ts` | `stage` | `tests/battle_result_and_revive.test.mjs` | `09_battle_result_and_revive.md` |
| 10 | 挂机收益与巡城事件 | `core/meta/IdleSystem.ts`、`core/configs/IdleEventConfigs.ts` | `view/IdleRewardPopup.ts` | `idle`、`lastIdleClaimMs` | `tests/idle_and_events.test.mjs` | `10_idle_rewards_and_events.md` |
| 11 | 独立背包 | `core/meta/BagSystem.ts`、`core/configs/ItemConfigs.ts` | `view/BagView.ts` | `bag` | `tests/bag_system.test.mjs` | `11_bag_system.md` |

### 2.3 M2 战斗深度

| # | 模块 | 逻辑 / 配置 | 视图 | 存档字段 | 测试 | GDD |
|---|---|---|---|---|---|---|
| 12 | 局内词条三选一（刷新、锁定、全都要、自动选） | `core/battle/BattleWorld.ts`、`core/configs/TraitConfigs.ts` | `view/BattleView.ts` | `settings` | `tests/battle_perk_enhance.test.mjs` | `12_battle_perk_enhance.md` |
| 13 | 集火号令与 7 种天时 | `core/battle/BattleWorld.ts`、`core/configs/WeatherConfigs.ts` | `view/BattleView.ts` | — | `tests/battle_focus_and_weather.test.mjs` | `13_battle_focus_and_weather.md` |
| 14 | 战斗 HUD：战报、暂停、3/6 倍速、Boss 狂暴条 | `core/battle/BattleWorld.ts` | `view/BattleView.ts`、`view/BattleHudPopups.ts` | `settings` | `tests/battle_hud_and_speed.test.mjs` | `14_battle_hud_and_stats.md` |
| 15 | 新用户 3 分钟强引导 | `core/meta/NewbieGuideManager.ts`、`core/configs/NewbieGuideConfigs.ts` | `view/GuideOverlay.ts` | `tasks`（`guideStep`） | `tests/newbie_guide.test.mjs` | `15_newbie_guide.md` |
| 17 | 20 波压力峰与 50 关曲线、校准 | `core/battle/BattleWorld.ts`、`core/battle/BudgetCalc.ts`、`core/configs/MonsterConfigs.ts`、`core/configs/StageConfigs.ts` | `view/BattleView.ts` | — | `tests/battle_wave_v2.test.mjs`、`tests/battle_simulation.test.mjs` | `17_battle_wave_v2_and_50stages.md` |

### 2.4 M3 成长

| # | 模块 | 逻辑 / 配置 | 视图 | 存档字段 | 测试 | GDD |
|---|---|---|---|---|---|---|
| 16 | 城墙升级与 9 阶爵位 | `core/meta/GrowthSystem.ts`、`core/configs/NobilityConfigs.ts` | `view/WallView.ts` | `wall`、`wallLevel` | `tests/wall_and_nobility.test.mjs` | `16_wall_and_nobility.md` |
| 18 | 典故羁绊与收藏加成 | `core/meta/BondSystem.ts`、`core/configs/LoreBondConfigs.ts` | `view/LoreBondPopup.ts` | `loreCollectionClaimed` | `tests/lore_bonds_and_collection.test.mjs` | `18_lore_bonds_and_collection.md` |
| 19 | 英雄与敌人图鉴 | `core/meta/CodexSystem.ts`、`core/configs/CodexConfigs.ts` | `view/CodexPopup.ts` | `codex` | `tests/codex_system.test.mjs` | `19_codex_hero_and_enemy.md` |
| 20 | 门客大师（总等级/总星级/总进阶三线） | `core/meta/HeroMasterSystem.ts`、`core/configs/HeroMasterConfigs.ts` | `view/HeroMasterPopup.ts` | `heroMasterClaimed` | `tests/hero_master.test.mjs` | `20_hero_master.md` |
| 21 | 主公技（5 个）与军令 | `core/battle/BattleWorld.ts`、`core/configs/LordSkillConfigs.ts` | `view/LordSkillPopup.ts` | `lordSkills` | `tests/lord_skills.test.mjs` | `21_lord_skills_and_command.md` |

### 2.5 M4 经营与运营（4.9 除外）

| 编号 | 模块 | 逻辑 / 配置 | 视图 | 存档字段 | 测试 | GDD |
|---|---|---|---|---|---|---|
| 4.1 | 城镇 9 建筑、建造队列与加速 | `core/meta/TownSystem.ts`、`core/configs/TownConfigs.ts` | `view/TownView.ts`、`view/TownBuildingPopup.ts` | `town` | `tests/town_system.test.mjs` | `22_town_system.md` |
| 4.2 | 书院研究（10 项即时研究） | `core/meta/ResearchSystem.ts`、`core/configs/ResearchConfigs.ts` | `view/ResearchPopup.ts` | `research` | `tests/academy_research.test.mjs` | `27_academy_research.md` |
| 4.3 | 兵营与守城兵（开局转城墙护盾） | `core/meta/BarracksSystem.ts`、`core/configs/BarracksConfigs.ts` | `view/BarracksPopup.ts` | `barracks` | `tests/barracks.test.mjs` | `28_barracks.md` |
| 4.4 | 日常任务、活跃度宝箱、7/30 日签到 | `core/meta/DailySystem.ts`、`core/configs/DailyTaskConfigs.ts` | `view/DailyTaskPopup.ts`、`view/SigninPopup.ts` | `daily`、`signin` | `tests/daily_and_signin.test.mjs` | `23_daily_and_signin.md` |
| 4.5 | 邮件（系统/排行/活动/补偿，30 天到期转背包） | `core/meta/MailSystem.ts` | `view/MailPopup.ts` | `mails` | `tests/mail_system.test.mjs` | `24_mail_system.md` |
| 4.6 | 集市商店（6 格、刷新、折扣货架） | `core/meta/MarketSystem.ts`、`core/configs/MarketConfigs.ts` | `view/MarketPopup.ts` | `market` | `tests/market_shop.test.mjs` | `25_market_shop.md` |
| 4.7 | 商城、月卡、首充、VIP、触发礼包、广告领元宝（Mock 支付） | `core/meta/ShopSystem.ts`、`core/configs/ShopConfigs.ts`、`data/MockPaymentProvider.ts`、`data/PaymentService.ts` | `view/ShopPopup.ts` | `shop`、`profile.vip` | `tests/shop_and_payment.test.mjs` | `29_shop_and_payment.md` |
| 4.8 | 战令「新官上任」（30 天赛季、双轨） | `core/meta/BattlePassSystem.ts`、`core/configs/BattlePassConfigs.ts` | `view/BattlePassPopup.ts` | `pass` | `tests/battle_pass.test.mjs` | `30_battle_pass.md` |
| 4.10 | 云存档与排行榜（接口层 + Mock） | `core/meta/CloudSyncSystem.ts`、`core/meta/RankSystem.ts`、`data/CloudService.ts`、`data/MockCloudProvider.ts`、`data/WxCloudProvider.ts` | `view/RankPopup.ts`、`view/CloudSyncPopup.ts` | `cloud` | `tests/cloud_save_and_rank.test.mjs` | `26_cloud_save_and_rank.md` |

### 2.6 非功能性支撑

| 模块 | 位置 | 说明 |
|---|---|---|
| 运行时异常诊断 | `core/RuntimeDiagnostics.ts`、`GameApp.ts`（`bindDiagnostics`）；`tests/runtime_diagnostics.test.mjs` | 全局异常、Promise 拒收、WebGL 上下文丢失、操作轨迹与 JS 堆快照 |
| GM 调试面板 | `core/meta/DebugHelper.ts`、`view/DebugPanelPopup.ts`；`tests/debug_helper.test.mjs` | `ENABLE_GM_DEBUG_PANEL` 开关；调试期 Mock 云/支付提供者也以它为判断 |
| 美术与音频加载 | `view/ArtAssetManager.ts`、`view/AudioManager.ts` | 并发限流、去重、缺图拦截、按关卡预加载 |
| 动效组件库 | `fx/*`（`ButtonFX`、`ConfettiLayer`、`FloatText`、`ShineSweep`…，见 `fx/动效清单.md`） | 通用动效，不含业务 |
| 数值校准工具 | `tools/sim_v2_balance.mjs`、`tools/sim_battle_v2_calibrate.mjs`、`tools/calibrated_power_50.json` | 离线战斗模拟与推荐战力 |
| 自动出图工具 | `tools/art/` | `batch_gpt_ge.mjs` 等，规范见 `.cursorrules` |
| 核心单元测试 | `tests/core_systems.test.mjs` | 基础系统综合用例 |

---

## 3. 横切机制（模块之间怎么串）

### 3.1 存档
- 统一结构 `PlayerSaveData`（`core/types.ts`）。**新模块一律用可选字段 + 懒创建**（`ensureXxxSave`），旧档无需改 `SaveMigrator`。
- 当前顶层可选字段：`profile` `resources` `souls` `lineups` `stage` `gacha` `idle` `wall` `tasks` `bag` `settings` `daily` `loreCollectionClaimed` `codex` `heroMasterClaimed` `lordSkills` `town` `signin` `mails` `market` `cloud` `research` `barracks` `shop` `pass`。
- 落盘：`PlayerStore.persist(immediate)`——普通操作 500ms 防抖，抽卡/结算/领奖/购买走立即落盘；切后台强制落盘。
- 云同步变更哈希（`CloudSyncSystem.calcSaveHash`）排除 `cloud`、`lastActiveAt`、`lastLoginAt`、`updatedAt`。

### 3.2 时间
- 北京时间 `dayKey = ⌊(ts + 8h) / 24h⌋`（`TimeService.getBeijingDayKey`）；周键 `getRankWeekKey`（周一 0 点，`core/meta/RankSystem.ts`）；战令赛季键 `⌊dayKey / 30⌋`。
- 回退保护：各系统只在 `today > 存档 dayKey` 时重置；`TimeService.isTimeRollback` 用于离线收益。
- 跨天钩子：`PlayerStore.checkTimeAndDailyReset` + `onDailyReset` 监听器；集市、商城、战令采用“懒滚动”（访问时按 `dayKey` 判断）。

### 3.3 经济（资源与来源/消耗口）
| 资源 | 主要来源 | 主要消耗 |
|---|---|---|
| 铜钱 `coin` | 主线、挂机、钱庄、日常、战令、元宝兑换 | 门客升级、城镇升级、书院、兵营、集市 |
| 粮草 `food` | 挂机、粮仓、日常、战令 | 门客升级、造刀盾兵 |
| 木材 `wood` / 玄铁 `iron` | 伐木场、铁矿、集市 | 城镇升级、书院、兵营 |
| 元宝 `gem` | 首通、签到、日常、广告、战令、充值（开关开启） | 抽卡、集市刷新、元宝兑换、加速、买战令级 |
| 招贤令 / 招贤印 | 日常、战令、VIP、榜单奖励 | 招贤 / 阵营商店 |
| 将符 `tier_token` | 主线、挂机、集市、战令 | 门客进阶 |
| 魂（`soul_*`、`faction_soul_*`、`any_soul`） | 招贤、挂机、集市 | 升星、合成 |
| 加速令 / 扫荡令 | 日常、首充、战令、兑换 | 城镇加速 / 三星扫荡 |
| 军令（局内） | 战斗内自然恢复与击杀 | 主公技 |

### 3.4 埋点与任务
- **统一埋点** `PlayerStore.recordDailyMetric(metricKey, delta)`，现有键：`battle_or_sweep`、`collect_resource`、`gacha_pull`、`hero_upgrade`、`share_or_ad`、`tier_or_star`、`wall_or_lord`（登录由各系统在每日首次滚动时自动记）。
- 已挂接：日常任务（4.4）、战令任务（4.8）。**活动框架应复用这一入口，不要另起埋点。**

### 3.5 发奖通道
- 直接发放：`ResourceManager.add`（含 `souls`、`resources`）。
- 兜底/补发：邮件系统 `deliverMailToSave`，`mailId` 幂等去重（已用于排行奖励、战令赛季补发、`compensate`）。
- 邮件类型：`system`、`rank`、`activity`、`compensate`。

### 3.6 红点
- 注册表 `core/RedDotRegistry.ts`，叶子路径：
  - `tab.stage.{chest, idle_full, sweep_ready, guide_task}`、`tab.hero.{lineup_empty, deployed_upgrade, deployed_tier, any_star, any_new, codex, lore_bond, master}`、`tab.gacha.{free, token, level_reward, milestone}`、`tab.wall.{upgrade, nobility, salary}`、`tab.town.{collect, research}`；
  - `hall.{daily, signin, mail, market, shop, pass}`、`entry.bag`。
- 约定：读取类叶子必须**只读**（不修改存档），避免 `persist → 红点重算 → persist` 回路。

### 3.7 付费与广告
- **付费总开关** `PAY_ENABLED`（`core/configs/ShopConfigs.ts`，默认 `false`）；关闭时付费商品与战令进阶轨完全隐藏，下单被拒，已有订单补发与已有 VIP 权益照常。
- 支付抽象 `IPaymentProvider`（`core/types.ts`）：调试期 `MockPaymentProvider`，否则 `null`。真实支付待企业/个体户资质，见 `docs/LAUNCH_QUALIFICATIONS.md`。
- 广告 `core/AdService.ts`，场景与日限：`battle_revive`（每局 1 次）、`battle_double`（5）、`daily_share`（1）、`idle_fast`（3）、`perk_refresh`、`perk_take_all`（均按局限制）、`shop_ad_gem`（3）。广告完整观看才发奖；失败/中途关闭不发奖、不扣次数。广告位 ID 目前是占位 `adunit_${scene}`。

### 3.7a 后端与云
- 已拍板**自有服务器**（`docs/BACKEND_API_DESIGN.md`，HTTPS 接口版，尚未实现；当前**没有域名**）。
- 客户端 Provider 现状：`data/CloudService.ts`（微信云可用 → `WxCloudProvider`；调试期 → `MockCloudProvider` 含示例榜单；否则 `null`）。**待办**：新增 `HttpProvider` 并取代 `WxCloudProvider`。
- 仓库 `server/`（NestJS + Prisma + Redis）仍引用已不存在的模块，需按设计文档改造。

### 3.8 入口地图
| 位置 | 内容 |
|---|---|
| 底部 5 Tab | 城镇 / 主线（默认首页）/ 门客 / 招贤 / 城墙 |
| 首页左侧活动列 | 商城、每日首充（仅付费开关开启）、战令、限时冲刺（占位）、赛季活动（占位）、观影宝藏（占位）；底部有“收起/活动”折叠按钮 |
| 首页右侧功能列 | 日常、签到、集市、邮件、排行 |
| 首页右下 | 背包、布阵 |
| 城镇建筑「前往功能」 | 招贤馆→招贤 Tab、书院→书院研究、兵营→守城兵营、集市→集市 |
| 排行弹窗内 | 云存档 |

---

## 4. 待开发模块

### 4.1 M4-4.9 活动框架

> **进展更新**：4.9-① 活动框架核心 + 新人七日已完成（`ActivityConfigs/ActivitySystem/ActivityPopup`，`save.activity`，`hall.activity`，`tests/activity_framework.test.mjs`，GDD `31_activity_framework_and_newbie7.md`）。下文“现状/框架草案”为立项时的记录，剩余待做：观影宝藏、限时冲刺、微信留存福利。

**现状（已核实）**
- 总览一行：“活动框架（精选 5 类）：新人七日、限时冲刺、赛季活动、限时 UP/疯狂十连、观影宝藏、微信留存福利”，依赖 4.4。**列了 6 项却写“5 类”，需你定范围。**
- 首页左侧已有 3 个占位按钮：`限时冲刺`、`赛季活动`、`观影宝藏`（点击只弹“即将开放”，图标 `act_rush` / `act_season` / `act_ad_treasure` 已有）。
- 已被其他功能实现、不应在 4.9 重复：每日首充（4.7）、7/30 日签到（4.4）、战令（4.8，30 天赛季）。
- 没有任何通用的“活动”数据结构：无 `save.activity`、无活动配置表、无活动红点。

**建议的通用框架（草案，供你评审，尚未开发）**
- **配置驱动**：`ActivityConfigs`——活动 ID、类型、时间窗（绝对时间 / “创角第 N 天起 M 天”）、任务表（`metricKey` + 目标 + 积分）、里程碑奖励、入口按钮、到期处理。
- **纯 TS 逻辑** `ActivitySystem`：时间窗判定（北京时间 + 回退保护）、任务记分、里程碑领取、到期未领奖励转邮件（复用 `deliverMailToSave`，`mailId` 幂等）。
- **埋点复用** `recordDailyMetric`（与战令同一入口）。
- **存档** `save.activity`（懒创建，按活动 ID 分桶）；**红点** `hall.activity.*`；**入口**复用首页左侧活动列，替换占位按钮。
- **运营开关**：为每个活动留 `enabled` 配置，便于上线/下线（后端接入后可由服务端下发，本期本地配置）。

**建议拆分（每项一份 GDD、一次提交）**
| 序 | 子活动 | 核心内容 | 依赖 | 改动面 | 个人主体可用 | 风险 / 待拍板 |
|---|---|---|---|---|---|---|
| ① | 活动框架核心 + **新人七日** | 创角后 7 天逐日解锁任务 + 进度宝箱 | 4.4、邮件 | 新增活动系统与存档；首页按钮 | ✅ | 与 7 日签到的差异（签到是登录奖励，七日是任务） |
| ② | **观影宝藏** | 看广告累计点亮宝箱节点 | ① | 复用 `AdService`（新增场景） | ✅（正好契合广告变现路线） | 广告日限与奖励数值，防刷 |
| ③ | **限时冲刺** | 3~5 天窗口内累计目标里程碑 | ① | 配置 + 复用埋点 | ✅ | 窗口排期方式（固定日历 / 创角相对） |
| ④ | **赛季活动** | 赛季主题积分换奖 | ① | 与 4.8 战令定位易重叠 | ✅ | **需你定与战令的差异化**，否则建议并入战令 |
| ⑤ | **限时 UP / 疯狂十连** | UP 池概率提升；十连折扣/必出 | ① | **改招贤池，影响数值**，是最重的一项 | ✅（元宝为游戏内货币，不涉及真钱） | 概率口径、保底叠加、合规披露概率 |
| ⑥ | **微信留存福利** | 添加到我的小程序/订阅消息/桌面等奖励 | ① | 依赖微信接口与审核 | 视接口权限（待核实） | 接口可用性与审核要求不确定，放最后 |

### 4.2 M5 长线与社交（均未开发）
| 编号 | 功能 | 优先级 | 核心内容 | 依赖/改动面（建议） |
|---|---|---|---|---|
| 5.1 | 专武系统 | P2 | ★3 解锁，Lv.1~5 强化，Lv.3/5 改变技能机制 | 改 `BattleWorld` 技能结算；新增配置与存档 |
| 5.2 | 城墙机关 | P2 | 城墙 Lv.5 解锁，滚木/火油罐/弩车/拒马，每局有限次自动触发 | 改 `BattleWorld` 战斗循环；与 4.3 护盾联动 |
| 5.3 | 宝石系统 | P2 | 2-5 解锁，4 槽位镶嵌与 3 合 1 | 影响战力口径（`calcTeamPower`）与数值 |
| 5.4 | 王国聚合玩法 | P2 | 无尽守城、试炼副本、竞技场/巅峰对决 | 大量新玩法；竞技类依赖后端 |
| 5.5 | 好友、城镇彩蛋与共鸣 | P2 | 好友互赠/助战、钓鱼/黑猫/货郎、板凳共鸣槽 | 依赖后端与开放数据域 |
| 5.6 | 飞升（★10 解锁）与世界 | P3 | 仅预留数据结构接口，本期不开发 | 仅预留 |

---

## 5. 已发现的文档漂移与技术债（只记录，不在本阶段修）

### 5.1 文档漂移
> **已修正**（`docs(overview)` 提交）：追踪表 08~15 状态与 hash、4.9 范围、4.10 后端口径、失效链接。以下保留为历史记录。

- `docs/FEATURE_OVERVIEW.md` 第 4 节「提交与验收追踪表」：08~15 号仍写“待开发”；M3/M4 缺 commit hash。
- 总览 4.9 “精选 5 类”与列出的 6 项不一致。
- 总览 4.10 仍写“`wx.cloud` 骨架”，而后端已改为自有服务器（HTTP Provider 待做）。
- 总览内文件链接混用 `h:/sanguo_tafang/` 与 `e:/sanguo/sanguo/`（前者已失效）。
- 规范文件实际在 `.cursorrules` 与 `.agents/rules/single_feature_workflow.md`（仓库里不存在名为 `.rules` 的文件）。

### 5.2 技术债
| 项 | 说明 |
|---|---|
| 无 `tsc` | 本机没有 `node_modules/.bin/tsc`，类型检查只做了语法解析；界面代码依赖 `cc` 引擎，只能在 Cocos Creator 内确认无编译报错。曾因此漏过一个变量声明顺序错误（已修）。 |
| 偶发失败用例 | `M1-06 T-03`（一键最强阵容）含 `<200ms` 耗时断言，机器负载高时偶发失败。 |
| `server/` 过时 | 引用不存在的 `PlayerDataManager`、`phase2Configs`；需按 `BACKEND_API_DESIGN.md` 改造。 |
| `WxCloudProvider` | 将被 `HttpProvider` 取代，可保留为备选或删除。 |
| 缺图 | 战令入口 `act_battle_pass` 等没有美术，使用缺图兜底徽章。 |
| 合规未做 | 实名认证与未成年人保护未实现；**打开付费开关前必须补齐**。 |
| 广告位占位 | `adunit_${scene}` 需换成流量主后台的真实广告位 ID。 |
| 预览内存暴涨 | Cocos 预览偶发 GPU 内存暴涨，A/B 构建验证后与代码版本无关，重启 Cocos 可恢复（原因待查）。 |
| 工作区杂项 | 仓库根有未跟踪的 `sanguo/` 副本目录与 `tools/art/__pycache__/`，应清理或加入 `.gitignore`。 |

### 5.3 建议
- 单独做一次 `docs(overview)` 提交修正总览表（需你同意）。
- 4.9 之前先确定“赛季活动”与战令的关系，避免重复建设。

---

## 6. 开发流程（现行规范）
每个功能严格“一文档一功能、一次提交”：
1. 先写/更新 GDD（5 大章节，控件逐项拆解）；第 5 节有待拍板项先问老板；
2. 开发 → 三轮自测：类型检查（现为语法解析）、`npm test` 全通过、GDD 边界清单；
3. 回填 GDD 与 `FEATURE_OVERVIEW.md` → `git status` 确认只含本功能 → `feat(mX-XX): …` → `git push origin master`；
4. Cocos 生成的 `.meta` 另提 `chore(meta)`；文档类单独 `docs(...)`。
