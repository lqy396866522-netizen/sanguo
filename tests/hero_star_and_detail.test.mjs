import assert from 'node:assert/strict';
import test from 'node:test';
import { HERO_MAP } from '../assets/scripts/core/configs/HeroConfigs.ts';
import {
  getSkillLevelCdFactor,
  getSkillLevelDamageMult,
  getStarUpSoulCost,
  previewBatchUpgrade,
} from '../assets/scripts/core/meta/GrowthSystem.ts';
import { LocalRepository } from '../assets/scripts/data/LocalRepository.ts';
import { PlayerStore } from '../assets/scripts/data/PlayerStore.ts';

function createMemRepo() {
  const map = new Map();
  return new LocalRepository(
    {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, v),
      removeItem: (k) => map.delete(k),
    },
    30,
  );
}

test('M1-05 T-01: 三魂升星原子扣费（差 1 个万能魂全部不扣）+ 技能点「⇆」自由分配', () => {
  const repo = createMemRepo();
  const store = new PlayerStore(repo);
  const hid = 'wukong';
  const fac = HERO_MAP[hid].faction; // immortal

  // 初始 target = 'ult'，循环切换验证：ult -> passive -> basic -> skill -> ult
  assert.equal(store.cycleHeroSkillPointTarget(hid), 'passive');
  assert.equal(store.cycleHeroSkillPointTarget(hid), 'basic');
  assert.equal(store.cycleHeroSkillPointTarget(hid), 'skill');
  assert.equal(store.cycleHeroSkillPointTarget(hid), 'ult');

  // ★1->★2 需要：本体 10 + 阵营 5 + 万能 2
  const cost = getStarUpSoulCost(1);
  assert.deepEqual(cost, { heroSoul: 10, factionSoul: 5, anySoul: 2 });

  // 故意少 1 个万能魂
  store.resources.add({ [`soul_${hid}`]: 10, [`faction_soul_${fac}`]: 5, any_soul: 1 }, 'test');
  const fail = store.starUpHero(hid);
  assert.equal(fail.ok, false);
  assert.equal(fail.missingId, 'any_soul');
  assert.equal(store.resources.get(`soul_${hid}`), 10, '原子扣费失败不得扣除本体魂');
  assert.equal(store.resources.get(`faction_soul_${fac}`), 5);

  // 补齐 1 个万能魂 -> 升星成功，ult 技能 Lv.1 -> Lv.2，且立即持久化
  store.resources.add({ any_soul: 1 }, 'test');
  const ok = store.starUpHero(hid);
  assert.equal(ok.ok, true);
  assert.equal(ok.upgradedSkill, 'ult');
  assert.equal(store.data.heroes[hid].stars, 2);
  assert.equal(store.data.heroes[hid].skillLv.ult, 2);
  assert.equal(store.resources.get('any_soul'), 0);

  // 模拟重启读档一致
  const reloaded = new PlayerStore(repo);
  assert.equal(reloaded.data.heroes[hid].stars, 2);
  assert.equal(reloaded.data.heroes[hid].skillLv.ult, 2);
});

test('M1-05 T-02: 技能点等级对战斗倍率与冷却公式验证', () => {
  assert.equal(getSkillLevelDamageMult(1, 'basic'), 1);
  assert.ok(Math.abs(getSkillLevelDamageMult(2, 'basic') - 1.12) < 1e-6);
  assert.ok(Math.abs(getSkillLevelDamageMult(2, 'skill') - 1.15) < 1e-6);
  assert.ok(Math.abs(getSkillLevelDamageMult(2, 'ult') - 1.18) < 1e-6);
  assert.ok(Math.abs(getSkillLevelCdFactor(2) - 0.97) < 1e-6);
});

test('M1-05 T-03: 一键升级预计算与执行不越过当前阶位上限 (Lv.20)', () => {
  const store = new PlayerStore(createMemRepo());
  const hid = store.data.team[0];
  store.resources.add({ coin: 9_999_999, food: 9_999_999 }, 'rich');

  const plan = previewBatchUpgrade(store.data.heroes[hid], store.resources.get('coin'), store.resources.get('food'));
  assert.equal(plan.fromLv, 1);
  assert.equal(plan.toLv, 20);
  assert.equal(plan.levelsGained, 19);

  const res = store.batchUpgradeHero(hid);
  assert.equal(res.ok, true);
  assert.equal(res.toLv, 20);
  assert.equal(store.data.heroes[hid].level, 20);
});

test('M1-05 T-04: 批量升星（上阵优先、战力降序，共享阵营魂不足安全跳过不扣负数）', () => {
  const store = new PlayerStore(createMemRepo());
  // 确保 wukong 与 nezha 均已拥有且同属仙神阵营（immortal）
  if (!store.data.heroes['nezha']) {
    store.data.heroes['nezha'] = {
      id: 'nezha',
      level: 1,
      tier: 0,
      stars: 1,
      shards: 0,
      skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 },
      skillPointTarget: 'ult',
      isNew: false,
    };
  }
  store.data.heroes['wukong'].level = 15; // 战力更高且已上阵
  store.data.heroes['nezha'].level = 1;

  // 两人本体魂都够（各 10），万能魂够 2 人（4），但仙神阵营魂只够 1 人（5）
  store.resources.add(
    { soul_wukong: 10, soul_nezha: 10, faction_soul_immortal: 5, any_soul: 4 },
    'test_batch_star',
  );

  const res = store.batchStarUpHeroes(['nezha', 'wukong']);
  assert.equal(res.succeeded.length, 1);
  assert.equal(res.succeeded[0].heroId, 'wukong', '战力更高的齐天大圣应优先升星');
  assert.deepEqual(res.skipped, ['nezha']);
  assert.equal(store.data.heroes['wukong'].stars, 2);
  assert.equal(store.data.heroes['nezha'].stars, 1);
  assert.equal(store.resources.get('faction_soul_immortal'), 0);
  assert.equal(store.resources.get('soul_nezha'), 10, '被跳过的哪吒本体魂必须原封不动');
  assert.equal(store.resources.get('any_soul'), 2);
});
