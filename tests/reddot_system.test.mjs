import assert from 'node:assert/strict';
import test from 'node:test';
import { createP0RedDotSystem } from '../assets/scripts/core/RedDotRegistry.ts';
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

test('M0-03 T-01: 招贤令与每日免费抽联动 tab.gacha 父节点自动亮/灭', () => {
  const now = Date.UTC(2026, 10, 28, 4, 0, 0);
  TimeService.setMockNow(now);
  try {
    const store = new PlayerStore(createMemRepo());
    const { system, dispose } = createP0RedDotSystem(store);
    try {
      const notifications = [];
      system.subscribe('tab.gacha', (cnt) => notifications.push(cnt));

      // 初始有免费抽 + 1 张招贤令
      assert.equal(system.isActive('tab.gacha.free'), true);
      assert.equal(system.isActive('tab.gacha.token'), true);
      assert.equal(system.isActive('tab.gacha'), true);

      // 消耗招贤令至 0，因仍有免费抽，父节点保持亮起
      store.resources.spend({ recruit_token: 1 }, 'test_pull');
      assert.equal(system.isActive('tab.gacha.token'), false);
      assert.equal(system.isActive('tab.gacha'), true);

      // 使用今日免费抽 -> 父节点自动熄灭
      store.data.gacha.freeUsedDayKey = TimeService.getBeijingDayKey(now);
      system.recalcByEvent('gacha');
      assert.equal(system.isActive('tab.gacha.free'), false);
      assert.equal(system.isActive('tab.gacha'), false);
      assert.ok(notifications.length >= 2);
    } finally {
      dispose();
    }
  } finally {
    TimeService.setMockNow(null);
  }
});

test('M0-03 T-02: 未解锁守卫拦截（未过 1-2 时 tab.wall 恒为 0，通关 1-2 后自动亮起）', () => {
  const store = new PlayerStore(createMemRepo());
  const { system, dispose } = createP0RedDotSystem(store);
  try {
    // 初始铜钱 1200 足够升级 Lv.1 城墙，但 maxClearedStage = 0 < 2
    assert.equal(system.isActive('tab.wall.upgrade'), true);
    assert.equal(system.getCount('tab.wall'), 0, '未通关 1-2 严禁点亮城墙 Tab 红点');

    // 模拟通关 1-2
    store.settleBattle(1, true, 8, 8);
    store.settleBattle(2, true, 8, 8);
    assert.equal(system.isActive('tab.wall'), true, '通关 1-2 后城墙 Tab 红点立即亮起');
  } finally {
    dispose();
  }
});

test('M0-03 T-03: 防板凳红点疲劳（仅上阵 5 人可升级才亮 tab.hero，板凳英雄不向上冒泡）', () => {
  const store = new PlayerStore(createMemRepo());
  const { system, dispose } = createP0RedDotSystem(store);
  try {
    // 领掉初始自带典故与图鉴奖励，避免干扰板凳红点隔离测试
    store.claimAllLoreCollectionRewards();
    store.claimAllCodexRewards();
    // 把上阵 5 人全部升到高阶高消费，先清空铜钱粮草
    store.resources.spend({ coin: store.resources.get('coin'), food: store.resources.get('food') }, 'clear');
    for (const hid of store.data.team) {
      store.data.heroes[hid].level = 9; // 升 10 级需要较多资源
    }
    // 塞入一个未上阵的 Lv.1 板凳英雄（只需要很少铜钱粮草就能升 Lv.2）
    store.data.heroes['guanyu'] = { id: 'guanyu', level: 1, tier: 0, stars: 1, shards: 0, isNew: false };
    store.claimAllCodexRewards();
    store.claimAllHeroMasterRewards();
    // 给刚好够 Lv.1 板凳升级、但不够 Lv.9 上阵主力升级的资源
    store.resources.add({ coin: 150, food: 25 }, 'test_bench');

    assert.equal(system.isActive('tab.hero.deployed_upgrade'), false, '未上阵板凳英雄不应触发门客 Tab 红点');
    assert.equal(system.isActive('tab.hero'), false);

    // 新获得英雄标 isNew -> 触发查看类红点，查看后消除
    store.data.heroes['guanyu'].isNew = true;
    system.recalcByEvent('hero');
    assert.equal(system.isActive('tab.hero.any_new'), true);
    assert.equal(system.isActive('tab.hero'), true);

    store.data.heroes['guanyu'].isNew = false;
    system.recalcByEvent('hero');
    assert.equal(system.isActive('tab.hero'), false);
  } finally {
    dispose();
  }
});

test('M0-03 T-04: 背包入口红点（未拥有英雄魂达合成门槛自动亮起）', () => {
  const store = new PlayerStore(createMemRepo());
  const { system, dispose } = createP0RedDotSystem(store);
  try {
    assert.equal(system.isActive('entry.bag'), false);
    // 给未拥有 SSR 英雄（如 xiangyu）79 魂 -> 不够 80 不亮
    store.resources.add({ soul_xiangyu: 79 }, 'test_soul');
    assert.equal(system.isActive('entry.bag'), false);

    // 再加 1 魂凑齐 80 -> 立即亮起
    store.resources.add({ soul_xiangyu: 1 }, 'test_soul');
    assert.equal(system.isActive('entry.bag'), true);
  } finally {
    dispose();
  }
});
