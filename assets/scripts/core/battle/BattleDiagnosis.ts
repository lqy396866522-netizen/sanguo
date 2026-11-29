/**
 * 战斗结算星级判定、复活资格与智能失败诊断算法（纯 TS，零引擎依赖）
 */

export type DiagnosisRoute = 'team' | 'wall' | 'formation' | 'gacha';

export interface DefeatDiagnosisItem {
  title: string;
  desc: string;
  route: DiagnosisRoute;
  buttonText: string;
  priority: number;
}

export interface DefeatDiagnosisContext {
  teamPower: number;
  recommendedPower: number;
  waveReached: number;
  totalWaves: number;
  teamCount: number;
  ownedHeroCount: number;
  activeBondCount: number;
  controlAppliedCount: number;
  wallLevel: number;
  canRecruit: boolean;
}

/**
 * 1~3 星严格判定规则：
 * - 败北：0 星
 * - 胜利且未复活且城墙剩余血量 ≥ 80%：3 星
 * - 胜利且城墙剩余血量 ≥ 50%（或已复活且 ≥ 50%）：2 星
 * - 其余胜利：1 星
 */
export function calcBattleStars(win: boolean, wallHpRatio: number, revived: boolean): 0 | 1 | 2 | 3 {
  if (!win) return 0;
  if (!revived && wallHpRatio >= 0.8) return 3;
  if (wallHpRatio >= 0.5) return 2;
  return 1;
}

/** 未达三星原因说明 */
export function getStarMissReason(stars: 0 | 1 | 2 | 3, wallHpRatio: number, revived: boolean): string {
  if (stars === 3) return '完美三星通关！已解锁本关三星扫荡权限';
  if (revived) return '本局使用了广告复活，最高评 2 星（无复活且城墙 ≥ 80% 可获三星）';
  const pct = Math.floor(Math.max(0, Math.min(1, wallHpRatio)) * 100);
  if (stars === 2) return `城墙剩余血量 ${pct}%（需 ≥ 80% 且无复活方可获得三星）`;
  return `城墙剩余血量 ${pct}%（≥ 50% 得二星，≥ 80% 且无复活得三星）`;
}

/**
 * 复活资格判定：
 * 仅 Boss 关（每章第 5 关）或当前波次 ≥ 5，且本局尚未使用过复活
 */
export function canOfferBattleRevive(stageId: number, currentWaveNo: number, alreadyRevived: boolean): boolean {
  if (alreadyRevived) return false;
  return stageId % 5 === 0 || currentWaveNo >= 5;
}

/**
 * 智能失败诊断（读取真实战局数据，输出优先级最高的 1~2 条针对性养成建议）
 */
export function diagnoseBattleDefeat(ctx: DefeatDiagnosisContext): DefeatDiagnosisItem[] {
  const items: DefeatDiagnosisItem[] = [];

  // 1. 阵容未满 5 人且有闲置英雄（最高优先级）
  if (ctx.teamCount < 5 && ctx.ownedHeroCount > ctx.teamCount) {
    items.push({
      title: '补满 5 人守城阵容',
      desc: `当前仅上阵 ${ctx.teamCount}/5 名门客，还有闲置强将未参战，立即补位可大幅提升火力！`,
      route: 'formation',
      buttonText: '前往布阵',
      priority: 100,
    });
  }

  // 2. 战力明显低于推荐
  if (ctx.teamPower < Math.round(ctx.recommendedPower * 0.9)) {
    items.push({
      title: '提升主力门客等级与进阶',
      desc: `当前战力低于本关推荐值，优先升级主 C 门客可快速突破输出瓶颈。`,
      route: 'team',
      buttonText: '前往门客',
      priority: 92,
    });
  }

  // 3. 阵营羁绊尚未激活
  if (ctx.activeBondCount === 0 && ctx.teamCount >= 2) {
    items.push({
      title: '调整阵容激活阵营羁绊',
      desc: '同阵营上阵 2/3/4 人可获得高额减 CD、暴击或持续增伤加成。',
      route: 'formation',
      buttonText: '前往布阵',
      priority: 86,
    });
  }

  // 4. 控制触发偏少（高波次顶不住冲锋）
  if (ctx.controlAppliedCount < 5 && ctx.waveReached >= 3) {
    items.push({
      title: '增加控制型门客延缓敌潮',
      desc: '本局减速/冰冻/眩晕触发较少，建议上阵太阴星君或牛魔王拉扯防线。',
      route: 'formation',
      buttonText: '前往布阵',
      priority: 82,
    });
  }

  // 5. 城墙前排承伤不足（较早波次失守）
  if (ctx.waveReached <= Math.ceil(ctx.totalWaves * 0.6) || ctx.wallLevel < 3) {
    items.push({
      title: '强化城墙防御与血量',
      desc: `城墙在第 ${ctx.waveReached}/${ctx.totalWaves} 波失守，强化城墙可显著增加防线容错。`,
      route: 'wall',
      buttonText: '前往城墙',
      priority: 78,
    });
  }

  // 6. 有招贤资源可用
  if (ctx.canRecruit) {
    items.push({
      title: '前往招贤招募强力门客',
      desc: '当前招贤令或元宝充裕，招募高稀有度门客与魂石升星可快速翻盘。',
      route: 'gacha',
      buttonText: '前往招贤',
      priority: 74,
    });
  }

  if (items.length === 0) {
    items.push({
      title: '升级主力门客突破战力',
      desc: '本场已十分接近通关，略微提升门客等级或优化局内词条即可拿下！',
      route: 'team',
      buttonText: '前往门客',
      priority: 60,
    });
  }

  // 按优先级排序并去重路由，最多保留 2 条核心建议
  items.sort((a, b) => b.priority - a.priority);
  const picked: DefeatDiagnosisItem[] = [];
  for (const it of items) {
    if (picked.length >= 2) break;
    if (picked.some((p) => p.route === it.route)) continue;
    picked.push(it);
  }
  return picked;
}
