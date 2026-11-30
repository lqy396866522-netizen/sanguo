import assert from 'node:assert/strict';
import test from 'node:test';
import { HERO_MASTER_CONFIGS } from '../assets/scripts/core/configs/HeroMasterConfigs.ts';
import { BattleWorld } from '../assets/scripts/core/battle/BattleWorld.ts';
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

test('M3-3.3 T-01: 三线配置完整（各8阶），总等级/总星级/总进阶统计与跨阶领奖防重', () => {
  assert.equal(HERO_MASTER_CONFIGS.level.length, 8);
  assert.equal(HERO_MASTER_CONFIGS.stars.length, 8);
  assert.equal(HERO_MASTER_CONFIGS.tier.length, 8);

  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const power0 = store.getTeamPower();
  const wall0 = store.getWallStats().maxHp;

  // 拉高全队 5 人到 Lv.15（总等级 75 >= 60 → 2 阶）、3 星（总星级 15 >= 12 → 2 阶）、2 阶（总进阶 10 >= 10 → 3 阶）
  for (const hid of store.data.team) {
    store.data.heroes[hid].level = 15;
    store.data.heroes[hid].stars = 3;
    store.data.heroes[hid].tier = 2;
  }

  const m = store.getHeroMasterSummary();
  assert.equal(m.tracks.level.currentValue, 75);
  assert.equal(m.tracks.level.achievedStage, 2);
  assert.deepEqual(m.tracks.level.claimableStages, [1, 2]);

  assert.equal(m.tracks.stars.currentValue, 15);
  assert.equal(m.tracks.stars.achievedStage, 2);

  assert.equal(m.tracks.tier.currentValue, 10);
  assert.equal(m.tracks.tier.achievedStage, 3);

  assert.ok(m.totalAtkPct >= 0.04);
  assert.ok(m.totalCritRate >= 0.02);
  assert.ok(m.totalCritDmg >= 0.06);
  assert.ok(m.totalWallHpPct >= 0.09);

  // 战力与城墙血量应已生效
  assert.ok(store.getTeamPower() > power0);
  assert.ok(store.getWallStats().maxHp > wall0);

  // 跨阶一次性领取等级大师 1+2 阶（30 + 40 = 70 元宝）
  const gem0 = store.resources.get('gem');
  const lvRes = store.claimHeroMasterTrack('level');
  assert.equal(lvRes.ok, true);
  assert.equal(store.resources.get('gem'), gem0 + 70);
  assert.equal(store.claimHeroMasterTrack('level').ok, false);
});

test('M3-3.3 T-02: BattleWorld 接入大师三线攻击/暴击/暴伤加成实战生效', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const w0 = new BattleWorld({
    stageId: 1,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
  });

  const wMaster = new BattleWorld({
    stageId: 1,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    masterBonus: { atkPct: 0.16, critRate: 0.08, critDmg: 0.24 },
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
  });

  assert.ok(wMaster.heroes[0].baseAtk > w0.heroes[0].baseAtk);
  assert.ok(wMaster.heroes[0].critRate > w0.heroes[0].critRate);
  assert.ok(wMaster.heroes[0].critDmg > w0.heroes[0].critDmg);
});

test('M3-3.3 T-03: tab.hero.master 红点与一键领取联动', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const { system, dispose } = createP0RedDotSystem(store);

  for (const hid of store.data.team) {
    store.data.heroes[hid].level = 6; // 5 * 6 = 30，触发等级大师 1 阶
  }
  system.recalcAll();
  assert.equal(system.getCount('tab.hero.master'), 1);

  const allRes = store.claimAllHeroMasterRewards();
  assert.equal(allRes.ok, true);
  assert.ok(allRes.totalGem >= 30);
  system.recalcAll();
  assert.equal(system.getCount('tab.hero.master'), 0);

  dispose();
});
