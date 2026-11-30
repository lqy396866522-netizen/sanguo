import { HERO_MAP } from '../configs/HeroConfigs.ts';
import { getNobilityConfig } from '../configs/NobilityConfigs.ts';
import type { HeroSaveState, LoreBondSummary, PlayerSaveData, Rarity, TeamBondSummary } from '../types.ts';

export const STAR_UP_SHARD_COSTS = [20, 40, 80, 120]; // 旧版只读常量保留兼容
export const MAX_HERO_STARS = 5;
export const IDLE_MAX_MINUTES = 12 * 60; // 挂机累计上限 12 小时

export interface StarUpSoulCost {
  heroSoul: number;
  factionSoul: number;
  anySoul: number;
}

/** V1 三魂升星消耗表：★1->★2, ★2->★3, ★3->★4, ★4->★5 */
export const STAR_UP_SOUL_COSTS: StarUpSoulCost[] = [
  { heroSoul: 10, factionSoul: 5, anySoul: 2 },
  { heroSoul: 20, factionSoul: 10, anySoul: 4 },
  { heroSoul: 40, factionSoul: 20, anySoul: 8 },
  { heroSoul: 80, factionSoul: 40, anySoul: 16 },
];

export function getStarUpSoulCost(stars: number): StarUpSoulCost | null {
  if (stars >= MAX_HERO_STARS || stars < 1) return null;
  return STAR_UP_SOUL_COSTS[stars - 1] ?? null;
}

/** 技能点等级对战斗伤害倍率加成（普攻 +12%/级，主动 +15%/级，大招 +18%/级） */
export function getSkillLevelDamageMult(level: number, kind: 'basic' | 'skill' | 'ult'): number {
  const extra = Math.max(0, Math.floor(level || 1) - 1);
  if (kind === 'basic') return 1 + extra * 0.12;
  if (kind === 'skill') return 1 + extra * 0.15;
  return 1 + extra * 0.18;
}

/** 主动技技能点等级对冷却缩减倍率（每级 -3%，封顶 -30%） */
export function getSkillLevelCdFactor(level: number): number {
  const extra = Math.max(0, Math.floor(level || 1) - 1);
  return Math.max(0.7, 1 - extra * 0.03);
}

/** 一键升级预计算：不超过当前阶位 maxLv，返回预计升至等级与总消耗 */
export function previewBatchUpgrade(
  hs: HeroSaveState,
  availableCoin: number,
  availableFood: number,
): { fromLv: number; toLv: number; levelsGained: number; totalCoin: number; totalFood: number } {
  const maxLv = getHeroMaxLevel(hs.tier);
  let curLv = hs.level;
  let coinLeft = Math.max(0, Math.floor(availableCoin));
  let foodLeft = Math.max(0, Math.floor(availableFood));
  let totalCoin = 0;
  let totalFood = 0;

  while (curLv < maxLv) {
    const c = getHeroLevelUpCost(curLv);
    if (coinLeft < c.coin || foodLeft < c.food) break;
    coinLeft -= c.coin;
    foodLeft -= c.food;
    totalCoin += c.coin;
    totalFood += c.food;
    curLv += 1;
  }

  return {
    fromLv: hs.level,
    toLv: curLv,
    levelsGained: curLv - hs.level,
    totalCoin,
    totalFood,
  };
}

export const HERO_SYNTH_SOUL_COSTS: Record<Rarity, number> = {
  R: 20,
  SR: 40,
  SSR: 80,
};

const STAR_MULTIPLIERS = [1.0, 1.25, 1.6, 2.05, 2.6];
const TIER_TOKEN_COSTS = [10, 20, 35, 55, 80];

/** V1 英雄等级上限：0 阶 20 级，每进阶 +10 级 */
export function getHeroMaxLevel(tier: number): number {
  return 20 + Math.max(0, Math.floor(tier)) * 10;
}

/** 进阶质变节点说明（3/6/9/12+ 阶） */
export function getTierUnlockDesc(tier: number): string | null {
  if (tier === 3) return '解锁英雄专属被动天赋！';
  if (tier === 6) return '主动技获得额外强化效果！';
  if (tier === 9) return '终极必杀技能范围 +15%！';
  if (tier >= 12) return '终局突破：属性成长额外 +3%！';
  return null;
}

function getRarityBaseFactor(rarity: Rarity): number {
  if (rarity === 'SSR') return 1.25;
  if (rarity === 'R') return 0.85;
  return 1.0;
}

function getStarMult(stars: number): number {
  const s = Math.max(1, Math.floor(stars));
  if (s <= STAR_MULTIPLIERS.length) return STAR_MULTIPLIERS[s - 1];
  return 2.6 + (s - 5) * 0.3;
}

function getTierBonus(tier: number): number {
  const t = Math.max(0, Math.floor(tier));
  return 1 + 0.02 * t + (t >= 12 ? 0.03 * (t - 11) : 0);
}

/** 计算英雄当前有效攻击力（V1 公式，含等级、星级、阶位及可选外部收藏/典故加成） */
export function calcHeroAtk(save: HeroSaveState, externalAtkPct = 0): number {
  const cfg = HERO_MAP[save.id];
  if (!cfg) return 40;
  const lvPart = 1 + 0.08 * Math.max(0, save.level - 1);
  return Math.round(cfg.baseAtk * lvPart * getStarMult(save.stars) * getTierBonus(save.tier) * (1 + Math.max(0, externalAtkPct)));
}

/** 计算英雄当前守护值（V1 公式：SR 基础 40，SSR ×1.25，R ×0.85，折算城墙血量） */
export function calcHeroGuard(save: HeroSaveState): number {
  const cfg = HERO_MAP[save.id];
  if (!cfg) return 30;
  const baseGuard = Math.round(40 * getRarityBaseFactor(cfg.rarity));
  const lvPart = 1 + 0.08 * Math.max(0, save.level - 1);
  return Math.round(baseGuard * lvPart * getStarMult(save.stars) * getTierBonus(save.tier));
}

/** 计算单个英雄战力（V1 5.2 公式：(ATK×3 + GUARD) × (1 + 0.04×(技能总和-4))） */
export function calcHeroPower(save: HeroSaveState, externalAtkPct = 0): number {
  const cfg = HERO_MAP[save.id];
  if (!cfg) return 0;
  const slv = save.skillLv ?? { basic: 1, skill: 1, ult: 1, passive: 1 };
  const skillSum = slv.basic + slv.skill + slv.ult + slv.passive;
  const skillMult = 1 + 0.04 * Math.max(0, skillSum - 4);
  return Math.round((calcHeroAtk(save, externalAtkPct) * 3 + calcHeroGuard(save)) * skillMult);
}

/** 计算全部已拥有英雄的总等级（用于门客总等级条与门客大师） */
export function calcTotalHeroLevel(save: PlayerSaveData): number {
  let sum = 0;
  for (const hs of Object.values(save.heroes ?? {})) {
    sum += Math.max(1, Math.floor(hs.level || 1));
  }
  return sum;
}

/** 计算当前 5 人编队总战力（含 V2 阵营羁绊、M3 典故羁绊/永久收藏、图鉴收集与城墙加成） */
export function calcTeamPower(
  save: PlayerSaveData,
  bonds: TeamBondSummary,
  lore?: LoreBondSummary,
  extraAtkPct = 0,
  extraWallHpPct = 0,
): number {
  const colAtkPct = (lore?.collectionAtkPct ?? 0) + Math.max(0, extraAtkPct);
  let sum = 0;
  for (const id of save.team) {
    const hs = save.heroes[id];
    if (hs) sum += calcHeroPower(hs, colAtkPct);
  }
  const loreBonus = lore
    ? lore.activeList.length * 0.05 +
      lore.teamAtkPct * 0.6 +
      lore.finalDmgPct * 0.8 +
      lore.critRate * 0.5 +
      lore.critDmg * 0.3 +
      lore.atkSpeedPct * 0.5
    : 0;
  const bondBonus =
    1 +
    bonds.activations.length * 0.06 +
    bonds.generalCritRate * 0.5 +
    bonds.immortalSkillCdReduce * 0.5 +
    loreBonus;
  const wallBonus = Math.round(save.wallLevel * 50 * (1 + (lore?.collectionWallHpPct ?? 0) + Math.max(0, extraWallHpPct)));
  let lordSkillBonus = 0;
  for (const sid of save.lordSkills?.equipped ?? []) {
    const lv = Math.max(1, save.lordSkills?.levels?.[sid] ?? 1);
    lordSkillBonus += (lv - 1) * 60;
  }
  return Math.round(sum * bondBonus + wallBonus + lordSkillBonus);
}

/** V1 英雄升级消耗（coin = round(40 × L^1.6), food = round(coin × 0.5)，保留 gold/expPill 兼容字段） */
export function getHeroLevelUpCost(level: number): {
  coin: number;
  food: number;
  gold: number;
  expPill: number;
} {
  const lv = Math.max(1, Math.floor(level));
  const coin = Math.round(40 * Math.pow(lv, 1.6));
  const food = Math.round(coin * 0.5);
  return { coin, food, gold: coin, expPill: food };
}

/** 是否达到当前阶位等级上限，需要进阶突破（maxLv = 20 + 10 × tier） */
export function needsTierBreakthrough(save: HeroSaveState): boolean {
  return save.level >= getHeroMaxLevel(save.tier);
}

/** V1 进阶消耗（将符 + 铜钱 = 当前上限级升级铜钱 × 10，保留 gold/stone 兼容字段） */
export function getTierBreakCost(tier: number): {
  coin: number;
  tierToken: number;
  gold: number;
  stone: number;
} {
  const t = Math.max(0, Math.floor(tier));
  const tierToken = t < TIER_TOKEN_COSTS.length ? TIER_TOKEN_COSTS[t] : 80 + (t - 4) * 30;
  const maxLv = getHeroMaxLevel(t);
  const coin = getHeroLevelUpCost(maxLv).coin * 10;
  return { coin, tierToken, gold: coin, stone: tierToken };
}

/** 获取未拥有英雄魂合成所需本体魂数量 */
export function getHeroSynthSoulCost(rarity: Rarity): number {
  return HERO_SYNTH_SOUL_COSTS[rarity];
}

/** 升星所需碎片（已满星返回 null） */
export function getStarUpShardCost(stars: number): number | null {
  if (stars >= MAX_HERO_STARS) return null;
  return STAR_UP_SHARD_COSTS[stars - 1] ?? null;
}

/** 城墙最大血量与减伤 */
export function calcWallStats(wallLevel: number): { maxHp: number; damageReduce: number; upgradeGold: number } {
  const maxHp = Math.round(1200 + (wallLevel - 1) * 320 + Math.pow(wallLevel - 1, 1.45) * 45);
  const damageReduce = Math.min(0.4, Number(((wallLevel - 1) * 0.015).toFixed(3)));
  const upgradeGold = Math.round(180 * Math.pow(1.22, wallLevel - 1));
  return { maxHp, damageReduce, upgradeGold };
}

/**
 * 城墙实战总属性拆解（基础城墙 + 上阵英雄守护折算 + 城主爵位城防加成）
 */
export function calcTotalWallBattleStats(
  wallLevel: number,
  nobilityLv: number,
  teamHeroSaves: HeroSaveState[],
  collectionWallHpPct = 0,
): {
  baseMaxHp: number;
  heroGuardTotal: number;
  heroGuardHpBonus: number;
  nobilityBonusPct: number;
  nobilityHpBonus: number;
  collectionBonusPct: number;
  collectionHpBonus: number;
  maxHp: number;
  damageReduce: number;
  upgradeGold: number;
} {
  const base = calcWallStats(wallLevel);
  const heroGuardTotal = teamHeroSaves.reduce((sum, hs) => sum + calcHeroGuard(hs), 0);
  const heroGuardHpBonus = Math.round(heroGuardTotal * 8);
  const nobility = getNobilityConfig(nobilityLv);
  const nobilityBonusPct = nobility.wallHpBonusPct;
  const subTotal = base.maxHp + heroGuardHpBonus;
  const nobilityHpBonus = Math.round(subTotal * nobilityBonusPct);
  const collectionBonusPct = Math.max(0, collectionWallHpPct);
  const collectionHpBonus = Math.round(subTotal * collectionBonusPct);
  return {
    baseMaxHp: base.maxHp,
    heroGuardTotal,
    heroGuardHpBonus,
    nobilityBonusPct,
    nobilityHpBonus,
    collectionBonusPct,
    collectionHpBonus,
    maxHp: subTotal + nobilityHpBonus + collectionHpBonus,
    damageReduce: base.damageReduce,
    upgradeGold: base.upgradeGold,
  };
}

/** 计算当前可领取的挂机收益 */
export function calcIdleRewards(
  maxClearedStage: number,
  lastClaimMs: number,
  nowMs: number = Date.now(),
): { minutes: number; gold: number; expPill: number; stone: number } {
  const diffMin = Math.max(0, Math.floor((nowMs - lastClaimMs) / 60000));
  const minutes = Math.min(IDLE_MAX_MINUTES, diffMin);
  if (minutes <= 0) return { minutes: 0, gold: 0, expPill: 0, stone: 0 };

  const stageFactor = Math.max(1, maxClearedStage);
  const goldPerMin = 12 + stageFactor * 6;
  const pillPerMin = 1.6 + stageFactor * 0.7;
  const stonePerMin = 0.25 + stageFactor * 0.1;

  return {
    minutes,
    gold: Math.round(minutes * goldPerMin),
    expPill: Math.round(minutes * pillPerMin),
    stone: Math.floor(minutes * stonePerMin),
  };
}
