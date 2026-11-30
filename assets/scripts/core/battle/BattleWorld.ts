import { BALANCE, calcWaveHpScale } from './BudgetCalc.ts';
import {
  calcEffectiveMarchDist,
  calcMonsterSpeedFromTtw,
  LEGACY_KIND_TO_MONSTER_ID,
  MONSTER_TEMPLATES,
  resolveChapterSlotMonsters,
} from '../configs/MonsterConfigs.ts';
import { getStageConfig } from '../configs/StageConfigs.ts';
import { HERO_MAP } from '../configs/HeroConfigs.ts';
import { DEFAULT_LORD_SKILLS_EQUIPPED, LORD_SKILL_MAP } from '../configs/LordSkillConfigs.ts';
import { getWeatherConfig, type WeatherConfig } from '../configs/WeatherConfigs.ts';
import {
  BOND_TRAIT_CONFIGS,
  GENERIC_TRAIT_CONFIGS,
  HERO_TRAIT_CONFIGS,
  TRAIT_MAP,
  WALL_TRAIT_CONFIGS,
} from '../configs/TraitConfigs.ts';
import { getSkillLevelCdFactor, getSkillLevelDamageMult } from '../meta/GrowthSystem.ts';
import { applyWeatherResearch } from '../meta/ResearchSystem.ts';
import { SeededRng } from '../SeededRng.ts';
import type {
  BattleEvent,
  BattleStatus,
  DotZoneRuntime,
  DpsEntry,
  EnemyKind,
  EnemyRuntime,
  HeroRuntime,
  HeroSaveState,
  LordSkillId,
  LordSkillRuntime,
  LoreBondSummary,
  MonsterId,
  ProjectileRuntime,
  ReactionKind,
  ResearchBattleBonus,
  SkillSpec,
  StageConfig,
  StatusKind,
  TeamBondSummary,
  TraitConfig,
  TraitOffer,
  WaveKind,
  WeatherId,
} from '../types.ts';

export const BATTLE_WIDTH = 680;
export const BATTLE_HEIGHT = 960;
export const WALL_Y = 140;
export const HERO_Y = 68;
export const HERO_SLOT_XS = [100, 220, 340, 460, 580];
export const MAX_BATTLE_LEVEL = 16;
export const MAX_SUB_DT = 0.05; // M2-14 定长子步长，保证 x1/x2/x3 同种子零漂移
export const BOSS_ENRAGE_HP_RATIO = 0.35;
export const FOCUS_DURATION = 4.0;
export const FOCUS_COOLDOWN = 8.0;
export const FOCUS_VULN_BONUS = 0.15;
export const FOCUS_KILL_CD_REFUND = 2.0;

/** v2 局内经验曲线（目标 16 次升级总需约 800 经验，对齐全局约 880 经验产出） */
export function nextBattleLevelExp(level: number): number {
  return Math.round(20 + 5.5 * Math.max(1, Math.floor(level)));
}

export interface BattleInitInput {
  stageId: number;
  teamSaves: HeroSaveState[];
  bonds: TeamBondSummary;
  loreBonds?: LoreBondSummary;
  codexAtkPct?: number;
  masterBonus?: { atkPct: number; critRate: number; critDmg: number };
  lordSkills?: { equipped: LordSkillId[]; levels: Record<LordSkillId, number> };
  wallMaxHp: number;
  wallDamageReduce: number;
  heroAtkCalculator: (save: HeroSaveState) => number;
  autoUlt?: boolean;
  allowAdPerkActions?: boolean;
  weatherOverride?: WeatherId;
  /** M4-4.2：书院研究加成（局内词条/军令/集火/天时） */
  research?: ResearchBattleBonus;
  /** M4-4.3：守城兵开局护盾（占城墙最大血量比例） */
  startWallShieldPct?: number;
  seed?: number;
  /** 离线校准用：靶场木桩模式或临时覆盖参数 */
  rangeTestMode?: boolean;
  hpBaseOverride?: number;
  bossCOverride?: number;
}

interface PendingSpawn {
  time: number;
  kind: EnemyKind;
  monsterId: MonsterId;
  cOverride?: number;
  hpMult: number;
}

/** 4 大反应的视觉配色与名称 */
const REACTION_META: Record<ReactionKind, { label: string; colorHex: string }> = {
  poison_burst: { label: '【毒爆!】', colorHex: '#34D399' },
  melt_shatter: { label: '【冰火碎裂!】', colorHex: '#FB923C' },
  shatter_ice: { label: '【碎冰!】', colorHex: '#7DD3FC' },
  vuln_crit: { label: '【天威易伤!】', colorHex: '#F472B6' },
};

/**
 * 反应搭档映射（用于升级 3 选 1 词条智能「推荐」判断）
 */
const REACTION_PAIRS: Array<[string, string]> = [
  ['baigu', 'panguan'],
  ['nezha', 'panguan'],
  ['taiyin', 'nezha'],
  ['taiyin', 'niumowang'],
  ['taiyin', 'wukong'],
  ['daji', 'guanyu'],
  ['daji', 'xiangyu'],
  ['daji', 'mulan'],
];

/**
 * V2 竖屏守城肉鸽核心战斗引擎（纯 TS，零 Cocos 依赖）
 * - 4 大严谨乘区（加攻区相加 / 易伤区取最高 / 暴击区上限75% / 终伤区克制相乘）
 * - 9 状态与免疫机制 + 4 大元素反应 + 16 个专属被动天赋 + 4 阵营 2/3/4 羁绊 + 手自动大招
 */
export class BattleWorld {
  readonly stage: StageConfig;
  readonly weather: WeatherConfig;
  readonly bonds: TeamBondSummary;
  readonly loreBonds?: LoreBondSummary;
  readonly masterBonus?: { atkPct: number; critRate: number; critDmg: number };
  readonly rng: SeededRng;
  private loreUltHealCd = 0;

  status: BattleStatus = 'running';
  autoUlt = true;
  elapsed = 0;

  // M2-13 集火号令状态（8s CD，4s 持续，易伤保底 +15%，提前击杀返 2s CD）
  focusTargetUid: number | null = null;
  focusRemaining = 0;
  focusCooldown = 0;

  // M3-3.5 主公技与军令系统
  command = 30;
  readonly commandMax = 100;
  lordSkillSlots: LordSkillRuntime[] = [];
  private lordDrumTimer = 0;
  private lordDrumAtkPct = 0;
  private lordDrumSpeedPct = 0;
  private lordBannerCritTimer = 0;
  private lordBannerCritRate = 0;
  private lordFocusVulnTimer = 0;
  private lordFocusVulnBonus = 0;

  // 城墙状态（护盾取最高不叠加）
  wallHp: number;
  wallMaxHp: number;
  wallShield = 0;
  readonly wallDamageReduce: number;
  revived = false;

  // 战局统计（用于结算诊断与战报）
  killCount = 0;
  controlAppliedCount = 0;

  // 局内升级与 6 色词条池（封顶 Lv.15）
  battleLevel = 1;
  exp = 0;
  expToNext = nextBattleLevelExp(1);
  pendingOffers: TraitOffer[] = [];
  selectedTraits: Record<string, number> = {};
  perkFreeRefreshLeft = 1;
  /** 词条可同时锁定的最大张数（书院【去芜存菁】后为 2） */
  perkLockMax = 1;
  /** 军令自然恢复倍率（书院【军令如山】） */
  private commandRegenMult = 1;
  /** 集火冷却时长（书院【号令三军】可缩短） */
  focusCooldownMax = FOCUS_COOLDOWN;
  perkAdRefreshLeft = 2;
  perkTakeAllUsed = false;
  readonly allowAdPerkActions: boolean;
  private wallRegenTimer = 0;

  // 团队动态增益
  teamBuffAtkPct = 0;            // 女帝圣旨天威加攻
  teamBuffTimer = 0;
  immortalUltSpeedTimer = 0;     // 仙神 4 人羁绊：大招后 3s 全队攻速 +20%
  zhugeRangeStacks = 0;          // 诸葛被动：全队技能范围 +5% × 层（最多3层，6s）
  zhugeRangeTimer = 0;
  strategistActiveCounter = 0;   // 奇谋 4 人羁绊：每 4 次主动技，全队大招 CD -3s
  private wuzetianPassiveAtkPct = 0; // 女帝被动：不同阵营友军每名 +3% 攻击
  private lastVulnCritFxTime = -10;  // 节流天威易伤飘字

  // 波次控制（v2 固定时间轴推波、三波型与压力峰监控）
  waveIndex = 0;
  readonly totalWaves: number;
  waveElapsed = 0;
  currentWaveKind: WaveKind = 'opening';
  currentWaveDuration = BALANCE.waveSec;
  private waveQueue: PendingSpawn[] = [];
  private hpBase: number;
  private bossCOverride?: number;
  readonly rangeTestMode: boolean;

  // v2 监控与防崩盘状态
  peakAliveEnemies = 0;
  leakedCount = 0;
  bossSpawnedAt = -1;
  bossKilledAt = -1;
  bossOvertimeTicks = 0;
  downAssistTriggered = 0;
  private consecutiveHighPi = 0;
  private nextWaveSoftMult = 1.0;
  private nextWaveIntervalMult = 1.0;
  private currentWaveTargetHpPool = 1;
  private auraRefreshTimer = 0;
  private wallBurnRemaining = 0;
  private wallBurnDps = 0;
  private wallBurnTick = 0;
  killDepthByKind: Record<WaveKind, { sum: number; count: number }> = {
    opening: { sum: 0, count: 0 },
    build: { sum: 0, count: 0 },
    pressure: { sum: 0, count: 0 },
    form: { sum: 0, count: 0 },
    release: { sum: 0, count: 0 },
    boss: { sum: 0, count: 0 },
  };

  // 实体集合
  heroes: HeroRuntime[] = [];
  enemies: EnemyRuntime[] = [];
  projectiles: ProjectileRuntime[] = [];
  dotZones: DotZoneRuntime[] = [];
  private nextUid = 1;

  // 统计（用于平衡校验与战报）
  reactionCounts: Record<ReactionKind, number> = {
    poison_burst: 0,
    melt_shatter: 0,
    shatter_ice: 0,
    vuln_crit: 0,
  };

  private eventQueue: BattleEvent[] = [];

  constructor(input: BattleInitInput) {
    this.stage = getStageConfig(input.stageId);
    const research = input.research;
    this.weather = applyWeatherResearch(
      getWeatherConfig(input.weatherOverride ?? this.stage.weatherId),
      research?.weatherObservePct ?? 0,
      research?.weatherAvoidPct ?? 0,
    );
    if (research) {
      this.perkFreeRefreshLeft += Math.max(0, Math.floor(research.perkFreeRefreshExtra));
      this.perkLockMax = Math.max(1, Math.floor(research.perkLockMax));
      this.commandRegenMult = 1 + Math.max(0, research.commandRegenPct);
      this.focusCooldownMax = Math.max(2, FOCUS_COOLDOWN - Math.max(0, research.focusCooldownReduce));
      this.command = Math.min(this.commandMax, this.command + Math.max(0, research.startCommandExtra));
    }
    this.bonds = input.bonds;
    this.loreBonds = input.loreBonds;
    this.masterBonus = input.masterBonus;
    this.rng = new SeededRng(input.seed ?? Date.now());
    this.autoUlt = input.autoUlt ?? true;
    this.allowAdPerkActions = input.allowAdPerkActions ?? true;
    this.totalWaves = this.stage.waves.length;
    this.hpBase = input.hpBaseOverride ?? BALANCE.hpBase;
    this.bossCOverride = input.bossCOverride;
    this.rangeTestMode = Boolean(input.rangeTestMode);

    this.wallMaxHp = Math.round(input.wallMaxHp);
    this.wallHp = this.wallMaxHp;
    if (input.startWallShieldPct && input.startWallShieldPct > 0) {
      this.wallShield = Math.min(Math.round(this.wallMaxHp * input.startWallShieldPct), Math.round(this.wallMaxHp * 0.5));
    }
    this.wallDamageReduce = Math.min(0.5, Math.max(0, input.wallDamageReduce));

    // 初始化 3 槽主公技
    const equipped = (input.lordSkills?.equipped ?? DEFAULT_LORD_SKILLS_EQUIPPED).slice(0, 3);
    this.lordSkillSlots = equipped.map((sid) => {
      const cfg = LORD_SKILL_MAP[sid];
      const lv = Math.max(1, input.lordSkills?.levels?.[sid] ?? 1);
      return {
        id: sid,
        name: cfg.name,
        shortName: cfg.shortName,
        level: lv,
        costCommand: cfg.costCommand,
        cooldown: cfg.cooldown,
        cdRemaining: 0,
        colorHex: cfg.colorHex,
      };
    });

    const team = input.teamSaves.slice(0, 5);
    const uniqueFactions = new Set<string>();
    let hasWuzetian = false;

    team.forEach((save, idx) => {
      const cfg = HERO_MAP[save.id];
      if (!cfg) return;
      uniqueFactions.add(cfg.faction);
      if (cfg.id === 'wuzetian') hasWuzetian = true;
      const loreAtkMult =
        1 +
        (this.loreBonds?.collectionAtkPct ?? 0) +
        Math.max(0, input.codexAtkPct ?? 0) +
        Math.max(0, input.masterBonus?.atkPct ?? 0);
      const baseAtk = Math.round(input.heroAtkCalculator(save) * loreAtkMult);
      this.heroes.push({
        slotIndex: idx,
        config: cfg,
        save,
        x: HERO_SLOT_XS[idx] ?? 340,
        y: HERO_Y,
        baseAtk,
        finalAtk: baseAtk,
        critRate: cfg.critRate,
        critDmg: cfg.critDmg,
        attackTimer: 0.15 + idx * 0.1,
        skillTimer: cfg.activeSkill.cooldown * 0.45 + idx * 0.25,
        ultTimer: cfg.ultimate.cooldown * 0.55 + idx * 0.35,
        skillCooldownMax: cfg.activeSkill.cooldown * getSkillLevelCdFactor(save.skillLv?.skill ?? 1),
        ultCooldownMax: cfg.ultimate.cooldown,
        ultReady: false,
        totalDamage: 0,
        ultCastCount: 0,
        killCount: 0,
        controlTriggerCount: 0,
        healOrShieldAmount: 0,
        wukongBasicBuffTimer: 0,
        guanyuCritStacks: 0,
        guanyuCritTimer: 0,
        guanyuForceCritTimer: 0,
        baiqiKillSpeedTimer: 0,
        mulanHitCounter: 0,
        libaiDrunkCycle: 0,
        libaiDrunkTimer: 0,
      });
    });

    // 女帝被动「君临天下」：场上每有 1 名不同阵营友军，全队攻击 +3%
    if (hasWuzetian) {
      this.wuzetianPassiveAtkPct = Math.max(0, uniqueFactions.size - 1) * 0.03;
    }

    this.recalcHeroStats();
    this.startWave(0);
  }

  /** 读取某个词条当前等级（0~3） */
  getTraitLevel(traitId: string): number {
    return this.selectedTraits[traitId] ?? 0;
  }

  /** 消费并清空战斗事件流 */
  drainEvents(): BattleEvent[] {
    if (this.eventQueue.length === 0) return [];
    const out = this.eventQueue;
    this.eventQueue = [];
    return out;
  }

  /** 手动触发指定槽位英雄的大招（当 autoUlt === false 且 ultReady === true） */
  triggerManualUlt(slotIndex: number): boolean {
    if (this.status !== 'running') return false;
    const hero = this.heroes[slotIndex];
    if (!hero || !hero.ultReady || this.enemies.length === 0) return false;
    this.executeHeroUltimate(hero);
    return true;
  }

  /** 切换大招手自动模式 */
  setAutoUlt(enabled: boolean): void {
    this.autoUlt = enabled;
    if (enabled && this.status === 'running' && this.enemies.length > 0) {
      for (const h of this.heroes) {
        if (h.ultReady) this.executeHeroUltimate(h);
      }
    }
  }

  /**
   * 广告复活（每局限 1 次）：
   * 1. 恢复城墙 30% 最大血量
   * 2. 全场敌怪（含 Boss）击退 220px 并强制眩晕 2.0s
   * 3. 标记 revived = true（锁定本局最高 2 星），恢复 running 状态
   */
  reviveWall(): boolean {
    if (this.revived || this.status !== 'defeat') return false;
    this.revived = true;
    this.wallHp = Math.max(1, Math.round(this.wallMaxHp * 0.3));
    for (const enemy of this.enemies) {
      enemy.y = Math.min(BATTLE_HEIGHT - 40, enemy.y + 220);
      enemy.statuses.stun = { remaining: 2.0, value: 1, stacks: 1 };
    }
    this.status = 'running';
    this.eventQueue.push({ type: 'wall_heal', amount: this.wallHp, shield: this.wallShield });
    return true;
  }

  /** 集火号令：标记指定敌怪 4 秒（全队射程内优先索敌 + 易伤保底 15%，8 秒 CD） */
  setFocusTarget(enemyUid: number): { ok: boolean; message: string; cooldownLeft: number } {
    if (this.status !== 'running') {
      return { ok: false, message: '当前不在战斗进行中', cooldownLeft: this.focusCooldown };
    }
    if (this.focusCooldown > 0) {
      return {
        ok: false,
        message: `集火冷却中 (${this.focusCooldown.toFixed(1)}s)`,
        cooldownLeft: this.focusCooldown,
      };
    }
    const target = this.enemies.find((e) => e.uid === enemyUid && e.hp > 0);
    if (!target) {
      return { ok: false, message: '目标已阵亡', cooldownLeft: this.focusCooldown };
    }
    this.focusTargetUid = target.uid;
    this.focusRemaining = FOCUS_DURATION;
    this.focusCooldown = this.focusCooldownMax;
    return { ok: true, message: `集火标记：${target.name}`, cooldownLeft: this.focusCooldown };
  }

  /** 获取当前英雄受天时修正后的真实有效射程 */
  getEffectiveHeroRange(hero: HeroRuntime): number {
    return Math.round(hero.config.range * this.weather.heroRangeMult);
  }

  /** 获取当前场上存活的 Boss 状态（供顶部 Boss 专属狂暴血条展示） */
  getActiveBoss(): {
    uid: number;
    name: string;
    hp: number;
    maxHp: number;
    shieldHp: number;
    ratio: number;
    enraged: boolean;
    phase: 1 | 2 | 3;
  } | null {
    const boss = this.enemies.find((e) => e.kind === 'boss' && e.hp > 0);
    if (!boss) return null;
    const ratio = Math.max(0, boss.hp / Math.max(1, boss.maxHp));
    return {
      uid: boss.uid,
      name: boss.name,
      hp: Math.round(boss.hp),
      maxHp: Math.round(boss.maxHp),
      shieldHp: Math.round(boss.shieldHp),
      ratio,
      enraged: ratio <= BOSS_ENRAGE_HP_RATIO,
      phase: boss.bossPhase ?? 1,
    };
  }

  /** 主循环步进（秒）：内部按 MAX_SUB_DT 定长切片，消除 IEEE-754 浮点残差确保 x1/x2/x3 同种子零漂移 */
  step(dt: number): void {
    if (this.status !== 'running' || dt <= 0) return;
    let remaining = dt;
    while (remaining > 1e-6 && this.status === 'running') {
      const sub = remaining >= MAX_SUB_DT - 1e-9 ? MAX_SUB_DT : remaining;
      remaining = Math.max(0, remaining - sub);
      this.stepFixed(sub);
    }
  }

  private stepFixed(safeDt: number): void {
    this.elapsed += safeDt;

    // 集火计时推进
    if (this.focusCooldown > 0) {
      this.focusCooldown = Math.max(0, this.focusCooldown - safeDt);
    }
    if (this.focusRemaining > 0) {
      this.focusRemaining = Math.max(0, this.focusRemaining - safeDt);
      if (this.focusRemaining <= 0) {
        this.focusTargetUid = null;
      }
    }

    // 1. 团队动态增益计时
    if (this.teamBuffTimer > 0) {
      this.teamBuffTimer = Math.max(0, this.teamBuffTimer - safeDt);
      if (this.teamBuffTimer === 0) this.teamBuffAtkPct = 0;
    }
    if (this.immortalUltSpeedTimer > 0) {
      this.immortalUltSpeedTimer = Math.max(0, this.immortalUltSpeedTimer - safeDt);
    }
    if (this.zhugeRangeTimer > 0) {
      this.zhugeRangeTimer = Math.max(0, this.zhugeRangeTimer - safeDt);
      if (this.zhugeRangeTimer === 0) this.zhugeRangeStacks = 0;
    }

    // 城墙词条「生生不息」：每 5 秒自动回复 3%/6%/9% 最大血量
    const regenLv = this.getTraitLevel('wall_regen');
    if (regenLv > 0 && this.wallHp > 0 && this.wallHp < this.wallMaxHp) {
      this.wallRegenTimer += safeDt;
      if (this.wallRegenTimer >= 5.0) {
        this.wallRegenTimer -= 5.0;
        this.applyWallHealAndShield(regenLv * 0.03, 0, false);
      }
    }

    // 城墙持续灼烧（火把兵 / 火矢手词缀）
    if (this.wallBurnRemaining > 0 && this.wallHp > 0) {
      this.wallBurnRemaining = Math.max(0, this.wallBurnRemaining - safeDt);
      this.wallBurnTick -= safeDt;
      if (this.wallBurnTick <= 0) {
        this.wallBurnTick = 1.0;
        this.damageWall(this.wallBurnDps);
      }
    }

    // 2. 波次刷怪
    this.updateWaveSpawner(safeDt);

    // 2.5 M3-3.5 军令自然恢复（+3/s）与主公技冷却/Buff推进
    this.command = Math.min(this.commandMax, this.command + 3 * safeDt * this.commandRegenMult);
    for (const slot of this.lordSkillSlots) {
      if (slot.cdRemaining > 0) slot.cdRemaining = Math.max(0, slot.cdRemaining - safeDt);
    }
    if (this.lordDrumTimer > 0) this.lordDrumTimer = Math.max(0, this.lordDrumTimer - safeDt);
    if (this.lordBannerCritTimer > 0) this.lordBannerCritTimer = Math.max(0, this.lordBannerCritTimer - safeDt);
    if (this.lordFocusVulnTimer > 0) this.lordFocusVulnTimer = Math.max(0, this.lordFocusVulnTimer - safeDt);

    // 3. 英雄普攻 / 主动技 / 大招与被动状态推进
    this.updateHeroes(safeDt);

    // 4. 弹道飞行与碰撞
    this.updateProjectiles(safeDt);

    // 5. 持续伤害区域（三昧真火 / 蚀骨漩涡 / 黄泉渡魂）
    this.updateDotZones(safeDt);

    // 6. 敌怪移动、9 状态与免疫结算、攻墙
    this.updateEnemies(safeDt);

    // 7. 胜负判定
    if (this.wallHp <= 0) {
      this.wallHp = 0;
      this.status = 'defeat';
      this.eventQueue.push({ type: 'battle_end', victory: false });
      return;
    }

    if (
      this.waveIndex >= this.totalWaves - 1 &&
      this.waveQueue.length === 0 &&
      this.enemies.length === 0
    ) {
      this.status = 'victory';
      this.eventQueue.push({ type: 'battle_end', victory: true });
    }
  }

  private applySingleTrait(traitId: string): void {
    const lv = (this.selectedTraits[traitId] ?? 0) + 1;
    this.selectedTraits[traitId] = lv;

    if (traitId === 'gen_wall_repair') {
      const healPcts = [0.18, 0.24, 0.32];
      const shieldPcts = [0.15, 0.2, 0.25];
      this.applyWallHealAndShield(healPcts[lv - 1] ?? 0.2, shieldPcts[lv - 1] ?? 0.15, false);
    } else if (traitId === 'wall_shield_burst') {
      const shieldPcts = [0.22, 0.32, 0.45];
      this.applyWallHealAndShield(0, shieldPcts[lv - 1] ?? 0.22, false);
    }
  }

  /** 玩家在升级 3 选 1 弹窗中选择单张词条 */
  chooseTrait(traitId: string): boolean {
    if (this.status !== 'choosing_trait') return false;
    const offer = this.pendingOffers.find((o) => o.trait.id === traitId);
    if (!offer) return false;

    this.applySingleTrait(traitId);
    this.recalcHeroStats();
    this.pendingOffers = [];
    this.status = 'running';

    if (this.battleLevel < MAX_BATTLE_LEVEL && this.exp >= this.expToNext) {
      this.triggerLevelUp();
    }
    return true;
  }

  /**
   * 刷新当前三选一词条（支持单卡锁定保留原位）
   * - mode === 'free'：消耗每局 1 次免费刷新
   * - mode === 'ad'：消耗每局最多 2 次广告刷新（调用前需确保激励视频完整看完）
   */
  refreshPendingOffers(
    lockedIndex: number | number[] | null,
    mode: 'free' | 'ad',
  ): { ok: boolean; message: string; offers: TraitOffer[] } {
    if (this.status !== 'choosing_trait' || this.pendingOffers.length === 0) {
      return { ok: false, message: '当前不在词条选择阶段', offers: this.pendingOffers };
    }
    if (mode === 'free') {
      if (this.perkFreeRefreshLeft <= 0) {
        return { ok: false, message: '本局免费刷新次数已用完', offers: this.pendingOffers };
      }
      this.perkFreeRefreshLeft -= 1;
    } else {
      if (!this.allowAdPerkActions) {
        return { ok: false, message: '当前模式不支持广告刷新', offers: this.pendingOffers };
      }
      if (this.perkAdRefreshLeft <= 0) {
        return { ok: false, message: '本局广告刷新次数已用完', offers: this.pendingOffers };
      }
      this.perkAdRefreshLeft -= 1;
    }

    const requested = lockedIndex === null ? [] : Array.isArray(lockedIndex) ? lockedIndex : [lockedIndex];
    const validLocks = [...new Set(requested)]
      .filter((i) => Number.isInteger(i) && i >= 0 && i < this.pendingOffers.length)
      .slice(0, this.perkLockMax);
    const validLock = validLocks.length > 0 ? validLocks[0] : null;
    const lockedOffer = validLock !== null ? this.pendingOffers[validLock] : undefined;
    const extraLocks = validLocks.slice(1).map((slot) => ({ slot, offer: this.pendingOffers[slot] }));
    const nextOffers = this.rollTraitOffers(validLock, lockedOffer, extraLocks);
    if (nextOffers.length > 0) {
      this.pendingOffers = nextOffers;
    }
    return { ok: true, message: '词条已刷新', offers: this.pendingOffers };
  }

  /** 【全都要】一次性获得当前展示的全部 3 张词条（每局限 1 次） */
  takeAllPendingTraits(): { ok: boolean; message: string; gainedIds: string[] } {
    if (this.status !== 'choosing_trait' || this.pendingOffers.length === 0) {
      return { ok: false, message: '当前不在词条选择阶段', gainedIds: [] };
    }
    if (!this.allowAdPerkActions) {
      return { ok: false, message: '当前模式不支持全都要', gainedIds: [] };
    }
    if (this.perkTakeAllUsed) {
      return { ok: false, message: '本局【全都要】已使用', gainedIds: [] };
    }

    this.perkTakeAllUsed = true;
    const gainedIds = this.pendingOffers.map((o) => o.trait.id);
    for (const id of gainedIds) {
      this.applySingleTrait(id);
    }
    this.recalcHeroStats();
    this.pendingOffers = [];
    this.status = 'running';

    if (this.battleLevel < MAX_BATTLE_LEVEL && this.exp >= this.expToNext) {
      this.triggerLevelUp();
    }
    return { ok: true, message: `全部词条已生效（共 ${gainedIds.length} 项）！`, gainedIds };
  }

  getDpsLeaderboard(): DpsEntry[] {
    let total = 0;
    for (const h of this.heroes) total += h.totalDamage;
    return this.heroes
      .map((h) => ({
        heroId: h.config.id,
        name: h.config.name,
        faction: h.config.faction,
        role: h.config.role,
        level: h.save.level,
        damage: Math.round(h.totalDamage),
        share: total > 0 ? h.totalDamage / total : 0,
        kills: h.killCount,
        ultCasts: h.ultCastCount,
        controlTriggers: h.controlTriggerCount,
        healOrShield: Math.round(h.healOrShieldAmount),
      }))
      .sort((a, b) => b.damage - a.damage);
  }

  getSelectedTraitList(): Array<{ trait: TraitConfig; stacks: number }> {
    return Object.entries(this.selectedTraits)
      .map(([id, stacks]) => ({ trait: TRAIT_MAP[id], stacks }))
      .filter((x) => Boolean(x.trait));
  }

  // ============================================================
  // 波次与刷怪
  // ============================================================

  private startWave(index: number): void {
    this.waveIndex = index;
    this.waveElapsed = 0;

    // 保留上一波因同屏 70 上限顺延的极少数尾怪，绝不丢失血池
    const carryOver = this.waveQueue.map((q) => ({ ...q, time: 0.2 }));
    this.waveQueue = carryOver;

    const meta = this.stage.waveMetas?.[index];
    this.currentWaveKind = meta?.kind ?? (index === this.totalWaves - 1 ? 'boss' : 'form');
    this.currentWaveDuration = meta?.durationSec ?? (this.currentWaveKind === 'boss' ? BALANCE.bossWindowSec : BALANCE.waveSec);

    if (this.rangeTestMode) {
      // 靶场测试模式：放置 5 只分布在 260..600 高度的超大血量木桩，用于实测 5 人真实 P(t)
      if (index === 0) {
        const xs = [160, 250, 340, 430, 520];
        xs.forEach((x, idx) => {
          const dummy = this.createEnemyRuntime('M03', 1, 1, x, 380 + (idx % 2) * 80);
          dummy.maxHp = 1e9;
          dummy.hp = 1e9;
          dummy.speed = 0;
          dummy.atk = 0;
          this.enemies.push(dummy);
        });
      }
      return;
    }

    const groups = this.stage.waves[index] ?? [];
    let hasBoss = false;
    const isBossWave = this.currentWaveKind === 'boss';
    const softHpMult = isBossWave ? 1.0 : this.nextWaveSoftMult;
    const softIntMult = isBossWave ? 1.0 : this.nextWaveIntervalMult;
    this.nextWaveSoftMult = 1.0;
    this.nextWaveIntervalMult = 1.0;

    const hScale = calcWaveHpScale(index + 1, this.hpBase);
    let estHpPool = 0;

    for (const g of groups) {
      const monId: MonsterId = g.monsterId ?? LEGACY_KIND_TO_MONSTER_ID[g.kind];
      const mon = MONSTER_TEMPLATES[monId];
      if (mon.legacyKind === 'boss') hasBoss = true;

      const mult = this.weather.spawnCountMult;
      const count = Math.max(1, Math.ceil(g.count * mult));
      // §12 天时 spawnCountMult 放大怪数时，步卒/溃兵同步按 ÷m 缩放单只血量，保持总血池守恒
      const weatherHpComp =
        mult !== 1.0 && (mon.archetype === 'A1' || mon.archetype === 'A2') ? g.count / count : 1.0;
      const isMinor = mon.archetype === 'A1' || mon.archetype === 'A2' || mon.archetype === 'A3';
      const hpMult = weatherHpComp * (isMinor ? softHpMult : 1.0);
      const effC = g.cOverride ?? (mon.legacyKind === 'boss' && this.bossCOverride ? this.bossCOverride : mon.c);

      estHpPool += count * this.stage.baseEnemyHp * effC * hScale * hpMult;

      for (let i = 0; i < count; i++) {
        this.waveQueue.push({
          time: g.delay + i * g.interval * softIntMult,
          kind: mon.legacyKind,
          monsterId: monId,
          cOverride: g.cOverride,
          hpMult,
        });
      }
    }
    this.currentWaveTargetHpPool = Math.max(1, estHpPool);
    this.waveQueue.sort((a, b) => a.time - b.time);

    // 华佗被动「悬壶济世」：每波开始自动给城墙加 5% 护盾（受 +20% 护盾量加成）
    const huatuoHero = this.heroes.find((h) => h.config.id === 'huatuo');
    if (huatuoHero) {
      this.applyWallHealAndShield(0, 0.05, true, huatuoHero);
    }

    const bannerText =
      this.currentWaveKind === 'pressure'
        ? '⚠ 敌军精锐压境！注意集火与大招！'
        : this.currentWaveKind === 'release'
          ? '⚡ 溃兵狂潮来袭！全军收割连斩！'
          : this.currentWaveKind === 'boss'
            ? '🔥 首领灭世妖王降临！决战时刻！'
            : undefined;

    this.eventQueue.push({
      type: 'wave_start',
      wave: index + 1,
      totalWaves: this.totalWaves,
      hasBoss,
      waveKind: this.currentWaveKind,
      bannerText,
    });
  }

  private evaluateWaveEndAndAdvance(): void {
    // §11.2 每波结束发放当前升级所需经验的 12%
    this.gainExpWithCatchup(this.expToNext * 0.12, false);

    // §11.4 下行动态辅助：连续 2 个非压力/非 Boss 波结束时残血占比 PI > 0.5
    if (
      this.currentWaveKind !== 'pressure' &&
      this.currentWaveKind !== 'boss' &&
      this.downAssistTriggered < 3
    ) {
      const remainHp = this.enemies.reduce((s, e) => s + Math.max(0, e.hp), 0);
      const pi = remainHp / Math.max(1, this.currentWaveTargetHpPool);
      if (pi > 0.5) {
        this.consecutiveHighPi += 1;
        if (this.consecutiveHighPi >= 2) {
          this.downAssistTriggered += 1;
          const tier = this.downAssistTriggered >= 2 ? 0.2 : 0.1;
          this.nextWaveSoftMult = 1 - tier;
          this.nextWaveIntervalMult = 1 + tier;
          this.consecutiveHighPi = 0;
        }
      } else {
        this.consecutiveHighPi = 0;
      }
    }

    this.startWave(this.waveIndex + 1);
  }

  private updateWaveSpawner(dt: number): void {
    this.waveElapsed += dt;
    if (this.rangeTestMode) return;

    // §9.2 同屏存活上限 70 只：超限暂停补怪并顺延队列时间
    if (this.enemies.length >= BALANCE.aliveCap) {
      for (const q of this.waveQueue) {
        q.time += dt;
      }
    } else {
      while (
        this.waveQueue.length > 0 &&
        this.waveQueue[0].time <= this.waveElapsed &&
        this.enemies.length < BALANCE.aliveCap
      ) {
        const next = this.waveQueue.shift()!;
        this.spawnEnemy(next.monsterId, next.cOverride, next.hpMult);
      }
    }

    if (this.enemies.length > this.peakAliveEnemies) {
      this.peakAliveEnemies = this.enemies.length;
    }

    // §3.2 固定时间轴推进（不等清场），未清完的怪留场形成积压
    if (this.waveIndex < this.totalWaves - 1) {
      if (this.waveElapsed >= this.currentWaveDuration) {
        this.evaluateWaveEndAndAdvance();
      }
    } else if (this.waveElapsed > this.currentWaveDuration) {
      // §10.3 Boss 超时狂暴：45s 窗口后每 10s 全场移速和攻城伤害 +10%
      const overtime = this.waveElapsed - this.currentWaveDuration;
      this.bossOvertimeTicks = Math.floor(overtime / 10) + 1;
    }
  }

  private createEnemyRuntime(
    monsterId: MonsterId,
    cOverride?: number,
    hpMult = 1.0,
    fixedX?: number,
    fixedY?: number,
  ): EnemyRuntime {
    const mon = MONSTER_TEMPLATES[monsterId];
    const waveNo = this.waveIndex + 1;
    const hScale = calcWaveHpScale(waveNo, this.hpBase);
    const effC =
      cOverride ?? (mon.legacyKind === 'boss' && this.bossCOverride ? this.bossCOverride : mon.c);
    const maxHp = Math.max(1, Math.round(this.stage.baseEnemyHp * effC * hScale * hpMult));
    const atk = Math.max(1, Math.round(this.stage.baseEnemyAtk * mon.atkMult * (1 + this.waveIndex * 0.08)));

    // §4.2 速度由 TTW 反推；W1~W3 缓启动 TTW × 1.18（移速 ×0.85）
    const openingTtwFactor = waveNo <= 3 ? 1.18 : 1.0;
    const speed = calcMonsterSpeedFromTtw(mon.ttw * openingTtwFactor, mon.attackRange, BALANCE.ttwScale);

    const margin = Math.max(54, mon.radius + 20);
    const x =
      fixedX ??
      (mon.legacyKind === 'boss'
        ? BATTLE_WIDTH / 2 + this.rng.range(-50, 50)
        : this.rng.range(margin, BATTLE_WIDTH - margin));
    const spawnY = fixedY ?? BATTLE_HEIGHT + this.rng.range(-10, 28);

    return {
      uid: this.nextUid++,
      kind: mon.legacyKind,
      monsterId: mon.id,
      archetype: mon.archetype,
      affix: mon.affix,
      isFodder: mon.archetype === 'A1',
      name: mon.name,
      x,
      y: spawnY,
      spawnY,
      hp: maxHp,
      maxHp,
      shieldHp: 0,
      maxShieldHp: 0,
      atk,
      def: mon.def,
      speed,
      attackRange: mon.attackRange,
      attackInterval: mon.attackInterval,
      attackTimer: 0.4,
      exp: mon.exp,
      radius: mon.radius,
      colorHex: mon.colorHex,
      statuses: {},
      freezeImmuneUntil: -10,
      stunImmuneUntil: -10,
      meltCooldownUntil: -10,
      bossPhase: mon.legacyKind === 'boss' ? 1 : undefined,
    };
  }

  private spawnEnemy(
    kindOrId: EnemyKind | MonsterId,
    cOverride?: number,
    hpMult = 1.0,
  ): void {
    const monId: MonsterId = (kindOrId in MONSTER_TEMPLATES
      ? kindOrId
      : LEGACY_KIND_TO_MONSTER_ID[kindOrId as EnemyKind]) as MonsterId;
    const enemy = this.createEnemyRuntime(monId, cOverride, hpMult);
    if (enemy.kind === 'boss' && this.bossSpawnedAt < 0) {
      this.bossSpawnedAt = this.elapsed;
    }
    this.enemies.push(enemy);
  }

  // ============================================================
  // 英雄更新与技能/大招施放
  // ============================================================

  private updateHeroes(dt: number): void {
    if (this.loreUltHealCd > 0) this.loreUltHealCd = Math.max(0, this.loreUltHealCd - dt);
    const hasEnemy = this.enemies.length > 0;
    const genSpeed =
      this.getTraitLevel('gen_team_speed') * 0.12 +
      (this.loreBonds?.atkSpeedPct ?? 0) +
      (this.lordDrumTimer > 0 ? this.lordDrumSpeedPct : 0);
    const immortalUltSpeed = this.immortalUltSpeedTimer > 0 ? this.bonds.immortalUltAtkSpeedBuff : 0;

    for (const hero of this.heroes) {
      // 推进英雄专属被动计时器
      if (hero.wukongBasicBuffTimer > 0) hero.wukongBasicBuffTimer = Math.max(0, hero.wukongBasicBuffTimer - dt);
      if (hero.guanyuCritTimer > 0) {
        hero.guanyuCritTimer = Math.max(0, hero.guanyuCritTimer - dt);
        if (hero.guanyuCritTimer === 0) hero.guanyuCritStacks = 0;
      }
      if (hero.guanyuForceCritTimer > 0) hero.guanyuForceCritTimer = Math.max(0, hero.guanyuForceCritTimer - dt);
      if (hero.baiqiKillSpeedTimer > 0) hero.baiqiKillSpeedTimer = Math.max(0, hero.baiqiKillSpeedTimer - dt);

      // 李白被动「醉里挑灯」：每 5 秒进入「微醺」2s（暴击率 +25%）
      if (hero.config.id === 'libai') {
        if (hero.libaiDrunkTimer > 0) {
          hero.libaiDrunkTimer = Math.max(0, hero.libaiDrunkTimer - dt);
        } else {
          hero.libaiDrunkCycle += dt;
          if (hero.libaiDrunkCycle >= 5.0) {
            hero.libaiDrunkCycle = 0;
            hero.libaiDrunkTimer = 2.0;
          }
        }
      }

      // 计算个体攻速乘子
      let personalSpeed = 1 + genSpeed + immortalUltSpeed;
      if (hero.config.id === 'nezha') {
        personalSpeed += this.getTraitLevel('g_nezha') * 0.1;
        // 哪吒被动「风火轮」：有移动敌军经过附近时攻速 +15%
        if (this.enemies.some((e) => e.y < WALL_Y + 340 && e.y > WALL_Y + e.attackRange + 5)) {
          personalSpeed += 0.15;
        }
      } else if (hero.config.id === 'mulan') {
        personalSpeed += this.getTraitLevel('g_mulan') * 0.1;
      } else if (hero.config.id === 'baiqi' && hero.baiqiKillSpeedTimer > 0) {
        personalSpeed += 0.4;
      }

      hero.attackTimer = Math.max(0, hero.attackTimer - dt * personalSpeed);
      hero.skillTimer = Math.max(0, hero.skillTimer - dt);
      hero.ultTimer = Math.max(0, hero.ultTimer - dt);

      if (hero.ultTimer <= 0) {
        hero.ultReady = true;
      }

      if (!hasEnemy) continue;

      // 1. 大招：自动模式立即施放，手动模式保持 ultReady 亮金环等待玩家点放
      if (hero.ultReady && this.autoUlt) {
        this.executeHeroUltimate(hero);
        continue;
      }

      // 2. 主动技能：冷却一好自动施放（受射程或全场有效）
      if (hero.skillTimer <= 0) {
        const target = this.pickTarget(hero, hero.config.activeSkill.prioritizeBoss, true);
        if (target) {
          this.castSkill(hero, hero.config.activeSkill, target, false, false);
          hero.skillTimer = hero.skillCooldownMax;
          this.onActiveSkillCast(hero);
          continue;
        }
      }

      // 3. 普攻：在英雄自身射程内自动索敌
      if (hero.attackTimer <= 0) {
        const target = this.pickTarget(hero, hero.config.basicAttack.prioritizeBoss, false);
        if (target) {
          this.castSkill(hero, hero.config.basicAttack, target, false, true);
          hero.attackTimer = hero.config.attackInterval;
        }
      }
    }
  }

  private executeHeroUltimate(hero: HeroRuntime): void {
    const target = this.pickTarget(hero, hero.config.ultimate.prioritizeBoss, true);
    if (!target) return;
    hero.ultReady = false;
    hero.ultTimer = hero.ultCooldownMax;
    hero.ultCastCount += 1;

    // 仙神 4 人羁绊：释放大招后 3s 内，全队攻速 +20%
    if (this.bonds.immortalUltAtkSpeedBuff > 0) {
      this.immortalUltSpeedTimer = 3.0;
    }
    // 巾帼风华 3 人典故：大招回复城墙血量（CD 8s）
    if ((this.loreBonds?.ultHealWallPct ?? 0) > 0 && this.loreUltHealCd <= 0) {
      this.loreUltHealCd = 8.0;
      const healAmt = Math.round(this.wallMaxHp * (this.loreBonds?.ultHealWallPct ?? 0));
      if (healAmt > 0 && this.wallHp < this.wallMaxHp) {
        this.wallHp = Math.min(this.wallMaxHp, this.wallHp + healAmt);
        this.totalHealAndShield += healAmt;
      }
    }

    this.castSkill(hero, hero.config.ultimate, target, true, false);
  }

  private onActiveSkillCast(hero: HeroRuntime): void {
    // 齐天大圣被动「七十二变」：释放棍扫千军后 4s 内普攻伤害 +35%
    if (hero.config.id === 'wukong') {
      hero.wukongBasicBuffTimer = 4.0;
    }
    // 卧龙诸葛被动「运筹帷幄」：每放一次主动技，全队技能范围 +5%（叠 3 层，6s 刷新）
    if (hero.config.id === 'zhuge') {
      this.zhugeRangeStacks = Math.min(3, this.zhugeRangeStacks + 1);
      this.zhugeRangeTimer = 6.0;
    }
    // 奇谋 4 人羁绊：每释放 4 次主动技，下一次大招 CD 立刻 -3s
    if (this.bonds.strategistActiveReduceUlt) {
      this.strategistActiveCounter += 1;
      if (this.strategistActiveCounter >= 4) {
        this.strategistActiveCounter = 0;
        for (const h of this.heroes) {
          h.ultTimer = Math.max(0, h.ultTimer - 3.0);
          if (h.ultTimer <= 0) h.ultReady = true;
        }
      }
    }
  }

  private pickTarget(hero: HeroRuntime, prioritizeBoss = false, ignoreRange = false): EnemyRuntime | null {
    if (this.enemies.length === 0) return null;
    const effRange = this.getEffectiveHeroRange(hero);

    // 集火号令最高优先级：仅当集火目标存活且在射程内（或全屏技能）时优先锁定；射程外不发呆
    if (this.focusTargetUid !== null && this.focusRemaining > 0) {
      const focused = this.enemies.find((e) => e.uid === this.focusTargetUid && e.hp > 0);
      if (focused) {
        const distY = Math.max(0, focused.y - hero.y);
        if (ignoreRange || distY <= effRange) {
          return focused;
        }
      }
    }

    let best: EnemyRuntime | null = null;
    let bestScore = Infinity;
    for (const e of this.enemies) {
      const distY = Math.max(0, e.y - hero.y);
      if (!ignoreRange && distY > effRange) continue;
      let score = e.y; // 优先攻击最接近城墙的敌人
      if (prioritizeBoss) {
        if (e.kind === 'boss') score -= 900;
        else if (e.kind === 'elite') score -= 500;
        else score -= e.hp * 0.01;
      }
      if (score < bestScore) {
        bestScore = score;
        best = e;
      }
    }
    return best;
  }

  private getEffectiveRadius(baseRadius: number): number {
    const mult = 1 + this.bonds.strategistRadiusPct + this.zhugeRangeStacks * 0.05;
    return baseRadius * mult;
  }

  /** 根据该英雄的 🟢/🔵/🔴 专属词条等级动态计算技能实际参数 */
  private resolveSkillSpec(hero: HeroRuntime, raw: SkillSpec, isUlt: boolean, isBasic: boolean): SkillSpec {
    const id = hero.config.id;
    const gLv = this.getTraitLevel(`g_${id}`);
    const bLv = this.getTraitLevel(`b_${id}`);
    const rLv = this.getTraitLevel(`r_${id}`);
    const s: SkillSpec = { ...raw };
    // M1-05：接入升星分配的技能点等级（普攻 +12%/级，主动 +15%/级，大招 +18%/级）
    const slv = hero.save.skillLv;
    if (slv) {
      if (isBasic) s.damageMult *= getSkillLevelDamageMult(slv.basic, 'basic');
      else if (isUlt) s.damageMult *= getSkillLevelDamageMult(slv.ult, 'ult');
      else s.damageMult *= getSkillLevelDamageMult(slv.skill, 'skill');
    }

    if (isBasic && gLv > 0) {
      if (id === 'wukong' || id === 'erlangshen' || id === 'xiangyu') {
        s.damageMult *= 1 + gLv * 0.15;
        if (gLv >= 3) s.pierce = (s.pierce ?? 1) + 1;
      } else if (id === 'taiyin') {
        s.damageMult *= 1 + gLv * 0.15;
        if (gLv >= 3) s.count = (s.count ?? 2) + 1;
      } else if (id === 'baigu') {
        if (gLv === 1) s.damageMult *= 1.15;
        if (gLv >= 2) s.count = 3;
      } else if (id === 'daji') {
        s.statusValue = (s.statusValue ?? 0.18) + gLv * 0.04;
        if (gLv >= 3) s.statusDuration = (s.statusDuration ?? 3) + 1;
      } else if (id === 'niumowang') {
        s.knockback = (s.knockback ?? 38) * (1 + gLv * 0.15);
        if (gLv >= 3) s.pierce = (s.pierce ?? 2) + 2;
      } else if (id === 'panguan') {
        s.statusStacks = (s.statusStacks ?? 1) + 1;
        if (gLv >= 2) s.damageMult *= 1.25;
        if (gLv >= 3) s.pierce = (s.pierce ?? 1) + 1;
      } else if (id === 'baiqi') {
        s.bossBonusPct = (s.bossBonusPct ?? 0.3) + gLv * 0.1;
      } else if (id === 'zhuge' || id === 'huatuo') {
        s.statusValue = (s.statusValue ?? 0.15) + gLv * 0.05;
        if (gLv >= 3) s.pierce = (s.pierce ?? 1) + 1;
      } else if (id === 'libai') {
        if (gLv === 1) s.damageMult *= 1.15;
        if (gLv >= 2) s.count = 3;
      } else if (id === 'wuzetian') {
        s.damageMult *= 1 + gLv * 0.2;
        if (gLv >= 3) s.pierce = (s.pierce ?? 2) + 1;
      }
    } else if (!isBasic && !isUlt && bLv > 0) {
      if (id === 'wukong') s.knockback = (s.knockback ?? 80) * (1 + bLv * 0.2);
      if (id === 'taiyin') {
        s.radius = (s.radius ?? 195) * (1 + bLv * 0.15);
        if (bLv >= 3) { s.status = 'freeze'; s.statusDuration = 0.5; }
      }
      if (id === 'nezha') s.count = (s.count ?? 4) + bLv;
      if (id === 'erlangshen') {
        s.statusValue = (s.statusValue ?? 0.18) + bLv * 0.05;
        if (bLv >= 3) s.count = 2;
      }
      if (id === 'baigu') {
        s.radius = (s.radius ?? 190) * (1 + bLv * 0.15);
        if (bLv >= 3) s.statusStacks = 3;
      }
      if (id === 'daji') s.statusValue = (s.statusValue ?? 0.25) + bLv * 0.05;
      if (id === 'niumowang') s.damageMult *= 1 + bLv * 0.2;
      if (id === 'panguan') s.damageMult = (s.damageMult ?? 1.5) + bLv * 0.2;
      if (id === 'xiangyu') s.instaKillGruntBelow = 0.2 + bLv * 0.05;
      if (id === 'guanyu' || id === 'mulan' || id === 'libai') s.count = (s.count ?? 3) + bLv;
      if (id === 'baiqi') s.damageMult *= 1 + [0.15, 0.3, 0.5][bLv - 1];
      if (id === 'zhuge') s.count = (s.count ?? 5) + bLv;
      if (id === 'wuzetian') {
        s.buffAtkPct = (s.buffAtkPct ?? 0.28) + bLv * 0.04;
        if (bLv >= 3) s.buffDuration = (s.buffDuration ?? 5) + 2;
      }
      if (id === 'huatuo') {
        const add = [0.03, 0.06, 0.1][bLv - 1];
        s.healWallPct = (s.healWallPct ?? 0.08) + add;
        s.shieldWallPct = (s.shieldWallPct ?? 0.08) + add;
      }
    } else if (isUlt && rLv > 0) {
      const dmgStep = [0.15, 0.3, 0.5][rLv - 1];
      if (id === 'wukong') {
        s.damageMult *= 1 + dmgStep;
        if (rLv >= 3) s.statusDuration = (s.statusDuration ?? 2.0) + 0.5;
      } else if (id === 'taiyin') {
        s.damageMult *= 1 + dmgStep;
        if (rLv >= 3) s.statusDuration = (s.statusDuration ?? 1.5) + 0.5;
      } else if (id === 'nezha') {
        s.dotZoneDuration = (s.dotZoneDuration ?? 5) + rLv;
        if (rLv >= 3) s.damageMult *= 1.25;
      } else if (id === 'erlangshen') {
        s.damageMult *= 1 + dmgStep;
        if (rLv >= 3) s.count = 2;
      } else if (id === 'baigu') {
        s.count = (s.count ?? 7) + rLv;
      } else if (id === 'daji') {
        s.statusDuration = (s.statusDuration ?? 2) + [0.3, 0.6, 1.0][rLv - 1];
        if (rLv >= 3) s.statusValue = (s.statusValue ?? 0.3) + 0.1;
      } else if (id === 'niumowang') {
        s.radius = (s.radius ?? 520) * (1 + dmgStep);
        if (rLv >= 3) s.statusDuration = (s.statusDuration ?? 1.5) + 0.5;
      } else if (id === 'panguan') {
        s.dotZoneDuration = (s.dotZoneDuration ?? 5) + rLv;
        if (rLv >= 3) s.radius = (s.radius ?? 400) * 1.3;
      } else if (id === 'xiangyu') {
        s.damageMult *= 1 + dmgStep;
        if (rLv >= 3) s.damageMult *= 1.2;
      } else if (id === 'guanyu') {
        s.forceCritDuration = (s.forceCritDuration ?? 3) + rLv;
        if (rLv >= 3) s.damageMult *= 1.25;
      } else if (id === 'baiqi') {
        s.count = (s.count ?? 15) + rLv * 3;
      } else if (id === 'mulan') {
        s.count = (s.count ?? 20) + rLv * 4;
        if (rLv >= 3) { s.status = 'vuln'; s.statusValue = 0.05; s.statusDuration = 3.0; }
      } else if (id === 'zhuge') {
        s.statusDuration = (s.statusDuration ?? 1.5) + [0.3, 0.6, 1.0][rLv - 1];
        if (rLv >= 3) s.damageMult *= 1.25;
      } else if (id === 'libai') {
        s.count = (s.count ?? 8) + rLv * 2;
        if (rLv >= 3) s.damageMult *= 1.25;
      } else if (id === 'wuzetian') {
        s.cdReducePct = 0.25 + rLv * 0.05;
      } else if (id === 'huatuo') {
        s.shieldWallPct = (s.shieldWallPct ?? 0.2) + rLv * 0.05;
        if (rLv >= 3) s.radius = (s.radius ?? 360) * 1.3;
      }
    }

    return s;
  }

  private castSkill(hero: HeroRuntime, rawSpec: SkillSpec, target: EnemyRuntime, isUlt: boolean, isBasic: boolean): void {
    const spec = this.resolveSkillSpec(hero, rawSpec, isUlt, isBasic);

    if (isBasic) {
      this.eventQueue.push({ type: 'hero_attack', heroId: hero.config.id, slotIndex: hero.slotIndex });
    } else {
      this.eventQueue.push({
        type: 'skill_cast',
        heroId: hero.config.id,
        slotIndex: hero.slotIndex,
        skillName: spec.name,
        isUlt,
        kind: spec.kind,
        castVisual: hero.config.castVisual,
        x: hero.x,
        y: hero.y,
        targetX: target.x,
        targetY: target.y,
        radius: this.getEffectiveRadius(spec.radius ?? 140),
        colorHex: spec.colorHex,
        sfx: spec.sfx,
      });
    }

    // 关羽大招：进入 3+ 秒必暴击状态
    if (spec.forceCritDuration) {
      hero.guanyuForceCritTimer = Math.max(hero.guanyuForceCritTimer, spec.forceCritDuration);
    }

    // 城墙护盾附带（如牛魔蛮牛践踏）
    if (spec.shieldWallPct && spec.kind !== 'heal_wall') {
      this.applyWallHealAndShield(0, spec.shieldWallPct, false);
    }

    switch (spec.kind) {
      case 'projectile': {
        const count = spec.count ?? 1;
        const pierce = spec.pierce ?? 1;
        const baseAngle = Math.atan2(target.y - hero.y, target.x - hero.x);
        const spreadStep = count > 1 ? 0.14 : 0;

        // 木兰被动「巾帼不让」：每连续命中 10 箭（绿Lv3为 6 箭），下一箭必暴击
        let mulanForceCrit = false;
        if (isBasic && hero.config.id === 'mulan') {
          const threshold = this.getTraitLevel('g_mulan') >= 3 ? 6 : 10;
          hero.mulanHitCounter += 1;
          if (hero.mulanHitCounter >= threshold) {
            hero.mulanHitCounter = 0;
            mulanForceCrit = true;
          }
        }

        for (let i = 0; i < count; i++) {
          const angle = baseAngle + (i - (count - 1) / 2) * spreadStep;
          const speed = 740;
          this.projectiles.push({
            uid: this.nextUid++,
            heroId: hero.config.id,
            slotIndex: hero.slotIndex,
            x: hero.x,
            y: hero.y + 18,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            speed,
            damageMult: spec.damageMult,
            isUlt,
            isBasic,
            pierceLeft: pierce,
            hitEnemyIds: new Set(),
            radius: isBasic ? 14 : 20,
            colorHex: spec.colorHex,
            spec,
            forceCrit: mulanForceCrit,
            life: 1.8,
          });
        }
        break;
      }

      case 'aoe_blast':
      case 'knockback_wave': {
        const radius = this.getEffectiveRadius(spec.radius ?? 180);
        const cx = spec.kind === 'knockback_wave' ? BATTLE_WIDTH / 2 : target.x;
        const cy = spec.kind === 'knockback_wave' ? WALL_Y + 130 : target.y;
        // 二郎神蓝 Lv3 哮天破甲可同时锁定 2 个高血目标
        const anchors: EnemyRuntime[] = [target];
        if (hero.config.id === 'erlangshen' && !isUlt && (spec.count ?? 1) >= 2 && this.enemies.length > 1) {
          const second = this.enemies.find((e) => e.uid !== target.uid);
          if (second) anchors.push(second);
        }
        for (const anc of anchors) {
          const ax = spec.kind === 'knockback_wave' ? cx : anc.x;
          const ay = spec.kind === 'knockback_wave' ? cy : anc.y;
          for (const e of [...this.enemies]) {
            const dist = Math.hypot(e.x - ax, e.y - ay);
            if (dist <= radius + e.radius) {
              const centerBonus = spec.centerBonusMult && dist <= radius * 0.4 ? spec.centerBonusMult : 1.0;
              this.dealHeroDamage(hero, e, spec.damageMult * centerBonus, spec, isUlt, isBasic);
              // 妲己大招同时附带 30%+ 易伤 5s
              if (hero.config.id === 'daji' && isUlt) {
                this.applyStatus(hero, e, 'vuln', 5.0, spec.statusValue ?? 0.3, 1);
              }
            }
          }
        }
        break;
      }

      case 'beam': {
        const beams = spec.count ?? 1;
        const halfW = this.getEffectiveRadius(spec.radius ?? 100) * 0.7;
        for (let b = 0; b < beams; b++) {
          const bx = b === 0 ? target.x : Math.min(BATTLE_WIDTH - 60, Math.max(60, target.x + 120));
          for (const e of [...this.enemies]) {
            if (Math.abs(e.x - bx) <= halfW + e.radius) {
              this.dealHeroDamage(hero, e, spec.damageMult, spec, isUlt, false);
            }
          }
        }
        break;
      }

      case 'chain': {
        const maxJump = spec.count ?? 4;
        const sorted = [...this.enemies].sort(
          (a, b) => Math.hypot(a.x - target.x, a.y - target.y) - Math.hypot(b.x - target.x, b.y - target.y),
        );
        for (const e of sorted.slice(0, maxJump)) {
          this.dealHeroDamage(hero, e, spec.damageMult, spec, isUlt, false);
        }
        break;
      }

      case 'rain': {
        const drops = spec.count ?? 6;
        const r = this.getEffectiveRadius(spec.radius ?? 125);
        for (let i = 0; i < drops; i++) {
          if (this.enemies.length === 0) break;
          const anchor = spec.prioritizeBoss
            ? (this.pickTarget(hero, true, true) ?? this.enemies[0])
            : this.enemies[this.rng.int(0, this.enemies.length - 1)];
          const cx = anchor.x + this.rng.range(-40, 40);
          const cy = anchor.y + this.rng.range(-40, 40);
          for (const e of [...this.enemies]) {
            if (Math.hypot(e.x - cx, e.y - cy) <= r + e.radius) {
              this.dealHeroDamage(hero, e, spec.damageMult, spec, isUlt, false);
            }
          }
        }
        break;
      }

      case 'dot_zone': {
        this.dotZones.push({
          uid: this.nextUid++,
          heroId: hero.config.id,
          slotIndex: hero.slotIndex,
          x: target.x,
          y: target.y,
          radius: this.getEffectiveRadius(spec.radius ?? 220),
          remaining: spec.dotZoneDuration ?? 4.0,
          tickTimer: 0.05,
          spec,
          isUlt,
        });
        break;
      }

      case 'detonate_dot': {
        // 忘川判官「生死簿」：触发反应【毒爆】
        const r = this.getEffectiveRadius(spec.radius ?? 250);
        let detonatedAny = false;
        for (const e of [...this.enemies]) {
          if (Math.hypot(e.x - target.x, e.y - target.y) > r + e.radius) continue;
          const burn = e.statuses.burn;
          const poison = e.statuses.poison;
          if (burn || poison) {
            detonatedAny = true;
            let remainDotDmg = 0;
            if (burn) remainDotDmg += (burn.sourceAtk ?? hero.finalAtk) * 0.4 * burn.stacks * burn.remaining;
            if (poison) remainDotDmg += (poison.sourceAtk ?? hero.finalAtk) * 0.35 * poison.stacks * poison.remaining;
            const burstDmg = Math.max(hero.finalAtk * 1.2, remainDotDmg * spec.damageMult);
            this.applyRawReactionDamage(hero, e, burstDmg, 'poison_burst');

            // 向周围 145px 扩散 1 层同类状态
            const spreadKind: StatusKind = poison ? 'poison' : 'burn';
            for (const near of this.enemies) {
              if (near.uid !== e.uid && Math.hypot(near.x - e.x, near.y - e.y) <= 145) {
                this.applyStatus(hero, near, spreadKind, spreadKind === 'poison' ? 4.0 : 3.0, spreadKind === 'poison' ? 0.35 : 0.4, 1);
              }
            }
          } else {
            this.dealHeroDamage(hero, e, 1.0, spec, isUlt, false);
          }
        }
        // 判官被动「勾魂」：引爆时回复自身大招 15% 充能
        if (detonatedAny && hero.config.id === 'panguan') {
          hero.ultTimer = Math.max(0, hero.ultTimer - hero.ultCooldownMax * 0.15);
          if (hero.ultTimer <= 0) hero.ultReady = true;
        }
        break;
      }

      case 'buff_team': {
        if (spec.buffAtkPct && spec.buffDuration) {
          this.teamBuffAtkPct = Math.max(this.teamBuffAtkPct, spec.buffAtkPct);
          this.teamBuffTimer = Math.max(this.teamBuffTimer, spec.buffDuration);
        }
        if (spec.cdReducePct) {
          for (const ally of this.heroes) {
            ally.skillTimer *= 1 - spec.cdReducePct;
            ally.ultTimer *= 1 - spec.cdReducePct;
            if (ally.ultTimer <= 0) ally.ultReady = true;
          }
        }
        const r = this.getEffectiveRadius(spec.radius ?? 260);
        for (const e of [...this.enemies]) {
          if (Math.hypot(e.x - target.x, e.y - target.y) <= r + e.radius) {
            this.dealHeroDamage(hero, e, spec.damageMult, spec, isUlt, false);
          }
        }
        break;
      }

      case 'heal_wall': {
        this.applyWallHealAndShield(
          spec.healWallPct ?? 0,
          spec.shieldWallPct ?? 0,
          hero.config.id === 'huatuo',
          hero,
        );
        const r = this.getEffectiveRadius(spec.radius ?? 220);
        for (const e of [...this.enemies]) {
          if (e.y <= WALL_Y + r) {
            this.dealHeroDamage(hero, e, spec.damageMult, spec, isUlt, false);
          }
        }
        break;
      }
    }
  }

  // ============================================================
  // V2 四大严谨乘区 + 状态施加 + 4 大反应核心结算
  // ============================================================

  private dealHeroDamage(
    hero: HeroRuntime,
    enemy: EnemyRuntime,
    skillMult: number,
    spec: SkillSpec,
    isUlt: boolean,
    isBasic: boolean,
    forceCrit = false,
  ): void {
    if (enemy.hp <= 0) return;

    const isAoeOrPierce =
      spec.kind === 'aoe_blast' ||
      spec.kind === 'rain' ||
      spec.kind === 'knockback_wave' ||
      spec.kind === 'beam' ||
      spec.kind === 'dot_zone' ||
      (spec.pierce ?? 0) > 1;

    // 影狼词缀：30% 概率闪避单体弹道
    if (enemy.affix === 'dodge_single' && spec.kind === 'projectile' && !isAoeOrPierce && !isUlt) {
      if (this.rng.next() < 0.3) return;
    }

    // Boss 二阶段短暂 0.5s AOE 免疫
    if (enemy.aoeImmuneUntil && this.elapsed < enemy.aoeImmuneUntil && isAoeOrPierce) {
      return;
    }

    // 残血直接秒杀普通怪（项羽破釜沉舟 / 白起血戮穿心）
    if (
      spec.instaKillGruntBelow &&
      enemy.kind !== 'boss' &&
      enemy.kind !== 'elite' &&
      enemy.hp / enemy.maxHp <= spec.instaKillGruntBelow
    ) {
      const killDmg = enemy.hp;
      enemy.hp = 0;
      hero.totalDamage += killDmg;
      this.eventQueue.push({
        type: 'damage', x: enemy.x, y: enemy.y, amount: killDmg, isCrit: true, isUlt, heroId: hero.config.id, enemyUid: enemy.uid,
      });
      this.onEnemyKilled(enemy, hero);
      return;
    }

    // 1. 加攻区（区内相加）：女帝圣旨 + 女帝被动 + 通用词条 + 战神三杰典故 + 擂鼓主公技 + 个体条件加攻
    let atkZone =
      1 +
      this.teamBuffAtkPct +
      this.wuzetianPassiveAtkPct +
      this.getTraitLevel('gen_team_atk') * 0.12 +
      (this.loreBonds?.teamAtkPct ?? 0) +
      (this.lordDrumTimer > 0 ? this.lordDrumAtkPct : 0);
    if (isBasic && hero.config.id === 'wukong' && hero.wukongBasicBuffTimer > 0) atkZone += 0.35;
    if (isBasic && hero.config.id === 'taiyin' && (enemy.statuses.slow || enemy.statuses.freeze)) atkZone += 0.2;
    if (hero.config.id === 'baigu' && enemy.statuses.poison) atkZone += 0.15;
    if (isBasic && hero.config.id === 'guanyu' && hero.guanyuCritStacks > 0) {
      atkZone += hero.guanyuCritStacks * 0.3;
    }

    // 2. 易伤区（区内取最高：易伤与破甲同乘区不叠加）
    const vulnVal = enemy.statuses.vuln?.value ?? 0;
    const armorBreakVal = enemy.statuses.armor_break?.value ?? 0;
    const focusVuln =
      this.focusTargetUid === enemy.uid && this.focusRemaining > 0
        ? Math.max(FOCUS_VULN_BONUS, this.lordFocusVulnTimer > 0 ? this.lordFocusVulnBonus : 0)
        : 0;
    const vulnZone = 1 + Math.max(vulnVal, armorBreakVal, focusVuln);

    // 3. 暴击区（暴击率硬上限 75%，必暴状态绕过）
    let critRate = hero.critRate;
    if (this.lordBannerCritTimer > 0) critRate += this.lordBannerCritRate;
    if (hero.config.id === 'libai' && hero.libaiDrunkTimer > 0) critRate += 0.25;
    critRate = Math.min(0.75, critRate);
    const mustCrit = forceCrit || hero.guanyuForceCritTimer > 0;
    const isCrit = mustCrit || this.rng.next() < critRate;

    let critDmg = hero.critDmg;
    // 反应【天威易伤】：易伤目标被暴击，暴击伤害额外 +25%
    if (isCrit && vulnVal > 0) {
      critDmg += 0.25;
      this.reactionCounts.vuln_crit += 1;
      if (this.elapsed - this.lastVulnCritFxTime >= 1.2) {
        this.lastVulnCritFxTime = this.elapsed;
        this.emitReaction('vuln_crit', enemy.x, enemy.y, 0);
      }
    }
    const critZone = isCrit ? critDmg : 1.0;

    // 关羽被动「义薄云天」：暴击叠层（最多 3 层，4s 刷新）
    if (isCrit && hero.config.id === 'guanyu') {
      hero.guanyuCritStacks = Math.min(3, hero.guanyuCritStacks + 1);
      hero.guanyuCritTimer = 4.0;
    }

    // 4. 终伤区（克制相乘）
    let finalZone = 1.0;
    if ((this.loreBonds?.finalDmgPct ?? 0) > 0) {
      finalZone *= 1 + (this.loreBonds?.finalDmgPct ?? 0);
    }
    if (!isBasic && (this.loreBonds?.skillDmgPct ?? 0) > 0) {
      finalZone *= 1 + (this.loreBonds?.skillDmgPct ?? 0);
    }
    if ((this.loreBonds?.statusTargetDmgPct ?? 0) > 0 && (enemy.statuses.burn || enemy.statuses.poison)) {
      finalZone *= 1 + (this.loreBonds?.statusTargetDmgPct ?? 0);
    }
    const hpRatio = enemy.hp / enemy.maxHp;
    if (hpRatio < 0.3) {
      if (this.bonds.generalLowHpDmgPct > 0) finalZone *= 1 + this.bonds.generalLowHpDmgPct;
      if (hero.config.id === 'xiangyu') finalZone *= 1.3; // 霸王气
    }
    if (spec.executeThreshold && spec.executeMult && hpRatio < spec.executeThreshold) {
      finalZone *= spec.executeMult;
    }
    if (spec.bossBonusPct && (enemy.kind === 'boss' || enemy.kind === 'elite')) {
      finalZone *= 1 + spec.bossBonusPct;
    }
    if (spec.armorBreakBonusMult && armorBreakVal > 0) {
      finalZone *= spec.armorBreakBonusMult;
    }
    if (hero.config.id === 'niumowang' && spec.knockback && (enemy.kind === 'boss' || enemy.kind === 'elite')) {
      finalZone *= 1.2; // 牛魔蛮力
    }
    // 雷雨天时：雷/电系英雄（二郎真君、卧龙诸葛）伤害 ×1.20
    if (this.weather.lightningDmgMult !== 1.0 && (hero.config.id === 'erlangshen' || hero.config.id === 'zhuge')) {
      finalZone *= this.weather.lightningDmgMult;
    }

    // 护甲基础减伤 + v2 防御/词缀/入口冲锋护体/妖鼓手光环修正
    const defFactor = 100 / (100 + enemy.def);
    let specialDmgFactor = 1.0;

    // §12 入口冲锋护体：非溃兵怪前 25% 路径减伤 -30%→0
    if (!enemy.isFodder && !this.rangeTestMode) {
      const dist = calcEffectiveMarchDist(enemy.attackRange);
      const prog = Math.max(0, (enemy.spawnY - enemy.y) / dist);
      if (prog < 0.25) {
        const reduce = 0.3 * (1 - prog / 0.25);
        specialDmgFactor *= 1 - reduce;
      }
    }

    // A5 盾兵 / 重盾兵减伤（常规 -40%，AOE/穿透再 -20%；重盾半血破盾 5s 内 +20%）
    if (enemy.affix === 'shield_guard' || enemy.affix === 'heavy_shield') {
      if (enemy.shieldBrokenUntil && this.elapsed < enemy.shieldBrokenUntil) {
        specialDmgFactor *= 1.2;
      } else {
        specialDmgFactor *= 0.6;
        if (isAoeOrPierce) specialDmgFactor *= 0.8;
      }
    }

    // A7 妖鼓手减伤光环（-15%）
    if (enemy.auraDmgReduce && enemy.auraDmgReduce > 0) {
      specialDmgFactor *= Math.max(0.5, 1 - enemy.auraDmgReduce);
    }

    const dmgInt = Math.max(
      1,
      Math.round(hero.baseAtk * skillMult * atkZone * vulnZone * critZone * finalZone * defFactor * specialDmgFactor),
    );

    // 护盾优先承伤（如 Boss 二阶段 5% 护盾）
    let hpDmg = dmgInt;
    if (enemy.shieldHp > 0) {
      const absorbed = Math.min(enemy.shieldHp, hpDmg);
      enemy.shieldHp -= absorbed;
      hpDmg -= absorbed;
    }
    if (hpDmg > 0) {
      enemy.hp -= Math.min(enemy.hp, hpDmg);
    }
    hero.totalDamage += dmgInt;

    // 重盾兵破盾触发（首次血量 <= 50%，5s 内受伤 +20%）
    if (enemy.affix === 'heavy_shield' && !enemy.shieldBroken && enemy.hp > 0 && enemy.hp / enemy.maxHp <= 0.5) {
      enemy.shieldBroken = true;
      enemy.shieldBrokenUntil = this.elapsed + 5.0;
    }

    // Boss 三阶段机制触发（≤70% 护盾+召唤溃兵潮+0.5s AOE 免疫；≤35% 狂暴）
    if (enemy.kind === 'boss' && enemy.hp > 0) {
      const curRatio = enemy.hp / Math.max(1, enemy.maxHp);
      if ((enemy.bossPhase ?? 1) < 2 && curRatio <= 0.7) {
        enemy.bossPhase = 2;
        const sh = Math.round(enemy.maxHp * 0.05);
        enemy.shieldHp = sh;
        enemy.maxShieldHp = sh;
        enemy.aoeImmuneUntil = this.elapsed + 0.5;
        // 召唤 8 只溃兵潮（受同屏上限保护）
        const fdId = resolveChapterSlotMonsters(this.stage.chapter, 'FD')[0];
        for (let k = 0; k < 8 && this.enemies.length < BALANCE.aliveCap; k++) {
          this.spawnEnemy(fdId, 0.25, 1.0);
        }
      }
      if ((enemy.bossPhase ?? 1) < 3 && curRatio <= BOSS_ENRAGE_HP_RATIO) {
        enemy.bossPhase = 3;
      }
    }

    this.eventQueue.push({
      type: 'damage',
      x: enemy.x,
      y: enemy.y,
      amount: dmgInt,
      isCrit,
      isUlt,
      heroId: hero.config.id,
      enemyUid: enemy.uid,
    });

    // 反应【碎冰】：🧊 冻结目标被击退 / 眩晕类技能命中 → 周围 135px 爆发 ATK×150%
    if (enemy.statuses.freeze && (spec.knockback || spec.status === 'stun')) {
      delete enemy.statuses.freeze;
      const shatterDmg = Math.round(hero.baseAtk * 1.5);
      for (const near of [...this.enemies]) {
        if (Math.hypot(near.x - enemy.x, near.y - enemy.y) <= 135 + near.radius) {
          this.applyRawReactionDamage(hero, near, shatterDmg, 'shatter_ice', near.uid === enemy.uid);
        }
      }
    }

    // 反应【冰火碎裂】：🧊 冻结目标被 🔥 灼烧技能命中 → 解冻并追加 ATK×120%（3s 内限一次）
    if (enemy.statuses.freeze && spec.status === 'burn' && this.elapsed >= enemy.meltCooldownUntil) {
      enemy.meltCooldownUntil = this.elapsed + 3.0;
      delete enemy.statuses.freeze;
      this.applyRawReactionDamage(hero, enemy, Math.round(hero.baseAtk * 1.2), 'melt_shatter', true);
    }

    // 附加状态与击退
    if (enemy.hp > 0) {
      if (spec.status && spec.statusDuration) {
        this.applyStatus(hero, enemy, spec.status, spec.statusDuration, spec.statusValue ?? 0.25, spec.statusStacks ?? 1);
      }
      // 妲己被动「媚眼生花」：命中被易伤的敌人有 15% 几率眩晕 0.5s
      if (hero.config.id === 'daji' && enemy.statuses.vuln && this.rng.next() < 0.15) {
        this.applyStatus(hero, enemy, 'stun', 0.5, 1, 1);
      }
      if (spec.knockback && spec.knockback > 0 && enemy.affix !== 'knockback_immune') {
        const kbMult = hero.config.id === 'niumowang' ? 1.25 : 1.0;
        const resist = enemy.kind === 'boss' || enemy.kind === 'elite' ? 0.5 : 1.0;
        enemy.y = Math.min(BATTLE_HEIGHT - 20, enemy.y + spec.knockback * kbMult * resist);
      }
    } else {
      this.onEnemyKilled(enemy, hero);
    }
  }

  private applyRawReactionDamage(
    hero: HeroRuntime,
    enemy: EnemyRuntime,
    rawDmg: number,
    kind: ReactionKind,
    emitFx = true,
  ): void {
    if (enemy.hp <= 0) return;
    const dmgInt = Math.max(1, Math.round(rawDmg));
    enemy.hp -= Math.min(enemy.hp, dmgInt);
    hero.totalDamage += dmgInt;
    if (emitFx) {
      this.reactionCounts[kind] += 1;
      this.emitReaction(kind, enemy.x, enemy.y, dmgInt);
    }
    this.eventQueue.push({
      type: 'damage',
      x: enemy.x,
      y: enemy.y,
      amount: dmgInt,
      isCrit: true,
      isUlt: true,
      heroId: hero.config.id,
      enemyUid: enemy.uid,
    });
    if (enemy.hp <= 0) {
      this.onEnemyKilled(enemy, hero);
    }
  }

  private emitReaction(kind: ReactionKind, x: number, y: number, damage: number): void {
    const meta = REACTION_META[kind];
    this.eventQueue.push({
      type: 'reaction',
      kind,
      x,
      y,
      damage,
      label: meta.label,
      colorHex: meta.colorHex,
    });
  }

  private applyStatus(
    hero: HeroRuntime,
    enemy: EnemyRuntime,
    kind: StatusKind,
    duration: number,
    value: number,
    stacksToAdd = 1,
  ): void {
    if (kind === 'stun') {
      if (enemy.kind === 'boss') return; // Boss 免疫眩晕
      if (this.elapsed < enemy.stunImmuneUntil) return; // 4s 内只能晕一次
      const dur = duration + this.bonds.strategistControlDurBonus;
      enemy.stunImmuneUntil = this.elapsed + 4.0;
      enemy.statuses.stun = { remaining: dur, value: 1, stacks: 1 };
      this.controlAppliedCount += 1;
      hero.controlTriggerCount += 1;
      return;
    }

    if (kind === 'freeze') {
      if (this.elapsed < enemy.freezeImmuneUntil) return; // 5s 内只能冻一次
      const dur = Math.max(0.5, duration + this.bonds.strategistControlDurBonus + this.weather.freezeDurDelta);
      enemy.freezeImmuneUntil = this.elapsed + 5.0;
      enemy.statuses.freeze = { remaining: dur, value: 1, stacks: 1 };
      this.controlAppliedCount += 1;
      hero.controlTriggerCount += 1;
      return;
    }

    if (kind === 'slow') {
      const dur = duration + this.bonds.strategistControlDurBonus;
      const val = Math.min(0.75, value * (1 + this.bonds.strategistControlBoost) * this.weather.slowValueMult);
      const prev = enemy.statuses.slow;
      enemy.statuses.slow = {
        remaining: Math.max(prev?.remaining ?? 0, dur),
        value: Math.max(prev?.value ?? 0, val),
        stacks: 1,
      };
      this.controlAppliedCount += 1;
      hero.controlTriggerCount += 1;
      return;
    }

    if (kind === 'burn' || kind === 'poison') {
      const weatherDurMult = kind === 'burn' ? this.weather.burnDurMult : 1.0;
      const dur = duration * (1 + this.bonds.demonDotDurationPct + (this.loreBonds?.statusDurPct ?? 0)) * weatherDurMult;
      const maxStacks = kind === 'burn'
        ? (this.getTraitLevel('g_nezha') >= 3 ? 4 : 3)
        : (this.getTraitLevel('g_baigu') >= 3 ? 4 : 3);
      const prev = enemy.statuses[kind];
      enemy.statuses[kind] = {
        remaining: dur, // 刷新时长
        value,
        stacks: Math.min(maxStacks, (prev?.stacks ?? 0) + stacksToAdd),
        tickTimer: prev?.tickTimer ?? 0.9,
        sourceAtk: Math.max(prev?.sourceAtk ?? 0, hero.baseAtk),
        sourceHeroSlot: hero.slotIndex,
      };
      return;
    }

    if (kind === 'vuln' || kind === 'armor_break') {
      const prev = enemy.statuses[kind];
      enemy.statuses[kind] = {
        remaining: Math.max(prev?.remaining ?? 0, duration),
        value: Math.max(prev?.value ?? 0, value),
        stacks: 1,
      };
    }
  }

  private applyWallHealAndShield(
    healPct: number,
    shieldPct: number,
    isHuatuo: boolean,
    sourceHero?: HeroRuntime,
  ): void {
    const mult = (isHuatuo ? 1.2 : 1.0) * this.weather.wallHealShieldMult; // 华佗被动 + 阴风天时修正
    const heal = Math.round(this.wallMaxHp * healPct * mult);
    const shield = Math.round(this.wallMaxHp * shieldPct * mult);
    if (heal > 0) this.wallHp = Math.min(this.wallMaxHp, this.wallHp + heal);
    // 城墙护盾：取最高，不叠加
    if (shield > this.wallShield) this.wallShield = shield;
    if (sourceHero && (heal > 0 || shield > 0)) {
      sourceHero.healOrShieldAmount += heal + shield;
    }
    if (heal > 0 || shield > 0) {
      this.eventQueue.push({ type: 'wall_heal', amount: heal, shield });
    }
  }

  // ============================================================
  // 弹道、持续区域、敌怪与击杀处理
  // ============================================================

  private updateProjectiles(dt: number): void {
    const alive: ProjectileRuntime[] = [];
    for (const p of this.projectiles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0 || p.x < -40 || p.x > BATTLE_WIDTH + 40 || p.y < -40 || p.y > BATTLE_HEIGHT + 80) {
        continue;
      }

      const hero = this.heroes[p.slotIndex];
      let exhausted = false;
      for (const e of [...this.enemies]) {
        if (e.hp <= 0 || p.hitEnemyIds.has(e.uid)) continue;
        if (Math.hypot(e.x - p.x, e.y - p.y) <= e.radius + p.radius) {
          p.hitEnemyIds.add(e.uid);
          p.pierceLeft -= 1;
          if (hero) {
            this.dealHeroDamage(hero, e, p.damageMult, p.spec, p.isUlt, p.isBasic, p.forceCrit);
          }
          if (p.pierceLeft <= 0) {
            exhausted = true;
            break;
          }
        }
      }
      if (!exhausted) alive.push(p);
    }
    this.projectiles = alive;
  }

  private updateDotZones(dt: number): void {
    const alive: DotZoneRuntime[] = [];
    for (const z of this.dotZones) {
      z.remaining -= dt;
      z.tickTimer -= dt;
      if (z.tickTimer <= 0) {
        z.tickTimer = 1.0;
        const hero = this.heroes[z.slotIndex];
        if (hero) {
          for (const e of [...this.enemies]) {
            if (Math.hypot(e.x - z.x, e.y - z.y) <= z.radius + e.radius) {
              this.dealHeroDamage(hero, e, z.spec.damageMult, z.spec, z.isUlt, false);
            }
          }
        }
      }
      if (z.remaining > 0) alive.push(z);
    }
    this.dotZones = alive;
  }

  private updateEnemies(dt: number): void {
    const alive: EnemyRuntime[] = [];
    const dotBonus = 1 + this.bonds.demonDotDmgPct + (this.loreBonds?.dotDmgPct ?? 0) + (this.getTraitLevel('r_baigu') >= 3 ? 0.25 : 0);

    // 定期刷新敌军光环（妖卒队长鼓舞 / 妖医每秒回 3% 血 / 妖鼓手减伤 15%）
    this.auraRefreshTimer -= dt;
    if (this.auraRefreshTimer <= 0) {
      this.auraRefreshTimer = 0.25;
      for (const e of this.enemies) {
        e.auraAtkBonus = 0;
        e.auraDmgReduce = 0;
      }
      for (const src of this.enemies) {
        if (src.hp <= 0) continue;
        if (src.affix === 'inspire_aura') {
          for (const ally of this.enemies) {
            if (ally.hp > 0 && Math.hypot(ally.x - src.x, ally.y - src.y) <= 120) {
              ally.auraAtkBonus = Math.max(ally.auraAtkBonus ?? 0, 0.1);
            }
          }
        } else if (src.affix === 'heal_aura') {
          for (const ally of this.enemies) {
            if (ally.hp > 0 && ally.hp < ally.maxHp && Math.hypot(ally.x - src.x, ally.y - src.y) <= 150) {
              // 每 0.25s 回复 0.75%（等价 3%/s）
              ally.hp = Math.min(ally.maxHp, ally.hp + ally.maxHp * 0.0075);
            }
          }
        } else if (src.affix === 'drum_aura') {
          for (const ally of this.enemies) {
            if (ally.hp > 0 && Math.hypot(ally.x - src.x, ally.y - src.y) <= 150) {
              ally.auraDmgReduce = Math.max(ally.auraDmgReduce ?? 0, 0.15);
            }
          }
        }
      }
    }

    const overtimeMult = 1 + this.bossOvertimeTicks * 0.1;

    for (const e of this.enemies) {
      if (e.hp <= 0) continue;

      let speedFactor = 1.0;
      let immobilized = false;
      for (const key of Object.keys(e.statuses) as StatusKind[]) {
        const st = e.statuses[key];
        if (!st) continue;
        st.remaining -= dt;
        if (key === 'stun' || key === 'freeze') {
          immobilized = true;
        } else if (key === 'slow') {
          const effSlow = e.affix === 'slow_resist_50' ? st.value * 0.5 : st.value;
          speedFactor = Math.min(speedFactor, Math.max(0.25, 1 - effSlow));
        } else if (key === 'burn' || key === 'poison') {
          st.tickTimer = (st.tickTimer ?? 1.0) - dt;
          if (st.tickTimer <= 0) {
            st.tickTimer = 1.0;
            const owner = this.heroes[st.sourceHeroSlot ?? 0] ?? this.heroes[0];
            if (owner) {
              const rate = key === 'burn' ? 0.4 : 0.35;
              const weatherDotMult = key === 'burn' ? this.weather.burnDmgMult : this.weather.poisonDmgMult;
              const dotDmg = Math.max(
                1,
                Math.round((st.sourceAtk ?? owner.baseAtk) * rate * st.stacks * dotBonus * weatherDotMult),
              );
              e.hp -= Math.min(e.hp, dotDmg);
              owner.totalDamage += dotDmg;
              this.eventQueue.push({
                type: 'damage', x: e.x, y: e.y, amount: dotDmg, isCrit: false, isUlt: false, heroId: owner.config.id, enemyUid: e.uid,
              });
              // 反应【冰火碎裂】：冻结目标受灼烧 DOT 伤害命中
              if (key === 'burn' && e.statuses.freeze && this.elapsed >= e.meltCooldownUntil) {
                e.meltCooldownUntil = this.elapsed + 3.0;
                delete e.statuses.freeze;
                this.applyRawReactionDamage(owner, e, Math.round(owner.baseAtk * 1.2), 'melt_shatter', true);
              }
              if (e.hp <= 0) {
                this.onEnemyKilled(e, owner);
                break;
              }
            }
          }
        }
        if (st.remaining <= 0) delete e.statuses[key];
      }

      if (e.hp <= 0) continue;

      if (!immobilized) {
        const bossEnraged = e.kind === 'boss' && e.hp / Math.max(1, e.maxHp) <= BOSS_ENRAGE_HP_RATIO;
        const enrageSpeedMult = bossEnraged ? 1.4 : 1.0;
        const enrageAtkMult = bossEnraged ? 1.35 : 1.0;

        // 黑鬃骑词缀：进入 y < 700 后 1.5s 内冲刺提速 ×1.8
        let dashMult = 1.0;
        if (e.affix === 'charge_dash') {
          if (!e.dashed && e.y < 700) {
            e.dashed = true;
            e.dashTimer = 1.5;
          }
          if (e.dashTimer && e.dashTimer > 0) {
            e.dashTimer = Math.max(0, e.dashTimer - dt);
            dashMult = 1.8;
          }
        }

        // §4.4 速度多重加速叠加上限 ×1.6（不含减速）
        const boostMult = Math.min(
          BALANCE.speedMultCap,
          this.weather.enemySpeedMult * enrageSpeedMult * dashMult * overtimeMult,
        );
        const stopY = WALL_Y + e.attackRange;
        if (e.y > stopY) {
          e.y = Math.max(stopY, e.y - e.speed * speedFactor * boostMult * dt);
        } else {
          // §11.2 首次到达城墙给 50% 漏怪经验并记录漏怪
          if (!e.leakedExpGiven) {
            e.leakedExpGiven = true;
            this.leakedCount += 1;
            this.gainExpWithCatchup(e.exp * 0.5, true);
          }

          if (e.kind === 'boss') {
            // §10.3 Boss 抵达城门后每秒扣除城墙 3% 最大血量（叠超时狂暴）
            e.attackTimer -= dt;
            if (e.attackTimer <= 0) {
              e.attackTimer = 1.0;
              const bossWallDmg = Math.round(this.wallMaxHp * 0.03 * overtimeMult);
              this.damageWall(bossWallDmg, e, true);
            }
          } else {
            e.attackTimer -= dt * enrageAtkMult;
            if (e.attackTimer <= 0) {
              e.attackTimer = e.attackInterval;
              const atkWithAura = e.atk * (1 + (e.auraAtkBonus ?? 0)) * overtimeMult;
              this.damageWall(atkWithAura, e, false);
              if (e.affix === 'wall_burn') {
                this.wallBurnRemaining = 3.0;
                this.wallBurnDps = Math.max(this.wallBurnDps, Math.round(atkWithAura * 0.25));
                if (this.wallBurnTick <= 0) this.wallBurnTick = 1.0;
              }
            }
          }
        }
      }

      if (e.hp > 0) alive.push(e);
    }
    this.enemies = alive;
  }

  private damageWall(rawAtk: number, attacker?: EnemyRuntime, bypassReduce = false): void {
    const bastionReduce = this.getTraitLevel('wall_iron_bastion') * 0.1;
    const totalReduce = bypassReduce ? 0 : Math.min(0.75, this.wallDamageReduce + bastionReduce);
    const reduced = Math.max(1, Math.round(rawAtk * (1 - totalReduce)));
    let absorbed = 0;
    let remaining = reduced;
    if (this.wallShield > 0) {
      absorbed = Math.min(this.wallShield, remaining);
      this.wallShield -= absorbed;
      remaining -= absorbed;
    }
    if (remaining > 0) {
      this.wallHp = Math.max(0, this.wallHp - remaining);
    }
    // 城墙词条「铁棘反甲」：敌军攻墙时反弹伤害
    const thornsLv = this.getTraitLevel('wall_thorns');
    if (thornsLv > 0 && attacker && attacker.hp > 0 && this.heroes.length > 0) {
      const avgAtk = this.heroes.reduce((s, h) => s + h.baseAtk, 0) / this.heroes.length;
      const mult = thornsLv === 1 ? 0.15 : thornsLv === 2 ? 0.3 : 0.5;
      const reflect = Math.max(1, Math.round(avgAtk * mult));
      attacker.hp = Math.max(0, attacker.hp - reflect);
      if (attacker.hp <= 0) {
        this.onEnemyKilled(attacker, this.heroes[0]);
      }
    }
    this.eventQueue.push({
      type: 'wall_hit', damage: remaining, wallHp: this.wallHp, wallMaxHp: this.wallMaxHp, absorbed,
    });
  }

  private onEnemyKilled(enemy: EnemyRuntime, killer?: HeroRuntime): void {
    this.enemies = this.enemies.filter((x) => x.uid !== enemy.uid);
    this.killCount += 1;
    if (killer) killer.killCount += 1;
    const cmdGain = enemy.kind === 'boss' || enemy.kind === 'elite' ? 6 : 1.5;
    this.command = Math.min(this.commandMax, this.command + cmdGain);

    // 集火目标提前阵亡：立即清除标记并返还 2 秒 CD
    if (this.focusTargetUid === enemy.uid) {
      this.focusTargetUid = null;
      this.focusRemaining = 0;
      this.focusCooldown = Math.max(0, this.focusCooldown - FOCUS_KILL_CD_REFUND);
    }

    // 白起被动「杀神」：击杀精英 / Boss 后，3s 内攻速 +40%
    if (killer && killer.config.id === 'baiqi' && (enemy.kind === 'elite' || enemy.kind === 'boss')) {
      killer.baiqiKillSpeedTimer = 3.0;
    }

    // 妖灵 4 人羁绊：带 🔥/☠ 的敌人死亡时，向周围扩散爆裂（ATK×80%）
    if (this.bonds.demonDeathExplodeMult > 0 && (enemy.statuses.burn || enemy.statuses.poison)) {
      const refHero = killer ?? this.heroes[0];
      if (refHero) {
        const boomDmg = Math.round(refHero.baseAtk * this.bonds.demonDeathExplodeMult);
        const spreadKind: StatusKind = enemy.statuses.poison ? 'poison' : 'burn';
        for (const near of [...this.enemies]) {
          if (Math.hypot(near.x - enemy.x, near.y - enemy.y) <= 135 + near.radius) {
            this.applyRawReactionDamage(refHero, near, boomDmg, 'poison_burst', false);
            this.applyStatus(refHero, near, spreadKind, 3.0, spreadKind === 'poison' ? 0.35 : 0.4, 1);
          }
        }
      }
    }

    // 记录击杀深度（按当前波型统计）与 Boss 击杀时间
    const effDist = calcEffectiveMarchDist(enemy.attackRange);
    const depth = Math.max(0, Math.min(1, (enemy.spawnY - enemy.y) / effDist));
    const bucket = this.killDepthByKind[this.currentWaveKind];
    if (bucket) {
      bucket.sum += depth;
      bucket.count += 1;
    }
    if (enemy.kind === 'boss' && this.bossKilledAt < 0) {
      this.bossKilledAt = this.elapsed;
    }

    const baseExp = enemy.leakedExpGiven ? enemy.exp * 0.5 : enemy.exp;
    const gainedExp = this.gainExpWithCatchup(baseExp * this.weather.expGainMult, true);
    this.eventQueue.push({
      type: 'enemy_kill', x: enemy.x, y: enemy.y, exp: gainedExp, kind: enemy.kind,
    });
  }

  /** §11.1 追赶经验（仅在落后预期等级时增益，绝不削减） */
  private getExpectedBattleLevel(): number {
    const targetFullSec = this.totalWaves <= 10 ? 155 : 330;
    const targetLvMax = this.totalWaves <= 10 ? 10 : MAX_BATTLE_LEVEL;
    const ratio = Math.max(0, Math.min(1, this.elapsed / targetFullSec));
    return 1 + Math.floor(ratio * (targetLvMax - 1));
  }

  private gainExpWithCatchup(rawExp: number, allowLevelUp = true): number {
    if (rawExp <= 0) return 0;
    const delta = this.getExpectedBattleLevel() - this.battleLevel;
    const catchupMul = delta >= 3 ? 2.0 : delta >= 2 ? 1.5 : delta >= 1 ? 1.2 : 1.0;
    const loreExpMult = 1 + (this.loreBonds?.expMultBonus ?? 0);
    const gained = Math.round(rawExp * catchupMul * loreExpMult * 100) / 100;
    this.exp = Math.round((this.exp + gained) * 100) / 100;
    if (allowLevelUp && this.status === 'running' && this.battleLevel < MAX_BATTLE_LEVEL && this.exp >= this.expToNext) {
      this.triggerLevelUp();
    }
    return gained;
  }

  // ============================================================
  // 升级 3 选 1（6 色词条池 + 权重算法 + 硬约束 + 锁卡重抽）
  // ============================================================

  private triggerLevelUp(): void {
    if (this.battleLevel >= MAX_BATTLE_LEVEL) return;
    this.exp = Math.round(Math.max(0, this.exp - this.expToNext) * 100) / 100;
    this.battleLevel += 1;
    this.expToNext = nextBattleLevelExp(this.battleLevel);

    const offers = this.rollTraitOffers();
    if (offers.length === 0) return;

    this.pendingOffers = offers;
    this.status = 'choosing_trait';
    this.eventQueue.push({ type: 'level_up', level: this.battleLevel, offers });
  }

  /** 抽取 3 张词条（支持锁定槽位原位保留，满足全部 3 条硬约束） */
  rollTraitOffers(
    lockedSlot: number | null = null,
    lockedOffer?: TraitOffer,
    extraLocks: Array<{ slot: number; offer: TraitOffer }> = [],
  ): TraitOffer[] {
    const heroIds = new Set(this.heroes.map((h) => h.config.id));
    const activeFactions = new Set(this.bonds.activations.map((a) => a.faction));
    const weatherName = this.stage.weatherName ?? '';

    const heroPool = HERO_TRAIT_CONFIGS.filter(
      (t) => t.heroId && heroIds.has(t.heroId) && this.getTraitLevel(t.id) < t.maxStacks,
    );
    const supportPool: TraitConfig[] = [
      ...GENERIC_TRAIT_CONFIGS,
      ...WALL_TRAIT_CONFIGS,
      ...BOND_TRAIT_CONFIGS.filter((t) => t.requiredFaction && activeFactions.has(t.requiredFaction)),
    ].filter((t) => this.getTraitLevel(t.id) < t.maxStacks);

    // 反应搭档与当前最高输出主力，用于推荐与权重加成
    const reactionHeroIds = new Set<string>();
    for (const [a, b] of REACTION_PAIRS) {
      if (heroIds.has(a) && heroIds.has(b)) {
        reactionHeroIds.add(a);
        reactionHeroIds.add(b);
      }
    }
    const topDpsHeroId = this.getDpsLeaderboard()[0]?.heroId;

    const getRecommendInfo = (t: TraitConfig): { rec: boolean; reason: string } => {
      if (t.heroId && reactionHeroIds.has(t.heroId) && t.color !== 'green') {
        return { rec: true, reason: '反应联动' };
      }
      if (t.color === 'purple') {
        return { rec: true, reason: '羁绊共鸣' };
      }
      if (t.heroId && t.heroId === topDpsHeroId && t.color === 'red') {
        return { rec: true, reason: '主C必杀' };
      }
      if (weatherName && t.weatherTags?.includes(weatherName)) {
        return { rec: true, reason: '天时契合' };
      }
      if (t.color === 'red') {
        return { rec: true, reason: '必杀质变' };
      }
      return { rec: false, reason: '' };
    };

    const calcWeight = (t: TraitConfig): number => {
      const rec = getRecommendInfo(t).rec;
      const matchWeather = Boolean(weatherName && t.weatherTags?.includes(weatherName));
      return t.weight * (rec ? 1.5 : 1.0) * (matchWeather ? 1.3 : 1.0);
    };

    const slots: Array<TraitConfig | null> = [null, null, null];
    const usedIds = new Set<string>();
    const usedHeroColor = new Set<string>();

    if (lockedSlot !== null && lockedOffer && lockedSlot >= 0 && lockedSlot < 3) {
      slots[lockedSlot] = lockedOffer.trait;
      usedIds.add(lockedOffer.trait.id);
      if (lockedOffer.trait.heroId) {
        usedHeroColor.add(`${lockedOffer.trait.heroId}:${lockedOffer.trait.color}`);
      }
    }

    const lockedById = new Map<string, TraitOffer>();
    if (lockedOffer) lockedById.set(lockedOffer.trait.id, lockedOffer);
    for (const { slot, offer } of extraLocks) {
      if (slot < 0 || slot >= 3 || slots[slot]) continue;
      slots[slot] = offer.trait;
      usedIds.add(offer.trait.id);
      if (offer.trait.heroId) usedHeroColor.add(`${offer.trait.heroId}:${offer.trait.color}`);
      lockedById.set(offer.trait.id, offer);
    }

    const canPick = (t: TraitConfig): boolean => {
      if (usedIds.has(t.id)) return false;
      if (t.heroId && usedHeroColor.has(`${t.heroId}:${t.color}`)) return false;
      return true;
    };

    const hasHeroCard = () => slots.some((s) => Boolean(s?.heroId));

    for (let i = 0; i < 3; i++) {
      if (slots[i]) continue;
      const availHero = heroPool.filter(canPick);
      const availSupport = supportPool.filter(canPick);

      // 硬约束 1：若前面尚未有上阵英雄卡，且这是最后一个空槽，则强制从英雄池抽取
      const remainingEmpty = slots.filter((s, idx) => idx >= i && !s).length;
      const mustPickHero = !hasHeroCard() && remainingEmpty === 1 && availHero.length > 0;

      const supportChance = this.wallHp < this.wallMaxHp * 0.6 ? 0.35 : 0.25;
      const pickSupport = !mustPickHero && (availHero.length === 0 || (availSupport.length > 0 && this.rng.next() < supportChance));
      const pool = pickSupport ? availSupport : availHero.length > 0 ? availHero : availSupport;
      const item = this.rng.pickWeighted(pool, calcWeight);
      if (item) {
        slots[i] = item;
        usedIds.add(item.id);
        if (item.heroId) usedHeroColor.add(`${item.heroId}:${item.color}`);
      }
    }

    const picked = slots.filter((s): s is TraitConfig => Boolean(s));
    let hasRec = false;
    return picked.map((t, idx) => {
      const keptOffer = lockedById.get(t.id);
      if (keptOffer) {
        if (keptOffer.recommended) hasRec = true;
        return { ...keptOffer, currentStacks: this.getTraitLevel(t.id) };
      }
      const info = getRecommendInfo(t);
      let rec = false;
      let reason = '';
      if (!hasRec) {
        if (info.rec) {
          rec = true;
          reason = info.reason;
        } else if (idx === picked.length - 1) {
          rec = true;
          reason = '推荐强化';
        }
        if (rec) hasRec = true;
      }
      return {
        trait: t,
        currentStacks: this.getTraitLevel(t.id),
        recommended: rec,
        recommendReason: reason,
      };
    });
  }

  private recalcHeroStats(): void {
    const genCritRate = this.getTraitLevel('gen_team_crit') * 0.08;
    const genCritDmg = this.getTraitLevel('gen_team_crit') * 0.15;
    const genCd = this.getTraitLevel('gen_team_cd') * 0.08;
    const bondImmortalLv = this.getTraitLevel('bond_immortal_plus');
    const bondDemonLv = this.getTraitLevel('bond_demon_plus');
    const bondGeneralLv = this.getTraitLevel('bond_general_plus');
    const bondStrategistLv = this.getTraitLevel('bond_strategist_plus');

    for (const h of this.heroes) {
      const id = h.config.id;
      const fac = h.config.faction;
      let extraCrit = this.bonds.generalCritRate + genCritRate + (this.loreBonds?.critRate ?? 0) + (this.masterBonus?.critRate ?? 0);
      let extraCritDmg = this.bonds.generalCritDmg + genCritDmg + (this.loreBonds?.critDmg ?? 0) + (this.masterBonus?.critDmg ?? 0);
      if (fac === 'general' && bondGeneralLv > 0) {
        extraCritDmg += bondGeneralLv * 0.2;
      }

      if (id === 'guanyu') {
        const gLv = this.getTraitLevel('g_guanyu');
        extraCritDmg += gLv * 0.15;
        if (gLv >= 3) extraCrit += 0.1;
      } else if (id === 'baiqi' && this.getTraitLevel('g_baiqi') >= 3) {
        extraCrit += 0.1;
      } else if (id === 'libai' && this.getTraitLevel('g_libai') >= 3) {
        extraCritDmg += 0.25;
      }

      h.critRate = Math.min(0.75, h.config.critRate + extraCrit);
      h.critDmg = h.config.critDmg + extraCritDmg;

      // 阵营羁绊紫卡攻击加成
      let bondAtkBonus = 0;
      if (fac === 'immortal' && bondImmortalLv > 0) bondAtkBonus = bondImmortalLv * 0.18;
      else if (fac === 'demon' && bondDemonLv > 0) bondAtkBonus = bondDemonLv * 0.18;
      else if (fac === 'general' && bondGeneralLv > 0) bondAtkBonus = bondGeneralLv * 0.18;
      else if (fac === 'strategist' && bondStrategistLv > 0) bondAtkBonus = bondStrategistLv * 0.18;
      h.finalAtk = Math.round(h.baseAtk * (1 + bondAtkBonus));

      // 冷却计算：仙神羁绊 + 通用减 CD + 羁绊紫卡减 CD + 专属蓝 Lv3 固定减 CD
      const facCdBonus =
        (fac === 'immortal' ? bondImmortalLv * 0.05 : 0) +
        (fac === 'strategist' ? bondStrategistLv * 0.06 : 0);
      let skillCd = h.config.activeSkill.cooldown * (1 - Math.min(0.55, this.bonds.immortalSkillCdReduce + genCd + facCdBonus + (this.loreBonds?.skillCdReduce ?? 0)));
      const bLv = this.getTraitLevel(`b_${id}`);
      if (bLv >= 3) {
        if (['wukong', 'nezha', 'daji', 'niumowang', 'panguan', 'mulan', 'zhuge', 'libai'].includes(id)) {
          skillCd -= 1.0;
        } else if (id === 'baiqi') {
          skillCd -= 0.5;
        } else if (id === 'huatuo') {
          skillCd -= 1.5;
        }
      }
      h.skillCooldownMax = Math.max(1.8, skillCd);

      const ultCd = h.config.ultimate.cooldown * (1 - Math.min(0.55, this.bonds.immortalUltCdReduce + genCd + facCdBonus));
      h.ultCooldownMax = Math.max(5.0, ultCd);
    }
  }

  /**
   * M3-3.5：释放已装配的主公技（校验军令与冷却并触发战场效果）
   */
  castLordSkill(skillId: LordSkillId): { ok: boolean; message: string } {
    if (this.status !== 'running') {
      return { ok: false, message: '战斗未在进行中' };
    }
    const slot = this.lordSkillSlots.find((s) => s.id === skillId);
    if (!slot) {
      return { ok: false, message: '未装配该主公技' };
    }
    if (slot.cdRemaining > 0) {
      return { ok: false, message: `${slot.name}冷却中 (${slot.cdRemaining.toFixed(1)}s)` };
    }
    if (this.command < slot.costCommand) {
      return { ok: false, message: `军令不足（需要 ${slot.costCommand}）` };
    }

    this.command = Math.max(0, this.command - slot.costCommand);
    slot.cdRemaining = slot.cooldown;
    const bonus = Math.max(0, slot.level - 1);

    switch (skillId) {
      case 'drum': {
        this.lordDrumSpeedPct = 0.35 + bonus * 0.02;
        this.lordDrumAtkPct = 0.2 + bonus * 0.01;
        this.lordDrumTimer = 6.0;
        return { ok: true, message: `擂鼓助威！全队攻速+${Math.round(this.lordDrumSpeedPct * 100)}% 攻击+${Math.round(this.lordDrumAtkPct * 100)}%` };
      }
      case 'focus_boost': {
        if (this.focusTargetUid === null || this.focusRemaining <= 0) {
          const sorted = [...this.enemies].sort((a, b) => a.y - b.y);
          if (sorted.length > 0) {
            this.focusTargetUid = sorted[0].uid;
          }
        }
        this.focusRemaining = Math.max(this.focusRemaining, 6.0);
        this.lordFocusVulnBonus = 0.3 + bonus * 0.02;
        this.lordFocusVulnTimer = 6.0;
        return { ok: true, message: `集火强化！目标易伤+${Math.round(this.lordFocusVulnBonus * 100)}%` };
      }
      case 'iron_wall': {
        const shieldAdd = Math.round(this.wallMaxHp * (0.18 + bonus * 0.01));
        const healAdd = Math.round(this.wallMaxHp * (0.06 + Math.floor(bonus / 2) * 0.01));
        this.wallShield = Math.min(Math.round(this.wallMaxHp * 0.5), this.wallShield + shieldAdd);
        this.wallHp = Math.min(this.wallMaxHp, this.wallHp + healAdd);
        this.totalHealAndShield += shieldAdd + healAdd;
        return { ok: true, message: `坚壁清野！护盾+${shieldAdd} 回血+${healAdd}` };
      }
      case 'thunder': {
        const targets = [...this.enemies]
          .sort((a, b) => (b.kind === 'boss' || b.kind === 'elite' ? 1 : 0) - (a.kind === 'boss' || a.kind === 'elite' ? 1 : 0) || a.y - b.y)
          .slice(0, 6);
        const avgAtk =
          this.heroes.length > 0
            ? this.heroes.reduce((s, h) => s + h.finalAtk, 0) / this.heroes.length
            : 100;
        const mult = 2.8 + bonus * 0.2;
        const rawDmg = Math.max(10, Math.round(avgAtk * mult));
        const refHero = this.heroes[0];
        for (const e of targets) {
          e.hp = Math.max(0, e.hp - rawDmg);
          if (refHero) refHero.totalDamage += rawDmg;
          this.eventQueue.push({
            type: 'damage',
            x: e.x,
            y: e.y,
            amount: rawDmg,
            isCrit: true,
            isUlt: true,
            heroId: refHero?.config.id ?? 'zhuge',
            enemyUid: e.uid,
          });
          if (e.hp <= 0) {
            this.onEnemyKilled(e, refHero);
          } else if (e.kind === 'boss') {
            e.statuses.armor_break = { remaining: 4.0, value: 0.25, stacks: 1, tickTimer: 0, sourceAtk: rawDmg, sourceHeroSlot: 0 };
          } else {
            e.statuses.stun = { remaining: 1.5, value: 1, stacks: 1, tickTimer: 0, sourceAtk: rawDmg, sourceHeroSlot: 0 };
          }
        }
        return { ok: true, message: `九霄天雷！轰击 ${targets.length} 名敌军` };
      }
      case 'soul_banner': {
        const reduceRatio = 0.35 + bonus * 0.02;
        for (const h of this.heroes) {
          h.skillTimer = Math.max(0, h.skillTimer * (1 - reduceRatio));
          h.ultTimer = Math.max(0, h.ultTimer * (1 - reduceRatio));
          if (h.ultTimer <= 0) h.ultReady = true;
        }
        this.lordBannerCritRate = 0.15;
        this.lordBannerCritTimer = 5.0;
        return { ok: true, message: `招魂战旗！全队冷却-${Math.round(reduceRatio * 100)}% 暴击+15%` };
      }
    }
  }
}
