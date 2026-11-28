# 美术素材与透明抽帧 PNG 全量清单（首页 + 战斗页）

> **使用方式**：老板只需按本清单的 **文件夹路径 + 精准文件名 + 规格** 生成透明 PNG / JPG 丢进对应目录，程序侧会按文件名自动加载、解析抽帧雪碧图帧数（支持单行 `_8f` 与多行网格 `_4x3_10f`），并自动叠加 **Additive 发光、扫光、呼吸、震屏、彩带** 等代码特效。  
> **OSS 托管与微信显存红线**：
> - 资源后续统一走 **OSS 远程分包加载**，无 4MB 包体焦虑；但仍需严守微信小游戏 WebGL 的**单张纹理 ≤ `2048×2048`** 与**运行时显存安全**红线。
> - `assets/resources/art/`（首屏资源）：首页背景、通用 UI 九宫格、活动按钮图标、第 1 关背景与城墙。
> - `assets/bundles/art_battle/`（OSS 远程战斗包）：16 英雄立绘/抽帧、怪物/Boss 抽帧、技能特效贴图与抽帧、第 2~4 章背景。

---

## 0. 通用出图规范（非常重要）

1. **统一画风基准**：Q 版 2.5D 东方古风神话厚涂，精致粗描边，饱和度明快，**战斗角色统一 45° 俯视角**（英雄朝上/微侧背或三七身，怪物朝下冲向城墙）。
2. **透明抽帧 PNG（雪碧图 SpriteSheet）规范（OSS 黄金帧数）**：
   - **安全上限**：任意单张雪碧图宽高 **严禁超过 `2048×2048`**（防止安卓中低端机黑图与显存飙升）。
   - **排列方式**：
     - ≤ 8 帧（且总宽 ≤ 2048）：可采用**单行横向等宽排列**（如 8 帧 `256×256` → `2048×256`）。
     - ≥ 8 帧或高分辨率大招：推荐**多行网格等宽排列**（如 `4×2` = `1024×512`、`4×3` = `1024×768`），人物脚底对齐、重心居中无偏移，背景 100% 透明。
   - **命名约定**（程序自动解析，零额外配表）：
     - 单行：`xxx_8f.png`（自动按 8 列 × 1 行切割）
     - 网格：`xxx_4x3_10f.png`（自动按 4 列 × 3 行切割，顺序播放前 10 帧；若填满全部格子可简写为 `xxx_4x3.png`）
   - **平滑过渡**：如果某英雄暂时只出了静态单图（不带帧后缀），程序会自动用 `IdleBreath` 呼吸 + 攻击前冲 Tween 兜底；后续补上抽帧图自动无缝升级。
3. **特效图底色说明**：
   - 用于代码 **Additive（叠加发光）** 的技能贴图，做成 **纯透明底 PNG**（颜色明亮高饱和，边缘带柔和羽化），代码叠加后会自带极强仙侠霓虹发光感。

---

## 一、首页（主城大厅）全量素材清单

> 目标目录：`assets/resources/art/hall/`（背景与通用 UI）和 `assets/resources/art/icons/`（活动与功能按钮图标）  
> 注：以下按钮功能第一批可先做 UI 展示（点击弹「即将开放」提示），先把商业化首页门面完全拉满。

### 1.1 首页背景与核心视觉（`assets/resources/art/hall/`）

| 文件名 | 尺寸 | 格式 | 用途说明 | 代码将叠加的动效 |
|---|---|---|---|---|
| `bg_hall_main.jpg` | `540×960` | JPG(q82) | 主城大厅全屏背景（古风案几/楼阁夜景，参考《城主别慌张》） | 漂浮光斑粒子 |
| `hall_stage_frame.png` | `580×420` | 透明 PNG | 中央主线章节展示画框/古风卷轴底板 | 轻微浮光 |
| `hall_chapter_1.jpg` | `500×320` | JPG(q82) | 第1章缩略插画（荒村幽林） | — |
| `hall_chapter_2.jpg` | `500×320` | JPG(q82) | 第2章缩略插画（寒江霜原） | — |
| `hall_chapter_3.jpg` | `500×320` | JPG(q82) | 第3章缩略插画（炙炎峡谷） | — |
| `hall_chapter_4.jpg` | `500×320` | JPG(q82) | 第4章缩略插画（九幽魔殿） | — |
| `hall_idle_chest.png` | `128×128` | 透明 PNG | 挂机巡逻宝箱图标 | `IdleBreath` 浮动 + `GlowPulse` 金光 |
| `btn_challenge_main.png` | `420×110` | 透明 PNG | 中央超大金色「开始守城/挑战」主按钮底图 | `ShineSweep` 定时扫光 + `ButtonFX` |
| `hud_avatar_frame.png` | `120×120` | 透明 PNG | 左上角城主头像框（含金翼/古风雕纹） | — |
| `hud_avatar_lord.png` | `96×96` | 透明 PNG | 默认城主 Q 版头像 | — |

### 1.2 首页顶部 & 货币小图标（`assets/resources/art/icons/`，全部 `96×96` 透明 PNG）

| 文件名 | 用途 |
|---|---|
| `icon_power.png` | 战力火焰/利剑徽章 |
| `icon_gold.png` | 铜钱货币图标 |
| `icon_gem.png` | 元宝货币图标 |
| `icon_exp_pill.png` | 英雄经验丹图标 |
| `icon_stone.png` | 进阶石图标 |
| `icon_red_dot.png` | 通用红点（`32×32` 透明 PNG，代码挂周期轻摆） |

### 1.3 首页左侧活动按钮图标（`assets/resources/art/icons/`，全部 `112×112` 透明 PNG）
> 只需出**单张高清透明图标**，代码会自动加底光旋转 `SpinLoop` + 呼吸 `IdleBreath` + 扫光 `ShineSweep` + 红点 + 倒计时胶囊！

| 文件名 | 按钮名称 | 视觉建议 | 优先级 |
|---|---|---|---|
| `act_shop.png` | 商城 | 古风楼阁钱庄/百宝阁 | P0 |
| `act_first_charge.png` | 每日首充 | 发光金宝箱 + 元宝堆 | P0 |
| `act_newbie.png` | 新人特惠 | Q版美女神将头像 + 丝带 | P0 |
| `act_daily_deal.png` | 每日特惠 | 红色福袋/金锭礼包 | P1 |
| `act_rush.png` | 限时冲刺 | 燃烧战旗/冲刺令牌 | P1 |
| `act_season.png` | 赛季活动 | 翡翠青龙玉玺/横幅图标（可做 `220×84` 宽横幅） | P1 |
| `act_event.png` | 活动中心 | 鎏金礼盒/烟花灯笼 | P1 |
| `act_ad_treasure.png` | 观影宝藏 | 卷轴/播放图标宝箱（对接激励广告） | P1 |
| `act_limited_pack.png` | 限时礼包 | 红色绑金绳钱袋 | P2 |

### 1.4 首页右侧功能按钮图标（`assets/resources/art/icons/`，全部 `96×96` 透明 PNG）

| 文件名 | 按钮名称 | 视觉建议 |
|---|---|---|
| `func_daily.png` | 日常任务 | 竹简/任务卷轴 |
| `func_market.png` | 集市 | 天平/铜秤古风商铺 |
| `func_mail.png` | 邮件 | 飞鸽传书/火漆信封 |
| `func_rank.png` | 排行榜 | 金色奖杯/群英榜 |
| `func_friend.png` | 好友 | 拱手礼/双人轮廓 |
| `func_formation.png` | 布阵 | 军旗/兵法阵图 |
| `func_bag.png` | 背包 | 古风乾坤袋/行囊 |
| `func_signin.png` | 每日签到 | 红色日历/签到印章 |
| `func_setting.png` | 设置 | 古风齿轮 |

### 1.5 底部导航栏 5 个 Tab 图标（`assets/resources/art/icons/`，全部 `112×112` 透明 PNG）

| 文件名 | Tab 名称 | 视觉建议 |
|---|---|---|
| `tab_town.png` | 城镇（占位） | 古风城楼建筑 |
| `tab_main.png` | 主线守城 | 交叉双剑/出征令牌 |
| `tab_hero.png` | 门客编队 | 羽扇/英雄折扇 |
| `tab_gacha.png` | 招贤招募 | 招贤黄金令/聚宝台 |
| `tab_wall.png` | 城墙要塞 | 坚固城垛/玄武盾 |

### 1.6 通用 UI 九宫格皮肤（`assets/resources/art/ui/`，透明 PNG，保留渐变不量化）

| 文件名 | 尺寸 | 用途 |
|---|---|---|
| `ui_panel_dark.png` | `128×128` | 通用深色古风弹窗底板（带金边描角） |
| `ui_panel_light.png` | `128×128` | 浅色宣纸/卷轴信息卡片底板 |
| `ui_btn_gold.png` | `180×72` | 金色主要按钮（挑战/确认/十连） |
| `ui_btn_blue.png` | `180×72` | 蓝色次要按钮（单抽/升级/领取） |
| `ui_btn_red.png` | `180×72` | 红色警示/下阵/退出按钮 |
| `ui_btn_gray.png` | `180×72` | 置灰不可点击按钮 |
| `ui_card_r.png` | `160×210` | R 蓝色品质英雄卡框 |
| `ui_card_sr.png` | `160×210` | SR 紫色品质英雄卡框 |
| `ui_card_ssr.png` | `160×210` | SSR 金橙品质英雄卡框（带华丽金纹） |
| `ui_nav_bar.png` | `750×120` | 底部导航栏古风木质/鎏金底条 |

---

## 二、战斗页面全量素材清单

### 2.1 战场背景、城墙与 HUD（`assets/bundles/art_battle/env/`，第 1 关背景可放首包）

| 文件名 | 尺寸 | 格式 | 用途说明 |
|---|---|---|---|
| `bg_battle_ch1.jpg` | `540×960` | JPG(q82) | 第1章战斗地面（黄土古道/荒村雪边，俯视角） |
| `bg_battle_ch2.jpg` | `540×960` | JPG(q82) | 第2章战斗地面（冰封霜原） |
| `bg_battle_ch3.jpg` | `540×960` | JPG(q82) | 第3章战斗地面（炙炎焦土峡谷） |
| `bg_battle_ch4.jpg` | `540×960` | JPG(q82) | 第4章战斗地面（幽冥石板魔殿） |
| `wall_main.png` | `750×220` | 透明 PNG | 下方城墙防线本体（带城垛/木栅/发光符文阵） |
| `wall_damaged.png` | `750×220` | 透明 PNG | 城墙血量低于 40% 时的裂纹焦痕态（可选） |
| `hud_trait_green.png` | `620×188` | 透明 PNG | 3 选 1 绿色（普攻强化）词条卡底板 |
| `hud_trait_blue.png` | `620×188` | 透明 PNG | 3 选 1 蓝色（天赋协同）词条卡底板 |
| `hud_trait_red.png` | `620×188` | 透明 PNG | 3 选 1 红色（大招蜕变）词条卡底板 |
| `hud_boss_warn.png` | `680×120` | 透明 PNG | Boss 来袭红色警报横幅底图 |
| `hud_pause.png` / `hud_speed.png` / `hud_dps.png` / `hud_bond.png` | `72×72` | 透明 PNG | 战斗左侧 4 个圆形功能按钮图标 |

---

### 2.2 16 名英雄立绘与透明抽帧 PNG（`assets/bundles/art_battle/heroes/`）

> **每个英雄最多 3 个文件**（按优先级出图：先出 `avatar` + `idle`，再补 `attack`）：
> 1. `hero_{id}_avatar.png`：`160×160` 透明 PNG（用于编队、抽卡、左上角 DPS 伤害榜头像）
> 2. `hero_{id}_idle_8f.png`（或 `6f`）：**6~8 帧**，单帧 `256×256`，单行 `2048×256`（或 `4×2` 网格 `1024×512` 命名 `_4x2_8f.png`），待机呼吸/衣袂飘带/法宝悬浮，**8~10fps 循环**
> 3. `hero_{id}_attack_4x3_10f.png`（或 `_4x2_8f.png`）：**8~10 帧**，单帧 `256×256`，网格 `4×3` (`1024×768`) 或 `4×2` (`1024×512`)，抬手蓄力→挥击残影→收招，**14~16fps 播放**

| 阵营 | ID | 英雄名 | 稀有度 | 出图动作特征建议 |
|---|---|---|---|---|
| **仙神** | `wukong` | 齐天大圣 | SSR | 披红斗篷扛金箍棒；攻击：双手抡棒向前猛砸 |
| **仙神** | `taiyin` | 太阴星君 | SSR | 白蓝仙裙飘带、身后弯月；攻击：挥袖甩出月华飞刃 |
| **仙神** | `nezha` | 莲花哪吒 | SR | 踩风火轮、手持火尖枪与乾坤圈；攻击：向前突刺/掷圈 |
| **仙神** | `erlangshen` | 二郎真君 | SR | 银甲三尖两刃刀、眉心天眼；攻击：横劈/天眼放光 |
| **妖灵** | `baigu` | 白骨妖姬 | SSR | 紫白魅惑古装、手持骨镰/骨鞭；攻击：挥镰召唤幽冥骨矛 |
| **妖灵** | `daji` | 九尾妲己 | SSR | 粉紫九条狐尾摇曳；攻击：轻舞狐尾射出粉色灵球 |
| **妖灵** | `niumowang` | 平天牛魔 | SR | 巨角紫金甲、双持混铁巨斧；攻击：重斧砸地冲击 |
| **妖灵** | `panguan` | 忘川判官 | SR | 墨绿官袍、判官笔与生死簿；攻击：挥笔甩出幽冥墨箭 |
| **名将** | `xiangyu` | 西楚霸王 | SSR | 黑红重甲披风、霸王破阵戟；攻击：大开大合横扫重戟 |
| **名将** | `guanyu` | 武圣关羽 | SR | 绿袍长须、青龙偃月刀；攻击：劈出青色巨型刀芒 |
| **名将** | `baiqi` | 战神白起 | SR | 暗红修罗甲、重弓/杀神剑；攻击：拉弓狙击放箭 |
| **名将** | `mulan` | 巾帼木兰 | R | 橙红轻甲马尾、长弓；攻击：快速连续拉弓射箭 |
| **奇谋** | `zhuge` | 卧龙诸葛 | SSR | 鹤氅纶巾、持白羽扇；攻击：挥扇唤风雷 |
| **奇谋** | `libai` | 青莲诗仙 | SR | 潇洒白青长袍、腰悬酒葫芦持长剑；攻击：醉剑连挥 |
| **奇谋** | `wuzetian` | 一代女帝 | SSR | 黑金华丽帝袍凤冠；攻击：展开圣旨/挥手洒金羽 |
| **奇谋** | `huatuo` | 神医华佗 | R | 青白医袍、背药葫芦持金针；攻击：洒出青色医光/银针 |

> **P0 首批最小可玩验证包**：老板可以先只生成 **5 名新手初始英雄**（`nezha`、`panguan`、`mulan`、`libai`、`huatuo`）+ **2 名招牌 SSR**（`wukong`、`baigu`），立马就能在游戏里看到翻天覆地的画面跃升！

---

### 2.3 敌怪与 Boss 透明抽帧 PNG（`assets/bundles/art_battle/enemies/`）

> 每个怪物只需 2 张透明抽帧 PNG（`move` 行军 6~8 帧 10~12fps + `attack` 攻墙 6~8 帧 12~14fps）：

| ID | 名称 | 单帧尺寸 | `move` 推荐规格与文件名 | `attack` 推荐规格与文件名 | 视觉特征 |
|---|---|---|---|---|---|
| `grunt` | 妖兵 | `128×128` | `1024×128` (`grunt_move_8f.png`) | `768×128` (`grunt_attack_6f.png`) | 持刀小妖/骷髅兵，成群压境 |
| `runner` | 疾风狼妖 | `128×128` | `1024×128` (`runner_move_8f.png`) | `768×128` (`runner_attack_6f.png`) | 四足俯冲狼妖/蝠妖，速度快 |
| `tank` | 玄甲巨魔 | `192×192` | `1536×192` (`tank_move_8f.png`) | `1152×192` (`tank_attack_6f.png`) | 扛铁盾的重装巨妖，体型敦实 |
| `ranged` | 幽冥弓手 | `128×128` | `768×128` (`ranged_move_6f.png`) | `1024×128` (`ranged_attack_8f.png`) | 紫色兜帽法妖/弓手，中距离停下放箭 |
| `elite` | 妖将统领 | `224×224` | `896×448` (`elite_move_4x2_8f.png`) | `896×448` (`elite_attack_4x2_8f.png`) | 金黑铠甲大妖将，带威压光环 |
| `boss` | 灭世妖王 | `256×256` | `1024×512` (`boss_move_4x2_8f.png`) | `1024×768` (`boss_attack_4x3_10f.png`) | 巨型多眼/角魔头目（占画面上方压迫感极强） |

---

### 2.4 技能与大招特效素材（`assets/bundles/art_battle/vfx/`）

#### A 类：单张透明贴图（代码做 Additive 发光 + 旋转/拖尾/缩放，最推荐）

| 文件名 | 尺寸 | 用途说明 | 代码侧 Additive 特效处理 |
|---|---|---|---|
| `vfx_proj_arrow.png` | `64×128` | 通用箭矢/枪芒/杀神矢（头朝上） | Additive + 自动按速度旋转朝向 + 拖尾 |
| `vfx_proj_sword.png` | `128×128` | 弯月剑气/刀芒/戟芒（白金底色，代码可染色） | Additive + 阵营染色 + 放大淡出 |
| `vfx_proj_orb.png` | `96×96` | 灵球/火球/毒弹/金羽光球 | Additive + 高速自旋 + 尾焰粒子 |
| `vfx_proj_bone.png` | `64×128` | 白骨长矛/墨箭 | Additive + 紫红发光染色 |
| `vfx_beam_ray.png` | `128×512` | 垂直光柱/天眼激光（可纵向拉伸） | Additive + 宽度脉动呼吸 + 屏幕震动 |
| `vfx_tornado.png` | `256×256` | 旋风/蚀骨漩涡贴图（参考图 3 绿龙卷） | Additive + `SpinLoop` 高速旋转 + 缩放吸扯 |
| `vfx_ring_glow.png` | `256×256` | 通用法阵/冰环/护盾/冲击波光环（白亮底色） | Additive + 按元素染色（冰蓝/火红/仙金/毒绿）+ 扩散淡出 |
| `vfx_chain_bolt.png` | `64×256` | 连锁闪电段/乾坤圈光带 | Additive + 两点拉伸连接 + 闪烁 |
| `vfx_spark_star.png` | `64×64` | 受击星芒/暴击火花/经验光球通用粒子 | Additive + `FxPool` 对象池随机喷溅 |

#### B 类：16 名英雄专属独立大招 VFX（纯黑底 4×3 · 12 帧，绝不复用）

> 统一命名 `vfx_{id}_ult_4x3_12f.png`（可选主动技 `vfx_{id}_sk_4x3_12f.png`），整图 `1024×768`（单帧 `256×256`），16 名英雄详细分镜见 [HERO_ART_PRODUCTION_TABLE.md](file:///h:/sanguo_tafang/docs/HERO_ART_PRODUCTION_TABLE.md)。

### 2.5 新增：9 个战斗状态小图标（`assets/bundles/art_battle/status/`，全部 `64×64` 透明 PNG）

| 文件名 | 状态 | 文件名 | 状态 | 文件名 | 状态 |
|---|---|---|---|---|---|
| `status_burn.png` | 灼烧 | `status_poison.png` | 中毒 | `status_vuln.png` | 易伤 |
| `status_armor_break.png` | 破甲 | `status_slow.png` | 减速 | `status_freeze.png` | 冻结 |
| `status_stun.png` | 眩晕 | `status_shield.png` | 护盾 | `status_force_crit.png` | 必暴击 |

---

## 三、推荐分批出图顺序（最快看到质变效果）

1. **第一批（骨架质变，共 ~15 张）**：
   - `bg_hall_main.jpg`、`bg_battle_ch1.jpg`、`wall_main.png`
   - 通用 UI 九宫格（`ui_panel_dark.png`、`ui_btn_gold.png`、`ui_btn_blue.png`、`ui_card_ssr.png`）
   - 首页核心活动与底部 Tab 图标（先出 8~10 个高频图标）
2. **第二批（战斗爽感，共 ~20 张）**：
   - 5 名新手英雄（`nezha`、`panguan`、`mulan`、`libai`、`huatuo`）的 `avatar` + `idle_4f` + `attack_6f`
   - 4 种基础怪（`grunt`、`runner`、`tank`、`boss`）的 `move_4f`
   - A 类核心 Additive 贴图 6 张 + B 类爆炸/落雷/冰爆抽帧 3 张
3. **第三批（全量补齐）**：
   - 补齐其余 11 名古今神话英雄抽帧、第 2~4 章战斗背景、剩余活动按钮与大招抽帧。

---

## 四、后续代码接入说明（老板出完图后我这边直接做）

老板只要把第一批图放进上面任意目录告诉我，我会立即完成：
1. 在 `HallView.ts` 补齐全部首页活动按钮布局（带 `SpinLoop` 底光 + `IdleBreath` 呼吸 + `ShineSweep` 扫光 + 红点摆动 + 倒计时胶囊）。
2. 新增 `ArtAssetManager.ts` + `SpriteSheetPlayer.ts`（自动解析 `_Nf.png` 横向抽帧播放 + 缺图自动回退程序化绘制）。
3. 在 `BattleView.ts` 全面启用 **Additive 叠加发光渲染**（`setSpriteAdditive`）、英雄待机/攻击抽帧切换、怪物行军/攻墙抽帧、大招全屏抽帧爆炸与 `ExpOrbLayer` 经验球吸取！
