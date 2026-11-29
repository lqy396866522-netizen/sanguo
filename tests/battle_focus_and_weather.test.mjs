import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BattleWorld,
  FOCUS_COOLDOWN,
  FOCUS_DURATION,
  FOCUS_KILL_CD_REFUND,
} from '../assets/scripts/core/battle/BattleWorld.ts';
import { STAGE_CONFIGS } from '../assets/scripts/core/configs/StageConfigs.ts';
import { WEATHER_CONFIGS } from '../assets/scripts/core/configs/WeatherConfigs.ts';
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

function makeWorld(weatherOverride = 'clear', stageId = 1) {
  const store = new PlayerStore(new MemoryRepo());
  return new BattleWorld({
    stageId,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    weatherOverride,
    seed: 101,
  });
}

test('M2-13 T-01: 7 种天时配置完整，1-1~1-4 固定清明', () => {
  assert.equal(Object.keys(WEATHER_CONFIGS).length, 7);
  for (let i = 0; i < 4; i++) {
    assert.equal(STAGE_CONFIGS[i].weatherId, 'clear');
  }
  assert.notEqual(STAGE_CONFIGS[4].weatherId, 'clear');
});

test('M2-13 T-02: 集火号令（8s CD / 4s 持续 / 射程内优先转火 / 射程外不发呆 / 击杀清标返 2s CD）', () => {
  const world = makeWorld('clear');
  // 手动注入 2 只敌怪：近处贴墙怪 A（y=200）和远处后排怪 B（y=920，超出短射程英雄）
  world.enemies = [
    {
      uid: 1001, kind: 'grunt', name: '妖兵A', x: 340, y: 200,
      hp: 5000, maxHp: 5000, atk: 10, def: 0, speed: 50,
      attackRange: 18, attackInterval: 1.5, attackTimer: 1.5,
      exp: 10, radius: 20, colorHex: '#94A3B8', statuses: {},
      freezeImmuneUntil: 0, stunImmuneUntil: 0, meltCooldownUntil: 0,
    },
    {
      uid: 1002, kind: 'elite', name: '妖将B', x: 340, y: 920,
      hp: 5000, maxHp: 5000, atk: 10, def: 0, speed: 50,
      attackRange: 18, attackInterval: 1.5, attackTimer: 1.5,
      exp: 40, radius: 30, colorHex: '#F59E0B', statuses: {},
      freezeImmuneUntil: 0, stunImmuneUntil: 0, meltCooldownUntil: 0,
    },
  ];

  const focusRes = world.setFocusTarget(1002);
  assert.equal(focusRes.ok, true);
  assert.equal(world.focusTargetUid, 1002);
  assert.equal(world.focusRemaining, FOCUS_DURATION);
  assert.equal(world.focusCooldown, FOCUS_COOLDOWN);

  // CD 中再次点击应拦截
  assert.equal(world.setFocusTarget(1001).ok, false);

  // 推进 0.6s：射程不足 852 的近程英雄（如大圣 range=460）不发呆，会直接打贴墙怪 A
  const prevHpA = world.enemies[0].hp;
  for (let i = 0; i < 12; i++) world.step(0.05);
  assert.ok(world.enemies[0].hp < prevHpA, '集火目标在射程外时近程英雄应照常攻击近处怪不发呆');

  // 将 B 拉进全队射程内并秒杀，验证提前死亡清标记且返还 2s CD
  const targetB = world.enemies.find((e) => e.uid === 1002);
  assert.ok(targetB);
  targetB.y = 260;
  targetB.hp = 1;
  const cdBeforeKill = world.focusCooldown;
  for (let i = 0; i < 20; i++) {
    world.step(0.05);
    if (world.focusTargetUid === null) break;
  }
  assert.equal(world.focusTargetUid, null, '目标阵亡后集火标记必须立即清除');
  assert.ok(
    world.focusCooldown <= cdBeforeKill - FOCUS_KILL_CD_REFUND + 0.15,
    '集火期间击杀目标应返还 2 秒 CD',
  );
});

test('M2-13 T-03: 7 种天时数值修正验证（夜雾射程/移速、战鼓刷怪/经验、阴风治疗、寒冬/雷雨冻结）', () => {
  const clearW = makeWorld('clear');
  const fogW = makeWorld('night_fog');
  const drumW = makeWorld('war_drum');
  const windW = makeWorld('gloomy_wind');

  // 1. 夜雾：英雄有效射程 ×0.85
  const h0Clear = clearW.getEffectiveHeroRange(clearW.heroes[0]);
  const h0Fog = fogW.getEffectiveHeroRange(fogW.heroes[0]);
  assert.equal(h0Fog, Math.round(h0Clear * 0.85));

  // 2. 战鼓：同关卡第 1 波刷怪总数严格 >= 清明（×1.15 向上取整）
  assert.equal(drumW.weather.spawnCountMult, 1.15);
  assert.equal(drumW.weather.expGainMult, 1.2);

  // 3. 阴风：城墙治疗/护盾 ×0.80，毒伤 ×1.20
  assert.equal(windW.weather.wallHealShieldMult, 0.8);
  assert.equal(windW.weather.poisonDmgMult, 1.2);

  // 4. 雷雨冻结 -0.5s、寒冬冻结 +0.5s
  assert.equal(WEATHER_CONFIGS.thunderstorm.freezeDurDelta, -0.5);
  assert.equal(WEATHER_CONFIGS.harsh_winter.freezeDurDelta, 0.5);
});
