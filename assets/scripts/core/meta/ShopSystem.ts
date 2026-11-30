import {
  AD_GEM_DAILY_LIMIT,
  AD_GEM_REWARD,
  calcVipLevel,
  EXCHANGE_ITEMS,
  EXCHANGE_MAP,
  FIRST_CHARGE_BONUS,
  GEM_PACKS,
  getVipDailyGift,
  isPayEnabled,
  MONTH_CARD,
  PRODUCT_MAP,
  SHOP_DELIVERED_KEEP,
  SHOP_ORDER_KEEP,
  STUCK_FAIL_THRESHOLD,
  STUCK_GIFT,
  STUCK_GIFT_DURATION_MS,
  STUCK_GIFT_ID,
  VIP_MAX_LEVEL,
  VIP_THRESHOLD_FEN,
  type ExchangeConfig,
  type ProductConfig,
} from '../configs/ShopConfigs.ts';
import type { ResourceManager } from '../ResourceManager.ts';
import { unlockPaidTrack } from './BattlePassSystem.ts';
import { TimeService } from '../TimeService.ts';
import type { PlayerSaveData, ShopOrderRecord, ShopSaveData, TriggerGiftState } from '../types.ts';

export interface ShopActionResult {
  ok: boolean;
  message: string;
  rewards?: Record<string, number>;
  /** 发货时是否命中「已发货」幂等拦截 */
  alreadyDelivered?: boolean;
  shortage?: { resourceId: string; currentAmount: number; requiredAmount: number };
}

export interface ShopSummary {
  payEnabled: boolean;
  vip: number;
  totalPaidFen: number;
  /** 距下一级还差的分，满级为 null */
  nextVipNeedFen: number | null;
  vipProgress: number;
  vipDaily: { claimable: boolean; gift: Record<string, number> };
  monthCard: { active: boolean; remainDays: number; canClaim: boolean; product: typeof MONTH_CARD };
  firstCharge: { paidToday: boolean; claimable: boolean; rewards: Record<string, number> };
  gemPacks: Array<{ product: ProductConfig; firstBonusAvailable: boolean }>;
  triggerGift: { product: ProductConfig; expireAt: number; stageId: number } | null;
  ad: { used: number; limit: number; reward: number };
  exchange: Array<{ config: ExchangeConfig; bought: number }>;
  redDot: { recommend: boolean; exchange: boolean; vip: boolean; any: boolean };
}

export function ensureShopSave(save: PlayerSaveData): ShopSaveData {
  if (!save.shop) {
    save.shop = {
      dayKey: 0,
      totalPaidFen: 0,
      firstBought: [],
      orders: [],
      deliveredOrderIds: [],
      monthCard: { expireDayKey: 0, lastClaimDayKey: 0 },
      vipDailyClaimedDayKey: 0,
      paidDayKey: 0,
      firstChargeClaimedDayKey: 0,
      adGemUsed: 0,
      exchangeBought: {},
      stageFails: {},
      triggeredStagesToday: [],
      triggerGifts: {},
    };
  }
  const s = save.shop;
  if (!s.firstBought) s.firstBought = [];
  if (!s.orders) s.orders = [];
  if (!s.deliveredOrderIds) s.deliveredOrderIds = [];
  if (!s.monthCard) s.monthCard = { expireDayKey: 0, lastClaimDayKey: 0 };
  if (!s.exchangeBought) s.exchangeBought = {};
  if (!s.stageFails) s.stageFails = {};
  if (!s.triggeredStagesToday) s.triggeredStagesToday = [];
  if (!s.triggerGifts) s.triggerGifts = {};
  return s;
}

/** 跨天重置当日计数；时间回退（today < dayKey）不重置 */
export function ensureShopToday(save: PlayerSaveData, nowMs: number = TimeService.now()): ShopSaveData {
  const s = ensureShopSave(save);
  const today = TimeService.getBeijingDayKey(nowMs);
  if (today > s.dayKey) {
    s.dayKey = today;
    s.adGemUsed = 0;
    s.exchangeBought = {};
    s.triggeredStagesToday = [];
  }
  return s;
}

export function getVip(save: PlayerSaveData): number {
  return Math.max(0, Math.floor(save.profile?.vip ?? 0));
}

/** 按累计充值重算 VIP，只升不降（已有 VIP 权益不回收） */
export function recalcVip(save: PlayerSaveData): number {
  const s = ensureShopSave(save);
  const target = Math.min(VIP_MAX_LEVEL, calcVipLevel(s.totalPaidFen));
  if (!save.profile) {
    save.profile = { name: '主公', avatar: 'hud_avatar_lord', nobility: 1, vip: 0, vipExp: 0, renamedCount: 0, redeemedCodes: [] };
  }
  save.profile.vip = Math.max(save.profile.vip ?? 0, target);
  save.profile.vipExp = Math.floor(s.totalPaidFen / 100);
  return getVip(save);
}

function activeTriggerGift(s: ShopSaveData, nowMs: number): TriggerGiftState | null {
  const g = s.triggerGifts[STUCK_GIFT_ID];
  if (!g || g.bought || g.expireAt <= nowMs) return null;
  return g;
}

function monthCardRemainDays(s: ShopSaveData, today: number): number {
  return Math.max(0, s.monthCard.expireDayKey - today + 1);
}

/** 只读红点判定（不修改存档）：月卡可领 / 触发礼包 / 首充可领 / 广告次数 / VIP 日礼包 */
export function shopHasRedDot(save: PlayerSaveData, nowMs: number = TimeService.now()): boolean {
  return buildShopRedDot(save, nowMs).any;
}

function buildShopRedDot(save: PlayerSaveData, nowMs: number) {
  const s = ensureShopSave(save);
  const today = TimeService.getBeijingDayKey(nowMs);
  const fresh = today > s.dayKey; // 跨天后当日计数视为 0
  const payOn = isPayEnabled();
  const adUsed = fresh ? 0 : s.adGemUsed;
  const monthCanClaim = s.monthCard.expireDayKey >= today && s.monthCard.lastClaimDayKey < today;
  const firstClaimable = payOn && s.paidDayKey === today && s.firstChargeClaimedDayKey < today;
  const gift = payOn && activeTriggerGift(s, nowMs) !== null;
  const vipClaimable = getVip(save) >= 1 && s.vipDailyClaimedDayKey < today;
  const recommend = monthCanClaim || firstClaimable || gift;
  const exchange = adUsed < AD_GEM_DAILY_LIMIT;
  return { recommend, exchange, vip: vipClaimable, any: recommend || exchange || vipClaimable };
}

export function buildShopSummary(save: PlayerSaveData, nowMs: number = TimeService.now()): ShopSummary {
  const s = ensureShopToday(save, nowMs);
  const today = TimeService.getBeijingDayKey(nowMs);
  const vip = getVip(save);
  const nextFen = vip >= VIP_MAX_LEVEL ? null : VIP_THRESHOLD_FEN[vip + 1];
  const curFen = VIP_THRESHOLD_FEN[Math.min(vip, VIP_MAX_LEVEL)];
  const gift = activeTriggerGift(s, nowMs);
  const red = buildShopRedDot(save, nowMs);
  return {
    payEnabled: isPayEnabled(),
    vip,
    totalPaidFen: s.totalPaidFen,
    nextVipNeedFen: nextFen === null ? null : Math.max(0, nextFen - s.totalPaidFen),
    vipProgress:
      nextFen === null ? 1 : Math.max(0, Math.min(1, (s.totalPaidFen - curFen) / Math.max(1, nextFen - curFen))),
    vipDaily: {
      claimable: vip >= 1 && s.vipDailyClaimedDayKey < today,
      gift: getVipDailyGift(vip),
    },
    monthCard: {
      active: s.monthCard.expireDayKey >= today,
      remainDays: monthCardRemainDays(s, today),
      canClaim: s.monthCard.expireDayKey >= today && s.monthCard.lastClaimDayKey < today,
      product: MONTH_CARD,
    },
    firstCharge: {
      paidToday: s.paidDayKey === today,
      claimable: s.paidDayKey === today && s.firstChargeClaimedDayKey < today,
      rewards: { ...FIRST_CHARGE_BONUS },
    },
    gemPacks: GEM_PACKS.map((p) => ({ product: p, firstBonusAvailable: !s.firstBought.includes(p.id) })),
    triggerGift: gift && isPayEnabled() ? { product: STUCK_GIFT, expireAt: gift.expireAt, stageId: gift.stageId } : null,
    ad: { used: s.adGemUsed, limit: AD_GEM_DAILY_LIMIT, reward: AD_GEM_REWARD },
    exchange: EXCHANGE_ITEMS.map((c) => ({ config: c, bought: s.exchangeBought[c.id] ?? 0 })),
    redDot: red,
  };
}

// ---------------- 订单与发货 ----------------

export function createOrderRecord(
  save: PlayerSaveData,
  orderId: string,
  productId: string,
  nowMs: number = TimeService.now(),
  status: ShopOrderRecord['status'] = 'CREATED',
): ShopOrderRecord | null {
  const product = PRODUCT_MAP[productId];
  if (!product) return null;
  const s = ensureShopSave(save);
  const existing = s.orders.find((o) => o.orderId === orderId);
  if (existing) return existing;
  const rec: ShopOrderRecord = { orderId, productId, priceFen: product.priceFen, status, createdAt: nowMs };
  s.orders.unshift(rec);
  if (s.orders.length > SHOP_ORDER_KEEP) s.orders.length = SHOP_ORDER_KEEP;
  return rec;
}

export function setOrderStatus(save: PlayerSaveData, orderId: string, status: ShopOrderRecord['status']): void {
  const o = ensureShopSave(save).orders.find((x) => x.orderId === orderId);
  if (o && o.status !== 'DELIVERED') o.status = status;
}

/**
 * 幂等发货：订单必须已 PAID（或掉单补发时新建为 PAID）；deliveredOrderIds 已含则直接返回。
 * 发货后：累计充值、VIP、当日首充标记、首次赠送、月卡/触发礼包生效。
 */
export function deliverOrder(
  save: PlayerSaveData,
  resources: ResourceManager,
  orderId: string,
  nowMs: number = TimeService.now(),
): ShopActionResult {
  const s = ensureShopToday(save, nowMs);
  if (s.deliveredOrderIds.includes(orderId)) {
    return { ok: false, message: '订单已发货', alreadyDelivered: true };
  }
  const order = s.orders.find((o) => o.orderId === orderId);
  if (!order || order.status !== 'PAID') return { ok: false, message: '订单未支付' };
  const product = PRODUCT_MAP[order.productId];
  if (!product) return { ok: false, message: '商品不存在' };

  const today = TimeService.getBeijingDayKey(nowMs);
  const rewards: Record<string, number> = {};
  const add = (id: string, n: number) => {
    if (n > 0) rewards[id] = (rewards[id] ?? 0) + n;
  };

  if (product.kind === 'gem_pack') {
    add('gem', product.gem);
    if (!s.firstBought.includes(product.id) && product.firstBonusGem) {
      add('gem', product.firstBonusGem);
      s.firstBought.push(product.id);
    }
  } else if (product.kind === 'month_card') {
    add('gem', MONTH_CARD.gem);
    const start = Math.max(today, s.monthCard.expireDayKey + 1);
    s.monthCard.expireDayKey = start + MONTH_CARD.days - 1;
  } else if (product.kind === 'battle_pass') {
    add('gem', product.gem);
    unlockPaidTrack(save, resources, nowMs);
  } else if (product.kind === 'trigger_gift') {
    add('gem', product.gem);
    for (const [id, n] of Object.entries(product.rewards ?? {})) add(id, n);
    const g = s.triggerGifts[product.id];
    if (g) g.bought = true;
  }

  resources.add(rewards, `shop_order_${orderId}`, true);
  s.totalPaidFen += order.priceFen;
  s.paidDayKey = today;
  recalcVip(save);

  order.status = 'DELIVERED';
  s.deliveredOrderIds.push(orderId);
  if (s.deliveredOrderIds.length > SHOP_DELIVERED_KEEP) {
    s.deliveredOrderIds = s.deliveredOrderIds.slice(-SHOP_DELIVERED_KEEP);
  }
  return { ok: true, message: `到账：${product.name}`, rewards };
}

// ---------------- 领取类 ----------------

export function claimMonthCardDaily(
  save: PlayerSaveData,
  resources: ResourceManager,
  nowMs: number = TimeService.now(),
): ShopActionResult {
  const s = ensureShopToday(save, nowMs);
  const today = TimeService.getBeijingDayKey(nowMs);
  if (s.monthCard.expireDayKey < today) return { ok: false, message: '月卡未激活或已到期' };
  if (s.monthCard.lastClaimDayKey >= today) return { ok: false, message: '今日已领取' };
  s.monthCard.lastClaimDayKey = today;
  resources.add({ gem: MONTH_CARD.dailyGem }, 'shop_month_card_daily', true);
  return { ok: true, message: `领取月卡奖励：元宝 ×${MONTH_CARD.dailyGem}`, rewards: { gem: MONTH_CARD.dailyGem } };
}

export function claimVipDaily(
  save: PlayerSaveData,
  resources: ResourceManager,
  nowMs: number = TimeService.now(),
): ShopActionResult {
  const s = ensureShopToday(save, nowMs);
  const today = TimeService.getBeijingDayKey(nowMs);
  const vip = getVip(save);
  if (vip < 1) return { ok: false, message: 'VIP1 起可领取每日礼包' };
  if (s.vipDailyClaimedDayKey >= today) return { ok: false, message: '今日已领取' };
  const gift = getVipDailyGift(vip);
  s.vipDailyClaimedDayKey = today;
  resources.add(gift, 'shop_vip_daily', true);
  return { ok: true, message: '领取 VIP 每日礼包成功', rewards: gift };
}

export function claimFirstChargeBonus(
  save: PlayerSaveData,
  resources: ResourceManager,
  nowMs: number = TimeService.now(),
): ShopActionResult {
  const s = ensureShopToday(save, nowMs);
  const today = TimeService.getBeijingDayKey(nowMs);
  if (s.paidDayKey !== today) return { ok: false, message: '当日首次充值后可领取' };
  if (s.firstChargeClaimedDayKey >= today) return { ok: false, message: '今日已领取' };
  s.firstChargeClaimedDayKey = today;
  resources.add(FIRST_CHARGE_BONUS, 'shop_first_charge_daily', true);
  return { ok: true, message: '领取每日首充奖励成功', rewards: { ...FIRST_CHARGE_BONUS } };
}

/** 广告领元宝的次数校验（展示广告前调用）；真正发放见 grantAdGem */
export function canClaimAdGem(save: PlayerSaveData, nowMs: number = TimeService.now()): ShopActionResult {
  const s = ensureShopToday(save, nowMs);
  if (s.adGemUsed >= AD_GEM_DAILY_LIMIT) return { ok: false, message: '今日广告次数已用完' };
  return { ok: true, message: '' };
}

/** 广告完整观看后调用：再次校验次数 → 扣次数 → 发元宝（失败/中途关闭由调用方保证不会走到这里） */
export function grantAdGem(
  save: PlayerSaveData,
  resources: ResourceManager,
  nowMs: number = TimeService.now(),
): ShopActionResult {
  const s = ensureShopToday(save, nowMs);
  if (s.adGemUsed >= AD_GEM_DAILY_LIMIT) return { ok: false, message: '今日广告次数已用完' };
  s.adGemUsed += 1;
  resources.add({ gem: AD_GEM_REWARD }, 'shop_ad_gem', true);
  return { ok: true, message: `获得元宝 ×${AD_GEM_REWARD}`, rewards: { gem: AD_GEM_REWARD } };
}

export function buyExchangeItem(
  save: PlayerSaveData,
  resources: ResourceManager,
  id: string,
  nowMs: number = TimeService.now(),
): ShopActionResult {
  const cfg = EXCHANGE_MAP[id];
  if (!cfg) return { ok: false, message: '商品不存在' };
  const s = ensureShopToday(save, nowMs);
  if ((s.exchangeBought[id] ?? 0) >= cfg.dailyLimit) return { ok: false, message: '今日已兑换满' };
  const res = resources.spend({ gem: cfg.costGem }, `shop_exchange_${id}`);
  if (!res.ok) {
    return {
      ok: false,
      message: '元宝不足',
      shortage: {
        resourceId: 'gem',
        currentAmount: res.currentAmount ?? resources.get('gem'),
        requiredAmount: cfg.costGem,
      },
    };
  }
  s.exchangeBought[id] = (s.exchangeBought[id] ?? 0) + 1;
  resources.add({ [cfg.resourceId]: cfg.count }, `shop_exchange_goods_${id}`, true);
  return { ok: true, message: `兑换成功：${cfg.name} ×${cfg.count}`, rewards: { [cfg.resourceId]: cfg.count } };
}

// ---------------- 触发礼包 ----------------

/** 记录一次关卡失败；同关连败达到阈值且当日未触发过 → 生成限时礼包。付费开关关闭时不触发。 */
export function recordStageDefeat(
  save: PlayerSaveData,
  stageId: number,
  nowMs: number = TimeService.now(),
): boolean {
  const s = ensureShopToday(save, nowMs);
  const key = String(stageId);
  s.stageFails[key] = (s.stageFails[key] ?? 0) + 1;
  if (!isPayEnabled()) return false;
  if (s.stageFails[key] < STUCK_FAIL_THRESHOLD) return false;
  if (s.triggeredStagesToday.includes(key)) return false;
  if (activeTriggerGift(s, nowMs)) return false;
  s.triggeredStagesToday.push(key);
  s.triggerGifts[STUCK_GIFT_ID] = {
    stageId,
    expireAt: nowMs + STUCK_GIFT_DURATION_MS,
    bought: false,
  };
  return true;
}

/** 关卡通关：清零该关连败计数 */
export function clearStageFails(save: PlayerSaveData, stageId: number): void {
  const s = ensureShopSave(save);
  delete s.stageFails[String(stageId)];
}

/** 校验某商品当前是否允许下单（付费开关、触发礼包有效期） */
export function checkProductOrderable(
  save: PlayerSaveData,
  productId: string,
  nowMs: number = TimeService.now(),
): ShopActionResult {
  if (!isPayEnabled()) return { ok: false, message: '支付暂未开放' };
  const product = PRODUCT_MAP[productId];
  if (!product) return { ok: false, message: '商品不存在' };
  if (product.kind === 'trigger_gift') {
    const s = ensureShopToday(save, nowMs);
    if (!activeTriggerGift(s, nowMs)) return { ok: false, message: '礼包已过期' };
  }
  return { ok: true, message: '' };
}
