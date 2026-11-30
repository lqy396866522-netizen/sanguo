// ============================================================
// V2 核心类型定义（纯 TS，零引擎依赖）
// ============================================================

export type FactionId = 'immortal' | 'demon' | 'general' | 'strategist';
export type Rarity = 'R' | 'SR' | 'SSR';

/** V2 8 种清晰英雄定位 */
export type HeroRole =
  | 'main_dps'        // 主 C
  | 'single_dps'      // 单体副 C
  | 'aoe_dps'         // 群体副 C
  | 'rapid_dps'       // 速射副 C
  | 'burst_dps'       // 反应副 C（引爆）
  | 'control'         // 控制
  | 'buff_support'    // 增伤辅助
  | 'shield_support'; // 护盾辅助

export type RangeTier = 'short' | 'mid_short' | 'mid' | 'mid_long' | 'long' | 'ultra_long';
export type CastVisualType = 'beam' | 'projectile' | 'aura';

export type TraitColor = 'green' | 'blue' | 'red' | 'yellow' | 'purple' | 'white';
export type SkillEffectKind =
  | 'projectile'
  | 'aoe_blast'
  | 'beam'
  | 'chain'
  | 'rain'
  | 'knockback_wave'
  | 'buff_team'
  | 'heal_wall'
  | 'detonate_dot'
  | 'dot_zone';

/** V2 9 种通用状态（含城墙护盾与强制暴击） */
export type StatusKind =
  | 'burn'
  | 'poison'
  | 'vuln'
  | 'armor_break'
  | 'slow'
  | 'freeze'
  | 'stun'
  | 'shield'
  | 'force_crit';

/** V2 4 大核心反应 */
export type ReactionKind = 'poison_burst' | 'melt_shatter' | 'shatter_ice' | 'vuln_crit';

export interface SkillSpec {
  id: string;
  name: string;
  desc: string;
  cooldown: number;
  damageMult: number;        // 相对 ATK 的倍率（如 1.4 = 140%）
  kind: SkillEffectKind;
  count?: number;            // 弹道/跳跃/波次/剑数
  pierce?: number;           // 穿透数量
  radius?: number;           // AOE 半径
  knockback?: number;        // 击退像素
  status?: StatusKind;       // 附加状态
  statusDuration?: number;   // 状态时长（秒）
  statusValue?: number;      // 易伤/破甲/减速数值
  statusStacks?: number;     // 单次叠加层数（默认 1）
  dotZoneDuration?: number;  // 持续区域（如三昧真火 5s / 蚀骨漩涡 4s / 黄泉渡魂 5s）
  buffAtkPct?: number;       // 全队加攻（女帝圣旨）
  buffDuration?: number;
  forceCritDuration?: number;// 关羽大招 3s 必暴击
  cdReducePct?: number;      // 女帝大招全队减 CD 25%
  healWallPct?: number;      // 城墙回复比例
  shieldWallPct?: number;    // 城墙护盾比例
  executeThreshold?: number; // 斩杀血线
  executeMult?: number;      // 斩杀终伤倍率
  instaKillGruntBelow?: number; // 残血直接秒杀普通怪（如项羽/白起 <20%）
  centerBonusMult?: number;  // 中心额外倍率（如大圣法天象地中心 ×1.3）
  armorBreakBonusMult?: number; // 对破甲目标倍率（二郎天眼 ×1.2）
  bossBonusPct?: number;     // 对精英/Boss 额外终伤
  prioritizeBoss?: boolean;
  colorHex: string;
  sfx?: string;
}

export interface HeroConfig {
  id: string;
  name: string;
  title: string;
  faction: FactionId;
  rarity: Rarity;
  role: HeroRole;
  rangeTier: RangeTier;
  range: number;
  castVisual: CastVisualType;
  colorHex: string;
  baseAtk: number;
  atkGrowth: number;
  critRate: number;
  critDmg: number;
  attackInterval: number;
  passiveName: string;
  passiveDesc: string;
  basicAttack: SkillSpec;
  activeSkill: SkillSpec;
  ultimate: SkillSpec;
}

/** 词条效果（支持 48 张英雄专属 3 级线 + 5 张通用兜底词条 + 4 城墙 + 4 阵营羁绊） */
export interface TraitConfig {
  id: string;
  name: string;
  desc: string;
  levelDescs: [string, string, string]; // Lv1 / Lv2 / Lv3 精准描述
  color: TraitColor;
  maxStacks: number;
  heroId?: string;           // 绑定特定英雄（48张专属词条）
  isGeneric?: boolean;       // 5 张通用兜底词条
  requiredFaction?: FactionId; // 紫色羁绊词条所需激活阵营
  weatherTags?: string[];    // 匹配的天时名称（命中时权重 ×1.3）
  weight: number;
}

export interface TraitOffer {
  trait: TraitConfig;
  currentStacks: number;     // 当前等级（0~2），选中后变为 currentStacks + 1
  recommended: boolean;
  recommendReason?: string;
}

export type EnemyKind = 'grunt' | 'runner' | 'tank' | 'ranged' | 'elite' | 'boss';

export type MonsterArchetype = 'A1' | 'A2' | 'A3' | 'A4' | 'A5' | 'A6' | 'A7' | 'A8';
export type MonsterId =
  | 'M01' | 'M02' | 'M03' | 'M04' | 'M05'
  | 'M06' | 'M07' | 'M08' | 'M09' | 'M10'
  | 'M11' | 'M12' | 'M13' | 'M14' | 'M15'
  | 'M16' | 'M17' | 'M18' | 'M19' | 'M20';

export type MonsterAffix =
  | 'none'
  | 'wall_burn'        // 命中城墙附加灼烧
  | 'inspire_aura'     // 120px 内友军攻击 +10%
  | 'charge_dash'      // y<700 后 1.5s 速度 ×1.8
  | 'dodge_single'     // 30% 概率闪避单体弹道
  | 'slow_resist_50'   // 减速抗性 50%
  | 'knockback_immune' // 免疫击退
  | 'shield_guard'     // 受伤 -40%，AOE/穿透再 -20%
  | 'heavy_shield'     // 盾兵减伤，半血破盾后 5s 易伤 +20%
  | 'heal_aura'        // 150px 内友军每秒回复 3% 最大血量
  | 'drum_aura';       // 150px 内友军受伤 -15%

export type MonsterSlotKey = 'FD' | 'G' | 'Rn' | 'Cav' | 'T' | 'Sh' | 'Rg' | 'Md' | 'E' | 'Boss';
export type WaveKind = 'opening' | 'build' | 'pressure' | 'form' | 'release' | 'boss';

export interface MonsterTemplate {
  id: MonsterId;
  archetype: MonsterArchetype;
  legacyKind: EnemyKind;
  name: string;
  tier: 1 | 2 | 3;
  unlockChapter: number;
  /** 威胁成本 c（相对妖兵血量倍数；溃兵由预算公式反推） */
  c: number;
  /** 目标接敌耗时（秒），速度由 D / ttw 反推 */
  ttw: number;
  atkMult: number;
  def: number;
  attackRange: number;
  attackInterval: number;
  exp: number;
  radius: number;
  colorHex: string;
  affix: MonsterAffix;
}

export interface EnemyTemplate {
  kind: EnemyKind;
  name: string;
  hpMult: number;
  atkMult: number;
  def: number;
  speed: number;
  attackRange: number;
  attackInterval: number;
  exp: number;
  radius: number;
  colorHex: string;
}

export interface WaveSpawnGroup {
  kind: EnemyKind;
  monsterId?: MonsterId;
  count: number;
  interval: number;
  delay: number;
  /** 可选血量覆盖系数（用于释放波溃兵 f 反推与近卫精英 c=10） */
  cOverride?: number;
}

export interface WaveMeta {
  waveNo: number;
  kind: WaveKind;
  durationSec: number;
  spawnWindowSec: number;
  targetR: number;
  targetB: number;
  fodderF: number;
}

export type WeatherId =
  | 'clear'
  | 'night_fog'
  | 'thunderstorm'
  | 'scorching_sun'
  | 'harsh_winter'
  | 'gloomy_wind'
  | 'war_drum';

export interface StageConfig {
  id: number;
  name: string;
  chapter: number;
  recommendedPower: number;
  baseEnemyHp: number;
  baseEnemyAtk: number;
  waves: WaveSpawnGroup[][];
  waveMetas?: WaveMeta[];
  rewardGold: number;
  rewardExpPill: number;
  rewardStone: number;
  rewardGem: number;
  weatherId?: WeatherId;
  weatherName?: string;
  weatherDesc?: string;
  enemyTags?: string[];
  recommendedFactions?: FactionId[];
}

// ============================================================
// 局外存档与 V2 阵营羁绊类型
// ============================================================

export type SkillPointTarget = 'basic' | 'skill' | 'ult' | 'passive';

export interface HeroSaveState {
  id: string;
  level: number;
  tier: number;
  stars: number;
  shards: number; // V1 兼容镜像，同步 souls[`soul_${id}`]
  skillLv?: { basic: number; skill: number; ult: number; passive: number };
  skillPointTarget?: SkillPointTarget;
  isNew?: boolean;
}

export interface PlayerProfileSave {
  name: string;
  avatar: string;
  nobility: number;
  vip: number;
  vipExp: number;
  renamedCount: number;
  redeemedCodes?: string[];
}

export interface LineupPreset {
  name: string;
  heroIds: string[];
}

export interface StageSaveData {
  highestCleared: number;
  currentSelected: number;
  stars: Record<string, 1 | 2 | 3>;
  cleared: Record<string, boolean>;
  chapterChestClaimed: Record<string, boolean>;
  sweepUsedToday: number;
  repeatClearToday: number;
}

export interface GachaHistoryEntry {
  heroId: string;
  rarity: Rarity;
  poolId: string;
  ts: number;
}

export interface GachaPoolSaveState {
  pulls: number;
  sinceSSR: number;
  destinyHeroId?: string;
  history?: GachaHistoryEntry[];
}

export interface GachaSaveData {
  level: number;
  exp: number;
  totalPulls: number;
  freeUsedDayKey: number;
  skipAnim: boolean;
  newbieUsed?: boolean;
  pools: Record<string, GachaPoolSaveState>;
  milestoneClaimed: number[];
  levelRewardClaimed: number[];
  shopWeekKey?: number;
  shopBought?: Record<string, number>;
}

/** M4-4.6：集市单格存档 */
export interface MarketSlotSave {
  goodsId: string;
  sold: boolean;
}

/** M4-4.6：集市存档（货架由 dayKey + refreshCount 种子可复现） */
export interface MarketSaveData {
  /** 北京时间日期键，跨天重置 */
  dayKey: number;
  /** 当日已刷新次数（第 1 次免费） */
  refreshCount: number;
  slots: MarketSlotSave[];
}

// ==================== M4-4.9 活动框架 ====================

export interface ActivityStateSave {
  /** 任务进度（累计型累加；达成型取最大值） */
  taskProgress: Record<string, number>;
  taskClaimed: string[];
  milestoneClaimed: number[];
  /** 已做到期邮件结算 */
  settled: boolean;
}

export interface ActivitySaveData {
  states: Record<string, ActivityStateSave>;
}

// ==================== M4-4.8 战令（新官上任） ====================

export interface BattlePassSaveData {
  /** 赛季号（-1 = 尚未初始化） */
  seasonId: number;
  /** 当前赛季累计经验（封顶 满级×每级经验） */
  xp: number;
  /** 是否已购买本赛季进阶令 */
  paid: boolean;
  claimedFree: number[];
  claimedPaid: number[];
  /** 战令任务进度（每日/每周随周期重置） */
  taskProgress: Record<string, number>;
  taskDone: Record<string, boolean>;
  /** 最近一次滚动的北京时间日期键 / 周键 */
  dayKey: number;
  weekKey: number;
}

// ==================== M4-4.7 商城、首充、月卡与 VIP ====================

export type ShopOrderStatus = 'CREATED' | 'PAID' | 'DELIVERED' | 'CLOSED';

export interface ShopOrderRecord {
  orderId: string;
  productId: string;
  priceFen: number;
  status: ShopOrderStatus;
  createdAt: number;
}

export interface TriggerGiftState {
  /** 触发该礼包的关卡 */
  stageId: number;
  expireAt: number;
  bought: boolean;
}

export interface ShopSaveData {
  /** 当日计数所属的北京时间日期键 */
  dayKey: number;
  /** 累计真实支付金额（分），决定 VIP 等级 */
  totalPaidFen: number;
  /** 已享受过「首次购买赠送」的元宝档 */
  firstBought: string[];
  /** 最近订单（最多 50） */
  orders: ShopOrderRecord[];
  /** 已发货订单 ID（最近 200，幂等去重） */
  deliveredOrderIds: string[];
  monthCard: { expireDayKey: number; lastClaimDayKey: number };
  vipDailyClaimedDayKey: number;
  /** 当日是否已有真实支付（用于每日首充奖励） */
  paidDayKey: number;
  firstChargeClaimedDayKey: number;
  /** 当日已看广告领元宝次数 */
  adGemUsed: number;
  /** 当日兑换次数 */
  exchangeBought: Record<string, number>;
  /** 各关卡当前连败次数 */
  stageFails: Record<string, number>;
  /** 当日已触发过礼包的关卡 */
  triggeredStagesToday: string[];
  triggerGifts: Record<string, TriggerGiftState>;
}

export type PayResult =
  | { status: 'paid'; transactionId: string }
  | { status: 'cancelled' }
  | { status: 'failed'; message: string };

/**
 * 支付提供者（本期仅 MockPaymentProvider；真实实现 = 云函数 `pay` + 虚拟支付 2.0，需企业/个体户主体与版号）。
 * ⚠️ 真实上线时价格必须以服务端商品表为准，客户端传入的 priceFen 仅用于展示与本地校验。
 */
export interface IPaymentProvider {
  isAvailable(): boolean;
  createOrder(productId: string, priceFen: number): Promise<{ ok: true; orderId: string } | { ok: false; message: string }>;
  pay(orderId: string): Promise<PayResult>;
  /** 服务端确认已支付的订单（用于掉单补发） */
  listPaidOrders(): Promise<Array<{ orderId: string; productId: string; priceFen: number }>>;
}

// ==================== M4-4.3 兵营与守城兵 ====================

export type TroopId = 'shield' | 'archer' | 'heavy';

export interface BarracksSaveData {
  /** 各兵种库存 */
  stock: Partial<Record<TroopId, number>>;
  /** 下一场战斗计划携带数量 */
  carry: Partial<Record<TroopId, number>>;
  /** 已投入当前战斗的兵（开局扣除后写入；结算时返还一半并清空） */
  inBattle: Partial<Record<TroopId, number>>;
}

// ==================== M4-4.2 书院研究 ====================

export type ResearchId =
  | 'war_perk_refresh'
  | 'war_perk_lock'
  | 'war_command'
  | 'war_focus'
  | 'war_start_cmd'
  | 'sky_observe'
  | 'sky_avoid'
  | 'eco_farm'
  | 'eco_hoard'
  | 'eco_thrift';

export type ResearchBranch = 'war' | 'sky' | 'eco';

export interface ResearchSaveData {
  levels: Partial<Record<ResearchId, number>>;
}

/** 战斗开局读取的研究加成（BattleWorld 构造时一次性读入） */
export interface ResearchBattleBonus {
  perkFreeRefreshExtra: number;
  perkLockMax: number;
  commandRegenPct: number;
  focusCooldownReduce: number;
  startCommandExtra: number;
  weatherObservePct: number;
  weatherAvoidPct: number;
}

// ==================== M4-4.10 云存档与排行榜 ====================

export type RankBoardId = 'power' | 'stage';

/** 本地保存的云同步元信息（不参与存档变更哈希） */
export interface CloudMetaSaveData {
  deviceId: string;
  /** 最近一次成功同步时云端版本号 */
  syncedRevision: number;
  /** 最近一次成功同步时本地存档哈希 */
  syncedHash: string;
  lastSyncAt: number;
  /** 上传失败待重试 */
  pendingPush: boolean;
  /** 各榜最近一次成功上报的分值与时间 */
  lastSubmit: Partial<Record<RankBoardId, { score: number; at: number }>>;
  /** 各榜已结算的周键 */
  settledWeek: Partial<Record<RankBoardId, number>>;
}

/** 云存档摘要（冲突弹窗对比用） */
export interface CloudSaveSummary {
  power: number;
  maxClearedStage: number;
  name: string;
  savedAt: number;
}

/** 云端存档信封 */
export interface CloudSaveEnvelope {
  uid: string;
  /** 云端单调递增版本号（乐观锁） */
  revision: number;
  deviceId: string;
  savedAt: number;
  summary: CloudSaveSummary;
  data: PlayerSaveData;
}

export type CloudPushResult =
  | { ok: true; revision: number }
  | { ok: false; reason: 'conflict'; remote: CloudSaveEnvelope }
  | { ok: false; reason: 'unavailable' };

/**
 * 云存档提供者（真实实现：wx.cloud 云函数；测试：MockCloudProvider）。
 * ⚠️ 真实云端必须以云端存档重算战力/关卡，不得信任客户端自报值。
 */
export interface ICloudSaveProvider {
  isAvailable(): boolean;
  pull(uid: string): Promise<CloudSaveEnvelope | null>;
  /** expectedRevision 为本地已知云端版本；0 表示首次上传 */
  push(uid: string, envelope: Omit<CloudSaveEnvelope, 'revision'>, expectedRevision: number): Promise<CloudPushResult>;
}

export interface RankEntry {
  uid: string;
  name: string;
  score: number;
  at: number;
}

export interface RankSubmitInput {
  uid: string;
  name: string;
  score: number;
  /** 北京时间周键（周一 0:00 起） */
  weekKey: number;
  at: number;
}

/** 排行榜提供者（好友榜由开放数据域另行接入，本期仅预留） */
export interface IRankProvider {
  isAvailable(): boolean;
  submitScore(board: RankBoardId, input: RankSubmitInput): Promise<boolean>;
  fetchTop(board: RankBoardId, weekKey: number, limit: number): Promise<RankEntry[]>;
  /** 指定周内某玩家名次（1 起），未上榜返回 null */
  fetchMy(board: RankBoardId, uid: string, weekKey: number): Promise<{ rank: number; score: number } | null>;
}

export type CloudSyncStatus = 'noop' | 'pushed' | 'pulled' | 'conflict' | 'offline' | 'error';

export interface CloudSyncResult {
  status: CloudSyncStatus;
  message: string;
  local?: CloudSaveSummary;
  remote?: CloudSaveSummary;
}

export interface IdleSaveData {
  lastClaimAt: number;
  fastAdUsedToday: number;
  fastGemUsedToday: number;
}

export interface WallSaveData {
  lv: number;
  traps: (string | null)[];
  /** 城主爵位等级（1~9） */
  nobilityLv?: number;
  /** 最近领取每日俸禄的北京时间日期键（YYYY-MM-DD） */
  lastSalaryDay?: string;
}

export interface TasksSaveData {
  guideStep: number;
  guideTaskIdx: number;
  daily: Record<string, number>;
}

export interface PlayerSettings {
  music: boolean;
  sfx: boolean;
  vibrate: boolean;
  powerSave: boolean;
  speed: 1 | 2 | 3 | 6;
  autoBattle: boolean;
  autoPerk: boolean;
  autoUlt: boolean;
  heroViewMode: 'list' | 'grid';
  collapseLeftEvents: boolean;
  collapsePerkPanel: boolean;
}

export interface DailySaveData {
  dayKey: number;
  resetAt: number;
  adCounts: Record<string, number>;
  skipConfirmKeys: string[];
  taskProgress?: Record<string, number>;
  taskClaimed?: string[];
  activity?: number;
  chestClaimed?: number[];
}

export interface SigninSaveData {
  loginDays: number;
  lastLoginDayKey: number;
  newbieClaimed: number[];
  monthlyCycleCount: number;
  monthlySignedDays: number;
  monthlyLastSignDayKey: number;
}

export interface PlayerSaveData {
  version: number;
  // ---- V2 核心元数据 ----
  uid?: string;
  createdAt?: number;
  updatedAt?: number;
  lastLoginAt?: number;
  lastActiveAt?: number;
  checksum?: string;

  // ---- V2 全量结构化数据（全面采纳 V1 口径） ----
  profile?: PlayerProfileSave;
  resources?: Record<string, number>;
  souls?: Record<string, number>;
  lineups?: { current: number; presets: LineupPreset[] };
  stage?: StageSaveData;
  gacha?: GachaSaveData;
  idle?: IdleSaveData;
  wall?: WallSaveData;
  tasks?: TasksSaveData;
  bag?: Record<string, number>;
  settings?: PlayerSettings;
  daily?: DailySaveData;
  /** M3-3.1：每套典故已领取的收藏奖励最高阶数（0~3） */
  loreCollectionClaimed?: Record<string, number>;
  /** M3-3.2：图鉴领取记录 */
  codex?: CodexSaveData;
  /** M3-3.3：门客大师三线已领取最高阶数 */
  heroMasterClaimed?: HeroMasterClaimMap;
  /** M3-3.5：主公技与装配槽位 */
  lordSkills?: LordSkillSaveData;
  /** M4-4.1：城镇 9 建筑与建造队列 */
  town?: TownSaveData;
  /** M4-4.4：7/30 日签到数据 */
  signin?: SigninSaveData;
  /** M4-4.5：收件箱邮件数据 */
  mails?: MailSaveData;
  /** M4-4.6：集市商店当日货架 */
  market?: MarketSaveData;
  /** M4-4.10：云存档同步与排行榜上报元信息 */
  cloud?: CloudMetaSaveData;
  /** M4-4.2：书院研究等级 */
  research?: ResearchSaveData;
  /** M4-4.3：守城兵营库存与携带方案 */
  barracks?: BarracksSaveData;
  /** M4-4.7：商城、订单、月卡、VIP 与触发礼包 */
  shop?: ShopSaveData;
  /** M4-4.8：战令（新官上任）赛季进度 */
  pass?: BattlePassSaveData;
  /** M4-4.9：活动框架（各活动进度与领取状态） */
  activity?: ActivitySaveData;

  // ---- V1 兼容镜像字段（渐进过渡，由 SaveMigrator.syncLegacyAndV2 保持同步） ----
  gold: number;
  gem: number;
  expPill: number;
  stone: number;
  wallLevel: number;
  maxClearedStage: number;
  currentStage: number;
  heroes: Record<string, HeroSaveState>;
  team: string[];
  pitySrCount: number;
  pitySsrCount: number;
  totalPulls: number;
  lastIdleClaimMs: number;
  claimedMilestones: number[];
}

export interface BondActivation {
  faction: FactionId;
  count: number;
  tier: 2 | 3 | 4;
  label: string;
  effectDesc: string;
}

/** V2 4 阵营独立羁绊汇总 */
export interface TeamBondSummary {
  counts: Record<FactionId, number>;
  activations: BondActivation[];
  // 仙神 2/3/4
  immortalUltCdReduce: number;      // 0.08
  immortalSkillCdReduce: number;    // 0.15
  immortalUltAtkSpeedBuff: number;  // 0.20 (大招后 3s)
  // 妖灵 2/3/4
  demonDotDurationPct: number;      // 0.30
  demonDotDmgPct: number;           // 0.30
  demonDeathExplodeMult: number;    // 0.80
  // 名将 2/3/4
  generalCritRate: number;          // 0.10
  generalCritDmg: number;           // 0.30
  generalLowHpDmgPct: number;       // 0.40 (<30%)
  // 奇谋 2/3/4
  strategistRadiusPct: number;      // 0.15
  strategistControlBoost: number;   // 0.20
  strategistControlDurBonus: number;// 1.0s
  strategistActiveReduceUlt: boolean; // 每4次主动技，下次大招CD-3s
}

export type LoreBondId =
  | 'lore_havoc_heaven'
  | 'lore_fengshen'
  | 'lore_west_demons'
  | 'lore_gods_of_war'
  | 'lore_heroines'
  | 'lore_strategists';

export interface LoreBondEffects {
  teamAtkPct?: number;
  critRate?: number;
  critDmg?: number;
  finalDmgPct?: number;
  atkSpeedPct?: number;
  skillDmgPct?: number;
  skillCdReduce?: number;
  dotDmgPct?: number;
  statusTargetDmgPct?: number;
  statusDurPct?: number;
  ultHealWallPct?: number;
  expMultBonus?: number;
}

export interface LoreCollectionTierConfig {
  tier: 1 | 2 | 3;
  label: string;
  reqOwned: number;
  reqStars: number;
  atkPct: number;
  wallHpPct: number;
  rewardGem: number;
}

export interface LoreBondConfig {
  id: LoreBondId;
  name: string;
  storyDesc: string;
  heroIds: string[];
  tier2Desc: string;
  tier3Desc: string;
  effects2: LoreBondEffects;
  effects3: LoreBondEffects;
  collectionTiers: LoreCollectionTierConfig[];
}

export interface LoreBondActivation {
  id: LoreBondId;
  name: string;
  deployedCount: number;
  requiredTotal: number;
  tier: 0 | 2 | 3;
  effectDesc: string;
}

export interface LoreCollectionStatus {
  id: LoreBondId;
  name: string;
  ownedCount: number;
  totalMembers: number;
  totalStars: number;
  achievedTier: 0 | 1 | 2 | 3;
  claimedTier: number;
  claimableGem: number;
  atkPct: number;
  wallHpPct: number;
}

export interface LoreBondSummary {
  activations: LoreBondActivation[];
  activeList: LoreBondActivation[];
  collections: LoreCollectionStatus[];
  collectionAtkPct: number;
  collectionWallHpPct: number;
  totalClaimableGem: number;
  // 上阵典故汇总实战加成
  teamAtkPct: number;
  critRate: number;
  critDmg: number;
  finalDmgPct: number;
  atkSpeedPct: number;
  skillDmgPct: number;
  skillCdReduce: number;
  dotDmgPct: number;
  statusTargetDmgPct: number;
  statusDurPct: number;
  ultHealWallPct: number;
  expMultBonus: number;
}

export interface CodexSaveData {
  heroClaimed: string[];
  milestoneClaimed: number[];
  enemyClaimed: string[];
}

export interface CodexMilestoneConfig {
  count: number;
  rewards: Record<string, number>;
  desc: string;
}

export interface EnemyWeaknessMeta {
  monsterId: MonsterId;
  spritePath: string;
  mechanism: string;
  weakness: string;
  counterHeroes: string[];
}

export interface CodexFactionCollectionStatus {
  faction: FactionId;
  ownedCount: number;
  totalCount: number;
  atkPct: number;
  wallHpPct: number;
}

export interface CodexSummary {
  ownedHeroCount: number;
  totalHeroCount: number;
  factionBonus: CodexFactionCollectionStatus[];
  factionAtkPct: number;
  factionWallHpPct: number;
  claimableHeroes: string[];
  claimableHeroGem: number;
  claimableMilestones: number[];
  unlockedEnemyCount: number;
  totalEnemyCount: number;
  maxReachChapter: number;
  claimableEnemies: MonsterId[];
  totalClaimableCount: number;
}

export type HeroMasterTrack = 'level' | 'stars' | 'tier';

export type HeroMasterClaimMap = Record<HeroMasterTrack, number>;

export interface HeroMasterTierConfig {
  track: HeroMasterTrack;
  stage: number;
  threshold: number;
  atkPct: number;
  critRate: number;
  critDmg: number;
  wallHpPct: number;
  rewards: Record<string, number>;
  rewardDesc: string;
}

export interface HeroMasterTrackStatus {
  track: HeroMasterTrack;
  label: string;
  currentValue: number;
  achievedStage: number;
  claimedStage: number;
  maxStage: number;
  nextThreshold: number | null;
  claimableStages: number[];
  atkPct: number;
  critRate: number;
  critDmg: number;
  wallHpPct: number;
}

export interface HeroMasterSummary {
  tracks: Record<HeroMasterTrack, HeroMasterTrackStatus>;
  totalAtkPct: number;
  totalCritRate: number;
  totalCritDmg: number;
  totalWallHpPct: number;
  totalClaimableStages: number;
}

export type LordSkillId = 'drum' | 'focus_boost' | 'iron_wall' | 'thunder' | 'soul_banner';

export interface LordSkillConfig {
  id: LordSkillId;
  name: string;
  shortName: string;
  costCommand: number;
  cooldown: number;
  maxLevel: number;
  colorHex: string;
  descTemplate: string;
}

export interface LordSkillSaveData {
  equipped: LordSkillId[];
  levels: Record<LordSkillId, number>;
}

export interface LordSkillRuntime {
  id: LordSkillId;
  name: string;
  shortName: string;
  level: number;
  costCommand: number;
  cooldown: number;
  cdRemaining: number;
  colorHex: string;
}

export type TownBuildingId =
  | 'mansion'
  | 'academy'
  | 'recruit'
  | 'market'
  | 'lumber'
  | 'iron'
  | 'bank'
  | 'granary'
  | 'barracks';

export type TownBuildingCategory = 'core' | 'resource' | 'feature';

export interface TownBuildingConfig {
  id: TownBuildingId;
  name: string;
  category: TownBuildingCategory;
  maxLevel: number;
  produceResource?: 'wood' | 'iron' | 'coin' | 'food';
  baseRatePerHour?: number;
  iconKey: string;
  colorHex: string;
  desc: string;
}

export interface TownBuildQueueItem {
  buildingId: TownBuildingId;
  targetLevel: number;
  startAtMs: number;
  endAtMs: number;
}

export interface TownSaveData {
  levels: Record<TownBuildingId, number>;
  lastCollectAt: Record<string, number>;
  queues: TownBuildQueueItem[];
}

export interface TownBuildingSummary {
  id: TownBuildingId;
  name: string;
  category: TownBuildingCategory;
  level: number;
  maxLevel: number;
  produceResource?: 'wood' | 'iron' | 'coin' | 'food';
  ratePerHour: number;
  pendingAmount: number;
  upgradingItem: TownBuildQueueItem | null;
  remainSec: number;
  upgradeCost: { coin: number; wood: number; iron: number };
  upgradeDurationSec: number;
  canUpgrade: boolean;
  blockReason?: string;
}

export interface TownSummary {
  maxQueues: number;
  activeQueues: TownBuildQueueItem[];
  buildings: TownBuildingSummary[];
  totalPendingByResource: Record<string, number>;
  hasPendingResources: boolean;
  hasReadyToCollect: boolean;
  mansionWallHpPct: number;
  mansionOutputPct: number;
}

export interface DailyTaskConfig {
  id: string;
  title: string;
  metricKey: string;
  target: number;
  activity: number;
  route: 'hall' | 'team' | 'gacha' | 'wall' | 'town' | 'battle';
  rewards: Record<string, number>;
  rewardDesc: string;
}

export interface DailyActivityChestConfig {
  threshold: number;
  rewards: Record<string, number>;
  desc: string;
}

export interface DailyTaskItemStatus {
  config: DailyTaskConfig;
  progress: number;
  completed: boolean;
  claimed: boolean;
}

export interface DailyTaskSummary {
  activity: number;
  maxActivity: number;
  tasks: DailyTaskItemStatus[];
  chests: Array<DailyActivityChestConfig & { reached: boolean; claimed: boolean }>;
  claimableTaskCount: number;
  claimableChestCount: number;
  totalClaimable: number;
}

export interface SigninRewardItem {
  day: number;
  rewards: Record<string, number>;
  desc: string;
  highlight?: boolean;
}

export interface SigninSummary {
  loginDays: number;
  newbieItems: Array<SigninRewardItem & { unlocked: boolean; claimed: boolean }>;
  newbieClaimableDays: number[];
  newbieAllClaimed: boolean;
  monthlySignedDays: number;
  monthlyCycleCount: number;
  monthlyCanSignToday: boolean;
  monthlyMakeupCount: number;
  monthlyItems: Array<SigninRewardItem & { signed: boolean; isToday: boolean }>;
  totalClaimable: number;
}

export type MailType = 'system' | 'rank' | 'activity' | 'compensate';

export interface MailItem {
  mailId: string;
  type: MailType;
  title: string;
  content: string;
  sender: string;
  attachments: Record<string, number>;
  createdAt: number;
  expireAt: number;
  read: boolean;
  claimed: boolean;
}

export interface MailSaveData {
  items: MailItem[];
  deliveredIds: string[];
  ackedGlobalIds: string[];
}

export interface MailSummary {
  items: MailItem[];
  unreadCount: number;
  claimableCount: number;
  redDotCount: number;
  autoConvertedExpiredCount: number;
}

export interface IMailProvider {
  fetchPendingMails(uid: string, ackedGlobalIds: string[]): Promise<Array<Omit<MailItem, 'read' | 'claimed'>>>;
  ackMailPulled?(uid: string, mailIds: string[]): Promise<void>;
}

export interface GachaPullItem {
  heroId: string;
  rarity: Rarity;
  isNew: boolean;
  shardsGained: number;
  sealGained?: number;
  anySoulGained?: number;
}

// ============================================================
// 战斗运行时与事件类型
// ============================================================

export interface HeroRuntime {
  slotIndex: number;
  config: HeroConfig;
  save: HeroSaveState;
  x: number;
  y: number;
  baseAtk: number;
  finalAtk: number;
  critRate: number;
  critDmg: number;
  attackTimer: number;
  skillTimer: number;
  ultTimer: number;
  skillCooldownMax: number;
  ultCooldownMax: number;
  ultReady: boolean;         // 手动模式下大招就绪高亮标志
  totalDamage: number;
  ultCastCount: number;
  killCount: number;         // M2-14 详细战报：击杀数
  controlTriggerCount: number; // M2-14 详细战报：控制触发次数
  healOrShieldAmount: number;  // M2-14 详细战报：城墙治疗与护盾贡献

  // V2 英雄专属被动动态状态
  wukongBasicBuffTimer: number;   // 棍扫千军后 4s 普攻+35%
  guanyuCritStacks: number;       // 义薄云天暴击叠层（最多3层，4s）
  guanyuCritTimer: number;
  guanyuForceCritTimer: number;   // 武圣降临 3s 必暴击
  baiqiKillSpeedTimer: number;    // 杀神击杀精英/Boss后 3s 攻速+40%
  mulanHitCounter: number;        // 巾帼不让连续命中计数
  libaiDrunkCycle: number;        // 醉里挑灯 5s 周期计时
  libaiDrunkTimer: number;        // 微醺 2s 期间暴击率+25%
}

export interface StatusInstance {
  remaining: number;
  value: number;
  stacks: number;
  tickTimer?: number;
  sourceAtk?: number;
  sourceHeroSlot?: number;
}

export interface EnemyRuntime {
  uid: number;
  kind: EnemyKind;
  monsterId: MonsterId;
  archetype: MonsterArchetype;
  affix: MonsterAffix;
  isFodder: boolean;
  name: string;
  x: number;
  y: number;
  spawnY: number;
  hp: number;
  maxHp: number;
  shieldHp: number;
  maxShieldHp: number;
  atk: number;
  def: number;
  speed: number;
  attackRange: number;
  attackInterval: number;
  attackTimer: number;
  exp: number;
  radius: number;
  colorHex: string;
  statuses: Partial<Record<StatusKind, StatusInstance>>;
  freezeImmuneUntil: number;     // 同一目标 5s 内只能冻一次
  stunImmuneUntil: number;       // 同一目标 4s 内只能晕一次
  meltCooldownUntil: number;     // 冰火碎裂同一目标 3s 内一次
  dashed?: boolean;
  dashTimer?: number;
  shieldBroken?: boolean;
  shieldBrokenUntil?: number;
  aoeImmuneUntil?: number;
  bossPhase?: 1 | 2 | 3;
  auraAtkBonus?: number;
  auraDmgReduce?: number;
  leakedExpGiven?: boolean;
}

export interface ProjectileRuntime {
  uid: number;
  heroId: string;
  slotIndex: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  speed: number;
  damageMult: number;
  isUlt: boolean;
  isBasic: boolean;
  pierceLeft: number;
  hitEnemyIds: Set<number>;
  radius: number;
  colorHex: string;
  spec: SkillSpec;
  forceCrit?: boolean;
  life: number;
}

export interface DotZoneRuntime {
  uid: number;
  heroId: string;
  slotIndex: number;
  x: number;
  y: number;
  radius: number;
  remaining: number;
  tickTimer: number;
  spec: SkillSpec;
  isUlt: boolean;
}

export type BattleStatus = 'running' | 'choosing_trait' | 'victory' | 'defeat';

export type BattleEvent =
  | { type: 'damage'; x: number; y: number; amount: number; isCrit: boolean; isUlt: boolean; heroId: string; enemyUid: number }
  | { type: 'reaction'; kind: ReactionKind; x: number; y: number; damage: number; label: string; colorHex: string }
  | { type: 'hero_attack'; heroId: string; slotIndex: number }
  | {
      type: 'skill_cast';
      heroId: string;
      slotIndex: number;
      skillName: string;
      isUlt: boolean;
      kind: SkillEffectKind;
      castVisual: CastVisualType;
      x: number;
      y: number;
      targetX: number;
      targetY: number;
      radius: number;
      colorHex: string;
      sfx?: string;
    }
  | { type: 'enemy_kill'; x: number; y: number; exp: number; kind: EnemyKind }
  | { type: 'wall_hit'; damage: number; wallHp: number; wallMaxHp: number; absorbed: number }
  | { type: 'wall_heal'; amount: number; shield: number }
  | { type: 'level_up'; level: number; offers: TraitOffer[] }
  | { type: 'wave_start'; wave: number; totalWaves: number; hasBoss: boolean; waveKind?: WaveKind; bannerText?: string }
  | { type: 'battle_end'; victory: boolean };

export interface DpsEntry {
  heroId: string;
  name: string;
  faction: FactionId;
  role: HeroRole;
  level: number;
  damage: number;
  share: number;
  kills: number;
  ultCasts: number;
  controlTriggers: number;
  healOrShield: number;
}
