import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BattleWorld,
  BOSS_ENRAGE_HP_RATIO,
} from '../assets/scripts/core/battle/BattleWorld.ts';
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

test('M2-14 T-01: 相同随机种子下 x1 与 x3 子步长战斗结果严格一致（无漂移）', () => {
  const store = new PlayerStore(new MemoryRepo());
  const initOpts = {
    stageId: 1,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    seed: 123456,
  };

  const w1 = new BattleWorld(initOpts);
  const w3 = new BattleWorld(initOpts);

  // w1 按 0.05s 步进 200 次（总 10s）；w3 按 0.15s（3倍速大帧）步进 66 次 + 0.10s（总 10s）
  for (let i = 0; i < 200; i++) {
    w1.step(0.05);
    if (w1.status === 'choosing_trait') w1.chooseTrait(w1.pendingOffers[0].trait.id);
  }
  for (let i = 0; i < 66; i++) {
    w3.step(0.15);
    if (w3.status === 'choosing_trait') w3.chooseTrait(w3.pendingOffers[0].trait.id);
  }
  w3.step(0.10);
  if (w3.status === 'choosing_trait') w3.chooseTrait(w3.pendingOffers[0].trait.id);

  assert.equal(w1.killCount, w3.killCount);
  assert.equal(w1.wallHp, w3.wallHp);
  const dmg1 = w1.getDpsLeaderboard().reduce((s, x) => s + x.damage, 0);
  const dmg3 = w3.getDpsLeaderboard().reduce((s, x) => s + x.damage, 0);
  assert.equal(dmg1, dmg3);
});

test('M2-14 T-02: 3 倍速解锁条件（通关 1-5 或 VIP1）与词条折叠状态持久化', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);

  // 初始未过 1-5 且 VIP0：切 3/6 倍速自动钳制为 x2
  assert.equal(store.isSpeed3Unlocked(), false);
  assert.equal(store.setBattleSpeed(3), 2);
  assert.equal(store.setBattleSpeed(6), 2);
  assert.equal(store.data.settings.speed, 2);

  // 通关 1-5 后解锁 x3/x6 并持久化
  store.data.maxClearedStage = 5;
  assert.equal(store.isSpeed3Unlocked(), true);
  assert.equal(store.setBattleSpeed(3), 3);
  assert.equal(store.setBattleSpeed(6), 6);

  // 词条折叠持久化
  assert.equal(store.toggleCollapsePerkPanel(), true);
  store.flush();

  const reloaded = new PlayerStore(repo);
  assert.equal(reloaded.data.settings.speed, 6);
  assert.equal(reloaded.data.settings.collapsePerkPanel, true);
});

test('M2-14 T-03: 详细战报统计（击杀/大招/控制/治疗护盾）与 Boss ≤30% 狂暴血条判定', () => {
  const store = new PlayerStore(new MemoryRepo());
  // 确保上阵含太阴（控制）与华佗（治疗护盾）
  store.data.heroes['taiyin'] = { id: 'taiyin', level: 10, tier: 0, stars: 1, shards: 0 };
  store.data.heroes['huatuo'] = { id: 'huatuo', level: 10, tier: 0, stars: 1, shards: 0 };
  store.setLineupSlots(['wukong', 'taiyin', 'huatuo']);

  const world = new BattleWorld({
    stageId: 5,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    wallMaxHp: 5000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    seed: 888,
  });

  // 跑 15 秒积累伤害、控制与治疗护盾贡献
  for (let i = 0; i < 300; i++) {
    world.step(0.05);
    if (world.status === 'choosing_trait') world.chooseTrait(world.pendingOffers[0].trait.id);
    if (world.status !== 'running') break;
  }
  const stats = world.getDpsLeaderboard();
  const taiyin = stats.find((s) => s.heroId === 'taiyin');
  const huatuo = stats.find((s) => s.heroId === 'huatuo');
  assert.ok(taiyin && taiyin.controlTriggers > 0, '太阴控制次数应 > 0');
  assert.ok(huatuo && huatuo.healOrShield > 0, '华佗治疗/护盾贡献应 > 0');

  // 注入 Boss 验证血条与 30% 狂暴切换
  world.enemies.push({
    uid: 9999, kind: 'boss', name: '灭世妖王', x: 340, y: 600,
    hp: 1000, maxHp: 1000, atk: 50, def: 10, speed: 40,
    attackRange: 30, attackInterval: 1.5, attackTimer: 1.5,
    exp: 120, radius: 48, colorHex: '#EF4444', statuses: {},
    freezeImmuneUntil: 0, stunImmuneUntil: 0, meltCooldownUntil: 0,
  });
  const bFull = world.getActiveBoss();
  assert.ok(bFull && bFull.enraged === false);

  world.enemies[world.enemies.length - 1].hp = Math.floor(1000 * BOSS_ENRAGE_HP_RATIO);
  const bLow = world.getActiveBoss();
  assert.ok(bLow && bLow.enraged === true, 'Boss 血量 ≤30% 应进入狂暴态');
});
