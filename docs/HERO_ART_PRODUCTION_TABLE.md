# 16 名华夏古风神话英雄、敌怪、技能与状态 — V2 一站式批量出图总表

## 0. 通用出图规范（英雄 / 敌怪 / 技能 / 状态统一对照）

> **核心结论**：画风与网格规范全部统一，只需记住**「角色/敌怪用纯白底 4×2、技能 VFX 用纯黑底 4×3」**两条铁律。AI 生成的原图哪怕没有透明通道或大于 2048px，老板也**不用手工抠图或裁切**，直接丢进对应目录，由我用 Python 脚本一键抠透明、对齐、缩放到 `≤ 2048px` 安全规格！

### 0.1 统一画风基准
- **美术风格**：Q 版 2.5D 东方古风神话厚涂，精致清晰深色描边，色彩明快高饱和（与已实测的齐天大圣完全同款）。
- **视角朝向**：
  - **16 名英雄**：统一 **45° 俯视背侧 / 三七身视角**（面向画面上方敌军）。
  - **6 类敌怪与 Boss**：统一 **45° 俯视正面视角**（面向画面下方城墙冲锋）。
- **安全上限（OSS 托管 + 微信 WebGL 显存红线）**：最终落盘的任意单张雪碧图宽高 **严禁超过 `2048×2048`**（防止安卓中低端机黑图与 OOM）。

### 0.2 四类素材规格速查表

| 素材类别 | AI 出图底色 | 网格与帧数 | 最终规整尺寸 | 播放帧率 | 命名规范（程序自动解析） |
|---|---|---|---|---|---|
| **英雄待机 / 攻击** | **纯白底** `#FFFFFF`（或透明 PNG） | **4×2 网格（8 帧）**，脚底居中对齐 | `1024×512`（单帧 `256×256`） | 待机 9fps / 攻击 16fps | `hero_{id}_idle_4x2_8f.png`<br/>`hero_{id}_attack_4x2_8f.png` |
| **敌怪行军 / 攻墙** | **纯白底** `#FFFFFF`（或透明 PNG） | **4×2 网格（6~8 帧）**，脚底居中对齐 | 小怪 `512×256` / Boss `1024×512` | 10~14fps | `{kind}_move_4x2_8f.png`<br/>`{kind}_attack_4x2_8f.png` |
| **16 套专属大招 VFX** | **纯黑底** `#000000`（强烈推荐，发光最自然） | **4×3 网格（12 帧）**，每帧居中 | `1024×768`（单帧 `256×256`） | 16fps + **Additive 发光** | `vfx_{id}_ult_4x3_12f.png`<br/>(可选主动 `vfx_{id}_sk_4x3_12f.png`) |
| **9 个状态小图标** | **纯白底** `#FFFFFF`（可拼 3×3 九宫格一次出） | 单图（或 3×3 切 9 张） | `64×64` 透明 PNG | 静态图标 | `status_{name}.png` |

- **平滑兜底**：若某英雄暂未出抽帧图（仅静态图或暂缺），程序自动保留 `IdleBreath` 呼吸或占位底座，绝不报错；补图后自动无缝升级为抽帧动画。

---

## 一、16 名英雄动作与 V2 定位总表（`assets/bundles/art_battle/heroes/`）

> 文件命名：`hero_{id}_idle_4x2_8f.png`（待机 8 帧）、`hero_{id}_attack_4x2_8f.png`（攻击 8 帧）、`hero_{id}_avatar.png`（可选 160×160 头像）。

### 1.1 仙神阵营（主题色：金白 `#F5D061`）

| ID | 名称 / 稀有度 / 定位 | 射程 | 外观特征（背侧俯视角） | 待机动作（4×2 · 8帧） | 攻击动作（4×2 · 8帧） | 普攻 / 主动 / 大招 |
|---|---|---|---|---|---|---|
| `wukong` | **齐天大圣** SSR<br>控制/近战爆发 | 短(420) | 红披风金锁子甲、凤翅紫金冠、扛金箍棒 *(已完成)* | 扛棒微晃、披风轻扬、金箍闪烁 | 举棒蓄金光→弧线猛砸→收棒 | 金箍气劲 / 棍扫千军 / 法天象地 |
| `taiyin` | **太阴星君** SSR<br>控制 | 中(600) | 月白淡蓝仙裙、飘带、身后悬浮弯月 | 仙裙轻浮、飘带慢舞、弯月冷光 | 掐诀→广袖挥洒甩出双月刃→收袖 | 月华飞刃 / 广寒冰环 / 太阴寂灭 |
| `nezha` | **莲花哪吒** SR<br>群体副C(灼烧) | 中短(500) | 红肚兜战裙、风火轮、混天绫、火尖枪与乾坤圈 | 踏风火轮微浮、火焰跳动、枪尖微颤 | 枪身燃火→高速突刺/掷乾坤圈→收枪 | 火尖连刺 / 乾坤圈 / 三昧真火 |
| `erlangshen` | **二郎真君** SR<br>单体副C(破甲) | 长(800) | 银白流光铠甲、蓝披风、眉心天眼、三尖两刃刀 | 持刀肃立、披风猎猎、天眼微亮 | 横举三尖刀聚雷→劈出雷刃天眼射光→收刀 | 三尖刃光 / 哮天破甲 / 天眼开阖 |

### 1.2 妖灵阵营（主题色：紫红 `#C855F7`）

| ID | 名称 / 稀有度 / 定位 | 射程 | 外观特征（背侧俯视角） | 待机动作（4×2 · 8帧） | 攻击动作（4×2 · 8帧） | 普攻 / 主动 / 大招 |
|---|---|---|---|---|---|---|
| `baigu` | **白骨妖姬** SSR<br>群体副C(毒) | 中长(700) | 紫黑魅惑古装、银白长发、紫光巨型白骨镰刀 | 轻晃骨镰、裙摆飘动、幽冥紫火环绕 | 旋转挥镰→斜劈甩出双道紫骨矛→收镰 | 幽冥骨矛 / 蚀骨漩涡 / 万骨枯荣 |
| `daji` | **九尾妲己** SSR<br>增伤辅助 | 中(600) | 粉红金纹妖姬华服、身后蓬松粉白九尾、手托灵珠 | 九尾波浪轻摇、灵珠掌心旋转 | 狐尾泛粉光→轻推甩出魅惑灵球→回姿 | 妖狐灵球 / 倾城魅惑 / 九尾天狐 |
| `niumowang` | **平天牛魔** SR<br>控制/前排 | 中短(500) | 魁梧紫金重甲、巨大弯牛角、双手混铁巨斧 | 扛斧喘息、鼻息白气、巨斧微沉 | 高举重斧蓄紫光→重劈砸地掀气浪→提斧 | 混铁飞斧 / 蛮牛践踏 / 撼地狂潮 |
| `panguan` | **忘川判官** SR<br>反应副C(引爆) | 长(800) | 墨绿黑金官袍、左手生死簿、右手荧光绿判官笔 | 官袍微摆、书页微翻、笔尖滴落幽绿墨光 | 凌空疾书→点出幽冥绿墨箭→合簿收笔 | 幽冥墨箭 / 生死簿 / 黄泉渡魂 |

### 1.3 名将阵营（主题色：赤红 `#EF4444`）

| ID | 名称 / 稀有度 / 定位 | 射程 | 外观特征（背侧俯视角） | 待机动作（4×2 · 8帧） | 攻击动作（4×2 · 8帧） | 普攻 / 主动 / 大招 |
|---|---|---|---|---|---|---|
| `xiangyu` | **西楚霸王** SSR<br>主C | 中(600) | 黑金重甲、血红大披风、双翅头盔、天龙破城戟 | 戟顿地、红披风狂舞、赤电微闪 | 双手后拉蓄赤雷→大开大合横扫戟芒→收戟 | 霸王戟芒 / 破釜沉舟 / 力拔山兮 |
| `guanyu` | **武圣关羽** SR<br>主C | 中长(700) | 翡翠绿战袍金甲、飘逸长须、青龙偃月刀 | 握刀肃立、绿袍微动、刀身泛青光 | 双手轮转青龙刀→斜劈青色月牙刀气→归位 | 青龙刀气 / 过关斩将 / 武圣降临 |
| `baiqi` | **战神白起** SR<br>单体副C(狙击) | 超长(940) | 暗红修罗骨甲、玄黑战袍、暗红杀神重弓 | 侧身持弓警戒、肩甲红光微闪 | 弯弓拉满血箭→瞬间放弦疾射→收弓 | 杀神矢 / 血戮穿心 / 长平剑阵 |
| `mulan` | **巾帼木兰** R<br>速射副C | 长(800) | 橙红飒爽轻甲、高马尾红发带、流线长弓 | 轻盈站姿呼吸、高马尾随风摆动 | 极速拉弓连射橙金羽箭→回身再搭箭 | 疾风连矢 / 穿云箭雨 / 万箭齐发 |

### 1.4 奇谋阵营（主题色：青蓝 `#38BDF8`）

| ID | 名称 / 稀有度 / 定位 | 射程 | 外观特征（背侧俯视角） | 待机动作（4×2 · 8帧） | 攻击动作（4×2 · 8帧） | 普攻 / 主动 / 大招 |
|---|---|---|---|---|---|---|
| `zhuge` | **卧龙诸葛** SSR<br>群体副C/控制 | 中长(700) | 白蓝八卦鹤氅、纶巾、白羽扇、脚下八卦微光 | 轻摇羽扇、长袖微摆、青风缓转 | 羽扇高举引雷→潇洒前挥扫出风刃电弧→收扇 | 羽扇风刃 / 八阵风雷 / 借东风·天雷 |
| `libai` | **青莲诗仙** SR<br>主C(多目标) | 中(600) | 飘逸白青侠客长袍、腰悬酒葫芦、青莲细长剑 | 提剑微晃、酒葫芦轻摇、青莲花瓣飘落 | 醉步转身→疾速连挥青白剑气→潇洒收剑 | 青莲剑气 / 将进酒 / 侠客行 |
| `wuzetian` | **一代女帝** SSR<br>增伤辅助 | 中(600) | 黑金华丽帝袍、凤凰金冠、悬浮金色卷轴/凤羽 | 端庄悬浮微动、凤袍拖尾与金羽飘散 | 展开金色圣旨→玉指前点洒出金羽光弹→合旨 | 凤仪金羽 / 圣旨天威 / 凤临天下 |
| `huatuo` | **神医华佗** R<br>护盾辅助 | 中(600) | 青白素雅医袍、背负大药葫芦、发光翠绿金针 | 轻抚药葫芦、翠绿灵草光点环绕 | 扬手一挥→射出翠绿银针泛治愈波纹→收手 | 悬壶青针 / 青囊护城 / 五禽大阵 |

---

## 二、16 名英雄专属独立技能 / 大招 VFX（`assets/bundles/art_battle/vfx/`，绝不复用）

> 纯黑底（`#000000`），**4×3 网格（12 帧）**，单帧 `256×256`（整图 `1024×768`），程序自动转透明 + **Additive 发光**。  
> 必出大招：`vfx_{id}_ult_4x3_12f.png`；可选主动技能：`vfx_{id}_sk_4x3_12f.png`（未出 `sk` 时自动用同英雄专属 `ult` 缩放过渡，绝不串特效）。

| 阵营 | 英雄 | 专属大招文件名 | 技能名 | 纯黑底 4×3（12 帧）分镜建议 |
|---|---|---|---|---|
| 仙神 | 齐天大圣 | `vfx_wukong_ult_4x3_12f.png` | 法天象地 | 1~4帧金色祥云法阵凝聚；5~8帧巨型发光金箍棒从天而降重砸；9~12帧金色符文震荡波四散 |
| 仙神 | 太阴星君 | `vfx_taiyin_ult_4x3_12f.png` | 太阴寂灭 | 1~4帧银蓝满月冰盘浮现；5~8帧月华光束与巨型冰陨坠落绽放寒霜纹；9~12帧冰晶星尘消散 |
| 仙神 | 莲花哪吒 | `vfx_nezha_ult_4x3_12f.png` | 三昧真火 | 1~4帧火焰符文漩涡；5~8帧金红燃烧火莲盛开爆发；9~12帧火瓣火星螺旋消散 *(已有 `vfx_explosion_fire_4x3_12f.png` 可直接作为哪吒专属)* |
| 仙神 | 二郎真君 | `vfx_erlangshen_ult_4x3_12f.png` | 天眼开阖 | 1~4帧空中青金神圣天眼睁开；5~8帧蓝白垂直天雷光柱贯通天地；9~12帧地面电弧散去 |
| 妖灵 | 白骨妖姬 | `vfx_baigu_ult_4x3_12f.png` | 万骨枯荣 | 1~4帧幽冥紫红裂隙张开；5~8帧密集紫光白骨长矛与冥焰交叉爆发；9~12帧紫红鬼火飘散 |
| 妖灵 | 九尾妲己 | `vfx_daji_ult_4x3_12f.png` | 九尾天狐 | 1~4帧粉紫狐火汇聚九尾虚影；5~8帧发光九尾灵狐怒放粉红心火波；9~12帧樱花瓣与魅惑星点消散 |
| 妖灵 | 平天牛魔 | `vfx_niumowang_ult_4x3_12f.png` | 撼地狂潮 | 1~4帧暗紫重压符阵下沉；5~8帧地面龟裂喷出紫金岩浆与狂暴震荡环；9~12帧烟浪与紫电扩散 |
| 妖灵 | 忘川判官 | `vfx_panguan_ult_4x3_12f.png` | 黄泉渡魂 | 1~4帧翠绿水墨符印凌空书写；5~8帧幽绿黄泉漩涡与鬼火冲天爆裂；9~12帧墨绿毒雾光屑消散 |
| 名将 | 西楚霸王 | `vfx_xiangyu_ult_4x3_12f.png` | 力拔山兮 | 1~4帧黑红霸气赤雷汇聚；5~8帧巨型血红十字戟芒撕裂屏幕；9~12帧赤雷余烬冲击环消散 |
| 名将 | 武圣关羽 | `vfx_guanyu_ult_4x3_12f.png` | 武圣降临 | 1~4帧翡翠青光青龙盘旋虚影；5~8帧巨大青龙偃月刀芒携青龙横斩；9~12帧青色龙鳞光点散去 |
| 名将 | 战神白起 | `vfx_baiqi_ult_4x3_12f.png` | 长平剑阵 | 1~4帧暗红血月剑阵展开；5~8帧数十柄血红修罗杀剑垂直倾泻爆发；9~12帧血煞剑气火花消散 |
| 名将 | 巾帼木兰 | `vfx_mulan_ult_4x3_12f.png` | 万箭齐发 | 1~4帧橙金凤凰翎羽阵凝聚；5~8帧炽金流星箭雨密集轰击炸裂；9~12帧金色星火尾迹消散 |
| 奇谋 | 卧龙诸葛 | `vfx_zhuge_ult_4x3_12f.png` | 借东风·天雷 | 1~4帧青蓝巨大八卦阵旋转展开；5~8帧青龙卷与数道蓝白九霄天雷劈落；9~12帧八卦符文散去 |
| 奇谋 | 青莲诗仙 | `vfx_libai_ult_4x3_12f.png` | 侠客行 | 1~4帧水墨青莲绽放剑影闪烁；5~8帧多道飘逸青白水墨剑光高速穿梭连斩；9~12帧青莲花瓣散落 |
| 奇谋 | 一代女帝 | `vfx_wuzetian_ult_4x3_12f.png` | 凤临天下 | 1~4帧璀璨金光凤凰展翅升腾；5~8帧金色圣旨神光普照+金羽风暴绽放；9~12帧华丽金粉羽光飘散 |
| 奇谋 | 神医华佗 | `vfx_huatuo_ult_4x3_12f.png` | 五禽大阵 | 1~4帧翠绿太极灵草法阵亮起；5~8帧柔和翠绿治愈光柱升起+青色护盾波纹荡开；9~12帧绿叶光点上升消散 |

---

## 三、6 类敌怪与 Boss 透明抽帧 PNG（`assets/bundles/art_battle/enemies/`）

> 纯白底（`#FFFFFF`），45° 俯视面朝下方城墙，每类 2 张（`move` 行军 + `attack` 攻墙）：

| ID | 名称 | 单帧尺寸 | `move` 推荐文件名（帧数） | `attack` 推荐文件名（帧数） | 视觉特征 |
|---|---|---|---|---|---|
| `grunt` | 妖兵 | `128×128` | `grunt_move_4x2_8f.png` | `grunt_attack_4x2_6f.png` | 持刀小妖/骷髅兵，成群向下压境 |
| `runner` | 疾风狼妖 | `128×128` | `runner_move_4x2_8f.png` | `runner_attack_4x2_6f.png` | 四足俯冲狼妖/蝠妖，移动迅捷 |
| `tank` | 玄甲巨魔 | `192×192` | `tank_move_4x2_8f.png` | `tank_attack_4x2_6f.png` | 扛铁盾的重装巨妖，体型敦实 |
| `ranged` | 幽冥弓手 | `128×128` | `ranged_move_4x2_6f.png` | `ranged_attack_4x2_8f.png` | 紫色兜帽法妖/弓手，中距离停下放箭 |
| `elite` | 妖将统领 | `224×224` | `elite_move_4x2_8f.png` | `elite_attack_4x2_8f.png` | 金黑铠甲大妖将，带威压气场 |
| `boss` | 灭世妖王 | `256×256` | `boss_move_4x2_8f.png` | `boss_attack_4x2_8f.png` | 巨型多眼/双角妖王头目，压迫感极强 |

---

## 四、新增：9 个状态小图标（`assets/bundles/art_battle/status/`）

> 规格：**`64×64` 透明 PNG**（可一次拼成 3×3 纯白底九宫格出图，我用 Python 一键切 9 张），挂在敌怪血条旁或英雄头顶，极低成本大幅增强受击与反应反馈！

| 文件名 | 状态名 | 视觉建议 | 对应来源 |
|---|---|---|---|
| `status_burn.png` | 🔥 灼烧 | 橙红燃烧火焰图标（粗深色描边） | 莲花哪吒 |
| `status_poison.png` | ☠ 中毒 | 翠绿/紫绿毒液骷髅滴图标 | 白骨妖姬、忘川判官 |
| `status_vuln.png` | 💗 易伤 | 粉红碎心/裂纹靶心图标 | 九尾妲己 |
| `status_armor_break.png` | 🛡 破甲 | 裂成两半的银蓝盾牌图标 | 二郎真君 |
| `status_slow.png` | ❄ 减速 | 浅蓝雪花/冰箭向下图标 | 太阴星君、卧龙诸葛、华佗 |
| `status_freeze.png` | 🧊 冻结 | 晶莹冰块结晶图标 | 太阴星君、卧龙诸葛 |
| `status_stun.png` | 💫 眩晕 | 金黄旋转星星/螺旋晕眩图标 | 齐天大圣、九尾妲己、牛魔 |
| `status_shield.png` | 🛡 护盾 | 发光翡翠/金色完整光盾图标 | 神医华佗、平天牛魔 |
| `status_force_crit.png` | ⚡ 必暴击 | 炽红/金色锐利暴击闪电星芒图标 | 武圣关羽、巾帼木兰 |

---

## 五、三段式「施法归属感」与 4 大反应代码演出（无需额外出图）

1. **三段式施法归属**：英雄身前聚气光球 + 脚底法阵扩圈 → 从人物位置直连目标的高能激光/扇形光束/高速流星拖尾 → 目标点炸开该英雄专属 12 帧 `vfx_{id}_ult_4x3_12f.png`。
2. **4 大反应醒目飘字**：`【毒爆!】`（紫绿）、`【冰火碎裂!】`（橙蓝）、`【碎冰!】`（冰白）、`【天威易伤!】`（金粉），全部由代码粒子与分级飘字实现，无需额外美术素材。

---

## 六、给 AI 生图工具用的标准提示词模板（直接复制替换 `[方括号]`）

> 兼容 Nano Banana / 即梦 / Gemini / Midjourney / Flux；建议生图比例：**4×2 角色/敌怪选 `16:9`**，**4×3 技能 VFX 选 `4:3` 或 `1:1`**，**3×3 状态图标选 `1:1`**。

### 模板 A：英雄待机动作（纯白底 · 4×2 网格 · 8 帧）
```text
2D mobile game character sprite sheet, strictly arranged in a clean 4 columns by 2 rows grid (8 frames total), Q-version 2.5D Chinese ancient mythology thick-painted art style, crisp dark outlines, vibrant colors, 45-degree top-down back-side three-quarter view facing upper-right toward enemies.
Character: [英雄外观描述，例：Sun Wukong Monkey King wearing golden chainmail armor, red flowing cape, phoenix-feather golden crown, holding a golden-red Ruyi Jingu Bang staff on shoulder].
Animation: smooth 8-frame looping idle animation ([待机动作，例：gentle breathing, cape swaying softly, staff bobbing slightly, blinking on frame 3]).
Strict consistency: identical face, armor, proportions, lighting, and exact same foot ground-line alignment across all 8 frames.
Pure flat solid white background (#FFFFFF), generous spacing between frames, NO grid lines, NO borders, NO text, NO watermarks, NO ground cast shadows.
```
**中文版（即梦/国内模型适用）**：
```text
2D手机游戏角色序列帧雪碧图，严格排列为4列2行共8帧，Q版2.5D东方古风神话厚涂画风，精致深色粗描边，色彩明快，统一45度俯视背侧三七视角（面向右上方敌军）。
角色：[英雄外观描述]。
动作：流畅的8帧循环待机动画（[待机动作描述]）。
严格保持一致：8帧中角色的脸型、服饰、武器、体型比例、光影和脚底站位高度完全一致，严禁偏移。
纯白底色（#FFFFFF），每帧之间留足空白间距，无网格线、无边框、无文字、无水印、无地面投影。
```

### 模板 B：英雄攻击/施法动作（纯白底 · 4×2 网格 · 8 帧）
```text
2D mobile game character attack sprite sheet, strictly arranged in a clean 4 columns by 2 rows grid (8 frames total), Q-version 2.5D Chinese ancient mythology thick-painted art style, crisp dark outlines, vibrant colors, 45-degree top-down back-side three-quarter view facing upper-right.
Character: [与待机图完全一致的英雄外观描述].
Animation sequence from frame 1 to 8:
Frame 1: ready stance;
Frames 2-3: wind-up and charging glowing energy ([蓄力特征]);
Frames 4-6: dynamic forward strike/cast with bright motion smear trail ([攻击挥击/施法特征]);
Frames 7-8: follow-through and smoothly returning to ready stance.
Strict consistency: identical character design, proportions, and fixed foot anchor position across all 8 frames.
Pure flat solid white background (#FFFFFF), generous spacing, NO grid lines, NO borders, NO text, NO watermarks, NO cast shadows.
```
**中文版**：
```text
2D手机游戏角色攻击序列帧雪碧图，严格排列为4列2行共8帧，Q版2.5D东方古风神话厚涂画风，精致深色粗描边，统一45度俯视背侧三七视角（面向右上方）。
角色：[与待机图完全一致的英雄外观描述]。
8帧连贯攻击分镜：第1帧预备起手；第2-3帧后拉蓄力并泛起技能微光（[蓄力特征]）；第4-6帧高速向前挥击/施法并带炫酷残影拖尾（[攻击特征]）；第7-8帧收招缓冲回到起手姿势。
严格保持一致：8帧中角色外形、服装、比例和脚底落点完全统一。
纯白底色（#FFFFFF），每帧间距充足，无网格线、无边框、无文字、无水印、无地面阴影。
```

### 模板 C：敌怪行军 / 攻墙动作（纯白底 · 4×2 网格 · 8 帧）
```text
2D mobile game enemy monster sprite sheet, strictly arranged in a clean 4 columns by 2 rows grid (8 frames total), Q-version 2.5D Chinese ancient fantasy thick-painted art style, crisp dark outlines, 45-degree top-down front view facing downward toward the bottom of the screen.
Monster: [敌怪外观描述，例：fierce Chinese demon wolf warrior / armored giant ogre carrying iron shield].
Animation: smooth 8-frame [marching downward walk cycle / fierce melee attack swinging weapon downward].
Strict consistency: identical monster design, proportions, and centered foot position across all 8 frames.
Pure flat solid white background (#FFFFFF), generous spacing, NO grid lines, NO borders, NO text, NO watermarks, NO ground shadows.
```

### 模板 D：英雄专属大招 VFX 特效（纯黑底 · 4×3 网格 · 12 帧）
```text
2D game VFX skill explosion sprite sheet for Additive blending, strictly arranged in a clean 4 columns by 3 rows grid (12 frames total), high-contrast luminous Chinese fantasy Xianxia style, top-down view, centered in each cell.
Skill VFX: [专属大招分镜，例：Frames 1-4 swirling golden-red fire runes gathering; Frames 5-8 giant blazing fire lotus blooming and exploding outward; Frames 9-12 glowing fire petals and embers spiraling and fading out].
Vibrant neon glowing core with soft outer bloom, dramatic energy contrast.
Pure pitch-black background (#000000), NO characters, NO ground, NO grid lines, NO borders, NO text, NO watermarks, generous spacing between frames.
```
**中文版**：
```text
2D游戏技能大招特效序列帧雪碧图（用于Additive叠加发光），严格排列为4列3行共12帧，高饱和仙侠霓虹发光厚涂画风，俯视角，每帧特效绝对居中。
特效分镜：[前4帧起手聚气 → 中4帧核心图腾爆发 → 后4帧余波火星消散]。
发光核心极亮、边缘柔和羽化、色彩对比强烈。
纯黑底色（#000000），无人物、无地面、无网格线、无边框、无文字、无水印，帧与帧之间留足黑色间距。
```

### 模板 E：9 个状态小图标（纯白底 · 3×3 九宫格一次出完）
```text
2D mobile game status buff/debuff icon sheet, strictly arranged in a clean 3x3 grid (9 distinct square icons total), Q-version Chinese fantasy thick-painted UI icon style, bold dark outlines, glossy high-contrast readability at small size:
Row 1: (1) orange-red burning flame, (2) toxic green poison skull droplet, (3) pink cracked heart vulnerability target;
Row 2: (4) broken blue-silver shield armor break, (5) icy blue snowflake slow arrow, (6) frozen crystal ice block;
Row 3: (7) golden spinning dizzy stars stun, (8) glowing emerald-gold protective shield, (9) blazing red-gold lightning crit spark.
Pure flat solid white background (#FFFFFF), generous spacing, NO grid lines, NO text, NO watermarks.
```
