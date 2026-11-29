import assert from 'node:assert/strict';
import test from 'node:test';
import { PATROL_EVENT_CONFIGS } from '../assets/scripts/core/configs/IdleEventConfigs.ts';
import {
  FAST_IDLE_AD_DAILY_LIMIT,
  FAST_IDLE_GEM_COST,
  FAST_IDLE_GEM_DAILY_LIMIT,
  getIdleCapHours,
  IDLE_BASE_CAP_HOURS,
  rollPatrolEvent,
} from '../assets/scripts/core/meta/IdleSystem.ts';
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

test('M1-10 T-01: 挂机不足 59 秒严格拦截且不重置计时', () => {
  const store = new PlayerStore(new MemoryRepo());
  const baseMs = 1_750_000_000_000;
  store.data.lastIdleClaimMs = baseMs;
  store.data.idle.lastClaimAt = baseMs;
  store.data.lastActiveAt = baseMs;

  const res59 = store.claimIdleRewards(baseMs + 59_000);
  assert.equal(res59.ok, false);
  assert.equal(store.data.idle.lastClaimAt, baseMs);
});

test('M1-10 T-02: 离线 20 小时按 8 小时上限封顶，第 2 章起稳定产出将符', () => {
  const store = new PlayerStore(new MemoryRepo());
  assert.equal(getIdleCapHours(store.data), IDLE_BASE_CAP_HOURS);

  // 设置已通关至第 6 关（第 2 章）
  store.data.maxClearedStage = 6;
  const baseMs = 1_750_000_000_000;
  store.data.lastIdleClaimMs = baseMs;
  store.data.idle.lastClaimAt = baseMs;
  store.data.lastActiveAt = baseMs;

  const after20h = baseMs + 20 * 3600_000;
  const res = store.claimIdleRewards(after20h, () => 0.9); // 0.9 不触发随机魂与巡城事件，便于精确验数值
  assert.equal(res.ok, true);
  assert.equal(res.minutes, 480); // 8h = 480 分钟封顶
  assert.equal(res.gold, 480 * (30 + 6 * 6));
  assert.equal(res.expPill, 480 * (15 + 3 * 6));
  assert.equal(res.stone, Math.floor(480 * 0.02));
  assert.ok(res.stone > 0);
});

test('M1-10 T-03: 系统时间回拨 2 小时挂机收益归 0 且绝不报错发负值', () => {
  const store = new PlayerStore(new MemoryRepo());
  const baseMs = 1_750_000_000_000;
  store.data.lastIdleClaimMs = baseMs - 3600_000;
  store.data.idle.lastClaimAt = baseMs - 3600_000;
  store.data.lastActiveAt = baseMs;

  const rolledBackMs = baseMs - 2 * 3600_000;
  const pv = store.getIdlePreview(rolledBackMs);
  assert.equal(pv.safeMs, 0);
  assert.equal(pv.effectiveMinutes, 0);
  const res = store.claimIdleRewards(rolledBackMs);
  assert.equal(res.ok, false);
  assert.equal(res.gold, 0);
});

test('M1-10 T-04: 快速挂机双轨道（3广告 + 3元宝60）且绝不清空原宝箱计时', () => {
  const store = new PlayerStore(new MemoryRepo());
  const baseMs = 1_750_000_000_000;
  store.data.lastIdleClaimMs = baseMs;
  store.data.idle.lastClaimAt = baseMs;
  store.data.lastActiveAt = baseMs;

  // 免费广告 3 次
  for (let i = 0; i < FAST_IDLE_AD_DAILY_LIMIT; i++) {
    const r = store.claimFastIdleByAd(() => 0.9);
    assert.equal(r.ok, true);
    assert.equal(store.data.idle.lastClaimAt, baseMs, '快速挂机不得清空原宝箱计时');
  }
  assert.equal(store.claimFastIdleByAd().ok, false);

  // 元宝不足 60 时拦截
  store.data.gem = FAST_IDLE_GEM_COST - 1;
  store.data.resources.gem = FAST_IDLE_GEM_COST - 1;
  const failGem = store.claimFastIdleByGem();
  assert.equal(failGem.ok, false);
  assert.equal(failGem.missingId, 'gem');
  assert.equal(store.resources.get('gem'), FAST_IDLE_GEM_COST - 1);

  // 补齐元宝完成 3 次元宝快速挂机，第 4 次拦截
  store.resources.add({ gem: 200 }, 'test', false);
  for (let i = 0; i < FAST_IDLE_GEM_DAILY_LIMIT; i++) {
    const r = store.claimFastIdleByGem(() => 0.9);
    assert.equal(r.ok, true);
    assert.equal(store.data.idle.lastClaimAt, baseMs, '元宝快速挂机也不得清空原宝箱计时');
  }
  assert.equal(store.claimFastIdleByGem().ok, false);
});

test('M1-10 T-05: 10 条巡城典故事件触发条件（≥4h）、资源不足拦截与免费保底领奖', () => {
  assert.equal(PATROL_EVENT_CONFIGS.length, 10);

  // 不足 4 小时（239 分钟）绝不触发
  assert.equal(rollPatrolEvent(239, undefined, () => 0.01), null);
  // 满 4 小时（240 分钟）且命中 20% 概率触发，且不与上一次连重
  const ev1 = rollPatrolEvent(240, 'patrol_01', () => 0.01);
  assert.ok(ev1 && ev1.id !== 'patrol_01');

  const store = new PlayerStore(new MemoryRepo());
  // 将粮草清零，测试 patrol_01（饥荒施粥：选项 0 需 400 粮草，选项 1 免费）
  store.data.expPill = 0;
  store.data.resources.food = 0;
  const failA = store.resolvePatrolEvent('patrol_01', 0);
  assert.equal(failA.ok, false);
  assert.equal(failA.missingId, 'food');

  // 选择免费保底项 B 成功领奖
  const coinBefore = store.resources.get('coin');
  const okB = store.resolvePatrolEvent('patrol_01', 1);
  assert.equal(okB.ok, true);
  assert.equal(store.resources.get('coin'), coinBefore + 800);
});
