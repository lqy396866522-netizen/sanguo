import type { TraitConfig } from '../types.ts';

function heroPerk(
  heroId: string,
  color: 'green' | 'blue' | 'red',
  name: string,
  levelDescs: [string, string, string],
): TraitConfig {
  const prefix = color === 'green' ? 'g' : color === 'blue' ? 'b' : 'r';
  return {
    id: `${prefix}_${heroId}`,
    name,
    desc: levelDescs[0],
    levelDescs,
    color,
    maxStacks: 3,
    heroId,
    weight: color === 'green' ? 46 : color === 'blue' ? 38 : 26,
  };
}

/**
 * V2 混合升级词条池：
 * - 48 张英雄专属词条（16 英雄 × 🟢普攻 / 🔵技能 / 🔴必杀，每条 3 级，占 80% 抽取权重）
 * - 5 张通用兜底词条（占 20% 抽取权重，保证无华佗阵容也有城防续航）
 */
export const HERO_TRAIT_CONFIGS: TraitConfig[] = [
  // ==================== 仙神阵营 (12) ====================
  heroPerk('wukong', 'green', '金箍精通', [
    '齐天大圣普攻伤害 +15%',
    '齐天大圣普攻伤害 +30%',
    '齐天大圣普攻伤害 +45%，穿透 +1',
  ]),
  heroPerk('wukong', 'blue', '千钧棍势', [
    '棍扫千军击退距离 +20%',
    '棍扫千军击退距离 +40%',
    '棍扫千军击退距离 +60%，冷却 -1s',
  ]),
  heroPerk('wukong', 'red', '法天极意', [
    '法天象地伤害 +15%',
    '法天象地伤害 +30%',
    '法天象地伤害 +50%，眩晕 +0.5s',
  ]),

  heroPerk('taiyin', 'green', '月华流刃', [
    '太阴星君月刃伤害 +15%',
    '太阴星君月刃伤害 +30%',
    '太阴星君月刃伤害 +45%，月刃 +1 道',
  ]),
  heroPerk('taiyin', 'blue', '寒霜领域', [
    '广寒冰环范围 +15%',
    '广寒冰环范围 +30%',
    '广寒冰环范围 +45%，附加冻结 0.5s',
  ]),
  heroPerk('taiyin', 'red', '寂灭月陨', [
    '太阴寂灭伤害 +15%',
    '太阴寂灭伤害 +30%',
    '太阴寂灭伤害 +50%，冻结 +0.5s',
  ]),

  heroPerk('nezha', 'green', '火尖疾刺', [
    '莲花哪吒攻速 +10%',
    '莲花哪吒攻速 +20%',
    '莲花哪吒攻速 +30%，灼烧上限升至 4 层',
  ]),
  heroPerk('nezha', 'blue', '乾坤连弹', [
    '乾坤圈弹射次数 +1',
    '乾坤圈弹射次数 +2',
    '乾坤圈弹射次数 +3，冷却 -1s',
  ]),
  heroPerk('nezha', 'red', '三昧焚天', [
    '三昧真火持续 +1s',
    '三昧真火持续 +2s',
    '三昧真火持续 +3s，伤害 +25%',
  ]),

  heroPerk('erlangshen', 'green', '三尖锋芒', [
    '二郎真君普攻伤害 +15%',
    '二郎真君普攻伤害 +30%',
    '二郎真君普攻伤害 +45%，穿透 +1',
  ]),
  heroPerk('erlangshen', 'blue', '哮天裂甲', [
    '哮天破甲效果 +5%',
    '哮天破甲效果 +10%',
    '哮天破甲效果 +15%，同时锁定 2 个目标',
  ]),
  heroPerk('erlangshen', 'red', '天眼无双', [
    '天眼开阖伤害 +15%',
    '天眼开阖伤害 +30%',
    '天眼开阖伤害 +50%，追加 1 道天雷柱',
  ]),

  // ==================== 妖灵阵营 (12) ====================
  heroPerk('baigu', 'green', '幽冥骨阵', [
    '白骨妖姬骨矛伤害 +15%',
    '白骨妖姬骨矛 +1 道（至 3 道）',
    '骨矛 3 道，且中毒上限升至 4 层',
  ]),
  heroPerk('baigu', 'blue', '蚀骨深渊', [
    '蚀骨漩涡范围 +15%',
    '蚀骨漩涡范围 +30%',
    '蚀骨漩涡范围 +45%，单次叠毒 ×3',
  ]),
  heroPerk('baigu', 'red', '万骨齐鸣', [
    '万骨枯荣骨雨 +1 波',
    '万骨枯荣骨雨 +2 波',
    '万骨枯荣骨雨 +3 波，毒伤 +25%',
  ]),

  heroPerk('daji', 'green', '妖狐魅影', [
    '九尾妲己普攻易伤 +4%',
    '九尾妲己普攻易伤 +8%',
    '九尾妲己普攻易伤 +12%，持续 +1s',
  ]),
  heroPerk('daji', 'blue', '倾城绝恋', [
    '倾城魅惑易伤 +5%',
    '倾城魅惑易伤 +10%',
    '倾城魅惑易伤 +15%，冷却 -1s',
  ]),
  heroPerk('daji', 'red', '九尾天威', [
    '九尾天狐眩晕 +0.3s',
    '九尾天狐眩晕 +0.6s',
    '九尾天狐眩晕 +1.0s，易伤 +10%',
  ]),

  heroPerk('niumowang', 'green', '混铁重击', [
    '平天牛魔击退距离 +15%',
    '平天牛魔击退距离 +30%',
    '平天牛魔击退距离 +45%，飞斧穿透回旋',
  ]),
  heroPerk('niumowang', 'blue', '蛮牛崩山', [
    '蛮牛践踏伤害 +20%',
    '蛮牛践踏伤害 +40%',
    '蛮牛践踏伤害 +60%，冷却 -1s',
  ]),
  heroPerk('niumowang', 'red', '撼地神威', [
    '撼地狂潮范围 +15%',
    '撼地狂潮范围 +30%',
    '撼地狂潮范围 +50%，眩晕 +0.5s',
  ]),

  heroPerk('panguan', 'green', '判官浓墨', [
    '忘川判官墨箭额外 +1 层毒',
    '忘川判官墨箭伤害 +25% 且 +1 层毒',
    '忘川判官墨箭 +1 层毒且穿透 +1',
  ]),
  heroPerk('panguan', 'blue', '生死绝判', [
    '生死簿引爆倍率 +20%',
    '生死簿引爆倍率 +40%',
    '生死簿引爆倍率 +60%，冷却 -1s',
  ]),
  heroPerk('panguan', 'red', '黄泉弥天', [
    '黄泉渡魂持续 +1s',
    '黄泉渡魂持续 +2s',
    '黄泉渡魂持续 +3s，毒雾范围 +30%',
  ]),

  // ==================== 名将阵营 (12) ====================
  heroPerk('xiangyu', 'green', '霸王横戟', [
    '西楚霸王戟芒宽度与伤害 +15%',
    '西楚霸王戟芒宽度与伤害 +30%',
    '西楚霸王戟芒宽度与伤害 +45%，穿透 +1',
  ]),
  heroPerk('xiangyu', 'blue', '破釜斩绝', [
    '破釜沉舟斩杀线升至 25%',
    '破釜沉舟斩杀线升至 30%',
    '破釜沉舟斩杀线升至 35%',
  ]),
  heroPerk('xiangyu', 'red', '盖世霸王', [
    '力拔山兮伤害 +15%',
    '力拔山兮伤害 +30%',
    '力拔山兮伤害 +50%，追加斜斩冲击',
  ]),

  heroPerk('guanyu', 'green', '青龙裂空', [
    '武圣关羽暴击伤害 +15%',
    '武圣关羽暴击伤害 +30%',
    '武圣关羽暴击伤害 +45%，暴击率 +10%',
  ]),
  heroPerk('guanyu', 'blue', '过关连斩', [
    '过关斩将剑气 +1 道',
    '过关斩将剑气 +2 道',
    '过关斩将剑气 +3 道',
  ]),
  heroPerk('guanyu', 'red', '武圣真身', [
    '武圣降临必暴击持续 +1s',
    '武圣降临必暴击持续 +2s',
    '武圣降临必暴击持续 +3s，伤害 +25%',
  ]),

  heroPerk('baiqi', 'green', '杀神狙心', [
    '战神白起对精英/Boss 伤害 +10%',
    '战神白起对精英/Boss 伤害 +20%',
    '战神白起对精英/Boss 伤害 +30%，暴击率 +10%',
  ]),
  heroPerk('baiqi', 'blue', '血戮夺命', [
    '血戮穿心伤害 +15%',
    '血戮穿心伤害 +30%',
    '血戮穿心伤害 +50%，冷却 -0.5s',
  ]),
  heroPerk('baiqi', 'red', '长平修罗', [
    '长平剑阵杀剑 +3 柄',
    '长平剑阵杀剑 +6 柄',
    '长平剑阵杀剑 +9 柄，落地留 2s 剑气伤害',
  ]),

  heroPerk('mulan', 'green', '疾风连珠', [
    '巾帼木兰攻速 +10%',
    '巾帼木兰攻速 +20%',
    '巾帼木兰攻速 +30%，必暴所需箭数 10→6',
  ]),
  heroPerk('mulan', 'blue', '穿云破穹', [
    '穿云箭雨羽箭 +1 支',
    '穿云箭雨羽箭 +2 支',
    '穿云箭雨羽箭 +3 支，冷却 -1s',
  ]),
  heroPerk('mulan', 'red', '流星万矢', [
    '万箭齐发箭数 +4',
    '万箭齐发箭数 +8',
    '万箭齐发箭数 +12，每箭附加 5% 易伤',
  ]),

  // ==================== 奇谋阵营 (12) ====================
  heroPerk('zhuge', 'green', '羽扇寒风', [
    '卧龙诸葛风刃减速 +5%',
    '卧龙诸葛风刃减速 +10%',
    '卧龙诸葛风刃减速 +15%，穿透 +1',
  ]),
  heroPerk('zhuge', 'blue', '八阵连雷', [
    '八阵风雷连锁跳跃 +1 次',
    '八阵风雷连锁跳跃 +2 次',
    '八阵风雷连锁跳跃 +3 次，冷却 -1s',
  ]),
  heroPerk('zhuge', 'red', '借风冻天', [
    '借东风·天雷冻结 +0.3s',
    '借东风·天雷冻结 +0.6s',
    '借东风·天雷冻结 +1.0s，伤害 +25%',
  ]),

  heroPerk('libai', 'green', '青莲三剑', [
    '青莲诗仙剑气伤害 +15%',
    '青莲诗仙剑气 +1 道（至 3 道）',
    '青莲诗仙 3 道剑气且暴击伤害 +25%',
  ]),
  heroPerk('libai', 'blue', '将进狂歌', [
    '将进酒追踪剑气 +1 道',
    '将进酒追踪剑气 +2 道',
    '将进酒追踪剑气 +3 道，冷却 -1s',
  ]),
  heroPerk('libai', 'red', '侠客无影', [
    '侠客行剑影斩击 +2 段',
    '侠客行剑影斩击 +4 段',
    '侠客行剑影斩击 +6 段，伤害 +25%',
  ]),

  heroPerk('wuzetian', 'green', '凤仪天羽', [
    '一代女帝金羽伤害 +20%',
    '一代女帝金羽伤害 +40%',
    '一代女帝金羽伤害 +60%，穿透 +1',
  ]),
  heroPerk('wuzetian', 'blue', '圣旨浩荡', [
    '圣旨天威全队加攻 +4%',
    '圣旨天威全队加攻 +8%',
    '圣旨天威全队加攻 +12%，持续 +2s',
  ]),
  heroPerk('wuzetian', 'red', '凤临九天', [
    '凤临天下全队减 CD 升至 30%',
    '凤临天下全队减 CD 升至 35%',
    '凤临天下全队减 CD 升至 40%',
  ]),

  heroPerk('huatuo', 'green', '悬壶银针', [
    '神医华佗青针减速 +5%',
    '神医华佗青针减速 +10%',
    '神医华佗青针减速 +15%，穿透 +1',
  ]),
  heroPerk('huatuo', 'blue', '青囊妙手', [
    '青囊护城回血与护盾 +3%',
    '青囊护城回血与护盾 +6%',
    '青囊护城回血与护盾 +10%，冷却 -1.5s',
  ]),
  heroPerk('huatuo', 'red', '五禽神盾', [
    '五禽大阵护盾 +5%',
    '五禽大阵护盾 +10%',
    '五禽大阵护盾 +15%，击退范围 +30%',
  ]),
];

/** 5 张通用兜底词条（占 20% 权重，提供无华佗阵容续航与全队节奏调节） */
export const GENERIC_TRAIT_CONFIGS: TraitConfig[] = [
  {
    id: 'gen_wall_repair',
    name: '固若金汤',
    desc: '立即回复城墙 18% 血量并附加 15% 护盾',
    levelDescs: [
      '回复城墙 18% 血量并附加 15% 护盾',
      '回复城墙 24% 血量并附加 20% 护盾',
      '回复城墙 32% 血量并附加 25% 护盾',
    ],
    color: 'white',
    maxStacks: 3,
    isGeneric: true,
    weight: 30,
  },
  {
    id: 'gen_team_atk',
    name: '全军齐心',
    desc: '全队攻击力 +12%（加攻区）',
    levelDescs: ['全队攻击力 +12%', '全队攻击力 +24%', '全队攻击力 +36%'],
    color: 'yellow',
    maxStacks: 3,
    isGeneric: true,
    weatherTags: ['战鼓', '烈日'],
    weight: 28,
  },
  {
    id: 'gen_team_speed',
    name: '疾风战鼓',
    desc: '全队普攻速度 +12%',
    levelDescs: ['全队攻速 +12%', '全队攻速 +24%', '全队攻速 +36%'],
    color: 'yellow',
    maxStacks: 3,
    isGeneric: true,
    weatherTags: ['战鼓', '夜雾'],
    weight: 25,
  },
  {
    id: 'gen_team_cd',
    name: '灵气潮汐',
    desc: '全队技能与大招冷却 -8%',
    levelDescs: ['全队冷却 -8%', '全队冷却 -16%', '全队冷却 -24%'],
    color: 'yellow',
    maxStacks: 3,
    isGeneric: true,
    weatherTags: ['雷雨', '寒冬'],
    weight: 24,
  },
  {
    id: 'gen_team_crit',
    name: '鹰眼齐明',
    desc: '全队暴击率 +8%、暴击伤害 +15%',
    levelDescs: [
      '全队暴击率 +8%、暴伤 +15%',
      '全队暴击率 +16%、暴伤 +30%',
      '全队暴击率 +24%、暴伤 +45%',
    ],
    color: 'yellow',
    maxStacks: 3,
    isGeneric: true,
    weatherTags: ['战鼓', '清明'],
    weight: 20,
  },
];

/** M2-12 新增：4 张城墙专属强化词条（⚪城墙） */
export const WALL_TRAIT_CONFIGS: TraitConfig[] = [
  {
    id: 'wall_iron_bastion',
    name: '固若金汤',
    desc: '城墙受到的伤害额外降低 10%',
    levelDescs: ['城墙额外减伤 +10%', '城墙额外减伤 +20%', '城墙额外减伤 +30%'],
    color: 'white',
    maxStacks: 3,
    weight: 22,
  },
  {
    id: 'wall_shield_burst',
    name: '金钟护城',
    desc: '立即获得 22% 城墙最大生命值护盾',
    levelDescs: ['立即获得 22% 城墙护盾', '立即获得 32% 城墙护盾', '立即获得 45% 城墙护盾'],
    color: 'white',
    maxStacks: 3,
    weight: 22,
  },
  {
    id: 'wall_regen',
    name: '生生不息',
    desc: '每 5 秒自动回复 3% 城墙最大生命值',
    levelDescs: ['每 5 秒回复 3% 城墙血量', '每 5 秒回复 6% 城墙血量', '每 5 秒回复 9% 城墙血量'],
    color: 'white',
    maxStacks: 3,
    weight: 20,
  },
  {
    id: 'wall_thorns',
    name: '铁棘反甲',
    desc: '敌军攻墙时反弹 15% 全队平均攻击力的伤害',
    levelDescs: ['攻墙反弹 15% 均攻伤害', '攻墙反弹 30% 均攻伤害', '攻墙反弹 50% 均攻伤害'],
    color: 'white',
    maxStacks: 3,
    weight: 18,
  },
];

/** M2-12 新增：4 张阵营羁绊强化词条（🟣羁绊，仅激活对应阵营羁绊时进池） */
export const BOND_TRAIT_CONFIGS: TraitConfig[] = [
  {
    id: 'bond_immortal_plus',
    name: '仙神共鸣',
    desc: '仙神阵营门客攻击力 +18%、冷却额外 -5%',
    levelDescs: ['仙神攻 +18%、冷却 -5%', '仙神攻 +36%、冷却 -10%', '仙神攻 +55%、冷却 -15%'],
    color: 'purple',
    maxStacks: 3,
    requiredFaction: 'immortal',
    weatherTags: ['雷雨', '寒冬'],
    weight: 24,
  },
  {
    id: 'bond_demon_plus',
    name: '妖灵狂潮',
    desc: '妖灵阵营门客攻击力 +18%、持续伤害额外 +20%',
    levelDescs: ['妖灵攻 +18%、持续伤 +20%', '妖灵攻 +36%、持续伤 +40%', '妖灵攻 +55%、持续伤 +60%'],
    color: 'purple',
    maxStacks: 3,
    requiredFaction: 'demon',
    weatherTags: ['阴风', '烈日'],
    weight: 24,
  },
  {
    id: 'bond_general_plus',
    name: '名将铁血',
    desc: '名将阵营门客攻击力 +18%、暴击伤害 +20%',
    levelDescs: ['名将攻 +18%、暴伤 +20%', '名将攻 +36%、暴伤 +40%', '名将攻 +55%、暴伤 +60%'],
    color: 'purple',
    maxStacks: 3,
    requiredFaction: 'general',
    weatherTags: ['战鼓', '清明'],
    weight: 24,
  },
  {
    id: 'bond_strategist_plus',
    name: '奇谋运筹',
    desc: '奇谋阵营门客攻击力 +18%、技能冷却额外 -6%',
    levelDescs: ['奇谋攻 +18%、冷却 -6%', '奇谋攻 +36%、冷却 -12%', '奇谋攻 +55%、冷却 -18%'],
    color: 'purple',
    maxStacks: 3,
    requiredFaction: 'strategist',
    weatherTags: ['夜雾', '寒冬'],
    weight: 24,
  },
];

export const TRAIT_CONFIGS: TraitConfig[] = [...HERO_TRAIT_CONFIGS, ...GENERIC_TRAIT_CONFIGS];

export const ALL_TRAIT_CONFIGS: TraitConfig[] = [
  ...HERO_TRAIT_CONFIGS,
  ...GENERIC_TRAIT_CONFIGS,
  ...WALL_TRAIT_CONFIGS,
  ...BOND_TRAIT_CONFIGS,
];

export const TRAIT_MAP: Record<string, TraitConfig> = Object.fromEntries(
  ALL_TRAIT_CONFIGS.map((t) => [t.id, t]),
);
