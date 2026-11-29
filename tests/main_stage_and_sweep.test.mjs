import assert from 'node:assert/strict';
import test from 'node:test';
import { getStageConfig, STAGE_CONFIGS } from '../assets/scripts/core/configs/StageConfigs.ts';
import {
  getChapterProgress,
  getCurrentGuideTask,
  REPEAT_FULL_CLEAR_DAILY_LIMIT,
  SWEEP_DAILY_LIMIT,
} from '../assets/scripts/core/meta/StageManager.ts';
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

test('M1-08: 首通元宝口径（普通关 150 / Boss 关 200）与天时/敌人标签配置', () => {
  assert.equal(STAGE_CONFIGS.length, 50);
  for (const cfg of STAGE_CONFIGS) {
    if (cfg.id % 5 === 0) {
      assert.equal(cfg.rewardGem, 200, `Boss 关 ${cfg.id} 首通元宝应为 200`);
    } else {
      assert.equal(cfg.rewardGem, 150, `普通关 ${cfg.id} 首通元宝应为 150`);
    }
    assert.ok(cfg.weatherName && cfg.weatherDesc, `关卡 ${cfg.id} 应配置天时`);
    assert.ok(Array.isArray(cfg.enemyTags) && cfg.enemyTags.length > 0, `关卡 ${cfg.id} 应配置敌人标签`);
  }
});

test('M1-08: 章节 4 进度节点与章节宝箱（4 关拦截 / 5 关领取 / 防重领）', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);

  // 通关 1-1 ~ 1-4
  for (let s = 1; s <= 4; s++) {
    store.settleBattle(s, true, 6, 6, 3);
  }
  const prog4 = getChapterProgress(store.data, 1);
  assert.equal(prog4.clearedCount, 4);
  assert.equal(prog4.chestCanClaim, false);
  assert.equal(prog4.nodes.every((n) => n.cleared), true);

  const failClaim = store.claimChapterChest(1);
  assert.equal(failClaim.ok, false);

  // 通关 1-5 后可领
  store.settleBattle(5, true, 8, 8, 3);
  const gemBefore = store.resources.get('gem');
  const tokenBefore = store.resources.get('recruit_token');
  const tierBefore = store.resources.get('tier_token');
  const facBefore = store.resources.get('faction_soul_immortal');

  const okClaim = store.claimChapterChest(1);
  assert.equal(okClaim.ok, true);
  assert.equal(store.resources.get('gem'), gemBefore + 200);
  assert.equal(store.resources.get('recruit_token'), tokenBefore + 3);
  assert.equal(store.resources.get('tier_token'), tierBefore + 15);
  assert.equal(store.resources.get('faction_soul_immortal'), facBefore + 5);

  // 重复领取被严格拦截
  const dupClaim = store.claimChapterChest(1);
  assert.equal(dupClaim.ok, false);
});

test('M1-08: 战前 3 步防呆检查（空阵容 / 未满 5 人 / 战力低于 70% / 达标放行）', () => {
  const store = new PlayerStore(new MemoryRepo());

  // 1. 空阵容拦截
  store.data.team = [];
  const resEmpty = store.checkPreBattle(1);
  assert.equal(resEmpty.ok, false);
  assert.equal(resEmpty.warningKind, 'empty');

  // 2. 拥有多于上阵且 < 5 人时触发未满员提醒
  const owned = Object.keys(store.data.heroes);
  assert.ok(owned.length >= 2);
  store.data.team = [owned[0]];
  const resNotFull = store.checkPreBattle(1);
  assert.equal(resNotFull.ok, false);
  assert.equal(resNotFull.warningKind, 'not_full');

  // 3. 满员（或无闲置）但战力 < 推荐 70% 触发战力偏低提示
  store.autoFillBestTeam();
  const resLowPower = store.checkPreBattle(20);
  assert.equal(resLowPower.ok, false);
  assert.equal(resLowPower.warningKind, 'low_power');

  // 4. 战力达标第 1 关直接放行
  for (const id of store.data.team) {
    store.data.heroes[id].level = 15;
  }
  const resOk = store.checkPreBattle(1);
  assert.equal(resOk.ok, true);
});

test('M1-08: 三星扫荡（2星拦截 / 差1令拦截 / 单次与10连汇总 / 每日50次上限）', () => {
  const store = new PlayerStore(new MemoryRepo());

  // 2 星通关不允许扫荡
  store.settleBattle(1, true, 6, 6, 2);
  const fail2Star = store.sweepStage(1, 1);
  assert.equal(fail2Star.ok, false);

  // 提升至 3 星通关
  store.recordStageStars(1, 3);
  store.data.resources.sweep_token = 0;
  const failNoToken = store.sweepStage(1, 1);
  assert.equal(failNoToken.ok, false);
  assert.equal(failNoToken.missingId, 'sweep_token');
  assert.equal(store.resources.get('sweep_token'), 0);

  // 刚好 1 令扫荡 1 次
  store.resources.add({ sweep_token: 1 }, 'test', false);
  const coinBefore = store.resources.get('coin');
  const foodBefore = store.resources.get('food');
  const cfg1 = getStageConfig(1);
  const ok1 = store.sweepStage(1, 1);
  assert.equal(ok1.ok, true);
  assert.equal(ok1.times, 1);
  assert.equal(store.resources.get('sweep_token'), 0);
  assert.equal(store.resources.get('coin'), coinBefore + cfg1.rewardGold);
  assert.equal(store.resources.get('food'), foodBefore + cfg1.rewardExpPill);

  // 10 连汇总扫荡
  store.resources.add({ sweep_token: 60 }, 'test', false);
  const ok10 = store.sweepStage(1, 10);
  assert.equal(ok10.ok, true);
  assert.equal(ok10.times, 10);
  assert.equal(store.data.stage.sweepUsedToday, 11);

  // 逼近每日 50 次上限：剩余 39 次，请求 40 次应拦截，请求 39 次成功，之后第 51 次拦截
  const failOverLimit = store.sweepStage(1, 40);
  assert.equal(failOverLimit.ok, false);
  const okExactLimit = store.sweepStage(1, SWEEP_DAILY_LIMIT - 11);
  assert.equal(okExactLimit.ok, true);
  assert.equal(store.data.stage.sweepUsedToday, SWEEP_DAILY_LIMIT);
  const failAfterLimit = store.sweepStage(1, 1);
  assert.equal(failAfterLimit.ok, false);
});

test('M1-08: 线性引导任务推进、改名扣费边界与兑换码防重领', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);

  // 引导任务 1（通关 1-1）未完成拒绝领取
  const t0 = getCurrentGuideTask(store.data);
  assert.equal(t0.index, 0);
  assert.equal(t0.completed, false);
  assert.equal(store.claimGuideTask().ok, false);

  // 通关 1-1 后领取并推进到索引 1，重启读档不回退
  store.settleBattle(1, true, 6, 6, 3);
  const claimRes = store.claimGuideTask();
  assert.equal(claimRes.ok, true);
  const reloaded = new PlayerStore(repo);
  assert.equal(getCurrentGuideTask(reloaded.data).index, 1);

  // 改名：首次免费 -> 第二次 199 元宝拦截 -> 200 元宝成功
  const rename1 = reloaded.renamePlayer('卧龙主公');
  assert.equal(rename1.ok, true);
  assert.equal(rename1.costGem, 0);
  assert.equal(reloaded.data.profile.name, '卧龙主公');

  reloaded.data.gem = 199;
  reloaded.data.resources.gem = 199;
  const renameFail = reloaded.renamePlayer('无双城主');
  assert.equal(renameFail.ok, false);
  assert.equal(reloaded.data.profile.name, '卧龙主公');
  assert.equal(reloaded.resources.get('gem'), 199);

  reloaded.resources.add({ gem: 1 }, 'test', false);
  const rename2 = reloaded.renamePlayer('无双城主');
  assert.equal(rename2.ok, true);
  assert.equal(rename2.costGem, 200);
  assert.equal(reloaded.data.profile.name, '无双城主');
  assert.equal(reloaded.resources.get('gem'), 0);

  // 兑换码大小写不敏感 + 防重领
  const codeOk = reloaded.redeemGiftCode('sgvip666');
  assert.equal(codeOk.ok, true);
  const codeDup = reloaded.redeemGiftCode('SGVIP666');
  assert.equal(codeDup.ok, false);
});

test('M1-08: 重复挑战旧关超过每日 20 次触发防通胀衰减', () => {
  const store = new PlayerStore(new MemoryRepo());
  // 首通第 1 关
  store.settleBattle(1, true, 6, 6, 3);
  // 连续重复挑战 20 次均全额
  for (let i = 0; i < REPEAT_FULL_CLEAR_DAILY_LIMIT; i++) {
    const r = store.settleBattle(1, true, 6, 6, 3);
    assert.equal(r.diminished, false);
  }
  // 第 21 次触发衰减
  const r21 = store.settleBattle(1, true, 6, 6, 3);
  assert.equal(r21.diminished, true);
  assert.equal(r21.stone, 0);
});
