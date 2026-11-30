import assert from 'node:assert/strict';
import test from 'node:test';
import { NOBILITY_CONFIGS, MAX_NOBILITY_LEVEL } from '../assets/scripts/core/configs/NobilityConfigs.ts';
import { calcWallStats } from '../assets/scripts/core/meta/GrowthSystem.ts';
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

test('M3-3.4 T-01: 城墙强化原子扣费（差1点不扣/刚好够成功）与实战总血量公式拆解', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const base1 = calcWallStats(1);

  // 铜钱差 1 点：扣费失败且原余额不变
  store.resources.spend({ coin: store.resources.get('coin') }, 'reset', false);
  store.resources.add({ coin: base1.upgradeGold - 1 }, 'test', false);
  const failRes = store.upgradeWall();
  assert.equal(failRes.ok, false);
  assert.equal(failRes.missingId, 'coin');
  assert.equal(store.data.wallLevel, 1);
  assert.equal(store.resources.get('coin'), base1.upgradeGold - 1);

  // 补齐 1 点铜钱：刚好够升级，同步更新 wallLevel 与 wall.lv
  store.resources.add({ coin: 1 }, 'test', false);
  const okRes = store.upgradeWall();
  assert.equal(okRes.ok, true);
  assert.equal(store.data.wallLevel, 2);
  assert.equal(store.data.wall.lv, 2);
  assert.equal(store.resources.get('coin'), 0);

  // 校验实战血量拆解：基础城墙 + 上阵守护*8 + 爵位加成 + 典故收藏加成
  const stats = store.getWallStats();
  assert.ok(stats.heroGuardTotal > 0);
  assert.equal(stats.heroGuardHpBonus, Math.round(stats.heroGuardTotal * 8));
  assert.equal(stats.maxHp, stats.baseMaxHp + stats.heroGuardHpBonus + stats.nobilityHpBonus + stats.collectionHpBonus);
});

test('M3-3.4 T-02: 9阶爵位晋升条件拦截（城墙等级/通关数/铜钱）与晋升后城防加成生效', () => {
  assert.equal(NOBILITY_CONFIGS.length, 9);
  assert.equal(MAX_NOBILITY_LEVEL, 9);

  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);

  // 初始 Lv.1 城墙未满 Lv.3 → 拦截
  let check = store.canPromoteNobility();
  assert.equal(check.canPromote, false);
  assert.ok(check.reason.includes('城墙'));

  // 升到 Lv.3 但未过 1-2 → 拦截
  store.data.wallLevel = 3;
  store.data.maxClearedStage = 1;
  check = store.canPromoteNobility();
  assert.equal(check.canPromote, false);
  assert.ok(check.reason.includes('1-2'));

  // 通关 1-2 但铜钱不足 → 拦截
  store.data.maxClearedStage = 2;
  store.resources.spend({ coin: store.resources.get('coin') }, 'reset', false);
  store.resources.add({ coin: 799 }, 'test', false);
  check = store.canPromoteNobility();
  assert.equal(check.canPromote, false);
  assert.equal(check.missingId, 'coin');

  // 补足 1 铜钱 → 晋升【里正】（+3% 城防血量加成）
  const hpBefore = store.getWallStats().maxHp;
  store.resources.add({ coin: 1 }, 'test', false);
  const res = store.promoteNobility();
  assert.equal(res.ok, true);
  assert.equal(store.getNobilityLevel(), 2);
  assert.equal(res.newName, '里正');

  const hpAfter = store.getWallStats().maxHp;
  assert.ok(hpAfter > hpBefore);
  assert.equal(store.getWallStats().nobilityBonusPct, 0.03);
});

test('M3-3.4 T-03: 每日爵位俸禄领取、UTC+8跨天重置与时间回退防刷', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);

  const day1 = Date.UTC(2026, 10, 29, 4, 0, 0); // 北京时间 2026-11-29 12:00
  const day1Late = Date.UTC(2026, 10, 29, 15, 30, 0); // 北京时间 2026-11-29 23:30
  const day2Early = Date.UTC(2026, 10, 29, 16, 5, 0); // 北京时间 2026-11-30 00:05
  const rollbackDay = Date.UTC(2026, 10, 28, 4, 0, 0); // 系统时间回退到 2026-11-28

  assert.equal(store.canClaimNobilitySalary(day1), true);
  const coinBefore = store.resources.get('coin');
  const gemBefore = store.resources.get('gem');
  const r1 = store.claimNobilitySalary(day1);
  assert.equal(r1.ok, true);
  assert.equal(store.resources.get('coin'), coinBefore + 500);
  assert.equal(store.resources.get('gem'), gemBefore + 20);

  // 同日重复领取拦截
  assert.equal(store.canClaimNobilitySalary(day1Late), false);
  assert.equal(store.claimNobilitySalary(day1Late).ok, false);

  // 时间回退拦截
  assert.equal(store.canClaimNobilitySalary(rollbackDay), false);

  // 北京时间跨天 00:05 自动恢复可领
  assert.equal(store.canClaimNobilitySalary(day2Early), true);
  assert.equal(store.claimNobilitySalary(day2Early).ok, true);
});

test('M3-3.4 T-04: tab.wall红点守卫（未过1-2恒灭，过1-2后俸禄/晋升/强化自动联动）', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const { system } = createP0RedDotSystem(store);

  // 未通关 1-2，即便可领俸禄和升级，tab.wall 仍受守卫拦截为 0
  store.data.maxClearedStage = 1;
  system.recalcAll();
  assert.equal(system.getCount('tab.wall'), 0);

  // 通关 1-2 后，即使没铜钱升级，只要今日俸禄未领也会亮红点
  store.data.maxClearedStage = 2;
  store.resources.spend({ coin: store.resources.get('coin') }, 'reset', false);
  system.recalcAll();
  assert.ok(system.getCount('tab.wall') > 0);
  assert.equal(system.getCount('tab.wall.salary'), 1);

  // 领完俸禄且无足够铜钱升级/晋升后红点熄灭
  store.claimNobilitySalary();
  store.resources.spend({ coin: store.resources.get('coin') }, 'reset', false);
  system.recalcAll();
  assert.equal(system.getCount('tab.wall'), 0);
});
