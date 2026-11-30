import type { CodexMilestoneConfig, EnemyWeaknessMeta, MonsterId, Rarity } from '../types.ts';

/** 英雄首次获得图鉴激活礼（元宝） */
export const HERO_CODEX_FIRST_GEM: Record<Rarity, number> = {
  R: 30,
  SR: 50,
  SSR: 80,
};

/** 4 / 8 / 12 / 16 英雄收集里程碑 */
export const HERO_CODEX_MILESTONES: CodexMilestoneConfig[] = [
  { count: 4, rewards: { gem: 100, recruit_token: 1 }, desc: '元宝×100 + 招贤令×1' },
  { count: 8, rewards: { gem: 200, recruit_token: 2 }, desc: '元宝×200 + 招贤令×2' },
  { count: 12, rewards: { gem: 300, recruit_token: 3 }, desc: '元宝×300 + 招贤令×3' },
  { count: 16, rewards: { gem: 500, recruit_token: 5, any_soul: 10 }, desc: '元宝×500 + 招贤令×5 + 万能魂×10' },
];

/** 阵营收集加成（无需上阵，全队生效） */
export const FACTION_CODEX_BONUS_TIERS = [
  { reqCount: 2, atkPct: 0.02, wallHpPct: 0 },
  { reqCount: 3, atkPct: 0.04, wallHpPct: 0 },
  { reqCount: 4, atkPct: 0.08, wallHpPct: 0.05 },
];

/** 20 种敌怪弱点与克制推荐（塔防刚需图鉴） */
export const ENEMY_WEAKNESS_TABLE: Record<MonsterId, EnemyWeaknessMeta> = {
  M01: {
    monsterId: 'M01',
    spritePath: 'enemies/enemy_M01_2x2_4f',
    mechanism: '低血集群涌入，人数多但护甲极低。',
    weakness: '惧怕范围 AOE 与穿透弹道（火矢/剑气）。',
    counterHeroes: ['nezha', 'zhuge', 'mulan'],
  },
  M02: {
    monsterId: 'M02',
    spritePath: 'enemies/enemy_M02_2x2_4f',
    mechanism: '撞击城墙后附加持续灼烧，叠加威胁城防。',
    weakness: '需尽早远程清理或冰冻打断其近身。',
    counterHeroes: ['taiyin', 'mulan', 'huatuo'],
  },
  M03: {
    monsterId: 'M03',
    spritePath: 'enemies/grunt_move_4x2_8f',
    mechanism: '标准妖兵步卒，均衡推进。',
    weakness: '无特殊抗性，常规输出与毒烧即可清场。',
    counterHeroes: ['wukong', 'nezha', 'guanyu'],
  },
  M04: {
    monsterId: 'M04',
    spritePath: 'enemies/enemy_M04_2x2_4f',
    mechanism: '护甲较高（14点），普通物理伤害衰减明显。',
    weakness: '惧怕破甲、真实/持续 DOT（毒/烧）伤害。',
    counterHeroes: ['erlangshen', 'baigu', 'panguan'],
  },
  M05: {
    monsterId: 'M05',
    spritePath: 'enemies/enemy_M05_2x2_4f',
    mechanism: '光环：提升周围 120px 友军攻击力 +10%。',
    weakness: '使用【集火号令】优先点杀或击退打散阵型。',
    counterHeroes: ['xiangyu', 'libai', 'niumowang'],
  },
  M06: {
    monsterId: 'M06',
    spritePath: 'enemies/runner_move_4x2_8f',
    mechanism: '移速极快（11s 到达城墙），容易漏怪。',
    weakness: '惧怕减速、冰冻控场与超远程狙杀。',
    counterHeroes: ['taiyin', 'mulan', 'zhuge'],
  },
  M07: {
    monsterId: 'M07',
    spritePath: 'enemies/enemy_M07_2x2_4f',
    mechanism: '入场前段高速冲锋突进，快速逼近中线。',
    weakness: '用牛魔击退或太阴/诸葛控制截停冲锋。',
    counterHeroes: ['niumowang', 'taiyin', 'zhuge'],
  },
  M08: {
    monsterId: 'M08',
    spritePath: 'enemies/enemy_M08_2x2_4f',
    mechanism: '词缀【影袭】：30% 概率闪避非大招单体弹道！',
    weakness: '极度惧怕 AOE 范围技、地面毒潭与风雷阵。',
    counterHeroes: ['zhuge', 'baigu', 'nezha'],
  },
  M09: {
    monsterId: 'M09',
    spritePath: 'enemies/tank_move_4x2_8f',
    mechanism: '高血高防前排重甲，吸收大量单体火力。',
    weakness: '惧怕百分比斩杀、破甲易伤与剧毒叠加。',
    counterHeroes: ['erlangshen', 'baiqi', 'baigu'],
  },
  M10: {
    monsterId: 'M10',
    spritePath: 'enemies/enemy_M10_2x2_4f',
    mechanism: '词缀【稳重】：对减速效果拥有 50% 抗性。',
    weakness: '改用硬控（眩晕/冰冻/击退）与暴击集火。',
    counterHeroes: ['niumowang', 'guanyu', 'wukong'],
  },
  M11: {
    monsterId: 'M11',
    spritePath: 'enemies/enemy_M11_2x2_4f',
    mechanism: '词缀【巨兽】：完全免疫击退效果！',
    weakness: '牛魔击退无效，需靠破甲、暴击与减速/冰冻磨杀。',
    counterHeroes: ['taiyin', 'xiangyu', 'erlangshen'],
  },
  M12: {
    monsterId: 'M12',
    spritePath: 'enemies/enemy_M12_2x2_4f',
    mechanism: '正面举盾减伤，拖延前排推进节奏。',
    weakness: '用跨排穿透、天雷或破甲技能绕盾打击。',
    counterHeroes: ['erlangshen', 'zhuge', 'daji'],
  },
  M13: {
    monsterId: 'M13',
    spritePath: 'enemies/enemy_M13_2x2_4f',
    mechanism: '超高护甲（24点）重盾，普通单体极难打动。',
    weakness: '必带破甲（二郎神/玄甲破）或毒爆/灼烧 DOT。',
    counterHeroes: ['erlangshen', 'baigu', 'panguan'],
  },
  M14: {
    monsterId: 'M14',
    spritePath: 'enemies/ranged_move_4x2_8f',
    mechanism: '停留在远端射箭消耗城墙，近战够不着。',
    weakness: '需搭配 750+ 射程英雄或全屏大招清理。',
    counterHeroes: ['mulan', 'zhuge', 'wuzetian'],
  },
  M15: {
    monsterId: 'M15',
    spritePath: 'enemies/enemy_M15_2x2_4f',
    mechanism: '远程发射火箭附带城墙灼烧，持续掉血。',
    weakness: '优先远程狙杀并配华佗护盾回血稳住城墙。',
    counterHeroes: ['mulan', 'huatuo', 'wuzetian'],
  },
  M16: {
    monsterId: 'M16',
    spritePath: 'enemies/enemy_M16_2x2_4f',
    mechanism: '高威胁法系远程，停驻后持续高伤轰炸。',
    weakness: '用超远程点杀或【集火号令】快速点名拔除。',
    counterHeroes: ['libai', 'mulan', 'zhuge'],
  },
  M17: {
    monsterId: 'M17',
    spritePath: 'enemies/enemy_M17_2x2_4f',
    mechanism: '光环：每秒为周围 120px 友军回复 3% 最大生命！',
    weakness: '头号【集火号令】目标！必须先杀妖医再清前排。',
    counterHeroes: ['libai', 'guanyu', 'baiqi'],
  },
  M18: {
    monsterId: 'M18',
    spritePath: 'enemies/enemy_M18_2x2_4f',
    mechanism: '光环：为周围友军提供 15% 减伤护佑！',
    weakness: '用强力爆发点杀妖鼓手，瓦解敌方减伤圈。',
    counterHeroes: ['xiangyu', 'wukong', 'daji'],
  },
  M19: {
    monsterId: 'M19',
    spritePath: 'enemies/elite_move_4x2_8f',
    mechanism: '精英统领，高血高攻，往往伴随大波次压力峰出现。',
    weakness: '吃满破甲+易伤+暴击，配合大招集火速杀。',
    counterHeroes: ['wukong', 'xiangyu', 'daji'],
  },
  M20: {
    monsterId: 'M20',
    spritePath: 'enemies/boss_move_4x2_8f',
    mechanism: '首领免疫眩晕；半血开 5% 护盾并短暂免疫 AOE；≤35% 狂暴。',
    weakness: '用单体爆发/破甲+天威易伤击破护盾，预留大招斩杀狂暴期。',
    counterHeroes: ['wukong', 'guanyu', 'daji'],
  },
};
