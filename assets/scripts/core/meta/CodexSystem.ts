import { FACTION_CODEX_BONUS_TIERS, HERO_CODEX_FIRST_GEM, HERO_CODEX_MILESTONES } from '../configs/CodexConfigs.ts';
import { HERO_CONFIGS, HERO_MAP } from '../configs/HeroConfigs.ts';
import { MONSTER_TEMPLATES } from '../configs/MonsterConfigs.ts';
import type {
  CodexFactionCollectionStatus,
  CodexSummary,
  FactionId,
  MonsterId,
  PlayerSaveData,
} from '../types.ts';

const FACTIONS: FactionId[] = ['immortal', 'demon', 'general', 'strategist'];

/**
 * M3-3.2：计算英雄收集图鉴（首获礼、4/8/12/16 里程碑、阵营收集加成）与敌人弱点图鉴状态
 */
export function evaluateCodexSummary(save: PlayerSaveData): CodexSummary {
  const ownedIds = Object.keys(save.heroes ?? {});
  const ownedSet = new Set(ownedIds);
  const heroClaimed = new Set(save.codex?.heroClaimed ?? []);
  const milestoneClaimed = new Set(save.codex?.milestoneClaimed ?? []);
  const enemyClaimed = new Set(save.codex?.enemyClaimed ?? []);

  // 1. 阵营收集统计与加成
  const factionBonus: CodexFactionCollectionStatus[] = [];
  let factionAtkPct = 0;
  let factionWallHpPct = 0;

  for (const fac of FACTIONS) {
    const members = HERO_CONFIGS.filter((h) => h.faction === fac);
    const ownedCount = members.filter((h) => ownedSet.has(h.id)).length;
    let atkPct = 0;
    let wallHpPct = 0;
    for (const tier of FACTION_CODEX_BONUS_TIERS) {
      if (ownedCount >= tier.reqCount) {
        atkPct = tier.atkPct;
        wallHpPct = tier.wallHpPct;
      }
    }
    factionAtkPct = Number((factionAtkPct + atkPct).toFixed(4));
    factionWallHpPct = Number((factionWallHpPct + wallHpPct).toFixed(4));
    factionBonus.push({
      faction: fac,
      ownedCount,
      totalCount: members.length,
      atkPct,
      wallHpPct,
    });
  }

  // 2. 可领取英雄首次获得礼
  const claimableHeroes: string[] = [];
  let claimableHeroGem = 0;
  for (const id of ownedIds) {
    const cfg = HERO_MAP[id];
    if (cfg && !heroClaimed.has(id)) {
      claimableHeroes.push(id);
      claimableHeroGem += HERO_CODEX_FIRST_GEM[cfg.rarity];
    }
  }

  // 3. 可领取里程碑（4/8/12/16）
  const claimableMilestones: number[] = [];
  for (const m of HERO_CODEX_MILESTONES) {
    if (ownedIds.length >= m.count && !milestoneClaimed.has(m.count)) {
      claimableMilestones.push(m.count);
    }
  }

  // 4. 敌人图鉴解锁（按最高可达章节）与可领观察礼
  const maxReachChapter = Math.floor(Math.max(0, save.maxClearedStage ?? 0) / 5) + 1;
  const allMonsters = Object.values(MONSTER_TEMPLATES);
  const unlockedMonsters = allMonsters.filter((m) => m.unlockChapter <= maxReachChapter);
  const claimableEnemies: MonsterId[] = unlockedMonsters
    .filter((m) => !enemyClaimed.has(m.id))
    .map((m) => m.id);

  return {
    ownedHeroCount: ownedIds.length,
    totalHeroCount: HERO_CONFIGS.length,
    factionBonus,
    factionAtkPct,
    factionWallHpPct,
    claimableHeroes,
    claimableHeroGem,
    claimableMilestones,
    unlockedEnemyCount: unlockedMonsters.length,
    totalEnemyCount: allMonsters.length,
    maxReachChapter,
    claimableEnemies,
    totalClaimableCount: claimableHeroes.length + claimableMilestones.length + claimableEnemies.length,
  };
}
