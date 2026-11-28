import { HERO_MAP, STARTER_HERO_IDS } from '../core/configs/HeroConfigs.ts';
import { getStageConfig, STAGE_CONFIGS } from '../core/configs/StageConfigs.ts';
import { evaluateTeamBonds } from '../core/meta/BondSystem.ts';
import { performGacha } from '../core/meta/GachaSystem.ts';
import {
  calcHeroAtk,
  calcIdleRewards,
  calcTeamPower,
  calcWallStats,
  getHeroLevelUpCost,
  getStarUpShardCost,
  getTierBreakCost,
  needsTierBreakthrough,
} from '../core/meta/GrowthSystem.ts';
import { SeededRng } from '../core/SeededRng.ts';
import type {
  GachaPullItem,
  HeroSaveState,
  PlayerSaveData,
  TeamBondSummary,
} from '../core/types.ts';
import type { IRepository } from './IRepository.ts';
import { LocalRepository } from './LocalRepository.ts';

export type StoreListener = (data: PlayerSaveData) => void;

export function createInitialSave(nowMs: number = Date.now()): PlayerSaveData {
  const heroes: Record<string, HeroSaveState> = {};
  for (const id of STARTER_HERO_IDS) {
    heroes[id] = { id, level: 1, tier: 0, stars: 1, shards: 0 };
  }
  return {
    version: 1,
    gold: 1200,
    gem: 2400, // 开局赠送足够体验一次十连抽
    expPill: 200,
    stone: 30,
    wallLevel: 1,
    maxClearedStage: 0,
    currentStage: 1,
    heroes,
    team: [...STARTER_HERO_IDS],
    pitySrCount: 0,
    pitySsrCount: 0,
    totalPulls: 0,
    lastIdleClaimMs: nowMs - 20 * 60000, // 开局自带 20 分钟体验挂机收益
    claimedMilestones: [],
  };
}

export class PlayerStore {
  private repo: IRepository;
  private state: PlayerSaveData;
  private listeners = new Set<StoreListener>();

  constructor(repo: IRepository = new LocalRepository()) {
    this.repo = repo;
    const loaded = repo.load();
    this.state = loaded && loaded.version === 1 ? loaded : createInitialSave();
    // 测试体验保障：若旧存档尚未拥有齐天大圣，自动赠送并放进 C 位方便直接预览抽帧效果
    if (!this.state.heroes['wukong']) {
      this.state.heroes['wukong'] = { id: 'wukong', level: 1, tier: 0, stars: 1, shards: 0 };
      if (!this.state.team.includes('wukong')) {
        if (this.state.team.length >= 3) this.state.team[2] = 'wukong';
        else this.state.team.push('wukong');
      }
    }
    this.persist();
  }

  get data(): PlayerSaveData {
    return this.state;
  }

  subscribe(fn: StoreListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  private persist(): void {
    this.repo.save(this.state);
    this.listeners.forEach((fn) => fn(this.state));
  }

  getTeamBonds(): TeamBondSummary {
    return evaluateTeamBonds(this.state.team);
  }

  getTeamPower(): number {
    return calcTeamPower(this.state, this.getTeamBonds());
  }

  getTeamHeroSaves(): HeroSaveState[] {
    return this.state.team
      .map((id) => this.state.heroes[id])
      .filter((x): x is HeroSaveState => Boolean(x));
  }

  getWallStats() {
    return calcWallStats(this.state.wallLevel);
  }

  selectStage(stageId: number): void {
    const maxAllowed = Math.min(STAGE_CONFIGS.length, this.state.maxClearedStage + 1);
    this.state.currentStage = Math.max(1, Math.min(maxAllowed, stageId));
    this.persist();
  }

  /** 抽卡（1 抽或 10 连） */
  pullGacha(count: 1 | 10, rng?: SeededRng): { ok: boolean; reason?: string; items: GachaPullItem[] } {
    const res = performGacha(this.state, count, rng ?? new SeededRng());
    if (res.ok) this.persist();
    return res;
  }

  /** 将已拥有英雄设为上阵或替换指定槽位 */
  toggleTeamHero(heroId: string): { ok: boolean; message: string } {
    if (!this.state.heroes[heroId]) return { ok: false, message: '尚未拥有该英雄' };
    const idx = this.state.team.indexOf(heroId);
    if (idx >= 0) {
      if (this.state.team.length <= 1) {
        return { ok: false, message: '至少保留 1 名上阵英雄' };
      }
      this.state.team.splice(idx, 1);
      this.persist();
      return { ok: true, message: `已下阵 ${HERO_MAP[heroId]?.name ?? heroId}` };
    }
    if (this.state.team.length >= 5) {
      return { ok: false, message: '阵容已满 5 人，请先下阵一名英雄' };
    }
    this.state.team.push(heroId);
    this.persist();
    return { ok: true, message: `已上阵 ${HERO_MAP[heroId]?.name ?? heroId}` };
  }

  /** 一键推荐最强 5 人编队 */
  autoFillBestTeam(): void {
    const owned = Object.values(this.state.heroes);
    owned.sort((a, b) => calcHeroAtk(b) - calcHeroAtk(a));
    this.state.team = owned.slice(0, 5).map((h) => h.id);
    this.persist();
  }

  /** 英雄升级或进阶突破 */
  upgradeHero(heroId: string): { ok: boolean; message: string } {
    const hs = this.state.heroes[heroId];
    if (!hs) return { ok: false, message: '未拥有该英雄' };

    if (needsTierBreakthrough(hs)) {
      const cost = getTierBreakCost(hs.tier);
      if (this.state.gold < cost.gold || this.state.stone < cost.stone) {
        return { ok: false, message: `进阶需要 ${cost.gold} 铜钱与 ${cost.stone} 进阶石` };
      }
      this.state.gold -= cost.gold;
      this.state.stone -= cost.stone;
      hs.tier += 1;
      this.persist();
      return { ok: true, message: `进阶成功！当前 ${hs.tier} 阶` };
    }

    const cost = getHeroLevelUpCost(hs.level);
    if (this.state.gold < cost.gold || this.state.expPill < cost.expPill) {
      return { ok: false, message: `升级需要 ${cost.gold} 铜钱与 ${cost.expPill} 经验丹` };
    }
    this.state.gold -= cost.gold;
    this.state.expPill -= cost.expPill;
    hs.level += 1;
    this.persist();
    return { ok: true, message: `升级至 Lv.${hs.level}` };
  }

  /** 英雄升星 */
  starUpHero(heroId: string): { ok: boolean; message: string } {
    const hs = this.state.heroes[heroId];
    if (!hs) return { ok: false, message: '未拥有该英雄' };
    const need = getStarUpShardCost(hs.stars);
    if (need === null) return { ok: false, message: '已达最高星级' };
    if (hs.shards < need) return { ok: false, message: `碎片不足（${hs.shards}/${need}）` };
    hs.shards -= need;
    hs.stars += 1;
    this.persist();
    return { ok: true, message: `升星成功！当前 ${hs.stars} 星` };
  }

  /** 城墙强化 */
  upgradeWall(): { ok: boolean; message: string } {
    const stats = calcWallStats(this.state.wallLevel);
    if (this.state.gold < stats.upgradeGold) {
      return { ok: false, message: `铜钱不足（需要 ${stats.upgradeGold}）` };
    }
    this.state.gold -= stats.upgradeGold;
    this.state.wallLevel += 1;
    this.persist();
    return { ok: true, message: `城墙强化至 Lv.${this.state.wallLevel}` };
  }

  /** 领取挂机收益 */
  claimIdleRewards(nowMs: number = Date.now()): { ok: boolean; gold: number; expPill: number; stone: number; minutes: number } {
    const r = calcIdleRewards(this.state.maxClearedStage, this.state.lastIdleClaimMs, nowMs);
    if (r.minutes <= 0) return { ok: false, ...r };
    this.state.gold += r.gold;
    this.state.expPill += r.expPill;
    this.state.stone += r.stone;
    this.state.lastIdleClaimMs = nowMs;
    this.persist();
    return { ok: true, ...r };
  }

  /** 结算关卡战斗奖励 */
  settleBattle(stageId: number, victory: boolean, waveReached: number, totalWaves: number): {
    gold: number;
    expPill: number;
    stone: number;
    gem: number;
    firstClear: boolean;
  } {
    const stage = getStageConfig(stageId);
    if (victory) {
      const firstClear = stageId > this.state.maxClearedStage;
      const gem = firstClear ? stage.rewardGem : 0;
      this.state.gold += stage.rewardGold;
      this.state.expPill += stage.rewardExpPill;
      this.state.stone += stage.rewardStone;
      this.state.gem += gem;
      if (firstClear) {
        this.state.maxClearedStage = stageId;
        this.state.currentStage = Math.min(STAGE_CONFIGS.length, stageId + 1);
      }
      this.persist();
      return {
        gold: stage.rewardGold,
        expPill: stage.rewardExpPill,
        stone: stage.rewardStone,
        gem,
        firstClear,
      };
    }

    // 战败按波次比例给予 35% 安慰奖励，确保卡关也能养成突破
    const ratio = Math.max(0.15, (waveReached / Math.max(1, totalWaves)) * 0.35);
    const gold = Math.round(stage.rewardGold * ratio);
    const expPill = Math.round(stage.rewardExpPill * ratio);
    this.state.gold += gold;
    this.state.expPill += expPill;
    this.persist();
    return { gold, expPill, stone: 0, gem: 0, firstClear: false };
  }
}
