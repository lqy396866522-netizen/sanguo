# 03 · 事件驱动树状红点系统（M0 基础设施）

> **所属里程碑**：M0 基础设施（P0）  
> **前置依赖**：[02_resource_and_ui_common.md](file:///h:/sanguo_tafang/docs/features/02_resource_and_ui_common.md)  
> **当前状态**：🆕 未开发  
> **独立 Commit 标识**：`feat(m0-03): 事件驱动树状红点系统与父子节点自动聚合`

---

## 1. 设计目的与系统影响

### 1.1 存在的必要性
- 塔防+养成游戏的核心留存驱动力就是「有事可做、有奖可领」的视觉牵引。若没有统一红点树，各个界面自己用 `update()` 每帧轮询判断红点，既会导致微信小游戏低端机掉帧，又经常出现“底部 Tab 亮着红点，点进去却找不到哪里可点”的假红点幽灵问题。
- 树状红点保证**父节点状态严格等于所有叶子节点的逻辑或（OR）**：只要底层叶子消了，父 Tab 立即熄灭；只要资源足够触发任意养成，父 Tab 立即亮起。

### 1.2 对核心系统的正/负向影响
| 维度 | 正向影响 | 负向影响与风控 |
|---|---|---|
| **玩家数值体系** | 及时提醒玩家领取免费资源、给门客升级/进阶/升星、补满上阵空位，显著降低新手因漏领资源而卡关的概率。 | 若把「所有非上阵的板凳英雄可升级」都标为强红点，后期玩家铜钱充裕时门客 Tab 会永远挂着消不掉的红点，造成**红点疲劳** → 见下方预警优化！ |
| **榜单排名竞争** | 帮助普通玩家及时消化养成进度，缩小与重度玩家因信息差导致的战力断层。 | 无负面影响。 |
| **游戏可玩性** | 事件驱动零轮询开销，保持 30~60 FPS 流畅度；明确区分「条件类红点」与「查看类红点」，点击反馈清晰可预期。 | 过多红点轰炸会降低界面简洁度 → 严格遵循 V1 规则：**点进页面不自动消红点，只有操作完成或查看详情后才消**。 |

---

## 2. 当前代码现状核对

- **已有**：`HallView.ts` / `GameApp.ts` 中仅有少量硬编码的静态红点贴图（`icon_red_dot.png`），未与真实业务数据联动。
- **缺失**：
  1. 完整的红点路径树（如 `root.hero.upgrade`、`root.gacha.free`、`root.stage.chest`）。
  2. 数据变化事件到叶子节点重算的映射机制（零 `update` 轮询）。
  3. 视图层绑定工具（`RedDotBinder`），支持红点图标显隐与数字角标（如可领次数）。

> 【⚠️ 需求预警 / 优化建议】
> 1. **防红点疲劳（强烈建议）**：V1 表格 3.4 写着“有门客可升级（资源够、未到阶位上限）则门客 Tab 亮红点”。实操中，玩家有 16 个英雄，通常只养主战 5 人，另外 11 个 Lv.1 板凳英雄只要背包有 40 铜钱就会永远触发红点，导致门客 Tab 永远消不掉！**强烈建议优化规则**：
>    - **门客 Tab 总红点**：仅统计 **已上阵 5 名英雄** 的「可升级 / 可进阶 / 可升星」+ 任意英雄的「可升星 / 新获得 / 上阵有空位且有闲置英雄」；
>    - **未上阵板凳英雄**：仅在其列表行内显示弱提示（如绿色小箭头），**不向上冒泡点亮门客 Tab 红点**（除非它可升星或刚抽到带「新」标）。
> 2. **未解锁功能禁亮红点**：例如通关 1-2 才解锁「城墙 Tab」，通关 1-3 才解锁「城镇 Tab」。红点引擎在计算父节点时必须先检查 `UnlockSystem.isUnlocked(featureKey)`，未解锁功能强制返回 `0`，避免玩家看到一个点不进去的红点。

---

## 3. 交互级细节（红点节点树与触消规则）

### 3.1 P0 阶段完整红点树结构

| 节点路径 | 类型 | 触发条件（计算器逻辑） | 消除条件 | 气泡表现 |
|---|---|---|---|---|
| `tab.stage` | 父节点 | `stage.chest \|\| stage.idle_full \|\| stage.guide_claim \|\| stage.sweep_ready` | 全部子节点为 0 | 底部「主线」Tab 右上角红点 |
| `tab.stage.chest` | 叶子（条件） | 存在已通关全部 5 关但未领取的章节宝箱 | 领取对应章节宝箱 | 章节宝箱图标右上角红点 + 抖动 |
| `tab.stage.idle_full` | 叶子（条件） | 挂机累积时长 ≥ 上限（默认 8~12h）或 ≥ 4h 首次提醒 | 领取挂机收益 | 挂机宝箱图标红点 |
| `tab.stage.guide_claim` | 叶子（条件） | 当前引导任务已完成但未领取奖励 | 点击引导任务条领取 | 引导任务条奖励图标红点 |
| `tab.stage.sweep_ready` | 叶子（条件） | `sweep_token >= 1` 且存在已三星通关的关卡（且当日未点开过扫荡） | 扫荡消耗或本会话已查看 | 关卡卡片扫荡按钮红点 |
| `tab.hero` | 父节点 | `hero.lineup_empty \|\| hero.deployed_upgrade \|\| hero.deployed_tier \|\| hero.any_star \|\| hero.any_new` | 全部子节点为 0 | 底部「门客」Tab 右上角红点 |
| `tab.hero.lineup_empty` | 叶子（条件） | 上阵人数 < 5 且存在未上阵的已拥有英雄 | 补满上阵或无闲置英雄 | 「布阵」按钮与空槽位红点 |
| `tab.hero.deployed_upgrade` | 叶子（条件） | 上阵 5 人中任一英雄 `lv < maxLv` 且铜钱、粮草足够 | 资源不足或全部达上限 | 对应英雄行【升级】按钮红点 |
| `tab.hero.deployed_tier` | 叶子（条件） | 上阵 5 人中任一英雄 `lv === maxLv` 且将符、铜钱足够 | 完成进阶或资源不足 | 对应英雄行【进阶】按钮红点 |
| `tab.hero.any_star` | 叶子（条件） | 任意已拥有英雄满足三魂升星条件（且已解锁升星 1-2） | 完成升星或魂不足 | 对应英雄【升星】页签 + 【批量升星】按钮红点 |
| `tab.hero.any_new` | 叶子（查看） | 存在 `hero.isNew === true` 的英雄 | 点开该英雄详情页立即置 `isNew = false` | 英雄头像左上角「新」徽标 |
| `tab.gacha` | 父节点 | `gacha.free \|\| gacha.token \|\| gacha.milestone \|\| gacha.level_reward` | 全部子节点为 0 | 底部「招贤」Tab 右上角红点 |
| `tab.gacha.free` | 叶子（条件） | 当日免费单抽未使用 | 使用免费单抽 | 「招募 1 次」按钮红点 |
| `tab.gacha.token` | 叶子（条件） | `recruit_token >= 1` | 招贤令消耗至 0 | 「招募 1 次 / 10 次」按钮红点 |
| `tab.gacha.milestone` | 叶子（条件） | 存在已达抽数但未领的累计招募里程碑 | 点击领取里程碑宝箱 | 「招贤赐福」按钮红点 |
| `tab.gacha.level_reward` | 叶子（条件） | 存在已达招贤等级但未领的等级奖励 | 点击领取等级奖励 | 招贤等级徽章红点 |
| `tab.wall` | 父节点 | 通关 1-2 后，`wall.upgrade` 为真（M3 后接入爵位/主公技） | 条件不满足 | 底部「城墙」Tab 右上角红点 |
| `tab.town` | 父节点 | 通关 1-3 后开启（M4 接入建筑/研究/造兵） | M0~M2 恒为 0 | 底部「城镇」Tab 右上角红点 |
| `entry.bag` | 叶子（条件） | 背包内存在可合成英雄的魂（达到 R20/SR40/SSR80）或未开启礼包 | 合成或使用后 | 主线页「背包」按钮红点 |

### 3.2 交互操作反馈
- **查看类红点**：点击对应入口（如新英雄头像、新邮件）瞬间立即调用 `RedDotSystem.markSeen(key)`，触发该叶子置 0 并同步向上冒泡更新所有父节点 UI。
- **条件类红点**：玩家仅点开页面不操作时，红点**保持常亮**；只有完成操作（升级/领取/抽卡）引起 `ResourceManager` 或 `PlayerStore` 数据变化时，才通过事件自动重算并熄灭。

---

## 4. 核心规则与数据结构

### 4.1 `RedDotSystem` 架构设计（纯 TS）
```ts
export type RedDotEvaluator = () => number; // 返回 0 表示无红点，>0 表示红点权重或角标数

export class RedDotSystem {
  registerLeaf(path: string, evaluator: RedDotEvaluator, listenEvents: string[]): void;
  registerParent(path: string, childPaths: string[], unlockGuard?: () => boolean): void;
  getCount(path: string): number;
  isActive(path: string): boolean;
  recalcByEvent(eventName: string): void;
  recalcAll(): void;
  subscribe(path: string, cb: (count: number) => void): () => void;
}
```
- **冒泡机制**：叶子节点值发生变化时，只向上递归重算其祖先路径，并仅对**值真正发生变更的节点**通知订阅者刷新 UI，零无效渲染。

---

## 5. 涉及新增/修改文件清单

| 操作 | 文件路径 | 变更职责 |
|---|---|---|
| 新增 | `assets/scripts/core/RedDotSystem.ts` | 纯 TS 树状红点引擎（注册、事件触发重算、父节点自动聚合、解锁守卫） |
| 新增 | `assets/scripts/core/RedDotRegistry.ts` | 集中注册 P0 全部红点叶子与父节点规则 |
| 新增 | `assets/scripts/view/RedDotView.ts` | 轻量 UI 绑定辅助工具（挂载 `icon_red_dot.png` 并自动监听 `subscribe` 与 `onDestroy` 解绑） |
| 修改 | `assets/scripts/GameApp.ts` | 启动时初始化 `RedDotRegistry`，为底部 5 个 Tab 绑定父节点红点 |
| 新增 | `tests/reddot_system.test.mjs` | 覆盖叶子联动父节点、未解锁拦截、事件精准触发、查看类消除单测 |

---

## 6. 多轮自测清单（门禁）

- **Round 1（静态编译）**：`.\node_modules\.bin\tsc --noEmit` 0 报错。
- **Round 2（单元测试）**：`npm test` 全部通过（含 `tests/reddot_system.test.mjs`）。
- **Round 3（边界与异常回归）**：
  - [ ] T-01：招贤令从 0 变为 1，`tab.gacha.token` 与 `tab.gacha` 自动变为亮起；消耗回 0 后同步熄灭。
  - [ ] T-02：多个叶子同时亮起时，消除其中 1 个叶子，父节点仍保持亮起；消除最后一个叶子时父节点熄灭。
  - [ ] T-03：未通关 1-2 时，即使城墙升级资源充足，`tab.wall` 因解锁守卫强制返回 0 不亮红点；通关 1-2 后立即亮起。
  - [ ] T-04：新获得英雄后 `tab.hero.any_new` 亮起，仅切到门客页不点详情时保持亮起；点开该英雄详情后立即熄灭。
  - [ ] T-05：节点销毁时 `RedDotView` 自动退订，不发生内存泄漏或空节点报错。

---

## 7. Git 独立提交与推送检查

```powershell
git status
git add assets/scripts/core/RedDotSystem.ts assets/scripts/core/RedDotRegistry.ts assets/scripts/view/RedDotView.ts assets/scripts/GameApp.ts tests/reddot_system.test.mjs docs/FEATURE_OVERVIEW.md
git commit -m "feat(m0-03): 事件驱动树状红点系统与父子节点自动聚合"
git push origin master
```
