import {
  DAILY_ACTIVITY_CHESTS,
  DAILY_TASK_CONFIGS,
  MONTHLY_30DAY_SIGNIN,
  NEWBIE_7DAY_SIGNIN,
} from '../configs/DailyTaskConfigs.ts';
import type { DailyTaskSummary, PlayerSaveData, SigninSummary } from '../types.ts';
import { TimeService } from '../TimeService.ts';

export function evaluateDailyTaskSummary(save: PlayerSaveData): DailyTaskSummary {
  const progressMap = save.daily?.taskProgress ?? { login: 1 };
  const claimedSet = new Set(save.daily?.taskClaimed ?? []);
  const chestClaimedSet = new Set(save.daily?.chestClaimed ?? []);
  const activity = save.daily?.activity ?? 0;

  let claimableTaskCount = 0;
  const tasks = DAILY_TASK_CONFIGS.map((cfg) => {
    const rawProg = progressMap[cfg.id] ?? progressMap[cfg.metricKey] ?? (cfg.metricKey === 'login' ? 1 : 0);
    const progress = Math.min(cfg.target, Math.max(0, Math.floor(rawProg)));
    const completed = progress >= cfg.target;
    const claimed = claimedSet.has(cfg.id);
    if (completed && !claimed) claimableTaskCount += 1;
    return { config: cfg, progress, completed, claimed };
  });

  let claimableChestCount = 0;
  const chests = DAILY_ACTIVITY_CHESTS.map((c) => {
    const reached = activity >= c.threshold;
    const claimed = chestClaimedSet.has(c.threshold);
    if (reached && !claimed) claimableChestCount += 1;
    return { ...c, reached, claimed };
  });

  return {
    activity,
    maxActivity: 120,
    tasks,
    chests,
    claimableTaskCount,
    claimableChestCount,
    totalClaimable: claimableTaskCount + claimableChestCount,
  };
}

export function evaluateSigninSummary(
  save: PlayerSaveData,
  todayKey: number = TimeService.getBeijingDayKey(),
): SigninSummary {
  const signin = save.signin ?? {
    loginDays: 1,
    lastLoginDayKey: todayKey,
    newbieClaimed: [],
    monthlyCycleCount: 0,
    monthlySignedDays: 0,
    monthlyLastSignDayKey: 0,
  };

  const loginDays = Math.max(1, signin.loginDays);
  const newbieSet = new Set(signin.newbieClaimed ?? []);
  const newbieClaimableDays: number[] = [];

  const newbieItems = NEWBIE_7DAY_SIGNIN.map((it) => {
    const unlocked = loginDays >= it.day;
    const claimed = newbieSet.has(it.day);
    if (unlocked && !claimed) newbieClaimableDays.push(it.day);
    return { ...it, unlocked, claimed };
  });

  const newbieAllClaimed = newbieItems.every((x) => x.claimed);
  const monthlySignedDays = Math.max(0, Math.min(30, signin.monthlySignedDays));
  const monthlyCanSignToday = signin.monthlyLastSignDayKey < todayKey;
  const targetDay = monthlyCanSignToday ? monthlySignedDays + 1 : monthlySignedDays;

  // 漏签天数：累计登录天数 > 已签天数（当前周期内）且今日已签完后仍有差额
  const cycleBaseline = signin.monthlyCycleCount * 30;
  const expectedSigned = Math.min(30, Math.max(0, loginDays - cycleBaseline));
  const monthlyMakeupCount = Math.max(0, expectedSigned - monthlySignedDays - (monthlyCanSignToday ? 1 : 0));

  const monthlyItems = MONTHLY_30DAY_SIGNIN.map((it) => ({
    ...it,
    signed: it.day <= monthlySignedDays,
    isToday: monthlyCanSignToday && it.day === targetDay,
  }));

  return {
    loginDays,
    newbieItems,
    newbieClaimableDays,
    newbieAllClaimed,
    monthlySignedDays,
    monthlyCycleCount: signin.monthlyCycleCount,
    monthlyCanSignToday,
    monthlyMakeupCount,
    monthlyItems,
    totalClaimable: newbieClaimableDays.length + (monthlyCanSignToday ? 1 : 0),
  };
}
