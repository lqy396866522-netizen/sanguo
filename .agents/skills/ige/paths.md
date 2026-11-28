# IGE 批图落盘路径（项目权威表）

| 素材类型 | 相对路径（仓库根） | 命名规则 |
|---------|-------------------|----------|
| 16 名英雄（头像 / 待机 / 攻击） | `assets/bundles/art_battle/heroes` | `hero_{id}_avatar.png`、`hero_{id}_idle_4x2_8f.png`、`hero_{id}_attack_4x2_8f.png` |
| 16 套英雄专属大招 VFX | `assets/bundles/art_battle/vfx` | `vfx_{id}_ult_4x3_12f.png`（可选 `vfx_{id}_sk_4x3_12f.png`） |
| 6 类敌怪与 Boss | `assets/bundles/art_battle/enemies` | `{kind}_move_4x2_8f.png`、`{kind}_attack_4x2_8f.png`（部分 attack 为 `_4x2_6f`，见队列 `destFile`） |
| 9 个状态小图标 | `assets/bundles/art_battle/status` | `status_{name}.png`；或整图 `status_icons_3x3.png` 再切分 |

机器可读配置：[`paths.json`](paths.json)。

**Gemini 客户端（ego lite）**：`C:\Program Files\Citro Labs\ego lite\Application\ego.exe`  
一键打开：`node .agents/skills/ige/scripts/open_gemini_ego.mjs`

完整提示词与美术规范：[docs/HERO_ART_PRODUCTION_TABLE.md](../../../docs/HERO_ART_PRODUCTION_TABLE.md)。