import assert from 'node:assert/strict';
import test from 'node:test';
import { HERO_CONFIGS, HERO_MAP } from '../assets/scripts/core/configs/HeroConfigs.ts';
import {
  applyRecommendedLineup,
  computeBestLineup,
  RECOMMENDED_LINEUPS,
} from '../assets/scripts/core/meta/FormationAdvisor.ts';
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

test('M1-06 T-01: 去重防重复上阵、空阵容拦截与拖拽槽位互换', () => {
  const store = new PlayerStore(createMemRepo());
  const firstTwo = store.data.team.slice(0, 2);

  // 传重复英雄和未拥有英雄 -> 自动去重且过滤未拥有
  const res = store.setLineupSlots([firstTwo[0], firstTwo[0], 'non_existent', firstTwo[1]]);
  assert.equal(res.ok, true);
  assert.deepEqual(store.data.team, firstTwo);

  // 空阵容保存拦截
  assert.equal(store.setLineupSlots([]).ok, false);
  assert.deepEqual(store.data.team, firstTwo);

  // 拖拽互换槽 0 与槽 1
  assert.equal(store.swapLineupSlots(0, 1), true);
  assert.deepEqual(store.data.team, [firstTwo[1], firstTwo[0]]);
});

test('M1-06 T-02: 预设方案 A/B/C（通关 1-3 解锁 B/C）、切换自动保存与重命名校验', () => {
  const repo = createMemRepo();
  const store = new PlayerStore(repo);

  // 未通关 1-3 时，方案 B(1)/C(2) 锁定
  assert.equal(store.switchPreset(1).ok, false);
  assert.equal(store.switchPreset(2).ok, false);

  // 通关 1-3 后解锁 B/C
  store.settleBattle(1, true, 8, 8);
  store.settleBattle(2, true, 8, 8);
  store.settleBattle(3, true, 8, 8);

  const teamA = [...store.data.team];
  assert.equal(store.switchPreset(1).ok, true);
  assert.equal(store.getCurrentPresetIndex(), 1);

  // 在方案 B 中修改为仅 2 人并重命名
  const teamB = teamA.slice(0, 2);
  store.setLineupSlots(teamB);
  assert.equal(store.renamePreset(1, '').ok, false);
  assert.equal(store.renamePreset(1, '超长方案名字').ok, false);
  assert.equal(store.renamePreset(1, '毒爆队').ok, true);

  // 切回方案 A -> 自动恢复 teamA；再切回方案 B -> 恢复 teamB
  assert.equal(store.switchPreset(0).ok, true);
  assert.deepEqual(store.data.team, teamA);
  assert.equal(store.switchPreset(1).ok, true);
  assert.deepEqual(store.data.team, teamB);
  store.flush();

  // 重启持久化一致
  const reloaded = new PlayerStore(repo);
  assert.equal(reloaded.getCurrentPresetIndex(), 1);
  assert.deepEqual(reloaded.data.team, teamB);
  assert.equal(reloaded.getLineupPresets()[1].name, '毒爆队');
});

test('M1-06 T-03: 一键最强组合枚举算法（羁绊+定位最优解 + 射程居中排位）', () => {
  const store = new PlayerStore(createMemRepo());
  // 赋予全部 16 名英雄，测试 C(16,5)=4368 全枚举性能与合理性
  for (const cfg of HERO_CONFIGS) {
    store.data.heroes[cfg.id] = {
      id: cfg.id,
      level: 10,
      tier: 0,
      stars: 1,
      shards: 0,
      skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 },
      skillPointTarget: 'ult',
      isNew: false,
    };
  }
  const t0 = Date.now();
  const best = computeBestLineup(store.data);
  const elapsed = Date.now() - t0;

  assert.equal(best.length, 5);
  assert.equal(new Set(best).size, 5, '一键最强结果不得有重复英雄');
  assert.ok(elapsed < 200, `枚举耗时应远低于 200ms，实际 ${elapsed}ms`);

  // 验证中间 3 号位射程 ≤ 两侧 1 号位射程（短射程居中原则）
  const centerRange = HERO_MAP[best[2]].range;
  const edgeRange = HERO_MAP[best[0]].range;
  assert.ok(centerRange <= edgeRange, `3号位射程(${centerRange})应小于等于边路射程(${edgeRange})`);
});

test('M1-06 T-04: 5 大推荐体系一键套用与缺失英雄统计', () => {
  assert.equal(RECOMMENDED_LINEUPS.length, 5);
  const store = new PlayerStore(createMemRepo());
  const poison = RECOMMENDED_LINEUPS[0]; // 毒爆流
  const res = applyRecommendedLineup(poison.heroIds, store.data.heroes);
  assert.equal(res.applied.length + res.missing.length, 5);
  for (const id of res.applied) {
    assert.ok(store.data.heroes[id]);
  }
  for (const id of res.missing) {
    assert.equal(store.data.heroes[id], undefined);
  }
});
