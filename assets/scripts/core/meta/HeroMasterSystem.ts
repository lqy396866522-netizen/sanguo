import { HERO_MASTER_CONFIGS, HERO_MASTER_TRACK_LABELS } from '../configs/HeroMasterConfigs.ts';
import type { HeroMasterSummary, HeroMasterTrack, HeroMasterTrackStatus, PlayerSaveData } from '../types.ts';

/**
 * M3-3.3：计算门客大师（总等级 / 总星级 / 总进阶）三条永久成长线进度与加成
 */
export function evaluateHeroMaster(save: PlayerSaveData): HeroMasterSummary {
  const heroes = Object.values(save.heroes ?? {});
  const sums: Record<HeroMasterTrack, number> = {
    level: 0,
    stars: 0,
    tier: 0,
  };

  for (const hs of heroes) {
    sums.level += Math.max(1, Math.floor(hs.level || 1));
    sums.stars += Math.max(1, Math.floor(hs.stars || 1));
    sums.tier += Math.max(0, Math.floor(hs.tier || 0));
  }

  const claimedMap = save.heroMasterClaimed ?? { level: 0, stars: 0, tier: 0 };
  const tracks = {} as Record<HeroMasterTrack, HeroMasterTrackStatus>;

  let totalAtkPct = 0;
  let totalCritRate = 0;
  let totalCritDmg = 0;
  let totalWallHpPct = 0;
  let totalClaimableStages = 0;

  for (const track of ['level', 'stars', 'tier'] as HeroMasterTrack[]) {
    const list = HERO_MASTER_CONFIGS[track];
    const currentValue = sums[track];
    let achievedStage = 0;
    let atkPct = 0;
    let critRate = 0;
    let critDmg = 0;
    let wallHpPct = 0;
    let nextThreshold: number | null = null;

    for (const cfg of list) {
      if (currentValue >= cfg.threshold) {
        achievedStage = cfg.stage;
        atkPct = cfg.atkPct;
        critRate = cfg.critRate;
        critDmg = cfg.critDmg;
        wallHpPct = cfg.wallHpPct;
      } else if (nextThreshold === null) {
        nextThreshold = cfg.threshold;
      }
    }

    const claimedStage = Math.max(0, Math.min(list.length, Math.floor(claimedMap[track] ?? 0)));
    const claimableStages: number[] = [];
    for (let st = claimedStage + 1; st <= achievedStage; st++) {
      claimableStages.push(st);
    }

    totalAtkPct = Number((totalAtkPct + atkPct).toFixed(4));
    totalCritRate = Number((totalCritRate + critRate).toFixed(4));
    totalCritDmg = Number((totalCritDmg + critDmg).toFixed(4));
    totalWallHpPct = Number((totalWallHpPct + wallHpPct).toFixed(4));
    totalClaimableStages += claimableStages.length;

    tracks[track] = {
      track,
      label: HERO_MASTER_TRACK_LABELS[track],
      currentValue,
      achievedStage,
      claimedStage,
      maxStage: list.length,
      nextThreshold,
      claimableStages,
      atkPct,
      critRate,
      critDmg,
      wallHpPct,
    };
  }

  return {
    tracks,
    totalAtkPct,
    totalCritRate,
    totalCritDmg,
    totalWallHpPct,
    totalClaimableStages,
  };
}
