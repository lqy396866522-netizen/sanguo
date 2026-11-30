export const PASS_SEASON_DAYS = 30;
export const PASS_MAX_LEVEL = 30;
export const PASS_XP_PER_LEVEL = 120;
/** 元宝买级单价（花元宝而非真钱，付费开关关闭时也可用） */
export const PASS_BUY_LEVEL_GEM = 50;
/** 进阶令商品 ID（4.7 商城订单体系中的商品） */
export const PASS_PRODUCT_ID = 'battle_pass_season';
export const PASS_PRODUCT_PRICE_FEN = 6800;
/** 购买进阶令即时赠送元宝 */
export const PASS_PRODUCT_BONUS_GEM = 100;

export type PassTaskPeriod = 'daily' | 'weekly';

export interface PassTaskConfig {
  id: string;
  title: string;
  period: PassTaskPeriod;
  /** 对应 PlayerStore.recordDailyMetric 的埋点键；login 在每日首次进入时自动记分 */
  metricKey: string;
  target: number;
  xp: number;
}

export const PASS_TASKS: PassTaskConfig[] = [
  { id: 'pd_login', title: '每日登录', period: 'daily', metricKey: 'login', target: 1, xp: 20 },
  { id: 'pd_battle', title: '挑战或扫荡主线 3 次', period: 'daily', metricKey: 'battle_or_sweep', target: 3, xp: 30 },
  { id: 'pd_hero', title: '升级门客 5 次', period: 'daily', metricKey: 'hero_upgrade', target: 5, xp: 30 },
  { id: 'pd_collect', title: '收取挂机或城镇资源 2 次', period: 'daily', metricKey: 'collect_resource', target: 2, xp: 30 },
  { id: 'pd_gacha', title: '招贤 1 次', period: 'daily', metricKey: 'gacha_pull', target: 1, xp: 30 },
  { id: 'pw_battle', title: '本周挑战或扫荡主线 20 次', period: 'weekly', metricKey: 'battle_or_sweep', target: 20, xp: 100 },
  { id: 'pw_gacha', title: '本周招贤 10 次', period: 'weekly', metricKey: 'gacha_pull', target: 10, xp: 150 },
  { id: 'pw_hero', title: '本周升级门客 30 次', period: 'weekly', metricKey: 'hero_upgrade', target: 30, xp: 150 },
];

function merge(...parts: Array<Record<string, number>>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of parts) for (const [k, v] of Object.entries(p)) out[k] = (out[k] ?? 0) + v;
  return out;
}

/** 免费轨：每级铜钱/粮草；每 5 级 +元宝；每 10 级 +将符；30 级 +招贤令 */
export function getFreeReward(level: number): Record<string, number> {
  const lv = Math.max(1, Math.min(PASS_MAX_LEVEL, Math.floor(level)));
  const base = lv % 2 === 1 ? { coin: 500 + 100 * lv } : { food: 200 + 50 * lv };
  return merge(
    base,
    lv % 5 === 0 ? { gem: 20 } : {},
    lv % 10 === 0 ? { tier_token: 2 } : {},
    lv === PASS_MAX_LEVEL ? { recruit_token: 3 } : {},
  );
}

/** 进阶轨：每级元宝 20；偶数级 +扫荡令；每 5 级 +招贤令；每 10 级 +将符；30 级 +万能魂×10、元宝×200 */
export function getPaidReward(level: number): Record<string, number> {
  const lv = Math.max(1, Math.min(PASS_MAX_LEVEL, Math.floor(level)));
  return merge(
    { gem: 20 },
    lv % 2 === 0 ? { sweep_token: 2 } : {},
    lv % 5 === 0 ? { recruit_token: Math.floor(lv / 5) } : {},
    lv % 10 === 0 ? { tier_token: 5 } : {},
    lv === PASS_MAX_LEVEL ? { any_soul: 10, gem: 200 } : {},
  );
}
