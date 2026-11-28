import assert from 'node:assert/strict';
import test from 'node:test';
import { getAvailableSources, getResourceMeta } from '../assets/scripts/core/configs/ResourceSourceConfigs.ts';
import { ModalQueueCore } from '../assets/scripts/core/ModalQueueCore.ts';
import { formatNum } from '../assets/scripts/core/ResourceManager.ts';
import { TimeService } from '../assets/scripts/core/TimeService.ts';
import { LocalRepository } from '../assets/scripts/data/LocalRepository.ts';
import { PlayerStore } from '../assets/scripts/data/PlayerStore.ts';

function createMemRepo() {
  const map = new Map();
  return new LocalRepository(
    {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, v),
      removeItem: (k) => map.delete(k),
    },
    30,
  );
}

test('M0-02 T-01: 多货币原子扣费（刚好够成功 / 差 1 点全部不扣 / 防负数与 NaN）', () => {
  const store = new PlayerStore(createMemRepo());
  const rm = store.resources;

  const events = [];
  rm.onChange((ids, src) => events.push({ ids, src }));

  // 初始 coin=1200, food=200
  assert.equal(rm.get('coin'), 1200);
  assert.equal(rm.get('food'), 200);

  // 差 1 点粮草：coin 够但 food 差 1 -> 两者都绝不能扣
  const failRes = rm.spend({ coin: 500, food: 201 }, 'test_upgrade');
  assert.equal(failRes.ok, false);
  assert.equal(failRes.missingId, 'food');
  assert.equal(failRes.missingAmount, 1);
  assert.equal(rm.get('coin'), 1200);
  assert.equal(rm.get('food'), 200);
  assert.equal(events.length, 0);

  // 非法数值防护
  assert.equal(rm.add({ coin: -50 }, 'bad'), false);
  assert.equal(rm.add({ coin: Number.NaN }, 'bad'), false);
  assert.equal(rm.spend({ coin: -10 }, 'bad').ok, false);

  // 刚好够扣费成功且双写同步旧字段
  const okRes = rm.spend({ coin: 1200, food: 200 }, 'test_upgrade_exact');
  assert.equal(okRes.ok, true);
  assert.equal(rm.get('coin'), 0);
  assert.equal(rm.get('food'), 0);
  assert.equal(store.data.gold, 0);
  assert.equal(store.data.expPill, 0);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0].ids, ['coin', 'food']);

  // 英雄魂与旧 shards 同步
  rm.add({ soul_wukong: 25, faction_soul_immortal: 10 }, 'gacha_dup', true);
  assert.equal(rm.get('soul_wukong'), 25);
  assert.equal(store.data.heroes.wukong.shards, 25);
  assert.equal(rm.get('faction_soul_immortal'), 10);
});

test('M0-02 T-02: 全局数字格式化 formatNum 全边界校验（向下截断防虚高进位）', () => {
  assert.equal(formatNum(0), '0');
  assert.equal(formatNum(9999), '9999');
  assert.equal(formatNum(10000), '1万');
  assert.equal(formatNum(12345), '1.23万');
  assert.equal(formatNum(236480), '23.64万');
  assert.equal(formatNum(99995), '9.99万');
  assert.equal(formatNum(99999999), '9999.99万');
  assert.equal(formatNum(100000000), '1亿');
  assert.equal(formatNum(884330000), '8.84亿');
  assert.equal(formatNum(Number.NaN), '0');
});

test('M0-02 T-03: 模态弹窗 FIFO 队列（同时仅 1 个、上限 5、强制弹窗挤队）', () => {
  const shown = [];
  let emptyCalled = 0;
  const q = new ModalQueueCore(
    (task) => shown.push(task.id),
    5,
    () => {
      emptyCalled += 1;
    },
  );

  // 第 1 个立即显示，第 2~6 个进队列（pending=5），第 7 个非强制被丢弃
  assert.equal(q.enqueue({ id: 'm1', payload: 1 }), true);
  for (let i = 2; i <= 6; i++) {
    assert.equal(q.enqueue({ id: `m${i}`, payload: i }), true);
  }
  assert.equal(q.pendingCount, 5);
  assert.equal(q.enqueue({ id: 'm7_drop', payload: 7 }), false);

  // 强制弹窗可挤掉队尾最后一个非强制项（m6）
  assert.equal(q.enqueue({ id: 'm8_mandatory', payload: 8, mandatory: true }), true);
  assert.equal(q.pendingCount, 5);

  // 依次关闭并验证出队顺序
  const order = [];
  while (q.current) {
    order.push(q.current.id);
    q.dismissCurrent();
  }
  assert.deepEqual(order, ['m1', 'm2', 'm3', 'm4', 'm5', 'm8_mandatory']);
  assert.deepEqual(shown, ['m1', 'm2', 'm3', 'm4', 'm5', 'm8_mandatory']);
  assert.equal(emptyCalled, 1);
});

test('M0-02 T-04: 二次确认「今日不再提示」跨天 UTC+8 自动重置', () => {
  const day1 = Date.UTC(2026, 10, 28, 15, 59, 0); // 北京时间 23:59:00
  TimeService.setMockNow(day1);
  try {
    const store = new PlayerStore(createMemRepo());
    assert.equal(store.shouldSkipConfirm('gem_gacha_10'), false);
    store.markSkipConfirmToday('gem_gacha_10');
    assert.equal(store.shouldSkipConfirm('gem_gacha_10'), true);

    // 跨过北京时间 00:00 后自动清空
    store.onAppShow(day1 + 120_000);
    assert.equal(store.shouldSkipConfirm('gem_gacha_10'), false);
  } finally {
    TimeService.setMockNow(null);
  }
});

test('M0-02 T-05: 获取途径自动过滤 P0 未开发入口，不产生死按钮', () => {
  const coinSources = getAvailableSources('coin');
  assert.ok(coinSources.length >= 2);
  assert.ok(coinSources.every((s) => s.availableInP0 === true));
  assert.equal(getResourceMeta('soul_wukong').name, '英雄魂');
  assert.equal(getResourceMeta('faction_soul_demon').name, '阵营魂');
});
