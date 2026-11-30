import assert from 'node:assert/strict';
import test from 'node:test';
import { TOWN_BUILDINGS } from '../assets/scripts/core/configs/TownConfigs.ts';
import { createP0RedDotSystem } from '../assets/scripts/core/RedDotRegistry.ts';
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

test('M4-4.1 T-01: 9建筑配置完整、府邸等级上限约束与建造队列数量(1/2队列)校验', () => {
  assert.equal(TOWN_BUILDINGS.length, 9);

  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  store.resources.add({ coin: 20000, wood: 5000, iron: 5000 }, 'test', false);

  // 初始府邸 Lv.1：伐木场升 Lv.2 被府邸上限拦截
  const blockRes = store.startTownUpgrade('lumber');
  assert.equal(blockRes.ok, false);

  // 爵位 Lv.1 时仅 1 个队列：升级府邸占满队列后，再升其他建筑被拦截
  const now = Date.now();
  const okMansion = store.startTownUpgrade('mansion', now);
  assert.equal(okMansion.ok, true);
  assert.equal(store.getTownSummary(now).activeQueues.length, 1);

  // 加速完成府邸（Lv.1→2 仅需 5 秒 ≤10秒免费秒建）
  const freeRes = store.speedUpTownQueue('mansion', 'free', now);
  assert.equal(freeRes.ok, true);
  assert.equal(freeRes.finished, true);

  // 爵位升至 Lv.4 解锁第 2 队列
  store.data.wall.nobilityLv = 4;
  assert.equal(store.getTownSummary(now).maxQueues, 2);
  assert.equal(store.startTownUpgrade('lumber', now).ok, true);
  assert.equal(store.startTownUpgrade('iron', now).ok, true);
  assert.equal(store.startTownUpgrade('bank', now).ok, false); // 第 3 个被 2 队列拦截
});

test('M4-4.1 T-02: 加速令/广告/元宝三种加速模式与每日广告上限(3次)', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  store.resources.add({ coin: 500000, wood: 50000, iron: 50000, gem: 500, speed_token: 2 }, 'test', false);
  store.data.town.levels.mansion = 16;
  store.data.town.levels.lumber = 14;

  const now = Date.now();
  assert.equal(store.startTownUpgrade('lumber', now).ok, true);

  // 加速令不足与正常消耗
  assert.equal(store.speedUpTownQueue('lumber', 'token', now).ok, true);
  assert.equal(store.resources.get('speed_token'), 1);

  // 广告加速每日限 3 次
  assert.equal(store.speedUpTownQueue('lumber', 'ad', now).ok, true);

  // 换府邸(1800s)与玄铁矿(1003s)继续测试广告上限与元宝秒完
  store.data.wall.nobilityLv = 4;
  store.data.town.levels.iron = 14;
  assert.equal(store.startTownUpgrade('mansion', now).ok, true);
  assert.equal(store.speedUpTownQueue('mansion', 'ad', now).ok, true); // 第2次ad
  assert.equal(store.startTownUpgrade('iron', now).ok, true);
  assert.equal(store.speedUpTownQueue('iron', 'ad', now).ok, true); // 第3次ad
  assert.equal(store.speedUpTownQueue('mansion', 'ad', now).ok, false); // 第 4 次拦截

  const gemRes = store.speedUpTownQueue('mansion', 'gem', now);
  assert.equal(gemRes.ok, true);
  assert.equal(gemRes.finished, true);
});

test('M4-4.1 T-03: 4资源建筑离线气泡(12h封顶)、单收、一键收取与 tab.town 红点守卫', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const { system, dispose } = createP0RedDotSystem(store);

  const now = Date.now();
  store.data.lastActiveAt = now;
  // 模拟 20 小时离线（应按 12 小时封顶）
  for (const id of ['lumber', 'iron', 'bank', 'granary']) {
    store.data.town.lastCollectAt[id] = now - 20 * 3600_000;
  }

  // 未通关 1-3 时，tab.town 守卫恒灭
  store.data.maxClearedStage = 2;
  system.recalcAll();
  assert.equal(system.getCount('tab.town'), 0);

  // 通关 1-3 后，红点亮起
  store.data.maxClearedStage = 3;
  system.recalcAll();
  assert.equal(system.getCount('tab.town'), 1);

  const s = store.getTownSummary(now);
  assert.equal(s.totalPendingByResource.wood, 120 * 12);
  assert.equal(s.totalPendingByResource.iron, 80 * 12);

  // 一键收取全部后红点熄灭
  const wood0 = store.resources.get('wood');
  const collectRes = store.collectAllTownResources(now);
  assert.equal(collectRes.ok, true);
  assert.equal(store.resources.get('wood'), wood0 + 120 * 12);

  system.recalcAll();
  assert.equal(system.getCount('tab.town'), 0);
  dispose();
});
