/**
 * 付费总开关：个人主体无法开通虚拟支付，默认关闭。
 * 关闭时：元宝档 / 月卡 / 触发礼包 / 首充 / VIP 升级入口隐藏，下单接口拒绝；
 * 已有订单补发、已有 VIP 权益、免费项（广告领元宝、元宝兑换）不受影响。
 */
let payEnabled = false;
export function isPayEnabled(): boolean {
  return payEnabled;
}
/** 开启付费需先满足：企业/个体户主体 + 版号 + 虚拟支付 + 实名认证（见 docs/LAUNCH_QUALIFICATIONS.md） */
export function setPayEnabled(v: boolean): void {
  payEnabled = v;
}

import { PASS_PRODUCT_BONUS_GEM, PASS_PRODUCT_ID, PASS_PRODUCT_PRICE_FEN } from './BattlePassConfigs.ts';

export type ProductKind = 'gem_pack' | 'month_card' | 'trigger_gift' | 'battle_pass';

export interface ProductConfig {
  id: string;
  kind: ProductKind;
  name: string;
  priceFen: number;
  /** 基础到账元宝 */
  gem: number;
  /** 首次购买额外赠送元宝（仅 gem_pack） */
  firstBonusGem?: number;
  /** 额外物品（触发礼包） */
  rewards?: Record<string, number>;
}

export const GEM_PACKS: ProductConfig[] = [
  { id: 'gem_6', kind: 'gem_pack', name: '元宝 60', priceFen: 600, gem: 60, firstBonusGem: 60 },
  { id: 'gem_30', kind: 'gem_pack', name: '元宝 300', priceFen: 3000, gem: 300, firstBonusGem: 300 },
  { id: 'gem_68', kind: 'gem_pack', name: '元宝 680', priceFen: 6800, gem: 680, firstBonusGem: 680 },
  { id: 'gem_128', kind: 'gem_pack', name: '元宝 1280', priceFen: 12800, gem: 1280, firstBonusGem: 1280 },
  { id: 'gem_328', kind: 'gem_pack', name: '元宝 3280', priceFen: 32800, gem: 3280, firstBonusGem: 3280 },
  { id: 'gem_648', kind: 'gem_pack', name: '元宝 6480', priceFen: 64800, gem: 6480, firstBonusGem: 6480 },
];

export const MONTH_CARD: ProductConfig & { dailyGem: number; days: number } = {
  id: 'month_card',
  kind: 'month_card',
  name: '月卡',
  priceFen: 3000,
  gem: 300,
  dailyGem: 100,
  days: 30,
};

export const STUCK_GIFT_ID = 'gift_stuck';
export const STUCK_GIFT: ProductConfig = {
  id: STUCK_GIFT_ID,
  kind: 'trigger_gift',
  name: '破关礼包',
  priceFen: 600,
  gem: 60,
  rewards: { recruit_token: 3, tier_token: 5, sweep_token: 5 },
};
/** 同一关卡连败达到该次数触发礼包 */
export const STUCK_FAIL_THRESHOLD = 3;
export const STUCK_GIFT_DURATION_MS = 24 * 3600_000;

/** M4-4.8 战令进阶令（当前赛季有效） */
export const PASS_PRODUCT: ProductConfig = {
  id: PASS_PRODUCT_ID,
  kind: 'battle_pass',
  name: '新官上任·进阶令',
  priceFen: PASS_PRODUCT_PRICE_FEN,
  gem: PASS_PRODUCT_BONUS_GEM,
};

export const ALL_PRODUCTS: ProductConfig[] = [...GEM_PACKS, MONTH_CARD, STUCK_GIFT, PASS_PRODUCT];
export const PRODUCT_MAP: Record<string, ProductConfig> = Object.fromEntries(
  ALL_PRODUCTS.map((p) => [p.id, p]),
);

/** 每日首充奖励 */
export const FIRST_CHARGE_BONUS: Record<string, number> = { recruit_token: 2, speed_token: 3 };

/** VIP 阈值（累计充值，单位：分），下标即 VIP 等级 0~10 */
export const VIP_THRESHOLD_FEN = [0, 600, 3000, 9800, 19800, 32800, 64800, 100000, 200000, 300000, 500000];
export const VIP_MAX_LEVEL = VIP_THRESHOLD_FEN.length - 1;

export function calcVipLevel(totalPaidFen: number): number {
  let lv = 0;
  for (let i = 0; i < VIP_THRESHOLD_FEN.length; i++) {
    if (totalPaidFen >= VIP_THRESHOLD_FEN[i]) lv = i;
  }
  return lv;
}

/** VIP 每日礼包：元宝 20×等级，VIP≥3 另加招贤令 ⌊等级/3⌋ */
export function getVipDailyGift(vip: number): Record<string, number> {
  const lv = Math.max(0, Math.min(VIP_MAX_LEVEL, Math.floor(vip)));
  if (lv <= 0) return {};
  const gift: Record<string, number> = { gem: 20 * lv };
  if (lv >= 3) gift.recruit_token = Math.floor(lv / 3);
  return gift;
}

/** VIP 挂机上限额外小时：VIP3/6/10 各 +1（IdleSystem 会再封顶 12h） */
export function getVipIdleHours(vip: number): number {
  const lv = Math.floor(vip);
  return (lv >= 3 ? 1 : 0) + (lv >= 6 ? 1 : 0) + (lv >= 10 ? 1 : 0);
}

export const AD_GEM_REWARD = 30;
export const AD_GEM_DAILY_LIMIT = 3;

export interface ExchangeConfig {
  id: string;
  name: string;
  resourceId: string;
  count: number;
  costGem: number;
  dailyLimit: number;
}

export const EXCHANGE_ITEMS: ExchangeConfig[] = [
  { id: 'ex_coin', name: '铜钱', resourceId: 'coin', count: 5000, costGem: 20, dailyLimit: 5 },
  { id: 'ex_food', name: '粮草', resourceId: 'food', count: 3000, costGem: 20, dailyLimit: 5 },
  { id: 'ex_speed', name: '加速令', resourceId: 'speed_token', count: 3, costGem: 40, dailyLimit: 3 },
  { id: 'ex_sweep', name: '扫荡令', resourceId: 'sweep_token', count: 3, costGem: 30, dailyLimit: 3 },
];
export const EXCHANGE_MAP: Record<string, ExchangeConfig> = Object.fromEntries(
  EXCHANGE_ITEMS.map((e) => [e.id, e]),
);

export const SHOP_ORDER_KEEP = 50;
export const SHOP_DELIVERED_KEEP = 200;
