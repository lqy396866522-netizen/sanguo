import { HERO_CONFIGS } from '../configs/HeroConfigs.ts';
import { STAGE_CONFIGS } from '../configs/StageConfigs.ts';
import type { PlayerStore } from '../../data/PlayerStore.ts';

/** 上线提审时改为 false 即可一键隐藏首页 GM 调试入口 */
export const ENABLE_GM_DEBUG_PANEL = true;

export function grantSingleResource(store: PlayerStore, resourceId: string, amount: number): void {
  if (amount <= 0) return;
  store.resources.add({ [resourceId]: amount }, 'gm_debug', true);
  store.flush();
}

export function grantAllCoreResources(store: PlayerStore): void {
  store.resources.add(
    {
      coin: 100000,
      gem: 10000,
      food: 50000,
      tier_token: 200,
      recruit_token: 50,
      sweep_token: 50,
      recruit_seal: 100,
      any_soul: 100,
      speed_token: 50,
      wood: 1000,
      iron: 1000,
    },
    'gm_debug_core',
    true,
  );
  store.flush();
}

export function grantAllFactionSouls(store: PlayerStore, amount = 50): void {
  store.resources.add(
    {
      faction_soul_immortal: amount,
      faction_soul_demon: amount,
      faction_soul_general: amount,
      faction_soul_strategist: amount,
    },
    'gm_debug_faction',
    true,
  );
  store.flush();
}

export function grantAllHeroSouls(store: PlayerStore, amount = 50): void {
  const map: Record<string, number> = {};
  for (const h of HERO_CONFIGS) {
    map[`soul_${h.id}`] = amount;
  }
  store.resources.add(map, 'gm_debug_hero_souls', true);
  store.flush();
}

export function unlockAllHeroes(store: PlayerStore): number {
  let added = 0;
  for (const h of HERO_CONFIGS) {
    if (!store.data.heroes[h.id]) {
      store.data.heroes[h.id] = {
        id: h.id,
        level: 1,
        tier: 0,
        stars: 1,
        shards: store.resources.get(`soul_${h.id}`),
        skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 },
        skillPointTarget: 'ult',
        isNew: false,
      };
      added += 1;
    }
  }
  store.flush();
  return added;
}

export function levelUpTeamHeroes(store: PlayerStore, addLevels = 5): void {
  for (const id of store.data.team) {
    const hs = store.data.heroes[id];
    if (!hs) continue;
    hs.level += addLevels;
    while (hs.level > 20 + hs.tier * 10) {
      hs.tier += 1;
    }
  }
  store.flush();
}

export function grantBagChests(store: PlayerStore, amount = 10): void {
  store.addBagItem('chest_coin_small', amount);
  store.addBagItem('chest_food_small', amount);
  store.addBagItem('chest_soul_random', amount);
}

export function clearCurrentStage3Star(store: PlayerStore): number {
  const sid = store.data.currentStage;
  store.settleBattle(sid, true, 8, 8, 3);
  return sid;
}

export function unlockAllStages(store: PlayerStore): void {
  for (let s = 1; s <= STAGE_CONFIGS.length; s++) {
    store.recordStageStars(s, 3);
  }
  store.data.maxClearedStage = STAGE_CONFIGS.length;
  store.data.currentStage = STAGE_CONFIGS.length;
  store.flush();
}
