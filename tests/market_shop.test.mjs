import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MARKET_GOODS,
  MARKET_MAX_REFRESH,
  MARKET_REFRESH_GEM_COSTS,
  MARKET_SLOT_COUNT,
} from '../assets/scripts/core/configs/MarketConfigs.ts';
import {
  generateMarketShelf,
  marketHasRedDot,
} from '../assets/scripts/core/meta/MarketSystem.ts';
import { createP0RedDotSystem } from '../assets/scripts/core/RedDotRegistry.ts';
import { TimeService } from '../assets/scripts/core/TimeService.ts';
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

function setResource(store, id, amount) {
  const cur = store.resources.get(id);
  if (cur > amount) store.resources.spend({ [id]: cur - amount }, 'test');
  else if (cur < amount) store.resources.add({ [id]: amount - cur }, 'test');
}

function firstSlotIndexWith(store, predicate) {
  return store.getMarketSummary().slots.findIndex((s) => !s.locked && !s.sold && s.goods && predicate(s));
}

test('M4-4.6 T-01: 配置完整性与货架种子确定性（同日同刷新次数一致，6格不重复）', () => {
  assert.equal(MARKET_SLOT_COUNT, 6);
  assert.equal(MARKET_MAX_REFRESH, 1 + MARKET_REFRESH_GEM_COSTS.length);
  assert.ok(MARKET_GOODS.length >= 20);

  const a = generateMarketShelf(20000, 0);
  const b = generateMarketShelf(20000, 0);
  assert.deepEqual(a, b);
  assert.equal(a.length, 6);
  assert.equal(new Set(a.map((s) => s.goodsId)).size, 6);

  const c = generateMarketShelf(20000, 1);
  assert.notDeepEqual(a.map((s) => s.goodsId), c.map((s) => s.goodsId));
});

test('M4-4.6 T-02: 购买铜钱货品、资源刚好够/差1点、售罄幂等', () => {
  const store = new PlayerStore(new MemoryRepo());
  const idx = firstSlotIndexWith(store, (s) => s.priceRes === 'coin');
  assert.ok(idx >= 0);
  const slot = store.getMarketSummary().slots[idx];

  // 差 1 点：不扣费、不发货、不售罄
  setResource(store, 'coin', slot.price - 1);
  const short = store.buyMarketItem(idx);
  assert.equal(short.ok, false);
  assert.equal(short.shortage.resourceId, 'coin');
  assert.equal(short.shortage.requiredAmount, slot.price);
  assert.equal(store.resources.get('coin'), slot.price - 1);
  assert.equal(store.getMarketSummary().slots[idx].sold, false);

  // 刚好够：余额归零并发货
  setResource(store, 'coin', slot.price);
  const before = store.resources.get(slot.goods.resourceId);
  const ok = store.buyMarketItem(idx);
  assert.equal(ok.ok, true);
  assert.equal(store.resources.get('coin'), 0);
  assert.equal(store.resources.get(slot.goods.resourceId), before + slot.goods.count);
  assert.equal(store.getMarketSummary().slots[idx].sold, true);

  // 重复购买（防连点）：幂等拒绝，不再扣费
  setResource(store, 'coin', 999999);
  const dup = store.buyMarketItem(idx);
  assert.equal(dup.ok, false);
  assert.equal(store.resources.get('coin'), 999999);
});

test('M4-4.6 T-03: 刷新计价（首次免费，其后 20/40/60/80/100，第7次拒绝）', () => {
  const store = new PlayerStore(new MemoryRepo());
  setResource(store, 'gem', 1000);
  assert.equal(store.getMarketSummary().freeRefreshAvailable, true);

  const r1 = store.refreshMarket();
  assert.equal(r1.ok, true);
  assert.equal(store.resources.get('gem'), 1000);

  let expectGem = 1000;
  for (const cost of MARKET_REFRESH_GEM_COSTS) {
    assert.equal(store.getMarketSummary().nextRefreshGem, cost);
    const r = store.refreshMarket();
    assert.equal(r.ok, true);
    expectGem -= cost;
    assert.equal(store.resources.get('gem'), expectGem);
  }
  assert.equal(store.getMarketSummary().refreshesLeft, 0);
  const over = store.refreshMarket();
  assert.equal(over.ok, false);
  assert.equal(store.resources.get('gem'), expectGem);
});

test('M4-4.6 T-04: 元宝不足刷新不扣费不换货；刷新后售罄状态清空；货架换新', () => {
  const store = new PlayerStore(new MemoryRepo());
  store.refreshMarket(); // 免费
  const shelf1 = store.getMarketSummary().slots.map((s) => s.goods.id);

  setResource(store, 'gem', 19);
  const fail = store.refreshMarket();
  assert.equal(fail.ok, false);
  assert.equal(fail.shortage.resourceId, 'gem');
  assert.equal(fail.shortage.requiredAmount, 20);
  assert.equal(store.resources.get('gem'), 19);
  assert.deepEqual(store.getMarketSummary().slots.map((s) => s.goods.id), shelf1);

  // 买一格后刷新：售罄清空
  const idx = firstSlotIndexWith(store, (s) => s.priceRes === 'coin');
  setResource(store, 'coin', 999999);
  assert.equal(store.buyMarketItem(idx).ok, true);
  setResource(store, 'gem', 20);
  assert.equal(store.refreshMarket().ok, true);
  assert.ok(store.getMarketSummary().slots.every((s) => !s.sold));
  assert.notDeepEqual(store.getMarketSummary().slots.map((s) => s.goods.id), shelf1);
});

test('M4-4.6 T-05: 折扣格按集市等级解锁并计算折后价；未解锁不可购买', () => {
  const store = new PlayerStore(new MemoryRepo());
  setResource(store, 'coin', 9_999_999);
  setResource(store, 'gem', 99_999);

  let summary = store.getMarketSummary();
  assert.equal(summary.marketLv, 1);
  assert.equal(summary.slots[4].locked, true);
  assert.equal(summary.slots[5].locked, true);
  assert.equal(store.buyMarketItem(4).ok, false);
  assert.equal(store.getMarketSummary().slots[4].sold, false);

  store.data.town.levels.market = 3;
  summary = store.getMarketSummary();
  assert.equal(summary.slots[4].locked, false);
  assert.equal(summary.slots[5].locked, true);
  assert.equal(summary.slots[4].price, Math.ceil(summary.slots[4].originalPrice * 0.8));

  store.data.town.levels.market = 6;
  summary = store.getMarketSummary();
  assert.equal(summary.slots[5].locked, false);
  assert.equal(summary.slots[5].price, Math.ceil(summary.slots[5].originalPrice * 0.7));
  assert.equal(store.buyMarketItem(5).ok, true);
});

test('M4-4.6 T-06: 元宝货品需二次确认标记；单价≥100 才允许今日不再提示', () => {
  const store = new PlayerStore(new MemoryRepo());
  store.data.town.levels.market = 6;
  // 逐次刷新直到出现元宝货品
  setResource(store, 'gem', 99_999);
  let gemSlot = null;
  for (let i = 0; i < 7 && !gemSlot; i++) {
    gemSlot = store.getMarketSummary().slots.find((s) => s.priceRes === 'gem');
    if (!gemSlot) store.refreshMarket();
  }
  if (gemSlot) {
    assert.equal(gemSlot.needConfirm, true);
    assert.equal(gemSlot.allowSkipConfirm, gemSlot.price >= 100);
  }
  const coinSlot = store.getMarketSummary().slots.find((s) => s.priceRes === 'coin');
  if (coinSlot) {
    assert.equal(coinSlot.needConfirm, false);
    assert.equal(coinSlot.allowSkipConfirm, false);
  }
});

test('M4-4.6 T-07: 跨天重置、时间回退不重置、重启存档恢复一致', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const now = TimeService.now();

  store.refreshMarket(now);
  const idx = firstSlotIndexWith(store, (s) => s.priceRes === 'coin');
  setResource(store, 'coin', 999999);
  assert.equal(store.buyMarketItem(idx, now).ok, true);
  const snapshot = store.getMarketSummary(now);
  assert.equal(snapshot.refreshCount, 1);

  // 重启：货架、售罄、刷新次数一致
  const store2 = new PlayerStore(repo);
  const restored = store2.getMarketSummary(now);
  assert.deepEqual(
    restored.slots.map((s) => [s.goods.id, s.sold]),
    snapshot.slots.map((s) => [s.goods.id, s.sold]),
  );
  assert.equal(restored.refreshCount, 1);

  // 时间回退一天：不重置
  const back = store2.getMarketSummary(now - DAY);
  assert.equal(back.refreshCount, 1);
  assert.equal(back.dayKey, snapshot.dayKey);

  // 跨天：重置刷新次数、售罄清空、免费刷新恢复
  const next = store2.getMarketSummary(now + DAY);
  assert.equal(next.dayKey, snapshot.dayKey + 1);
  assert.equal(next.refreshCount, 0);
  assert.equal(next.freeRefreshAvailable, true);
  assert.ok(next.slots.every((s) => !s.sold));
});

test('M4-4.6 T-08: 存档货品ID失效时自动修复；旧档无market字段自动补齐', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  store.getMarketSummary();
  store.data.market.slots[2].goodsId = 'removed_goods_id';
  const fixed = store.getMarketSummary();
  assert.ok(fixed.slots[2].goods);

  delete store.data.market;
  const rebuilt = store.getMarketSummary();
  assert.equal(rebuilt.slots.length, 6);
  assert.equal(rebuilt.refreshCount, 0);
});

test('M4-4.6 T-09: hall.market 红点（免费刷新未用亮，刷新后灭，次日恢复）', () => {
  const store = new PlayerStore(new MemoryRepo());
  const now = TimeService.now();
  assert.equal(marketHasRedDot(store.data, now), true);

  const { system, dispose } = createP0RedDotSystem(store);
  assert.ok(system.getCount('hall.market') > 0);

  store.refreshMarket(now);
  assert.equal(marketHasRedDot(store.data, now), false);
  assert.equal(system.getCount('hall.market'), 0);
  assert.equal(marketHasRedDot(store.data, now + DAY), true);
  dispose();
});
