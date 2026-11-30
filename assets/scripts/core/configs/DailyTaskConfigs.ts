import type { DailyActivityChestConfig, DailyTaskConfig, SigninRewardItem } from '../types.ts';

/** 8 项核心日常任务（每项 +20 活跃度，完成 6 项即可拿满 120 活跃度全套宝箱） */
export const DAILY_TASK_CONFIGS: DailyTaskConfig[] = [
  {
    id: 'daily_login',
    title: '每日登录主城',
    metricKey: 'login',
    target: 1,
    activity: 20,
    route: 'hall',
    rewards: { coin: 500, gem: 10 },
    rewardDesc: '铜钱×500 + 元宝×10',
  },
  {
    id: 'daily_battle',
    title: '挑战或扫荡主线关卡 2 次',
    metricKey: 'battle_or_sweep',
    target: 2,
    activity: 20,
    route: 'battle',
    rewards: { coin: 800, food: 150 },
    rewardDesc: '铜钱×800 + 粮草×150',
  },
  {
    id: 'daily_hero_up',
    title: '升级任意门客 3 次',
    metricKey: 'hero_upgrade',
    target: 3,
    activity: 20,
    route: 'team',
    rewards: { food: 250, gem: 10 },
    rewardDesc: '粮草×250 + 元宝×10',
  },
  {
    id: 'daily_gacha',
    title: '招贤馆招募 1 次',
    metricKey: 'gacha_pull',
    target: 1,
    activity: 20,
    route: 'gacha',
    rewards: { coin: 1000, recruit_seal: 2 },
    rewardDesc: '铜钱×1000 + 招贤印×2',
  },
  {
    id: 'daily_collect',
    title: '收取挂机或城镇资源 1 次',
    metricKey: 'collect_resource',
    target: 1,
    activity: 20,
    route: 'town',
    rewards: { wood: 80, iron: 40 },
    rewardDesc: '木材×80 + 玄铁×40',
  },
  {
    id: 'daily_wall',
    title: '强化城墙或主公技 1 次',
    metricKey: 'wall_or_lord',
    target: 1,
    activity: 20,
    route: 'wall',
    rewards: { coin: 800, speed_token: 1 },
    rewardDesc: '铜钱×800 + 加速令×1',
  },
  {
    id: 'daily_tier_star',
    title: '进阶或升星任意门客 1 次',
    metricKey: 'tier_or_star',
    target: 1,
    activity: 20,
    route: 'team',
    rewards: { tier_token: 5, gem: 15 },
    rewardDesc: '将符×5 + 元宝×15',
  },
  {
    id: 'daily_share_ad',
    title: '完成每日分享或观影加速 1 次',
    metricKey: 'share_or_ad',
    target: 1,
    activity: 20,
    route: 'hall',
    rewards: { sweep_token: 2, gem: 15 },
    rewardDesc: '扫荡令×2 + 元宝×15',
  },
];

/** 4 档活跃度宝箱 */
export const DAILY_ACTIVITY_CHESTS: DailyActivityChestConfig[] = [
  { threshold: 30, rewards: { coin: 1500, gem: 20 }, desc: '铜钱×1500 + 元宝×20' },
  { threshold: 60, rewards: { food: 400, recruit_token: 1 }, desc: '粮草×400 + 招贤令×1' },
  { threshold: 90, rewards: { tier_token: 10, gem: 30 }, desc: '将符×10 + 元宝×30' },
  { threshold: 120, rewards: { gem: 50, recruit_token: 1, any_soul: 2 }, desc: '元宝×50 + 招贤令×1 + 万能魂×2' },
];

/** 7 日迎新豪礼（助力前 7 天免费 60 抽目标） */
export const NEWBIE_7DAY_SIGNIN: SigninRewardItem[] = [
  { day: 1, rewards: { gem: 150, recruit_token: 2 }, desc: '元宝×150 + 招贤令×2' },
  { day: 2, rewards: { soul_erlangshen: 40, gem: 150 }, desc: '二郎真君魂×40 + 元宝×150', highlight: true },
  { day: 3, rewards: { recruit_token: 3, tier_token: 15 }, desc: '招贤令×3 + 将符×15' },
  { day: 4, rewards: { gem: 200, food: 1000, coin: 5000 }, desc: '元宝×200 + 粮草×1000 + 铜钱×5000' },
  { day: 5, rewards: { recruit_token: 4, any_soul: 5 }, desc: '招贤令×4 + 万能魂×5' },
  { day: 6, rewards: { gem: 300, speed_token: 5, tier_token: 20 }, desc: '元宝×300 + 加速令×5 + 将符×20' },
  { day: 7, rewards: { recruit_token: 9, gem: 400, any_soul: 10 }, desc: '招贤令×9 + 元宝×400 + 万能魂×10', highlight: true },
];

/** 30 日循环签到奖励表 */
export const MONTHLY_30DAY_SIGNIN: SigninRewardItem[] = Array.from({ length: 30 }, (_, idx) => {
  const day = idx + 1;
  if (day % 7 === 0) {
    return { day, rewards: { recruit_token: 1, gem: 80 }, desc: '招贤令×1 + 元宝×80', highlight: true };
  }
  if (day === 30) {
    return { day, rewards: { recruit_token: 3, gem: 200, any_soul: 5 }, desc: '招贤令×3 + 元宝×200 + 万能魂×5', highlight: true };
  }
  if (day % 5 === 0) {
    return { day, rewards: { gem: 50, tier_token: 8 }, desc: '元宝×50 + 将符×8' };
  }
  if (day % 2 === 0) {
    return { day, rewards: { food: 300, coin: 1500 }, desc: '粮草×300 + 铜钱×1500' };
  }
  return { day, rewards: { coin: 2000, gem: 20 }, desc: '铜钱×2000 + 元宝×20' };
});

export const MONTHLY_MAKEUP_GEM_COST = 30;
