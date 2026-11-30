import type { LordSkillConfig, LordSkillId } from '../types.ts';

export const DEFAULT_LORD_SKILLS_EQUIPPED: LordSkillId[] = ['drum', 'iron_wall', 'thunder'];

export const LORD_SKILL_CONFIGS: LordSkillConfig[] = [
  {
    id: 'drum',
    name: '擂鼓助威',
    shortName: '擂鼓',
    costCommand: 35,
    cooldown: 12,
    maxLevel: 10,
    colorHex: '#F97316',
    descTemplate: '全队攻速与攻击大幅提升，持续 6 秒',
  },
  {
    id: 'focus_boost',
    name: '集火强化',
    shortName: '集火+',
    costCommand: 30,
    cooldown: 10,
    maxLevel: 10,
    colorHex: '#EF4444',
    descTemplate: '立即锁定前排/首领并附加高额易伤 6 秒',
  },
  {
    id: 'iron_wall',
    name: '坚壁清野',
    shortName: '坚壁',
    costCommand: 40,
    cooldown: 15,
    maxLevel: 10,
    colorHex: '#38BDF8',
    descTemplate: '立即为城墙附加高额护盾并回复生命',
  },
  {
    id: 'thunder',
    name: '九霄天雷',
    shortName: '天雷',
    costCommand: 50,
    cooldown: 14,
    maxLevel: 10,
    colorHex: '#A855F7',
    descTemplate: '天雷轰击最多 6 名敌军并附带眩晕/破甲',
  },
  {
    id: 'soul_banner',
    name: '招魂战旗',
    shortName: '战旗',
    costCommand: 45,
    cooldown: 16,
    maxLevel: 10,
    colorHex: '#10B981',
    descTemplate: '大幅缩减全队技能/大招冷却并提升暴击率',
  },
];

export const LORD_SKILL_MAP: Record<LordSkillId, LordSkillConfig> = Object.fromEntries(
  LORD_SKILL_CONFIGS.map((c) => [c.id, c]),
) as Record<LordSkillId, LordSkillConfig>;

export function getLordSkillUpgradeCost(level: number): number {
  const lv = Math.max(1, Math.floor(level));
  return Math.round(300 * Math.pow(1.35, lv - 1));
}

export function getLordSkillEffectDesc(id: LordSkillId, level: number): string {
  const lv = Math.max(1, Math.min(10, Math.floor(level)));
  const bonus = lv - 1;
  switch (id) {
    case 'drum':
      return `全队攻速 +${35 + bonus * 2}% · 攻击 +${20 + bonus}% (6s)`;
    case 'focus_boost':
      return `锁定目标易伤 +${30 + bonus * 2}% (6s)`;
    case 'iron_wall':
      return `城墙护盾 +${18 + bonus}% · 回血 +${6 + Math.floor(bonus / 2)}%`;
    case 'thunder':
      return `轰击6敌造成 ${280 + bonus * 20}% 平均攻击伤并晕1.5s`;
    case 'soul_banner':
      return `全队剩余CD -${35 + bonus * 2}% · 暴击 +15% (5s)`;
  }
}
