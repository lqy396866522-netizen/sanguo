import assert from 'node:assert/strict';
import test from 'node:test';
import {
  AD_DAILY_LIMITS,
  setAdProvider,
  showRewardedVideo,
} from '../assets/scripts/core/AdService.ts';
import {
  calcBattleStars,
  canOfferBattleRevive,
  diagnoseBattleDefeat,
} from '../assets/scripts/core/battle/BattleDiagnosis.ts';
import { BattleWorld } from '../assets/scripts/core/battle/BattleWorld.ts';
import { calcHeroAtk } from '../assets/scripts/core/meta/GrowthSystem.ts';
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

test('M1-09 T-01: 1~3 星边界判定（80%/79.9%/50%/49.9%/复活强制降星）', () => {
  assert.equal(calcBattleStars(false, 0, false), 0);
  assert.equal(calcBattleStars(true, 0.8, false), 3);
  assert.equal(calcBattleStars(true, 0.799, false), 2);
  assert.equal(calcBattleStars(true, 0.5, false), 2);
  assert.equal(calcBattleStars(true, 0.499, false), 1);

  // 使用复活后，即使回满 100% 血量也最高 2 星
  assert.equal(calcBattleStars(true, 1.0, true), 2);
  assert.equal(calcBattleStars(true, 0.45, true), 1);
});

test('M1-09 T-02 & T-03: 复活触发条件与 reviveWall 效果（回血 30% + 击退 220px + 眩晕 2s + 不可二次复活）', () => {
  // 第 2 波普通关不弹复活
  assert.equal(canOfferBattleRevive(1, 2, false), false);
  // 第 5 波普通关弹复活
  assert.equal(canOfferBattleRevive(1, 5, false), true);
  // Boss 关（第 5 关）即使第 2 波也弹复活
  assert.equal(canOfferBattleRevive(5, 2, false), true);
  // 已复活过则不再弹
  assert.equal(canOfferBattleRevive(5, 5, true), false);

  const store = new PlayerStore(new MemoryRepo());
  const world = new BattleWorld({
    stageId: 5,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    wallMaxHp: 1000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    seed: 42,
  });

  // 推进一小段时间刷出敌怪后模拟城墙归零
  for (let i = 0; i < 20; i++) world.step(0.1);
  assert.ok(world.enemies.length > 0);
  const sampleEnemy = world.enemies[0];
  const prevY = sampleEnemy.y;

  world.wallHp = 0;
  world.status = 'defeat';

  const ok = world.reviveWall();
  assert.equal(ok, true);
  assert.equal(world.revived, true);
  assert.equal(world.status, 'running');
  assert.equal(world.wallHp, 300);
  assert.ok(sampleEnemy.y > prevY);
  assert.ok(sampleEnemy.statuses.stun && sampleEnemy.statuses.stun.remaining >= 2.0);

  // 同局不可二次复活
  world.status = 'defeat';
  assert.equal(world.reviveWall(), false);
});

test('M1-09 T-04: 双倍领取仅翻倍常规掉落（首通元宝不翻倍）、广告中途退出不扣次数、每日上限 5 次', async () => {
  const store = new PlayerStore(new MemoryRepo());
  const reward = store.settleBattle(1, true, 6, 6, 3);
  assert.equal(reward.firstClear, true);
  assert.equal(reward.gem, 150);

  // 模拟广告中途退出：不发奖、不扣次数
  setAdProvider(async () => ({ completed: false, reason: '中途退出' }));
  const adFail = await showRewardedVideo('battle_double');
  assert.equal(adFail.completed, false);
  assert.equal(store.getDailyAdUsed('battle_double'), 0);

  // 模拟广告完整观看：仅翻倍铜钱/粮草/将符，首通元宝绝不增加
  setAdProvider(async () => ({ completed: true }));
  const adOk = await showRewardedVideo('battle_double');
  assert.equal(adOk.completed, true);

  const gemBefore = store.resources.get('gem');
  const coinBefore = store.resources.get('coin');
  const foodBefore = store.resources.get('food');
  const tierBefore = store.resources.get('tier_token');

  const dbl = store.claimBattleDoubleReward({
    gold: reward.gold,
    expPill: reward.expPill,
    stone: reward.stone,
  });
  assert.equal(dbl.ok, true);
  assert.equal(store.resources.get('gem'), gemBefore, '首通元宝绝不翻倍');
  assert.equal(store.resources.get('coin'), coinBefore + reward.gold);
  assert.equal(store.resources.get('food'), foodBefore + reward.expPill);
  assert.equal(store.resources.get('tier_token'), tierBefore + reward.stone);
  assert.equal(store.getDailyAdUsed('battle_double'), 1);

  // 刷满每日 5 次后第 6 次被拦截
  for (let i = 1; i < AD_DAILY_LIMITS.battle_double; i++) {
    assert.equal(store.claimBattleDoubleReward({ gold: 100, expPill: 10, stone: 1 }).ok, true);
  }
  const over = store.claimBattleDoubleReward({ gold: 100, expPill: 10, stone: 1 });
  assert.equal(over.ok, false);
  assert.equal(over.remainToday, 0);

  // 清理自定义模拟桩
  setAdProvider(null);
});

test('M1-09 T-05: 胜利瞬间安全落盘防掉单 + 每日首享送招贤令 ×1 与防重领', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const reward = store.settleBattle(1, true, 6, 6, 3);

  // 模拟强杀重启读档：第 1 关解锁、3 星评价、基础 1 倍奖励全部保留
  const reloaded = new PlayerStore(repo);
  assert.equal(reloaded.data.maxClearedStage, 1);
  assert.equal(reloaded.data.stage.stars['1'], 3);
  assert.ok(reloaded.resources.get('coin') >= reward.gold);

  // 三星每日首次分享送招贤令 ×1，第二次不重复发奖
  const tokensBefore = reloaded.resources.get('recruit_token');
  const s1 = reloaded.claimDailyShareReward();
  assert.equal(s1.granted, true);
  assert.equal(reloaded.resources.get('recruit_token'), tokensBefore + 1);

  const s2 = reloaded.claimDailyShareReward();
  assert.equal(s2.granted, false);
  assert.equal(reloaded.resources.get('recruit_token'), tokensBefore + 1);
});

test('M1-09 T-06: 智能失败诊断精准命中并最多返回 2 条去重建议', () => {
  const list = diagnoseBattleDefeat({
    teamPower: 500,
    recommendedPower: 2000,
    waveReached: 3,
    totalWaves: 8,
    teamCount: 3,
    ownedHeroCount: 5,
    activeBondCount: 0,
    controlAppliedCount: 1,
    wallLevel: 1,
    canRecruit: true,
  });

  assert.equal(list.length, 2);
  assert.equal(list[0].route, 'formation'); // 补满 5 人最高优先
  assert.equal(list[1].route, 'team');      // 战力低于推荐次优先
});
