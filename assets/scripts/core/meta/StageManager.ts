import { GUIDE_TASK_CONFIGS, type GuideTaskConfig } from '../configs/GuideTaskConfigs.ts';
import { HERO_MAP } from '../configs/HeroConfigs.ts';
import { getChapterChestRewards, getStageConfig, STAGE_CONFIGS } from '../configs/StageConfigs.ts';
import type { ResourceManager } from '../ResourceManager.ts';
import type { LoreBondSummary, PlayerSaveData, TeamBondSummary } from '../types.ts';
import {
  calcHeroPower,
  calcTeamPower,
  calcWallStats,
  getHeroLevelUpCost,
  getStarUpSoulCost,
  getTierBreakCost,
  needsTierBreakthrough,
} from './GrowthSystem.ts';

export const SWEEP_DAILY_LIMIT = 50;
export const REPEAT_FULL_CLEAR_DAILY_LIMIT = 20;

export interface ChapterNodeInfo {
  stageId: number;
  label: string;
  cleared: boolean;
  stars: number;
}

export interface ChapterProgressInfo {
  chapter: number;
  clearedCount: number;
  totalInChapter: number;
  nodes: ChapterNodeInfo[]; // 本章前 4 关节点
  bossStageId: number;
  bossCleared: boolean;
  chestClaimed: boolean;
  chestCanClaim: boolean;
  chestRewards: Record<string, number>;
}

export interface PreBattleCheckResult {
  ok: boolean;
  warningKind?: 'empty' | 'not_full' | 'low_power';
  message?: string;
  teamPower: number;
  recommendedPower: number;
}

export interface PowerBreakdownItem {
  label: string;
  value: number;
  ratio: number;
  colorHex: string;
}

export interface PowerUpgradeSuggestion {
  title: string;
  desc: string;
  route: 'team' | 'formation' | 'gacha' | 'wall';
  priorityScore: number;
}

export interface PowerBreakdownReport {
  totalPower: number;
  items: PowerBreakdownItem[];
  suggestions: PowerUpgradeSuggestion[];
}

export interface GuideTaskStatus {
  index: number;
  total: number;
  config: GuideTaskConfig;
  progress: number;
  completed: boolean;
}

/** 内置本地测试兑换码表（P1 切换为云函数核销） */
export const LOCAL_GIFT_CODES: Record<string, { label: string; rewards: Record<string, number> }> = {
  SGVIP666: {
    label: '开服豪礼',
    rewards: { gem: 300, recruit_token: 2, coin: 2000 },
  },
  ZHUGONG888: {
    label: '主公大礼',
    rewards: { gem: 200, food: 1500, tier_token: 10, sweep_token: 5 },
  },
  TAFANG2026: {
    label: '策士礼包',
    rewards: { any_soul: 5, coin: 3000, recruit_token: 1 },
  },
};

export function ensureStageSave(save: PlayerSaveData): NonNullable<PlayerSaveData['stage']> {
  if (!save.stage) {
    save.stage = {
      highestCleared: save.maxClearedStage ?? 0,
      currentSelected: save.currentStage ?? 1,
      stars: {},
      cleared: {},
      chapterChestClaimed: {},
      sweepUsedToday: 0,
      repeatClearToday: 0,
    };
  }
  if (!save.stage.stars) save.stage.stars = {};
  if (!save.stage.cleared) save.stage.cleared = {};
  if (!save.stage.chapterChestClaimed) save.stage.chapterChestClaimed = {};
  if (typeof save.stage.sweepUsedToday !== 'number') save.stage.sweepUsedToday = 0;
  if (typeof save.stage.repeatClearToday !== 'number') save.stage.repeatClearToday = 0;
  return save.stage;
}

/** 计算指定章节的 4 进度节点 + 第 5 关章节宝箱状态 */
export function getChapterProgress(save: PlayerSaveData, chapter: number): ChapterProgressInfo {
  const st = ensureStageSave(save);
  const startId = (chapter - 1) * 5 + 1;
  const maxCleared = Math.max(save.maxClearedStage ?? 0, st.highestCleared ?? 0);
  const nodes: ChapterNodeInfo[] = [];
  let clearedCount = 0;

  for (let i = 0; i < 4; i++) {
    const sid = startId + i;
    const cleared = maxCleared >= sid || Boolean(st.cleared[String(sid)]);
    if (cleared) clearedCount += 1;
    nodes.push({
      stageId: sid,
      label: `${chapter}-${i + 1}`,
      cleared,
      stars: st.stars[String(sid)] ?? (cleared ? 3 : 0),
    });
  }

  const bossStageId = startId + 4;
  const bossCleared = maxCleared >= bossStageId || Boolean(st.cleared[String(bossStageId)]);
  if (bossCleared) clearedCount += 1;

  const chestClaimed = Boolean(st.chapterChestClaimed[String(chapter)]);
  const chestCanClaim = clearedCount >= 5 && !chestClaimed;

  return {
    chapter,
    clearedCount,
    totalInChapter: 5,
    nodes,
    bossStageId,
    bossCleared,
    chestClaimed,
    chestCanClaim,
    chestRewards: getChapterChestRewards(chapter),
  };
}

/** 领取章节通关宝箱（全章 5 关全部通关且未领取） */
export function claimChapterChest(
  save: PlayerSaveData,
  resources: ResourceManager,
  chapter: number,
): { ok: boolean; message: string; rewards?: Record<string, number> } {
  const prog = getChapterProgress(save, chapter);
  if (prog.chestClaimed) {
    return { ok: false, message: `第 ${chapter} 章宝箱已领取` };
  }
  if (!prog.chestCanClaim) {
    return { ok: false, message: `通关第 ${chapter} 章全部 5 关后可领取（当前 ${prog.clearedCount}/5）` };
  }
  const st = ensureStageSave(save);
  st.chapterChestClaimed[String(chapter)] = true;
  resources.add(prog.chestRewards, `chapter_chest_${chapter}`, true);
  return {
    ok: true,
    message: `成功领取第 ${chapter} 章通关宝箱！`,
    rewards: prog.chestRewards,
  };
}

/** 战前 3 步防呆检查（空阵容拦截 -> 未满 5 人提醒 -> 战力低于推荐 70% 提示） */
export function checkPreBattle(
  save: PlayerSaveData,
  teamPower: number,
  stageId: number,
): PreBattleCheckResult {
  const cfg = getStageConfig(stageId);
  const teamCount = save.team.filter((id) => Boolean(save.heroes[id])).length;
  const ownedCount = Object.keys(save.heroes).length;

  if (teamCount === 0) {
    return {
      ok: false,
      warningKind: 'empty',
      message: '当前未上阵任何门客，请先布阵！',
      teamPower,
      recommendedPower: cfg.recommendedPower,
    };
  }

  if (teamCount < 5 && ownedCount > teamCount) {
    return {
      ok: false,
      warningKind: 'not_full',
      message: `当前仅上阵 ${teamCount}/5 人，还有闲置门客未上阵，是否先前往布阵？`,
      teamPower,
      recommendedPower: cfg.recommendedPower,
    };
  }

  if (teamPower < Math.floor(cfg.recommendedPower * 0.7)) {
    return {
      ok: false,
      warningKind: 'low_power',
      message: `当前阵容战力（${teamPower}）低于本关推荐战力（${cfg.recommendedPower}）的 70%，是否先去提升战力？`,
      teamPower,
      recommendedPower: cfg.recommendedPower,
    };
  }

  return {
    ok: true,
    teamPower,
    recommendedPower: cfg.recommendedPower,
  };
}

/** 获取某关卡历史星级（0 = 未通关，1~3 = 星级） */
export function getStageStars(save: PlayerSaveData, stageId: number): number {
  const st = ensureStageSave(save);
  return st.stars[String(stageId)] ?? 0;
}

/** 三星扫荡（单次或 N 连，原子扣扫荡令并按非首通掉落汇总发放） */
export function sweepStage(
  save: PlayerSaveData,
  resources: ResourceManager,
  stageId: number,
  requestedTimes: number,
): {
  ok: boolean;
  message: string;
  times: number;
  rewards?: Record<string, number>;
  missingId?: string;
  currentAmount?: number;
  requiredAmount?: number;
} {
  const times = Math.max(1, Math.floor(requestedTimes));
  const stars = getStageStars(save, stageId);
  if (stars < 3) {
    return { ok: false, message: '需三星通关本关后才可扫荡', times: 0 };
  }

  const st = ensureStageSave(save);
  const remainToday = Math.max(0, SWEEP_DAILY_LIMIT - st.sweepUsedToday);
  if (remainToday <= 0) {
    return { ok: false, message: `今日扫荡已达上限（${SWEEP_DAILY_LIMIT} 次）`, times: 0 };
  }
  if (times > remainToday) {
    return { ok: false, message: `今日剩余扫荡次数不足（剩余 ${remainToday} 次）`, times: 0 };
  }

  const spend = resources.spend({ sweep_token: times }, `sweep_stage_${stageId}`, true);
  if (!spend.ok) {
    return {
      ok: false,
      message: `扫荡令不足（需要 ${times}，当前 ${spend.currentAmount ?? 0}）`,
      times: 0,
      missingId: 'sweep_token',
      currentAmount: spend.currentAmount,
      requiredAmount: times,
    };
  }

  const cfg = getStageConfig(stageId);
  const rewards: Record<string, number> = {
    coin: cfg.rewardGold * times,
    food: cfg.rewardExpPill * times,
    tier_token: Math.max(1, Math.round(cfg.rewardStone * 0.5)) * times,
  };

  st.sweepUsedToday += times;
  resources.add(rewards, `sweep_reward_${stageId}`, true);

  return {
    ok: true,
    message: `成功扫荡 ${cfg.name} ×${times} 次！`,
    times,
    rewards,
  };
}

/** 获取当前线性主线引导任务状态（全部完成返回 null） */
export function getCurrentGuideTask(save: PlayerSaveData): GuideTaskStatus | null {
  const idx = save.tasks?.guideTaskIdx ?? 0;
  if (idx < 0 || idx >= GUIDE_TASK_CONFIGS.length) return null;
  const config = GUIDE_TASK_CONFIGS[idx];
  const progress = Math.min(config.target, config.getProgress(save));
  return {
    index: idx,
    total: GUIDE_TASK_CONFIGS.length,
    config,
    progress,
    completed: progress >= config.target,
  };
}

/** 领取当前引导任务奖励并自动切换至下一条 */
export function claimCurrentGuideTask(
  save: PlayerSaveData,
  resources: ResourceManager,
): { ok: boolean; message: string; rewards?: Record<string, number>; completedTaskTitle?: string } {
  const cur = getCurrentGuideTask(save);
  if (!cur) return { ok: false, message: '主线引导任务已全部完成' };
  if (!cur.completed) {
    return { ok: false, message: `任务未完成（${cur.progress}/${cur.config.target}）` };
  }
  if (!save.tasks) {
    save.tasks = { guideStep: 0, guideTaskIdx: 0, daily: {} };
  }
  save.tasks.guideTaskIdx = cur.index + 1;
  resources.add(cur.config.rewards, `guide_task_${cur.config.id}`, true);
  return {
    ok: true,
    message: `完成任务「${cur.config.title}」，获得 ${cur.config.rewardSummary}`,
    rewards: cur.config.rewards,
    completedTaskTitle: cur.config.title,
  };
}

/** 计算战力构成占比 + 性价比最高的前 3 条提升途径 */
export function calcPowerBreakdown(
  save: PlayerSaveData,
  bonds: TeamBondSummary,
  resources: ResourceManager,
  lore?: LoreBondSummary,
  extraAtkPct = 0,
  extraWallHpPct = 0,
): PowerBreakdownReport {
  const totalPower = Math.max(1, calcTeamPower(save, bonds, lore, extraAtkPct, extraWallHpPct));
  const colAtkPct = (lore?.collectionAtkPct ?? 0) + Math.max(0, extraAtkPct);
  let heroLevelPart = 0;
  let heroStarPart = 0;
  let heroTierPart = 0;

  for (const id of save.team) {
    const hs = save.heroes[id];
    if (!hs) continue;
    const p = calcHeroPower(hs, colAtkPct);
    // 按成长权重拆解估算构成占比
    const lvWeight = 0.52;
    const starWeight = Math.min(0.32, 0.14 + (hs.stars - 1) * 0.05);
    const tierWeight = Math.max(0.16, 1 - lvWeight - starWeight);
    heroLevelPart += Math.round(p * lvWeight);
    heroStarPart += Math.round(p * starWeight);
    heroTierPart += Math.round(p * tierWeight);
  }

  let lordSkillPart = 0;
  for (const sid of save.lordSkills?.equipped ?? []) {
    lordSkillPart += Math.max(0, (save.lordSkills?.levels?.[sid] ?? 1) - 1) * 60;
  }
  const bondPart = bonds.activations.length * 420 + (lore?.activeList.length ?? 0) * 320;
  const wallPart = Math.round(calcWallStats(save.wallLevel).maxHp * 0.25) + lordSkillPart;
  const sum = Math.max(1, heroLevelPart + heroStarPart + heroTierPart + bondPart + wallPart);

  const items: PowerBreakdownItem[] = [
    { label: '门客等级', value: heroLevelPart, ratio: heroLevelPart / sum, colorHex: '#38BDF8' },
    { label: '门客星级', value: heroStarPart, ratio: heroStarPart / sum, colorHex: '#FACC15' },
    { label: '门客进阶', value: heroTierPart, ratio: heroTierPart / sum, colorHex: '#C084FC' },
    { label: '阵营羁绊', value: bondPart, ratio: bondPart / sum, colorHex: '#34D399' },
    { label: '城墙城防', value: wallPart, ratio: wallPart / sum, colorHex: '#F97316' },
  ];

  // 动态评估最划算提升途径并排序取前 3
  const suggestions: PowerUpgradeSuggestion[] = [];
  const coin = resources.get('coin');
  const food = resources.get('food');
  const tierToken = resources.get('tier_token');
  const anySoul = resources.get('any_soul');
  const ownedCount = Object.keys(save.heroes).length;

  if (save.team.length < 5 && ownedCount > save.team.length) {
    suggestions.push({
      title: '补满 5 人阵容',
      desc: `当前仅上阵 ${save.team.length} 人，还有闲置门客可直接补位大幅提战`,
      route: 'formation',
      priorityScore: 100,
    });
  }

  let canUpgradeHero: string | null = null;
  let canBreakHero: string | null = null;
  let canStarHero: string | null = null;
  for (const id of save.team) {
    const hs = save.heroes[id];
    const cfg = HERO_MAP[id];
    if (!hs || !cfg) continue;
    if (needsTierBreakthrough(hs)) {
      const c = getTierBreakCost(hs.tier);
      if (!canBreakHero && coin >= c.coin && tierToken >= c.tierToken) canBreakHero = cfg.name;
    } else {
      const c = getHeroLevelUpCost(hs.level);
      if (!canUpgradeHero && coin >= c.coin && food >= c.food) canUpgradeHero = cfg.name;
    }
    const sc = getStarUpSoulCost(hs.stars);
    if (
      !canStarHero &&
      sc &&
      resources.get(`soul_${id}`) >= sc.heroSoul &&
      resources.get(`faction_soul_${cfg.faction}`) >= sc.factionSoul &&
      anySoul >= sc.anySoul
    ) {
      canStarHero = cfg.name;
    }
  }

  if (canBreakHero) {
    suggestions.push({
      title: `进阶 ${canBreakHero}`,
      desc: '将符与铜钱充足，突破阶位可解锁等级上限并获得高额属性',
      route: 'team',
      priorityScore: 95,
    });
  }
  if (canStarHero) {
    suggestions.push({
      title: `升星 ${canStarHero}`,
      desc: '三魂材料齐备，升星可提升攻击系数并额外获得 +1 技能点',
      route: 'team',
      priorityScore: 92,
    });
  }
  if (canUpgradeHero) {
    suggestions.push({
      title: `升级 ${canUpgradeHero}`,
      desc: '铜钱与粮草充裕，优先提升上阵主力等级立竿见影',
      route: 'team',
      priorityScore: 88,
    });
  }

  const wallCost = calcWallStats(save.wallLevel).upgradeGold;
  if (coin >= wallCost) {
    suggestions.push({
      title: `强化城墙至 Lv.${save.wallLevel + 1}`,
      desc: `仅需 ${wallCost} 铜钱，直接提升城墙血量与防线容错`,
      route: 'wall',
      priorityScore: 80,
    });
  }

  if (bonds.activations.length === 0) {
    suggestions.push({
      title: '凑齐阵营羁绊',
      desc: '同阵营上阵 2/3/4 人可激活强力全局羁绊加成',
      route: 'formation',
      priorityScore: 76,
    });
  }

  if (resources.get('recruit_token') > 0 || resources.get('gem') >= 150) {
    suggestions.push({
      title: '前往招贤招募强将',
      desc: '获取高稀有度门客与升星魂石，快速拉升队伍上限',
      route: 'gacha',
      priorityScore: 70,
    });
  }

  // 兜底补齐至 3 条
  const fallbacks: PowerUpgradeSuggestion[] = [
    { title: '培养上阵主力门客', desc: '通过挂机/扫荡积累铜钱粮草持续提升等级', route: 'team', priorityScore: 50 },
    { title: '优化站位与羁绊配队', desc: '短射程放中间、凑 2+2 或 3+2 阵营组合', route: 'formation', priorityScore: 45 },
    { title: '招贤获取新将与魂石', desc: '每日免费 1 抽与招贤令积累强力 SSR', route: 'gacha', priorityScore: 40 },
  ];
  for (const fb of fallbacks) {
    if (suggestions.length >= 3) break;
    if (!suggestions.some((s) => s.route === fb.route && s.title === fb.title)) {
      suggestions.push(fb);
    }
  }

  suggestions.sort((a, b) => b.priorityScore - a.priorityScore);
  return {
    totalPower,
    items,
    suggestions: suggestions.slice(0, 3),
  };
}

/** 校验并兑换本地兑换码（一次性防重领，大小写不敏感） */
export function redeemGiftCode(
  save: PlayerSaveData,
  resources: ResourceManager,
  rawCode: string,
): { ok: boolean; message: string; rewards?: Record<string, number>; label?: string } {
  const code = rawCode.trim().toUpperCase();
  if (code.length < 6 || code.length > 16) {
    return { ok: false, message: '兑换码格式不正确（需 6~16 位）' };
  }
  const entry = LOCAL_GIFT_CODES[code];
  if (!entry) {
    return { ok: false, message: '兑换码无效，请核对后重试' };
  }
  if (!save.profile) {
    save.profile = { name: '主公', avatar: 'hud_avatar_lord', nobility: 1, vip: 0, vipExp: 0, renamedCount: 0, redeemedCodes: [] };
  }
  if (!save.profile.redeemedCodes) save.profile.redeemedCodes = [];
  if (save.profile.redeemedCodes.includes(code)) {
    return { ok: false, message: '该兑换码已使用，无法重复领取' };
  }

  save.profile.redeemedCodes.push(code);
  resources.add(entry.rewards, `gift_code_${code}`, true);
  return {
    ok: true,
    message: `兑换成功！获得【${entry.label}】`,
    rewards: entry.rewards,
    label: entry.label,
  };
}

export function getTotalStageCount(): number {
  return STAGE_CONFIGS.length;
}
