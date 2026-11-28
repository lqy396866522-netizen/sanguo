import { HERO_MAP } from '../configs/HeroConfigs.ts';
import type { HeroSaveState, PlayerSaveData, TeamBondSummary } from '../types.ts';

export const STAR_UP_SHARD_COSTS = [20, 40, 80, 120]; // 1->2, 2->3, 3->4, 4->5
export const MAX_HERO_STARS = 5;
export const IDLE_MAX_MINUTES = 12 * 60; // 挂机累计上限 12 小时

/** 计算英雄当前有效攻击力（含等级、进阶、星级） */
export function calcHeroAtk(save: HeroSaveState): number {
  const cfg = HERO_MAP[save.id];
  if (!cfg) return 40;
  const lvPart = cfg.baseAtk + (save.level - 1) * cfg.atkGrowth;
  const tierMult = 1 + save.tier * 0.22;
  const starMult = 1 + (save.stars - 1) * 0.18;
  return Math.round(lvPart * tierMult * starMult);
}

/** 计算单个英雄战力估值 */
export function calcHeroPower(save: HeroSaveState): number {
  const cfg = HERO_MAP[save.id];
  if (!cfg) return 0;
  const rarityWeight = cfg.rarity === 'SSR' ? 1.28 : cfg.rarity === 'SR' ? 1.12 : 1.0;
  return Math.round(calcHeroAtk(save) * (3.2 + save.stars * 0.45) * rarityWeight);
}

/** 计算当前 5 人编队总战力（含 V2 阵营羁绊与城墙加成） */
export function calcTeamPower(save: PlayerSaveData, bonds: TeamBondSummary): number {
  let sum = 0;
  for (const id of save.team) {
    const hs = save.heroes[id];
    if (hs) sum += calcHeroPower(hs);
  }
  const bondBonus = 1 + bonds.activations.length * 0.12 + bonds.generalCritRate + bonds.immortalSkillCdReduce;
  const wallBonus = save.wallLevel * 24;
  return Math.round(sum * bondBonus + wallBonus);
}

/** 英雄升级消耗 */
export function getHeroLevelUpCost(level: number): { gold: number; expPill: number } {
  return {
    gold: Math.round(60 * Math.pow(1.16, level - 1)),
    expPill: Math.round(10 + (level - 1) * 6),
  };
}

/** 是否需要进阶突破（每 10 级卡一次阶，如 10级/tier0 -> 进阶到 tier1） */
export function needsTierBreakthrough(save: HeroSaveState): boolean {
  return save.level >= (save.tier + 1) * 10;
}

/** 进阶消耗 */
export function getTierBreakCost(tier: number): { gold: number; stone: number } {
  return {
    gold: Math.round(350 * Math.pow(1.65, tier)),
    stone: Math.round(12 * Math.pow(1.5, tier)),
  };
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
