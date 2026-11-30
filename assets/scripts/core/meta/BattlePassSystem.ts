import {
  getFreeReward,
  getPaidReward,
  PASS_BUY_LEVEL_GEM,
  PASS_MAX_LEVEL,
  PASS_SEASON_DAYS,
  PASS_TASKS,
  PASS_XP_PER_LEVEL,
  type PassTaskConfig,
} from '../configs/BattlePassConfigs.ts';
import { isPayEnabled } from '../configs/ShopConfigs.ts';
import type { ResourceManager } from '../ResourceManager.ts';
import { TimeService } from '../TimeService.ts';
import type { BattlePassSaveData, PlayerSaveData } from '../types.ts';
import { deliverMailToSave, MAIL_EXPIRE_MS } from './MailSystem.ts';
import { getRankWeekKey } from './RankSystem.ts';

export type PassCellState = 'locked' | 'claimable' | 'claimed' | 'need_pass';

export interface PassRow {
  level: number;
  free: { rewards: Record<string, number>; state: PassCellState };
  /** 付费开关关闭且未购买进阶令时为 null（完全隐藏） */
  paid: { rewards: Record<string, number>; state: PassCellState } | null;
}

export interface PassSummary {
  payEnabled: boolean;
  seasonId: number;
  daysLeft: number;
  level: number;
  maxed: boolean;
  /** 当前等级内已有经验 */
  xpInLevel: number;
  xpPerLevel: number;
  paid: boolean;
  showPaidTrack: boolean;
  rows: PassRow[];
  tasks: Array<{ config: PassTaskConfig; progress: number; done: boolean }>;
  claimableCount: number;
  buyLevelGem: number;
  redDot: boolean;
}

export interface PassActionResult {
  ok: boolean;
  message: string;
  rewards?: Record<string, number>;
  shortage?: { resourceId: string; currentAmount: number; requiredAmount: number };
}

const MAX_XP = PASS_MAX_LEVEL * PASS_XP_PER_LEVEL;

export function ensurePassSave(save: PlayerSaveData): BattlePassSaveData {
  if (!save.pass) {
    save.pass = {
      seasonId: -1,
      xp: 0,
      paid: false,
      claimedFree: [],
      claimedPaid: [],
      taskProgress: {},
      taskDone: {},
      dayKey: 0,
      weekKey: 0,
    };
  }
  const p = save.pass;
  if (!p.claimedFree) p.claimedFree = [];
  if (!p.claimedPaid) p.claimedPaid = [];
  if (!p.taskProgress) p.taskProgress = {};
  if (!p.taskDone) p.taskDone = {};
  return p;
}

export function getPassSeasonId(dayKey: number): number {
  return Math.floor(dayKey / PASS_SEASON_DAYS);
}

export function passLevelFromXp(xp: number): number {
  return Math.min(PASS_MAX_LEVEL, Math.max(0, Math.floor(xp / PASS_XP_PER_LEVEL)));
}

function sumRewards(levels: number[], fn: (lv: number) => Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const lv of levels) {
    for (const [k, v] of Object.entries(fn(lv))) out[k] = (out[k] ?? 0) + v;
  }
  return out;
}

/** 已达成但未领取的等级 */
function unclaimedLevels(level: number, claimed: number[]): number[] {
  const out: number[] = [];
  for (let lv = 1; lv <= level; lv++) if (!claimed.includes(lv)) out.push(lv);
  return out;
}

function addXp(p: BattlePassSaveData, xp: number): void {
  p.xp = Math.min(MAX_XP, p.xp + Math.max(0, Math.floor(xp)));
}

function resetTasks(p: BattlePassSaveData, period: 'daily' | 'weekly'): void {
  for (const t of PASS_TASKS) {
    if (t.period !== period) continue;
    delete p.taskProgress[t.id];
    delete p.taskDone[t.id];
  }
}

/** 记一次任务进度；完成时加经验，每个周期只加一次 */
function applyMetric(p: BattlePassSaveData, metricKey: string, delta: number): void {
  for (const t of PASS_TASKS) {
    if (t.metricKey !== metricKey || p.taskDone[t.id]) continue;
    p.taskProgress[t.id] = (p.taskProgress[t.id] ?? 0) + delta;
    if (p.taskProgress[t.id] >= t.target) {
      p.taskProgress[t.id] = t.target;
      p.taskDone[t.id] = true;
      addXp(p, t.xp);
    }
  }
}

/**
 * 赛季 / 日 / 周滚动：
 * - 赛季号变大：上赛季已达成未领取的奖励转邮件（幂等 mailId），再整体重置；
 * - 跨天：重置每日任务并自动记「每日登录」；跨周：重置每周任务；
 * - 系统时间回退（today < 存档 dayKey）不重置。
 */
export function ensurePassToday(
  save: PlayerSaveData,
  resources: ResourceManager,
  nowMs: number = TimeService.now(),
): BattlePassSaveData {
  const p = ensurePassSave(save);
  const today = TimeService.getBeijingDayKey(nowMs);
  const season = getPassSeasonId(today);

  if (p.seasonId < 0) {
    p.seasonId = season;
  } else if (season > p.seasonId) {
    settleSeasonEnd(save, resources, p, nowMs);
    p.seasonId = season;
    p.xp = 0;
    p.paid = false;
    p.claimedFree = [];
    p.claimedPaid = [];
    p.taskProgress = {};
    p.taskDone = {};
    p.dayKey = 0;
    p.weekKey = 0;
  }

  const week = getRankWeekKey(nowMs);
  if (week > p.weekKey) {
    resetTasks(p, 'weekly');
    p.weekKey = week;
  }
  if (today > p.dayKey) {
    resetTasks(p, 'daily');
    p.dayKey = today;
    applyMetric(p, 'login', 1);
  }
  return p;
}

function settleSeasonEnd(
  save: PlayerSaveData,
  resources: ResourceManager,
  p: BattlePassSaveData,
  nowMs: number,
): void {
  const level = passLevelFromXp(p.xp);
  const free = sumRewards(unclaimedLevels(level, p.claimedFree), getFreeReward);
  const paid = p.paid ? sumRewards(unclaimedLevels(level, p.claimedPaid), getPaidReward) : {};
  const send = (track: 'free' | 'paid', attachments: Record<string, number>, title: string) => {
    if (Object.keys(attachments).length === 0) return;
    deliverMailToSave(
      save,
      resources,
      {
        mailId: `pass_s${p.seasonId}_${track}`,
        type: 'activity',
        title,
        content: `第 ${p.seasonId + 1} 赛季「新官上任」已结束，您有已达成但未领取的奖励，已随信补发，请查收。`,
        sender: '主城内政官',
        attachments,
        createdAt: nowMs,
        expireAt: nowMs + MAIL_EXPIRE_MS,
      },
      nowMs,
    );
  };
  send('free', free, '战令赛季奖励补发（免费轨）');
  send('paid', paid, '战令赛季奖励补发（进阶轨）');
}

/** 任务埋点（挂在 PlayerStore.recordDailyMetric 上） */
export function recordPassMetric(
  save: PlayerSaveData,
  resources: ResourceManager,
  metricKey: string,
  delta: number,
  nowMs: number = TimeService.now(),
): void {
  const p = ensurePassToday(save, resources, nowMs);
  applyMetric(p, metricKey, Math.max(1, Math.floor(delta)));
}

function cellState(level: number, curLevel: number, claimed: number[], needPass: boolean): PassCellState {
  if (claimed.includes(level)) return 'claimed';
  if (level > curLevel) return 'locked';
  return needPass ? 'need_pass' : 'claimable';
}

function countClaimable(p: BattlePassSaveData): number {
  const lv = passLevelFromXp(p.xp);
  let n = unclaimedLevels(lv, p.claimedFree).length;
  if (p.paid) n += unclaimedLevels(lv, p.claimedPaid).length;
  return n;
}

/** 只读红点：有可领奖励（赛季已变更时视为 0，奖励会转邮件） */
export function passHasRedDot(save: PlayerSaveData, nowMs: number = TimeService.now()): boolean {
  const p = ensurePassSave(save);
  const season = getPassSeasonId(TimeService.getBeijingDayKey(nowMs));
  if (p.seasonId >= 0 && season > p.seasonId) return false;
  return countClaimable(p) > 0;
}

export function buildPassSummary(
  save: PlayerSaveData,
  resources: ResourceManager,
  nowMs: number = TimeService.now(),
): PassSummary {
  const p = ensurePassToday(save, resources, nowMs);
  const today = TimeService.getBeijingDayKey(nowMs);
  const level = passLevelFromXp(p.xp);
  const maxed = level >= PASS_MAX_LEVEL;
  const showPaid = isPayEnabled() || p.paid;
  const rows: PassRow[] = [];
  for (let lv = 1; lv <= PASS_MAX_LEVEL; lv++) {
    rows.push({
      level: lv,
      free: { rewards: getFreeReward(lv), state: cellState(lv, level, p.claimedFree, false) },
      paid: showPaid
        ? { rewards: getPaidReward(lv), state: cellState(lv, level, p.claimedPaid, !p.paid) }
        : null,
    });
  }
  return {
    payEnabled: isPayEnabled(),
    seasonId: p.seasonId,
    daysLeft: PASS_SEASON_DAYS - (today % PASS_SEASON_DAYS),
    level,
    maxed,
    xpInLevel: maxed ? PASS_XP_PER_LEVEL : p.xp % PASS_XP_PER_LEVEL,
    xpPerLevel: PASS_XP_PER_LEVEL,
    paid: p.paid,
    showPaidTrack: showPaid,
    rows,
    tasks: PASS_TASKS.map((t) => ({
      config: t,
      progress: Math.min(t.target, p.taskProgress[t.id] ?? 0),
      done: Boolean(p.taskDone[t.id]),
    })),
    claimableCount: countClaimable(p),
    buyLevelGem: PASS_BUY_LEVEL_GEM,
    redDot: countClaimable(p) > 0,
  };
}

export function claimPassReward(
  save: PlayerSaveData,
  resources: ResourceManager,
  track: 'free' | 'paid',
  level: number,
  nowMs: number = TimeService.now(),
): PassActionResult {
  const p = ensurePassToday(save, resources, nowMs);
  const lv = Math.floor(level);
  if (!Number.isInteger(lv) || lv < 1 || lv > PASS_MAX_LEVEL) return { ok: false, message: '等级不存在' };
  if (track === 'paid' && !p.paid) return { ok: false, message: '需先购买进阶令' };
  if (lv > passLevelFromXp(p.xp)) return { ok: false, message: '等级未达成' };
  const claimed = track === 'free' ? p.claimedFree : p.claimedPaid;
  if (claimed.includes(lv)) return { ok: false, message: '该奖励已领取' };
  const rewards = track === 'free' ? getFreeReward(lv) : getPaidReward(lv);
  claimed.push(lv);
  resources.add(rewards, `pass_${track}_${lv}`, true);
  return { ok: true, message: `领取第 ${lv} 级奖励成功`, rewards };
}

export function claimAllPass(
  save: PlayerSaveData,
  resources: ResourceManager,
  nowMs: number = TimeService.now(),
): PassActionResult {
  const p = ensurePassToday(save, resources, nowMs);
  const level = passLevelFromXp(p.xp);
  const freeLv = unclaimedLevels(level, p.claimedFree);
  const paidLv = p.paid ? unclaimedLevels(level, p.claimedPaid) : [];
  if (freeLv.length === 0 && paidLv.length === 0) return { ok: false, message: '暂无可领取的奖励' };
  const rewards = {
    ...sumRewards(freeLv, getFreeReward),
  } as Record<string, number>;
  for (const [k, v] of Object.entries(sumRewards(paidLv, getPaidReward))) rewards[k] = (rewards[k] ?? 0) + v;
  p.claimedFree.push(...freeLv);
  p.claimedPaid.push(...paidLv);
  resources.add(rewards, 'pass_claim_all', true);
  return { ok: true, message: `一键领取 ${freeLv.length + paidLv.length} 份奖励成功`, rewards };
}

/** 元宝买级：一次一级，满级拒绝 */
export function buyPassLevel(
  save: PlayerSaveData,
  resources: ResourceManager,
  nowMs: number = TimeService.now(),
): PassActionResult {
  const p = ensurePassToday(save, resources, nowMs);
  const level = passLevelFromXp(p.xp);
  if (level >= PASS_MAX_LEVEL) return { ok: false, message: '已满级' };
  const res = resources.spend({ gem: PASS_BUY_LEVEL_GEM }, 'pass_buy_level');
  if (!res.ok) {
    return {
      ok: false,
      message: '元宝不足',
      shortage: {
        resourceId: 'gem',
        currentAmount: res.currentAmount ?? resources.get('gem'),
        requiredAmount: PASS_BUY_LEVEL_GEM,
      },
    };
  }
  p.xp = Math.min(MAX_XP, (level + 1) * PASS_XP_PER_LEVEL);
  return { ok: true, message: `升至第 ${level + 1} 级` };
}

/** 解锁本赛季进阶轨（由 4.7 订单发货调用） */
export function unlockPaidTrack(
  save: PlayerSaveData,
  resources: ResourceManager,
  nowMs: number = TimeService.now(),
): void {
  const p = ensurePassToday(save, resources, nowMs);
  p.paid = true;
}
