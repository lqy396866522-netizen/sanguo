import type { FactionId, Rarity } from '../types.ts';
import { FACTION_META, HERO_CONFIGS } from './HeroConfigs.ts';

export type MarketPriceRes = 'coin' | 'gem';

export interface MarketGoods {
  id: string;
  /** 发放的资源 ID（含 soul_* / faction_soul_*） */
  resourceId: string;
  count: number;
  priceRes: MarketPriceRes;
  price: number;
  weight: number;
}

export interface MarketSlotRule {
  /** 解锁所需集市建筑等级 */
  unlockLv: number;
  /** 折扣倍率（1 = 无折扣） */
  discount: number;
}

export const MARKET_SLOT_COUNT = 6;
/** 每日总刷新次数上限：1 次免费 + 5 次元宝 */
export const MARKET_MAX_REFRESH = 6;
/** 第 2~6 次刷新的元宝价格 */
export const MARKET_REFRESH_GEM_COSTS = [20, 40, 60, 80, 100];
/** 元宝单价达到该值时允许勾选「今日不再提示」 */
export const MARKET_SKIP_CONFIRM_GEM = 100;

/** 6 格规则：前 4 格常驻，第 5/6 格为折扣货架 */
export const MARKET_SLOT_RULES: MarketSlotRule[] = [
  { unlockLv: 1, discount: 1 },
  { unlockLv: 1, discount: 1 },
  { unlockLv: 1, discount: 1 },
  { unlockLv: 1, discount: 1 },
  { unlockLv: 3, discount: 0.8 },
  { unlockLv: 6, discount: 0.7 },
];

const RARITY_SOUL_RULE: Record<Rarity, { count: number; priceRes: MarketPriceRes; price: number; weight: number }> = {
  R: { count: 10, priceRes: 'coin', price: 4000, weight: 8 },
  SR: { count: 8, priceRes: 'coin', price: 9000, weight: 5 },
  SSR: { count: 5, priceRes: 'gem', price: 120, weight: 2 },
};

const STATIC_GOODS: MarketGoods[] = [
  { id: 'wood_300', resourceId: 'wood', count: 300, priceRes: 'coin', price: 1500, weight: 30 },
  { id: 'iron_150', resourceId: 'iron', count: 150, priceRes: 'coin', price: 1800, weight: 30 },
  { id: 'food_2000', resourceId: 'food', count: 2000, priceRes: 'coin', price: 1200, weight: 30 },
  { id: 'tier_token_3', resourceId: 'tier_token', count: 3, priceRes: 'coin', price: 9000, weight: 14 },
  { id: 'any_soul_5', resourceId: 'any_soul', count: 5, priceRes: 'gem', price: 90, weight: 10 },
  { id: 'speed_token_2', resourceId: 'speed_token', count: 2, priceRes: 'gem', price: 40, weight: 10 },
  { id: 'recruit_token_1', resourceId: 'recruit_token', count: 1, priceRes: 'gem', price: 150, weight: 4 },
];

const FACTION_GOODS: MarketGoods[] = (Object.keys(FACTION_META) as FactionId[]).map((f) => ({
  id: `faction_soul_${f}_10`,
  resourceId: `faction_soul_${f}`,
  count: 10,
  priceRes: 'coin',
  price: 6000,
  weight: 10,
}));

const HERO_SOUL_GOODS: MarketGoods[] = HERO_CONFIGS.map((h) => {
  const rule = RARITY_SOUL_RULE[h.rarity];
  return {
    id: `soul_${h.id}_${rule.count}`,
    resourceId: `soul_${h.id}`,
    count: rule.count,
    priceRes: rule.priceRes,
    price: rule.price,
    weight: rule.weight,
  };
});

export const MARKET_GOODS: MarketGoods[] = [...STATIC_GOODS, ...FACTION_GOODS, ...HERO_SOUL_GOODS];

export const MARKET_GOODS_MAP: Record<string, MarketGoods> = Object.fromEntries(
  MARKET_GOODS.map((g) => [g.id, g]),
);
