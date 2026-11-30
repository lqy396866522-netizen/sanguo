import { ITEM_CONFIG_MAP } from '../configs/ItemConfigs.ts';
import {
  MARKET_GOODS,
  MARKET_GOODS_MAP,
  MARKET_MAX_REFRESH,
  MARKET_REFRESH_GEM_COSTS,
  MARKET_SKIP_CONFIRM_GEM,
  MARKET_SLOT_COUNT,
  MARKET_SLOT_RULES,
  type MarketGoods,
  type MarketPriceRes,
} from '../configs/MarketConfigs.ts';
import type { ResourceManager } from '../ResourceManager.ts';
import { SeededRng } from '../SeededRng.ts';
import { TimeService } from '../TimeService.ts';
import type { MarketSaveData, MarketSlotSave, PlayerSaveData } from '../types.ts';

export interface MarketSlotView {
  index: number;
  goods: MarketGoods | null;
  priceRes: MarketPriceRes;
  originalPrice: number;
  price: number;
  /** 1 = 无折扣 */
  discount: number;
  locked: boolean;
  unlockLv: number;
  sold: boolean;
  /** 元宝货品购买前需二次确认 */
  needConfirm: boolean;
  /** 单价达到阈值时允许「今日不再提示」 */
  allowSkipConfirm: boolean;
}

export interface MarketSummary {
  dayKey: number;
  marketLv: number;
  slots: MarketSlotView[];
  refreshCount: number;
  maxRefresh: number;
  refreshesLeft: number;
  freeRefreshAvailable: boolean;
  /** 下一次刷新需要的元宝（免费或用尽时为 0） */
  nextRefreshGem: number;
  hasRedDot: boolean;
}

export interface MarketActionResult {
  ok: boolean;
  message: string;
  /** 资源不足时的缺失信息，供 UI 弹出通用「资源不足」 */
  shortage?: { resourceId: string; currentAmount: number; requiredAmount: number };
}

/** 读取集市建筑等级（旧档/未建造默认 1） */
export function getMarketLevel(save: PlayerSaveData): number {
  return Math.max(1, Math.floor(save.town?.levels?.market ?? 1));
}

/** 货架种子：由日期与当日刷新次数确定，重启后可复现 */
export function marketSeed(dayKey: number, refreshCount: number): number {
  return (Math.imul(dayKey, 2654435761) ^ Math.imul(refreshCount + 1, 40503) ^ 0x5bd1e995) >>> 0;
}

/** 生成一组 6 格不重复货架 */
export function generateMarketShelf(dayKey: number, refreshCount: number): MarketSlotSave[] {
  const rng = new SeededRng(marketSeed(dayKey, refreshCount));
  const pool = [...MARKET_GOODS];
  const slots: MarketSlotSave[] = [];
  for (let i = 0; i < MARKET_SLOT_COUNT && pool.length > 0; i++) {
    const picked = rng.pickWeighted(pool, (g) => g.weight);
    if (!picked) break;
    pool.splice(pool.indexOf(picked), 1);
    slots.push({ goodsId: picked.id, sold: false });
  }
  return slots;
}

function createFreshMarket(dayKey: number): MarketSaveData {
  return { dayKey, refreshCount: 0, slots: generateMarketShelf(dayKey, 0) };
}

/**
 * 确保存档中存在当日货架：缺失则创建；跨天（today > dayKey）则重置；
 * 系统时间回退（today < dayKey）不重置，防止回拨时间刷新免费次数。
 * 同时修复货品配置已删除的格子。
 */
export function ensureMarketToday(
  save: PlayerSaveData,
  nowMs: number = TimeService.now(),
): { market: MarketSaveData; dayReset: boolean } {
  const today = TimeService.getBeijingDayKey(nowMs);
  let dayReset = false;
  if (!save.market || !Array.isArray(save.market.slots)) {
    save.market = createFreshMarket(today);
  } else if (today > save.market.dayKey) {
    save.market = createFreshMarket(today);
    dayReset = true;
  }
  const market = save.market;
  if (market.slots.length < MARKET_SLOT_COUNT || market.slots.some((s) => !MARKET_GOODS_MAP[s.goodsId])) {
    const fresh = generateMarketShelf(market.dayKey, market.refreshCount);
    const old = market.slots;
    market.slots = fresh.map((s, i) => {
      const prev = old[i];
      return prev && MARKET_GOODS_MAP[prev.goodsId] ? prev : s;
    });
  }
  return { market, dayReset };
}

/** 下一次刷新需要的元宝；免费或次数用尽返回 0 */
export function getNextRefreshGem(refreshCount: number): number {
  if (refreshCount <= 0 || refreshCount >= MARKET_MAX_REFRESH) return 0;
  return MARKET_REFRESH_GEM_COSTS[refreshCount - 1] ?? 0;
}

/** 只读红点判定（不修改存档）：当日免费刷新未使用 */
export function marketHasRedDot(save: PlayerSaveData, nowMs: number = TimeService.now()): boolean {
  const today = TimeService.getBeijingDayKey(nowMs);
  if (!save.market || today > save.market.dayKey) return true;
  return save.market.refreshCount <= 0;
}

function discountedPrice(price: number, discount: number): number {
  return Math.max(1, Math.ceil(price * discount));
}

export function buildMarketSummary(save: PlayerSaveData, nowMs: number = TimeService.now()): MarketSummary {
  const { market } = ensureMarketToday(save, nowMs);
  const marketLv = getMarketLevel(save);
  const slots: MarketSlotView[] = market.slots.map((s, index) => {
    const rule = MARKET_SLOT_RULES[index] ?? { unlockLv: 1, discount: 1 };
    const goods = MARKET_GOODS_MAP[s.goodsId] ?? null;
    const originalPrice = goods?.price ?? 0;
    const price = goods ? discountedPrice(originalPrice, rule.discount) : 0;
    const priceRes = goods?.priceRes ?? 'coin';
    return {
      index,
      goods,
      priceRes,
      originalPrice,
      price,
      discount: rule.discount,
      locked: marketLv < rule.unlockLv,
      unlockLv: rule.unlockLv,
      sold: s.sold,
      needConfirm: priceRes === 'gem',
      allowSkipConfirm: priceRes === 'gem' && price >= MARKET_SKIP_CONFIRM_GEM,
    };
  });
  return {
    dayKey: market.dayKey,
    marketLv,
    slots,
    refreshCount: market.refreshCount,
    maxRefresh: MARKET_MAX_REFRESH,
    refreshesLeft: Math.max(0, MARKET_MAX_REFRESH - market.refreshCount),
    freeRefreshAvailable: market.refreshCount <= 0,
    nextRefreshGem: getNextRefreshGem(market.refreshCount),
    hasRedDot: market.refreshCount <= 0,
  };
}

/** 购买单格货品：原子扣费并发货，已售罄/未解锁/资源不足均不改变存档 */
export function buyMarketSlot(
  save: PlayerSaveData,
  resources: ResourceManager,
  slotIndex: number,
  nowMs: number = TimeService.now(),
): MarketActionResult {
  const summary = buildMarketSummary(save, nowMs);
  const slot = summary.slots[slotIndex];
  if (!slot || !slot.goods) return { ok: false, message: '货位不存在' };
  if (slot.locked) return { ok: false, message: `集市升到 Lv.${slot.unlockLv} 解锁该货架` };
  if (slot.sold) return { ok: false, message: '该货品已售罄' };

  const check = resources.spend({ [slot.priceRes]: slot.price }, `market_buy_${slot.goods.id}`);
  if (!check.ok) {
    return {
      ok: false,
      message: '资源不足',
      shortage: {
        resourceId: slot.priceRes,
        currentAmount: check.currentAmount ?? resources.get(slot.priceRes),
        requiredAmount: slot.price,
      },
    };
  }
  save.market!.slots[slotIndex].sold = true;
  resources.add({ [slot.goods.resourceId]: slot.goods.count }, `market_goods_${slot.goods.id}`, true);
  const name = ITEM_CONFIG_MAP[slot.goods.resourceId]?.name ?? slot.goods.resourceId;
  return { ok: true, message: `购买成功：${name} ×${slot.goods.count}` };
}

/** 刷新货架：第 1 次免费，其后按元宝阶梯扣费，用尽后拒绝 */
export function refreshMarketShelf(
  save: PlayerSaveData,
  resources: ResourceManager,
  nowMs: number = TimeService.now(),
): MarketActionResult {
  const { market } = ensureMarketToday(save, nowMs);
  if (market.refreshCount >= MARKET_MAX_REFRESH) {
    return { ok: false, message: '今日刷新次数已用完' };
  }
  const gemCost = getNextRefreshGem(market.refreshCount);
  if (gemCost > 0) {
    const check = resources.spend({ gem: gemCost }, 'market_refresh');
    if (!check.ok) {
      return {
        ok: false,
        message: '元宝不足',
        shortage: {
          resourceId: 'gem',
          currentAmount: check.currentAmount ?? resources.get('gem'),
          requiredAmount: gemCost,
        },
      };
    }
  }
  market.refreshCount += 1;
  market.slots = generateMarketShelf(market.dayKey, market.refreshCount);
  return { ok: true, message: gemCost > 0 ? `已花费 ${gemCost} 元宝刷新货架` : '免费刷新成功' };
}
