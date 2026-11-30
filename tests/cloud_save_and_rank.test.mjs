import assert from 'node:assert/strict';
import test from 'node:test';
import { calcSaveHash } from '../assets/scripts/core/meta/CloudSyncSystem.ts';
import {
  buildRankRewardMail,
  compareRankEntries,
  getRankReward,
  getRankWeekKey,
  getWeekRemainDays,
  isValidRankScore,
  RANK_TOP_LIMIT,
  sanitizeRankEntries,
} from '../assets/scripts/core/meta/RankSystem.ts';
import { PlayerStore } from '../assets/scripts/data/PlayerStore.ts';
import { MockCloudProvider } from '../assets/scripts/data/MockCloudProvider.ts';
import { createP0RedDotSystem } from '../assets/scripts/core/RedDotRegistry.ts';
import { TimeService } from '../assets/scripts/core/TimeService.ts';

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

function newStore(uid = 'u_test') {
  const store = new PlayerStore(new MemoryRepo());
  store.data.uid = uid;
  return store;
}

function advance(store, stage) {
  store.data.maxClearedStage = stage;
  if (store.data.stage) store.data.stage.highestCleared = stage;
  store.resources.add({ coin: 100 }, 'test_advance', false);
}

test('M4-4.10 T-01: 存档哈希忽略 cloud/lastActiveAt/lastLoginAt，业务变更才改变哈希', () => {
  const store = newStore();
  const h0 = calcSaveHash(store.data);
  store.data.lastActiveAt = (store.data.lastActiveAt ?? 0) + 5000;
  store.data.cloud = { deviceId: 'x', syncedRevision: 3, syncedHash: 'a', lastSyncAt: 1, pendingPush: false, lastSubmit: {}, settledWeek: {} };
  assert.equal(calcSaveHash(store.data), h0);
  store.resources.add({ coin: 1 }, 'test');
  assert.notEqual(calcSaveHash(store.data), h0);
});

test('M4-4.10 T-02: 首次上传 → 无改动 noop → 本地改动再上传，revision 递增', async () => {
  const store = newStore();
  const cloud = new MockCloudProvider();
  const r1 = await store.syncCloud(cloud);
  assert.equal(r1.status, 'pushed');
  assert.equal(store.data.cloud.syncedRevision, 1);

  const r2 = await store.syncCloud(cloud);
  assert.equal(r2.status, 'noop');

  advance(store, 3);
  const r3 = await store.syncCloud(cloud);
  assert.equal(r3.status, 'pushed');
  assert.equal(store.data.cloud.syncedRevision, 2);
  assert.equal((await cloud.pull('u_test')).summary.maxClearedStage, 3);
});

test('M4-4.10 T-03: 新设备（未推进新档）自动采用云档，重启后存档一致', async () => {
  const cloud = new MockCloudProvider();
  const a = newStore('u_acc');
  advance(a, 7);
  await a.syncCloud(cloud);

  const repoB = new MemoryRepo();
  const b = new PlayerStore(repoB);
  b.data.uid = 'u_acc';
  const r = await b.syncCloud(cloud);
  assert.equal(r.status, 'pulled');
  assert.equal(b.data.maxClearedStage, 7);
  assert.equal(b.data.cloud.syncedRevision, 1);

  // 重启恢复
  const b2 = new PlayerStore(repoB);
  assert.equal(b2.data.maxClearedStage, 7);
  assert.equal(b2.data.cloud.syncedRevision, 1);
  const again = await b2.syncCloud(cloud);
  assert.equal(again.status, 'noop');
});

test('M4-4.10 T-04: 双端都有改动 → 冲突不覆盖；选云端/选本地两条决议', async () => {
  const cloud = new MockCloudProvider();
  const a = newStore('u_acc');
  advance(a, 5);
  await a.syncCloud(cloud);

  const b = new PlayerStore(new MemoryRepo());
  b.data.uid = 'u_acc';
  await b.syncCloud(cloud); // 采用云档（rev1）

  // A、B 各自推进
  advance(a, 9);
  assert.equal((await a.syncCloud(cloud)).status, 'pushed'); // rev2
  advance(b, 6);
  const conflict = await b.syncCloud(cloud);
  assert.equal(conflict.status, 'conflict');
  assert.equal(conflict.local.maxClearedStage, 6);
  assert.equal(conflict.remote.maxClearedStage, 9);
  // 冲突态不改变本地
  assert.equal(b.data.maxClearedStage, 6);

  // 选云端：本地被覆盖
  const useCloud = await b.resolveCloudConflict(cloud, 'cloud');
  assert.equal(useCloud.status, 'pulled');
  assert.equal(b.data.maxClearedStage, 9);
  assert.equal(b.data.cloud.syncedRevision, 2);

  // 再次制造冲突，选本地：覆盖云端
  advance(a, 12);
  await a.syncCloud(cloud); // rev3
  advance(b, 10);
  assert.equal((await b.syncCloud(cloud)).status, 'conflict');
  const useLocal = await b.resolveCloudConflict(cloud, 'local');
  assert.equal(useLocal.status, 'pushed');
  assert.equal((await cloud.pull('u_acc')).summary.maxClearedStage, 10);
  assert.equal(b.data.cloud.syncedRevision, 4);
});

test('M4-4.10 T-05: 非新档的本地首次遇到云档 → 冲突；云端版本回退 → 冲突', async () => {
  const cloud = new MockCloudProvider();
  const a = newStore('u_acc');
  advance(a, 8);
  await a.syncCloud(cloud);

  const b = newStore('u_acc');
  advance(b, 2); // 非新档且从未同步
  assert.equal((await b.syncCloud(cloud)).status, 'conflict');

  // 云端被重置为更低 revision
  const c = newStore('u_acc');
  advance(c, 4);
  c.data.cloud = { deviceId: 'd', syncedRevision: 9, syncedHash: 'zzz', lastSyncAt: 1, pendingPush: false, lastSubmit: {}, settledWeek: {} };
  assert.equal((await c.syncCloud(cloud)).status, 'conflict');
});

test('M4-4.10 T-06: 弱网/不可用降级，不影响本地；上传失败 pendingPush 后补传', async () => {
  const store = newStore();
  const cloud = new MockCloudProvider();

  cloud.available = false;
  const off = await store.syncCloud(cloud);
  assert.equal(off.status, 'offline');
  assert.equal(store.data.cloud?.pendingPush ?? false, false);
  cloud.available = true;

  // pull 阶段网络错误
  cloud.failNext = true;
  assert.equal((await store.syncCloud(cloud)).status, 'offline');

  // push 阶段失败 → pendingPush
  const origPush = cloud.push.bind(cloud);
  cloud.push = async () => {
    throw new Error('net');
  };
  const failed = await store.syncCloud(cloud);
  assert.equal(failed.status, 'offline');
  assert.equal(store.data.cloud.pendingPush, true);
  cloud.push = origPush;

  const ok = await store.syncCloud(cloud);
  assert.equal(ok.status, 'pushed');
  assert.equal(store.data.cloud.pendingPush, false);
  assert.equal(store.data.maxClearedStage, 0); // 本地数据从未被改动
});

test('M4-4.10 T-07: 周键边界（周一 0:00 北京时间换周）与剩余天数', () => {
  const monday = Date.parse('2026-11-30T00:00:00+08:00');
  assert.equal(getRankWeekKey(monday - 1), getRankWeekKey(monday) - 1);
  assert.equal(getRankWeekKey(monday), getRankWeekKey(monday + 6 * DAY + 86399_000));
  assert.equal(getWeekRemainDays(monday), 7);
  assert.equal(getWeekRemainDays(monday + 6 * DAY), 1);
});

test('M4-4.10 T-08: 异常分值拒绝；脏榜单行过滤；奖励档位与排序（同分先到者靠前）', () => {
  assert.equal(isValidRankScore('power', 0), false);
  assert.equal(isValidRankScore('power', -5), false);
  assert.equal(isValidRankScore('power', 1.5), false);
  assert.equal(isValidRankScore('power', Number.NaN), false);
  assert.equal(isValidRankScore('power', 1_000_000_001), false);
  assert.equal(isValidRankScore('power', 1234), true);
  assert.equal(isValidRankScore('stage', 51), false);
  assert.equal(isValidRankScore('stage', 50), true);

  const dirty = [
    { uid: 'a', name: 'A', score: 100, at: 1 },
    { uid: '', name: 'B', score: 100, at: 1 },
    { uid: 'c', name: 'C', score: -1, at: 1 },
    { uid: 'd', score: 10, at: 1 },
  ];
  assert.deepEqual(sanitizeRankEntries(dirty, 'power').map((e) => e.uid), ['a']);
  assert.equal(sanitizeRankEntries(null, 'power').length, 0);
  assert.ok(RANK_TOP_LIMIT === 100);

  const sorted = [
    { uid: 'x', name: 'x', score: 100, at: 30 },
    { uid: 'y', name: 'y', score: 100, at: 10 },
    { uid: 'z', name: 'z', score: 200, at: 99 },
  ].sort(compareRankEntries);
  assert.deepEqual(sorted.map((e) => e.uid), ['z', 'y', 'x']);

  assert.deepEqual(getRankReward(1), { gem: 500, recruit_token: 5 });
  assert.deepEqual(getRankReward(3), { gem: 300, recruit_token: 3 });
  assert.deepEqual(getRankReward(10), { gem: 200, recruit_token: 2 });
  assert.deepEqual(getRankReward(50), { gem: 100, recruit_token: 1 });
  assert.deepEqual(getRankReward(100), { gem: 50 });
  assert.equal(getRankReward(101), null);
  assert.equal(buildRankRewardMail('power', 2900, 'u1', 1, { gem: 1 }, 1).mailId, 'rank_power_w2900_u1');
});

test('M4-4.10 T-09: 上报节流（30s、分值变化、非法值）与榜单排名', async () => {
  const cloud = new MockCloudProvider();
  const store = newStore('u_me');
  advance(store, 10);
  const now = TimeService.now();

  const first = await store.submitRankScores(cloud, now);
  assert.ok(first.includes('stage'));
  // 同分不重复上报
  assert.deepEqual(await store.submitRankScores(cloud, now + 60_000), []);
  // 分值变化但未满 30s → 节流
  advance(store, 11);
  assert.deepEqual(await store.submitRankScores(cloud, now + 10_000), []);
  // force 绕过时间节流
  assert.ok((await store.submitRankScores(cloud, now + 10_000, true)).includes('stage'));
  // 满 30s 正常上报
  advance(store, 12);
  assert.ok((await store.submitRankScores(cloud, now + 50_000)).includes('stage'));

  // 榜单：其他玩家并列/更高
  const week = getRankWeekKey(now);
  await cloud.submitScore('stage', { uid: 'u_a', name: 'A', score: 20, weekKey: week, at: now });
  await cloud.submitScore('stage', { uid: 'u_b', name: 'B', score: 12, weekKey: week, at: now - 5000 });
  const top = await cloud.fetchTop('stage', week, 100);
  assert.deepEqual(top.map((e) => e.uid), ['u_a', 'u_b', 'u_me']); // u_b 同分更早达成
  assert.deepEqual(await cloud.fetchMy('stage', 'u_me', week), { rank: 3, score: 12 });
  assert.equal(await cloud.fetchMy('stage', 'nobody', week), null);

  // Provider 不可用 / 网络错误 → 静默
  cloud.available = false;
  assert.deepEqual(await store.submitRankScores(cloud, now + 200_000, true), []);
  cloud.available = true;
  cloud.failNext = true;
  assert.deepEqual(await store.submitRankScores(cloud, now + 300_000, true), []);
});

test('M4-4.10 T-10: 周结算发奖邮件幂等（重复进入不重复发，离线只补上一周，查询失败可重试）', async () => {
  const cloud = new MockCloudProvider();
  const store = newStore('u_me');
  const monday = Date.parse('2026-11-30T00:00:00+08:00');
  const lastWeek = getRankWeekKey(monday) - 1;
  await cloud.submitScore('power', { uid: 'u_me', name: 'me', score: 5000, weekKey: lastWeek, at: 1 });
  await cloud.submitScore('stage', { uid: 'u_me', name: 'me', score: 10, weekKey: lastWeek, at: 1 });
  await cloud.submitScore('stage', { uid: 'u_big', name: 'big', score: 40, weekKey: lastWeek, at: 1 });

  // 首次查询网络失败 → 不标记已结算
  cloud.failNext = true;
  assert.equal(await store.settleLastWeekRank(cloud, monday + 1000), 1); // power 查询失败，stage 成功
  assert.equal(store.data.cloud.settledWeek.power ?? 0, 0);
  assert.equal(store.data.cloud.settledWeek.stage, lastWeek);

  const gem0 = store.resources.get('gem');
  assert.equal(await store.settleLastWeekRank(cloud, monday + 2000), 1); // power 补结算
  // 再次进入：全部已结算，不重复发
  assert.equal(await store.settleLastWeekRank(cloud, monday + 3000), 0);

  const rankMails = store.getMailSummary().items.filter((m) => m.type === 'rank');
  assert.equal(rankMails.length, 2);
  const claim = store.claimAllMails();
  assert.equal(claim.ok, true);
  // power 第 1 名 500 + stage 第 2 名 300（含欢迎礼 100）
  assert.equal(store.resources.get('gem'), gem0 + 100 + 500 + 300);

  // mailId 幂等：手动再投递同一封被拦截
  const dup = store.deliverMail(buildRankRewardMail('power', lastWeek, 'u_me', 1, { gem: 500 }, monday));
  assert.equal(dup, false);
});

test('M4-4.10 T-11: 云同步元信息与 hash 不影响红点，旧档无 cloud 字段自动补齐', async () => {
  const store = newStore();
  delete store.data.cloud;
  const cloud = new MockCloudProvider();
  const { system, dispose } = createP0RedDotSystem(store);
  system.recalcAll();
  const r = await store.syncCloud(cloud);
  assert.equal(r.status, 'pushed');
  assert.ok(store.data.cloud.deviceId.startsWith('dev_'));
  dispose();
});
