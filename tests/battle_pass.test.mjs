import assert from 'node:assert/strict';
import test, { afterEach } from 'node:test';
import {
  getFreeReward,
  getPaidReward,
  PASS_BUY_LEVEL_GEM,
  PASS_MAX_LEVEL,
  PASS_PRODUCT_ID,
  PASS_SEASON_DAYS,
  PASS_XP_PER_LEVEL,
} from '../assets/scripts/core/configs/BattlePassConfigs.ts';
import { setPayEnabled } from '../assets/scripts/core/configs/ShopConfigs.ts';
import { passHasRedDot } from '../assets/scripts/core/meta/BattlePassSystem.ts';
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
const HOUR = 3600_000;

afterEach(() => setPayEnabled(false));

function newStore() {
  return new PlayerStore(new MemoryRepo());
}

/** 找到当前赛季的起始时刻（北京时间），便于构造跨赛季场景 */
function seasonStartMs(nowMs) {
  const today = TimeService.getBeijingDayKey(nowMs);
  const seasonStartDay = Math.floor(today / PASS_SEASON_DAYS) * PASS_SEASON_DAYS;
  return (seasonStartDay + 1) * DAY - 8 * HOUR - DAY + 12 * HOUR; // 该赛季首日北京时间中午
}

function xpOf(store) {
  return store.data.pass.xp;
}

test('M4-8 T-01: 配置与奖励生成——免费/进阶轨每级都有奖励，30 级终点奖励', () => {
  assert.equal(PASS_MAX_LEVEL, 30);
  for (let lv = 1; lv <= PASS_MAX_LEVEL; lv++) {
    assert.ok(Object.keys(getFreeReward(lv)).length > 0);
    assert.ok(getPaidReward(lv).gem >= 20);
  }
  assert.equal(getFreeReward(30).recruit_token, 3);
  assert.equal(getPaidReward(30).any_soul, 10);
  assert.equal(getPaidReward(30).gem, 220);
});

test('M4-8 T-02: 首次进入自动记登录经验；任务进度挂接 recordDailyMetric，周期内只加一次经验', () => {
  const store = newStore();
  const s0 = store.getPassSummary();
  assert.equal(xpOf(store), 20); // 登录
  assert.equal(s0.level, 0);

  // 招贤 1 次 = 日任务 30 + 周任务进度 1/10
  store.recordDailyMetric('gacha_pull', 1);
  assert.equal(xpOf(store), 50);
  // 日任务已完成，再招贤不重复加日经验；周任务继续累计
  store.recordDailyMetric('gacha_pull', 1);
  assert.equal(xpOf(store), 50);
  const sum = store.getPassSummary();
  assert.equal(sum.tasks.find((t) => t.config.id === 'pw_gacha').progress, 2);
  assert.equal(sum.tasks.find((t) => t.config.id === 'pd_gacha').done, true);

  // 周任务完成（再招贤 8 次）→ +150
  store.recordDailyMetric('gacha_pull', 8);
  assert.equal(xpOf(store), 200);
});

test('M4-8 T-03: 升级、满级封顶、经验不溢出', () => {
  const store = newStore();
  store.getPassSummary();
  store.data.pass.xp = PASS_XP_PER_LEVEL * 3 - 1;
  assert.equal(store.getPassSummary().level, 2);
  store.recordDailyMetric('hero_upgrade', 5); // +30 → 跨过 3 级
  assert.equal(store.getPassSummary().level, 3);

  store.data.pass.xp = PASS_XP_PER_LEVEL * PASS_MAX_LEVEL - 10;
  store.recordDailyMetric('collect_resource', 2); // +30，封顶
  const s = store.getPassSummary();
  assert.equal(s.level, PASS_MAX_LEVEL);
  assert.equal(s.maxed, true);
  assert.equal(store.data.pass.xp, PASS_XP_PER_LEVEL * PASS_MAX_LEVEL);
});

test('M4-8 T-04: 免费轨领取——未达成/重复领取拦截；未购进阶令不可领进阶', () => {
  const store = newStore();
  store.getPassSummary();
  assert.equal(store.claimPassRewardAt('free', 1).ok, false); // 未达成
  store.data.pass.xp = PASS_XP_PER_LEVEL * 2;

  const r = store.claimPassRewardAt('free', 1);
  assert.equal(r.ok, true);
  assert.equal(store.claimPassRewardAt('free', 1).ok, false); // 重复
  assert.equal(store.claimPassRewardAt('free', 3).ok, false); // 未达成
  assert.equal(store.claimPassRewardAt('paid', 1).ok, false); // 未购进阶令
  assert.equal(store.claimPassRewardAt('free', 99).ok, false);
});

test('M4-8 T-05: 一键领取只领可领的免费轨；进阶令激活后一并领取', async () => {
  const store = newStore();
  store.getPassSummary();
  store.data.pass.xp = PASS_XP_PER_LEVEL * 5;
  const coin0 = store.resources.get('coin');
  const all = store.claimAllPassRewards();
  assert.equal(all.ok, true);
  assert.ok(store.resources.get('coin') > coin0);
  assert.equal(store.claimAllPassRewards().ok, false); // 没有可领

  setPayEnabled(true);
  const pay = new MockPaymentProvider();
  const gem0 = store.resources.get('gem');
  const buy = await store.purchasePassToken(pay);
  assert.equal(buy.ok, true);
  assert.equal(store.getPassSummary().paid, true);
  assert.equal(store.resources.get('gem'), gem0 + 100); // 即时赠送元宝

  const gem1 = store.resources.get('gem');
  const all2 = store.claimAllPassRewards();
  assert.equal(all2.ok, true);
  // 进阶轨 1~5 级：每级 20 元宝 + 第 5 级再无元宝 → 至少 100 元宝
  assert.ok(store.resources.get('gem') >= gem1 + 100);

  // 已激活不能重复购买
  assert.equal((await store.purchasePassToken(pay)).ok, false);
});

test('M4-8 T-06: 付费开关关闭——摘要隐藏进阶轨，购买被拒；已购买过的赛季仍显示', async () => {
  const store = newStore();
  const s = store.getPassSummary();
  assert.equal(s.showPaidTrack, false);
  assert.equal(s.rows[0].paid, null);
  const pay = new MockPaymentProvider();
  const r = await store.purchasePassToken(pay);
  assert.equal(r.ok, false);

  setPayEnabled(true);
  assert.equal((await store.purchasePassToken(pay)).ok, true);
  setPayEnabled(false);
  const s2 = store.getPassSummary();
  assert.equal(s2.showPaidTrack, true); // 已购买，继续显示
  assert.ok(s2.rows[0].paid);
});

test('M4-8 T-07: 买级——元宝刚好够/差 1/满级拒绝', () => {
  const store = newStore();
  store.getPassSummary();
  const gem = () => store.resources.get('gem');
  store.resources.spend({ gem: gem() - (PASS_BUY_LEVEL_GEM - 1) }, 'test');
  const short = store.buyPassLevelWithGem();
  assert.equal(short.ok, false);
  assert.equal(short.shortage.requiredAmount, PASS_BUY_LEVEL_GEM);
  assert.equal(gem(), PASS_BUY_LEVEL_GEM - 1);
  assert.equal(store.getPassSummary().level, 0);

  store.resources.add({ gem: 1 }, 'test');
  assert.equal(store.buyPassLevelWithGem().ok, true);
  assert.equal(gem(), 0);
  assert.equal(store.getPassSummary().level, 1);

  store.data.pass.xp = PASS_XP_PER_LEVEL * PASS_MAX_LEVEL;
  store.resources.add({ gem: 500 }, 'test');
  const full = store.buyPassLevelWithGem();
  assert.equal(full.ok, false);
  assert.equal(gem(), 500);
});

test('M4-8 T-08: 跨天重置每日任务、跨周重置每周任务；时间回退不重置也不重复记分', () => {
  const store = newStore();
  const t0 = Date.now();
  store.getPassSummary(t0);
  store.recordDailyMetric('gacha_pull', 1);
  const xp1 = xpOf(store);

  // 同一时刻再次滚动不重复记登录
  store.getPassSummary(t0);
  assert.equal(xpOf(store), xp1);

  // 时间回退一天：不重置、不重复记分
  store.getPassSummary(t0 - DAY);
  assert.equal(xpOf(store), xp1);
  assert.equal(store.getPassSummary(t0 - DAY).tasks.find((t) => t.config.id === 'pd_gacha').done, true);

  // 次日：日任务重置，登录再记 20；周任务进度保留（除非跨周）
  const t1 = t0 + DAY;
  const sum = store.getPassSummary(t1);
  assert.equal(sum.tasks.find((t) => t.config.id === 'pd_gacha').done, false);
  assert.ok(xpOf(store) >= xp1 + 20);

  // 8 天后必然跨周：周任务重置
  const t2 = t0 + 8 * DAY;
  const sum2 = store.getPassSummary(t2);
  assert.equal(sum2.tasks.find((t) => t.config.id === 'pw_gacha').progress, 0);
});

test('M4-8 T-09: 赛季结束——未领奖励转邮件（幂等）并整体重置；进阶令失效', async () => {
  const store = newStore();
  setPayEnabled(true);
  const pay = new MockPaymentProvider();
  const start = seasonStartMs(Date.now());
  store.getPassSummary(start);
  store.data.pass.xp = PASS_XP_PER_LEVEL * 2; // 2 级
  store.data.pass.claimedFree = [1]; // 只领了第 1 级免费
  store.data.pass.paid = true; // 视为已购买进阶令，未领任何进阶奖励
  const seasonBefore = store.data.pass.seasonId;

  const nextSeason = start + PASS_SEASON_DAYS * DAY;
  store.getPassSummary(nextSeason);
  assert.equal(store.data.pass.seasonId, seasonBefore + 1);
  assert.equal(store.data.pass.paid, false);
  assert.ok(store.data.pass.xp <= 60); // 仅新赛季登录经验
  assert.deepEqual(store.data.pass.claimedFree, []);

  const mails = store.getMailSummary(nextSeason).items.filter((m) => m.mailId.startsWith(`pass_s${seasonBefore}_`));
  assert.equal(mails.length, 2);
  const free = mails.find((m) => m.mailId.endsWith('_free'));
  const paid = mails.find((m) => m.mailId.endsWith('_paid'));
  // 免费轨只补第 2 级；进阶轨补 1~2 级共 40 元宝 + 2 个扫荡令
  assert.deepEqual(free.attachments, getFreeReward(2));
  assert.equal(paid.attachments.gem, 40);
  assert.equal(paid.attachments.sweep_token, 2);

  // 再次滚动同一赛季不重复发邮件
  store.getPassSummary(nextSeason + DAY);
  assert.equal(store.getMailSummary(nextSeason + DAY).items.filter((m) => m.mailId.startsWith(`pass_s${seasonBefore}_`)).length, 2);

  // 新赛季需要重新购买进阶令
  assert.equal((await store.purchasePassToken(pay)).ok, true);
});

test('M4-8 T-10: 红点、重启存档恢复、旧档懒创建', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const { system, dispose } = createP0RedDotSystem(store);
  store.getPassSummary();
  system.recalcAll();
  assert.equal(system.getCount('hall.pass'), 0);

  store.data.pass.xp = PASS_XP_PER_LEVEL;
  assert.equal(passHasRedDot(store.data), true);
  store.claimPassRewardAt('free', 1);
  assert.equal(passHasRedDot(store.data), false);
  dispose();

  store.flush();
  const store2 = new PlayerStore(repo);
  assert.deepEqual(store2.data.pass.claimedFree, [1]);
  assert.equal(store2.getPassSummary().level, 1);

  delete store2.data.pass;
  assert.equal(store2.getPassSummary().level, 0);
});

test('M4-8 T-11: 订单幂等——同一进阶令订单重复补发不重复发元宝；产品 ID 与商城一致', async () => {
  setPayEnabled(true);
  const store = newStore();
  const pay = new MockPaymentProvider();
  pay.nextBehavior = 'paid_lost_reply';
  const lost = await store.purchaseProduct(pay, PASS_PRODUCT_ID);
  assert.equal(lost.ok, false);
  assert.equal(store.getPassSummary().paid, false);

  const gem0 = store.resources.get('gem');
  assert.equal(await store.reconcileOrders(pay), 1);
  assert.equal(store.getPassSummary().paid, true);
  assert.equal(store.resources.get('gem'), gem0 + 100);
  assert.equal(await store.reconcileOrders(pay), 0);
  assert.equal(store.resources.get('gem'), gem0 + 100);
});
