import { HERO_CONFIGS } from '../configs/HeroConfigs.ts';
import {
  PATROL_EVENT_CONFIGS,
  PATROL_EVENT_MAP,
  type PatrolEventConfig,
} from '../configs/IdleEventConfigs.ts';
import type { ResourceManager } from '../ResourceManager.ts';
import { TimeService } from '../TimeService.ts';
import { getVipIdleHours } from '../configs/ShopConfigs.ts';
import { getResearchIdleCapHours } from './ResearchSystem.ts';
import type { PlayerSaveData } from '../types.ts';

export const IDLE_BASE_CAP_HOURS = 8;
export const IDLE_MAX_CAP_HOURS = 12;
export const FAST_IDLE_MINUTES = 120; // 快速挂机单次发放 2 小时收益
export const FAST_IDLE_AD_DAILY_LIMIT = 3;
export const FAST_IDLE_GEM_DAILY_LIMIT = 3;
export const FAST_IDLE_GEM_COST = 60;
export const PATROL_MIN_MINUTES = 240; // 累积 ≥ 4 小时才可能触发巡城事件
export const PATROL_TRIGGER_CHANCE = 0.2;

export interface IdlePreviewInfo {
  capHours: number;
  capMs: number;
  safeMs: number;
  effectiveMinutes: number;
  isFull: boolean;
  canClaim: boolean;
  stageFactor: number;
  coinPerHour: number;
  foodPerHour: number;
  tierTokenPerHour: number;
  coin: number;
  food: number;
  tierToken: number;
  fullHours: number;
}

/**
 * 计算当前玩家挂机上限小时数（P0 默认 8 小时；预留爵位/研究/VIP 扩展，封顶 12 小时）
 */
export function getIdleCapHours(
  save: PlayerSaveData,
  bonus?: { nobilityHours?: number; researchHours?: number; vipHours?: number },
): number {
  const nobilityH = bonus?.nobilityHours ?? Math.max(0, (save.profile?.nobility ?? 1) - 1) * 0;
  const researchH = bonus?.researchHours ?? getResearchIdleCapHours(save);
  const vipH = bonus?.vipHours ?? getVipIdleHours(save.profile?.vip ?? 0);
  return Math.min(IDLE_MAX_CAP_HOURS, IDLE_BASE_CAP_HOURS + nobilityH + researchH + vipH);
}

/**
 * 按固定分钟数计算 V1 挂机收益（供普通领取与快速挂机共用）
 * - coinPerMin = 30 + 6 * n
 * - foodPerMin = 15 + 3 * n
 * - tierTokenChancePerMin = n >= 6 ? 0.02 : 0（第 2 章起稳定产出）
 * - 每满 1 小时 25% 概率额外掉 1~2 个随机英雄魂
 */
export function calcFixedMinutesIdleRewards(
  maxClearedStage: number,
  minutes: number,
  rng: () => number = Math.random,
): {
  minutes: number;
  coin: number;
  food: number;
  tierToken: number;
  bonusSouls: Record<string, number>;
  rewards: Record<string, number>;
} {
  const mins = Math.max(0, Math.floor(minutes));
  if (mins <= 0) {
    return { minutes: 0, coin: 0, food: 0, tierToken: 0, bonusSouls: {}, rewards: {} };
  }

  const n = Math.max(1, maxClearedStage);
  const coinPerMin = 30 + 6 * n;
  const foodPerMin = 15 + 3 * n;
  const coin = Math.round(mins * coinPerMin);
  const food = Math.round(mins * foodPerMin);
  const tierToken = n >= 6 ? Math.floor(mins * 0.02) : 0;

  const rewards: Record<string, number> = { coin, food };
  if (tierToken > 0) rewards.tier_token = tierToken;

  const bonusSouls: Record<string, number> = {};
  const fullHours = Math.floor(mins / 60);
  for (let h = 0; h < fullHours; h++) {
    if (rng() < 0.25 && HERO_CONFIGS.length > 0) {
      const idx = Math.floor(rng() * HERO_CONFIGS.length) % HERO_CONFIGS.length;
      const heroId = HERO_CONFIGS[idx].id;
      const qty = rng() < 0.5 ? 1 : 2;
      const soulKey = `soul_${heroId}`;
      bonusSouls[soulKey] = (bonusSouls[soulKey] ?? 0) + qty;
      rewards[soulKey] = (rewards[soulKey] ?? 0) + qty;
    }
  }

  return { minutes: mins, coin, food, tierToken, bonusSouls, rewards };
}

/** 预览当前挂机累积状态与预计可领收益（强依赖 TimeService 防回退） */
export function previewIdleRewards(
  save: PlayerSaveData,
  nowMs: number = TimeService.now(),
): IdlePreviewInfo {
  const capHours = getIdleCapHours(save);
  const capMs = capHours * 3600_000;
  const lastClaimMs = save.idle?.lastClaimAt ?? save.lastIdleClaimMs ?? nowMs;
  const safeMs = TimeService.getSafeOfflineMs(lastClaimMs, save.lastActiveAt ?? 0, nowMs, capHours);
  const effectiveMinutes = Math.min(capHours * 60, Math.floor(safeMs / 60_000));

  const n = Math.max(1, save.maxClearedStage ?? 0);
  const coinPerHour = (30 + 6 * n) * 60;
  const foodPerHour = (15 + 3 * n) * 60;
  const tierTokenPerHour = n >= 6 ? Number((60 * 0.02).toFixed(1)) : 0;

  const coin = Math.round(effectiveMinutes * (30 + 6 * n));
  const food = Math.round(effectiveMinutes * (15 + 3 * n));
  const tierToken = n >= 6 ? Math.floor(effectiveMinutes * 0.02) : 0;

  return {
    capHours,
    capMs,
    safeMs,
    effectiveMinutes,
    isFull: safeMs >= capMs,
    canClaim: effectiveMinutes >= 1,
    stageFactor: n,
    coinPerHour,
    foodPerHour,
    tierTokenPerHour,
    coin,
    food,
    tierToken,
    fullHours: Math.floor(effectiveMinutes / 60),
  };
}

/** 格式化挂机累积时长 HH:MM:SS */
export function formatIdleDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const pad = (v: number) => (v < 10 ? `0${v}` : `${v}`);
  return `${pad(h)}:${pad(m)}:${pad(s)}`;
}

/**
 * 判定并抽取巡城典故事件（仅累积 ≥ 4 小时领取时以 20% 概率触发，避免与上次连重）
 */
export function rollPatrolEvent(
  effectiveMinutes: number,
  lastEventId?: string,
  rng: () => number = Math.random,
): PatrolEventConfig | null {
  if (effectiveMinutes < PATROL_MIN_MINUTES) return null;
  if (rng() >= PATROL_TRIGGER_CHANCE) return null;
  const pool = PATROL_EVENT_CONFIGS.filter((e) => e.id !== lastEventId);
  const list = pool.length > 0 ? pool : PATROL_EVENT_CONFIGS;
  const idx = Math.floor(rng() * list.length) % list.length;
  return list[idx];
}

/** 结算巡城典故二选一选项（原子扣费并立即发奖） */
export function resolvePatrolEventChoice(
  resources: ResourceManager,
  eventId: string,
  choiceIndex: 0 | 1,
): {
  ok: boolean;
  message: string;
  outcomeText?: string;
  rewards?: Record<string, number>;
  missingId?: string;
  currentAmount?: number;
  requiredAmount?: number;
} {
  const ev = PATROL_EVENT_MAP[eventId];
  if (!ev) return { ok: false, message: '未知巡城事件' };
  const choice = ev.choices[choiceIndex];
  if (!choice) return { ok: false, message: '无效选项' };

  if (choice.cost && Object.keys(choice.cost).length > 0) {
    const spend = resources.spend(choice.cost, `patrol_${eventId}_${choiceIndex}`, true);
    if (!spend.ok) {
      return {
        ok: false,
        message: '资源不足，无法选择该项',
        missingId: spend.missingId,
        currentAmount: spend.currentAmount,
        requiredAmount: spend.requiredAmount,
      };
    }
  }

  resources.add(choice.rewards, `patrol_reward_${eventId}_${choiceIndex}`, true);
  return {
    ok: true,
    message: `获得：${choice.rewardText}`,
    outcomeText: choice.outcomeText,
    rewards: choice.rewards,
  };
}
