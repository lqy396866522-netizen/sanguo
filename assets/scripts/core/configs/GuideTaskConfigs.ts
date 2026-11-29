import type { PlayerSaveData } from '../types.ts';

export type GuideTaskRoute = 'battle' | 'team' | 'formation' | 'gacha' | 'wall' | 'stage_chest';

export interface GuideTaskConfig {
  id: string;
  title: string;
  target: number;
  route: GuideTaskRoute;
  rewards: Record<string, number>;
  rewardSummary: string;
  getProgress: (save: PlayerSaveData) => number;
}

function getMaxHeroLevel(save: PlayerSaveData): number {
  let max = 0;
  for (const h of Object.values(save.heroes)) {
    if (h.level > max) max = h.level;
  }
  return max;
}

function getMaxHeroStar(save: PlayerSaveData): number {
  let max = 0;
  for (const h of Object.values(save.heroes)) {
    if (h.stars > max) max = h.stars;
  }
  return max;
}

function getTotalPulls(save: PlayerSaveData): number {
  return Math.max(save.totalPulls ?? 0, save.gacha?.totalPulls ?? 0);
}

/**
 * 15 条线性主线引导任务（覆盖 1~4 章核心养成闭环）
 * 严格线性：完成并领奖后自动推进至下一条
 */
export const GUIDE_TASK_CONFIGS: GuideTaskConfig[] = [
  {
    id: 'gt_01',
    title: '通关 1-1 荒村初阵',
    target: 1,
    route: 'battle',
    rewards: { coin: 600, food: 300 },
    rewardSummary: '铜钱×600 粮草×300',
    getProgress: (s) => (s.maxClearedStage >= 1 ? 1 : 0),
  },
  {
    id: 'gt_02',
    title: '将任意 1 名门客升至 Lv.5',
    target: 5,
    route: 'team',
    rewards: { coin: 800, recruit_token: 1 },
    rewardSummary: '铜钱×800 招贤令×1',
    getProgress: (s) => getMaxHeroLevel(s),
  },
  {
    id: 'gt_03',
    title: '前往招贤完成 1 次招募',
    target: 1,
    route: 'gacha',
    rewards: { gem: 100, food: 400 },
    rewardSummary: '元宝×100 粮草×400',
    getProgress: (s) => getTotalPulls(s),
  },
  {
    id: 'gt_04',
    title: '在布阵中上阵满 5 名门客',
    target: 5,
    route: 'formation',
    rewards: { coin: 1000, sweep_token: 2 },
    rewardSummary: '铜钱×1000 扫荡令×2',
    getProgress: (s) => s.team.length,
  },
  {
    id: 'gt_05',
    title: '通关 1-2 幽林伏魔',
    target: 1,
    route: 'battle',
    rewards: { coin: 1200, tier_token: 5 },
    rewardSummary: '铜钱×1200 将符×5',
    getProgress: (s) => (s.maxClearedStage >= 2 ? 1 : 0),
  },
  {
    id: 'gt_06',
    title: '强化城墙至 Lv.2',
    target: 2,
    route: 'wall',
    rewards: { coin: 1200, food: 600 },
    rewardSummary: '铜钱×1200 粮草×600',
    getProgress: (s) => s.wallLevel,
  },
  {
    id: 'gt_07',
    title: '将任意 1 名门客升至 Lv.10',
    target: 10,
    route: 'team',
    rewards: { recruit_token: 2, tier_token: 6 },
    rewardSummary: '招贤令×2 将符×6',
    getProgress: (s) => getMaxHeroLevel(s),
  },
  {
    id: 'gt_08',
    title: '通关第 1 章最终关 1-5 妖王临城',
    target: 5,
    route: 'battle',
    rewards: { gem: 150, sweep_token: 3 },
    rewardSummary: '元宝×150 扫荡令×3',
    getProgress: (s) => Math.min(5, s.maxClearedStage),
  },
  {
    id: 'gt_09',
    title: '领取第 1 章通关宝箱',
    target: 1,
    route: 'stage_chest',
    rewards: { coin: 2000, food: 1000 },
    rewardSummary: '铜钱×2000 粮草×1000',
    getProgress: (s) => (s.stage?.chapterChestClaimed?.['1'] ? 1 : 0),
  },
  {
    id: 'gt_10',
    title: '通关 2-1 寒江夜袭',
    target: 1,
    route: 'battle',
    rewards: { coin: 2500, tier_token: 8 },
    rewardSummary: '铜钱×2500 将符×8',
    getProgress: (s) => (s.maxClearedStage >= 6 ? 1 : 0),
  },
  {
    id: 'gt_11',
    title: '将任意 1 名门客升至 2 星',
    target: 2,
    route: 'team',
    rewards: { any_soul: 5, gem: 150 },
    rewardSummary: '万能魂×5 元宝×150',
    getProgress: (s) => getMaxHeroStar(s),
  },
  {
    id: 'gt_12',
    title: '将任意 1 名门客升至 Lv.15',
    target: 15,
    route: 'team',
    rewards: { recruit_token: 2, food: 1500 },
    rewardSummary: '招贤令×2 粮草×1500',
    getProgress: (s) => getMaxHeroLevel(s),
  },
  {
    id: 'gt_13',
    title: '通关第 2 章最终关 2-5 玄冥冰主',
    target: 10,
    route: 'battle',
    rewards: { gem: 200, recruit_token: 2 },
    rewardSummary: '元宝×200 招贤令×2',
    getProgress: (s) => Math.min(10, s.maxClearedStage),
  },
  {
    id: 'gt_14',
    title: '通关第 3 章最终关 3-5 祝融魔尊',
    target: 15,
    route: 'battle',
    rewards: { gem: 300, recruit_token: 3 },
    rewardSummary: '元宝×300 招贤令×3',
    getProgress: (s) => Math.min(15, s.maxClearedStage),
  },
  {
    id: 'gt_15',
    title: '通关第 4 章最终关 4-5 混沌天魔',
    target: 20,
    route: 'battle',
    rewards: { gem: 500, any_soul: 15 },
    rewardSummary: '元宝×500 万能魂×15',
    getProgress: (s) => Math.min(20, s.maxClearedStage),
  },
];
