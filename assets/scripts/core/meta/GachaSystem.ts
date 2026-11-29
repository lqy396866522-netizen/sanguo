import {
  DUPLICATE_CONVERT_V1,
  FACTION_SHOP_ITEMS,
  GACHA_BASE_SR_RATE,
  GACHA_BASE_SSR_RATE,
  GACHA_EXP_PER_PULL,
  GACHA_GEM_PRICE_PER_PULL,
  GACHA_LEVEL_REWARDS,
  GACHA_LV_SSR_CAP,
  GACHA_LV_SSR_STEP,
  GACHA_MILESTONE_REWARDS,
  GACHA_POOLS,
  GACHA_SOFT_PITY_STEP,
  getGachaLevelNeedExp,
  type GachaPoolId,
} from '../configs/GachaConfigs.ts';
import { HERO_CONFIGS, HERO_MAP } from '../configs/HeroConfigs.ts';
import type { ResourceManager } from '../ResourceManager.ts';
import { SeededRng } from '../SeededRng.ts';
import { TimeService } from '../TimeService.ts';
import type { GachaPoolSaveState, GachaPullItem, GachaSaveData, PlayerSaveData, Rarity } from '../types.ts';

// ---- 保留旧版常量与导出，兼容 tests/core_systems.test.mjs ----
export const GACHA_COST_SINGLE = 180;
export const GACHA_COST_TEN = 1680;
export const PITY_SR_LIMIT = 10;
export const PITY_SSR_LIMIT = 50;

export const DUPLICATE_SHARDS: Record<Rarity, number> = {
  R: 10,
  SR: 20,
  SSR: 30,
};

const POOL_BY_RARITY: Record<Rarity, string[]> = {
  R: HERO_CONFIGS.filter((h) => h.rarity === 'R').map((h) => h.id),
  SR: HERO_CONFIGS.filter((h) => h.rarity === 'SR').map((h) => h.id),
  SSR: HERO_CONFIGS.filter((h) => h.rarity === 'SSR').map((h) => h.id),
};

export interface GachaResult {
  ok: boolean;
  reason?: string;
  items: GachaPullItem[];
  tokensSpent?: number;
  gemsSpent?: number;
  usedFree?: boolean;
}

export interface GachaCostPlan {
  canFree: boolean;
  tokensToUse: number;
  gemsToUse: number;
  affordable: boolean;
  missingGem: number;
}

/** 计算北京时间自然周序号（每周一 00:00:00 递增 1） */
export function getBeijingWeekKey(tsMs: number = TimeService.now()): number {
  const dayKey = TimeService.getBeijingDayKey(tsMs);
  // 1970-01-01 是周四（偏移 +3 天对齐到周一为一周起点）
  return Math.floor((dayKey + 3) / 7);
}

/** 确保 gacha 子结构完整 */
export function ensureGachaSave(save: PlayerSaveData): GachaSaveData {
  if (!save.gacha) {
    save.gacha = {
      level: 1,
      exp: 0,
      totalPulls: save.totalPulls ?? 0,
      freeUsedDayKey: 0,
      skipAnim: false,
      newbieUsed: false,
      pools: {},
      milestoneClaimed: [...(save.claimedMilestones ?? [])],
      levelRewardClaimed: [],
      shopWeekKey: getBeijingWeekKey(),
      shopBought: {},
    };
  }
  if (!save.gacha.pools) save.gacha.pools = {};
  if (!save.gacha.milestoneClaimed) save.gacha.milestoneClaimed = [];
  if (!save.gacha.levelRewardClaimed) save.gacha.levelRewardClaimed = [];
  return save.gacha;
}

export function getPoolState(save: PlayerSaveData, poolId: GachaPoolId): GachaPoolSaveState {
  const g = ensureGachaSave(save);
  if (!g.pools[poolId]) {
    g.pools[poolId] = { pulls: 0, sinceSSR: 0, history: [] };
  }
  const st = g.pools[poolId];
  if (!st.history) st.history = [];
  // 名将池仅西楚霸王 1 名 SSR，自动锁定
  if (poolId === 'general' && !st.destinyHeroId) {
    st.destinyHeroId = 'xiangyu';
  }
  return st;
}

/** 计算当前卡池内可用 SSR 列表 */
export function getPoolSsrIds(poolId: GachaPoolId): string[] {
  const cfg = GACHA_POOLS[poolId];
  return cfg.heroIds.filter((id) => HERO_MAP[id]?.rarity === 'SSR');
}

/** 计算单次或十连的费用方案（每日免费优先 → 招贤令优先 → 元宝 150/抽补差） */
export function calcGachaCostPlan(
  save: PlayerSaveData,
  resources: ResourceManager,
  poolId: GachaPoolId,
  count: 1 | 10,
  nowMs: number = TimeService.now(),
): GachaCostPlan {
  const g = ensureGachaSave(save);
  const todayKey = TimeService.getBeijingDayKey(nowMs);
  const canFree = count === 1 && poolId !== 'newbie' && (g.freeUsedDayKey ?? 0) < todayKey;
  if (canFree) {
    return { canFree: true, tokensToUse: 0, gemsToUse: 0, affordable: true, missingGem: 0 };
  }

  const haveToken = resources.get('recruit_token');
  const haveGem = resources.get('gem');
  const tokensToUse = Math.min(count, haveToken);
  const remainPulls = count - tokensToUse;
  const gemsToUse = remainPulls * GACHA_GEM_PRICE_PER_PULL;
  const affordable = haveGem >= gemsToUse;
  return {
    canFree: false,
    tokensToUse,
    gemsToUse,
    affordable,
    missingGem: affordable ? 0 : gemsToUse - haveGem,
  };
}

/** 计算当前抽卡的动态 SSR 概率（含招贤等级加成 + 第 40 抽软保底 + 第 60 抽 100% 硬保底） */
export function calcDynamicSsrRate(gachaLevel: number, sinceSSR: number, poolId: GachaPoolId): number {
  const cfg = GACHA_POOLS[poolId];
  if (sinceSSR >= cfg.hardPity - 1) return 1.0;
  const lvBonus = Math.min(GACHA_LV_SSR_CAP, Math.max(0, gachaLevel - 1) * GACHA_LV_SSR_STEP);
  const advBonus = poolId === 'advanced' ? 0.005 : 0;
  const softStartZeroBased = cfg.softPityStart - 1;
  const softBonus = sinceSSR >= softStartZeroBased ? (sinceSSR - softStartZeroBased + 1) * GACHA_SOFT_PITY_STEP : 0;
  return Math.min(1.0, GACHA_BASE_SSR_RATE + lvBonus + advBonus + softBonus);
}

function pickHeroFromPool(
  poolId: GachaPoolId,
  rarity: Rarity,
  destinyHeroId: string | undefined,
  useDestiny: boolean,
  rng: SeededRng,
): string {
  const cfg = GACHA_POOLS[poolId];
  let candidates = cfg.heroIds.filter((id) => HERO_MAP[id]?.rarity === rarity);
  // 若该阵营无对应稀有度（例如名将/仙神无 R 卡），平滑降级/升级到池内可用英雄（绝不返回 undefined）
  if (candidates.length === 0) {
    candidates = cfg.heroIds.filter((id) => HERO_MAP[id]?.rarity === 'SR');
    if (candidates.length === 0) candidates = [...cfg.heroIds];
  }
  if (rarity === 'SSR' && useDestiny && destinyHeroId && candidates.includes(destinyHeroId)) {
    return destinyHeroId;
  }
  return candidates[rng.int(0, candidates.length - 1)];
}

/**
 * V1 核心招贤抽卡（支持 4 阵营池 / 高级池 / 新手十连池）
 * - 招贤令优先，不足时按 150 元宝/抽补差
 * - 60 抽软硬保底 + 十连必出 SR+ + 天命定向
 * - 重复英雄精准转化为 本体魂 + 招贤印 (+ SSR 额外 1 万能魂)
 */
export function performGachaV1(
  save: PlayerSaveData,
  resources: ResourceManager,
  poolId: GachaPoolId,
  count: 1 | 10,
  rng: SeededRng = new SeededRng(),
  nowMs: number = TimeService.now(),
): GachaResult {
  const g = ensureGachaSave(save);
  const cfg = GACHA_POOLS[poolId];
  if (!cfg) return { ok: false, reason: '未知卡池', items: [] };

  if (g.level < cfg.unlockGachaLv) {
    return { ok: false, reason: `招贤等级达到 Lv.${cfg.unlockGachaLv} 解锁`, items: [] };
  }
  if (poolId === 'newbie') {
    if (g.newbieUsed) return { ok: false, reason: '新手十连仅限参与 1 次', items: [] };
    if (count !== 10) return { ok: false, reason: '新手池仅支持十连招募', items: [] };
  }

  const plan = calcGachaCostPlan(save, resources, poolId, count, nowMs);
  if (!plan.affordable) {
    return { ok: false, reason: `元宝不足（还差 ${plan.missingGem} 元宝）`, items: [] };
  }

  // 原子扣费
  const costs: Record<string, number> = {};
  if (plan.tokensToUse > 0) costs.recruit_token = plan.tokensToUse;
  if (plan.gemsToUse > 0) costs.gem = plan.gemsToUse;
  if (Object.keys(costs).length > 0) {
    const spend = resources.spend(costs, `gacha_${poolId}_${count}`, false);
    if (!spend.ok) return { ok: false, reason: '招募资源不足', items: [] };
  }

  if (plan.canFree) {
    g.freeUsedDayKey = TimeService.getBeijingDayKey(nowMs);
  }
  if (poolId === 'newbie') {
    g.newbieUsed = true;
  }

  const poolSt = getPoolState(save, poolId);
  const items: GachaPullItem[] = [];
  const addDeltas: Record<string, number> = {};

  let srOrAboveInTen = 0;
  let ssrInNewbie = 0;

  for (let i = 0; i < count; i++) {
    g.totalPulls += 1;
    save.totalPulls = g.totalPulls;
    g.exp += GACHA_EXP_PER_PULL;
    while (g.exp >= getGachaLevelNeedExp(g.level) && g.level < 20) {
      g.exp -= getGachaLevelNeedExp(g.level);
      g.level += 1;
    }

    poolSt.pulls += 1;
    const isHardPity = poolSt.sinceSSR >= cfg.hardPity - 1;
    let rarity: Rarity;

    if (poolId === 'newbie' && i === count - 1 && ssrInNewbie === 0) {
      rarity = 'SSR';
    } else if (poolId === 'newbie' && i >= count - 2 && srOrAboveInTen < 2) {
      rarity = rng.next() < 0.25 ? 'SSR' : 'SR';
    } else if (count === 10 && i === 9 && srOrAboveInTen === 0) {
      // 十连保底至少 1 个 SR+
      const ssrRate = calcDynamicSsrRate(g.level, poolSt.sinceSSR, poolId);
      rarity = rng.next() < Math.max(ssrRate, 0.1) ? 'SSR' : 'SR';
    } else {
      const ssrRate = calcDynamicSsrRate(g.level, poolSt.sinceSSR, poolId);
      const roll = rng.next();
      if (roll < ssrRate) rarity = 'SSR';
      else if (roll < ssrRate + GACHA_BASE_SR_RATE) rarity = 'SR';
      else rarity = 'R';
    }

    if (rarity === 'SSR') {
      srOrAboveInTen += 1;
      ssrInNewbie += 1;
    } else if (rarity === 'SR') {
      srOrAboveInTen += 1;
    }

    // 保底触发或自然抽中 SSR 时，若已设天命定向则按天命必出（V1 BLS-01）
    const useDestiny = rarity === 'SSR' && Boolean(poolSt.destinyHeroId);
    const heroId = pickHeroFromPool(poolId, rarity, poolSt.destinyHeroId, useDestiny, rng);

    if (rarity === 'SSR') {
      poolSt.sinceSSR = 0;
    } else {
      poolSt.sinceSSR += 1;
    }

    // 记录近 50 条历史
    poolSt.history!.unshift({ heroId, rarity, poolId, ts: nowMs });
    if (poolSt.history!.length > 50) poolSt.history!.length = 50;

    const existing = save.heroes[heroId];
    if (!existing) {
      save.heroes[heroId] = {
        id: heroId,
        level: 1,
        tier: 0,
        stars: 1,
        shards: resources.get(`soul_${heroId}`),
        skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 },
        skillPointTarget: 'ult',
        isNew: true,
      };
      items.push({ heroId, rarity, isNew: true, shardsGained: 0, sealGained: 0, anySoulGained: 0 });
    } else {
      const conv = DUPLICATE_CONVERT_V1[rarity];
      const soulKey = `soul_${heroId}`;
      addDeltas[soulKey] = (addDeltas[soulKey] ?? 0) + conv.heroSoul;
      addDeltas.recruit_seal = (addDeltas.recruit_seal ?? 0) + conv.seal;
      if (conv.anySoul > 0) {
        addDeltas.any_soul = (addDeltas.any_soul ?? 0) + conv.anySoul;
      }
      items.push({
        heroId,
        rarity,
        isNew: false,
        shardsGained: conv.heroSoul,
        sealGained: conv.seal,
        anySoulGained: conv.anySoul,
      });
    }
  }

  if (Object.keys(addDeltas).length > 0) {
    resources.add(addDeltas, `gacha_convert_${poolId}`, false);
  }

  return {
    ok: true,
    items,
    tokensSpent: plan.tokensToUse,
    gemsSpent: plan.gemsToUse,
    usedFree: plan.canFree,
  };
}

/** 设置/更换天命定向 SSR：若已有天命且 sinceSSR > 0，更换会重置 50% 保底计数 */
export function setGachaDestinyHero(
  save: PlayerSaveData,
  poolId: GachaPoolId,
  heroId: string,
): { ok: boolean; message: string; pityHalved: boolean } {
  const ssrList = getPoolSsrIds(poolId);
  if (!ssrList.includes(heroId)) {
    return { ok: false, message: '该门客不属于此卡池 SSR', pityHalved: false };
  }
  const st = getPoolState(save, poolId);
  if (st.destinyHeroId === heroId) {
    return { ok: true, message: '已是当前天命定向目标', pityHalved: false };
  }
  const hadOther = Boolean(st.destinyHeroId) && ssrList.length > 1;
  let pityHalved = false;
  if (hadOther && st.sinceSSR > 0) {
    st.sinceSSR = Math.floor(st.sinceSSR / 2);
    pityHalved = true;
  }
  st.destinyHeroId = heroId;
  const name = HERO_MAP[heroId]?.name ?? heroId;
  return {
    ok: true,
    pityHalved,
    message: pityHalved
      ? `天命定向已更换为【${name}】，保底进度调整为 ${st.sinceSSR} 抽`
      : `天命定向已锁定【${name}】`,
  };
}

/** 领取累计招募里程碑奖励 */
export function claimGachaMilestone(
  save: PlayerSaveData,
  resources: ResourceManager,
  pullsTarget: number,
): { ok: boolean; message: string; rewards?: Record<string, number> } {
  const g = ensureGachaSave(save);
  const entry = GACHA_MILESTONE_REWARDS.find((m) => m.pulls === pullsTarget);
  if (!entry) return { ok: false, message: '无效的里程碑档位' };
  if (g.totalPulls < pullsTarget) return { ok: false, message: `累计招募需达到 ${pullsTarget} 次` };
  if (g.milestoneClaimed.includes(pullsTarget)) return { ok: false, message: '该档位奖励已领取' };

  g.milestoneClaimed.push(pullsTarget);
  save.claimedMilestones = [...g.milestoneClaimed];
  resources.add(entry.rewards, `gacha_milestone_${pullsTarget}`, true);
  return { ok: true, message: `领取成功：${entry.desc}`, rewards: entry.rewards };
}

/** 领取招贤等级奖励 */
export function claimGachaLevelReward(
  save: PlayerSaveData,
  resources: ResourceManager,
  level: number,
): { ok: boolean; message: string; rewards?: Record<string, number> } {
  const g = ensureGachaSave(save);
  const entry = GACHA_LEVEL_REWARDS.find((r) => r.level === level);
  if (!entry) return { ok: false, message: '无效的等级奖励' };
  if (g.level < level) return { ok: false, message: `招贤等级需达到 Lv.${level}` };
  if (g.levelRewardClaimed.includes(level)) return { ok: false, message: '该等级奖励已领取' };

  g.levelRewardClaimed.push(level);
  resources.add(entry.rewards, `gacha_lv_reward_${level}`, true);
  return { ok: true, message: `领取成功：${entry.desc}`, rewards: entry.rewards };
}

/** 检查并刷新阵营商店周限购（每周一 UTC+8 00:00 重置） */
export function ensureFactionShopWeek(save: PlayerSaveData, nowMs: number = TimeService.now()): Record<string, number> {
  const g = ensureGachaSave(save);
  const weekKey = getBeijingWeekKey(nowMs);
  if (g.shopWeekKey !== weekKey || !g.shopBought) {
    g.shopWeekKey = weekKey;
    g.shopBought = {};
  }
  return g.shopBought;
}

/** 阵营商店兑换（招贤印购买，每周限购） */
export function buyFactionShopItem(
  save: PlayerSaveData,
  resources: ResourceManager,
  itemId: string,
  nowMs: number = TimeService.now(),
): { ok: boolean; message: string; missingId?: string } {
  const item = FACTION_SHOP_ITEMS.find((x) => x.id === itemId);
  if (!item) return { ok: false, message: '商品不存在' };
  const boughtMap = ensureFactionShopWeek(save, nowMs);
  const used = boughtMap[itemId] ?? 0;
  if (used >= item.weeklyLimit) {
    return { ok: false, message: '本周已兑完' };
  }
  const spend = resources.spend({ recruit_seal: item.sealPrice }, `faction_shop_${itemId}`, true);
  if (!spend.ok) {
    return { ok: false, message: `招贤印不足（需要 ${item.sealPrice}）`, missingId: 'recruit_seal' };
  }
  boughtMap[itemId] = used + 1;
  resources.add({ [item.resourceId]: item.amount }, `faction_shop_get_${itemId}`, true);
  return { ok: true, message: `兑换成功！获得 ${item.name}` };
}

/**
 * 旧版兼容入口（保留供 tests/core_systems.test.mjs 直接测试）
 */
export function performGacha(
  save: PlayerSaveData,
  count: 1 | 10,
  rng: SeededRng = new SeededRng(),
): GachaResult {
  const cost = count === 10 ? GACHA_COST_TEN : GACHA_COST_SINGLE;
  if (save.gem < cost) {
    return { ok: false, reason: '元宝不足', items: [] };
  }

  save.gem -= cost;
  const items: GachaPullItem[] = [];

  for (let i = 0; i < count; i++) {
    save.totalPulls += 1;
    save.pitySrCount += 1;
    save.pitySsrCount += 1;

    let rarity: Rarity;
    if (save.pitySsrCount >= PITY_SSR_LIMIT) {
      rarity = 'SSR';
    } else if (save.pitySrCount >= PITY_SR_LIMIT) {
      rarity = rng.next() < 0.22 ? 'SSR' : 'SR';
    } else {
      const roll = rng.next();
      if (roll < 0.08) rarity = 'SSR';
      else if (roll < 0.35) rarity = 'SR';
      else rarity = 'R';
    }

    if (rarity === 'SSR') {
      save.pitySsrCount = 0;
      save.pitySrCount = 0;
    } else if (rarity === 'SR') {
      save.pitySrCount = 0;
    }

    const pool = POOL_BY_RARITY[rarity];
    const heroId = pool[rng.int(0, pool.length - 1)];

    const existing = save.heroes[heroId];
    if (!existing) {
      save.heroes[heroId] = { id: heroId, level: 1, tier: 0, stars: 1, shards: 0 };
      items.push({ heroId, rarity, isNew: true, shardsGained: 0 });
    } else {
      const shards = DUPLICATE_SHARDS[rarity];
      existing.shards += shards;
      items.push({ heroId, rarity, isNew: false, shardsGained: shards });
    }
  }

  return { ok: true, items };
}
