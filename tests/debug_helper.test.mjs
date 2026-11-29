import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerStore } from '../assets/scripts/data/PlayerStore.ts';
import { HERO_CONFIGS } from '../assets/scripts/core/configs/HeroConfigs.ts';
import { STAGE_CONFIGS } from '../assets/scripts/core/configs/StageConfigs.ts';
import {
  ENABLE_GM_DEBUG_PANEL,
  grantSingleResource,
  grantAllCoreResources,
  grantAllFactionSouls,
  grantAllHeroSouls,
  unlockAllHeroes,
  levelUpTeamHeroes,
  grantBagChests,
  clearCurrentStage3Star,
  unlockAllStages,
} from '../assets/scripts/core/meta/DebugHelper.ts';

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

test('DebugHelper: 主开关默认开启且支持单项与全量资源发放并持久化', () => {
  assert.equal(ENABLE_GM_DEBUG_PANEL, true);
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);

  const coinBefore = store.resources.get('coin');
  grantSingleResource(store, 'coin', 5000);
  assert.equal(store.resources.get('coin'), coinBefore + 5000);

  grantAllCoreResources(store);
  assert.ok(store.resources.get('gem') >= 10000);
  assert.ok(store.resources.get('coin') >= 105000);
  assert.ok(store.resources.get('food') >= 50000);
  assert.ok(store.resources.get('tier_token') >= 200);
  assert.ok(store.resources.get('recruit_token') >= 50);
  assert.ok(store.resources.get('iron') >= 1000);

  grantAllFactionSouls(store, 200);
  assert.ok(store.resources.get('faction_soul_immortal') >= 200);
  assert.ok(store.resources.get('faction_soul_demon') >= 200);
  assert.ok(store.resources.get('faction_soul_general') >= 200);
  assert.ok(store.resources.get('faction_soul_strategist') >= 200);

  grantAllHeroSouls(store, 50);
  for (const h of HERO_CONFIGS) {
    assert.ok(store.resources.get(`soul_${h.id}`) >= 50);
  }

  // 验证持久化重读
  const reloaded = new PlayerStore(repo);
  assert.equal(reloaded.resources.get('coin'), store.resources.get('coin'));
  assert.equal(reloaded.resources.get(`soul_${HERO_CONFIGS[0].id}`), store.resources.get(`soul_${HERO_CONFIGS[0].id}`));
});

test('DebugHelper: 一键全门客解锁、队伍升级、宝箱发放与全关卡通关', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);

  const addedCount = unlockAllHeroes(store);
  assert.ok(addedCount > 0);
  assert.equal(Object.keys(store.data.heroes).length, HERO_CONFIGS.length);

  const firstTeamId = store.data.team[0];
  const lvBefore = store.data.heroes[firstTeamId].level;
  levelUpTeamHeroes(store, 10);
  assert.equal(store.data.heroes[firstTeamId].level, lvBefore + 10);

  grantBagChests(store, 5);
  const chestItems = store.getBagItems('chest');
  const coinChest = chestItems.find((i) => i.config.id === 'chest_coin_small');
  assert.ok(coinChest && coinChest.count >= 5);

  const clearedId = clearCurrentStage3Star(store);
  assert.equal(clearedId, 1);
  assert.equal(store.data.stage.stars['1'], 3);
  assert.equal(store.data.maxClearedStage, 1);

  unlockAllStages(store);
  assert.equal(store.data.maxClearedStage, STAGE_CONFIGS.length);
  for (let s = 1; s <= STAGE_CONFIGS.length; s++) {
    assert.equal(store.data.stage.stars[String(s)], 3);
  }
});
