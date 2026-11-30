import {
  ACTIVITY_CONFIGS,
  ACTIVITY_MAP,
  type ActivityConfig,
  type ActivityMilestoneConfig,
  type ActivityTaskConfig,
} from '../configs/ActivityConfigs.ts';
import type { ResourceManager } from '../ResourceManager.ts';
import { TimeService } from '../TimeService.ts';
import type { ActivitySaveData, ActivityStateSave, PlayerSaveData } from '../types.ts';
import { deliverMailToSave, MAIL_EXPIRE_MS } from './MailSystem.ts';

const DAY_MS = 86400_000;

export type ActivityPhase = 'upcoming' | 'active' | 'grace' | 'ended';

export interface ActivityWindow {
  phase: ActivityPhase;
  /** 当前第几天（1 起；未开始为 0；宽限期 > 任务天数） */
  day: number;
  daysTotal: number;
  /** 当前阶段剩余天数（含今天） */
  daysLeft: number;
}

export interface ActivityTaskView {
  config: ActivityTaskConfig;
  unlocked: boolean;
  progress: number;
  done: boolean;
  claimed: boolean;
  claimable: boolean;
}

export interface ActivityMilestoneView {
  config: ActivityMilestoneConfig;
  reached: boolean;
  claimed: boolean;
  claimable: boolean;
}

export interface ActivitySummary {
  id: string;
  name: string;
  window: ActivityWindow;
  points: number;
  maxPoints: number;
  tasks: ActivityTaskView[];
  milestones: ActivityMilestoneView[];
  claimableCount: number;
  /** 每一天是否有可领任务（页签红点） */
  dayClaimable: boolean[];
  redDot: boolean;
}

export interface ActivityEntry {
  id: string;
  name: string;
  iconKey: string;
  shortTag: string;
  accentHex: string;
  phase: ActivityPhase;
  redDot: boolean;
}

export interface ActivityActionResult {
  ok: boolean;
  message: string;
  rewards?: Record<string, number>;
}

/** 达成型任务的只读求值表 */
export const REACH_EVALUATORS: Record<string, (save: PlayerSaveData) => number> = {
  stage_cleared: (s) => Math.max(0, Math.floor(s.maxClearedStage ?? 0)),
  hero_count: (s) => Object.keys(s.heroes ?? {}).length,
  mansion_level: (s) => Math.max(1, Math.floor(s.town?.levels?.mansion ?? 1)),
  wall_level: (s) => Math.max(1, Math.floor(s.wall?.lv ?? s.wallLevel ?? 1)),
};

export function ensureActivitySave(save: PlayerSaveData): ActivitySaveData {
  if (!save.activity || !save.activity.states) save.activity = { states: {} };
  return save.activity;
}

export function ensureActivityState(save: PlayerSaveData, id: string): ActivityStateSave {
  const a = ensureActivitySave(save);
  if (!a.states[id]) a.states[id] = { taskProgress: {}, taskClaimed: [], milestoneClaimed: [], settled: false };
  const st = a.states[id];
  if (!st.taskProgress) st.taskProgress = {};
  if (!st.taskClaimed) st.taskClaimed = [];
  if (!st.milestoneClaimed) st.milestoneClaimed = [];
  return st;
}

/** 活动时间窗（北京时间；缺 createdAt 视为已结束；回退到创角前视为未开始） */
export function getActivityWindow(
  cfg: ActivityConfig,
  save: PlayerSaveData,
  nowMs: number = TimeService.now(),
): ActivityWindow {
  const t = cfg.time;
  if (t.mode === 'since_create') {
    if (!save.createdAt) return { phase: 'ended', day: 0, daysTotal: t.days, daysLeft: 0 };
    const startDay = TimeService.getBeijingDayKey(save.createdAt);
    const today = TimeService.getBeijingDayKey(nowMs);
    const day = today - startDay + 1;
    if (day < 1) return { phase: 'upcoming', day: 0, daysTotal: t.days, daysLeft: t.days };
    if (day <= t.days) return { phase: 'active', day, daysTotal: t.days, daysLeft: t.days - day + 1 };
    if (day <= t.days + t.graceDays) {
      return { phase: 'grace', day, daysTotal: t.days, daysLeft: t.days + t.graceDays - day + 1 };
    }
    return { phase: 'ended', day, daysTotal: t.days, daysLeft: 0 };
  }
  const daysTotal = Math.max(1, Math.ceil((t.endAt - t.startAt) / DAY_MS));
  if (nowMs < t.startAt) return { phase: 'upcoming', day: 0, daysTotal, daysLeft: daysTotal };
  if (nowMs < t.endAt) {
    return {
      phase: 'active',
      day: Math.floor((nowMs - t.startAt) / DAY_MS) + 1,
      daysTotal,
      daysLeft: Math.max(1, Math.ceil((t.endAt - nowMs) / DAY_MS)),
    };
  }
  if (nowMs < t.endAt + t.graceMs) {
    return { phase: 'grace', day: daysTotal + 1, daysTotal, daysLeft: Math.max(1, Math.ceil((t.endAt + t.graceMs - nowMs) / DAY_MS)) };
  }
  return { phase: 'ended', day: daysTotal + 1, daysTotal, daysLeft: 0 };
}

function isUnlocked(task: ActivityTaskConfig, win: ActivityWindow): boolean {
  return win.phase === 'grace' ? true : win.phase === 'active' && task.day <= win.day;
}

/** 只读：某任务当前进度（达成型取 存档记录 与 现状 的较大值） */
function currentProgress(
  save: PlayerSaveData,
  task: ActivityTaskConfig,
  st: ActivityStateSave,
  win: ActivityWindow,
): number {
  const stored = st.taskProgress[task.id] ?? 0;
  if (task.kind === 'reach' && win.phase === 'active' && isUnlocked(task, win)) {
    const ev = REACH_EVALUATORS[task.metricKey];
    return Math.min(task.target, Math.max(stored, ev ? ev(save) : 0));
  }
  return Math.min(task.target, stored);
}

/** 把达成型任务的当前值写入存档（仅活动期、已解锁） */
function refreshReach(save: PlayerSaveData, cfg: ActivityConfig, st: ActivityStateSave, win: ActivityWindow): void {
  if (win.phase !== 'active') return;
  for (const t of cfg.tasks) {
    if (t.kind !== 'reach' || !isUnlocked(t, win)) continue;
    st.taskProgress[t.id] = currentProgress(save, t, st, win);
  }
}

function pointsOf(cfg: ActivityConfig, st: ActivityStateSave): number {
  return cfg.tasks.filter((t) => st.taskClaimed.includes(t.id)).reduce((s, t) => s + t.points, 0);
}

function mergeInto(target: Record<string, number>, add: Record<string, number>): void {
  for (const [k, v] of Object.entries(add)) target[k] = (target[k] ?? 0) + v;
}

/** 活动结束结算：已达成未领取的任务与已达到未领取的里程碑合并为一封邮件（幂等） */
export function settleActivityEnd(
  save: PlayerSaveData,
  resources: ResourceManager,
  cfg: ActivityConfig,
  nowMs: number = TimeService.now(),
): boolean {
  const win = getActivityWindow(cfg, save, nowMs);
  if (win.phase !== 'ended') return false;
  const st = ensureActivityState(save, cfg.id);
  if (st.settled) return false;
  st.settled = true;

  const attachments: Record<string, number> = {};
  let points = pointsOf(cfg, st);
  for (const t of cfg.tasks) {
    if (st.taskClaimed.includes(t.id)) continue;
    if ((st.taskProgress[t.id] ?? 0) >= t.target) {
      mergeInto(attachments, t.rewards);
      points += t.points;
    }
  }
  for (const m of cfg.milestones) {
    if (points >= m.points && !st.milestoneClaimed.includes(m.points)) mergeInto(attachments, m.rewards);
  }
  if (Object.keys(attachments).length === 0) return true;
  deliverMailToSave(
    save,
    resources,
    {
      mailId: `act_${cfg.id}_end`,
      type: 'activity',
      title: cfg.endMailTitle,
      content: `「${cfg.name}」活动已结束，您有已达成但未领取的奖励，已随信补发，请查收。`,
      sender: '主城内政官',
      attachments,
      createdAt: nowMs,
      expireAt: nowMs + MAIL_EXPIRE_MS,
    },
    nowMs,
  );
  return true;
}

/** 任务埋点（挂在 PlayerStore.recordDailyMetric 上）：仅活动期、已解锁、未完成的累计型任务记分，不补记 */
export function recordActivityMetric(
  save: PlayerSaveData,
  metricKey: string,
  delta: number,
  nowMs: number = TimeService.now(),
): void {
  for (const cfg of ACTIVITY_CONFIGS) {
    if (!cfg.enabled) continue;
    const win = getActivityWindow(cfg, save, nowMs);
    if (win.phase !== 'active') continue;
    const st = ensureActivityState(save, cfg.id);
    for (const t of cfg.tasks) {
      if (t.kind !== 'count' || t.metricKey !== metricKey || !isUnlocked(t, win)) continue;
      const cur = st.taskProgress[t.id] ?? 0;
      if (cur >= t.target) continue;
      st.taskProgress[t.id] = Math.min(t.target, cur + Math.max(1, Math.floor(delta)));
    }
  }
}

export function buildActivitySummary(
  save: PlayerSaveData,
  resources: ResourceManager,
  id: string,
  nowMs: number = TimeService.now(),
): ActivitySummary | null {
  const cfg = ACTIVITY_MAP[id];
  if (!cfg || !cfg.enabled) return null;
  const win = getActivityWindow(cfg, save, nowMs);
  if (win.phase === 'ended') settleActivityEnd(save, resources, cfg, nowMs);
  const st = ensureActivityState(save, id);
  refreshReach(save, cfg, st, win);

  const points = pointsOf(cfg, st);
  const canClaimTasks = win.phase === 'active' || win.phase === 'grace';
  const tasks: ActivityTaskView[] = cfg.tasks.map((t) => {
    const unlocked = isUnlocked(t, win);
    const progress = currentProgress(save, t, st, win);
    const done = progress >= t.target;
    const claimed = st.taskClaimed.includes(t.id);
    return { config: t, unlocked, progress, done, claimed, claimable: canClaimTasks && unlocked && done && !claimed };
  });
  const milestones: ActivityMilestoneView[] = cfg.milestones.map((m) => {
    const reached = points >= m.points;
    const claimed = st.milestoneClaimed.includes(m.points);
    return { config: m, reached, claimed, claimable: canClaimTasks && reached && !claimed };
  });
  const dayClaimable: boolean[] = [];
  for (let d = 1; d <= win.daysTotal; d++) dayClaimable.push(tasks.some((t) => t.config.day === d && t.claimable));
  const claimableCount = tasks.filter((t) => t.claimable).length + milestones.filter((m) => m.claimable).length;
  return {
    id,
    name: cfg.name,
    window: win,
    points,
    maxPoints: cfg.tasks.reduce((s, t) => s + t.points, 0),
    tasks,
    milestones,
    claimableCount,
    dayClaimable,
    redDot: claimableCount > 0,
  };
}

/** 首页入口列表：仅活动期/领奖期显示；顺带结算已结束的活动 */
export function buildActivityEntries(
  save: PlayerSaveData,
  resources: ResourceManager,
  nowMs: number = TimeService.now(),
): { entries: ActivityEntry[]; dirty: boolean } {
  const entries: ActivityEntry[] = [];
  let dirty = false;
  for (const cfg of ACTIVITY_CONFIGS) {
    if (!cfg.enabled) continue;
    const win = getActivityWindow(cfg, save, nowMs);
    if (win.phase === 'ended') {
      if (settleActivityEnd(save, resources, cfg, nowMs)) dirty = true;
      continue;
    }
    if (win.phase === 'upcoming') continue;
    const sum = buildActivitySummary(save, resources, cfg.id, nowMs);
    if (!sum) continue;
    entries.push({
      id: cfg.id,
      name: cfg.name,
      iconKey: cfg.iconKey,
      shortTag: cfg.shortTag,
      accentHex: cfg.accentHex,
      phase: win.phase,
      redDot: sum.redDot,
    });
  }
  return { entries, dirty };
}

/** 只读红点：任一活动有可领任务或里程碑（不修改存档） */
export function activityHasRedDot(save: PlayerSaveData, nowMs: number = TimeService.now()): boolean {
  for (const cfg of ACTIVITY_CONFIGS) {
    if (!cfg.enabled) continue;
    const win = getActivityWindow(cfg, save, nowMs);
    if (win.phase !== 'active' && win.phase !== 'grace') continue;
    const st = save.activity?.states?.[cfg.id] ?? { taskProgress: {}, taskClaimed: [], milestoneClaimed: [], settled: false };
    const points = pointsOf(cfg, st);
    for (const t of cfg.tasks) {
      if (st.taskClaimed.includes(t.id)) continue;
      if (isUnlocked(t, win) && currentProgress(save, t, st, win) >= t.target) return true;
    }
    for (const m of cfg.milestones) {
      if (points >= m.points && !st.milestoneClaimed.includes(m.points)) return true;
    }
  }
  return false;
}

export function claimActivityTask(
  save: PlayerSaveData,
  resources: ResourceManager,
  id: string,
  taskId: string,
  nowMs: number = TimeService.now(),
): ActivityActionResult {
  const cfg = ACTIVITY_MAP[id];
  if (!cfg || !cfg.enabled) return { ok: false, message: '活动不存在' };
  const win = getActivityWindow(cfg, save, nowMs);
  if (win.phase !== 'active' && win.phase !== 'grace') return { ok: false, message: '活动已结束' };
  const task = cfg.tasks.find((t) => t.id === taskId);
  if (!task) return { ok: false, message: '任务不存在' };
  if (!isUnlocked(task, win)) return { ok: false, message: `第 ${task.day} 天开启` };
  const st = ensureActivityState(save, id);
  refreshReach(save, cfg, st, win);
  if (st.taskClaimed.includes(taskId)) return { ok: false, message: '该任务奖励已领取' };
  if (currentProgress(save, task, st, win) < task.target) return { ok: false, message: '任务未完成' };
  st.taskClaimed.push(taskId);
  resources.add(task.rewards, `activity_${id}_${taskId}`, true);
  return { ok: true, message: `领取成功：${task.rewardDesc}`, rewards: { ...task.rewards } };
}

export function claimActivityMilestone(
  save: PlayerSaveData,
  resources: ResourceManager,
  id: string,
  points: number,
  nowMs: number = TimeService.now(),
): ActivityActionResult {
  const cfg = ACTIVITY_MAP[id];
  if (!cfg || !cfg.enabled) return { ok: false, message: '活动不存在' };
  const win = getActivityWindow(cfg, save, nowMs);
  if (win.phase !== 'active' && win.phase !== 'grace') return { ok: false, message: '活动已结束' };
  const m = cfg.milestones.find((x) => x.points === points);
  if (!m) return { ok: false, message: '宝箱不存在' };
  const st = ensureActivityState(save, id);
  const have = pointsOf(cfg, st);
  if (have < m.points) return { ok: false, message: `还差 ${m.points - have} 分` };
  if (st.milestoneClaimed.includes(m.points)) return { ok: false, message: '该宝箱已领取' };
  st.milestoneClaimed.push(m.points);
  resources.add(m.rewards, `activity_${id}_ms_${m.points}`, true);
  return { ok: true, message: `领取宝箱成功：${m.rewardDesc}`, rewards: { ...m.rewards } };
}

/** 一键领取：先所有可领任务，再所有已达成宝箱 */
export function claimAllActivity(
  save: PlayerSaveData,
  resources: ResourceManager,
  id: string,
  nowMs: number = TimeService.now(),
): ActivityActionResult {
  const sum = buildActivitySummary(save, resources, id, nowMs);
  if (!sum) return { ok: false, message: '活动不存在' };
  if (sum.window.phase !== 'active' && sum.window.phase !== 'grace') return { ok: false, message: '活动已结束' };
  const total: Record<string, number> = {};
  let count = 0;
  for (const t of sum.tasks) {
    if (!t.claimable) continue;
    const r = claimActivityTask(save, resources, id, t.config.id, nowMs);
    if (r.ok && r.rewards) {
      mergeInto(total, r.rewards);
      count += 1;
    }
  }
  const after = buildActivitySummary(save, resources, id, nowMs);
  for (const m of after?.milestones ?? []) {
    if (!m.claimable) continue;
    const r = claimActivityMilestone(save, resources, id, m.config.points, nowMs);
    if (r.ok && r.rewards) {
      mergeInto(total, r.rewards);
      count += 1;
    }
  }
  if (count === 0) return { ok: false, message: '暂无可领取的奖励' };
  return { ok: true, message: `一键领取 ${count} 份奖励成功`, rewards: total };
}
