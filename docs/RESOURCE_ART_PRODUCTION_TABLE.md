# 《主公别放箭》V1 货币与核心道具图标出图生产表

> **用途**：补齐 V1 统一货币与养成资源体系新增的 **10 张透明小图标**（现有 `icon_gold.png` / `icon_gem.png` / `icon_exp_pill.png` / `icon_stone.png` 已落盘可继续复用）。
> **无缝接入**：代码侧已预设以下文件名与兜底古风徽章；老板出图后放入指定目录（白底图可交给我一键抠透明 + 缩至 128×128），无需修改任何代码即可自动显示高清图标。

---

## 一、通用出图与验收标准

| 规范项 | 要求 |
|---|---|
| **目标存放文件夹** | `h:\sanguo_tafang\assets\resources\art\icons\` |
| **最终成品尺寸** | `128 × 128` 像素（AI 生图建议 `1:1` 方形如 `512×512` 或 `1024×1024`，后期统一裁边缩至 `128×128`） |
| **底色要求** | 100% 纯透明底 PNG；若 AI 仅支持实色底，请生成**纯白底（#FFFFFF）无地面阴影**，我用脚本一键去底 |
| **画风基准** | Q 版可爱 2.5D 华夏古风厚涂，干净粗深棕描边，饱和度明快，单物体居中无裁切，**无文字、无水印、无外框** |

---

## 二、10 张货币/道具出图清单（一键复制完整提示词）

| # | 文件名 | 对应资源 | 存放路径 | 完整 AI 生图提示词（英文，可直接复制） |
|---|---|---|---|---|
| 1 | `icon_food.png` | 粮草 | `assets/resources/art/icons/icon_food.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI item icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, a wooden steamer basket filled with three plump fluffy steaming white Chinese buns (baozi), warm golden rim glow` |
| 2 | `icon_wood.png` | 木材 | `assets/resources/art/icons/icon_wood.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI item icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, a neat bundle of three warm brown wooden logs tied tightly with a red silk rope, cute stylized wood grain` |
| 3 | `icon_iron.png` | 玄铁 | `assets/resources/art/icons/icon_iron.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI item icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, a gleaming dark-blue mystical iron ingot bar with subtle cyan metallic sheen and ancient cloud engraving` |
| 4 | `icon_recruit_token.png` | 招贤令 | `assets/resources/art/icons/icon_recruit_token.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI item icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, an ornate crimson and gold ancient Chinese imperial recruitment wooden plaque token with a red silk tassel` |
| 5 | `icon_tier_token.png` | 将符 | `assets/resources/art/icons/icon_tier_token.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI item icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, a glowing emerald jade twin-fish military tally token (yufu) with golden filigree trim and soft green aura` |
| 6 | `icon_any_soul.png` | 万能魂 | `assets/resources/art/icons/icon_any_soul.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI item icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, a radiant rainbow-iridescent immortal spirit pearl orb floating with swirling golden mist` |
| 7 | `icon_recruit_seal.png` | 招贤印 | `assets/resources/art/icons/icon_recruit_seal.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI item icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, a carved crimson jade and gilded bronze ancient Chinese official square seal stamp with a cute lion knob on top` |
| 8 | `icon_speed_token.png` | 加速令 | `assets/resources/art/icons/icon_speed_token.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI item icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, a golden ancient hourglass with a pair of glowing white angel wings on the sides, bright cyan sand inside` |
| 9 | `icon_sweep_token.png` | 扫荡令 | `assets/resources/art/icons/icon_sweep_token.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI item icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, an ancient bronze command arrow token wrapped with glowing golden flame ribbon, crisp heroic silhouette` |
| 10 | `icon_faction_soul.png` | 阵营魂 | `assets/resources/art/icons/icon_faction_soul.png` | `Q-version cute 2.5D Chinese ancient fantasy game UI item icon, clean thick dark brown outline, vibrant saturated cel-shaded hand-painted style, soft glossy highlight, centered single object, isolated on pure solid white background, no text, no watermark, no frame, square 1:1, a faceted pale-gold ancient spirit soul crystal gem emitting warm starlight sparkles` |

---

## 三、交付与入库流程
1. 老板将生好的图片直接放入 `h:\sanguo_tafang\assets\resources\art\icons\`（或任意临时收件箱告知我）；
2. 告知我后，我立即跑 Python 批处理脚本自动完成：**纯白去底 → 居中留边裁切 → 缩至 `128×128` 压缩 PNG → 核对 Cocos 资产刷新**。
