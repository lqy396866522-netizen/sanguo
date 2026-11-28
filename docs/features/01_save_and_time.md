# 01 · 存档版本迁移与时间校准服务（M0 基础设施）

> **所属里程碑**：M0 基础设施（P0）  
> **前置依赖**：无（全项目第一个开发的功能）  
> **当前状态**：🔧 需改造（基于现有 [LocalRepository.ts](file:///h:/sanguo_tafang/assets/scripts/data/LocalRepository.ts) 与 [PlayerStore.ts](file:///h:/sanguo_tafang/assets/scripts/data/PlayerStore.ts) 升级）  
> **独立 Commit 标识**：`feat(m0-01): 存档版本迁移、防抖备份与时间校准防回退服务`

---

## 1. 设计目的与系统影响

### 1.1 存在的必要性
- 微信小游戏玩家极易在抽卡、升级、切后台时强杀进程，若无**防抖+关键节点立即落盘**与**旧版备份**，会导致玩家清档或抽卡道具扣除却丢英雄的致命客诉。
- 随着 M1~M5 功能不断迭代，存档字段会持续扩充；必须有**版本号链式迁移器**保证老玩家无痛升级。
- 单机/弱联网阶段极易出现玩家**手动改手机系统时间刷挂机/刷免费抽/刷签到**的作弊行为，必须由独立 `TimeService` 统一提供校准时间、跨天判定与时间回退熔断。

### 1.2 对核心系统的正/负向影响
| 维度 | 正向影响 | 负向影响与风控 |
|---|---|---|
| **玩家数值体系** | 保障货币、英雄等级/星级、保底计数 100% 持久化；彻底堵死改系统时间无限领 12h 挂机资源的数值崩溃漏洞。 | 弱网/断网玩家若误触发时间跳变（如跨时区飞行），可能导致当次离线挂机收益被判 0；需用温和提示而非封号。 |
| **榜单排名竞争** | 为 P1/P2 战力榜、主线榜提供可信数据底座，防止时间作弊者在榜单上刷出不可能的养成进度，保护正常玩家竞争公平性。 | 纯本地阶段仍无法 100% 防 root 改本地缓存，需在存档中预留 `checksum` 校验位，待 P1 云存档接管权威校验。 |
| **游戏可玩性** | 后台切回自动刷新挂机时长与倒计时，且战斗切后台自动暂停，消除玩家“接个电话城墙被推平”的挫败感。 | 500ms 防抖若在关键抽卡/付费瞬间未强制立即写入，极端闪退下会丢最后 0.5 秒操作 → 规定**抽卡、升星、通关、付费必须同步 flush 立即落盘**。 |

---

## 2. 当前代码现状核对

- **已有**：`LocalRepository.ts`（简单 `localStorage`/`wx.setStorageSync` 读写）、`PlayerStore.ts`（MVP V2 旧字段 `gold / ingot / expPill / promoteStone / shards`）。
- **缺失**：
  1. 无 `version` 字段与链式迁移函数（`v1 → v2` 字段映射）。
  2. 无备份 key（`save_backup_v{n}`）与损坏自动回滚机制。
  3. 无独立 `TimeService`（无北京时间 0:00 跨天重置事件、无时间回退检测、无切后台恢复监听）。
  4. 无防抖写入与关键操作立即 flush 的双轨保存机制。

> 【⚠️ 需求预警 / 优化建议】
> 1. **MVP 旧字段无缝迁移**：现有 MVP 存档用 `gold / ingot / expPill / promoteStone / shards`，而 V1 规范已拍板切换为 `coin / gem / food / tier_token / souls`。建议在 `v1 → v2` 迁移器中按 `gold→coin`、`ingot→gem`、`expPill→food`、`promoteStone→tier_token`、`shards[heroId]→souls["soul_" + heroId]` 自动折算，并给旧档保留 `save_backup_v1` 备份，避免开发测试期每次改表都要手动清缓存。
> 2. **北京时间 0:00 跨天口径**：微信小游戏存在海外华人玩家，不能用 `new Date().getHours() === 0`（会按设备本地时区算），必须统一按 **UTC+8（`timestamp + 8 * 3600_000` 取整天号 `dayKey`）** 判定跨天，避免不同时区玩家提前/延后触发每日重置。

---

## 3. 交互级细节（控件、生命周期与触发响应）

本模块无独立全屏页面，但直接驱动**启动加载、后台切回、数据异常兜底弹窗与时间异常 Toast** 四个交互点：

| ID | 触发点 / 控件 | 触发方式 | 前置条件 | 完整响应、状态变化与数据逻辑 | 异常提示 |
|---|---|---|---|---|---|
| SAVE-01 | 启动读档 | App 冷启动 | 无 | ① 读取 `save_v2`；若不存在则尝试读 `save_v1` 执行 `v1→v2` 迁移并把旧数据备份到 `save_backup_v1`；② 若 JSON 解析失败或字段校验失败，自动尝试读取 `save_backup_v2` 恢复；③ 仍失败则弹出强制模态框「存档读取异常」，提供【重试】与【重置新档】两个按钮。 | 损坏回滚成功：Toast「已为您自动恢复最近一次安全存档」；回滚失败：弹窗提示 |
| SAVE-02 | 普通操作落盘 | 任意非关键数据修改（如设置、红点已读、布阵调整） | 存档已初始化 | 触发 **500ms 防抖计时器**，更新 `updatedAt = TimeService.now()`，写入主 key `save_v2`；每累计写入 5 次同步覆盖一次 `save_backup_v2`。 | 微信存储空间满：Toast「本地存储空间不足，请清理微信缓存」 |
| SAVE-03 | 关键操作立即落盘 | 抽卡扣费、英雄升星、通关结算、领取挂机/宝箱、模拟付费 | 存档已初始化 | **绕过 500ms 防抖**，同步调用 `flushNow()` 立即写入 `save_v2` 与 `save_backup_v2`，确保点击按钮的同一帧结果已落盘。 | 同上 |
| SAVE-04 | 后台切换 (`wx.onHide` / `visibilitychange`) | 切出小程序或锁屏 | 游戏运行中 | ① 立即调用 `flushNow()` 保存当前进度并记录 `lastActiveAt = TimeService.now()`；② 广播 `APP_HIDE` 事件（战斗层监听后**自动暂停战斗与所有飘字/计时器**）。 | — |
| SAVE-05 | 前台恢复 (`wx.onShow` / `visibilitychange`) | 切回小程序 | 曾进入后台 | ① 校验当前时间与 `lastActiveAt`：若 `now < lastActiveAt - 60_000`（容忍 1 分钟误差），标记 `timeRollbackDetected = true`，广播 `TIME_ROLLBACK`；② 否则更新 `lastActiveAt` 并检测 UTC+8 `dayKey` 是否跨天；③ 若跨天，按序触发 `DAILY_RESET`（清空每日免费抽/广告次数/扫荡次数/快速挂机次数等）；④ 广播 `APP_SHOW` 刷新所有倒计时与挂机时长。 | 检测到时间回退：Toast「检测到系统时间异常，本次离线收益暂不发放」 |
| SAVE-06 | 异常弹窗【重试】按钮 | 点击 | 读档彻底失败弹窗显示中 | 重新执行一次 `load()`；成功则关闭弹窗进入主线页，失败保持弹窗并 Toast「仍无法读取，请联系客服或重置」。 | — |
| SAVE-07 | 异常弹窗【重置新档】按钮 | 点击 | 读档彻底失败弹窗显示中 | 弹出**二次确认弹窗**「重置将清空本地进度且不可恢复，确定继续？」；点击【确认】创建全新 `PlayerSave`（v2）并落盘，点击【取消】返回上一层弹窗。 | — |

---

## 4. 核心规则与数据结构

### 4.1 `PlayerSave` V2 顶层骨架（`assets/scripts/core/types.ts`）
```ts
export interface PlayerSave {
  version: number;              // 当前固定为 2
  uid: string;                  // 本地首次生成 UUID，P1 云存档绑定 OpenID
  createdAt: number;
  updatedAt: number;
  lastLoginAt: number;
  lastActiveAt: number;         // 用于防时间回退校验
  checksum?: string;            // 关键货币与英雄数量简易校验码
  profile: { name: string; avatar: string; nobility: number; vip: number; vipExp: number };
  resources: Record<string, number>;
  souls: Record<string, number>;
  heroes: Record<string, HeroInstance>;
  lineups: { current: number; presets: { name: string; heroIds: string[] }[] };
  stage: StageSaveData;
  gacha: GachaSaveData;
  idle: { lastClaimAt: number; fastUsedToday: number };
  wall: { lv: number; traps: (string | null)[] };
  tasks: { guideStep: number; guideTaskId: string; daily: Record<string, any> };
  bag: Record<string, number>;
  settings: PlayerSettings;
  daily: { dayKey: number; resetAt: number; adCounts: Record<string, number> };
}
```

### 4.2 时间校准与跨天规则
- `TimeService.now()`：有服务端校时偏移 `serverOffsetMs` 时返回 `Date.now() + serverOffsetMs`；纯本地阶段 `serverOffsetMs = 0`。
- `TimeService.getBeijingDayKey(ts)`：`Math.floor((ts + 8 * 3600_000) / 86400_000)`。
- **防回退熔断**：若 `now < save.lastActiveAt - 60_000`，则 `getSafeOfflineSeconds()` 恒返回 `0`，且不推进 `daily.dayKey`（防止调早时间重复领每日奖励）。
- **单次离线封顶**：`Math.min(Math.max(0, now - lastClaimAt), 12 * 3600_000)`（12 小时硬封顶）。

---

## 5. 涉及新增/修改文件清单

| 操作 | 文件路径 | 变更职责 |
|---|---|---|
| 新增 | `assets/scripts/core/TimeService.ts` | 纯 TS 时间校准、北京时间 `dayKey`、防回退判定、倒计时格式化（`x天x时` / `HH:MM:SS`） |
| 新增 | `assets/scripts/data/SaveMigrator.ts` | `v1 → v2` 链式迁移器、校验和计算、默认初始存档工厂 |
| 修改 | `assets/scripts/core/types.ts` | 扩充 `PlayerSave` V2 接口定义（向后兼容现有战斗调用） |
| 修改 | `assets/scripts/data/LocalRepository.ts` | 增加主/备双 key、500ms 防抖与 `flushNow()`、损坏自动回滚 |
| 修改 | `assets/scripts/data/PlayerStore.ts` | 接入 `SaveMigrator` 与 `TimeService`，提供 `onDailyReset` / `onAppHide` / `onAppShow` 钩子 |
| 新增 | `tests/save_and_time.test.mjs` | 覆盖迁移、回滚、防抖、跨天重置、时间回退熔断的全部单测 |

---

## 6. 多轮自测清单（门禁）

- **Round 1（静态编译）**：`.\node_modules\.bin\tsc --noEmit` 0 报错。
- **Round 2（单元测试）**：`npm test` 全部通过（含新增 `tests/save_and_time.test.mjs`）。
- **Round 3（边界与异常回归）**：
  - [ ] T-01：注入 MVP V1 旧格式 JSON，重启后自动迁移为 V2，`gold/ingot/expPill/promoteStone/shards` 数值无损映射，且 `save_backup_v1` 存在。
  - [ ] T-02：人为破坏 `save_v2` 为非法 JSON，启动时自动从 `save_backup_v2` 恢复，数据不丢失。
  - [ ] T-03：连续修改数据 10 次（间隔 50ms），只触发 1 次底层写盘；调用关键操作 `flushNow()` 时立即写盘。
  - [ ] T-04：将系统时间调早 1 天，离线挂机收益返回 `0` 分钟，每日免费次数与广告次数不重置、不重复发放。
  - [ ] T-05：将系统时间推进到北京时间次日 00:00:01，`dayKey` 递增并触发一次 `DAILY_RESET`；同一天内重复启动不重复触发。
  - [ ] T-06：时间格式验证：剩余 2 天 5 小时显示 `2天5时`，剩余 3 小时 4 分 5 秒显示 `03:04:05`。

---

## 7. Git 独立提交与推送检查

```powershell
# 1. 确认仅包含 01 号功能文件
git status
# 2. 更新 docs/FEATURE_OVERVIEW.md 中 01 号状态为 🟢 已验收推送
# 3. 独立提交并推送
git add assets/scripts/core/TimeService.ts assets/scripts/core/types.ts assets/scripts/data/SaveMigrator.ts assets/scripts/data/LocalRepository.ts assets/scripts/data/PlayerStore.ts tests/save_and_time.test.mjs docs/FEATURE_OVERVIEW.md
git commit -m "feat(m0-01): 存档版本迁移、防抖备份与时间校准防回退服务"
git push origin master
```
