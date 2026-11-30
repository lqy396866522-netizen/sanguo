import type { LoreBondConfig } from '../types.ts';

/**
 * M3-3.1：6 套典故羁绊配置（2 人基础激活 / 3 人满档激活 + 3 阶永久收藏加成）
 */
export const LORE_BOND_CONFIGS: LoreBondConfig[] = [
  {
    id: 'lore_havoc_heaven',
    name: '大闹天宫',
    storyDesc: '齐天大圣威震天庭，二郎真君与哪吒三太子联手护阵。',
    heroIds: ['wukong', 'erlangshen', 'nezha'],
    tier2Desc: '全队暴击率 +8%',
    tier3Desc: '全队最终伤害 +10%',
    effects2: { critRate: 0.08 },
    effects3: { finalDmgPct: 0.10 },
    collectionTiers: [
      { tier: 1, label: '收集 2 名成员', reqOwned: 2, reqStars: 0, atkPct: 0.02, wallHpPct: 0.02, rewardGem: 50 },
      { tier: 2, label: '集齐全部 3 名成员', reqOwned: 3, reqStars: 0, atkPct: 0.05, wallHpPct: 0.05, rewardGem: 100 },
      { tier: 3, label: '全员总星级 ≥ 9 星', reqOwned: 3, reqStars: 9, atkPct: 0.08, wallHpPct: 0.08, rewardGem: 150 },
    ],
  },
  {
    id: 'lore_fengshen',
    name: '封神三杰',
    storyDesc: '商周封神风云再起，九尾魅影交织火尖枪与三尖两刃刀。',
    heroIds: ['daji', 'nezha', 'erlangshen'],
    tier2Desc: '全队技能伤害 +10%',
    tier3Desc: '主动技冷却 -10% · 异常时长 +20%',
    effects2: { skillDmgPct: 0.10 },
    effects3: { skillCdReduce: 0.10, statusDurPct: 0.20 },
    collectionTiers: [
      { tier: 1, label: '收集 2 名成员', reqOwned: 2, reqStars: 0, atkPct: 0.02, wallHpPct: 0.02, rewardGem: 50 },
      { tier: 2, label: '集齐全部 3 名成员', reqOwned: 3, reqStars: 0, atkPct: 0.05, wallHpPct: 0.05, rewardGem: 100 },
      { tier: 3, label: '全员总星级 ≥ 9 星', reqOwned: 3, reqStars: 9, atkPct: 0.08, wallHpPct: 0.08, rewardGem: 150 },
    ],
  },
  {
    id: 'lore_west_demons',
    name: '西游妖魔',
    storyDesc: '妖风卷起幽冥黄泉，白骨、平天牛魔与判官同阵夺魂。',
    heroIds: ['baigu', 'niumowang', 'panguan'],
    tier2Desc: '持续伤害(DOT) +12%',
    tier3Desc: '对灼烧/中毒目标伤害 +15%',
    effects2: { dotDmgPct: 0.12 },
    effects3: { statusTargetDmgPct: 0.15 },
    collectionTiers: [
      { tier: 1, label: '收集 2 名成员', reqOwned: 2, reqStars: 0, atkPct: 0.02, wallHpPct: 0.02, rewardGem: 50 },
      { tier: 2, label: '集齐全部 3 名成员', reqOwned: 3, reqStars: 0, atkPct: 0.05, wallHpPct: 0.05, rewardGem: 100 },
      { tier: 3, label: '全员总星级 ≥ 9 星', reqOwned: 3, reqStars: 9, atkPct: 0.08, wallHpPct: 0.08, rewardGem: 150 },
    ],
  },
  {
    id: 'lore_gods_of_war',
    name: '战神三杰',
    storyDesc: '西楚霸王、武圣关羽、战神白起三雄并立，横扫千军。',
    heroIds: ['xiangyu', 'guanyu', 'baiqi'],
    tier2Desc: '全队攻击力 +8%',
    tier3Desc: '全队暴击伤害 +25%',
    effects2: { teamAtkPct: 0.08 },
    effects3: { critDmg: 0.25 },
    collectionTiers: [
      { tier: 1, label: '收集 2 名成员', reqOwned: 2, reqStars: 0, atkPct: 0.02, wallHpPct: 0.02, rewardGem: 50 },
      { tier: 2, label: '集齐全部 3 名成员', reqOwned: 3, reqStars: 0, atkPct: 0.05, wallHpPct: 0.05, rewardGem: 100 },
      { tier: 3, label: '全员总星级 ≥ 9 星', reqOwned: 3, reqStars: 9, atkPct: 0.08, wallHpPct: 0.08, rewardGem: 150 },
    ],
  },
  {
    id: 'lore_heroines',
    name: '巾帼风华',
    storyDesc: '女帝临朝、花木兰驰援、太阴星君月华映照城垣。',
    heroIds: ['wuzetian', 'mulan', 'taiyin'],
    tier2Desc: '全队攻速 +10%',
    tier3Desc: '大招回复城墙 3% 血量（CD 8s）',
    effects2: { atkSpeedPct: 0.10 },
    effects3: { ultHealWallPct: 0.03 },
    collectionTiers: [
      { tier: 1, label: '收集 2 名成员', reqOwned: 2, reqStars: 0, atkPct: 0.02, wallHpPct: 0.02, rewardGem: 50 },
      { tier: 2, label: '集齐全部 3 名成员', reqOwned: 3, reqStars: 0, atkPct: 0.05, wallHpPct: 0.05, rewardGem: 100 },
      { tier: 3, label: '全员总星级 ≥ 9 星', reqOwned: 3, reqStars: 9, atkPct: 0.08, wallHpPct: 0.08, rewardGem: 150 },
    ],
  },
  {
    id: 'lore_strategists',
    name: '智囊团',
    storyDesc: '卧龙妙算、青莲诗剑、神医济世，运筹帷幄决胜千里。',
    heroIds: ['zhuge', 'huatuo', 'libai'],
    tier2Desc: '主动技冷却 -8%',
    tier3Desc: '局内战斗经验获取 +15%',
    effects2: { skillCdReduce: 0.08 },
    effects3: { expMultBonus: 0.15 },
    collectionTiers: [
      { tier: 1, label: '收集 2 名成员', reqOwned: 2, reqStars: 0, atkPct: 0.02, wallHpPct: 0.02, rewardGem: 50 },
      { tier: 2, label: '集齐全部 3 名成员', reqOwned: 3, reqStars: 0, atkPct: 0.05, wallHpPct: 0.05, rewardGem: 100 },
      { tier: 3, label: '全员总星级 ≥ 9 星', reqOwned: 3, reqStars: 9, atkPct: 0.08, wallHpPct: 0.08, rewardGem: 150 },
    ],
  },
];

export const LORE_BOND_MAP: Record<string, LoreBondConfig> = Object.fromEntries(
  LORE_BOND_CONFIGS.map((c) => [c.id, c]),
);
