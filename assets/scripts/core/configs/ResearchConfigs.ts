import type { ResearchBranch, ResearchId } from '../types.ts';

export interface ResearchConfig {
  id: ResearchId;
  name: string;
  branch: ResearchBranch;
  maxLevel: number;
  /** 研究第 1 级所需书院等级；第 N 级需 unlockLv + (N-1) * 2 */
  unlockLv: number;
  /** 每级效果数值（含义见 effectText） */
  perLevel: number;
  /** 基础消耗，第 N 级 = base * N^1.5（取整到 10） */
  baseCost: { coin: number; wood: number; iron: number };
  /** 根据累计等级生成效果文案 */
  effectText: (level: number) => string;
}

export const RESEARCH_BRANCH_LABELS: Record<ResearchBranch, string> = {
  war: '兵法',
  sky: '天时',
  eco: '经济',
};

export const RESEARCH_BRANCHES: ResearchBranch[] = ['war', 'sky', 'eco'];

/** 每级书院等级门槛步长 */
export const RESEARCH_LEVEL_STEP = 2;

export const RESEARCH_CONFIGS: ResearchConfig[] = [
  {
    id: 'war_perk_refresh',
    name: '博览兵书',
    branch: 'war',
    maxLevel: 2,
    unlockLv: 2,
    perLevel: 1,
    baseCost: { coin: 4000, wood: 0, iron: 60 },
    effectText: (lv) => `局内词条免费刷新 +${lv} 次`,
  },
  {
    id: 'war_perk_lock',
    name: '去芜存菁',
    branch: 'war',
    maxLevel: 1,
    unlockLv: 4,
    perLevel: 1,
    baseCost: { coin: 4000, wood: 0, iron: 60 },
    effectText: (lv) => (lv >= 1 ? '词条最多同时锁定 2 张' : '词条最多锁定 1 张'),
  },
  {
    id: 'war_command',
    name: '军令如山',
    branch: 'war',
    maxLevel: 5,
    unlockLv: 3,
    perLevel: 0.1,
    baseCost: { coin: 4000, wood: 0, iron: 60 },
    effectText: (lv) => `军令自然恢复 +${Math.round(lv * 10)}%`,
  },
  {
    id: 'war_focus',
    name: '号令三军',
    branch: 'war',
    maxLevel: 5,
    unlockLv: 3,
    perLevel: 0.6,
    baseCost: { coin: 4000, wood: 0, iron: 60 },
    effectText: (lv) => `集火冷却 −${(lv * 0.6).toFixed(1)} 秒`,
  },
  {
    id: 'war_start_cmd',
    name: '运筹帷幄',
    branch: 'war',
    maxLevel: 3,
    unlockLv: 5,
    perLevel: 15,
    baseCost: { coin: 4000, wood: 0, iron: 60 },
    effectText: (lv) => `开局军令 +${lv * 15}`,
  },
  {
    id: 'sky_observe',
    name: '观星',
    branch: 'sky',
    maxLevel: 5,
    unlockLv: 6,
    perLevel: 0.1,
    baseCost: { coin: 6000, wood: 100, iron: 80 },
    effectText: (lv) => `有利天时效果 +${Math.round(lv * 10)}%`,
  },
  {
    id: 'sky_avoid',
    name: '趋吉避凶',
    branch: 'sky',
    maxLevel: 5,
    unlockLv: 6,
    perLevel: 0.1,
    baseCost: { coin: 6000, wood: 100, iron: 80 },
    effectText: (lv) => `不利天时效果 −${Math.round(lv * 10)}%`,
  },
  {
    id: 'eco_farm',
    name: '勤耕',
    branch: 'eco',
    maxLevel: 5,
    unlockLv: 2,
    perLevel: 0.04,
    baseCost: { coin: 3000, wood: 80, iron: 0 },
    effectText: (lv) => `城镇资源产出 +${Math.round(lv * 4)}%`,
  },
  {
    id: 'eco_hoard',
    name: '广积',
    branch: 'eco',
    maxLevel: 4,
    unlockLv: 4,
    perLevel: 1,
    baseCost: { coin: 3000, wood: 80, iron: 0 },
    effectText: (lv) => `挂机收益上限 +${lv} 小时`,
  },
  {
    id: 'eco_thrift',
    name: '节流',
    branch: 'eco',
    maxLevel: 5,
    unlockLv: 3,
    perLevel: 0.03,
    baseCost: { coin: 3000, wood: 80, iron: 0 },
    effectText: (lv) => `城镇升级消耗 −${Math.round(lv * 3)}%`,
  },
];

export const RESEARCH_MAP: Record<ResearchId, ResearchConfig> = Object.fromEntries(
  RESEARCH_CONFIGS.map((c) => [c.id, c]),
) as Record<ResearchId, ResearchConfig>;
