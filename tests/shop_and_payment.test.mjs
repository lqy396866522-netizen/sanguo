import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import { setAdProvider } from '../assets/scripts/core/AdService.ts';
import {
  AD_GEM_DAILY_LIMIT,
  AD_GEM_REWARD,
  EXCHANGE_ITEMS,
  FIRST_CHARGE_BONUS,
  getVipDailyGift,
  getVipIdleHours,
  GEM_PACKS,
  MONTH_CARD,
  setPayEnabled,
  STUCK_GIFT_ID,
  VIP_THRESHOLD_FEN,
} from '../assets/scripts/core/configs/ShopConfigs.ts';
import { previewIdleRewards } from '../assets/scripts/core/meta/IdleSystem.ts';
import { shopHasRedDot } from '../assets/scripts/core/meta/ShopSystem.ts';
import { createP0RedDotSystem } from '../assets/scripts/core/RedDotRegistry.ts';
import { TimeService } from '../assets/scripts/core/TimeService.ts';
import { MockPaymentProvider } from '../assets/scripts/data/MockPaymentProvider.ts';
import { PlayerStore } from '../assets/scripts/data/PlayerStore.ts';

class MemoryRepo {
  constructor() {
    this.data = null;
  }
  load() {
    return this.data ? JSON.parse(JSON.stringify(this.data)) : null;
  }
  save(d) {
    this.data = JSON.parse(JSON.stringify(d));
  }
  clear() {
    this.data = null;
  }
}

const DAY = 86400_000;

afterEach(() => {
  setPayEnabled(false);
  setAdProvider(null);
});

function setup() {
  setPayEnabled(true);
  return { store: new PlayerStore(new MemoryRepo()), pay: new MockPaymentProvider() };
}

test('M4-7 T-01: 付费开关默认关闭，关闭时下单被拒、付费礼包不展示；兑换与广告不受影响', async () => {
  const store = new PlayerStore(new MemoryRepo());
  const pay = new MockPaymentProvider();
  const r = await store.purchaseProduct(pay, 'gem_6');
  assert.equal(r.ok, false);
  assert.equal(r.message, '支付暂未开放');
  const s = store.getShopSummary();
  assert.equal(s.payEnabled, false);
  assert.equal(s.triggerGift, null);

  // provider 为 null 同样拒绝
  setPayEnabled(true);
  assert.equal((await store.purchaseProduct(null, 'gem_6')).ok, false);
  setPayEnabled(false);

  // 免费项可用
  store.resources.add({ gem: 100 }, 'test');
  assert.equal(store.buyExchange('ex_coin').ok, true);
});

test('M4-7 T-02: 元宝档购买与首次赠送（每档一次）、累计充值与 VIP 同步', async () => {
  const { store, pay } = setup();
  const gem0 = store.resources.get('gem');
  const r1 = await store.purchaseProduct(pay, 'gem_6');
  assert.equal(r1.ok, true);
  assert.equal(store.resources.get('gem'), gem0 + 120); // 60 + 首次赠送 60
  assert.equal(store.data.profile.vip, 1);
  assert.equal(store.getShopSummary().totalPaidFen, 600);

  const r2 = await store.purchaseProduct(pay, 'gem_6');
  assert.equal(r2.ok, true);
  assert.equal(store.resources.get('gem'), gem0 + 180); // 第二次只有 60
  assert.equal(store.getShopSummary().gemPacks.find((p) => p.product.id === 'gem_6').firstBonusAvailable, false);
  assert.equal(store.getShopSummary().gemPacks.find((p) => p.product.id === 'gem_30').firstBonusAvailable, true);
});

test('M4-7 T-03: 支付取消/失败不发货；失败回执后订单保留；订单幂等不重发', async () => {
  const { store, pay } = setup();
  const gem0 = store.resources.get('gem');

  pay.nextBehavior = 'cancelled';
  const c = await store.purchaseProduct(pay, 'gem_30');
  assert.equal(c.ok, false);
  assert.equal(c.message, '支付已取消');

  pay.nextBehavior = 'failed';
  assert.equal((await store.purchaseProduct(pay, 'gem_30')).ok, false);
  pay.failNextCreate = true;
  assert.equal((await store.purchaseProduct(pay, 'gem_30')).ok, false);
  assert.equal(store.resources.get('gem'), gem0);
  assert.equal(store.getShopSummary().totalPaidFen, 0);

  // 成功一次后，再次对已发货订单调用 reconcile 不会重发
  assert.equal((await store.purchaseProduct(pay, 'gem_30')).ok, true);
  const gem1 = store.resources.get('gem');
  assert.equal(await store.reconcileOrders(pay), 0);
  assert.equal(store.resources.get('gem'), gem1);
});

test('M4-7 T-04: 掉单补发（支付成功但回执丢失），补发幂等；开关关闭时仍补发', async () => {
  const { store, pay } = setup();
  const gem0 = store.resources.get('gem');
  pay.nextBehavior = 'paid_lost_reply';
  const lost = await store.purchaseProduct(pay, 'gem_68');
  assert.equal(lost.ok, false);
  assert.equal(store.resources.get('gem'), gem0);

  setPayEnabled(false); // 关闭开关不影响已付款订单补发
  assert.equal(await store.reconcileOrders(pay), 1);
  assert.equal(store.resources.get('gem'), gem0 + 680 * 2);
  assert.equal(await store.reconcileOrders(pay), 0);
  assert.equal(store.resources.get('gem'), gem0 + 680 * 2);
});

test('M4-7 T-05: 月卡——立即到账、每日领取、跨天、到期、续费叠加天数', async () => {
  const { store, pay } = setup();
  const now = TimeService.now();
  const gem0 = store.resources.get('gem');
  assert.equal((await store.purchaseProduct(pay, 'month_card', now)).ok, true);
  assert.equal(store.resources.get('gem'), gem0 + MONTH_CARD.gem);

  const s0 = store.getShopSummary(now);
  assert.equal(s0.monthCard.active, true);
  assert.equal(s0.monthCard.remainDays, 30);
  assert.equal(s0.monthCard.canClaim, true);

  // 当日领取一次
  const g1 = store.resources.get('gem');
  assert.equal(store.claimMonthCard().ok, true);
  assert.equal(store.resources.get('gem'), g1 + 100);
  assert.equal(store.claimMonthCard().ok, false);

  // 续费叠加天数
  assert.equal((await store.purchaseProduct(pay, 'month_card', now)).ok, true);
  assert.equal(store.getShopSummary(now).monthCard.remainDays, 60);

  // 到期后不可领取
  const far = now + 61 * DAY;
  assert.equal(store.getShopSummary(far).monthCard.active, false);
});

test('M4-7 T-06: 每日首充奖励当日一次，跨天重置；VIP 阈值与每日礼包', async () => {
  const { store, pay } = setup();
  assert.equal(store.claimFirstCharge().ok, false); // 当日未充值
  await store.purchaseProduct(pay, 'gem_6');
  const rec0 = store.resources.get('recruit_token');
  const sp0 = store.resources.get('speed_token');
  assert.equal(store.claimFirstCharge().ok, true);
  assert.equal(store.resources.get('recruit_token'), rec0 + FIRST_CHARGE_BONUS.recruit_token);
  assert.equal(store.resources.get('speed_token'), sp0 + FIRST_CHARGE_BONUS.speed_token);
  assert.equal(store.claimFirstCharge().ok, false);

  // VIP1 每日礼包：gem 20
  const g = store.resources.get('gem');
  assert.equal(store.claimVipDailyGift().ok, true);
  assert.equal(store.resources.get('gem'), g + 20);
  assert.equal(store.claimVipDailyGift().ok, false);
  assert.deepEqual(getVipDailyGift(0), {});
  assert.deepEqual(getVipDailyGift(6), { gem: 120, recruit_token: 2 });
});

test('M4-7 T-07: VIP 阈值边界、3 倍速解锁、挂机上限 +VIP 小时且封顶 12h', async () => {
  const { store, pay } = setup();
  assert.equal(store.isSpeed3Unlocked(), false); // 新档未通关且 VIP0
  assert.equal(VIP_THRESHOLD_FEN[3], 9800);
  // 68 元 + 30 元 = 98 元 → VIP3；差 1 分不升级
  await store.purchaseProduct(pay, 'gem_68');
  assert.equal(store.data.profile.vip, 2);
  assert.equal(store.isSpeed3Unlocked(), true); // VIP1+ 解锁 3 倍速
  store.data.shop.totalPaidFen = 9799;
  assert.equal(store.data.profile.vip, 2);
  await store.purchaseProduct(pay, 'gem_6'); // 9799 + 600 → ≥ 9800
  assert.ok(store.data.profile.vip >= 3);

  assert.equal(getVipIdleHours(0), 0);
  assert.equal(getVipIdleHours(3), 1);
  assert.equal(getVipIdleHours(6), 2);
  assert.equal(getVipIdleHours(10), 3);
  const cap = previewIdleRewards(store.data).capHours;
  assert.equal(cap, 9); // 8 基础 + VIP3 的 1 小时
  store.data.profile.vip = 10;
  assert.equal(previewIdleRewards(store.data).capHours, 11);
  store.data.research = { levels: { eco_hoard: 4 } };
  assert.equal(previewIdleRewards(store.data).capHours, 12); // 封顶

});

test('M4-7 T-08: 广告领元宝——失败/中途关闭不发奖不扣次数，日限 3，跨天重置', async () => {
  const store = new PlayerStore(new MemoryRepo());
  const gem0 = store.resources.get('gem');

  setAdProvider(async () => ({ completed: false, reason: '广告未播放完成，未消耗次数' }));
  const fail = await store.claimAdGem();
  assert.equal(fail.ok, false);
  assert.equal(store.resources.get('gem'), gem0);
  assert.equal(store.getShopSummary().ad.used, 0);

  setAdProvider(async () => ({ completed: true }));
  for (let i = 0; i < AD_GEM_DAILY_LIMIT; i++) {
    assert.equal((await store.claimAdGem()).ok, true);
  }
  assert.equal(store.resources.get('gem'), gem0 + AD_GEM_REWARD * AD_GEM_DAILY_LIMIT);
  assert.equal((await store.claimAdGem()).ok, false);

  // 跨天重置
  const next = TimeService.now() + DAY;
  assert.equal(store.getShopSummary(next).ad.used, 0);
});

test('M4-7 T-09: 元宝兑换——限购、元宝刚好够/差 1', async () => {
  const store = new PlayerStore(new MemoryRepo());
  const cfg = EXCHANGE_ITEMS.find((e) => e.id === 'ex_speed'); // 40 元宝，日限 3
  const gem = () => store.resources.get('gem');
  store.resources.spend({ gem: gem() - (cfg.costGem - 1) }, 'test');
  const short = store.buyExchange('ex_speed');
  assert.equal(short.ok, false);
  assert.equal(short.shortage.requiredAmount, cfg.costGem);
  assert.equal(gem(), cfg.costGem - 1);

  store.resources.add({ gem: 1 }, 'test');
  const sp = store.resources.get('speed_token');
  assert.equal(store.buyExchange('ex_speed').ok, true);
  assert.equal(gem(), 0);
  assert.equal(store.resources.get('speed_token'), sp + cfg.count);

  store.resources.add({ gem: 1000 }, 'test');
  assert.equal(store.buyExchange('ex_speed').ok, true);
  assert.equal(store.buyExchange('ex_speed').ok, true);
  const full = store.buyExchange('ex_speed');
  assert.equal(full.ok, false);
  assert.equal(full.message, '今日已兑换满');
});

test('M4-7 T-10: 触发礼包——连败 3 次触发、通关清零、24h 过期、每关每日一次、开关关闭不触发', async () => {
  const { store, pay } = setup();
  const fail = () => store.settleBattle(5, false, 3, 20, 1);
  fail();
  fail();
  assert.equal(store.getShopSummary().triggerGift, null);
  fail();
  const gift = store.getShopSummary().triggerGift;
  assert.ok(gift);
  assert.equal(gift.stageId, 5);

  // 购买后消失，且奖励到账
  const rec = store.resources.get('recruit_token');
  assert.equal((await store.purchaseProduct(pay, STUCK_GIFT_ID)).ok, true);
  assert.equal(store.resources.get('recruit_token'), rec + 3);
  assert.equal(store.getShopSummary().triggerGift, null);

  // 当日同关不再触发
  fail();
  fail();
  fail();
  assert.equal(store.getShopSummary().triggerGift, null);

  // 通关清零连败：其他关卡失败 2 次 → 通关 → 再失败 2 次不触发
  const s2 = new PlayerStore(new MemoryRepo());
  s2.settleBattle(7, false, 3, 20, 1);
  s2.settleBattle(7, false, 3, 20, 1);
  s2.settleBattle(7, true, 20, 20, 3);
  s2.settleBattle(7, false, 3, 20, 1);
  s2.settleBattle(7, false, 3, 20, 1);
  assert.equal(s2.getShopSummary().triggerGift, null);

  // 24h 过期：过期后不可购买
  const s3 = new PlayerStore(new MemoryRepo());
  const now = TimeService.now();
  s3.settleBattle(9, false, 3, 20, 1);
  s3.settleBattle(9, false, 3, 20, 1);
  s3.settleBattle(9, false, 3, 20, 1);
  assert.ok(s3.getShopSummary(now).triggerGift);
  assert.equal(s3.getShopSummary(now + 25 * 3600_000).triggerGift, null);
  assert.equal((await s3.purchaseProduct(pay, STUCK_GIFT_ID, now + 25 * 3600_000)).ok, false);

  // 开关关闭不触发
  setPayEnabled(false);
  const s4 = new PlayerStore(new MemoryRepo());
  for (let i = 0; i < 5; i++) s4.settleBattle(3, false, 3, 20, 1);
  setPayEnabled(true);
  assert.equal(s4.getShopSummary().triggerGift, null);
});

test('M4-7 T-11: 并发防重入、重启存档恢复、旧档懒创建、红点', async () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  setPayEnabled(true);
  const pay = new MockPaymentProvider();

  // 并发下单：第二个被拦截
  const p1 = store.purchaseProduct(pay, 'gem_6');
  const p2 = store.purchaseProduct(pay, 'gem_6');
  const [a, b] = await Promise.all([p1, p2]);
  assert.equal([a, b].filter((x) => x.ok).length, 1);

  // 重启恢复
  const store2 = new PlayerStore(repo);
  assert.equal(store2.getShopSummary().totalPaidFen, 600);
  assert.equal(store2.data.profile.vip, 1);

  // 旧档无 shop 字段
  delete store2.data.shop;
  assert.equal(store2.getShopSummary().totalPaidFen, 0);

  // 红点：广告次数未用完 → 亮；用完且无其他可领 → 灭
  const store3 = new PlayerStore(new MemoryRepo());
  const { system, dispose } = createP0RedDotSystem(store3);
  system.recalcAll();
  assert.equal(system.getCount('hall.shop'), 1);
  setAdProvider(async () => ({ completed: true }));
  for (let i = 0; i < AD_GEM_DAILY_LIMIT; i++) await store3.claimAdGem();
  assert.equal(shopHasRedDot(store3.data), false);
  assert.equal(system.getCount('hall.shop'), 0);
  dispose();
  assert.ok(GEM_PACKS.length === 6);
});
