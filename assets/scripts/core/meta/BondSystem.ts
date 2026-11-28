import { FACTION_META, HERO_MAP } from '../configs/HeroConfigs.ts';
import type { BondActivation, FactionId, TeamBondSummary } from '../types.ts';

/**
 * V2 阵营羁绊（上阵同阵营 2 / 3 / 4 人独立计算，混搭如 2+3 或 2+2+1 可同时激活多条）
 */
export function evaluateTeamBonds(teamHeroIds: string[]): TeamBondSummary {
  const counts: Record<FactionId, number> = {
    immortal: 0,
    demon: 0,
    general: 0,
    strategist: 0,
  };

  for (const id of teamHeroIds.slice(0, 5)) {
    const cfg = HERO_MAP[id];
    if (cfg) counts[cfg.faction] += 1;
  }

  const summary: TeamBondSummary = {
    counts,
    activations: [],
    immortalUltCdReduce: 0,
    immortalSkillCdReduce: 0,
    immortalUltAtkSpeedBuff: 0,
    demonDotDurationPct: 0,
    demonDotDmgPct: 0,
    demonDeathExplodeMult: 0,
    generalCritRate: 0,
    generalCritDmg: 0,
    generalLowHpDmgPct: 0,
    strategistRadiusPct: 0,
    strategistControlBoost: 0,
    strategistControlDurBonus: 0,
    strategistActiveReduceUlt: false,
  };

  const pushAct = (faction: FactionId, count: number, tier: 2 | 3 | 4, effectDesc: string) => {
    const act: BondActivation = {
      faction,
      count,
      tier,
      label: `${FACTION_META[faction].name}×${tier}`,
      effectDesc,
    };
    summary.activations.push(act);
  };

  // 1. 仙神（金白）
  if (counts.immortal >= 2) {
    summary.immortalUltCdReduce = 0.08;
    const descs = ['大招CD-8%'];
    if (counts.immortal >= 3) {
      summary.immortalSkillCdReduce = 0.15;
      descs.push('主动CD-15%');
    }
    if (counts.immortal >= 4) {
      summary.immortalUltAtkSpeedBuff = 0.2;
      descs.push('大招后3s全队攻速+20%');
    }
    pushAct('immortal', counts.immortal, Math.min(4, counts.immortal) as 2 | 3 | 4, descs.join(' · '));
  }

  // 2. 妖灵（紫红）
  if (counts.demon >= 2) {
    summary.demonDotDurationPct = 0.3;
    const descs = ['毒烧时长+30%'];
    if (counts.demon >= 3) {
      summary.demonDotDmgPct = 0.3;
      descs.push('毒烧伤害+30%');
    }
    if (counts.demon >= 4) {
      summary.demonDeathExplodeMult = 0.8;
      descs.push('毒烧目标死亡爆裂80%并扩散');
    }
    pushAct('demon', counts.demon, Math.min(4, counts.demon) as 2 | 3 | 4, descs.join(' · '));
  }

  // 3. 名将（赤红）
  if (counts.general >= 2) {
    summary.generalCritRate = 0.1;
    const descs = ['暴击率+10%'];
    if (counts.general >= 3) {
      summary.generalCritDmg = 0.3;
      descs.push('暴伤+30%');
    }
    if (counts.general >= 4) {
      summary.generalLowHpDmgPct = 0.4;
      descs.push('对<30%血量增伤+40%');
    }
    pushAct('general', counts.general, Math.min(4, counts.general) as 2 | 3 | 4, descs.join(' · '));
  }

  // 4. 奇谋（青蓝）
  if (counts.strategist >= 2) {
    summary.strategistRadiusPct = 0.15;
    const descs = ['技能范围+15%'];
    if (counts.strategist >= 3) {
      summary.strategistControlBoost = 0.2;
      summary.strategistControlDurBonus = 1.0;
      descs.push('控场效果+20%且+1s');
    }
    if (counts.strategist >= 4) {
      summary.strategistActiveReduceUlt = true;
      descs.push('每4次主动技减大招CD 3s');
    }
    pushAct('strategist', counts.strategist, Math.min(4, counts.strategist) as 2 | 3 | 4, descs.join(' · '));
  }

  return summary;
}
