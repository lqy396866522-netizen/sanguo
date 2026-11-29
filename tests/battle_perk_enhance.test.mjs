import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BattleWorld,
  MAX_BATTLE_LEVEL,
  nextBattleLevelExp,
} from '../assets/scripts/core/battle/BattleWorld.ts';
import {
  ALL_TRAIT_CONFIGS,
  BOND_TRAIT_CONFIGS,
  WALL_TRAIT_CONFIGS,
} from '../assets/scripts/core/configs/TraitConfigs.ts';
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

test('M2-12 T-01: v2 经验曲线 20+5.5*L、Lv.16 封顶与 6 色词条池完整性', () => {
  assert.equal(nextBattleLevelExp(1), 26);
  assert.equal(nextBattleLevelExp(3), 37);
  assert.equal(MAX_BATTLE_LEVEL, 16);
  assert.equal(WALL_TRAIT_CONFIGS.length, 4);
  assert.equal(BOND_TRAIT_CONFIGS.length, 4);
  assert.equal(ALL_TRAIT_CONFIGS.length, 61);
});

test('M2-12 T-02: 连续 500 次三选一抽样均满足硬约束（至少 1 英雄卡 / 无同英雄同色重复 / 满级移出 / 未激活羁绊不进池）', () => {
  const store = new PlayerStore(new MemoryRepo());
  const world = new BattleWorld({
    stageId: 1,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    seed: 2026,
  });

  // 预设一张已满 3 级词条，校验不会再被抽中
  world.selectedTraits['g_wukong'] = 3;
  const activeFactions = new Set(world.bonds.activations.map((a) => a.faction));
  const teamHeroIds = new Set(world.heroes.map((h) => h.config.id));

  for (let i = 0; i < 500; i++) {
    const offers = world.rollTraitOffers();
    assert.equal(offers.length, 3);
    assert.ok(
      offers.some((o) => o.trait.heroId && teamHeroIds.has(o.trait.heroId)),
      '每次三选一必须至少包含 1 张当前上阵英雄卡',
    );
    const ids = new Set(offers.map((o) => o.trait.id));
    assert.equal(ids.size, 3, '3 张词条 ID 不可重复');

    const heroColorSet = new Set();
    for (const o of offers) {
      assert.notEqual(o.trait.id, 'g_wukong', '满级词条不得再次进池');
      if (o.trait.requiredFaction) {
        assert.ok(activeFactions.has(o.trait.requiredFaction), '未激活阵营羁绊的紫卡不得进池');
      }
      if (o.trait.heroId) {
        const key = `${o.trait.heroId}:${o.trait.color}`;
        assert.equal(heroColorSet.has(key), false, '同英雄同色词条不可同时出现 2 张');
        heroColorSet.add(key);
      }
    }
  }
});

test('M2-12 T-03: 锁卡重抽保留原位不重复 + 刷新次数（1 免费 + 2 广告）严格限次', () => {
  const store = new PlayerStore(new MemoryRepo());
  const world = new BattleWorld({
    stageId: 2,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    seed: 99,
  });

  // 强制触发一次升级进入 choosing_trait
  world.pendingOffers = world.rollTraitOffers();
  world.status = 'choosing_trait';
  const lockedCardId = world.pendingOffers[1].trait.id;

  // 锁定第 2 张（index=1）并执行免费刷新
  const rFree = world.refreshPendingOffers(1, 'free');
  assert.equal(rFree.ok, true);
  assert.equal(world.perkFreeRefreshLeft, 0);
  assert.equal(rFree.offers[1].trait.id, lockedCardId, '被锁定卡片必须原位保留');
  assert.equal(new Set(rFree.offers.map((o) => o.trait.id)).size, 3, '刷新后 3 张卡互不重复');

  // 免费次数用完再调免费刷新应拦截
  assert.equal(world.refreshPendingOffers(1, 'free').ok, false);

  // 广告刷新 2 次成功，第 3 次拦截
  assert.equal(world.refreshPendingOffers(1, 'ad').ok, true);
  assert.equal(world.refreshPendingOffers(1, 'ad').ok, true);
  assert.equal(world.perkAdRefreshLeft, 0);
  assert.equal(world.refreshPendingOffers(1, 'ad').ok, false);
});

test('M2-12 T-04: 【全都要】每局限 1 次且 3 张全部生效，二次调用拦截', () => {
  const store = new PlayerStore(new MemoryRepo());
  const world = new BattleWorld({
    stageId: 1,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    seed: 77,
  });

  world.pendingOffers = world.rollTraitOffers();
  world.status = 'choosing_trait';
  const expectedIds = world.pendingOffers.map((o) => o.trait.id);

  const res = world.takeAllPendingTraits();
  assert.equal(res.ok, true);
  assert.equal(res.gainedIds.length, 3);
  assert.equal(world.perkTakeAllUsed, true);
  assert.equal(world.status, 'running');
  for (const id of expectedIds) {
    assert.equal(world.getTraitLevel(id), 1);
  }

  // 下次升级再次调用【全都要】应严格拦截
  world.pendingOffers = world.rollTraitOffers();
  world.status = 'choosing_trait';
  assert.equal(world.takeAllPendingTraits().ok, false);
});

test('M2-12 T-05: 自动分项设置（仅开自动大招、关自动词条）持久化重启不丢失', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  store.setBattleAutoConfig(false, true);

  const reloaded = new PlayerStore(repo);
  assert.equal(reloaded.data.settings.autoPerk, false);
  assert.equal(reloaded.data.settings.autoUlt, true);
});
