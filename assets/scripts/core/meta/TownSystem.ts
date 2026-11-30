import {
  getTownUpgradeCost,
  getTownUpgradeDurationSec,
  TOWN_BUILDINGS,
  TOWN_MAX_OFFLINE_HOURS,
} from '../configs/TownConfigs.ts';
import { getResearchTownCostDiscount, getResearchTownOutputPct } from './ResearchSystem.ts';
import type {
  PlayerSaveData,
  TownBuildingId,
  TownBuildingSummary,
  TownSaveData,
  TownSummary,
} from '../types.ts';
import { TimeService } from '../TimeService.ts';

export function createInitialTownSave(nowMs: number = TimeService.now()): TownSaveData {
  const levels = {} as Record<TownBuildingId, number>;
  const lastCollectAt: Record<string, number> = {};
  const initBackMs = nowMs - 10 * 60_000; // 初次进入即有 10 分钟体验气泡
  for (const cfg of TOWN_BUILDINGS) {
    levels[cfg.id] = 1;
    if (cfg.category === 'resource') {
      lastCollectAt[cfg.id] = initBackMs;
    }
  }
  return {
    levels,
    lastCollectAt,
    queues: [],
  };
}

export function getTownMaxQueues(nobilityLv: number): number {
  return Math.max(1, nobilityLv) >= 4 ? 2 : 1;
}

/** 结算所有已到期的建造队列，返回刚升级完成的建筑 ID 列表 */
export function settleFinishedTownQueues(town: TownSaveData, nowMs: number): TownBuildingId[] {
  const finished: TownBuildingId[] = [];
  const remaining = [];
  for (const q of town.queues) {
    if (q.endAtMs <= nowMs) {
      town.levels[q.buildingId] = Math.max(town.levels[q.buildingId] ?? 1, q.targetLevel);
      finished.push(q.buildingId);
    } else {
      remaining.push(q);
    }
  }
  town.queues = remaining;
  return finished;
}

export function evaluateTownSummary(save: PlayerSaveData, nowMs: number = TimeService.now()): TownSummary {
  const town = save.town ?? createInitialTownSave(nowMs);
  const nobilityLv = Math.max(1, save.wall?.nobilityLv ?? 1);
  const maxQueues = getTownMaxQueues(nobilityLv);
  const mansionLv = Math.max(1, town.levels?.mansion ?? 1);
  const mansionOutputPct = Number(((mansionLv - 1) * 0.03).toFixed(4));
  const mansionWallHpPct = Number(((mansionLv - 1) * 0.02).toFixed(4));
  // M4-4.2 书院研究：勤耕（产出）与节流（升级消耗折扣）
  const researchOutputPct = getResearchTownOutputPct(save);
  const researchCostDiscount = getResearchTownCostDiscount(save);

  const queueBusy = town.queues.length >= maxQueues;
  const totalPendingByResource: Record<string, number> = {};
  let hasPendingResources = false;
  let hasReadyToCollect = false;

  const buildings: TownBuildingSummary[] = TOWN_BUILDINGS.map((cfg) => {
    const level = Math.max(1, town.levels?.[cfg.id] ?? 1);
    const upgradingItem = town.queues.find((q) => q.buildingId === cfg.id) ?? null;
    const remainSec = upgradingItem ? Math.max(0, Math.ceil((upgradingItem.endAtMs - nowMs) / 1000)) : 0;

    let ratePerHour = 0;
    let pendingAmount = 0;
    if (cfg.category === 'resource' && cfg.produceResource && cfg.baseRatePerHour) {
      ratePerHour = Math.round(cfg.baseRatePerHour * (1 + 0.18 * (level - 1)) * (1 + mansionOutputPct + researchOutputPct));
      const lastAt = town.lastCollectAt?.[cfg.id] ?? nowMs;
      const safeMs = TimeService.getSafeOfflineMs(lastAt, save.lastActiveAt ?? 0, nowMs, TOWN_MAX_OFFLINE_HOURS);
      pendingAmount = Math.floor((safeMs / 3600_000) * ratePerHour);
      if (pendingAmount > 0) {
        hasPendingResources = true;
        totalPendingByResource[cfg.produceResource] =
          (totalPendingByResource[cfg.produceResource] ?? 0) + pendingAmount;
      }
      if (safeMs >= 10 * 60_000 && pendingAmount > 0) {
        hasReadyToCollect = true;
      }
    }

    const baseCost = getTownUpgradeCost(cfg.id, level);
    const discountMult = 1 - researchCostDiscount;
    const upgradeCost = {
      coin: Math.round(baseCost.coin * discountMult),
      wood: Math.round(baseCost.wood * discountMult),
      iron: Math.round(baseCost.iron * discountMult),
    };
    const upgradeDurationSec = getTownUpgradeDurationSec(cfg.id, level);

    let canUpgrade = true;
    let blockReason: string | undefined;
    if (upgradingItem) {
      canUpgrade = false;
      blockReason = '正在建造中';
    } else if (level >= cfg.maxLevel) {
      canUpgrade = false;
      blockReason = '已达满级';
    } else if (cfg.id !== 'mansion' && level >= mansionLv) {
      canUpgrade = false;
      blockReason = `需先将府邸升至 Lv.${level + 1}`;
    } else if (queueBusy) {
      canUpgrade = false;
      blockReason = '建造队列已满';
    }

    return {
      id: cfg.id,
      name: cfg.name,
      category: cfg.category,
      level,
      maxLevel: cfg.maxLevel,
      produceResource: cfg.produceResource,
      ratePerHour,
      pendingAmount,
      upgradingItem,
      remainSec,
      upgradeCost,
      upgradeDurationSec,
      canUpgrade,
      blockReason,
    };
  });

  return {
    maxQueues,
    activeQueues: [...town.queues],
    buildings,
    totalPendingByResource,
    hasPendingResources,
    hasReadyToCollect,
    mansionWallHpPct,
    mansionOutputPct,
  };
}
