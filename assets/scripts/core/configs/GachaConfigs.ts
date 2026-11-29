import { HERO_CONFIGS } from './HeroConfigs.ts';
import type { FactionId, Rarity } from '../types.ts';

export type GachaPoolId = 'immortal' | 'demon' | 'general' | 'strategist' | 'advanced' | 'newbie';

export interface GachaPoolConfig {
  id: GachaPoolId;
  name: string;
  shortDesc: string;
  category: 'faction' | 'advanced' | 'newbie';
  faction?: FactionId;
  hardPity: number;
  softPityStart: number; // 从第几抽开始每抽 +6%（0-based sinceSSR >= 39 即第 40 抽）
  unlockGachaLv: number;
  cardArtKey?: string;
  accentHex: string;
  heroIds: string[];
}

export const GACHA_GEM_PRICE_PER_PULL = 150;
export const GACHA_EXP_PER_PULL = 10;
export const GACHA_BASE_SSR_RATE = 0.02;
export const GACHA_BASE_SR_RATE = 0.18;
export const GACHA_SOFT_PITY_STEP = 0.06;
export const GACHA_LV_SSR_STEP = 0.0005; // 每级 +0.05%
export const GACHA_LV_SSR_CAP = 0.01;    // 上限 +1%

/** V1 重复英雄转化表 */
export const DUPLICATE_CONVERT_V1: Record<Rarity, { heroSoul: number; seal: number; anySoul: number }> = {
  R: { heroSoul: 5, seal: 1, anySoul: 0 },
  SR: { heroSoul: 10, seal: 3, anySoul: 0 },
  SSR: { heroSoul: 20, seal: 10, anySoul: 1 },
};

/** 招贤等级升级所需经验（Lv.1->2: 100，每级递增 100） */
export function getGachaLevelNeedExp(level: number): number {
  return Math.max(100, level * 100);
}

/** 招贤等级奖励表（Lv.2 ~ Lv.10） */
export const GACHA_LEVEL_REWARDS: Array<{ level: number; rewards: Record<string, number>; desc: string }> = [
  { level: 2, rewards: { recruit_token: 2, coin: 3000 }, desc: '招贤令×2 · 铜钱×3000' },
  { level: 3, rewards: { recruit_token: 3, any_soul: 2 }, desc: '解锁高级池 + 招贤令×3 · 万能魂×2' },
  { level: 4, rewards: { recruit_token: 3, tier_token: 15 }, desc: '招贤令×3 · 将符×15' },
  { level: 5, rewards: { recruit_token: 5, any_soul: 4 }, desc: '招贤令×5 · 万能魂×4' },
  { level: 6, rewards: { recruit_token: 5, gem: 300 }, desc: '招贤令×5 · 元宝×300' },
  { level: 7, rewards: { recruit_token: 6, any_soul: 5 }, desc: '招贤令×6 · 万能魂×5' },
  { level: 8, rewards: { recruit_token: 8, tier_token: 30 }, desc: '招贤令×8 · 将符×30' },
  { level: 9, rewards: { recruit_token: 8, any_soul: 8 }, desc: '招贤令×8 · 万能魂×8' },
  { level: 10, rewards: { recruit_token: 10, any_soul: 10 }, desc: '招贤令×10 · 万能魂×10' },
];

/** 累计招募里程碑奖励（V1 BLS-03：10 / 30 / 60 / 100 / 200 抽） */
export const GACHA_MILESTONE_REWARDS: Array<{ pulls: number; rewards: Record<string, number>; desc: string }> = [
  { pulls: 10, rewards: { recruit_token: 2, coin: 5000 }, desc: '招贤令×2 · 铜钱×5000' },
  { pulls: 30, rewards: { recruit_token: 3, any_soul: 3 }, desc: '招贤令×3 · 万能魂×3' },
  { pulls: 60, rewards: { recruit_token: 5, any_soul: 5, gem: 300 }, desc: '招贤令×5 · 万能魂×5 · 元宝×300' },
  { pulls: 100, rewards: { recruit_token: 8, any_soul: 8, tier_token: 30 }, desc: '招贤令×8 · 万能魂×8 · 将符×30' },
  { pulls: 200, rewards: { recruit_token: 15, any_soul: 16, gem: 600 }, desc: '招贤令×15 · 万能魂×16 · 元宝×600' },
];

/** 阵营商店每周限购商品表（招贤印兑换，每周一 UTC+8 00:00 刷新） */
export interface FactionShopItemConfig {
  id: string;
  name: string;
  resourceId: string;
  amount: number;
  sealPrice: number;
  weeklyLimit: number;
}

export const FACTION_SHOP_ITEMS: FactionShopItemConfig[] = [
  { id: 'shop_any_soul', name: '万能魂 ×2', resourceId: 'any_soul', amount: 2, sealPrice: 20, weeklyLimit: 5 },
  { id: 'shop_fac_immortal', name: '仙神阵营魂 ×5', resourceId: 'faction_soul_immortal', amount: 5, sealPrice: 15, weeklyLimit: 4 },
  { id: 'shop_fac_demon', name: '妖灵阵营魂 ×5', resourceId: 'faction_soul_demon', amount: 5, sealPrice: 15, weeklyLimit: 4 },
  { id: 'shop_fac_general', name: '名将阵营魂 ×5', resourceId: 'faction_soul_general', amount: 5, sealPrice: 15, weeklyLimit: 4 },
  { id: 'shop_fac_strategist', name: '奇谋阵营魂 ×5', resourceId: 'faction_soul_strategist', amount: 5, sealPrice: 15, weeklyLimit: 4 },
  { id: 'shop_wukong_soul', name: '齐天大圣魂 ×10', resourceId: 'soul_wukong', amount: 10, sealPrice: 30, weeklyLimit: 2 },
  { id: 'shop_tier_token', name: '将符 ×10', resourceId: 'tier_token', amount: 10, sealPrice: 12, weeklyLimit: 5 },
  { id: 'shop_sweep_token', name: '扫荡令 ×5', resourceId: 'sweep_token', amount: 5, sealPrice: 8, weeklyLimit: 5 },
  { id: 'shop_speed_token', name: '加速令 ×15', resourceId: 'speed_token', amount: 15, sealPrice: 10, weeklyLimit: 5 },
];

const allHeroIds = HERO_CONFIGS.map((h) => h.id);
const byFaction = (f: FactionId) => HERO_CONFIGS.filter((h) => h.faction === f).map((h) => h.id);

export const GACHA_POOLS: Record<GachaPoolId, GachaPoolConfig> = {
  immortal: {
    id: 'immortal',
    name: '仙神招贤',
    shortDesc: '仅出仙神阵营门客',
    category: 'faction',
    faction: 'immortal',
    hardPity: 60,
    softPityStart: 40,
    unlockGachaLv: 1,
    cardArtKey: 'art/gacha/card_pool_immortal',
    accentHex: '#38BDF8',
    heroIds: byFaction('immortal'),
  },
  demon: {
    id: 'demon',
    name: '妖灵招贤',
    shortDesc: '仅出妖灵阵营门客',
    category: 'faction',
    faction: 'demon',
    hardPity: 60,
    softPityStart: 40,
    unlockGachaLv: 1,
    cardArtKey: 'art/gacha/card_pool_demon',
    accentHex: '#C084FC',
    heroIds: byFaction('demon'),
  },
  general: {
    id: 'general',
    name: '名将招贤',
    shortDesc: '仅出名将阵营门客（SSR 锁定西楚霸王）',
    category: 'faction',
    faction: 'general',
    hardPity: 60,
    softPityStart: 40,
    unlockGachaLv: 1,
    cardArtKey: 'art/gacha/card_pool_general',
    accentHex: '#F87171',
    heroIds: byFaction('general'),
  },
  strategist: {
    id: 'strategist',
    name: '奇谋招贤',
    shortDesc: '仅出奇谋阵营门客',
    category: 'faction',
    faction: 'strategist',
    hardPity: 60,
    softPityStart: 40,
    unlockGachaLv: 1,
    cardArtKey: 'art/gacha/card_pool_strategist',
    accentHex: '#60A5FA',
    heroIds: byFaction('strategist'),
  },
  advanced: {
    id: 'advanced',
    name: '高级招募',
    shortDesc: '全阵营齐聚，SSR 基础概率 +0.5%',
    category: 'advanced',
    hardPity: 60,
    softPityStart: 40,
    unlockGachaLv: 3,
    accentHex: '#F59E0B',
    heroIds: allHeroIds,
  },
  newbie: {
    id: 'newbie',
    name: '新手十连',
    shortDesc: '仅限 1 次！必出 1 名 SSR + 至少 2 名 SR+',
    category: 'newbie',
    hardPity: 10,
    softPityStart: 10,
    unlockGachaLv: 1,
    accentHex: '#4ADE80',
    heroIds: allHeroIds,
  },
};

export const FACTION_POOL_IDS: GachaPoolId[] = ['immortal', 'demon', 'general', 'strategist'];
