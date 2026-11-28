import { HERO_CONFIGS } from '../configs/HeroConfigs.ts';
import { SeededRng } from '../SeededRng.ts';
import type { GachaPullItem, PlayerSaveData, Rarity } from '../types.ts';

export const GACHA_COST_SINGLE = 180;
export const GACHA_COST_TEN = 1680;
export const PITY_SR_LIMIT = 10;
export const PITY_SSR_LIMIT = 50;

export const DUPLICATE_SHARDS: Record<Rarity, number> = {
  R: 10,
  SR: 20,
  SSR: 30,
};

const POOL_BY_RARITY: Record<Rarity, string[]> = {
  R: HERO_CONFIGS.filter((h) => h.rarity === 'R').map((h) => h.id),
  SR: HERO_CONFIGS.filter((h) => h.rarity === 'SR').map((h) => h.id),
  SSR: HERO_CONFIGS.filter((h) => h.rarity === 'SSR').map((h) => h.id),
};

export interface GachaResult {
  ok: boolean;
  reason?: string;
  items: GachaPullItem[];
}

/**
 * 执行招募抽卡（支持 1 抽或 10 连，带 10 抽 SR+ 小保底与 50 抽 SSR 大保底）
 */
export function performGacha(
  save: PlayerSaveData,
  count: 1 | 10,
  rng: SeededRng = new SeededRng(),
): GachaResult {
  const cost = count === 10 ? GACHA_COST_TEN : GACHA_COST_SINGLE;
  if (save.gem < cost) {
    return { ok: false, reason: '元宝不足', items: [] };
  }

  save.gem -= cost;
  const items: GachaPullItem[] = [];

  for (let i = 0; i < count; i++) {
    save.totalPulls += 1;
    save.pitySrCount += 1;
    save.pitySsrCount += 1;

    let rarity: Rarity;
    if (save.pitySsrCount >= PITY_SSR_LIMIT) {
      rarity = 'SSR';
    } else if (save.pitySrCount >= PITY_SR_LIMIT) {
      rarity = rng.next() < 0.22 ? 'SSR' : 'SR';
    } else {
      const roll = rng.next();
      if (roll < 0.08) rarity = 'SSR';
      else if (roll < 0.35) rarity = 'SR';
      else rarity = 'R';
    }

    if (rarity === 'SSR') {
      save.pitySsrCount = 0;
      save.pitySrCount = 0;
    } else if (rarity === 'SR') {
      save.pitySrCount = 0;
    }

    const pool = POOL_BY_RARITY[rarity];
    const heroId = pool[rng.int(0, pool.length - 1)];

    const existing = save.heroes[heroId];
    if (!existing) {
      save.heroes[heroId] = {
        id: heroId,
        level: 1,
        tier: 0,
        stars: 1,
        shards: 0,
      };
      items.push({ heroId, rarity, isNew: true, shardsGained: 0 });
    } else {
      const shards = DUPLICATE_SHARDS[rarity];
      existing.shards += shards;
      items.push({ heroId, rarity, isNew: false, shardsGained: shards });
    }
  }

  return { ok: true, items };
}
