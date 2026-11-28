import assert from 'node:assert/strict';
import test from 'node:test';
import { TimeService } from '../assets/scripts/core/TimeService.ts';
import {
  LocalRepository,
  SAVE_BACKUP_KEY_V1,
  SAVE_BACKUP_KEY_V2,
  SAVE_KEY_V1,
  SAVE_KEY_V2,
} from '../assets/scripts/data/LocalRepository.ts';
import { PlayerStore } from '../assets/scripts/data/PlayerStore.ts';
import { computeSaveChecksum, CURRENT_SAVE_VERSION } from '../assets/scripts/data/SaveMigrator.ts';

function createMemStorage() {
  const map = new Map();
  let setCalls = 0;
  let throwOnSet = false;
  return {
    map,
    get setCalls() {
      return setCalls;
    },
    setThrowOnSet(v) {
      throwOnSet = v;
    },
    getItem(k) {
      return map.has(k) ? map.get(k) : null;
    },
    setItem(k, v) {
      if (throwOnSet) throw new Error('QUOTA_EXCEEDED');
      setCalls += 1;
      map.set(k, v);
    },
    removeItem(k) {
      map.delete(k);
    },
  };
}

test('T-01: v1 旧存档自动无损迁移为 v2 并留存 save_backup_v1', () => {
  const baseMs = Date.UTC(2026, 10, 28, 4, 0, 0); // 北京时间 2026-11-28 12:00:00
  TimeService.setMockNow(baseMs);
  try {
    const storage = createMemStorage();
    const v1Save = {
      version: 1,
      gold: 8888,
      gem: 1520,
      expPill: 666,
      stone: 77,
      wallLevel: 4,
      maxClearedStage: 5,
      currentStage: 6,
      heroes: {
        wukong: { id: 'wukong', level: 12, tier: 1, stars: 2, shards: 15 },
        nezha: { id: 'nezha', level: 10, tier: 0, stars: 1, shards: 9 },
      },
      team: ['wukong', 'nezha'],
      pitySrCount: 3,
      pitySsrCount: 18,
      totalPulls: 25,
      lastIdleClaimMs: baseMs - 3600_000,
      claimedMilestones: [10],
    };
    storage.map.set(SAVE_KEY_V1, JSON.stringify(v1Save));

    const repo = new LocalRepository(storage, 50);
    const store = new PlayerStore(repo);

    assert.equal(store.loadStatus, 'migrated_v1');
    assert.equal(store.data.version, CURRENT_SAVE_VERSION);
    assert.equal(store.data.resources.coin, 8888);
    assert.equal(store.data.resources.gem, 1520);
    assert.equal(store.data.resources.food, 666);
    assert.equal(store.data.resources.tier_token, 77);
    assert.equal(store.data.souls.soul_wukong, 15);
    assert.equal(store.data.souls.soul_nezha, 9);
    assert.equal(store.data.tasks.guideStep, 999); // 已有通关进度的老号豁免新手引导
    assert.ok(storage.map.has(SAVE_BACKUP_KEY_V1), '必须保留 v1 备份');
    assert.equal(store.data.checksum, computeSaveChecksum(store.data));
  } finally {
    TimeService.setMockNow(null);
  }
});

test('T-02: v2 主档损坏时自动从 save_backup_v2 恢复，双档均损坏报 corrupted 且可重置', () => {
  const baseMs = Date.UTC(2026, 10, 28, 4, 0, 0);
  TimeService.setMockNow(baseMs);
  try {
    const storage = createMemStorage();
    const repo = new LocalRepository(storage, 50);
    const store1 = new PlayerStore(repo);
    store1.data.gold = 9999;
    store1.flush(); // 同步写主档与备份档

    // 人为破坏主档 JSON
    storage.map.set(SAVE_KEY_V2, '{broken_json_!!!');
    const store2 = new PlayerStore(repo);
    assert.equal(store2.loadStatus, 'recovered_from_backup');
    assert.equal(store2.data.gold, 9999);
    assert.equal(store2.data.resources.coin, 9999);

    // 主档与备份档全部破坏
    storage.map.set(SAVE_KEY_V2, '{broken');
    storage.map.set(SAVE_BACKUP_KEY_V2, '{also_broken');
    const store3 = new PlayerStore(repo);
    assert.equal(store3.loadStatus, 'corrupted');
    assert.equal(store3.reloadFromRepo(), false);

    // 点击重置新档恢复正常
    store3.resetToFreshSave();
    assert.equal(store3.loadStatus, 'ok');
    assert.equal(store3.data.version, CURRENT_SAVE_VERSION);
    assert.equal(store3.reloadFromRepo(), true);
  } finally {
    TimeService.setMockNow(null);
  }
});

test('T-03: 普通操作 500ms 防抖合批写盘，关键操作 flushNow 立即同步落盘', async () => {
  const baseMs = Date.UTC(2026, 10, 28, 4, 0, 0);
  TimeService.setMockNow(baseMs);
  try {
    const storage = createMemStorage();
    const repo = new LocalRepository(storage, 60);
    const store = new PlayerStore(repo);
    const callsAfterInit = storage.setCalls;

    // 连续 8 次普通选关操作，在防抖窗口内不写盘
    for (let i = 0; i < 8; i++) {
      store.selectStage(1);
    }
    assert.equal(storage.setCalls, callsAfterInit, '防抖期间不应立即触发底层写盘');

    // 等待防抖结束，合并为 1 次主档写盘
    await new Promise((r) => setTimeout(r, 90));
    assert.equal(storage.setCalls, callsAfterInit + 1);

    // 关键操作（抽卡）立即同步写主档 + 备份档（+2 次 setItem）
    const beforeGacha = storage.setCalls;
    const res = store.pullGacha(1);
    assert.equal(res.ok, true);
    assert.equal(storage.setCalls, beforeGacha + 2, '关键操作应立即同步写主/备档');
  } finally {
    TimeService.setMockNow(null);
  }
});

test('T-04 & T-05: 北京时间 UTC+8 跨天重置与系统时间回退熔断', () => {
  // 北京时间 2026-11-28 23:59:30 = UTC 2026-11-28 15:59:30
  const beforeMidnight = Date.UTC(2026, 10, 28, 15, 59, 30);
  TimeService.setMockNow(beforeMidnight);
  try {
    const storage = createMemStorage();
    const repo = new LocalRepository(storage, 50);
    const store = new PlayerStore(repo);

    let resetCount = 0;
    let rollbackCount = 0;
    store.onDailyReset(() => {
      resetCount += 1;
    });
    store.onLifecycle((evt) => {
      if (evt === 'time_rollback') rollbackCount += 1;
    });

    // 消耗今日扫荡令与快速挂机计数
    store.data.idle.fastAdUsedToday = 3;
    store.data.stage.sweepUsedToday = 5;
    store.data.resources.sweep_token = 0;
    store.data.daily.skipConfirmKeys.push('gacha_gem');

    // 同日内切回前台不触发跨天
    const sameDayRes = store.onAppShow(beforeMidnight + 10_000);
    assert.equal(sameDayRes.dailyReset, false);
    assert.equal(resetCount, 0);

    // 推进到北京时间次日 00:00:05（+35秒）
    const afterMidnight = beforeMidnight + 35_000;
    const nextDayRes = store.onAppShow(afterMidnight);
    assert.equal(nextDayRes.dailyReset, true);
    assert.equal(resetCount, 1);
    assert.equal(store.data.idle.fastAdUsedToday, 0);
    assert.equal(store.data.stage.sweepUsedToday, 0);
    assert.equal(store.data.resources.sweep_token, 3);
    assert.equal(store.data.daily.skipConfirmKeys.length, 0);

    // 同一天再次 onAppShow 不重复重置
    assert.equal(store.onAppShow(afterMidnight + 5000).dailyReset, false);
    assert.equal(resetCount, 1);

    // 恶意把系统时间调早 1 天：触发回退熔断，挂机收益为 0 且不重置
    const rolledBackMs = afterMidnight - 86_400_000;
    const rbRes = store.onAppShow(rolledBackMs);
    assert.equal(rbRes.rollback, true);
    assert.equal(rbRes.dailyReset, false);
    assert.equal(rollbackCount, 1);

    const idleClaim = store.claimIdleRewards(rolledBackMs);
    assert.equal(idleClaim.ok, false);
    assert.equal(idleClaim.minutes, 0);
  } finally {
    TimeService.setMockNow(null);
  }
});

test('T-06: 12 小时离线封顶与倒计时格式边界校验', () => {
  const start = Date.UTC(2026, 10, 28, 0, 0, 0);
  const after20h = start + 20 * 3600_000;
  const safeMs = TimeService.getSafeOfflineMs(start, start, after20h, 12);
  assert.equal(safeMs, 12 * 3600_000);

  assert.equal(TimeService.formatCountdown((2 * 86400 + 5 * 3600 + 120) * 1000), '2天5时');
  assert.equal(TimeService.formatCountdown((3 * 3600 + 4 * 60 + 5) * 1000), '03:04:05');
  assert.equal(TimeService.formatCountdown(0), '00:00:00');
  assert.equal(TimeService.formatCountdown(-5000), '00:00:00');
});
