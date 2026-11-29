# 《主公别放箭》怪物目标曲线与压力峰公式现状文档

> **用途**：供策划/老板审阅当前代码中的怪物移速、属性成长、波次数量与刷怪节奏公式，并作为后续「任务 4：怪物曲线与压力峰重算」的改造基线。
> **数据来源**：[StageConfigs.ts](file:///h:/sanguo_tafang/assets/scripts/core/configs/StageConfigs.ts) & [BattleWorld.ts](file:///h:/sanguo_tafang/assets/scripts/core/battle/BattleWorld.ts)

---

## 1. 战场几何尺寸与接敌时间（TTW）

| 参数 | 当前代码值 | 位置 | 说明 |
|---|---|---|---|
| `BATTLE_WIDTH` | `680` | `BattleWorld.ts:33` | 战场逻辑宽度（px） |
| `BATTLE_HEIGHT` | `960` | `BattleWorld.ts:34` | 战场逻辑高度（px） |
| `WALL_Y` | `140` | `BattleWorld.ts:35` | 城墙防线 Y 坐标 |
| 怪物出生 `y` | `950 ~ 988`（均值 `960`） | `BattleWorld.ts:605` | `BATTLE_HEIGHT + rng.range(-10, 28)` |
| 怪物停步 `stopY` | `WALL_Y + attackRange` | `BattleWorld.ts:1556` | 近战停在 `158~170`，远程停在 `335` |

### 当前推进公式
```ts
// BattleWorld.ts:1558
e.y = Math.max(stopY, e.y - e.speed * speedFactor * weather.enemySpeedMult * enrageSpeedMult * dt);
```
- `speedFactor`：减速/冰冻最低钳制为 `0.25`（冰冻时为 `0`）。
- `enrageSpeedMult`：仅 Boss 狂暴（≤30% 血）触发，加速系数待与天时叠加。

### 6 种怪物模板基础参数与“走到城墙耗时（无减速）”

| 兵种 `kind` | 名称 | `hpMult` | `atkMult` | `def` | `speed (px/s)` | `attackRange` | `attackInterval` | 有效推进距离 | **到达城墙耗时 (TTW)** |
|---|---|---|---|---|---|---|---|---|---|
| `grunt` | 妖兵 | `1.0` | `1.0` | `8` | `62` | `18` | `1.4s` | `802 px` | **12.9 秒** |
| `runner` | 疾风狼妖 | `0.7` | `0.9` | `4` | `105` | `18` | `1.1s` | `802 px` | **7.6 秒** |
| `tank` | 玄甲巨魔 | `2.6` | `1.4` | `26` | `42` | `20` | `1.8s` | `800 px` | **19.0 秒** |
| `ranged` | 幽冥弓手 | `0.85` | `1.15` | `6` | `58` | `195` | `1.7s` | `625 px` | **10.8 秒** |
| `elite` | 妖将统领 | `5.8` | `2.1` | `32` | `48` | `24` | `1.5s` | `796 px` | **16.6 秒** |
| `boss` | 灭世妖王 | `22.0` | `3.8` | `46` | `38` | `30` | `1.5s` | `790 px` | **20.8 秒** |

---

## 2. 关卡基准属性成长公式

定义于 `StageConfigs.ts:212-226`（`id` 为关卡序号 `1..20`）：

```ts
baseEnemyHp      = Math.round(165 * Math.pow(1.62, id - 1))
baseEnemyAtk     = Math.round(24  * Math.pow(1.42, id - 1))
recommendedPower = Math.round(800 * Math.pow(1.26, id - 1))
```

### 典型关卡基准值一览

| 关卡 | `id` | `baseEnemyHp` | `baseEnemyAtk` | `recommendedPower` | 波次数 `waveCount` |
|---|---|---|---|---|---|
| `1-1` | 1 | `165` | `24` | `800` | `6` |
| `1-2` | 2 | `267` | `34` | `1,008` | `6` |
| `1-3` | 3 | `433` | `48` | `1,270` | `6` |
| `1-5`（第一章 Boss） | 5 | `1,135` | `98` | `2,016` | `8` |
| `2-5`（第二章 Boss） | 10 | `12,679` | `565` | `6,399` | `8` |
| `3-5`（第三章 Boss） | 15 | `141,659` | `3,253` | `20,313` | `10` |
| `4-5`（第四章 Boss） | 20 | `1,582,535` | `18,748` | `64,480` | `10` |

---

## 3. 波次生成与局内缩放公式

### 3.1 波次数量（`StageConfigs.ts:109`）
- `1-1 ~ 1-3`（`stageId <= 3`）：**6 波**
- `1-4 ~ 2-5`（`4 <= stageId <= 10`）：**8 波**
- `3-1 ~ 4-5`（`stageId >= 11`）：**10 波**

### 3.2 单波出怪组规则（`buildStageWaves`）
设当前波次号为 `waveNo`（`1 .. waveCount`）：

1. **基础妖兵 `grunt`**（每波必出）：
   - `count = 5 + Math.floor(stageId * 0.45) + Math.floor(waveNo * 1.15)`
   - `interval = Math.max(0.28, 0.72 - waveNo * 0.04)`，`delay = 0`
2. **疾风狼妖 `runner`**（`waveNo >= 2`）：
   - `count = 2 + Math.floor(waveNo * 0.65)`
   - `interval = 0.42`，`delay = 1.2s`
3. **玄甲巨魔 `tank`**（`waveNo >= 3 && (waveNo % 2 === 1 || stageId >= 4)`）：
   - `count = 1 + Math.floor(waveNo / 3)`
   - `interval = 1.1`，`delay = 0.8s`
4. **幽冥弓手 `ranged`**（`waveNo >= 4`）：
   - `count = 2 + Math.floor(waveNo / 3)`
   - `interval = 0.65`，`delay = 2.0s`
5. **妖将统领 `elite`**（`waveNo === Math.ceil(waveCount / 2)` 或 `waveNo === waveCount - 1 && stageId >= 6`）：
   - `count = stageId >= 12 ? 2 : 1`
   - `interval = 1.5`，`delay = 1.6s`
6. **灭世妖王 `boss`**（最终波 `waveNo === waveCount`）：
   - `count = 1`，`interval = 1.0`，`delay = 1.5s`

### 3.3 局内波次属性缩放与推波计时（`BattleWorld.ts:570-594`）
```ts
// 单只怪物最终血量与攻击
waveScale = 1 + waveIndex * 0.14                  // 每波血量 +14%（第8波为 1.98x，第10波为 2.26x）
maxHp     = Math.round(stage.baseEnemyHp * tpl.hpMult * waveScale)
atk       = Math.round(stage.baseEnemyAtk * tpl.atkMult * (1 + waveIndex * 0.08))
```
- **天时出怪倍率**：`actualCount = Math.ceil(group.count * weather.spawnCountMult)`（战鼓天时等会放大怪量）。
- **波次推进时机**：
  - 当前波队列全部刷完 **且场上无存活敌人** → 等待 `0.9s` 进入下一波；
  - 若当前波已耗时 **`>= 16s`** 且队列已空（即使场上还有残余怪）→ **强制进入下一波**。

---

## 4. 现行公式的 4 个核心问题（供老板改造参考）

1. **TTW 过短，接敌过快**：妖兵 `12.9s`、狼妖 `7.6s`、弓手 `10.8s` 就摸墙，玩家往往还没攒好大招/没打完第 1 轮集火就被拍墙，塔防中场拦截感不足。
2. **单波出怪耗时过短，怪量偏稀**：以 `1-2` 第 1 波为例，共 `6` 只 `grunt`，`interval = 0.68s`，`3.4s` 就刷完；前几波同屏往往只有 3~6 只怪，割草 AOE 价值偏低。
3. **缺少“压力峰（Pacing Curve）”起伏**：目前 `baseCount` 与 `waveScale` 都是单调线性上升，没有做出塔防经典的 **“开局铺垫 → 中期小高峰 → 喘息蓄能 → 精英突袭峰 → Boss 决战峰”** 节奏感。
4. **注意总血池守恒**：后续若把小怪移速下调（如 TTW 拉长到 `18~24s`）、单波怪量提升（如 `×1.6 ~ ×2.0`），必须**按反比例下调单只小怪的 `hpMult`**（使整波总 HP 基本守恒，或略微提升以抵消更长输出窗口），否则会导致原本能过的关卡难度失控。
