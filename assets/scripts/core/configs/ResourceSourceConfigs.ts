// ============================================================
// V1 统一资源元信息与「资源不足获取途径」配置表（纯 TS）
// ============================================================

export type RouteTarget = 'hall_idle' | 'hall_stage' | 'hall_sweep' | 'gacha' | 'gacha_shop' | 'bag' | 'town' | 'shop';

export interface ResourceSourceEntry {
  title: string;
  desc: string;
  route: RouteTarget;
  /** P0 阶段是否已开放（未开放项在引导弹窗中自动过滤，不展示死按钮） */
  availableInP0: boolean;
  /** 可选解锁关卡号（如 4 表示通关 1-4 解锁） */
  unlockStage?: number;
}

export interface ResourceMeta {
  id: string;
  name: string;
  iconKey: string; // 对应 assets/resources/art/icons/{iconKey}.png
  colorHex: string;
  shortTag: string;
  sources: ResourceSourceEntry[];
}

export const RESOURCE_META_MAP: Record<string, ResourceMeta> = {
  coin: {
    id: 'coin',
    name: '铜钱',
    iconKey: 'icon_gold',
    colorHex: '#FBBF24',
    shortTag: '铜',
    sources: [
      { title: '领取挂机收益', desc: '离线持续产出大量铜钱', route: 'hall_idle', availableInP0: true },
      { title: '挑战/扫荡主线关卡', desc: '通关与三星扫荡掉落铜钱', route: 'hall_stage', availableInP0: true },
      { title: '钱庄收取', desc: '城镇钱庄定时产出', route: 'town', availableInP0: false, unlockStage: 3 },
    ],
  },
  food: {
    id: 'food',
    name: '粮草',
    iconKey: 'icon_food',
    colorHex: '#FDBA74',
    shortTag: '粮',
    sources: [
      { title: '领取挂机收益', desc: '挂机宝箱稳定产出粮草', route: 'hall_idle', availableInP0: true },
      { title: '挑战/扫荡主线关卡', desc: '主线关卡掉落粮草', route: 'hall_stage', availableInP0: true },
      { title: '粮仓收取', desc: '城镇粮仓定时产出', route: 'town', availableInP0: false, unlockStage: 3 },
    ],
  },
  wood: {
    id: 'wood',
    name: '木材',
    iconKey: 'icon_wood',
    colorHex: '#D97706',
    shortTag: '木',
    sources: [
      { title: '挑战主线关卡', desc: '关卡宝箱与掉落获取', route: 'hall_stage', availableInP0: true },
      { title: '伐木场收取', desc: '城镇伐木场产出', route: 'town', availableInP0: false, unlockStage: 3 },
    ],
  },
  iron: {
    id: 'iron',
    name: '玄铁',
    iconKey: 'icon_iron',
    colorHex: '#60A5FA',
    shortTag: '铁',
    sources: [
      { title: '挑战主线关卡', desc: '章节宝箱与 Boss 关掉落', route: 'hall_stage', availableInP0: true },
      { title: '铁矿收取', desc: '城镇铁矿产出', route: 'town', availableInP0: false, unlockStage: 3 },
    ],
  },
  gem: {
    id: 'gem',
    name: '元宝',
    iconKey: 'icon_gem',
    colorHex: '#FDE047',
    shortTag: '宝',
    sources: [
      { title: '推进主线首通', desc: '每关首通与章节宝箱送大量元宝', route: 'hall_stage', availableInP0: true },
      { title: '商城充值', desc: '元宝礼包与月卡', route: 'shop', availableInP0: false },
    ],
  },
  recruit_token: {
    id: 'recruit_token',
    name: '招贤令',
    iconKey: 'icon_recruit_token',
    colorHex: '#F87171',
    shortTag: '令',
    sources: [
      { title: '主线首通与章节宝箱', desc: '推关解锁章节宝箱领招贤令', route: 'hall_stage', availableInP0: true },
      { title: '招贤里程碑', desc: '累计招募领取招贤令返利', route: 'gacha', availableInP0: true },
    ],
  },
  tier_token: {
    id: 'tier_token',
    name: '将符',
    iconKey: 'icon_tier_token',
    colorHex: '#34D399',
    shortTag: '符',
    sources: [
      { title: '挑战主线关卡', desc: '章节宝箱与第 2 章起关卡掉落', route: 'hall_stage', availableInP0: true },
      { title: '阵营商店兑换', desc: '消耗招贤印每周限量兑换', route: 'gacha_shop', availableInP0: true, unlockStage: 4 },
    ],
  },
  any_soul: {
    id: 'any_soul',
    name: '万能魂',
    iconKey: 'icon_any_soul',
    colorHex: '#E879F9',
    shortTag: '万',
    sources: [
      { title: '招贤招募', desc: '重复抽到 SSR 与累计里程碑赠送', route: 'gacha', availableInP0: true },
      { title: '阵营商店兑换', desc: '使用招贤印兑换万能魂', route: 'gacha_shop', availableInP0: true, unlockStage: 4 },
    ],
  },
  recruit_seal: {
    id: 'recruit_seal',
    name: '招贤印',
    iconKey: 'icon_recruit_seal',
    colorHex: '#FB7185',
    shortTag: '印',
    sources: [{ title: '招贤招募', desc: '抽到重复门客自动转化招贤印', route: 'gacha', availableInP0: true }],
  },
  speed_token: {
    id: 'speed_token',
    name: '加速令',
    iconKey: 'icon_speed_token',
    colorHex: '#38BDF8',
    shortTag: '速',
    sources: [
      { title: '阵营商店兑换', desc: '使用招贤印兑换', route: 'gacha_shop', availableInP0: true, unlockStage: 4 },
    ],
  },
  sweep_token: {
    id: 'sweep_token',
    name: '扫荡令',
    iconKey: 'icon_sweep_token',
    colorHex: '#F59E0B',
    shortTag: '扫',
    sources: [
      { title: '每日免费补充', desc: '每日 00:00 自动补足至 3 张', route: 'hall_stage', availableInP0: true },
      { title: '阵营商店兑换', desc: '使用招贤印兑换', route: 'gacha_shop', availableInP0: true, unlockStage: 4 },
    ],
  },
};

/** 获取任意资源（含动态 soul_* / faction_soul_*）的元信息 */
export function getResourceMeta(id: string): ResourceMeta {
  if (RESOURCE_META_MAP[id]) return RESOURCE_META_MAP[id];
  if (id.startsWith('faction_soul_')) {
    return {
      id,
      name: '阵营魂',
      iconKey: 'icon_faction_soul',
      colorHex: '#FCD34D',
      shortTag: '阵',
      sources: [
        { title: '阵营招贤', desc: '抽取对应阵营卡池获取', route: 'gacha', availableInP0: true },
        { title: '阵营商店兑换', desc: '使用招贤印定向兑换', route: 'gacha_shop', availableInP0: true, unlockStage: 4 },
      ],
    };
  }
  if (id.startsWith('soul_')) {
    return {
      id,
      name: '英雄魂',
      iconKey: 'icon_faction_soul',
      colorHex: '#F59E0B',
      shortTag: '魂',
      sources: [
        { title: '招贤招募', desc: '抽到重复英雄自动转化为本体魂', route: 'gacha', availableInP0: true },
        { title: '阵营商店兑换', desc: '使用招贤印定向兑换', route: 'gacha_shop', availableInP0: true, unlockStage: 4 },
      ],
    };
  }
  return {
    id,
    name: id,
    iconKey: 'icon_gold',
    colorHex: '#CBD5E1',
    shortTag: '物',
    sources: [{ title: '主线挑战', desc: '推进主线关卡获取资源', route: 'hall_stage', availableInP0: true }],
  };
}

/** 仅返回 P0 阶段当前可用的获取途径 */
export function getAvailableSources(id: string): ResourceSourceEntry[] {
  return getResourceMeta(id).sources.filter((s) => s.availableInP0);
}
