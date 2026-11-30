import assert from 'node:assert/strict';
import test from 'node:test';
import { getLordSkillUpgradeCost, LORD_SKILL_CONFIGS } from '../assets/scripts/core/configs/LordSkillConfigs.ts';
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

test('M3-3.5 T-01: 5大主公技配置完整，外围升级扣费、战力提升与3槽装配/卸下边界', () => {
  assert.equal(LORD_SKILL_CONFIGS.length, 5);

  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const ls = store.getLordSkills();
  assert.equal(ls.equipped.length, 3);

  const cost1 = getLordSkillUpgradeCost(1);
  // 差 1 点铜钱不扣
  store.resources.spend({ coin: store.resources.get('coin') }, 'clear', false);
  store.resources.add({ coin: cost1 - 1 }, 'test', false);
  assert.equal(store.upgradeLordSkill('drum').ok, false);
  assert.equal(store.resources.get('coin'), cost1 - 1);

  // 补齐 1 点铜钱：升级成功且战力提升
  const p0 = store.getTeamPower();
  store.resources.add({ coin: 1 }, 'test', false);
  const upRes = store.upgradeLordSkill('drum');
  assert.equal(upRes.ok, true);
  assert.equal(upRes.newLevel, 2);
  assert.ok(store.getTeamPower() > p0);

  // 装配与卸下（最少保留 1 个）
  assert.equal(store.equipLordSkill('soul_banner').ok, true);
  assert.ok(store.getLordSkills().equipped.includes('soul_banner'));
  assert.equal(store.unequipLordSkill('soul_banner').ok, true);
  assert.equal(store.unequipLordSkill('iron_wall').ok, true);
  assert.equal(store.unequipLordSkill('drum').ok, false); // 只剩 1 个拦截
});

test('M3-3.5 T-02: 战斗内军令恢复(0~100)、冷却拦截与 5 大主公技实战效果', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const world = new BattleWorld({
    stageId: 1,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    lordSkills: {
      equipped: ['drum', 'iron_wall', 'thunder'],
      levels: { drum: 3, focus_boost: 2, iron_wall: 2, thunder: 2, soul_banner: 2 },
    },
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    seed: 99,
  });

  // 初始军令 30：坚壁需要 40 → 拦截
  assert.equal(world.command, 30);
  assert.equal(world.castLordSkill('iron_wall').ok, false);

  // 推进 4 秒（+12 军令 → 42）并让场上刷出敌怪
  for (let i = 0; i < 80; i++) world.step(0.05);
  assert.ok(world.command >= 40);

  // 释放坚壁：城墙护盾增加
  world.wallHp = 1500;
  const wallRes = world.castLordSkill('iron_wall');
  assert.equal(wallRes.ok, true);
  assert.ok(world.wallShield > 0);
  assert.ok(world.wallHp > 1500);
  // 冷却中再次释放拦截
  assert.equal(world.castLordSkill('iron_wall').ok, false);

  // 补充军令验证天雷与招魂战旗
  world.command = 100;
  const thunderRes = world.castLordSkill('thunder');
  assert.equal(thunderRes.ok, true);

  // 切换测试 focus_boost 与 soul_banner
  const world2 = new BattleWorld({
    stageId: 1,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    lordSkills: {
      equipped: ['focus_boost', 'soul_banner'],
      levels: { drum: 1, focus_boost: 1, iron_wall: 1, thunder: 1, soul_banner: 1 },
    },
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    seed: 100,
  });
  for (let i = 0; i < 60; i++) world2.step(0.05);
  world2.command = 100;
  assert.equal(world2.castLordSkill('focus_boost').ok, true);
  assert.ok(world2.focusTargetUid !== null);
  const ultBefore = world2.heroes[0].ultTimer;
  assert.equal(world2.castLordSkill('soul_banner').ok, true);
  assert.ok(world2.heroes[0].ultTimer < ultBefore);
});
