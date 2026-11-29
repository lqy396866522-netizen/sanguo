import { FACTION_META, HERO_CONFIGS } from './HeroConfigs.ts';
import type { FactionId, Rarity } from '../types.ts';

export type BagCategory = 'all' | 'material' | 'consumable' | 'soul' | 'chest' | 'equip';

export interface ItemChestReward {
  resourceId: string;
  count: number;
}

export interface ItemConfig {
  id: string;
  name: string;
  category: Exclude<BagCategory, 'all'>;
  rarity: Rarity;
  desc: string;
  /** 资源路径（位于 resources 包 art/icons/ 下，或 heroId 头像） */
  icon: string;
  iconBundle?: 'resources' | 'art_battle';
  /** 存储位置：resources 表示由 ResourceManager 管理；bag 表示存储在 save.bag */
  storage: 'resources' | 'bag';
  usable: boolean;
  /** 英雄本体魂对应的 heroId */
  heroId?: string;
  /** 礼包固定掉落 */
  chestRewards?: ItemChestReward[];
  /** 礼包是否随机附赠英雄本体魂 */
  randomHeroSoulCount?: number;
  /** 主要获取途径中文说明与跳转路由 */
  sourceDesc: string;
  sourceRoute?: 'gacha' | 'hall' | 'team';
}

export const BAG_CATEGORY_TABS: Array<{ key: BagCategory; label: string }> = [
  { key: 'all', label: '全部' },
  { key: 'material', label: '材料' },
  { key: 'consumable', label: '消耗品' },
  { key: 'soul', label: '魂' },
  { key: 'chest', label: '礼包' },
  { key: 'equip', label: '装备' },
];

const STATIC_ITEMS: ItemConfig[] = [
  // ---- 材料 ----
  {
    id: 'tier_token',
    name: '将符',
    category: 'material',
    rarity: 'SR',
    desc: '用于门客满级后的阶位突破（进阶），解锁更高成长上限与质变加成。',
    icon: 'art/icons/icon_tier_token',
    storage: 'resources',
    usable: false,
    sourceDesc: '主线关卡、三星扫荡、章节宝箱、第 2 章起挂机产出',
    sourceRoute: 'hall',
  },
  {
    id: 'recruit_seal',
    name: '招贤印',
    category: 'material',
    rarity: 'SSR',
    desc: '招贤抽到重复门客时附赠，可在招贤「阵营商店」兑换指定阵营魂与万能魂。',
    icon: 'art/icons/icon_recruit_seal',
    storage: 'resources',
    usable: false,
    sourceDesc: '招贤抽卡重复门客转化、巡城奇遇事件',
    sourceRoute: 'gacha',
  },
  {
    id: 'wood',
    name: '木材',
    category: 'material',
    rarity: 'R',
    desc: '城镇建设与城防修缮的基础建材。',
    icon: 'art/icons/icon_wood',
    storage: 'resources',
    usable: false,
    sourceDesc: '城镇伐木场与活动产出',
    sourceRoute: 'hall',
  },
  {
    id: 'iron',
    name: '铁矿',
    category: 'material',
    rarity: 'R',
    desc: '锻造兵械与城防机关的关键矿石。',
    icon: 'art/icons/icon_iron',
    storage: 'resources',
    usable: false,
    sourceDesc: '城镇铁矿场与活动产出',
    sourceRoute: 'hall',
  },

  // ---- 消耗品 ----
  {
    id: 'recruit_token',
    name: '招贤令',
    category: 'consumable',
    rarity: 'SSR',
    desc: '用于招贤殿招募华夏名将与仙神妖灵，1 枚可招贤 1 次。',
    icon: 'art/icons/icon_recruit_token',
    storage: 'resources',
    usable: false,
    sourceDesc: '章节宝箱、引导任务、三星每日首享、招贤等级奖励',
    sourceRoute: 'gacha',
  },
  {
    id: 'sweep_token',
    name: '扫荡令',
    category: 'consumable',
    rarity: 'SR',
    desc: '用于对已三星通关的主线关卡进行一键扫荡，秒获铜钱、粮草与将符。每日 00:00 自动补足至 3 张。',
    icon: 'art/icons/icon_sweep_token',
    storage: 'resources',
    usable: false,
    sourceDesc: '每日 00:00 自动补足、引导任务、巡城奇遇',
    sourceRoute: 'hall',
  },
  {
    id: 'speed_token',
    name: '加速令',
    category: 'consumable',
    rarity: 'SR',
    desc: '开启城镇建设后可用于建筑升级与书院科技研究加速。',
    icon: 'art/icons/icon_speed_token',
    storage: 'resources',
    usable: false,
    sourceDesc: '主线任务与活动产出（城镇开放后可用）',
    sourceRoute: 'hall',
  },

  // ---- 魂（通用与阵营） ----
  {
    id: 'any_soul',
    name: '万能魂',
    category: 'soul',
    rarity: 'SSR',
    desc: '珍稀通用升星魂石，可用于任意阵营门客的升星突破。',
    icon: 'art/icons/icon_any_soul',
    storage: 'resources',
    usable: false,
    sourceDesc: '招贤重复转化、阵营商店兑换、招贤累计里程碑',
    sourceRoute: 'gacha',
  },
  ...(['immortal', 'demon', 'general', 'strategist'] as FactionId[]).map<ItemConfig>((fac) => ({
    id: `faction_soul_${fac}`,
    name: `${FACTION_META[fac].name}阵营魂`,
    category: 'soul',
    rarity: 'SR',
    desc: `凝聚${FACTION_META[fac].name}阵营精魄的魂石，用于${FACTION_META[fac].name}阵营门客升星。`,
    icon: 'art/icons/icon_faction_soul',
    storage: 'resources',
    usable: false,
    sourceDesc: '阵营池招贤、阵营商店兑换、章节通关宝箱',
    sourceRoute: 'gacha',
  })),

  // ---- 礼包（存储于 save.bag，支持单次与批量开启） ----
  {
    id: 'chest_coin_small',
    name: '铜钱锦囊',
    category: 'chest',
    rarity: 'R',
    desc: '沉甸甸的铜钱锦囊，开启后立刻获得 1,000 铜钱。',
    icon: 'art/icons/bag_coin_pouch',
    storage: 'bag',
    usable: true,
    chestRewards: [{ resourceId: 'coin', count: 1000 }],
    sourceDesc: '新手礼遇、活动与任务赠送',
    sourceRoute: 'hall',
  },
  {
    id: 'chest_food_small',
    name: '军饷粮箱',
    category: 'chest',
    rarity: 'SR',
    desc: '装满热腾腾粮草的军饷箱，开启后立刻获得 600 粮草。',
    icon: 'art/icons/bag_food_crate',
    storage: 'bag',
    usable: true,
    chestRewards: [{ resourceId: 'food', count: 600 }],
    sourceDesc: '新手礼遇、活动与任务赠送',
    sourceRoute: 'hall',
  },
  {
    id: 'chest_soul_random',
    name: '英雄魂锦盒',
    category: 'chest',
    rarity: 'SSR',
    desc: '神秘锦盒，开启后随机获得 5 个英雄本体魂与 2 个万能魂！',
    icon: 'art/icons/bag_soul_chest',
    storage: 'bag',
    usable: true,
    chestRewards: [{ resourceId: 'any_soul', count: 2 }],
    randomHeroSoulCount: 5,
    sourceDesc: '高阶活动与章节豪礼',
    sourceRoute: 'gacha',
  },
];

// 自动为全部 16 名英雄生成本体魂配置
const HERO_SOUL_ITEMS: ItemConfig[] = HERO_CONFIGS.map((h) => ({
  id: `soul_${h.id}`,
  name: `${h.name}魂`,
  category: 'soul',
  rarity: h.rarity,
  desc: `【${h.name}】专属魂石。未拥有时集齐门槛可直接合成新门客；已拥有时用于升星解锁更强技能！`,
  icon: `heroes/hero_${h.id}_avatar`,
  iconBundle: 'art_battle',
  storage: 'resources',
  usable: false,
  heroId: h.id,
  sourceDesc: `招贤对应阵营池招募、挂机满小时随机掉落`,
  sourceRoute: 'gacha',
}));

export const ITEM_CONFIGS: ItemConfig[] = [...STATIC_ITEMS, ...HERO_SOUL_ITEMS];

export const ITEM_CONFIG_MAP: Record<string, ItemConfig> = Object.fromEntries(
  ITEM_CONFIGS.map((it) => [it.id, it]),
);
