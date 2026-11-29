import test from 'node:test';
import assert from 'node:assert/strict';

import { HERO_CONFIGS } from '../assets/scripts/core/configs/HeroConfigs.ts';
import { STAGE_CONFIGS } from '../assets/scripts/core/configs/StageConfigs.ts';
import { GENERIC_TRAIT_CONFIGS, HERO_TRAIT_CONFIGS, TRAIT_CONFIGS } from '../assets/scripts/core/configs/TraitConfigs.ts';
import { evaluateTeamBonds } from '../assets/scripts/core/meta/BondSystem.ts';
import { performGacha, PITY_SSR_LIMIT } from '../assets/scripts/core/meta/GachaSystem.ts';
import {
  calcHeroAtk,
  calcIdleRewards,
  calcWallStats,
  IDLE_MAX_MINUTES,
} from '../assets/scripts/core/meta/GrowthSystem.ts';
import { SeededRng } from '../assets/scripts/core/SeededRng.ts';
import { createInitialSave, PlayerStore } from '../assets/scripts/data/PlayerStore.ts';

class MemoryRepo {
  data = null;
  load() { return this.data ? JSON.parse(JSON.stringify(this.data)) : null; }
  save(d) { this.data = JSON.parse(JSON.stringify(d)); }
  clear() { this.data = null; }
}

test('V2 静态配置完整性：16英雄/8定位/16被动、48专属+5通用词条、50主线关卡', () => {
  assert.equal(HERO_CONFIGS.length, 16);
  assert.equal(HERO_TRAIT_CONFIGS.length, 48);
  assert.equal(GENERIC_TRAIT_CONFIGS.length, 5);
  assert.equal(TRAIT_CONFIGS.length, 53);
  assert.equal(STAGE_CONFIGS.length, 50);

  const roles = new Set(HERO_CONFIGS.map((h) => h.role));
  assert.equal(roles.size, 8);
  for (const h of HERO_CONFIGS) {
    assert.ok(h.passiveName.length > 0 && h.passiveDesc.length > 0);
    assert.ok(h.range >= 420 && h.range <= 940);
  }
});

test('V2 阵营羁绊：4 阵营 2/3/4 人独立计算（2+3 混搭验证）', () => {
  // 3仙神 + 2奇谋
  const s1 = evaluateTeamBonds(['wukong', 'taiyin', 'nezha', 'zhuge', 'libai']);
  assert.equal(s1.activations.length, 2);
  assert.equal(s1.immortalUltCdReduce, 0.08);
  assert.equal(s1.immortalSkillCdReduce, 0.15);
  assert.equal(s1.strategistRadiusPct, 0.15);

  // 4妖灵 + 1名将
  const s2 = evaluateTeamBonds(['baigu', 'daji', 'niumowang', 'panguan', 'guanyu']);
  assert.equal(s2.activations.length, 1);
  assert.equal(s2.demonDotDurationPct, 0.3);
  assert.equal(s2.demonDotDmgPct, 0.3);
  assert.equal(s2.demonDeathExplodeMult, 0.8);

  // 4名将 + 1奇谋
  const s3 = evaluateTeamBonds(['xiangyu', 'guanyu', 'baiqi', 'mulan', 'huatuo']);
  assert.equal(s3.generalCritRate, 0.1);
  assert.equal(s3.generalCritDmg, 0.3);
  assert.equal(s3.generalLowHpDmgPct, 0.4);

  // 4奇谋
  const s4 = evaluateTeamBonds(['zhuge', 'libai', 'wuzetian', 'huatuo', 'wukong']);
  assert.equal(s4.strategistActiveReduceUlt, true);
  assert.equal(s4.strategistControlDurBonus, 1.0);
});

test('抽卡系统：10连小保底必出SR+，50抽大保底必出SSR', () => {
  const save = createInitialSave();
  save.gem = 100000;
  const rng = new SeededRng(42);
  const ten = performGacha(save, 10, rng);
  assert.equal(ten.ok, true);
  assert.ok(ten.items.some((x) => x.rarity === 'SR' || x.rarity === 'SSR'));

  save.pitySsrCount = PITY_SSR_LIMIT - 1;
  const pityPull = performGacha(save, 1, rng);
  assert.equal(pityPull.items[0].rarity, 'SSR');
  assert.equal(save.pitySsrCount, 0);
});

test('局外养成与挂机收益：升级、20级进阶突破、升星、城墙强化与12小时上限', () => {
  const store = new PlayerStore(new MemoryRepo());
  store.resources.add({ coin: 500000, food: 500000, tier_token: 500 }, 'test_rich');

  const targetId = store.data.team[0];
  const atk1 = calcHeroAtk(store.data.heroes[targetId]);
  // V1 0 阶上限为 20 级：连升 19 次到 Lv.20，第 20 次触发进阶至 +1 阶
  for (let i = 0; i < 19; i++) assert.equal(store.upgradeHero(targetId).ok, true);
  assert.equal(store.upgradeHero(targetId).ok, true);
  assert.equal(store.data.heroes[targetId].tier, 1);
  assert.ok(calcHeroAtk(store.data.heroes[targetId]) > atk1 * 2);

  const targetFac = HERO_CONFIGS.find((h) => h.id === targetId).faction;
  store.resources.add({ [`soul_${targetId}`]: 10, [`faction_soul_${targetFac}`]: 5, any_soul: 2 }, 'test');
  assert.equal(store.starUpHero(targetId).ok, true);
  assert.equal(store.data.heroes[targetId].stars, 2);

  const hpBefore = calcWallStats(store.data.wallLevel).maxHp;
  assert.equal(store.upgradeWall().ok, true);
  assert.ok(calcWallStats(store.data.wallLevel).maxHp > hpBefore);

  const now = Date.now();
  const idle24h = calcIdleRewards(5, now - 24 * 3600 * 1000, now);
  assert.equal(idle24h.minutes, IDLE_MAX_MINUTES);
});
