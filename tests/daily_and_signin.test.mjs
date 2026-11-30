import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DAILY_ACTIVITY_CHESTS,
  DAILY_TASK_CONFIGS,
  MONTHLY_MAKEUP_GEM_COST,
  NEWBIE_7DAY_SIGNIN,
} from '../assets/scripts/core/configs/DailyTaskConfigs.ts';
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

test('M4-4.4 T-01: 8项日常任务自动埋点、单领/一键领取与4档活跃度宝箱防重', () => {
  assert.equal(DAILY_TASK_CONFIGS.length, 8);
  assert.equal(DAILY_ACTIVITY_CHESTS.length, 4);

  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);

  // 初始自带 login=1 完成
  const s0 = store.getDailyTaskSummary();
  assert.equal(s0.tasks.find((t) => t.config.id === 'daily_login')?.completed, true);

  // 触发升级门客 3 次 + 强化城墙 1 次
  const hid = store.data.team[0];
  store.resources.add({ coin: 10000, food: 2000 }, 'test', false);
  store.upgradeHero(hid);
  store.upgradeHero(hid);
  store.upgradeHero(hid);
  store.upgradeWall();

  const s1 = store.getDailyTaskSummary();
  assert.equal(s1.tasks.find((t) => t.config.id === 'daily_hero_up')?.completed, true);
  assert.equal(s1.tasks.find((t) => t.config.id === 'daily_wall')?.completed, true);

  // 一键领取：3 个任务各 +20 = 60 活跃度，顺带开启 30 & 60 两档宝箱
  const allRes = store.claimAllDailyTasks();
  assert.equal(allRes.ok, true);
  assert.equal(allRes.claimedCount, 5); // 3 任务 + 2 宝箱
  assert.equal(store.getDailyTaskSummary().activity, 60);
  assert.equal(store.claimDailyTask('daily_login').ok, false);
  assert.equal(store.claimDailyActivityChest(30).ok, false);
});

test('M4-4.4 T-02: UTC+8 00:00 跨天重置日常与保留签到进度 + 7日/30日双倍补签', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const day1 = TimeService.now();
  const day2 = day1 + 24 * 3600_000;
  const day3 = day1 + 48 * 3600_000;

  store.checkTimeAndDailyReset(day1);
  assert.equal(NEWBIE_7DAY_SIGNIN.length, 7);

  // 第 1 天领 7 日第 1 天 + 30 日第 1 天（双倍）
  const r7 = store.claimNewbie7Day(1, day1);
  assert.equal(r7.ok, true);
  assert.equal(store.claimNewbie7Day(2, day1).ok, false); // 第 2 天未解锁

  const gem0 = store.resources.get('gem');
  const r30 = store.claimMonthly30Day(true, day1);
  assert.equal(r30.ok, true);
  assert.equal(store.resources.get('gem'), gem0 + 40); // 第 1 天 20*2 = 40
  assert.equal(store.claimMonthly30Day(false, day1).ok, false); // 同一天重复拦截

  // 跨天到第 2 天：loginDays 变为 2，日常活跃度重置为 0，第 2 日迎新解锁
  store.claimDailyTask('daily_login');
  assert.equal(store.getDailyTaskSummary().activity, 20);

  const resetRes = store.checkTimeAndDailyReset(day2);
  assert.equal(resetRes.dailyReset, true);
  assert.equal(store.getDailyTaskSummary().activity, 0);
  assert.equal(store.getSigninSummary(day2).loginDays, 2);
  assert.equal(store.claimNewbie7Day(2, day2).ok, true);

  // 模拟第 3 天且未签第 2 天，测试补签扣元宝
  store.checkTimeAndDailyReset(day3);
  const gemBeforeMakeup = store.resources.get('gem');
  const makeupRes = store.makeupMonthly30Day(day3);
  assert.equal(makeupRes.ok, true);
  assert.equal(store.resources.get('gem'), gemBeforeMakeup - MONTHLY_MAKEUP_GEM_COST);
});

test('M4-4.4 T-03: hall.daily 与 hall.signin 红点实时联动', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const { system, dispose } = createP0RedDotSystem(store);
  const now = TimeService.now();

  system.recalcAll();
  assert.equal(system.getCount('hall.daily'), 1);
  assert.equal(system.getCount('hall.signin'), 1);

  store.claimAllDailyTasks();
  store.claimNewbie7Day(1, now);
  store.claimMonthly30Day(false, now);

  system.recalcAll();
  assert.equal(system.getCount('hall.daily'), 0);
  assert.equal(system.getCount('hall.signin'), 0);

  dispose();
});
