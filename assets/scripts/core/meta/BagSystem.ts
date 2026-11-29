import { HERO_CONFIGS } from '../configs/HeroConfigs.ts';
import {
  type BagCategory,
  ITEM_CONFIG_MAP,
  ITEM_CONFIGS,
  type ItemConfig,
} from '../configs/ItemConfigs.ts';
import { getHeroSynthSoulCost } from './GrowthSystem.ts';
import type { ResourceManager } from '../ResourceManager.ts';
import type { PlayerSaveData, Rarity } from '../types.ts';

export const BAG_BATCH_USE_MAX = 99;

export interface BagItemEntry {
  config: ItemConfig;
  count: number;
  /** 是否为未拥有英雄的魂且已达到合成门槛 */
  canSynthesize: boolean;
  /** 合成所需门槛（仅未拥有英雄魂有效） */
  synthNeed: number;
  /** 对应英雄是否已拥有 */
  ownedHero: boolean;
  /** 是否可直接开启使用（礼包类） */
  canUse: boolean;
  /** 物品格是否展示角标红点 */
  hasRedDot: boolean;
}

const RARITY_WEIGHT: Record<Rarity, number> = {
  SSR: 3,
  SR: 2,
  R: 1,
};

const CATEGORY_WEIGHT: Record<Exclude<BagCategory, 'all'>, number> = {
  chest: 5,
  soul: 4,
  consumable: 3,
  material: 2,
  equip: 1,
};

/** 聚合查询指定分类下所有持有量 > 0 的背包物品（单一真相源：直读 ResourceManager 与 save.bag） */
export function getBagItems(
  save: PlayerSaveData,
  resources: ResourceManager,
  category: BagCategory = 'all',
): BagItemEntry[] {
  const result: BagItemEntry[] = [];
  const bagMap = save.bag ?? {};

  for (const cfg of ITEM_CONFIGS) {
    if (category !== 'all' && cfg.category !== category) continue;

    const count =
      cfg.storage === 'bag'
        ? Math.max(0, Math.floor(bagMap[cfg.id] ?? 0))
        : resources.get(cfg.id);

    if (count <= 0) continue;

    let ownedHero = false;
    let synthNeed = 0;
    let canSynthesize = false;

    if (cfg.heroId) {
      ownedHero = Boolean(save.heroes[cfg.heroId]);
      if (!ownedHero) {
        synthNeed = getHeroSynthSoulCost(cfg.rarity);
        canSynthesize = count >= synthNeed;
      }
    }

    const canUse = cfg.usable && count > 0;
    const hasRedDot = canSynthesize || (cfg.category === 'chest' && canUse);

    result.push({
      config: cfg,
      count,
      canSynthesize,
      synthNeed,
      ownedHero,
      canUse,
      hasRedDot,
    });
  }

  return sortBagItems(result);
}

/** 一键整理排序：可合成/可用优先 -> 分类权重 -> 稀有度降序 -> 数量降序 */
export function sortBagItems(items: BagItemEntry[]): BagItemEntry[] {
  return [...items].sort((a, b) => {
    const priA = a.hasRedDot ? 1 : 0;
    const priB = b.hasRedDot ? 1 : 0;
    if (priA !== priB) return priB - priA;

    const catDiff = CATEGORY_WEIGHT[b.config.category] - CATEGORY_WEIGHT[a.config.category];
    if (catDiff !== 0) return catDiff;

    const rarDiff = RARITY_WEIGHT[b.config.rarity] - RARITY_WEIGHT[a.config.rarity];
    if (rarDiff !== 0) return rarDiff;

    return b.count - a.count;
  });
}

/** 计算各背包分类红点状态 */
export function getBagCategoryRedDots(
  save: PlayerSaveData,
  resources: ResourceManager,
): Record<BagCategory, boolean> {
  const all = getBagItems(save, resources, 'all');
  const map: Record<BagCategory, boolean> = {
    all: false,
    material: false,
    consumable: false,
    soul: false,
    chest: false,
    equip: false,
  };
  for (const it of all) {
    if (it.hasRedDot) {
      map[it.config.category] = true;
      map.all = true;
    }
  }
  return map;
}

/**
 * 使用/批量使用背包礼包道具（严格钳制 1 ≤ count ≤ Math.min(owned, 99)）
 * 用完数量归 0 时立即从 save.bag 删除键，绝不残留 0 数量空格
 */
export function useBagChest(
  save: PlayerSaveData,
  resources: ResourceManager,
  itemId: string,
  requestedCount: number,
  rng: () => number = Math.random,
): {
  ok: boolean;
  message: string;
  usedCount: number;
  rewards?: Record<string, number>;
} {
  const cfg = ITEM_CONFIG_MAP[itemId];
  if (!cfg || cfg.storage !== 'bag' || !cfg.usable) {
    return { ok: false, message: '该道具不可直接开启使用', usedCount: 0 };
  }

  if (!save.bag) save.bag = {};
  const owned = Math.max(0, Math.floor(save.bag[itemId] ?? 0));
  if (owned <= 0) {
    return { ok: false, message: '道具数量不足', usedCount: 0 };
  }

  const safeReq = Number.isFinite(requestedCount) ? Math.floor(requestedCount) : 1;
  const maxAllowed = Math.min(owned, BAG_BATCH_USE_MAX);
  const count = Math.max(1, Math.min(maxAllowed, safeReq));

  const remain = owned - count;
  if (remain <= 0) {
    delete save.bag[itemId];
  } else {
    save.bag[itemId] = remain;
  }

  const totalRewards: Record<string, number> = {};
  if (cfg.chestRewards) {
    for (const r of cfg.chestRewards) {
      totalRewards[r.resourceId] = (totalRewards[r.resourceId] ?? 0) + r.count * count;
    }
  }
  if (cfg.randomHeroSoulCount && cfg.randomHeroSoulCount > 0 && HERO_CONFIGS.length > 0) {
    for (let i = 0; i < count; i++) {
      const idx = Math.floor(rng() * HERO_CONFIGS.length) % HERO_CONFIGS.length;
      const key = `soul_${HERO_CONFIGS[idx].id}`;
      totalRewards[key] = (totalRewards[key] ?? 0) + cfg.randomHeroSoulCount;
    }
  }

  resources.add(totalRewards, `bag_use_${itemId}`, true);
  return {
    ok: true,
    message: `成功开启【${cfg.name}】×${count}！`,
    usedCount: count,
    rewards: totalRewards,
  };
}
