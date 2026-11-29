export interface NobilityConfig {
  level: number;
  name: string;
  titleDesc: string;
  /** 晋升到此爵位所需城墙等级 */
  reqWallLv: number;
  /** 晋升到此爵位所需主线最高通关关数 */
  reqClearedStage: number;
  /** 晋升消耗铜钱 */
  promoteCoin: number;
  /** 城防总血量加成百分比（例如 0.06 表示 +6%） */
  wallHpBonusPct: number;
  /** 每日俸禄铜钱 */
  dailyCoin: number;
  /** 每日俸禄元宝 */
  dailyGem: number;
  /** 特权：城镇建造队列上限 */
  buildQueueLimit: number;
  /** 特权：书院研究队列上限 */
  researchQueueLimit: number;
}

/** 9 阶城主爵位配置（布衣 → 一字并肩王） */
export const NOBILITY_CONFIGS: NobilityConfig[] = [
  {
    level: 1,
    name: '布衣',
    titleDesc: '初掌孤城，励精图治',
    reqWallLv: 1,
    reqClearedStage: 0,
    promoteCoin: 0,
    wallHpBonusPct: 0,
    dailyCoin: 500,
    dailyGem: 20,
    buildQueueLimit: 1,
    researchQueueLimit: 1,
  },
  {
    level: 2,
    name: '里正',
    titleDesc: '安民固本，城防初兴',
    reqWallLv: 3,
    reqClearedStage: 2,
    promoteCoin: 800,
    wallHpBonusPct: 0.03,
    dailyCoin: 900,
    dailyGem: 30,
    buildQueueLimit: 1,
    researchQueueLimit: 1,
  },
  {
    level: 3,
    name: '亭长',
    titleDesc: '巡防十里，威震乡野',
    reqWallLv: 5,
    reqClearedStage: 4,
    promoteCoin: 1800,
    wallHpBonusPct: 0.06,
    dailyCoin: 1500,
    dailyGem: 40,
    buildQueueLimit: 2,
    researchQueueLimit: 1,
  },
  {
    level: 4,
    name: '县丞',
    titleDesc: '治政有方，兵精粮足',
    reqWallLv: 8,
    reqClearedStage: 6,
    promoteCoin: 3600,
    wallHpBonusPct: 0.09,
    dailyCoin: 2400,
    dailyGem: 50,
    buildQueueLimit: 2,
    researchQueueLimit: 1,
  },
  {
    level: 5,
    name: '郡守',
    titleDesc: '雄踞一郡，固若金汤',
    reqWallLv: 12,
    reqClearedStage: 9,
    promoteCoin: 7000,
    wallHpBonusPct: 0.12,
    dailyCoin: 3600,
    dailyGem: 65,
    buildQueueLimit: 2,
    researchQueueLimit: 2,
  },
  {
    level: 6,
    name: '州牧',
    titleDesc: '总领一州，万民归心',
    reqWallLv: 16,
    reqClearedStage: 12,
    promoteCoin: 12000,
    wallHpBonusPct: 0.15,
    dailyCoin: 5200,
    dailyGem: 80,
    buildQueueLimit: 3,
    researchQueueLimit: 2,
  },
  {
    level: 7,
    name: '镇国将军',
    titleDesc: '铁马金戈，百战不殆',
    reqWallLv: 20,
    reqClearedStage: 15,
    promoteCoin: 20000,
    wallHpBonusPct: 0.18,
    dailyCoin: 7500,
    dailyGem: 100,
    buildQueueLimit: 3,
    researchQueueLimit: 2,
  },
  {
    level: 8,
    name: '护国公',
    titleDesc: '功勋卓著，擎天玉柱',
    reqWallLv: 25,
    reqClearedStage: 18,
    promoteCoin: 35000,
    wallHpBonusPct: 0.21,
    dailyCoin: 10500,
    dailyGem: 120,
    buildQueueLimit: 3,
    researchQueueLimit: 2,
  },
  {
    level: 9,
    name: '一字并肩王',
    titleDesc: '威加海内，万世永固',
    reqWallLv: 30,
    reqClearedStage: 20,
    promoteCoin: 60000,
    wallHpBonusPct: 0.24,
    dailyCoin: 15000,
    dailyGem: 150,
    buildQueueLimit: 4,
    researchQueueLimit: 3,
  },
];

export const MAX_NOBILITY_LEVEL = NOBILITY_CONFIGS.length;

export function getNobilityConfig(level: number): NobilityConfig {
  const clamped = Math.max(1, Math.min(MAX_NOBILITY_LEVEL, Math.floor(level || 1)));
  return NOBILITY_CONFIGS[clamped - 1];
}

export function getNextNobilityConfig(level: number): NobilityConfig | null {
  const cur = Math.max(1, Math.floor(level || 1));
  if (cur >= MAX_NOBILITY_LEVEL) return null;
  return NOBILITY_CONFIGS[cur] ?? null;
}
