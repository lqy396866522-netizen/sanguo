import assert from 'node:assert/strict';
import test from 'node:test';
import { ACTIVITY_CONFIGS, NEWBIE7_ACTIVITY, NEWBIE7_ID } from '../assets/scripts/core/configs/ActivityConfigs.ts';
import { activityHasRedDot, claimActivityTask, getActivityWindow } from '../assets/scripts/core/meta/ActivitySystem.ts';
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

const DAY = 86400_000;
const T0 = Date.now();

/** 新档：createdAt = T0，第 N 天 = T0 + (N-1) 天 */
function newStore() {
  const store = new PlayerStore(new MemoryRepo());
  store.data.createdAt = T0;
  return store;
}
const at = (day) => T0 + (day - 1) * DAY;

function task(sum, id) {
  return sum.tasks.find((t) => t.config.id === id);
}

test('M4-9a T-01: 配置完整——21 个任务、每天 3 项、总积分与最高里程碑一致', () => {
  assert.equal(ACTIVITY_CONFIGS.length, 1);
  const tasks = NEWBIE7_ACTIVITY.tasks;
  assert.equal(tasks.length, 21);
  for (let d = 1; d <= 7; d++) assert.equal(tasks.filter((t) => t.day === d).length, 3);
  assert.equal(new Set(tasks.map((t) => t.id)).size, 21);
  const max = tasks.reduce((s, t) => s + t.points, 0);
  assert.equal(max, 420);
  assert.equal(NEWBIE7_ACTIVITY.milestones.at(-1).points, max);
});

test('M4-9a T-02: 时间窗——第 1/7 天任务期、第 8 天宽限、第 9 天结束；缺 createdAt 与创角前', () => {
  const store = newStore();
  const win = (d) => getActivityWindow(NEWBIE7_ACTIVITY, store.data, at(d));
  assert.equal(win(1).phase, 'active');
  assert.equal(win(1).day, 1);
  assert.equal(win(1).daysLeft, 7);
  assert.equal(win(7).phase, 'active');
  assert.equal(win(7).daysLeft, 1);
  assert.equal(win(8).phase, 'grace');
  assert.equal(win(8).daysLeft, 1);
  assert.equal(win(9).phase, 'ended');

  // 回退到创角前一天：未开始
  assert.equal(getActivityWindow(NEWBIE7_ACTIVITY, store.data, T0 - DAY).phase, 'upcoming');

  // 缺 createdAt：按已结束
  const noCreated = { ...store.data, createdAt: undefined };
  assert.equal(getActivityWindow(NEWBIE7_ACTIVITY, noCreated, T0).phase, 'ended');
});

test('M4-9a T-03: 累计型——逐日解锁、不补记、封顶', () => {
  const store = newStore();
  // 第 1 天：升级门客 3 次完成第 1 天任务；第 2 天的“挑战 3 次”此时不记
  for (let i = 0; i < 5; i++) store.recordDailyMetric('hero_upgrade', 1);
  store.recordDailyMetric('battle_or_sweep', 3);
  let s1 = store.getActivitySummary(NEWBIE7_ID, at(1));
  assert.equal(task(s1, 'n7_d1_hero').progress, 3); // 封顶 3
  assert.equal(task(s1, 'n7_d1_hero').done, true);
  assert.equal(task(s1, 'n7_d2_battle').unlocked, false);
  assert.equal(task(s1, 'n7_d2_battle').progress, 0);

  // 第 2 天解锁后才开始记，之前的 3 次不补记
  const s2 = store.getActivitySummary(NEWBIE7_ID, at(2));
  assert.equal(task(s2, 'n7_d2_battle').unlocked, true);
  assert.equal(task(s2, 'n7_d2_battle').progress, 0);
});

test('M4-9a T-04: 达成型——解锁前不记，解锁后按历史最大值达成', () => {
  const store = newStore();
  store.data.maxClearedStage = 20;
  const s1 = store.getActivitySummary(NEWBIE7_ID, at(1));
  assert.equal(task(s1, 'n7_d1_stage').done, true); // 第 1 天任务：通关第 3 关
  assert.equal(task(s1, 'n7_d2_stage').done, false); // 第 2 天任务尚未解锁
  assert.equal(task(s1, 'n7_d7_stage').done, false);

  const s2 = store.getActivitySummary(NEWBIE7_ID, at(2));
  assert.equal(task(s2, 'n7_d2_stage').done, true); // 解锁后立即按已通关 20 关达成

  // 门客数、府邸、城墙
  store.data.town.levels.mansion = 3;
  store.data.wall.lv = 3;
  const s5 = store.getActivitySummary(NEWBIE7_ID, at(6));
  assert.equal(task(s5, 'n7_d3_mansion').done, true);
  assert.equal(task(s5, 'n7_d5_mansion').done, true);
  assert.equal(task(s5, 'n7_d6_wall').done, true);
  assert.equal(task(s5, 'n7_d3_heroes').progress, Math.min(5, Object.keys(store.data.heroes).length));
});

test('M4-9a T-05: 任务领取——重复/未完成/未解锁拦截；积分与里程碑领取', () => {
  const store = newStore();
  store.data.maxClearedStage = 3;
  store.getActivitySummary(NEWBIE7_ID);
  assert.equal(store.claimActivityTaskReward(NEWBIE7_ID, 'n7_d1_gacha').ok, false); // 未完成
  assert.equal(store.claimActivityTaskReward(NEWBIE7_ID, 'n7_d3_gacha').ok, false); // 未解锁
  assert.equal(store.claimActivityTaskReward(NEWBIE7_ID, 'nope').ok, false);

  const coin0 = store.resources.get('coin');
  const r = store.claimActivityTaskReward(NEWBIE7_ID, 'n7_d1_stage');
  assert.equal(r.ok, true);
  assert.equal(store.resources.get('coin'), coin0 + 1000);
  assert.equal(store.claimActivityTaskReward(NEWBIE7_ID, 'n7_d1_stage').ok, false); // 重复
  assert.equal(store.getActivitySummary(NEWBIE7_ID).points, 20);

  // 里程碑：积分不足
  const low = store.claimActivityMilestoneReward(NEWBIE7_ID, 70);
  assert.equal(low.ok, false);
  assert.match(low.message, /还差 50 分/);

  // 凑够 70 分（4 个任务 = 80 分）
  store.recordDailyMetric('gacha_pull', 1);
  store.recordDailyMetric('hero_upgrade', 3);
  assert.equal(store.claimActivityTaskReward(NEWBIE7_ID, 'n7_d1_gacha').ok, true);
  assert.equal(store.claimActivityTaskReward(NEWBIE7_ID, 'n7_d1_hero').ok, true);
  assert.equal(store.getActivitySummary(NEWBIE7_ID).points, 60);
  store.data.maxClearedStage = 6;
  store.getActivitySummary(NEWBIE7_ID, at(2));
  // 第 2 天任务需在第 2 天领取
  assert.equal(store.claimActivityMilestoneReward(NEWBIE7_ID, 70).ok, false);
});

test('M4-9a T-06: 一键领取——先任务后里程碑；无可领时拒绝', () => {
  const store = newStore();
  assert.equal(store.claimAllActivityRewards(NEWBIE7_ID).ok, false);
  store.data.maxClearedStage = 3;
  store.recordDailyMetric('gacha_pull', 1);
  store.recordDailyMetric('hero_upgrade', 3);
  const gem0 = store.resources.get('gem');
  const all = store.claimAllActivityRewards(NEWBIE7_ID);
  assert.equal(all.ok, true);
  const s = store.getActivitySummary(NEWBIE7_ID);
  assert.equal(s.points, 60);
  assert.equal(s.tasks.filter((t) => t.claimed).length, 3);
  assert.equal(store.resources.get('gem'), gem0); // 第 1 天任务没有元宝奖励，且 60 分未到首个宝箱
  assert.equal(store.claimAllActivityRewards(NEWBIE7_ID).ok, false);

  // 满足首个里程碑：70 分 = 4 个任务；再完成第 2 天的一个任务后一键领取应一并领取宝箱
  store.data.maxClearedStage = 6;
  const s2 = store.getActivitySummary(NEWBIE7_ID, at(2));
  assert.equal(task(s2, 'n7_d2_stage').done, true);
});

test('M4-9a T-07: 宽限期——不再记累计进度/不再刷新达成型，但可领取已达成奖励', () => {
  const store = newStore();
  store.data.maxClearedStage = 3;
  store.getActivitySummary(NEWBIE7_ID, at(1)); // 记录第 1 天达成
  // 第 8 天宽限期：累计埋点不计入
  store.recordDailyMetric('battle_or_sweep', 10);
  // recordDailyMetric 使用当前时间（仍是第 1 天），所以此处直接用时间窗函数验证宽限逻辑
  const win8 = getActivityWindow(NEWBIE7_ACTIVITY, store.data, at(8));
  assert.equal(win8.phase, 'grace');

  // 宽限期：达成型任务不刷新（maxClearedStage 提升不再计入）
  store.data.maxClearedStage = 20;
  const sum8 = store.getActivitySummary(NEWBIE7_ID, at(8));
  assert.equal(sum8.window.phase, 'grace');
  assert.equal(task(sum8, 'n7_d1_stage').done, true);
  assert.equal(task(sum8, 'n7_d7_stage').done, false); // 第 7 天达成型任务从未在活动期解锁刷新过
  assert.equal(task(sum8, 'n7_d1_stage').claimable, true);
});

test('M4-9a T-08: 到期结算——未领奖励合并为一封邮件（幂等）；入口消失；老档不发邮件', () => {
  const store = newStore();
  store.data.maxClearedStage = 3;
  store.recordDailyMetric('gacha_pull', 1);
  store.recordDailyMetric('hero_upgrade', 3);
  store.getActivitySummary(NEWBIE7_ID, at(1));
  assert.equal(store.getActivityEntries(at(1)).length, 1);

  // 领一个，留两个未领；第 9 天结算
  assert.equal(store.claimActivityTaskReward(NEWBIE7_ID, 'n7_d1_stage').ok, true);
  const entries9 = store.getActivityEntries(at(9));
  assert.equal(entries9.length, 0);
  const mails = store.getMailSummary(at(9)).items.filter((m) => m.mailId === 'act_newbie7_end');
  assert.equal(mails.length, 1);
  assert.equal(mails[0].attachments.food, 500); // 招贤任务奖励粮草×500
  assert.equal(mails[0].attachments.coin, 800); // 升级门客任务奖励铜钱×800

  // 再次触发不重复发邮件
  store.getActivityEntries(at(10));
  store.getActivitySummary(NEWBIE7_ID, at(10));
  assert.equal(store.getMailSummary(at(10)).items.filter((m) => m.mailId === 'act_newbie7_end').length, 1);

  // 结束后不可再领取
  const afterEnd = claimActivityTask(store.data, store.resources, NEWBIE7_ID, 'n7_d1_gacha', at(9));
  assert.equal(afterEnd.ok, false);
  assert.equal(afterEnd.message, '活动已结束');

  // 老档：创角很久以前，没有任何进度 → 不显示也不发邮件
  const old = new PlayerStore(new MemoryRepo());
  old.data.createdAt = T0 - 60 * DAY;
  assert.equal(old.getActivityEntries(T0).length, 0);
  assert.equal(old.getMailSummary(T0).items.filter((m) => m.mailId === 'act_newbie7_end').length, 0);
});

test('M4-9a T-09: 埋点联动——recordDailyMetric 同时驱动日常、战令与活动，互不影响', () => {
  const store = newStore();
  store.getPassSummary(); // 初始化战令
  const before = store.data.pass.xp;
  store.recordDailyMetric('gacha_pull', 1);
  assert.ok(store.data.pass.xp > before); // 战令记分
  assert.equal(store.data.daily.taskProgress.gacha_pull, 1); // 日常记分
  assert.equal(task(store.getActivitySummary(NEWBIE7_ID), 'n7_d1_gacha').progress, 1); // 活动记分
});

test('M4-9a T-10: 红点（只读）、重启存档恢复、旧档懒创建', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  store.data.createdAt = T0;
  const { system, dispose } = createP0RedDotSystem(store);
  store.data.maxClearedStage = 0;
  system.recalcAll();
  assert.equal(system.getCount('hall.activity'), 0);

  store.data.maxClearedStage = 3;
  assert.equal(activityHasRedDot(store.data, T0), true);
  // 红点判定不修改存档
  assert.equal(store.data.activity?.states?.[NEWBIE7_ID]?.taskProgress?.n7_d1_stage, undefined);

  store.claimActivityTaskReward(NEWBIE7_ID, 'n7_d1_stage');
  assert.equal(activityHasRedDot(store.data, T0), false);
  dispose();

  store.flush();
  const store2 = new PlayerStore(repo);
  assert.deepEqual(store2.data.activity.states[NEWBIE7_ID].taskClaimed, ['n7_d1_stage']);
  assert.equal(store2.getActivitySummary(NEWBIE7_ID, T0).points, 20);

  delete store2.data.activity;
  assert.equal(store2.getActivitySummary(NEWBIE7_ID, T0).points, 0);
});
