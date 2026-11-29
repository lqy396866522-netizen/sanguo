import {
  NEWBIE_GUIDE_DONE,
  NEWBIE_GUIDE_STEP_MAP,
  NEWBIE_GUIDE_STEPS,
  type NewbieGuideStepConfig,
} from '../configs/NewbieGuideConfigs.ts';
import type { PlayerSaveData } from '../types.ts';

function ensureTasks(save: PlayerSaveData): NonNullable<PlayerSaveData['tasks']> {
  if (!save.tasks) {
    save.tasks = { guideStep: 1, guideTaskIdx: 0, daily: {} };
  }
  if (typeof save.tasks.guideStep !== 'number' || save.tasks.guideStep < 1) {
    save.tasks.guideStep = 1;
  }
  return save.tasks;
}

/** 是否已结束或跳过新手强引导 */
export function isNewbieGuideFinished(save: PlayerSaveData): boolean {
  const step = save.tasks?.guideStep ?? 1;
  return step >= NEWBIE_GUIDE_DONE;
}

/**
 * 断点自愈与老号豁免：
 * 1. 已通关 ≥ 2 关的老存档自动置 999，绝不骚扰老玩家；
 * 2. 若当前步的 isSatisfied 已满足（如强杀前已完成升级/抽卡），自动跳过至下一未完成步骤；
 * 3. 若全部 10 步均已满足，置 999 完成引导。
 * 返回是否发生了步数变化。
 */
export function syncNewbieGuideAutoHeal(save: PlayerSaveData): boolean {
  const tasks = ensureTasks(save);
  const prev = tasks.guideStep;
  if (prev >= NEWBIE_GUIDE_DONE) return false;

  // 老号豁免：已通关 1-2 及以上直接标记完成
  if ((save.maxClearedStage ?? 0) >= 2) {
    tasks.guideStep = NEWBIE_GUIDE_DONE;
    return tasks.guideStep !== prev;
  }

  let cur = tasks.guideStep;
  while (cur <= NEWBIE_GUIDE_STEPS.length) {
    const cfg = NEWBIE_GUIDE_STEP_MAP[cur];
    if (!cfg) {
      cur = NEWBIE_GUIDE_DONE;
      break;
    }
    if (!cfg.isSatisfied(save)) break;
    cur += 1;
  }
  if (cur > NEWBIE_GUIDE_STEPS.length) {
    cur = NEWBIE_GUIDE_DONE;
  }
  tasks.guideStep = cur;
  return tasks.guideStep !== prev;
}

/** 获取当前应展示的新手引导步骤（已完成返回 null） */
export function getCurrentNewbieGuideStep(save: PlayerSaveData): NewbieGuideStepConfig | null {
  if (isNewbieGuideFinished(save)) return null;
  const step = save.tasks?.guideStep ?? 1;
  return NEWBIE_GUIDE_STEP_MAP[step] ?? null;
}

/** 单向推进至下一步（严禁回退，达到最后一步后自动置 999） */
export function advanceNewbieGuideStep(save: PlayerSaveData, expectedStep?: number): boolean {
  const tasks = ensureTasks(save);
  if (tasks.guideStep >= NEWBIE_GUIDE_DONE) return false;
  if (expectedStep !== undefined && tasks.guideStep !== expectedStep) return false;
  const next = tasks.guideStep + 1;
  tasks.guideStep = next > NEWBIE_GUIDE_STEPS.length ? NEWBIE_GUIDE_DONE : next;
  return true;
}

/** 玩家确认跳过强引导（单向置 999 永不再弹） */
export function skipNewbieGuide(save: PlayerSaveData): boolean {
  const tasks = ensureTasks(save);
  if (tasks.guideStep >= NEWBIE_GUIDE_DONE) return false;
  tasks.guideStep = NEWBIE_GUIDE_DONE;
  return true;
}
