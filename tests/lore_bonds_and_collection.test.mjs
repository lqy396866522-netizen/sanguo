import assert from 'node:assert/strict';
import test from 'node:test';
import { LORE_BOND_CONFIGS } from '../assets/scripts/core/configs/LoreBondConfigs.ts';
import { BattleWorld } from '../assets/scripts/core/battle/BattleWorld.ts';
import { evaluateLoreBonds, evaluateTeamBonds } from '../assets/scripts/core/meta/BondSystem.ts';
import { calcHeroAtk } from '../assets/scripts/core/meta/GrowthSystem.ts';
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

test('M3-3.1 T-01: 6套典故羁绊配置完整，2人/3人激活与多套混搭叠加正确', () => {
  assert.equal(LORE_BOND_CONFIGS.length, 6);

  // 上阵：wukong + erlangshen + nezha（大闹天宫 3人满档）+ daji（同时触发封神三杰 3人）+ mulan
  const summary = evaluateLoreBonds(['wukong', 'erlangshen', 'nezha', 'daji', 'mulan'], {});
  const havoc = summary.activations.find((a) => a.id === 'lore_havoc_heaven');
  const fengshen = summary.activations.find((a) => a.id === 'lore_fengshen');

  assert.equal(havoc?.tier, 3);
  assert.equal(fengshen?.tier, 3);
  assert.equal(summary.activeList.length, 2);
  assert.ok(Math.abs(summary.critRate - 0.08) < 1e-6);
  assert.ok(Math.abs(summary.finalDmgPct - 0.1) < 1e-6);
  assert.ok(Math.abs(summary.skillDmgPct - 0.1) < 1e-6);
  assert.ok(Math.abs(summary.skillCdReduce - 0.1) < 1e-6);

  // 仅上阵 2 人验证 tier 2
  const summary2 = evaluateLoreBonds(['xiangyu', 'guanyu'], {});
  assert.equal(summary2.activations.find((a) => a.id === 'lore_gods_of_war')?.tier, 2);
  assert.ok(Math.abs(summary2.teamAtkPct - 0.08) < 1e-6);
});

test('M3-3.1 T-02: 永久收藏3阶判定、跨阶一次性领元宝、防重复领取与城墙/战力增益', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const baseWall = store.getWallStats().maxHp;
  const basePower = store.getTeamPower();

  // 凑齐智囊团 3 人且总星级 = 9 星（3+3+3）
  const heroes = store.data.heroes;
  heroes.zhuge = { id: 'zhuge', level: 1, tier: 0, stars: 3, shards: 0, skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 }, skillPointTarget: 'ult', isNew: false };
  heroes.huatuo = { id: 'huatuo', level: 1, tier: 0, stars: 3, shards: 0, skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 }, skillPointTarget: 'ult', isNew: false };
  heroes.libai = { id: 'libai', level: 1, tier: 0, stars: 3, shards: 0, skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 }, skillPointTarget: 'ult', isNew: false };

  const lore = store.getLoreBondSummary();
  const stratCol = lore.collections.find((c) => c.id === 'lore_strategists');
  assert.equal(stratCol?.achievedTier, 3);
  assert.equal(stratCol?.claimableGem, 300); // 50 + 100 + 150
  assert.ok(lore.collectionAtkPct >= 0.08);
  assert.ok(lore.collectionWallHpPct >= 0.08);
  assert.ok(store.getWallStats().maxHp > baseWall);
  assert.ok(store.getTeamPower() > basePower);
  assert.equal(store.getPowerBreakdown().totalPower, store.getTeamPower());

  const gemBefore = store.resources.get('gem');
  const claimRes = store.claimLoreCollectionReward('lore_strategists');
  assert.equal(claimRes.ok, true);
  assert.equal(claimRes.rewardGem, 300);
  assert.equal(store.resources.get('gem'), gemBefore + 300);

  // 防重复领取
  const dupRes = store.claimLoreCollectionReward('lore_strategists');
  assert.equal(dupRes.ok, false);
});

test('M3-3.1 T-03: tab.hero.lore_bond 红点与一键领取联动', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const { system, dispose } = createP0RedDotSystem(store);

  // 为战神三杰放入 2 人触发 1 阶（50 元宝）
  store.data.heroes.xiangyu = { id: 'xiangyu', level: 1, tier: 0, stars: 1, shards: 0, skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 }, skillPointTarget: 'ult', isNew: false };
  store.data.heroes.guanyu = { id: 'guanyu', level: 1, tier: 0, stars: 1, shards: 0, skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 }, skillPointTarget: 'ult', isNew: false };
  system.recalcAll();

  assert.equal(system.getCount('tab.hero.lore_bond'), 1);

  const allRes = store.claimAllLoreCollectionRewards();
  assert.equal(allRes.ok, true);
  assert.ok(allRes.totalGem >= 50);
  system.recalcAll();
  assert.equal(system.getCount('tab.hero.lore_bond'), 0);

  dispose();
});

test('M3-3.1 T-04: BattleWorld 接入典故羁绊与收藏加成后攻击/暴击/回血实战生效', () => {
  const saves = [
    { id: 'wuzetian', level: 10, tier: 0, stars: 3, shards: 0, skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 }, skillPointTarget: 'ult', isNew: false },
    { id: 'mulan', level: 10, tier: 0, stars: 3, shards: 0, skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 }, skillPointTarget: 'ult', isNew: false },
    { id: 'taiyin', level: 10, tier: 0, stars: 3, shards: 0, skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 }, skillPointTarget: 'ult', isNew: false },
  ];
  const owned = Object.fromEntries(saves.map((s) => [s.id, s]));
  const teamIds = saves.map((s) => s.id);
  const lore = evaluateLoreBonds(teamIds, owned, {});
  const bonds = evaluateTeamBonds(teamIds);

  const worldNoLore = new BattleWorld({
    stageId: 1,
    teamSaves: saves,
    bonds,
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    seed: 123,
  });

  const worldWithLore = new BattleWorld({
    stageId: 1,
    teamSaves: saves,
    bonds,
    loreBonds: lore,
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    seed: 123,
  });

  assert.ok(worldWithLore.heroes[0].baseAtk > worldNoLore.heroes[0].baseAtk);

  // 扣减城墙血量，推进直到释放大招触发巾帼风华 3% 回血
  worldWithLore.wallHp = 1000;
  for (let i = 0; i < 400; i++) {
    worldWithLore.step(0.05);
    if (worldWithLore.wallHp > 1000) break;
  }
  assert.ok(worldWithLore.wallHp > 1000, '巾帼风华 3 人大招应回复城墙血量');
});
