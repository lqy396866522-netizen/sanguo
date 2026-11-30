import { FACTION_META, HERO_MAP } from '../configs/HeroConfigs.ts';
import { LORE_BOND_CONFIGS } from '../configs/LoreBondConfigs.ts';
import type {
  BondActivation,
  FactionId,
  HeroSaveState,
  LoreBondActivation,
  LoreBondEffects,
  LoreBondSummary,
  LoreCollectionStatus,
  TeamBondSummary,
} from '../types.ts';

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

function mergeLoreEffects(target: LoreBondSummary, eff: LoreBondEffects): void {
  if (eff.teamAtkPct) target.teamAtkPct += eff.teamAtkPct;
  if (eff.critRate) target.critRate += eff.critRate;
  if (eff.critDmg) target.critDmg += eff.critDmg;
  if (eff.finalDmgPct) target.finalDmgPct += eff.finalDmgPct;
  if (eff.atkSpeedPct) target.atkSpeedPct += eff.atkSpeedPct;
  if (eff.skillDmgPct) target.skillDmgPct += eff.skillDmgPct;
  if (eff.skillCdReduce) target.skillCdReduce = Math.min(0.45, target.skillCdReduce + eff.skillCdReduce);
  if (eff.dotDmgPct) target.dotDmgPct += eff.dotDmgPct;
  if (eff.statusTargetDmgPct) target.statusTargetDmgPct += eff.statusTargetDmgPct;
  if (eff.statusDurPct) target.statusDurPct += eff.statusDurPct;
  if (eff.ultHealWallPct) target.ultHealWallPct += eff.ultHealWallPct;
  if (eff.expMultBonus) target.expMultBonus += eff.expMultBonus;
}

/**
 * M3-3.1：计算 6 套典故羁绊（上阵 2/3 人独立激活）与永久收藏加成（全队生效）
 */
export function evaluateLoreBonds(
  teamHeroIds: string[],
  ownedHeroes: Record<string, HeroSaveState>,
  claimedMap: Record<string, number> = {},
): LoreBondSummary {
  const teamSet = new Set(teamHeroIds.slice(0, 5).filter(Boolean));
  const summary: LoreBondSummary = {
    activations: [],
    activeList: [],
    collections: [],
    collectionAtkPct: 0,
    collectionWallHpPct: 0,
    totalClaimableGem: 0,
    teamAtkPct: 0,
    critRate: 0,
    critDmg: 0,
    finalDmgPct: 0,
    atkSpeedPct: 0,
    skillDmgPct: 0,
    skillCdReduce: 0,
    dotDmgPct: 0,
    statusTargetDmgPct: 0,
    statusDurPct: 0,
    ultHealWallPct: 0,
    expMultBonus: 0,
  };

  for (const cfg of LORE_BOND_CONFIGS) {
    let deployedCount = 0;
    let ownedCount = 0;
    let totalStars = 0;
    for (const hid of cfg.heroIds) {
      if (teamSet.has(hid)) deployedCount += 1;
      const hs = ownedHeroes?.[hid];
      if (hs) {
        ownedCount += 1;
        totalStars += Math.max(1, Math.floor(hs.stars || 1));
      }
    }

    let tier: 0 | 2 | 3 = 0;
    const descs: string[] = [];
    if (deployedCount >= 2) {
      tier = 2;
      mergeLoreEffects(summary, cfg.effects2);
      descs.push(cfg.tier2Desc);
    }
    if (deployedCount >= 3) {
      tier = 3;
      mergeLoreEffects(summary, cfg.effects3);
      descs.push(cfg.tier3Desc);
    }

    const act: LoreBondActivation = {
      id: cfg.id,
      name: cfg.name,
      deployedCount,
      requiredTotal: cfg.heroIds.length,
      tier,
      effectDesc: descs.join(' · ') || `${cfg.tier2Desc} / ${cfg.tier3Desc}`,
    };
    summary.activations.push(act);
    if (tier > 0) summary.activeList.push(act);

    // 永久收藏阶梯判定
    let achievedTier: 0 | 1 | 2 | 3 = 0;
    let atkPct = 0;
    let wallHpPct = 0;
    for (const ct of cfg.collectionTiers) {
      if (ownedCount >= ct.reqOwned && totalStars >= ct.reqStars) {
        achievedTier = ct.tier;
        atkPct = ct.atkPct;
        wallHpPct = ct.wallHpPct;
      }
    }
    const claimedTier = Math.max(0, Math.min(3, Math.floor(claimedMap[cfg.id] ?? 0)));
    let claimableGem = 0;
    if (achievedTier > claimedTier) {
      for (const ct of cfg.collectionTiers) {
        if (ct.tier > claimedTier && ct.tier <= achievedTier) {
          claimableGem += ct.rewardGem;
        }
      }
    }

    summary.collectionAtkPct = Number((summary.collectionAtkPct + atkPct).toFixed(4));
    summary.collectionWallHpPct = Number((summary.collectionWallHpPct + wallHpPct).toFixed(4));
    summary.totalClaimableGem += claimableGem;

    const col: LoreCollectionStatus = {
      id: cfg.id,
      name: cfg.name,
      ownedCount,
      totalMembers: cfg.heroIds.length,
      totalStars,
      achievedTier,
      claimedTier,
      claimableGem,
      atkPct,
      wallHpPct,
    };
    summary.collections.push(col);
  }

  return summary;
}
