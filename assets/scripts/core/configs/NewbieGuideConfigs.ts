import type { PlayerSaveData } from '../types.ts';

export const NEWBIE_GUIDE_DONE = 999;

export interface NewbieGuideStepConfig {
  step: number;
  targetKey: string;
  bubbleText: string; // 严格 ≤ 18 字
  /** 自愈跳步判定：若返回 true，表示该步已满足，自动推进到下一未完成步 */
  isSatisfied: (save: PlayerSaveData) => boolean;
}

function hasHeroLevelAtLeast(save: PlayerSaveData, lv: number): boolean {
  return Object.values(save.heroes).some((h) => h.level >= lv);
}

function getTotalPulls(save: PlayerSaveData): number {
  return Math.max(save.totalPulls ?? 0, save.gacha?.totalPulls ?? 0);
}

/**
 * 10 步新用户 3 分钟核心闭环强引导配置表
 * 节奏：首战 1-1 -> 三选一 -> 放大招 -> 胜利回城 -> 切门客 -> 升级 -> 切招贤 -> 免费抽卡 -> 布阵 -> 引导任务条结束
 */
export const NEWBIE_GUIDE_STEPS: NewbieGuideStepConfig[] = [
  {
    step: 1,
    targetKey: 'btn_challenge',
    bubbleText: '主公！妖兵临城，速点击出战守城！',
    isSatisfied: (s) => (s.maxClearedStage ?? 0) >= 1,
  },
  {
    step: 2,
    targetKey: 'perk_card_0',
    bubbleText: '升级啦！选一张强力词条武装门客',
    isSatisfied: (s) => (s.maxClearedStage ?? 0) >= 1,
  },
  {
    step: 3,
    targetKey: 'hero_slot_0',
    bubbleText: '大招就绪！点击门客释放绝技清场',
    isSatisfied: (s) => (s.maxClearedStage ?? 0) >= 1,
  },
  {
    step: 4,
    targetKey: 'btn_victory_hall',
    bubbleText: '首战告捷！回主城整顿兵马',
    isSatisfied: (s) => (s.maxClearedStage ?? 0) >= 1 && hasHeroLevelAtLeast(s, 2),
  },
  {
    step: 5,
    targetKey: 'tab_team',
    bubbleText: '去给得力门客升级，战力飙升！',
    isSatisfied: (s) => hasHeroLevelAtLeast(s, 2),
  },
  {
    step: 6,
    targetKey: 'hero_upgrade_first',
    bubbleText: '点击升级，提升攻击与城墙守护',
    isSatisfied: (s) => hasHeroLevelAtLeast(s, 2),
  },
  {
    step: 7,
    targetKey: 'tab_gacha',
    bubbleText: '主公有免费招贤令，去招募新将！',
    isSatisfied: (s) => getTotalPulls(s) >= 1,
  },
  {
    step: 8,
    targetKey: 'gacha_pull_one',
    bubbleText: '点击招贤，必得得力干将助阵！',
    isSatisfied: (s) => getTotalPulls(s) >= 1,
  },
  {
    step: 9,
    targetKey: 'btn_formation',
    bubbleText: '把新门客编入阵容，激活阵营羁绊！',
    isSatisfied: (s) => (s.maxClearedStage ?? 0) >= 2,
  },
  {
    step: 10,
    targetKey: 'guide_task_bar',
    bubbleText: '跟着下方军令推进，主公大业可成！',
    isSatisfied: (s) => (s.maxClearedStage ?? 0) >= 2,
  },
];

export const NEWBIE_GUIDE_STEP_MAP: Record<number, NewbieGuideStepConfig> = Object.fromEntries(
  NEWBIE_GUIDE_STEPS.map((s) => [s.step, s]),
);
