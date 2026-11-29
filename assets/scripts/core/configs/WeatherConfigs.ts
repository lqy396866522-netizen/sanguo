import type { WeatherId } from '../types.ts';

/**
 * 7 种天时环境配置表（纯 TS，零引擎依赖）
 * - 直接驱动 BattleWorld 射程/敌移速/雷伤/灼烧/冻结/减速/毒伤/治疗护盾/刷怪数/击杀经验
 * - 主线关卡详情与战斗顶部天时弹窗共享同一份说明与推荐搭配
 */
export interface WeatherConfig {
  id: WeatherId;
  name: string;
  colorHex: string;
  desc: string;
  recommendText: string;
  // 战斗参数修正系数（默认均按 1.0 / 0 无修正）
  heroRangeMult: number;
  enemySpeedMult: number;
  lightningDmgMult: number;
  freezeDurDelta: number;      // 秒（正为延长，负为缩短，最低保底 0.5s）
  burnDurMult: number;
  burnDmgMult: number;
  slowValueMult: number;
  poisonDmgMult: number;
  wallHealShieldMult: number;
  spawnCountMult: number;      // 刷怪数倍率（向上取整）
  expGainMult: number;
}

export const WEATHER_CONFIGS: Record<WeatherId, WeatherConfig> = {
  clear: {
    id: 'clear',
    name: '清明',
    colorHex: '#38BDF8',
    desc: '天朗气清，战场无特殊增减益，适合稳健布阵与测试常规输出循环。',
    recommendText: '任意阵容皆宜',
    heroRangeMult: 1.0,
    enemySpeedMult: 1.0,
    lightningDmgMult: 1.0,
    freezeDurDelta: 0,
    burnDurMult: 1.0,
    burnDmgMult: 1.0,
    slowValueMult: 1.0,
    poisonDmgMult: 1.0,
    wallHealShieldMult: 1.0,
    spawnCountMult: 1.0,
    expGainMult: 1.0,
  },
  night_fog: {
    id: 'night_fog',
    name: '夜雾',
    colorHex: '#94A3B8',
    desc: '浓雾遮目：我方英雄射程 ×0.85，敌方移速 ×1.10。',
    recommendText: '推荐：远程/速射（花木兰、白起）与控场门客',
    heroRangeMult: 0.85,
    enemySpeedMult: 1.1,
    lightningDmgMult: 1.0,
    freezeDurDelta: 0,
    burnDurMult: 1.0,
    burnDmgMult: 1.0,
    slowValueMult: 1.0,
    poisonDmgMult: 1.0,
    wallHealShieldMult: 1.0,
    spawnCountMult: 1.0,
    expGainMult: 1.0,
  },
  thunderstorm: {
    id: 'thunderstorm',
    name: '雷雨',
    colorHex: '#60A5FA',
    desc: '雷电交加：雷系伤害（二郎真君、卧龙诸葛）×1.20，所有冻结持续时间 -0.5s（最低 0.5s）。',
    recommendText: '推荐：二郎真君、卧龙诸葛',
    heroRangeMult: 1.0,
    enemySpeedMult: 1.0,
    lightningDmgMult: 1.2,
    freezeDurDelta: -0.5,
    burnDurMult: 1.0,
    burnDmgMult: 1.0,
    slowValueMult: 1.0,
    poisonDmgMult: 1.0,
    wallHealShieldMult: 1.0,
    spawnCountMult: 1.0,
    expGainMult: 1.0,
  },
  scorching_sun: {
    id: 'scorching_sun',
    name: '烈日',
    colorHex: '#F97316',
    desc: '赤日炎炎：灼烧持续时间 ×1.30，减速效果 ×0.80。',
    recommendText: '推荐：莲花哪吒、忘川判官',
    heroRangeMult: 1.0,
    enemySpeedMult: 1.0,
    lightningDmgMult: 1.0,
    freezeDurDelta: 0,
    burnDurMult: 1.3,
    burnDmgMult: 1.0,
    slowValueMult: 0.8,
    poisonDmgMult: 1.0,
    wallHealShieldMult: 1.0,
    spawnCountMult: 1.0,
    expGainMult: 1.0,
  },
  harsh_winter: {
    id: 'harsh_winter',
    name: '寒冬',
    colorHex: '#7DD3FC',
    desc: '天寒地冻：冻结持续时间 +0.5s，灼烧伤害 ×0.80。',
    recommendText: '推荐：太阴星君、寒冰碎冰流',
    heroRangeMult: 1.0,
    enemySpeedMult: 1.0,
    lightningDmgMult: 1.0,
    freezeDurDelta: 0.5,
    burnDurMult: 1.0,
    burnDmgMult: 0.8,
    slowValueMult: 1.0,
    poisonDmgMult: 1.0,
    wallHealShieldMult: 1.0,
    spawnCountMult: 1.0,
    expGainMult: 1.0,
  },
  gloomy_wind: {
    id: 'gloomy_wind',
    name: '阴风',
    colorHex: '#A78BFA',
    desc: '阴风阵阵：中毒伤害 ×1.20，城墙护盾与治疗效果 ×0.80。',
    recommendText: '推荐：白骨妖姬、忘川判官（毒爆流）',
    heroRangeMult: 1.0,
    enemySpeedMult: 1.0,
    lightningDmgMult: 1.0,
    freezeDurDelta: 0,
    burnDurMult: 1.0,
    burnDmgMult: 1.0,
    slowValueMult: 1.0,
    poisonDmgMult: 1.2,
    wallHealShieldMult: 0.8,
    spawnCountMult: 1.0,
    expGainMult: 1.0,
  },
  war_drum: {
    id: 'war_drum',
    name: '战鼓',
    colorHex: '#EF4444',
    desc: '战鼓擂动：每波刷怪数量 ×1.15（向上取整），击杀经验 ×1.20。',
    recommendText: '推荐：群体副 C（哪吒、太阴、卧龙诸葛）',
    heroRangeMult: 1.0,
    enemySpeedMult: 1.0,
    lightningDmgMult: 1.0,
    freezeDurDelta: 0,
    burnDurMult: 1.0,
    burnDmgMult: 1.0,
    slowValueMult: 1.0,
    poisonDmgMult: 1.0,
    wallHealShieldMult: 1.0,
    spawnCountMult: 1.15,
    expGainMult: 1.2,
  },
};

export function getWeatherConfig(id?: WeatherId): WeatherConfig {
  return WEATHER_CONFIGS[id ?? 'clear'] ?? WEATHER_CONFIGS.clear;
}
