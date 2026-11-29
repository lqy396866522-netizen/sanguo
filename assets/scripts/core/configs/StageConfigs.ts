import { generateStageWavesV2 } from '../battle/BudgetCalc.ts';
import {
  calcMonsterSpeedFromTtw,
  LEGACY_KIND_TO_MONSTER_ID,
  MONSTER_TEMPLATES,
} from './MonsterConfigs.ts';
import type { EnemyKind, EnemyTemplate, StageConfig, WeatherId } from '../types.ts';
import { getWeatherConfig } from './WeatherConfigs.ts';

/** 兼容旧版 6 种 EnemyKind 的模板投影（速度已全面切换为 TTW 反推） */
export const ENEMY_TEMPLATES: Record<EnemyKind, EnemyTemplate> = (
  ['grunt', 'runner', 'tank', 'ranged', 'elite', 'boss'] as EnemyKind[]
).reduce(
  (acc, kind) => {
    const m = MONSTER_TEMPLATES[LEGACY_KIND_TO_MONSTER_ID[kind]];
    acc[kind] = {
      kind,
      name: m.name,
      hpMult: m.c,
      atkMult: m.atkMult,
      def: m.def,
      speed: Math.round(calcMonsterSpeedFromTtw(m.ttw, m.attackRange)),
      attackRange: m.attackRange,
      attackInterval: m.attackInterval,
      exp: m.exp,
      radius: m.radius,
      colorHex: m.colorHex,
    };
    return acc;
  },
  {} as Record<EnemyKind, EnemyTemplate>,
);

/** 10 章 50 关国风战地名称 */
const STAGE_NAMES: string[] = [
  // 第 1 章：荒原妖潮
  '1-1 荒村初阵', '1-2 幽林伏魔', '1-3 古道烽烟', '1-4 断桥血战', '1-5 妖王临城',
  // 第 2 章：寒江冰雪
  '2-1 寒江夜袭', '2-2 霜原铁骑', '2-3 冰封古关', '2-4 雪域魔潮', '2-5 玄冥冰主',
  // 第 3 章：炙炎赤壁
  '3-1 炙炎峡谷', '3-2 熔岩鬼兵', '3-3 赤壁残火', '3-4 业火焚城', '3-5 祝融魔尊',
  // 第 4 章：九幽黄泉
  '4-1 幽冥渡口', '4-2 白骨荒原', '4-3 黄泉古道', '4-4 九幽魔殿', '4-5 混沌天魔',
  // 第 5 章：铁马关山
  '5-1 关山列阵', '5-2 黑骑突围', '5-3 铁盾长街', '5-4 鼓角连营', '5-5 镇岳妖帅',
  // 第 6 章：霜雪孤城
  '6-1 朔风急报', '6-2 冰河暗渡', '6-3 影狼袭营', '6-4 绝壁霜城', '6-5 寒渊魔君',
  // 第 7 章：焦土焚天
  '7-1 焦土前沿', '7-2 火矢遮空', '7-3 岩甲冲阵', '7-4 烈焰炼狱', '7-5 焚天妖帝',
  // 第 8 章：鬼域迷城
  '8-1 迷雾荒丘', '8-2 妖医聚阵', '8-3 咒法乱神', '8-4 幽都铁幕', '8-5 冥府鬼皇',
  // 第 9 章：象阵破军
  '9-1 边塞告警', '9-2 重盾压境', '9-3 战象踏城', '9-4 百鬼夜行', '9-5 吞天魔尊',
  // 第 10 章：天下归心
  '10-1 决战前夜', '10-2 三军会猎', '10-3 魔潮倾城', '10-4 皇城血誓', '10-5 灭世终局',
];

/** 50 关渐进天时分配：1-1~1-4 固定清明，1-5 起循环体验全部 7 种天时 */
const WEATHER_CYCLE: WeatherId[] = [
  'war_drum', 'night_fog', 'harsh_winter', 'thunderstorm', 'scorching_sun', 'gloomy_wind', 'clear',
];

function resolveStageWeather(stageId: number): WeatherId {
  if (stageId <= 4) return 'clear';
  const presetFirst20: WeatherId[] = [
    'clear', 'clear', 'clear', 'clear', 'war_drum',
    'night_fog', 'harsh_winter', 'harsh_winter', 'thunderstorm', 'harsh_winter',
    'scorching_sun', 'scorching_sun', 'war_drum', 'scorching_sun', 'thunderstorm',
    'gloomy_wind', 'night_fog', 'gloomy_wind', 'war_drum', 'gloomy_wind',
  ];
  if (stageId <= presetFirst20.length) return presetFirst20[stageId - 1];
  return WEATHER_CYCLE[(stageId - 5) % WEATHER_CYCLE.length];
}

const CHAPTER_ENEMY_TAGS: Record<number, string[]> = {
  1: ['疾风狼妖·弱控制', '玄甲巨魔·弱破甲', '妖王·弱集火'],
  2: ['披甲妖兵·弱穿透', '火矢手·弱远程狙杀', '冰主·弱持续爆发'],
  3: ['黑鬃骑·弱减速击退', '影狼·弱AOE法伤', '魔尊·弱易伤反应'],
  4: ['战象·免击退重压', '重盾与妖医·弱集火点杀', '混沌天魔·全属性高抗'],
};

const CHAPTER_RECOMMENDED_FACTIONS: Record<number, Array<'immortal' | 'demon' | 'general' | 'strategist'>> = {
  1: ['immortal', 'general'],
  2: ['immortal', 'strategist'],
  3: ['demon', 'strategist'],
  4: ['immortal', 'demon'],
};

export const CHAPTER_FACTION_SOUL: Record<number, string> = {
  1: 'faction_soul_immortal',
  2: 'faction_soul_demon',
  3: 'faction_soul_general',
  4: 'faction_soul_strategist',
};

export function getChapterThemeIndex(chapter: number): 1 | 2 | 3 | 4 {
  return ((((Math.max(1, Math.floor(chapter)) - 1) % 4) + 1) as 1 | 2 | 3 | 4);
}

export function getChapterChestRewards(chapter: number): Record<string, number> {
  const theme = getChapterThemeIndex(chapter);
  const facKey = CHAPTER_FACTION_SOUL[theme] ?? 'faction_soul_immortal';
  return {
    recruit_token: 3,
    gem: 200,
    tier_token: 15,
    [facKey]: 5,
  };
}

/**
 * 百关防崩盘「玩家练度锚定」曲线：
 * 关卡血量/攻击与玩家英雄等级/星级/阶位成长函数保持同阶，可平滑扩展至 300~500 关不溢出。
 */
export function calcAnchoredStageScale(stageId: number): {
  targetHeroLv: number;
  targetStars: number;
  targetTier: number;
  hpScale: number;
  atkScale: number;
} {
  const n = Math.max(0, stageId - 1);
  const targetHeroLv = 1 + Math.floor(n * 2.2);
  const targetTier = Math.floor(targetHeroLv / 10);
  const starMult = 1 + Math.min(1.6, n * 0.032) + Math.max(0, n - 50) * 0.015;
  const targetStars = Math.min(5, 1 + Math.floor(n / 12));
  const lvMult = 1 + 0.08 * (targetHeroLv - 1);
  const tierMult = 1 + 0.035 * targetTier;
  // 叠乘极缓外围成长因子（专武/爵位/图鉴/词条配合），300 关约 1900x，绝不突破安全整数
  const hpScale = lvMult * starMult * tierMult * (1 + 0.012 * n);
  const atkScale = Math.pow(hpScale, 0.78);
  return { targetHeroLv, targetStars, targetTier, hpScale, atkScale };
}

/** 经 Node 50 关多阵容（5 推荐 + 10 随机）批测反推的 70~80% 通关率推荐战力表 */
export const CALIBRATED_RECOMMENDED_POWER: Record<number, number> = {
  1: 1165, 2: 1534, 3: 1800, 4: 2161, 5: 2530,
  6: 2940, 7: 3269, 8: 3504, 9: 3609, 10: 3717,
  11: 3829, 12: 3944, 13: 4062, 14: 4184, 15: 4310,
  16: 4439, 17: 4572, 18: 4709, 19: 4850, 20: 4996,
  21: 5146, 22: 5300, 23: 5459, 24: 5623, 25: 5792,
  26: 7550, 27: 7777, 28: 8010, 29: 8250, 30: 8498,
  31: 8753, 32: 9016, 33: 9301, 34: 9580, 35: 9867,
  36: 10231, 37: 10538, 38: 11024, 39: 11355, 40: 13972,
  41: 14574, 42: 15011, 43: 15461, 44: 15925, 45: 16403,
  46: 16895, 47: 22768, 48: 23451, 49: 24155, 50: 24880,
};

export const STAGE_CONFIGS: StageConfig[] = STAGE_NAMES.map((name, idx) => {
  const id = idx + 1;
  const chapter = Math.floor(idx / 5) + 1;
  const theme = getChapterThemeIndex(chapter);
  const anchor = calcAnchoredStageScale(id);
  const baseEnemyHp = Math.round(215 * anchor.hpScale);
  const baseEnemyAtk = Math.round(26 * anchor.atkScale);
  const weatherId = resolveStageWeather(id);
  const weather = getWeatherConfig(weatherId);
  const { waves, waveMetas } = generateStageWavesV2(id, chapter);
  const fallbackPower = Math.round(780 * anchor.hpScale);

  return {
    id,
    name,
    chapter,
    recommendedPower: CALIBRATED_RECOMMENDED_POWER[id] ?? fallbackPower,
    baseEnemyHp,
    baseEnemyAtk,
    waves,
    waveMetas,
    // 奖励采用平缓多项式增长，支撑 50~500 关经济不通胀
    rewardGold: Math.round(280 * Math.pow(1 + (id - 1) * 0.16, 1.35)),
    rewardExpPill: Math.round(35 * Math.pow(1 + (id - 1) * 0.14, 1.25)),
    rewardStone: Math.round(6 + id * 1.5),
    // V1 拍板口径：普通关首通 150 元宝，每章第 5 关 Boss 首通 200 元宝
    rewardGem: id % 5 === 0 ? 200 : 150,
    weatherId,
    weatherName: weather.name,
    weatherDesc: weather.desc,
    enemyTags: CHAPTER_ENEMY_TAGS[theme] ?? ['均衡妖潮'],
    recommendedFactions: CHAPTER_RECOMMENDED_FACTIONS[theme] ?? ['immortal', 'general'],
  };
});

export function getStageConfig(stageId: number): StageConfig {
  const clamped = Math.max(1, Math.min(STAGE_CONFIGS.length, stageId));
  return STAGE_CONFIGS[clamped - 1];
}
