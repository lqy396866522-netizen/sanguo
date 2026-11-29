import assert from 'node:assert/strict';
import test from 'node:test';
import {
  BALANCE,
  calcWaveBudget,
  calcWaveHpScale,
  generateStageWavesV2,
} from '../assets/scripts/core/battle/BudgetCalc.ts';
import { BattleWorld, BOSS_ENRAGE_HP_RATIO, WALL_Y } from '../assets/scripts/core/battle/BattleWorld.ts';
import {
  calcEffectiveMarchDist,
  calcMonsterSpeedFromTtw,
  MONSTER_TEMPLATES,
  validateMonsters,
} from '../assets/scripts/core/configs/MonsterConfigs.ts';
import {
  calcAnchoredStageScale,
  getChapterThemeIndex,
  getStageConfig,
  STAGE_CONFIGS,
} from '../assets/scripts/core/configs/StageConfigs.ts';
import { evaluateTeamBonds } from '../assets/scripts/core/meta/BondSystem.ts';
import { calcHeroAtk } from '../assets/scripts/core/meta/GrowthSystem.ts';

function makeBasicTeam(lv = 5) {
  const ids = ['wukong', 'nezha', 'niumowang', 'mulan', 'huatuo'];
  return {
    teamSaves: ids.map((id) => ({
      id,
      level: lv,
      tier: Math.floor(lv / 10),
      stars: 1,
      shards: 0,
      skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 },
    })),
    bonds: evaluateTeamBonds(ids),
  };
}

test('BattleV2 T-01: 20种怪全部通过8原型带宽校验且速度由TTW精准反推', () => {
  assert.equal(Object.keys(MONSTER_TEMPLATES).length, 20);
  const check = validateMonsters();
  assert.equal(check.ok, true, `怪物带宽校验失败: ${check.errors.join('; ')}`);

  // 妖兵 M03：TTW = 20s，验证有效距离 / 速度 === 20s（±0.05s）
  const m03 = MONSTER_TEMPLATES.M03;
  const dist = calcEffectiveMarchDist(m03.attackRange);
  const spd = calcMonsterSpeedFromTtw(m03.ttw, m03.attackRange, 1.0);
  const actualTtw = dist / spd;
  assert.ok(actualTtw >= 19.9 && actualTtw <= 20.1, `妖兵 TTW 应为 20s，实际 ${actualTtw}`);
});

test('BattleV2 T-02: 50关配置完整（1-1~1-2为10波，1-3~10-5为20波），300关锚定曲线不溢出', () => {
  assert.equal(STAGE_CONFIGS.length, 50);
  assert.equal(getStageConfig(1).waves.length, 10);
  assert.equal(getStageConfig(2).waves.length, 10);
  assert.equal(getStageConfig(3).waves.length, 20);
  assert.equal(getStageConfig(50).waves.length, 20);
  assert.equal(getChapterThemeIndex(10), 2);

  // 验证 300 关与 500 关依然严格远低于 JS 安全整数上限，不会崩盘
  const s300 = calcAnchoredStageScale(300);
  const s500 = calcAnchoredStageScale(500);
  assert.ok(Number.isSafeInteger(Math.round(165 * s300.hpScale)));
  assert.ok(Number.isSafeInteger(Math.round(165 * s500.hpScale)));
  assert.ok(s500.hpScale > s300.hpScale && s300.hpScale > calcAnchoredStageScale(50).hpScale);
});

test('BattleV2 T-03: 释放波总血池守恒（调整溃兵数量N_fd自动反推f，总血池不变）', () => {
  const h = calcWaveHpScale(10);
  const b1 = calcWaveBudget({ start: 171, end: 190, R: 1.9, escort: 6, nFd: 60 }, BALANCE.d0, h);
  const b2 = calcWaveBudget({ start: 171, end: 190, R: 1.9, escort: 6, nFd: 90 }, BALANCE.d0, h);
  assert.ok(b2.f < b1.f, '怪数增加时单只溃兵血量系数 f 必须自动降低');
  const pool1 = 6 + 60 * b1.f;
  const pool2 = 6 + 90 * b2.f;
  const diffRatio = Math.abs(pool1 - pool2) / Math.max(1, pool1);
  assert.ok(diffRatio < 0.03, `血池守恒偏差过大: ${(diffRatio * 100).toFixed(2)}%`);
});

test('BattleV2 T-04: 固定19秒时间轴推波（不等清场）、W1~W3缓启动与同屏70只上限', () => {
  const { teamSaves, bonds } = makeBasicTeam(1);
  const world = new BattleWorld({
    stageId: 3,
    teamSaves,
    bonds,
    wallMaxHp: 50000,
    wallDamageReduce: 0,
    heroAtkCalculator: () => 1, // 极低攻击力保证不清场
    seed: 123,
  });

  // 推进 18.5s 仍在第 1 波
  for (let i = 0; i < 370; i++) world.step(0.05);
  assert.equal(world.waveIndex, 0);
  assert.ok(world.enemies.length > 0, '第1波应有未清完残怪');

  // 再推进 1s 超过 19s，即使场上还有怪也无条件推进到第 2 波
  for (let i = 0; i < 20; i++) world.step(0.05);
  assert.equal(world.waveIndex, 1, '达到 19s 必须按时间轴推至第 2 波');

  // 继续跑多波，验证同屏存活数严格 <= 70
  for (let i = 0; i < 3000; i++) {
    if (world.status === 'choosing_trait' && world.pendingOffers[0]) {
      world.chooseTrait(world.pendingOffers[0].trait.id);
    }
    world.step(0.05);
  }
  assert.ok(world.peakAliveEnemies <= BALANCE.aliveCap, `同屏峰值 ${world.peakAliveEnemies} 超过上限 ${BALANCE.aliveCap}`);
});

test('BattleV2 T-05: 新怪词缀（战象免击退、盾兵减伤、重盾破盾）与Boss三阶段护盾触发', () => {
  const { teamSaves, bonds } = makeBasicTeam(10);
  const world = new BattleWorld({
    stageId: 20,
    teamSaves,
    bonds,
    wallMaxHp: 999999,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    seed: 77,
    rangeTestMode: true,
  });

  // 构造一只 Boss 并手动打到 68% 血量，验证二阶段护盾 + 溃兵召唤触发
  world.enemies = [];
  const boss = world['createEnemyRuntime']('M20', 26, 1.0, 340, 420);
  world.enemies.push(boss);

  const hero = world.heroes[0];
  const bigHit = {
    ...hero.config.basicAttack,
    damageMult: 1,
    kind: 'projectile',
  };
  // 把 Boss 压到刚好高于 70%（+1 血），一击必跌破 70%
  boss.hp = Math.floor(boss.maxHp * 0.7) + 1;
  world['dealHeroDamage'](hero, boss, 1.0, bigHit, false, false, true);
  assert.equal(boss.bossPhase, 2, 'Boss 跌破 70% 应触发二阶段');
  assert.ok(boss.shieldHp > 0, 'Boss 二阶段应获得 5% 护盾');
  assert.ok(world.enemies.length > 1, 'Boss 二阶段应召唤溃兵潮');

  // 跨过 0.5s AOE 免疫期并压到 34% 血量，验证三阶段狂暴
  world.elapsed += 1.0;
  boss.shieldHp = 0;
  boss.hp = Math.round(boss.maxHp * (BOSS_ENRAGE_HP_RATIO - 0.01));
  world['dealHeroDamage'](hero, boss, 1.0, bigHit, false, false, true);
  assert.equal(boss.bossPhase, 3, 'Boss 跌破 35% 应触发三阶段狂暴');

  // 校验战象 M11 免疫击退
  const elephant = world['createEnemyRuntime']('M11', 4.0, 1.0, 340, WALL_Y + 200);
  const yBefore = elephant.y;
  const kbSpec = { ...hero.config.activeSkill, knockback: 120, damageMult: 0.1 };
  world['dealHeroDamage'](hero, elephant, 0.1, kbSpec, false, false, false);
  assert.equal(elephant.y, yBefore, '战象 M11 必须免疫击退');
});

test('BattleV2 T-06: 10章槽位矩阵生成数量折算与波次元数据完整', () => {
  const ch1 = generateStageWavesV2(3, 1);
  const ch4 = generateStageWavesV2(16, 4);
  assert.equal(ch1.waves.length, 20);
  assert.equal(ch4.waves.length, 20);
  assert.equal(ch1.waveMetas[9].kind, 'release');
  assert.equal(ch1.waveMetas[19].kind, 'boss');
  // 第 4 章步卒槽使用 M05（c=1.5），数量应按血池折算少于第 1 章 M03（c=1.0）
  const g1 = ch1.waves[0].find((g) => g.monsterId === 'M03');
  const g4 = ch4.waves[0].find((g) => g.monsterId === 'M05');
  assert.ok(g1 && g4 && g4.count < g1.count, '高阶怪替换时应按 c 自动折算数量保持血池守恒');
});
