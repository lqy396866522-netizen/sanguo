import { STAGE_CONFIGS } from '../configs/StageConfigs.ts';
import { TimeService } from '../TimeService.ts';
import type { CloudMetaSaveData, MailItem, RankBoardId, RankEntry } from '../types.ts';
import { MAIL_EXPIRE_MS } from './MailSystem.ts';

export const RANK_BOARDS: RankBoardId[] = ['power', 'stage'];
export const RANK_BOARD_LABELS: Record<RankBoardId, string> = { power: '战力榜', stage: '主线榜' };
export const RANK_TOP_LIMIT = 100;
export const RANK_MAX_POWER = 1_000_000_000;
export const RANK_SUBMIT_INTERVAL_MS = 30_000;
export const RANK_REFRESH_COOLDOWN_MS = 5_000;

export interface RankRewardTier {
  minRank: number;
  maxRank: number;
  attachments: Record<string, number>;
}

export const RANK_REWARD_TIERS: RankRewardTier[] = [
  { minRank: 1, maxRank: 1, attachments: { gem: 500, recruit_token: 5 } },
  { minRank: 2, maxRank: 3, attachments: { gem: 300, recruit_token: 3 } },
  { minRank: 4, maxRank: 10, attachments: { gem: 200, recruit_token: 2 } },
  { minRank: 11, maxRank: 50, attachments: { gem: 100, recruit_token: 1 } },
  { minRank: 51, maxRank: 100, attachments: { gem: 50 } },
];

/** 北京时间周键：每周一 0:00 起算（1970-01-01 为周四，故 +3） */
export function getRankWeekKey(nowMs: number = TimeService.now()): number {
  return Math.floor((TimeService.getBeijingDayKey(nowMs) + 3) / 7);
}

/** 本周剩余天数（含今天，1~7） */
export function getWeekRemainDays(nowMs: number = TimeService.now()): number {
  return 7 - ((TimeService.getBeijingDayKey(nowMs) + 3) % 7);
}

/** 上报分值合法性：正整数，且不超过战力上限 / 关卡总数 */
export function isValidRankScore(board: RankBoardId, score: number): boolean {
  if (!Number.isFinite(score) || !Number.isInteger(score) || score <= 0) return false;
  if (board === 'power') return score <= RANK_MAX_POWER;
  return score <= STAGE_CONFIGS.length;
}

/** 上报节流：分值有变化且距上次成功上报 ≥ 30 秒（force 跳过时间节流但仍要求分值变化） */
export function shouldSubmitRank(
  meta: CloudMetaSaveData,
  board: RankBoardId,
  score: number,
  nowMs: number,
  force = false,
): boolean {
  if (!isValidRankScore(board, score)) return false;
  const last = meta.lastSubmit[board];
  if (!last) return true;
  if (last.score === score) return false;
  return force || nowMs - last.at >= RANK_SUBMIT_INTERVAL_MS;
}

export function getRankReward(rank: number): Record<string, number> | null {
  const tier = RANK_REWARD_TIERS.find((t) => rank >= t.minRank && rank <= t.maxRank);
  return tier ? { ...tier.attachments } : null;
}

/** 榜单排序：分高在前；同分先达成者在前；再按 uid 稳定排序 */
export function compareRankEntries(a: RankEntry, b: RankEntry): number {
  if (a.score !== b.score) return b.score - a.score;
  if (a.at !== b.at) return a.at - b.at;
  return a.uid < b.uid ? -1 : a.uid > b.uid ? 1 : 0;
}

/** 过滤云端返回的脏数据行 */
export function sanitizeRankEntries(raw: RankEntry[] | null | undefined, board: RankBoardId): RankEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(
      (e) =>
        e &&
        typeof e.uid === 'string' &&
        e.uid.length > 0 &&
        typeof e.name === 'string' &&
        isValidRankScore(board, e.score),
    )
    .slice(0, RANK_TOP_LIMIT);
}

/** 周结算奖励邮件（mailId 含榜单/周/uid，经 deliveredIds 严格幂等） */
export function buildRankRewardMail(
  board: RankBoardId,
  weekKey: number,
  uid: string,
  rank: number,
  attachments: Record<string, number>,
  nowMs: number,
): Omit<MailItem, 'read' | 'claimed'> {
  return {
    mailId: `rank_${board}_w${weekKey}_${uid}`,
    type: 'rank',
    title: `${RANK_BOARD_LABELS[board]}周结算 · 第 ${rank} 名`,
    content: `恭喜主公在上周${RANK_BOARD_LABELS[board]}中位列第 ${rank} 名，随信奉上榜单奖励！`,
    sender: '榜单结算官',
    attachments,
    createdAt: nowMs,
    expireAt: nowMs + MAIL_EXPIRE_MS,
  };
}
