# 《主公别放箭》功能总览与开发进度文档（M0 ~ M5）

> **文档定位**：全项目唯一的功能清单与进度真相源（Single Source of Truth）。
> **基准口径**：全面采纳《功能开发文档 V1》资源与养成体系，结合当前已落盘并推送基线（`adc70c4`）的 **MVP V2** 代码库做精确盘点。
> **执行铁律**：每次仅开发 1 份 `docs/features/XX_*.md` 文档对应的功能 → 通过 3 轮自测门禁 → 更新本文档进度 → 独立 `git commit` 并 `git push origin master`（见 [.agents/rules/single_feature_workflow.md](file:///e:/sanguo/sanguo/.agents/rules/single_feature_workflow.md)）。

---

## 1. 全局设计原则与拍板口径

| 维度 | 拍板口径 |
|---|---|
| **核心循环** | `主线推关（塔防+肉鸽词条） → 掉资源/招贤抽卡 → 门客养成（升级/进阶/三魂升星/技能点分配）+ 城镇产出 → 战力与策略提升 → 挑战更高关与天时` |
| **底部导航（保留 5 Tab）** | `城镇`（1-3解锁） / `主线`（默认首页） / `门客` / `招贤` / `城墙`（1-2解锁，合并城主爵位与主公技）；`王国 / 世界` 放 P2 主线功能区，不占底部 Tab。 |
| **货币与养成资源** | 统一升级为 V1 体系：`铜钱 coin`、`粮草 food`、`木材 wood`、`玄铁 iron`、`元宝 gem`、`招贤令 recruit_token`、`将符 tier_token`、`英雄魂 soul_{id}`、`阵营魂 faction_soul_{f}`、`万能魂 any_soul`、`招贤印 recruit_seal`、`加速令 speed_token`、`扫荡令 sweep_token`、`军令 command`（局内）。 |
| **经济与体力口径** | **不设体力**（靠 4~5 分钟单局节奏 + 扫荡令控制）；主线首通元宝由 MVP 的 500 调整为 **150~200**，防前期抽卡资源溢出；英雄不设血量，用 **守护（GUARD）** 折算城墙血量。 |
| **技术与合规口径** | P0 先本地存档（带版本号迁移与防时间回退），P1 接微信云开发；付费功能统一挂总开关，可一键关闭过审。 |
| **全局数字格式** | `< 10000` 原样；`10000 ~ 99999999` 保留 2 位小数 `x.xx万`；`≥ 1 亿` 显示 `x.xx亿`；战力、货币、飘字统一函数。 |

> 【⚠️ 需求预警 / 优化建议 · 全局经济与 MVP 迁移】
> 1. **旧存档字段冲突**：当前 MVP V2 存档（`PlayerStore.ts`）使用的是 `gold / ingot / expPill / promoteStone / shards`，而 V1 切换为 `coin / gem / food / tier_token / souls`。**建议在 01 号任务（存档迁移）中一次性写好 `v1 → v2` 自动映射迁移函数**（如 `gold→coin`、`expPill→food`、`promoteStone→tier_token`、`shards→soul_{id}`），避免测试账号清档报错。
> 2. **首通元宝下调后的新手 60 抽补偿**：首通元宝从 500 降到 150~200 后，20 关首通元宝从 10,000 降至约 3,500（约 23 抽）。为达成 V1「前 7 天免费 60 抽」的留存目标，必须在 **08（章节宝箱/引导任务条）+ 07（累计招募里程碑）+ M4（日常/签到）** 中补足 35~40 张招贤令，避免前期抽卡断档。
> 3. **九尾妲己初值偏高**：`tools/sim_v2_balance.mjs` 实测九尾妲己（定位增伤辅助）因全屏大招 850% 占比达 38.8%，建议在 M2 调参时将其大招倍率回调至 `3.0~3.5`，把输出空间还给主 C。

---

## 2. 全量功能盘点与进度总览（M0 ~ M5）

**状态图例**：
- `✅ 已开发`：MVP V2 已有完整实现并通过验证，可直接复用
- `🔧 需改造`：MVP V2 有雏形，需按 V1 单功能文档改造升级
- `🆕 未开发`：尚未实现，需按单功能文档从零开发
- `🟢 已验收推送`：按新 Rules 完成开发、3 轮自测并独立 commit + push

### 2.1 已在 MVP V2 完成的底层基石（可直接复用，不重复造轮子）

| 模块 | 现有代码位置 | 状态 | 说明 |
|---|---|---|---|
| V2 16 英雄配置与射程 | [HeroConfigs.ts](file:///e:/sanguo/sanguo/assets/scripts/core/configs/HeroConfigs.ts) | ✅ 已开发 | 4 阵营 16 英雄、8 种定位、6 档射程、16 个专属被动天赋定义 |
| V2 4 乘区 + 9 状态 + 4 反应 + 16 被动 | [BattleWorld.ts](file:///e:/sanguo/sanguo/assets/scripts/core/battle/BattleWorld.ts) | ✅ 已开发 | 加攻区/易伤取最高/暴击上限75%/终伤区、Boss免眩晕、毒爆/冰火碎裂/碎冰/天威易伤 |
| V2 48+5 局内词条配置 | [TraitConfigs.ts](file:///e:/sanguo/sanguo/assets/scripts/core/configs/TraitConfigs.ts) | ✅ 已开发 | 16 英雄×3 级专属词条 + 5 通用词条 |
| V2 4 阵营 2/3/4 羁绊计算 | [BondSystem.ts](file:///e:/sanguo/sanguo/assets/scripts/core/meta/BondSystem.ts) | ✅ 已开发 | 仙神/妖灵/名将/奇谋 2/3/4 人独立羁绊 |
| V2 战斗表现、手自动大招与长按射程 | [BattleView.ts](file:///e:/sanguo/sanguo/assets/scripts/view/BattleView.ts) | ✅ 已开发 | 手自动大招切换、长按看射程圆弧、三段式施法归属、16 套大招 Additive 发光、9 状态图标 |
| 无渲染战斗数值模拟脚本 | [sim_v2_balance.mjs](file:///e:/sanguo/sanguo/tools/sim_v2_balance.mjs) | ✅ 已开发 | 可直接输出各英雄伤害占比与反应触发次数 |
| 极简 Q 版首页与战斗全套美术资产 | `assets/resources/art/` & `assets/bundles/art_battle/` | ✅ 已开发 | 首页 43 张 + 战场背景/城墙/16 英雄/6 敌怪/16 VFX/9 状态全量落盘 |

---

### 2.2 P0 闭环开发队列（M0 + M1 + M2，共 15 份独立单功能文档）

#### M0 基础设施（底座，优先级最高）

| 序号 | 功能名称 | 单功能开发文档 | 当前状态 | 依赖 | 预计 Commit Scope |
|---|---|---|---|---|---|
| 01 | 存档版本迁移与时间校准服务 | [01_save_and_time.md](file:///e:/sanguo/sanguo/docs/features/01_save_and_time.md) | 🟢 已验收推送 | 无 | `feat(m0-01)` |
| 02 | 统一货币体系与通用交互/弹窗队列 | [02_resource_and_ui_common.md](file:///e:/sanguo/sanguo/docs/features/02_resource_and_ui_common.md) | 🟢 已验收推送 | 01 | `feat(m0-02)` |
| 03 | 事件驱动树状红点系统 | [03_reddot_system.md](file:///e:/sanguo/sanguo/docs/features/03_reddot_system.md) | 🟢 已验收推送 | 02 | `feat(m0-03)` |

#### M1 养成闭环（核心循环：打 → 掉 → 抽 → 养 → 再打）

| 序号 | 功能名称 | 单功能开发文档 | 当前状态 | 依赖 | 预计 Commit Scope |
|---|---|---|---|---|---|
| 04 | 门客列表双视图与升级/进阶系统 | [04_hero_list_and_upgrade.md](file:///e:/sanguo/sanguo/docs/features/04_hero_list_and_upgrade.md) | 🟢 已验收推送 | 02, 03 | `feat(m1-04)` |
| 05 | 门客详情、三魂升星、技能点分配与批量升星 | [05_hero_detail_and_star.md](file:///e:/sanguo/sanguo/docs/features/05_hero_detail_and_star.md) | 🟢 已验收推送 | 04 | `feat(m1-05)` |
| 06 | 布阵、拖拽换位、预设方案与阵容推荐 | [06_formation_presets.md](file:///e:/sanguo/sanguo/docs/features/06_formation_presets.md) | 🟢 已验收推送 | 04 | `feat(m1-06)` |
| 07 | 招贤系统（4 阵营池/天命定向/招贤印商店/魂合成） | [07_gacha_system.md](file:///e:/sanguo/sanguo/docs/features/07_gacha_system.md) | 🟢 已验收推送 | 02, 03, 05 | `feat(m1-07)` |
| 08 | 主线页改造（章节进度/宝箱/引导任务条/战前检查/扫荡） | [08_main_stage_and_sweep.md](file:///e:/sanguo/sanguo/docs/features/08_main_stage_and_sweep.md) | 🟢 已验收推送 | 06 | `feat(m1-08)` |
| 09 | 战斗结算、星级评价、失败诊断与广告复活 | [09_battle_result_and_revive.md](file:///e:/sanguo/sanguo/docs/features/09_battle_result_and_revive.md) | 🟢 已验收推送 | 08 | `feat(m1-09)` |
| 10 | 挂机收益、快速挂机与巡城典故事件 | [10_idle_rewards_and_events.md](file:///e:/sanguo/sanguo/docs/features/10_idle_rewards_and_events.md) | 🟢 已验收推送 | 01, 02, 08 | `feat(m1-10)` |
| 11 | 独立背包系统（分类/批量使用/魂合成） | [11_bag_system.md](file:///e:/sanguo/sanguo/docs/features/11_bag_system.md) | 🟢 已验收推送 | 02, 05 | `feat(m1-11)` |

#### M2 战斗深度与闭环收尾

| 序号 | 功能名称 | 单功能开发文档 | 当前状态 | 依赖 | 预计 Commit Scope |
|---|---|---|---|---|---|
| 12 | 局内词条三选一增强（推荐/刷新/锁定/全都要/自动配置） | [12_battle_perk_enhance.md](file:///e:/sanguo/sanguo/docs/features/12_battle_perk_enhance.md) | 🟢 已验收推送 | 02 | `feat(m2-12)` |
| 13 | 集火号令与 7 种天时环境系统 | [13_battle_focus_and_weather.md](file:///e:/sanguo/sanguo/docs/features/13_battle_focus_and_weather.md) | 🟢 已验收推送 | 08 | `feat(m2-13)` |
| 14 | 战斗 HUD 补全（详细战报/暂停菜单/x3 解锁/Boss 狂暴条） | [14_battle_hud_and_stats.md](file:///e:/sanguo/sanguo/docs/features/14_battle_hud_and_stats.md) | 🟢 已验收推送 | 02 | `feat(m2-14)` |
| 15 | 新用户 3 分钟核心闭环强引导 | [15_newbie_guide.md](file:///e:/sanguo/sanguo/docs/features/15_newbie_guide.md) | 🟢 已验收推送 | 04~14 | `feat(m2-15)` |

---

### 2.3 P1 / P2 后续里程碑排期（进入对应阶段前再逐一拆单功能文档）

#### M3 成长系统（P1 上）

| 编号 | 功能 | 核心内容 | 状态 | 依赖 |
|---|---|---|---|---|
| 3.1 | 典故羁绊 + 收藏加成 | 6 套典故羁绊（大闹天宫/封神三杰/西游妖魔/战神三杰/巾帼风华/智囊团）+ 永久收藏加成（[18_lore_bonds_and_collection.md](file:///e:/sanguo/sanguo/docs/features/18_lore_bonds_and_collection.md)） | 🟢 已验收推送 | 06 |
| 3.2 | 英雄与敌人图鉴 | 首次获得领奖、4/8/12/16 收集里程碑、阵营收集加成、塔防刚需「敌人弱点图鉴」（[19_codex_hero_and_enemy.md](file:///e:/sanguo/sanguo/docs/features/19_codex_hero_and_enemy.md)） | 🟢 已验收推送 | 04, 09 |
| 3.3 | 门客大师（三线） | 总等级 / 总星级 / 总进阶三条永久属性与里程碑奖励（[20_hero_master.md](file:///e:/sanguo/sanguo/docs/features/20_hero_master.md)） | 🟢 已验收推送 | 04, 05 |
| 3.4 | 城墙升级与爵位 | 城墙血量公式对齐（基础+英雄守护+爵位加成）、9 阶爵位晋升与每日俸禄、独立 `WallView` 缓存页签（[16_wall_and_nobility.md](file:///e:/sanguo/sanguo/docs/features/16_wall_and_nobility.md)） | 🟢 已验收推送 | 02, 08 |
| 3.5 | 主公技与军令系统 | 5 个主公技（擂鼓/集火强化/坚壁/天雷/招魂幡）、战斗内军令条与 3 技能槽（[21_lord_skills_and_command.md](file:///e:/sanguo/sanguo/docs/features/21_lord_skills_and_command.md)） | 🟢 已验收推送 | 13, 3.4 |

#### M4 经营与运营（P1 下）

| 编号 | 功能 | 核心内容 | 状态 | 依赖 |
|---|---|---|---|---|
| 4.1 | 城镇框架（9 建筑） | 府邸/书院/招贤馆/集市/伐木场/铁矿/钱庄/粮仓/兵营、气泡收取、队列与加速（[22_town_system.md](file:///e:/sanguo/sanguo/docs/features/22_town_system.md)） | 🟢 已验收推送 | 01, 02, 3.4 |
| 4.2 | 书院研究（10 项） | 兵法（博览兵书/去芜存菁/军令如山/号令三军/运筹帷幄）/ 天时（观星/趋吉避凶，被动增减益）/ 经济（勤耕/广积/节流）；即时研究、按书院等级解锁（[27_academy_research.md](file:///e:/sanguo/sanguo/docs/features/27_academy_research.md)） | 🟢 已验收推送 | 4.1, 12, 13 |
| 4.3 | 兵营与守城兵 | 刀盾/弓弩/重甲即时造兵、战前携带、开局转城墙护盾（封顶 30%）、胜利返还 50%、失败全损（[28_barracks.md](file:///e:/sanguo/sanguo/docs/features/28_barracks.md)） | 🟢 已验收推送 | 4.1, 08 |
| 4.4 | 日常任务与签到 | 每日 0:00 重置、活跃度宝箱、7/30 日签到（[23_daily_and_signin.md](file:///e:/sanguo/sanguo/docs/features/23_daily_and_signin.md)） | 🟢 已验收推送 | 01, 03 |
| 4.5 | 邮件系统 | 系统/奖励邮件、一键领取、一键已读、30 天到期附件自动转背包（[24_mail_system.md](file:///e:/sanguo/sanguo/docs/features/24_mail_system.md)） | 🟢 已验收推送 | 01, 11 |
| 4.6 | 集市商店 | 每日 6 格货架（铜钱/元宝定价、每格限购）、免费 1 次 + 元宝 5 次刷新（20/40/60/80/100）、集市 Lv.3/Lv.6 解锁 8/7 折货架、元宝商品二次确认、跨天重置（[25_market_shop.md](file:///e:/sanguo/sanguo/docs/features/25_market_shop.md)） | 🟢 已验收推送 | 02, 03 |
| 4.7 | 商城、首充、月卡与 VIP | 元宝档（首次赠送）、月卡、每日首充、VIP0~10、限时触发礼包、看广告领元宝、元宝兑换道具；支付走 `IPaymentProvider`（仅 Mock），付费总开关默认关闭，个人主体可用免费项（[29_shop_and_payment.md](file:///e:/sanguo/sanguo/docs/features/29_shop_and_payment.md)） | 🟢 已验收推送（Mock 支付，真实支付待企业/个体户资质） | 4.5 |
| 4.8 | 战令（新官上任） | 30 天赛季、30 级、免费/进阶双轨、每日/每周任务自动记分、一键领取、元宝买级、赛季结束未领奖励转邮件；付费开关关闭时隐藏进阶轨（[30_battle_pass.md](file:///e:/sanguo/sanguo/docs/features/30_battle_pass.md)） | 🟢 已验收推送（进阶令走 Mock 支付） | 4.7 |
| 4.9 | 活动框架 | 原写“精选 5 类”实为 6 项；**已定**：赛季活动并入 4.8 战令不单独做、限时 UP/疯狂十连推迟评估；当前开发 4 项：**① 活动框架核心 + 新人七日（🟢 已完成，[31_activity_framework_and_newbie7.md](file:///e:/sanguo/sanguo/docs/features/31_activity_framework_and_newbie7.md)）** ② 观影宝藏 ③ 限时冲刺 ④ 微信留存福利（依赖微信接口，最后）。模块全景见 [MODULES_OVERVIEW.md](file:///e:/sanguo/sanguo/docs/MODULES_OVERVIEW.md) | 🟡 1/4 已做 | 4.4 |
| 4.10 | 云存档与排行榜 | 云存档接口 + 冲突决议 + 战力榜/主线榜（前 100、周结算邮件发奖）；本期为接口 + 本地 Mock，**后端已改为自有服务器路线**（HTTPS 接口，见 `docs/BACKEND_API_DESIGN.md`），客户端 `HttpProvider` 待实现，`WxCloudProvider` 仅为备选骨架；好友榜仅预留（[26_cloud_save_and_rank.md](file:///e:/sanguo/sanguo/docs/features/26_cloud_save_and_rank.md)） | 🟢 已验收推送（接口层，服务端待做） | 01 |

#### M5 长线与社交（P2 / P3）

| 编号 | 功能 | 优先级 | 核心内容 | 状态 |
|---|---|---|---|---|
| 5.1 | 专武系统（★3 解锁） | P2 | Lv.1~5 强化，Lv.3/5 改变英雄技能机制 | 🆕 未开发 |
| 5.2 | 城墙机关（城墙 Lv.5 解锁） | P2 | 滚木/火油罐/弩车/拒马，每局有限次自动触发 | 🆕 未开发 |
| 5.3 | 宝石系统（2-5 解锁） | P2 | 4 槽位镶嵌与 3 合 1 合成 | 🆕 未开发 |
| 5.4 | 王国聚合玩法 | P2 | 无尽守城、试炼副本（古墓探险）、竞技场/巅峰对决 | 🆕 未开发 |
| 5.5 | 好友、城镇彩蛋与共鸣 | P2 | 好友互赠/助战、钓鱼/黑猫/货郎、板凳共鸣槽 | 🆕 未开发 |
| 5.6 | 飞升（★10 解锁）与世界 | P3 | 仅预留数据结构接口，本期不开发 | 🆕 未开发 |

---

## 3. P0 开发依赖关系图

```mermaid
flowchart LR
    F01["01 存档与时间"] --> F02["02 统一货币与通用UI"]
    F02 --> F03["03 红点树"]
    F03 --> F04["04 门客列表与升级进阶"]
    F04 --> F05["05 门客详情与三魂升星"]
    F04 --> F06["06 布阵与预设推荐"]
    F05 --> F07["07 招贤与阵营商店"]
    F06 --> F08["08 主线章节与扫荡"]
    F08 --> F09["09 结算诊断与复活"]
    F08 --> F10["10 挂机与巡城事件"]
    F05 --> F11["11 独立背包"]
    F02 --> F12["12 词条刷新锁定全都要"]
    F08 --> F13["13 集火号令与天时"]
    F02 --> F14["14 战报暂停与3倍速"]
    F09 --> F15["15 3分钟新手强引导"]
    F13 --> F15
    F14 --> F15
```

---

## 4. 提交与验收追踪表（每完成 1 个功能实时更新）

> 说明：01~15 的自测门禁沿用当时记录；16 号起本机没有 `tsc`，类型检查以语法解析代替（界面代码需在 Cocos Creator 内确认），逻辑层均有单元测试覆盖。Hash 为对应 `feat(...)` 提交的短哈希，日期为提交日期。

| 序号 | 功能文档 | 状态 | 自测门禁（类型 / test / 边界） | Git Commit Hash | 提交日期 |
|---|---|---|---|---|---|
| 基线 | MVP V2 核心战斗与全套美术 | 🟢 已推送 | ✅ / ✅ / ✅ | `adc70c4` | 2026-11-28 |
| 01 | `01_save_and_time.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `9203918` | 2026-11-28 |
| 02 | `02_resource_and_ui_common.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `177c4cb` | 2026-11-28 |
| 03 | `03_reddot_system.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `a1130a1` | 2026-11-28 |
| 04 | `04_hero_list_and_upgrade.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `950ae0c` | 2026-11-28 |
| 05 | `05_hero_detail_and_star.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `793c63e` | 2026-11-29 |
| 06 | `06_formation_presets.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `b741137` | 2026-11-29 |
| 07 | `07_gacha_system.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `98486d8` | 2026-11-29 |
| 08 | `08_main_stage_and_sweep.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `9082f3e` | 2026-11-29 |
| 09 | `09_battle_result_and_revive.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `c311e9a` | 2026-11-29 |
| 10 | `10_idle_rewards_and_events.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `2ad0865` | 2026-11-29 |
| 11 | `11_bag_system.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `e02a98b` | 2026-11-29 |
| 12 | `12_battle_perk_enhance.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `3c508ae` | 2026-11-29 |
| 13 | `13_battle_focus_and_weather.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `21a475d` | 2026-11-29 |
| 14 | `14_battle_hud_and_stats.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `89d70f9` | 2026-11-29 |
| 15 | `15_newbie_guide.md` | 🟢 已验收推送 | ✅ / ✅ / ✅ | `e4aadcb` | 2026-11-29 |
| 16 | `16_wall_and_nobility.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `2ee337b` | 2026-11-29 |
| 17 | `17_battle_wave_v2_and_50stages.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `63057fa` | 2026-11-29 |
| 18 | `18_lore_bonds_and_collection.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `50e76c3` | 2026-11-30 |
| 19 | `19_codex_hero_and_enemy.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `5c91ae8` | 2026-11-30 |
| 20 | `20_hero_master.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `cee66c9` | 2026-11-30 |
| 21 | `21_lord_skills_and_command.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `3cbb909` | 2026-11-30 |
| 22 | `22_town_system.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `8e639d4` | 2026-11-30 |
| 23 | `23_daily_and_signin.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `6be3519` | 2026-11-30 |
| 24 | `24_mail_system.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `8e59785` | 2026-11-30 |
| 25 | `25_market_shop.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `18504a1` | 2026-11-30 |
| 26 | `26_cloud_save_and_rank.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `a91b6be` | 2026-11-30 |
| 27 | `27_academy_research.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `1cc6ab5` | 2026-11-30 |
| 28 | `28_barracks.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `3f40610` | 2026-11-30 |
| 29 | `29_shop_and_payment.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `09bb0b4` | 2026-11-30 |
| 30 | `30_battle_pass.md` | 🟢 已验收推送 | 语法解析 / ✅ / 逻辑层✅ | `40ec4b4` | 2026-11-30 |
| 4.9 | 活动框架 | 原写“精选 5 类”实为 6 项；**已定**：赛季活动并入 4.8 战令不单独做、限时 UP/疯狂十连推迟评估；当前开发 4 项：**① 活动框架核心 + 新人七日（🟢 已完成，[31_activity_framework_and_newbie7.md](file:///e:/sanguo/sanguo/docs/features/31_activity_framework_and_newbie7.md)）** ② 观影宝藏 ③ 限时冲刺 ④ 微信留存福利（依赖微信接口，最后）。模块全景见 [MODULES_OVERVIEW.md](file:///e:/sanguo/sanguo/docs/MODULES_OVERVIEW.md) | 🟡 1/4 已做 | 4.4 |
