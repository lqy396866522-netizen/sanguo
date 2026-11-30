import {
  RESEARCH_BRANCHES,
  RESEARCH_CONFIGS,
  RESEARCH_LEVEL_STEP,
  RESEARCH_MAP,
  type ResearchConfig,
} from '../configs/ResearchConfigs.ts';
import type { WeatherConfig } from '../configs/WeatherConfigs.ts';
import type { ResourceManager } from '../ResourceManager.ts';
import type {
  PlayerSaveData,
  ResearchBattleBonus,
  ResearchBranch,
  ResearchId,
  ResearchSaveData,
} from '../types.ts';

export interface ResearchItemView {
  config: ResearchConfig;
  level: number;
  maxed: boolean;
  /** 下一级所需书院等级（满级为 0） */
  requiredAcademyLv: number;
  academyOk: boolean;
  cost: { coin: number; wood: number; iron: number };
  affordable: boolean;
  currentText: string;
  nextText: string;
  /** 已解锁（书院等级达标）且资源足够，可立即研究 */
  canUpgradeNow: boolean;
}

export interface ResearchSummary {
  academyLv: number;
  totalLevel: number;
  items: ResearchItemView[];
  branchRedDot: Record<ResearchBranch, boolean>;
  hasRedDot: boolean;
}

export interface ResearchActionResult {
  ok: boolean;
  message: string;
  shortage?: { resourceId: string; currentAmount: number; requiredAmount: number };
}

export function ensureResearchSave(save: PlayerSaveData): ResearchSaveData {
  if (!save.research || typeof save.research.levels !== 'object') save.research = { levels: {} };
  return save.research;
}

export function getAcademyLevel(save: PlayerSaveData): number {
  return Math.max(1, Math.floor(save.town?.levels?.academy ?? 1));
}

/** 读取研究等级（未知/越界按 [0, 满级] 截断） */
export function getResearchLevel(save: PlayerSaveData, id: ResearchId): number {
  const cfg = RESEARCH_MAP[id];
  if (!cfg) return 0;
  const raw = Math.floor(save.research?.levels?.[id] ?? 0);
  return Math.max(0, Math.min(cfg.maxLevel, Number.isFinite(raw) ? raw : 0));
}

export function getRequiredAcademyLv(cfg: ResearchConfig, nextLevel: number): number {
  return cfg.unlockLv + (nextLevel - 1) * RESEARCH_LEVEL_STEP;
}

/** 第 N 级研究消耗：base × N^1.5，取整到 10 */
export function getResearchCost(cfg: ResearchConfig, level: number): { coin: number; wood: number; iron: number } {
  const k = Math.pow(Math.max(1, level), 1.5);
  const round10 = (v: number) => (v <= 0 ? 0 : Math.round((v * k) / 10) * 10);
  return { coin: round10(cfg.baseCost.coin), wood: round10(cfg.baseCost.wood), iron: round10(cfg.baseCost.iron) };
}

function costToMap(cost: { coin: number; wood: number; iron: number }): Record<string, number> {
  const m: Record<string, number> = {};
  if (cost.coin > 0) m.coin = cost.coin;
  if (cost.wood > 0) m.wood = cost.wood;
  if (cost.iron > 0) m.iron = cost.iron;
  return m;
}

export function buildResearchSummary(save: PlayerSaveData, resources: ResourceManager): ResearchSummary {
  const academyLv = getAcademyLevel(save);
  let totalLevel = 0;
  const branchRedDot: Record<ResearchBranch, boolean> = { war: false, sky: false, eco: false };

  const items: ResearchItemView[] = RESEARCH_CONFIGS.map((cfg) => {
    const level = getResearchLevel(save, cfg.id);
    totalLevel += level;
    const maxed = level >= cfg.maxLevel;
    const nextLevel = Math.min(cfg.maxLevel, level + 1);
    const requiredAcademyLv = maxed ? 0 : getRequiredAcademyLv(cfg, nextLevel);
    const academyOk = maxed || academyLv >= requiredAcademyLv;
    const cost = maxed ? { coin: 0, wood: 0, iron: 0 } : getResearchCost(cfg, nextLevel);
    const affordable = maxed ? false : resources.canAfford(costToMap(cost)).ok;
    const canUpgradeNow = !maxed && academyOk && affordable;
    if (canUpgradeNow) branchRedDot[cfg.branch] = true;
    return {
      config: cfg,
      level,
      maxed,
      requiredAcademyLv,
      academyOk,
      cost,
      affordable,
      currentText: cfg.effectText(level),
      nextText: maxed ? '已满级' : cfg.effectText(nextLevel),
      canUpgradeNow,
    };
  });

  return {
    academyLv,
    totalLevel,
    items,
    branchRedDot,
    hasRedDot: RESEARCH_BRANCHES.some((b) => branchRedDot[b]),
  };
}

/** 升一级研究：校验满级 / 书院等级 / 资源，原子扣费 */
export function upgradeResearch(
  save: PlayerSaveData,
  resources: ResourceManager,
  id: ResearchId,
): ResearchActionResult {
  const cfg = RESEARCH_MAP[id];
  if (!cfg) return { ok: false, message: '研究项不存在' };
  const level = getResearchLevel(save, id);
  if (level >= cfg.maxLevel) return { ok: false, message: '已满级' };

  const nextLevel = level + 1;
  const requiredLv = getRequiredAcademyLv(cfg, nextLevel);
  if (getAcademyLevel(save) < requiredLv) {
    return { ok: false, message: `需书院 Lv.${requiredLv}` };
  }

  const cost = getResearchCost(cfg, nextLevel);
  const res = resources.spend(costToMap(cost), `research_${id}_${nextLevel}`);
  if (!res.ok) {
    return {
      ok: false,
      message: '资源不足',
      shortage: {
        resourceId: res.missingId ?? 'coin',
        currentAmount: res.currentAmount ?? 0,
        requiredAmount: res.requiredAmount ?? 0,
      },
    };
  }
  const r = ensureResearchSave(save);
  r.levels[id] = nextLevel;
  return { ok: true, message: `研究成功：${cfg.name} Lv.${nextLevel}` };
}

/** 战斗开局读取的研究加成 */
export function getResearchBattleBonus(save: PlayerSaveData): ResearchBattleBonus {
  const lv = (id: ResearchId) => getResearchLevel(save, id);
  return {
    perkFreeRefreshExtra: lv('war_perk_refresh'),
    perkLockMax: lv('war_perk_lock') >= 1 ? 2 : 1,
    commandRegenPct: Number((lv('war_command') * RESEARCH_MAP.war_command.perLevel).toFixed(4)),
    focusCooldownReduce: Number((lv('war_focus') * RESEARCH_MAP.war_focus.perLevel).toFixed(4)),
    startCommandExtra: lv('war_start_cmd') * RESEARCH_MAP.war_start_cmd.perLevel,
    weatherObservePct: Number((lv('sky_observe') * RESEARCH_MAP.sky_observe.perLevel).toFixed(4)),
    weatherAvoidPct: Number((lv('sky_avoid') * RESEARCH_MAP.sky_avoid.perLevel).toFixed(4)),
  };
}

/** 勤耕：城镇资源产出加成比例 */
export function getResearchTownOutputPct(save: PlayerSaveData): number {
  return Number((getResearchLevel(save, 'eco_farm') * RESEARCH_MAP.eco_farm.perLevel).toFixed(4));
}

/** 节流：城镇升级消耗折扣比例（0~0.15） */
export function getResearchTownCostDiscount(save: PlayerSaveData): number {
  return Number((getResearchLevel(save, 'eco_thrift') * RESEARCH_MAP.eco_thrift.perLevel).toFixed(4));
}

/** 广积：挂机上限额外小时数 */
export function getResearchIdleCapHours(save: PlayerSaveData): number {
  return getResearchLevel(save, 'eco_hoard') * RESEARCH_MAP.eco_hoard.perLevel;
}

/**
 * 天时研究：有利效果按 (1+观星) 放大，不利效果按 (1−趋吉避凶，上限 50%) 缩小。
 * 仅处理方向明确的字段（射程/敌移速/雷伤/冻结时长/减速/治疗护盾/击杀经验）；刷怪数与灼烧/毒伤方向因职业而异，保持原值。
 */
export function applyWeatherResearch(w: WeatherConfig, observePct: number, avoidPct: number): WeatherConfig {
  if (observePct <= 0 && avoidPct <= 0) return w;
  const avoid = Math.min(0.5, Math.max(0, avoidPct));
  const observe = Math.max(0, observePct);
  const adj = (value: number, neutral: number, goodIsHigher: boolean): number => {
    const delta = value - neutral;
    if (delta === 0) return value;
    const isGood = goodIsHigher ? delta > 0 : delta < 0;
    return neutral + delta * (isGood ? 1 + observe : 1 - avoid);
  };
  return {
    ...w,
    heroRangeMult: adj(w.heroRangeMult, 1, true),
    enemySpeedMult: adj(w.enemySpeedMult, 1, false),
    lightningDmgMult: adj(w.lightningDmgMult, 1, true),
    freezeDurDelta: adj(w.freezeDurDelta, 0, true),
    slowValueMult: adj(w.slowValueMult, 1, true),
    wallHealShieldMult: adj(w.wallHealShieldMult, 1, true),
    expGainMult: adj(w.expGainMult, 1, true),
  };
}
