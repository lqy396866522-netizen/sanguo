# 《主公别放箭》门客页工具栏与阵营徽章出图生产表（M1-04）

> **用途**：补齐门客列表页新增的 **4 张顶部工具栏图标**（布阵 `func_formation.png` 与背包 `func_bag.png` 已有直接复用）+ **4 张阵营徽章小图标**，共 **8 张透明小图标**。
> **无缝接入**：代码侧已预设以下文件名与古风徽章兜底；老板生图放入 `assets/resources/art/icons/` 后告知我一键抠透明缩至 `128×128` 即可自动显示，无需改代码。

---

## 一、通用出图与验收标准

| 规范项 | 要求 |
|---|---|
| **目标存放文件夹** | `h:\sanguo_tafang\assets\resources\art\icons\` |
| **最终成品尺寸** | `128 × 128` 像素（AI 生图建议 `1:1` 方形如 `512×512` 或 `1024×1024`，我用脚本统一边缘泛洪去白底 + 居中裁切缩至 `128×128`） |
| **底色要求** | 100% 纯透明底 PNG；若 AI 仅支持实色底，请生成**纯白底（#FFFFFF）无地面阴影** |
| **画风基准** | Q 版可爱 2.5D 华夏古风厚涂，干净粗深棕描边，饱和度明快，单物体居中无裁切，**无文字、无水印、无外框** |

---

## 二、8 张门客页图标清单（一键复制完整提示词）

| # | 文件名 | 对应用途 | 存放路径 | 完整 AI 生图提示词（英文，可直接复制） |
|---|---|---|---|---|
| 1 | `tool_batch_star.png` | 工具栏·批量升星 | `assets/resources/art/icons/tool_batch_star.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, a glowing golden five-pointed star emblem with a bright upward golden energy arrow and tiny sparkles` |
| 2 | `tool_codex.png` | 工具栏·图鉴 | `assets/resources/art/icons/tool_codex.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, an open ancient Chinese gilded bamboo scroll encyclopedia book with jade bookmark ribbon and soft warm glow` |
| 3 | `tool_bond.png` | 工具栏·羁绊 | `assets/resources/art/icons/tool_bond.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, two interlocking glowing crimson and gold Chinese jade pendants tied together with a traditional lucky red silk knot` |
| 4 | `tool_master.png` | 工具栏·门客大师 | `assets/resources/art/icons/tool_master.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, an ornate golden ancient Chinese grand commander crown headdress inlaid with a glowing ruby gem` |
| 5 | `faction_immortal.png` | 阵营徽章·仙神 | `assets/resources/art/icons/faction_immortal.png` | `Q-version cute 2.5D Chinese ancient fantasy game faction emblem icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, centered circular medallion, isolated on pure solid white background, no text, no watermark, square 1:1, a cyan and gold celestial jade badge with auspicious clouds and glowing golden taiji aura` |
| 6 | `faction_demon.png` | 阵营徽章·妖灵 | `assets/resources/art/icons/faction_demon.png` | `Q-version cute 2.5D Chinese ancient fantasy game faction emblem icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, centered circular medallion, isolated on pure solid white background, no text, no watermark, square 1:1, a mystical purple and gold phantom spirit badge with swirling violet fox-fire flame emblem` |
| 7 | `faction_general.png` | 阵营徽章·名将 | `assets/resources/art/icons/faction_general.png` | `Q-version cute 2.5D Chinese ancient fantasy game faction emblem icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, centered circular medallion, isolated on pure solid white background, no text, no watermark, square 1:1, a heroic crimson and gilded bronze war shield badge embossed with a fierce golden tiger head` |
| 8 | `faction_strategist.png` | 阵营徽章·奇谋 | `assets/resources/art/icons/faction_strategist.png` | `Q-version cute 2.5D Chinese ancient fantasy game faction emblem icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, centered circular medallion, isolated on pure solid white background, no text, no watermark, square 1:1, a refined sapphire-blue and silver strategist badge featuring an elegant white feather fan and glowing bagua pattern` |
