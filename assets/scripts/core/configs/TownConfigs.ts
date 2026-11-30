import type { TownBuildingConfig, TownBuildingId } from '../types.ts';

export const TOWN_MAX_OFFLINE_HOURS = 12;
export const TOWN_FREE_FINISH_SEC = 10;
export const TOWN_SPEED_TOKEN_SEC = 300;
export const TOWN_AD_SPEEDUP_SEC = 900;
export const TOWN_AD_DAILY_LIMIT = 3;

export const TOWN_BUILDINGS: TownBuildingConfig[] = [
  {
    id: 'mansion',
    name: '城主府邸',
    category: 'core',
    maxLevel: 20,
    iconKey: 'building_mansion',
    colorHex: '#F59E0B',
    desc: '主城中枢，决定其余建筑等级上限，每级提升全城产出 +3% 与城墙血量 +2%。',
  },
  {
    id: 'academy',
    name: '太学书院',
    category: 'feature',
    maxLevel: 20,
    iconKey: 'building_academy',
    colorHex: '#38BDF8',
    desc: '研习兵法与天时之术（4.2 书院研究开放后按书院等级解锁高阶科技）。',
  },
  {
    id: 'recruit',
    name: '招贤馆',
    category: 'feature',
    maxLevel: 20,
    iconKey: 'building_recruit',
    colorHex: '#F472B6',
    desc: '天下英才汇聚之地，点击可直接前往招贤求将。',
  },
  {
    id: 'market',
    name: '繁华集市',
    category: 'feature',
    maxLevel: 20,
    iconKey: 'building_market',
    colorHex: '#34D399',
    desc: '商贾云集之地（4.6 集市商店开放后按集市等级解锁更多折扣货架）。',
  },
  {
    id: 'lumber',
    name: '伐木场',
    category: 'resource',
    maxLevel: 20,
    produceResource: 'wood',
    baseRatePerHour: 120,
    iconKey: 'building_lumber',
    colorHex: '#A3E635',
    desc: '持续砍伐加工优质木材，用于主城各类建筑升级。',
  },
  {
    id: 'iron',
    name: '玄铁矿',
    category: 'resource',
    maxLevel: 20,
    produceResource: 'iron',
    baseRatePerHour: 80,
    iconKey: 'building_iron',
    colorHex: '#818CF8',
    desc: '开采锻造精良玄铁，用于高阶建筑扩建与军备强化。',
  },
  {
    id: 'bank',
    name: '聚宝钱庄',
    category: 'resource',
    maxLevel: 20,
    produceResource: 'coin',
    baseRatePerHour: 1200,
    iconKey: 'building_bank',
    colorHex: '#FACC15',
    desc: '稳定生息产出铜钱，支撑门客、城墙与城镇日常建设。',
  },
  {
    id: 'granary',
    name: '丰登粮仓',
    category: 'resource',
    maxLevel: 20,
    produceResource: 'food',
    baseRatePerHour: 480,
    iconKey: 'building_granary',
    colorHex: '#FB923C',
    desc: '囤积军粮草料，为门客升级提供源源不断的粮草补给。',
  },
  {
    id: 'barracks',
    name: '守城兵营',
    category: 'feature',
    maxLevel: 20,
    iconKey: 'building_barracks',
    colorHex: '#EF4444',
    desc: '操练刀盾/弓弩/重甲守城兵（4.3 兵营系统开放后按兵营等级解锁兵种）。',
  },
];

export const TOWN_BUILDING_MAP: Record<TownBuildingId, TownBuildingConfig> = Object.fromEntries(
  TOWN_BUILDINGS.map((b) => [b.id, b]),
) as Record<TownBuildingId, TownBuildingConfig>;

/** 建筑升级资源消耗（Lv.1→2 仅消耗铜钱，防初期缺木铁卡死） */
export function getTownUpgradeCost(id: TownBuildingId, currentLevel: number): { coin: number; wood: number; iron: number } {
  const lv = Math.max(1, Math.floor(currentLevel));
  const coreScale = id === 'mansion' ? 1.4 : 1.0;
  const coin = Math.round(400 * Math.pow(1.38, lv - 1) * coreScale);
  const wood = lv <= 1 ? 0 : Math.round(60 * Math.pow(1.35, lv - 2) * coreScale);
  const iron = lv <= 2 ? 0 : Math.round(40 * Math.pow(1.35, lv - 3) * coreScale);
  return { coin, wood, iron };
}

/** 建筑升级耗时（秒）：5s ~ 1800s (30分钟) */
export function getTownUpgradeDurationSec(id: TownBuildingId, currentLevel: number): number {
  const lv = Math.max(1, Math.floor(currentLevel));
  if (lv === 1) return 5;
  if (lv === 2) return 15;
  const raw = Math.round(25 * Math.pow(1.36, lv - 2) * (id === 'mansion' ? 1.25 : 1.0));
  return Math.min(1800, raw);
}

/** 元宝立即完成建造消耗（每分钟 2 元宝，最低 5 元宝） */
export function getTownInstantGemCost(remainSec: number): number {
  if (remainSec <= TOWN_FREE_FINISH_SEC) return 0;
  return Math.max(5, Math.ceil(remainSec / 60) * 2);
}
