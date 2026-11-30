/**
 * 活动框架配置（M4-4.9）：配置驱动，后续观影宝藏 / 限时冲刺 / 微信留存福利复用。
 */

/** 累计型：埋点累加；达成型：按存档状态求值，解锁后取最大值 */
export type ActivityTaskKind = 'count' | 'reach';

export interface ActivityTaskConfig {
  id: string;
  /** 第几天解锁（普通活动为 1） */
  day: number;
  title: string;
  kind: ActivityTaskKind;
  /** count：recordDailyMetric 的埋点键；reach：求值键（见 ActivitySystem.REACH_EVALUATORS） */
  metricKey: string;
  target: number;
  points: number;
  rewards: Record<string, number>;
  rewardDesc: string;
}

export interface ActivityMilestoneConfig {
  points: number;
  rewards: Record<string, number>;
  rewardDesc: string;
}

export type ActivityTimeConfig =
  /** 以存档 createdAt 的北京时间日期为第 1 天，共 days 天任务期 + graceDays 天领奖宽限 */
  | { mode: 'since_create'; days: number; graceDays: number }
  /** 绝对起止时间（毫秒时间戳）+ 宽限毫秒 */
  | { mode: 'window'; startAt: number; endAt: number; graceMs: number };

export interface ActivityConfig {
  id: string;
  name: string;
  iconKey: string;
  shortTag: string;
  accentHex: string;
  /** 运营开关（后续可由服务端下发） */
  enabled: boolean;
  time: ActivityTimeConfig;
  tasks: ActivityTaskConfig[];
  milestones: ActivityMilestoneConfig[];
  /** 邮件标题 */
  endMailTitle: string;
}

const T = (
  id: string,
  day: number,
  title: string,
  kind: ActivityTaskKind,
  metricKey: string,
  target: number,
  rewards: Record<string, number>,
  rewardDesc: string,
): ActivityTaskConfig => ({ id, day, title, kind, metricKey, target, points: 20, rewards, rewardDesc });

export const NEWBIE7_ID = 'newbie7';

export const NEWBIE7_ACTIVITY: ActivityConfig = {
  id: NEWBIE7_ID,
  name: '新人七日',
  iconKey: 'act_newbie7',
  shortTag: '七',
  accentHex: '#22D3EE',
  enabled: true,
  time: { mode: 'since_create', days: 7, graceDays: 1 },
  endMailTitle: '新人七日奖励补发',
  tasks: [
    T('n7_d1_stage', 1, '通关主线第 3 关', 'reach', 'stage_cleared', 3, { coin: 1000 }, '铜钱×1000'),
    T('n7_d1_gacha', 1, '招贤 1 次', 'count', 'gacha_pull', 1, { food: 500 }, '粮草×500'),
    T('n7_d1_hero', 1, '升级门客 3 次', 'count', 'hero_upgrade', 3, { coin: 800 }, '铜钱×800'),
    T('n7_d2_stage', 2, '通关主线第 6 关', 'reach', 'stage_cleared', 6, { coin: 1500 }, '铜钱×1500'),
    T('n7_d2_collect', 2, '收取挂机或城镇资源 2 次', 'count', 'collect_resource', 2, { wood: 100 }, '木材×100'),
    T('n7_d2_battle', 2, '挑战或扫荡主线 3 次', 'count', 'battle_or_sweep', 3, { food: 600 }, '粮草×600'),
    T('n7_d3_heroes', 3, '拥有门客 5 名', 'reach', 'hero_count', 5, { gem: 30 }, '元宝×30'),
    T('n7_d3_gacha', 3, '招贤 3 次', 'count', 'gacha_pull', 3, { recruit_seal: 2 }, '招贤印×2'),
    T('n7_d3_mansion', 3, '城主府邸升至 Lv.2', 'reach', 'mansion_level', 2, { iron: 60 }, '玄铁×60'),
    T('n7_d4_stage', 4, '通关主线第 10 关', 'reach', 'stage_cleared', 10, { gem: 40 }, '元宝×40'),
    T('n7_d4_hero', 4, '升级门客 8 次', 'count', 'hero_upgrade', 8, { food: 800 }, '粮草×800'),
    T('n7_d4_wall', 4, '强化城墙或主公技 2 次', 'count', 'wall_or_lord', 2, { coin: 2000 }, '铜钱×2000'),
    T('n7_d5_mansion', 5, '城主府邸升至 Lv.3', 'reach', 'mansion_level', 3, { wood: 150, iron: 80 }, '木材×150 + 玄铁×80'),
    T('n7_d5_tier', 5, '门客进阶或升星 1 次', 'count', 'tier_or_star', 1, { tier_token: 2 }, '将符×2'),
    T('n7_d5_battle', 5, '挑战或扫荡主线 6 次', 'count', 'battle_or_sweep', 6, { coin: 2000 }, '铜钱×2000'),
    T('n7_d6_stage', 6, '通关主线第 15 关', 'reach', 'stage_cleared', 15, { gem: 50 }, '元宝×50'),
    T('n7_d6_wall', 6, '城墙升至 Lv.3', 'reach', 'wall_level', 3, { coin: 2500 }, '铜钱×2500'),
    T('n7_d6_gacha', 6, '招贤 5 次', 'count', 'gacha_pull', 5, { recruit_token: 1 }, '招贤令×1'),
    T('n7_d7_heroes', 7, '拥有门客 8 名', 'reach', 'hero_count', 8, { gem: 60 }, '元宝×60'),
    T('n7_d7_battle', 7, '挑战或扫荡主线 10 次', 'count', 'battle_or_sweep', 10, { tier_token: 3 }, '将符×3'),
    T('n7_d7_stage', 7, '通关主线第 20 关', 'reach', 'stage_cleared', 20, { gem: 80 }, '元宝×80'),
  ],
  milestones: [
    { points: 70, rewards: { coin: 3000, food: 1000 }, rewardDesc: '铜钱×3000 + 粮草×1000' },
    { points: 140, rewards: { gem: 100 }, rewardDesc: '元宝×100' },
    { points: 210, rewards: { recruit_token: 3, tier_token: 3 }, rewardDesc: '招贤令×3 + 将符×3' },
    { points: 280, rewards: { gem: 150, speed_token: 5 }, rewardDesc: '元宝×150 + 加速令×5' },
    { points: 350, rewards: { recruit_token: 5, any_soul: 5 }, rewardDesc: '招贤令×5 + 万能魂×5' },
    { points: 420, rewards: { gem: 300, recruit_token: 10, any_soul: 10 }, rewardDesc: '元宝×300 + 招贤令×10 + 万能魂×10' },
  ],
};

export const ACTIVITY_CONFIGS: ActivityConfig[] = [NEWBIE7_ACTIVITY];

export const ACTIVITY_MAP: Record<string, ActivityConfig> = Object.fromEntries(
  ACTIVITY_CONFIGS.map((a) => [a.id, a]),
);
