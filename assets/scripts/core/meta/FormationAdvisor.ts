import { HERO_MAP } from '../configs/HeroConfigs.ts';
import type { HeroRole, PlayerSaveData } from '../types.ts';
import { evaluateLoreBonds, evaluateTeamBonds } from './BondSystem.ts';
import { calcHeroPower } from './GrowthSystem.ts';

export interface RecommendedLineup {
  id: string;
  name: string;
  tag: string;
  desc: string;
  reactionHint: string;
  heroIds: string[];
}

/** V2 第 6 节 5 大推荐体系阵容 */
export const RECOMMENDED_LINEUPS: RecommendedLineup[] = [
  {
    id: 'poison_burst',
    name: '毒爆核爆流',
    tag: '群清/高难推进',
    desc: '白骨+判官叠满剧毒后由白骨大招引爆全屏毒爆，牛魔击退聚怪、妲己增伤、华佗稳血。',
    reactionHint: '核心反应：毒爆（☠×3 + 引爆 → 范围 200% 毒伤）+ 妖灵 4 人羁绊',
    heroIds: ['baigu', 'panguan', 'niumowang', 'daji', 'huatuo'],
  },
  {
    id: 'ice_fire',
    name: '冰火碎裂流',
    tag: '万金油推图',
    desc: '大圣与哪吒持续挂灼烧，太阴冻结触发冰火碎裂与碎冰重击，二郎破甲诸葛补控。',
    reactionHint: '核心反应：冰火碎裂（🔥+🧊 额外 260% 伤害）+ 仙神 4 人羁绊',
    heroIds: ['wukong', 'nezha', 'taiyin', 'erlangshen', 'zhuge'],
  },
  {
    id: 'crit_execute',
    name: '暴击斩杀流',
    tag: 'Boss 速杀',
    desc: '霸王、关羽、白起、木兰凑齐 4 名将高暴击与残血斩杀，妲己天威易伤触发必暴核爆。',
    reactionHint: '核心反应：天威易伤（易伤+暴击额外 +25% 终伤）+ 名将 4 人羁绊',
    heroIds: ['xiangyu', 'guanyu', 'baiqi', 'mulan', 'daji'],
  },
  {
    id: 'control_burst',
    name: '奇谋永控流',
    tag: '高压防冲墙',
    desc: '诸葛、女帝、李白、华佗激活 4 奇谋大范围高频技能减 CD，配合太阴永冻控场。',
    reactionHint: '核心机制：4 奇谋每 4 次主动技减大招 CD 3 秒 + 控制延长 1 秒',
    heroIds: ['zhuge', 'wuzetian', 'libai', 'huatuo', 'taiyin'],
  },
  {
    id: 'starter_guard',
    name: '新手稳健守城流',
    tag: '开荒首选',
    desc: '大圣+哪吒双仙神主副 C，牛魔前排击退，木兰超远程补刀，华佗护盾回血稳拿三星。',
    reactionHint: '核心机制：2 仙神大招减 CD + 击退回血双保险',
    heroIds: ['wukong', 'nezha', 'niumowang', 'mulan', 'huatuo'],
  },
];

function getBondEstimateBonus(heroIds: string[]): number {
  const bonds = evaluateTeamBonds(heroIds);
  const lore = evaluateLoreBonds(heroIds, {});
  let bonus = 0;
  for (const act of bonds.activations) {
    if (act.tier === 2) bonus += 0.03;
    else if (act.tier === 3) bonus += 0.06;
    else if (act.tier === 4) bonus += 0.10;
  }
  for (const act of lore.activeList) {
    bonus += act.tier === 3 ? 0.07 : 0.035;
  }
  return bonus;
}

function getRoleCoverageBonus(heroIds: string[]): number {
  const roles = new Set<HeroRole>();
  for (const id of heroIds) {
    const cfg = HERO_MAP[id];
    if (cfg) roles.add(cfg.role);
  }
  let bonus = 0;
  if (roles.has('main_dps')) bonus += 0.10;
  if (roles.has('control')) bonus += 0.05;
  if (roles.has('buff_support') || roles.has('shield_support')) bonus += 0.05;
  return bonus;
}

/**
 * 按射程排布 5 人站位：
 * 槽位 0..4 对应城墙左→右；射程较短的主力放中间（槽 2 → 1 → 3），超远程放两侧（槽 0 / 4）
 */
export function sortLineupByRange(heroIds: string[]): string[] {
  const valid = heroIds.filter((id) => Boolean(HERO_MAP[id]));
  if (valid.length <= 2) return valid;
  // 按射程升序（短射程在前，需要放居中位）
  const byRangeAsc = [...valid].sort((a, b) => (HERO_MAP[a]?.range ?? 600) - (HERO_MAP[b]?.range ?? 600));
  const slotPriority = [2, 1, 3, 0, 4];
  const placed: string[] = new Array(valid.length);
  if (valid.length === 5) {
    byRangeAsc.forEach((id, idx) => {
      placed[slotPriority[idx]] = id;
    });
    return placed;
  }
  return byRangeAsc;
}

/**
 * 一键最强组合枚举算法（V1 4.3.3）：
 * - 英雄数 ≤ 16 时直接枚举 C(N, min(5, N))；> 16 时预剪枝取 Top 16 保证耗时 < 5ms
 * - score = Σ heroPower × (1 + 阵营羁绊系数 + 定位覆盖分)
 */
export function computeBestLineup(save: PlayerSaveData): string[] {
  const owned = Object.values(save.heroes ?? {});
  if (owned.length === 0) return [];
  if (owned.length <= 5) {
    return sortLineupByRange(owned.map((h) => h.id));
  }

  // 预剪枝至最多 16 名候选
  const powerMap = new Map<string, number>();
  for (const h of owned) {
    powerMap.set(h.id, calcHeroPower(h));
  }
  const sortedIds = owned
    .map((h) => h.id)
    .sort((a, b) => (powerMap.get(b) ?? 0) - (powerMap.get(a) ?? 0));
  const candidates = sortedIds.slice(0, 16);

  let bestScore = -1;
  let bestCombo: string[] = candidates.slice(0, 5);

  const n = candidates.length;
  for (let a = 0; a < n - 4; a++) {
    const idA = candidates[a];
    const pA = powerMap.get(idA) ?? 0;
    for (let b = a + 1; b < n - 3; b++) {
      const idB = candidates[b];
      const pAB = pA + (powerMap.get(idB) ?? 0);
      for (let c = b + 1; c < n - 2; c++) {
        const idC = candidates[c];
        const pABC = pAB + (powerMap.get(idC) ?? 0);
        for (let d = c + 1; d < n - 1; d++) {
          const idD = candidates[d];
          const pABCD = pABC + (powerMap.get(idD) ?? 0);
          for (let e = d + 1; e < n; e++) {
            const idE = candidates[e];
            const combo = [idA, idB, idC, idD, idE];
            const baseSum = pABCD + (powerMap.get(idE) ?? 0);
            const score = baseSum * (1 + getBondEstimateBonus(combo) + getRoleCoverageBonus(combo));
            if (score > bestScore) {
              bestScore = score;
              bestCombo = combo;
            }
          }
        }
      }
    }
  }

  return sortLineupByRange(bestCombo);
}

/** 一键套用推荐阵容：仅填入已拥有英雄，返回上阵列表与缺失列表 */
export function applyRecommendedLineup(
  recommendedIds: string[],
  ownedHeroIds: Record<string, unknown>,
): { applied: string[]; missing: string[] } {
  const applied: string[] = [];
  const missing: string[] = [];
  for (const id of recommendedIds) {
    if (ownedHeroIds[id]) applied.push(id);
    else missing.push(id);
  }
  return { applied, missing };
}
