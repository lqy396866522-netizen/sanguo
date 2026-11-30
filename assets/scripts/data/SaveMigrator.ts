import { STARTER_HERO_IDS } from '../core/configs/HeroConfigs.ts';
import { createInitialMailSave } from '../core/meta/MailSystem.ts';
import { createInitialTownSave } from '../core/meta/TownSystem.ts';
import { TimeService } from '../core/TimeService.ts';
import type { HeroSaveState, PlayerSaveData } from '../core/types.ts';

export const CURRENT_SAVE_VERSION = 2;

function generateUid(nowMs: number): string {
  const rand = Math.floor(Math.random() * 0xffffff)
    .toString(16)
    .padStart(6, '0');
  return `u_${nowMs.toString(36)}_${rand}`;
}

/** 计算关键资产校验和（简易防篡改位） */
export function computeSaveChecksum(save: PlayerSaveData): string {
  const r = save.resources ?? {};
  const heroCount = Object.keys(save.heroes ?? {}).length;
  let totalLv = 0;
  let totalStars = 0;
  for (const h of Object.values(save.heroes ?? {})) {
    totalLv += h.level || 0;
    totalStars += h.stars || 0;
  }
  const payload = [
    save.version,
    Math.floor(r.coin ?? save.gold ?? 0),
    Math.floor(r.gem ?? save.gem ?? 0),
    Math.floor(r.food ?? save.expPill ?? 0),
    Math.floor(r.tier_token ?? save.stone ?? 0),
    heroCount,
    totalLv,
    totalStars,
    save.maxClearedStage ?? 0,
  ].join('|');

  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

/** 创建全新 V2 存档（含全部 V1 口径字段 + 兼容镜像） */
export function createInitialSaveV2(nowMs: number = TimeService.now()): PlayerSaveData {
  const dayKey = TimeService.getBeijingDayKey(nowMs);
  const heroes: Record<string, HeroSaveState> = {};
  const souls: Record<string, number> = {
    faction_soul_immortal: 0,
    faction_soul_demon: 0,
    faction_soul_general: 0,
    faction_soul_strategist: 0,
  };

  for (const id of STARTER_HERO_IDS) {
    heroes[id] = {
      id,
      level: 1,
      tier: 0,
      stars: 1,
      shards: 0,
      skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 },
      skillPointTarget: 'ult',
      isNew: false,
    };
    souls[`soul_${id}`] = 0;
  }

  const idleStart = nowMs - 20 * 60_000;
  const save: PlayerSaveData = {
    version: CURRENT_SAVE_VERSION,
    uid: generateUid(nowMs),
    createdAt: nowMs,
    updatedAt: nowMs,
    lastLoginAt: nowMs,
    lastActiveAt: nowMs,

    profile: {
      name: '新晋主公',
      avatar: STARTER_HERO_IDS[0] ?? 'wukong',
      nobility: 0,
      vip: 0,
      vipExp: 0,
      renamedCount: 0,
    },
    resources: {
      coin: 1200,
      food: 200,
      wood: 0,
      iron: 0,
      gem: 2400,
      recruit_token: 1,
      tier_token: 30,
      any_soul: 0,
      recruit_seal: 0,
      speed_token: 0,
      sweep_token: 3,
    },
    souls,
    lineups: {
      current: 0,
      presets: [
        { name: '方案一', heroIds: [...STARTER_HERO_IDS] },
        { name: '方案二', heroIds: [...STARTER_HERO_IDS] },
        { name: '方案三', heroIds: [...STARTER_HERO_IDS] },
      ],
    },
    stage: {
      highestCleared: 0,
      currentSelected: 1,
      stars: {},
      cleared: {},
      chapterChestClaimed: {},
      sweepUsedToday: 0,
      repeatClearToday: 0,
    },
    gacha: {
      level: 1,
      exp: 0,
      totalPulls: 0,
      freeUsedDayKey: 0,
      skipAnim: false,
      pools: {
        immortal: { pulls: 0, sinceSSR: 0 },
        demon: { pulls: 0, sinceSSR: 0 },
        general: { pulls: 0, sinceSSR: 0 },
        strategist: { pulls: 0, sinceSSR: 0 },
      },
      milestoneClaimed: [],
      levelRewardClaimed: [],
    },
    idle: {
      lastClaimAt: idleStart,
      fastAdUsedToday: 0,
      fastGemUsedToday: 0,
    },
    wall: {
      lv: 1,
      traps: [null, null, null],
      nobilityLv: 1,
      lastSalaryDay: '',
    },
    tasks: {
      guideStep: 1,
      guideTaskIdx: 0,
      daily: {},
    },
    bag: {},
    settings: {
      music: true,
      sfx: true,
      vibrate: true,
      powerSave: false,
      speed: 1,
      autoBattle: false,
      autoPerk: false,
      autoUlt: false,
      heroViewMode: 'list',
      collapseLeftEvents: false,
      collapsePerkPanel: false,
    },
    daily: {
      dayKey,
      resetAt: nowMs,
      adCounts: {},
      skipConfirmKeys: [],
      taskProgress: { login: 1 },
      taskClaimed: [],
      activity: 0,
      chestClaimed: [],
    },
    loreCollectionClaimed: {},
    codex: { heroClaimed: [], milestoneClaimed: [], enemyClaimed: [] },
    heroMasterClaimed: { level: 0, stars: 0, tier: 0 },
    lordSkills: {
      equipped: ['drum', 'iron_wall', 'thunder'],
      levels: { drum: 1, focus_boost: 1, iron_wall: 1, thunder: 1, soul_banner: 1 },
    },
    town: createInitialTownSave(nowMs),
    signin: {
      loginDays: 1,
      lastLoginDayKey: dayKey,
      newbieClaimed: [],
      monthlyCycleCount: 0,
      monthlySignedDays: 0,
      monthlyLastSignDayKey: 0,
    },
    mails: createInitialMailSave(nowMs),

    // V1 兼容镜像
    gold: 1200,
    gem: 2400,
    expPill: 200,
    stone: 30,
    wallLevel: 1,
    maxClearedStage: 0,
    currentStage: 1,
    heroes,
    team: [...STARTER_HERO_IDS],
    pitySrCount: 0,
    pitySsrCount: 0,
    totalPulls: 0,
    lastIdleClaimMs: idleStart,
    claimedMilestones: [],
  };

  save.checksum = computeSaveChecksum(save);
  return save;
}

/** 校验对象是否具备最基本存档合法结构 */
export function isValidSaveShape(raw: unknown): raw is PlayerSaveData {
  if (!raw || typeof raw !== 'object') return false;
  const obj = raw as Record<string, unknown>;
  if (typeof obj.version !== 'number' || obj.version < 1) return false;
  if (!obj.heroes || typeof obj.heroes !== 'object') return false;
  if (!Array.isArray(obj.team)) return false;
  return true;
}

/**
 * 渐进双写同步：确保旧顶层字段（gold/gem/expPill/stone/team/wallLevel/maxClearedStage/lastIdleClaimMs）
 * 与 V2 结构化字段（resources/souls/lineups/stage/idle/wall/gacha）保持一致。
 * direction = 'legacy_to_v2'（默认，适配当前仍写旧字段的 MVP 模块）
 */
export function syncLegacyToV2(save: PlayerSaveData, nowMs: number = TimeService.now()): void {
  save.version = CURRENT_SAVE_VERSION;
  save.updatedAt = nowMs;

  if (!save.resources) save.resources = {};
  save.resources.coin = Math.max(0, Math.floor(save.gold ?? 0));
  save.resources.gem = Math.max(0, Math.floor(save.gem ?? 0));
  save.resources.food = Math.max(0, Math.floor(save.expPill ?? 0));
  save.resources.tier_token = Math.max(0, Math.floor(save.stone ?? 0));
  save.resources.wood = save.resources.wood ?? 0;
  save.resources.iron = save.resources.iron ?? 0;
  save.resources.recruit_token = save.resources.recruit_token ?? 0;
  save.resources.any_soul = save.resources.any_soul ?? 0;
  save.resources.recruit_seal = save.resources.recruit_seal ?? 0;
  save.resources.speed_token = save.resources.speed_token ?? 0;
  save.resources.sweep_token = save.resources.sweep_token ?? 3;

  if (!save.souls) save.souls = {};
  for (const [heroId, hs] of Object.entries(save.heroes ?? {})) {
    save.souls[`soul_${heroId}`] = Math.max(0, Math.floor(hs.shards ?? 0));
    if (!hs.skillLv) hs.skillLv = { basic: 1, skill: 1, ult: 1, passive: 1 };
    if (!hs.skillPointTarget) hs.skillPointTarget = 'ult';
    if (typeof hs.isNew !== 'boolean') hs.isNew = false;
  }

  if (!save.lineups) {
    save.lineups = {
      current: 0,
      presets: [
        { name: '方案一', heroIds: [...save.team] },
        { name: '方案二', heroIds: [...save.team] },
        { name: '方案三', heroIds: [...save.team] },
      ],
    };
  } else {
    const idx = Math.max(0, Math.min(save.lineups.presets.length - 1, save.lineups.current));
    if (save.lineups.presets[idx]) {
      save.lineups.presets[idx].heroIds = [...save.team];
    }
  }

  if (!save.wall) save.wall = { lv: save.wallLevel ?? 1, traps: [null, null, null], nobilityLv: 1, lastSalaryDay: '' };
  if (!save.loreCollectionClaimed) save.loreCollectionClaimed = {};
  if (!save.codex) save.codex = { heroClaimed: [], milestoneClaimed: [], enemyClaimed: [] };
  if (!Array.isArray(save.codex.heroClaimed)) save.codex.heroClaimed = [];
  if (!Array.isArray(save.codex.milestoneClaimed)) save.codex.milestoneClaimed = [];
  if (!Array.isArray(save.codex.enemyClaimed)) save.codex.enemyClaimed = [];
  if (!save.heroMasterClaimed) save.heroMasterClaimed = { level: 0, stars: 0, tier: 0 };
  if (!save.lordSkills) {
    save.lordSkills = {
      equipped: ['drum', 'iron_wall', 'thunder'],
      levels: { drum: 1, focus_boost: 1, iron_wall: 1, thunder: 1, soul_banner: 1 },
    };
  }
  if (!save.town) {
    save.town = createInitialTownSave(nowMs);
  }
  if (!save.signin) {
    save.signin = {
      loginDays: 1,
      lastLoginDayKey: TimeService.getBeijingDayKey(nowMs),
      newbieClaimed: [],
      monthlyCycleCount: 0,
      monthlySignedDays: 0,
      monthlyLastSignDayKey: 0,
    };
  }
  if (!save.mails) {
    save.mails = createInitialMailSave(nowMs);
  }
  save.wall.lv = save.wallLevel ?? 1;
  if (!save.wall.nobilityLv || save.wall.nobilityLv < 1) save.wall.nobilityLv = 1;
  if (typeof save.wall.lastSalaryDay !== 'string') save.wall.lastSalaryDay = '';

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
  save.stage.highestCleared = save.maxClearedStage ?? 0;
  save.stage.currentSelected = save.currentStage ?? 1;
  for (let s = 1; s <= save.maxClearedStage; s++) {
    save.stage.cleared[String(s)] = true;
  }

  if (!save.idle) {
    save.idle = { lastClaimAt: save.lastIdleClaimMs ?? nowMs, fastAdUsedToday: 0, fastGemUsedToday: 0 };
  }
  save.idle.lastClaimAt = save.lastIdleClaimMs ?? nowMs;

  if (!save.gacha) {
    save.gacha = {
      level: 1,
      exp: 0,
      totalPulls: save.totalPulls ?? 0,
      freeUsedDayKey: 0,
      skipAnim: false,
      pools: {},
      milestoneClaimed: [...(save.claimedMilestones ?? [])],
      levelRewardClaimed: [],
    };
  }
  save.gacha.totalPulls = save.totalPulls ?? 0;
  save.gacha.milestoneClaimed = [...(save.claimedMilestones ?? [])];

  save.checksum = computeSaveChecksum(save);
}

/** 链式版本迁移：支持 v1 → v2 以及 v2 缺失字段自动补齐 */
export function migrateSave(raw: unknown, nowMs: number = TimeService.now()): {
  save: PlayerSaveData;
  migratedFromVersion: number | null;
} {
  if (!isValidSaveShape(raw)) {
    throw new Error('INVALID_SAVE_SHAPE');
  }

  const fromVer = raw.version;
  const fresh = createInitialSaveV2(nowMs);

  // 深合并基础字段，防止老档或半残档缺子对象
  const merged: PlayerSaveData = {
    ...fresh,
    ...raw,
    version: CURRENT_SAVE_VERSION,
    uid: raw.uid || fresh.uid,
    createdAt: raw.createdAt || nowMs,
    updatedAt: nowMs,
    lastLoginAt: nowMs,
    lastActiveAt: raw.lastActiveAt || nowMs,
    profile: { ...fresh.profile!, ...(raw.profile ?? {}) },
    resources: { ...fresh.resources!, ...(raw.resources ?? {}) },
    souls: { ...fresh.souls!, ...(raw.souls ?? {}) },
    stage: { ...fresh.stage!, ...(raw.stage ?? {}) },
    gacha: { ...fresh.gacha!, ...(raw.gacha ?? {}) },
    idle: { ...fresh.idle!, ...(raw.idle ?? {}) },
    wall: { ...fresh.wall!, ...(raw.wall ?? {}) },
    tasks: {
      ...fresh.tasks!,
      ...(raw.tasks ?? {}),
      // 已有进度的老号迁移自动豁免新手强引导
      guideStep:
        raw.tasks?.guideStep ?? ((raw.maxClearedStage ?? 0) > 0 ? 999 : 1),
    },
    bag: { ...(raw.bag ?? {}) },
    settings: { ...fresh.settings!, ...(raw.settings ?? {}) },
    daily: { ...fresh.daily!, ...(raw.daily ?? {}) },
    heroes: { ...(raw.heroes ?? {}) },
    team: Array.isArray(raw.team) ? [...raw.team] : [...fresh.team],
  };

  if (fromVer === 1) {
    // v1 -> v2 显式资产与进度映射
    merged.resources!.coin = Math.max(0, Math.floor(raw.gold ?? 0));
    merged.resources!.gem = Math.max(0, Math.floor(raw.gem ?? 0));
    merged.resources!.food = Math.max(0, Math.floor(raw.expPill ?? 0));
    merged.resources!.tier_token = Math.max(0, Math.floor(raw.stone ?? 0));
    for (const [hid, hs] of Object.entries(merged.heroes)) {
      merged.souls![`soul_${hid}`] = Math.max(0, Math.floor(hs.shards ?? 0));
      hs.skillLv = hs.skillLv ?? { basic: 1, skill: 1, ult: 1, passive: 1 };
      hs.skillPointTarget = hs.skillPointTarget ?? 'ult';
      hs.isNew = hs.isNew ?? false;
    }
    merged.lineups = {
      current: 0,
      presets: [
        { name: '方案一', heroIds: [...merged.team] },
        { name: '方案二', heroIds: [...merged.team] },
        { name: '方案三', heroIds: [...merged.team] },
      ],
    };
    merged.idle!.lastClaimAt = raw.lastIdleClaimMs ?? nowMs;
  }

  syncLegacyToV2(merged, nowMs);

  return {
    save: merged,
    migratedFromVersion: fromVer < CURRENT_SAVE_VERSION ? fromVer : null,
  };
}
