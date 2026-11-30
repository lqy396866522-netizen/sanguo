import { AD_DAILY_LIMITS, type AdSceneKey } from '../core/AdService.ts';
import type { GachaPoolId } from '../core/configs/GachaConfigs.ts';
import { HERO_MAP } from '../core/configs/HeroConfigs.ts';
import { HERO_CODEX_FIRST_GEM, HERO_CODEX_MILESTONES } from '../core/configs/CodexConfigs.ts';
import {
  DAILY_ACTIVITY_CHESTS,
  DAILY_TASK_CONFIGS,
  MONTHLY_30DAY_SIGNIN,
  MONTHLY_MAKEUP_GEM_COST,
  NEWBIE_7DAY_SIGNIN,
} from '../core/configs/DailyTaskConfigs.ts';
import { HERO_MASTER_CONFIGS } from '../core/configs/HeroMasterConfigs.ts';
import {
  DEFAULT_LORD_SKILLS_EQUIPPED,
  getLordSkillUpgradeCost,
  LORD_SKILL_MAP,
} from '../core/configs/LordSkillConfigs.ts';
import { LORE_BOND_CONFIGS, LORE_BOND_MAP } from '../core/configs/LoreBondConfigs.ts';
import { MONSTER_TEMPLATES } from '../core/configs/MonsterConfigs.ts';
import {
  getTownInstantGemCost,
  TOWN_AD_DAILY_LIMIT,
  TOWN_AD_SPEEDUP_SEC,
  TOWN_BUILDING_MAP,
  TOWN_FREE_FINISH_SEC,
  TOWN_SPEED_TOKEN_SEC,
} from '../core/configs/TownConfigs.ts';
import { evaluateCodexSummary } from '../core/meta/CodexSystem.ts';
import { evaluateDailyTaskSummary, evaluateSigninSummary } from '../core/meta/DailySystem.ts';
import { evaluateHeroMaster } from '../core/meta/HeroMasterSystem.ts';
import {
  buildMailSummary,
  createInitialMailSave,
  deliverMailToSave,
  grantMailAttachments,
  hasAttachments,
  sweepExpiredMails,
} from '../core/meta/MailSystem.ts';
import {
  buildActivityEntries,
  buildActivitySummary,
  claimActivityMilestone,
  claimActivityTask,
  claimAllActivity,
  recordActivityMetric,
  type ActivityActionResult,
  type ActivityEntry,
  type ActivitySummary,
} from '../core/meta/ActivitySystem.ts';
import {
  buildPassSummary,
  buyPassLevel,
  claimAllPass,
  claimPassReward,
  ensurePassToday,
  recordPassMetric,
  type PassActionResult,
  type PassSummary,
} from '../core/meta/BattlePassSystem.ts';
import { PASS_PRODUCT_ID } from '../core/configs/BattlePassConfigs.ts';
import {
  buildShopSummary,
  buyExchangeItem,
  canClaimAdGem,
  checkProductOrderable,
  claimFirstChargeBonus,
  claimMonthCardDaily,
  claimVipDaily,
  clearStageFails,
  createOrderRecord,
  deliverOrder,
  grantAdGem,
  recordStageDefeat,
  setOrderStatus,
  type ShopActionResult,
  type ShopSummary,
} from '../core/meta/ShopSystem.ts';
import { PRODUCT_MAP } from '../core/configs/ShopConfigs.ts';
import { showRewardedVideo } from '../core/AdService.ts';
import {
  autoCarryBest,
  buildBarracksSummary,
  clearCarry,
  clearStaleInBattle,
  consumeForBattle,
  setCarry,
  settleTroopsAfterBattle,
  trainTroops,
  type BarracksActionResult,
  type BarracksSummary,
} from '../core/meta/BarracksSystem.ts';
import {
  buildResearchSummary,
  getResearchBattleBonus,
  upgradeResearch,
  type ResearchActionResult,
  type ResearchSummary,
} from '../core/meta/ResearchSystem.ts';
import {
  buildSaveSummary,
  calcSaveHash,
  cloneSaveForCloud,
  decideSync,
  ensureCloudMeta,
} from '../core/meta/CloudSyncSystem.ts';
import {
  buildRankRewardMail,
  getRankReward,
  getRankWeekKey,
  RANK_BOARDS,
  shouldSubmitRank,
} from '../core/meta/RankSystem.ts';
import {
  buildMarketSummary,
  buyMarketSlot,
  refreshMarketShelf,
  type MarketActionResult,
  type MarketSummary,
} from '../core/meta/MarketSystem.ts';
import {
  createInitialTownSave,
  evaluateTownSummary,
  settleFinishedTownQueues,
} from '../core/meta/TownSystem.ts';
import { getNextNobilityConfig, getNobilityConfig } from '../core/configs/NobilityConfigs.ts';
import { getStageConfig, STAGE_CONFIGS } from '../core/configs/StageConfigs.ts';
import { evaluateLoreBonds, evaluateTeamBonds } from '../core/meta/BondSystem.ts';
import { computeBestLineup } from '../core/meta/FormationAdvisor.ts';
import {
  buyFactionShopItem,
  claimGachaLevelReward,
  claimGachaMilestone,
  ensureGachaSave,
  performGacha,
  performGachaV1,
  setGachaDestinyHero,
} from '../core/meta/GachaSystem.ts';
import {
  calcHeroAtk,
  calcHeroPower,
  calcIdleRewards,
  calcTeamPower,
  calcTotalWallBattleStats,
  calcWallStats,
  getHeroLevelUpCost,
  getHeroSynthSoulCost,
  getStarUpSoulCost,
  getTierBreakCost,
  getTierUnlockDesc,
  needsTierBreakthrough,
  previewBatchUpgrade,
} from '../core/meta/GrowthSystem.ts';
import type { BagCategory } from '../core/configs/ItemConfigs.ts';
import { getBagCategoryRedDots, getBagItems, useBagChest } from '../core/meta/BagSystem.ts';
import {
  calcFixedMinutesIdleRewards,
  FAST_IDLE_AD_DAILY_LIMIT,
  FAST_IDLE_GEM_COST,
  FAST_IDLE_GEM_DAILY_LIMIT,
  FAST_IDLE_MINUTES,
  previewIdleRewards,
  resolvePatrolEventChoice,
  rollPatrolEvent,
} from '../core/meta/IdleSystem.ts';
import type { PatrolEventConfig } from '../core/configs/IdleEventConfigs.ts';
import {
  advanceNewbieGuideStep,
  getCurrentNewbieGuideStep,
  isNewbieGuideFinished,
  skipNewbieGuide as skipNewbieGuideCore,
  syncNewbieGuideAutoHeal,
} from '../core/meta/NewbieGuideManager.ts';
import {
  calcPowerBreakdown,
  checkPreBattle as checkPreBattleCore,
  claimChapterChest as claimChapterChestCore,
  claimCurrentGuideTask,
  ensureStageSave,
  redeemGiftCode as redeemGiftCodeCore,
  REPEAT_FULL_CLEAR_DAILY_LIMIT,
  sweepStage as sweepStageCore,
} from '../core/meta/StageManager.ts';
import { SeededRng } from '../core/SeededRng.ts';
import { ResourceManager } from '../core/ResourceManager.ts';
import { TimeService } from '../core/TimeService.ts';
import type {
  CloudSaveEnvelope,
  CloudSaveSummary,
  CloudSyncResult,
  CodexSummary,
  DailyTaskSummary,
  GachaPullItem,
  HeroMasterSummary,
  HeroMasterTrack,
  HeroSaveState,
  ICloudSaveProvider,
  IMailProvider,
  IRankProvider,
  LordSkillId,
  LordSkillSaveData,
  LoreBondId,
  LoreBondSummary,
  MailItem,
  MailSummary,
  MonsterId,
  PlayerSaveData,
  RankBoardId,
  ResearchBattleBonus,
  ResearchId,
  TroopId,
  IPaymentProvider,
  SigninSummary,
  SkillPointTarget,
  TeamBondSummary,
  TownBuildingId,
  TownSummary,
} from '../core/types.ts';
import type { IRepository, LoadSaveResult } from './IRepository.ts';
import { LocalRepository } from './LocalRepository.ts';
import { createInitialSaveV2, migrateSave, syncLegacyToV2 } from './SaveMigrator.ts';

export type StoreListener = (data: PlayerSaveData) => void;
export type DailyResetListener = (newDayKey: number) => void;
export type LifecycleEvent = 'app_hide' | 'app_show' | 'time_rollback' | 'storage_full';
export type LifecycleListener = (event: LifecycleEvent) => void;

/** 保持向后兼容导出名，内部直接创建 V2 完整初始存档 */
export function createInitialSave(nowMs: number = TimeService.now()): PlayerSaveData {
  return createInitialSaveV2(nowMs);
}

export class PlayerStore {
  private repo: IRepository;
  private state: PlayerSaveData;
  private listeners = new Set<StoreListener>();
  private dailyResetListeners = new Set<DailyResetListener>();
  private lifecycleListeners = new Set<LifecycleListener>();

  public loadStatus: LoadSaveResult['status'] = 'ok';
  public timeRollbackDetected = false;
  public readonly resources: ResourceManager;
  private lastPatrolEventId?: string;
  /** 冲突态下缓存的云端存档，供「使用云端/本地」决议使用 */
  private pendingCloudRemote: CloudSaveEnvelope | null = null;
  /** M4-4.7：支付进行中标志，防止并发下单 */
  private purchasing = false;

  constructor(repo: IRepository = new LocalRepository()) {
    this.repo = repo;
    const nowMs = TimeService.now();
    this.state = createInitialSaveV2(nowMs);
    this.resources = new ResourceManager(
      () => this.state,
      (immediate) => this.persist(immediate),
    );
    this.initFromRepo(nowMs);
  }

  /** 判断某元宝确认弹窗今日是否已勾选「不再提示」 */
  shouldSkipConfirm(confirmKey: string): boolean {
    return Boolean(this.state.daily?.skipConfirmKeys?.includes(confirmKey));
  }

  /** 记录某确认弹窗今日不再提示（UTC+8 次日 00:00 自动清空） */
  markSkipConfirmToday(confirmKey: string): void {
    if (!this.state.daily) {
      this.state.daily = {
        dayKey: TimeService.getBeijingDayKey(),
        resetAt: TimeService.now(),
        adCounts: {},
        skipConfirmKeys: [],
      };
    }
    if (!this.state.daily.skipConfirmKeys.includes(confirmKey)) {
      this.state.daily.skipConfirmKeys.push(confirmKey);
      this.persist(false);
    }
  }

  private initFromRepo(nowMs: number): void {
    let loaded: PlayerSaveData | null = null;
    if (this.repo.loadWithMeta) {
      const res = this.repo.loadWithMeta(nowMs);
      this.loadStatus = res.status;
      loaded = res.data;
    } else {
      const raw = this.repo.load();
      if (raw) {
        try {
          loaded = migrateSave(raw, nowMs).save;
          this.loadStatus = 'ok';
        } catch {
          this.loadStatus = 'corrupted';
        }
      } else {
        this.loadStatus = 'empty';
      }
    }

    if (loaded) {
      this.state = loaded;
    } else {
      this.state = createInitialSaveV2(nowMs);
    }

    // 测试体验保障：若旧存档尚未拥有齐天大圣，自动赠送并放进 C 位方便直接预览抽帧效果
    if (!this.state.heroes['wukong']) {
      this.state.heroes['wukong'] = {
        id: 'wukong',
        level: 1,
        tier: 0,
        stars: 1,
        shards: 0,
        skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 },
        skillPointTarget: 'ult',
        isNew: false,
      };
      if (!this.state.team.includes('wukong')) {
        if (this.state.team.length >= 3) this.state.team[2] = 'wukong';
        else this.state.team.push('wukong');
      }
    }

    // M4-4.3：清理上次中途退出/杀进程残留的已投入守城兵（视为已损失）
    clearStaleInBattle(this.state);

    // 启动时做一次时间回退与跨天检测
    this.checkTimeAndDailyReset(nowMs);

    // 若非损坏态，落盘初始化状态
    if (this.loadStatus !== 'corrupted') {
      this.persist(true);
    }
  }

  /** 损坏兜底弹窗【重试读取】 */
  reloadFromRepo(nowMs: number = TimeService.now()): boolean {
    this.initFromRepo(nowMs);
    return this.loadStatus !== 'corrupted';
  }

  /** 损坏兜底弹窗【重置新档】 */
  resetToFreshSave(nowMs: number = TimeService.now()): void {
    this.repo.clear();
    this.state = createInitialSaveV2(nowMs);
    this.loadStatus = 'ok';
    this.timeRollbackDetected = false;
    this.persist(true);
  }

  get data(): PlayerSaveData {
    return this.state;
  }

  subscribe(fn: StoreListener): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  onDailyReset(fn: DailyResetListener): () => void {
    this.dailyResetListeners.add(fn);
    return () => this.dailyResetListeners.delete(fn);
  }

  onLifecycle(fn: LifecycleListener): () => void {
    this.lifecycleListeners.add(fn);
    return () => this.lifecycleListeners.delete(fn);
  }

  private emitLifecycle(evt: LifecycleEvent): void {
    this.lifecycleListeners.forEach((fn) => fn(evt));
  }

  /**
   * 写盘通道：
   * - immediate = true：抽卡、升星、通关、领挂机、切后台立即同步落盘 + 写备份；
   * - immediate = false：普通操作走 500ms 防抖合批落盘。
   */
  private persist(immediate: boolean = false): void {
    const nowMs = TimeService.now();
    syncLegacyToV2(this.state, nowMs);
    if (!this.timeRollbackDetected) {
      this.state.lastActiveAt = Math.max(this.state.lastActiveAt ?? 0, nowMs);
    }

    if (immediate) {
      if (this.repo.flushNow) {
        const ok = this.repo.flushNow(this.state);
        if (!ok) this.emitLifecycle('storage_full');
      } else {
        this.repo.save(this.state);
      }
    } else if (this.repo.scheduleSave) {
      this.repo.scheduleSave(this.state);
    } else {
      this.repo.save(this.state);
    }

    this.listeners.forEach((fn) => fn(this.state));
  }

  /** 供外部或切后台强制刷新落盘 */
  flush(): void {
    this.persist(true);
  }

  /** App 切入后台（wx.onHide / visibilitychange） */
  onAppHide(nowMs: number = TimeService.now()): void {
    if (!this.timeRollbackDetected) {
      this.state.lastActiveAt = Math.max(this.state.lastActiveAt ?? 0, nowMs);
    }
    this.persist(true);
    this.emitLifecycle('app_hide');
  }

  /** App 切回前台（wx.onShow / visibilitychange） */
  onAppShow(nowMs: number = TimeService.now()): { rollback: boolean; dailyReset: boolean } {
    const res = this.checkTimeAndDailyReset(nowMs);
    if (res.dailyReset) {
      this.persist(true);
    }
    this.emitLifecycle('app_show');
    return res;
  }

  /** 统一时间回退与 UTC+8 北京时间 00:00 跨天重置检测 */
  checkTimeAndDailyReset(nowMs: number = TimeService.now()): { rollback: boolean; dailyReset: boolean } {
    const lastActive = this.state.lastActiveAt ?? 0;
    if (TimeService.isTimeRollback(nowMs, lastActive)) {
      this.timeRollbackDetected = true;
      this.emitLifecycle('time_rollback');
      return { rollback: true, dailyReset: false };
    }

    this.timeRollbackDetected = false;
    this.state.lastActiveAt = Math.max(lastActive, nowMs);

    const todayKey = TimeService.getBeijingDayKey(nowMs);
    if (!this.state.daily) {
      this.state.daily = { dayKey: todayKey, resetAt: nowMs, adCounts: {}, skipConfirmKeys: [] };
      return { rollback: false, dailyReset: false };
    }

    if (todayKey > this.state.daily.dayKey) {
      this.state.daily.dayKey = todayKey;
      this.state.daily.resetAt = nowMs;
      this.state.daily.adCounts = {};
      this.state.daily.skipConfirmKeys = [];
      this.state.daily.taskProgress = { login: 1 };
      this.state.daily.taskClaimed = [];
      this.state.daily.activity = 0;
      this.state.daily.chestClaimed = [];

      if (!this.state.signin) {
        this.state.signin = {
          loginDays: 1,
          lastLoginDayKey: todayKey,
          newbieClaimed: [],
          monthlyCycleCount: 0,
          monthlySignedDays: 0,
          monthlyLastSignDayKey: 0,
        };
      } else if (todayKey > this.state.signin.lastLoginDayKey) {
        this.state.signin.loginDays += 1;
        this.state.signin.lastLoginDayKey = todayKey;
      }

      if (this.state.idle) {
        this.state.idle.fastAdUsedToday = 0;
        this.state.idle.fastGemUsedToday = 0;
      }
      if (this.state.stage) {
        this.state.stage.sweepUsedToday = 0;
        this.state.stage.repeatClearToday = 0;
      }
      if (this.state.resources) {
        // 每日免费补足至 3 张扫荡令（不覆盖超出的囤积量）
        this.state.resources.sweep_token = Math.max(3, this.state.resources.sweep_token ?? 0);
      }

      this.dailyResetListeners.forEach((fn) => fn(todayKey));
      return { rollback: false, dailyReset: true };
    }

    return { rollback: false, dailyReset: false };
  }

  getTeamBonds(): TeamBondSummary {
    return evaluateTeamBonds(this.state.team);
  }

  getLoreBondSummary(teamIds?: string[]): LoreBondSummary {
    return evaluateLoreBonds(
      teamIds ?? this.state.team,
      this.state.heroes,
      this.state.loreCollectionClaimed ?? {},
    );
  }

  getCodexSummary(): CodexSummary {
    return evaluateCodexSummary(this.state);
  }

  getHeroMasterSummary(): HeroMasterSummary {
    return evaluateHeroMaster(this.state);
  }

  getTeamPower(): number {
    const codex = this.getCodexSummary();
    const master = this.getHeroMasterSummary();
    const mansionLv = Math.max(1, this.state.town?.levels?.mansion ?? 1);
    const mansionWallPct = (mansionLv - 1) * 0.02;
    return calcTeamPower(
      this.state,
      this.getTeamBonds(),
      this.getLoreBondSummary(),
      codex.factionAtkPct + master.totalAtkPct,
      codex.factionWallHpPct + master.totalWallHpPct + mansionWallPct,
    );
  }

  getTeamHeroSaves(): HeroSaveState[] {
    return this.state.team
      .map((id) => this.state.heroes[id])
      .filter((x): x is HeroSaveState => Boolean(x));
  }

  getNobilityLevel(): number {
    return Math.max(1, this.state.wall?.nobilityLv ?? 1);
  }

  getNobilityConfig() {
    return getNobilityConfig(this.getNobilityLevel());
  }

  getNextNobilityConfig() {
    return getNextNobilityConfig(this.getNobilityLevel());
  }

  getWallStats() {
    const lore = this.getLoreBondSummary();
    const codex = this.getCodexSummary();
    const master = this.getHeroMasterSummary();
    const mansionLv = Math.max(1, this.state.town?.levels?.mansion ?? 1);
    const mansionWallPct = (mansionLv - 1) * 0.02;
    return calcTotalWallBattleStats(
      this.state.wallLevel,
      this.getNobilityLevel(),
      this.getTeamHeroSaves(),
      lore.collectionWallHpPct + codex.factionWallHpPct + master.totalWallHpPct + mansionWallPct,
    );
  }

  private ensureCodexSave() {
    if (!this.state.codex) {
      this.state.codex = { heroClaimed: [], milestoneClaimed: [], enemyClaimed: [] };
    }
    return this.state.codex;
  }

  /** M3-3.2：领取单个英雄首次获得图鉴礼 */
  claimHeroCodexReward(heroId: string): { ok: boolean; message: string; rewardGem: number } {
    const cfg = HERO_MAP[heroId];
    if (!cfg || !this.state.heroes[heroId]) {
      return { ok: false, message: '尚未拥有该英雄', rewardGem: 0 };
    }
    const codex = this.ensureCodexSave();
    if (codex.heroClaimed.includes(heroId)) {
      return { ok: false, message: '该英雄图鉴奖励已领取', rewardGem: 0 };
    }
    const rewardGem = HERO_CODEX_FIRST_GEM[cfg.rarity];
    codex.heroClaimed.push(heroId);
    this.resources.add({ gem: rewardGem }, `codex_hero_${heroId}`, true);
    this.persist(true);
    return { ok: true, message: `点亮【${cfg.name}】图鉴！获得元宝 ×${rewardGem}`, rewardGem };
  }

  /** M3-3.2：领取英雄收集里程碑（4/8/12/16） */
  claimCodexMilestone(count: number): { ok: boolean; message: string; rewards?: Record<string, number> } {
    const cfg = HERO_CODEX_MILESTONES.find((m) => m.count === count);
    if (!cfg) return { ok: false, message: '里程碑档位不存在' };
    const ownedCount = Object.keys(this.state.heroes).length;
    if (ownedCount < count) return { ok: false, message: `需拥有 ${count} 名英雄才可领取` };
    const codex = this.ensureCodexSave();
    if (codex.milestoneClaimed.includes(count)) {
      return { ok: false, message: '该收集里程碑已领取' };
    }
    codex.milestoneClaimed.push(count);
    this.resources.add(cfg.rewards, `codex_milestone_${count}`, true);
    this.persist(true);
    return { ok: true, message: `达成 ${count} 名英雄收集！获得 ${cfg.desc}`, rewards: cfg.rewards };
  }

  /** M3-3.2：领取敌怪首次遭遇图鉴礼 */
  claimEnemyCodexReward(monsterId: MonsterId): { ok: boolean; message: string; rewardGem: number; rewardCoin: number } {
    const tpl = MONSTER_TEMPLATES[monsterId];
    if (!tpl) return { ok: false, message: '怪物不存在', rewardGem: 0, rewardCoin: 0 };
    const summary = this.getCodexSummary();
    if (tpl.unlockChapter > summary.maxReachChapter) {
      return { ok: false, message: `需到达第 ${tpl.unlockChapter} 章解锁该敌怪`, rewardGem: 0, rewardCoin: 0 };
    }
    const codex = this.ensureCodexSave();
    if (codex.enemyClaimed.includes(monsterId)) {
      return { ok: false, message: '该敌怪图鉴奖励已领取', rewardGem: 0, rewardCoin: 0 };
    }
    const isBossOrElite = tpl.archetype === 'A8';
    const rewardGem = isBossOrElite ? 20 : 10;
    const rewardCoin = isBossOrElite ? 500 : 200;
    codex.enemyClaimed.push(monsterId);
    this.resources.add({ gem: rewardGem, coin: rewardCoin }, `codex_enemy_${monsterId}`, true);
    this.persist(true);
    return { ok: true, message: `收录【${tpl.name}】情报！元宝+${rewardGem} 铜钱+${rewardCoin}`, rewardGem, rewardCoin };
  }

  /** M3-3.2：一键领取全部可领图鉴奖励（英雄首获 + 里程碑 + 敌怪首遇） */
  claimAllCodexRewards(): { ok: boolean; message: string; totalGem: number; totalCoin: number } {
    const summary = this.getCodexSummary();
    if (summary.totalClaimableCount <= 0) {
      return { ok: false, message: '暂无可领取的图鉴奖励', totalGem: 0, totalCoin: 0 };
    }
    const codex = this.ensureCodexSave();
    const added: Record<string, number> = {};
    const mergeAdd = (map: Record<string, number>) => {
      for (const [k, v] of Object.entries(map)) {
        if (v > 0) added[k] = (added[k] ?? 0) + v;
      }
    };

    for (const hid of summary.claimableHeroes) {
      const cfg = HERO_MAP[hid];
      if (cfg && !codex.heroClaimed.includes(hid)) {
        codex.heroClaimed.push(hid);
        mergeAdd({ gem: HERO_CODEX_FIRST_GEM[cfg.rarity] });
      }
    }
    for (const cnt of summary.claimableMilestones) {
      const m = HERO_CODEX_MILESTONES.find((x) => x.count === cnt);
      if (m && !codex.milestoneClaimed.includes(cnt)) {
        codex.milestoneClaimed.push(cnt);
        mergeAdd(m.rewards);
      }
    }
    for (const mid of summary.claimableEnemies) {
      const tpl = MONSTER_TEMPLATES[mid];
      if (tpl && !codex.enemyClaimed.includes(mid)) {
        codex.enemyClaimed.push(mid);
        const isBoss = tpl.archetype === 'A8';
        mergeAdd({ gem: isBoss ? 20 : 10, coin: isBoss ? 500 : 200 });
      }
    }

    this.resources.add(added, 'codex_claim_all', true);
    this.persist(true);
    return {
      ok: true,
      message: `一键领取图鉴奖励成功！获得元宝 ×${added.gem ?? 0}${added.recruit_token ? ` · 招贤令 ×${added.recruit_token}` : ''}`,
      totalGem: added.gem ?? 0,
      totalCoin: added.coin ?? 0,
    };
  }

  /** M3-3.3：领取单条门客大师线所有已达标未领里程碑 */
  claimHeroMasterTrack(track: HeroMasterTrack): { ok: boolean; message: string; rewards?: Record<string, number> } {
    const summary = this.getHeroMasterSummary();
    const ts = summary.tracks[track];
    if (!ts || ts.claimableStages.length === 0) {
      return { ok: false, message: '该路线暂无可领取的里程碑奖励' };
    }
    if (!this.state.heroMasterClaimed) {
      this.state.heroMasterClaimed = { level: 0, stars: 0, tier: 0 };
    }
    const added: Record<string, number> = {};
    for (const st of ts.claimableStages) {
      const cfg = HERO_MASTER_CONFIGS[track].find((c) => c.stage === st);
      if (cfg) {
        for (const [k, v] of Object.entries(cfg.rewards)) {
          if (v > 0) added[k] = (added[k] ?? 0) + v;
        }
      }
    }
    this.state.heroMasterClaimed[track] = ts.achievedStage;
    this.resources.add(added, `hero_master_${track}`, true);
    this.persist(true);
    return {
      ok: true,
      message: `【${ts.label}】已领至第 ${ts.achievedStage} 阶！元宝 +${added.gem ?? 0}`,
      rewards: added,
    };
  }

  /** M3-3.3：一键领取三线全部已达标门客大师奖励 */
  claimAllHeroMasterRewards(): { ok: boolean; message: string; totalGem: number } {
    const summary = this.getHeroMasterSummary();
    if (summary.totalClaimableStages <= 0) {
      return { ok: false, message: '暂无可领取的门客大师奖励', totalGem: 0 };
    }
    if (!this.state.heroMasterClaimed) {
      this.state.heroMasterClaimed = { level: 0, stars: 0, tier: 0 };
    }
    const added: Record<string, number> = {};
    for (const track of ['level', 'stars', 'tier'] as HeroMasterTrack[]) {
      const ts = summary.tracks[track];
      for (const st of ts.claimableStages) {
        const cfg = HERO_MASTER_CONFIGS[track].find((c) => c.stage === st);
        if (cfg) {
          for (const [k, v] of Object.entries(cfg.rewards)) {
            if (v > 0) added[k] = (added[k] ?? 0) + v;
          }
        }
      }
      if (ts.achievedStage > ts.claimedStage) {
        this.state.heroMasterClaimed[track] = ts.achievedStage;
      }
    }
    this.resources.add(added, 'hero_master_claim_all', true);
    this.persist(true);
    return {
      ok: true,
      message: `一键领取门客大师奖励成功！元宝 +${added.gem ?? 0}`,
      totalGem: added.gem ?? 0,
    };
  }

  /** M3-3.5：读取主公技配置与等级 */
  getLordSkills(): LordSkillSaveData {
    if (!this.state.lordSkills) {
      this.state.lordSkills = {
        equipped: [...DEFAULT_LORD_SKILLS_EQUIPPED],
        levels: { drum: 1, focus_boost: 1, iron_wall: 1, thunder: 1, soul_banner: 1 },
      };
    }
    return this.state.lordSkills;
  }

  /** M3-3.5：升级主公技（消耗铜钱，Lv.1~10） */
  upgradeLordSkill(skillId: LordSkillId): { ok: boolean; message: string; newLevel?: number } {
    const cfg = LORD_SKILL_MAP[skillId];
    if (!cfg) return { ok: false, message: '主公技不存在' };
    const ls = this.getLordSkills();
    const curLv = Math.max(1, ls.levels[skillId] ?? 1);
    if (curLv >= cfg.maxLevel) {
      return { ok: false, message: `【${cfg.name}】已达满级 Lv.${cfg.maxLevel}` };
    }
    const cost = getLordSkillUpgradeCost(curLv);
    if (!this.resources.spend({ coin: cost }, `lord_skill_up_${skillId}`, true).ok) {
      return { ok: false, message: `铜钱不足（需要 ${cost}）` };
    }
    ls.levels[skillId] = curLv + 1;
    this.recordDailyMetric('wall_or_lord', 1);
    this.persist(true);
    return { ok: true, message: `【${cfg.name}】升至 Lv.${curLv + 1}！`, newLevel: curLv + 1 };
  }

  /** M3-3.5：装配主公技（最多 3 槽，已满则替换第 3 槽） */
  equipLordSkill(skillId: LordSkillId): { ok: boolean; message: string } {
    const cfg = LORD_SKILL_MAP[skillId];
    if (!cfg) return { ok: false, message: '主公技不存在' };
    const ls = this.getLordSkills();
    if (ls.equipped.includes(skillId)) {
      return { ok: false, message: `【${cfg.name}】已在出战槽位中` };
    }
    if (ls.equipped.length < 3) {
      ls.equipped.push(skillId);
    } else {
      ls.equipped[2] = skillId;
    }
    this.persist(true);
    return { ok: true, message: `已装配主公技【${cfg.name}】` };
  }

  /** M3-3.5：卸下主公技（至少保留 1 个） */
  unequipLordSkill(skillId: LordSkillId): { ok: boolean; message: string } {
    const ls = this.getLordSkills();
    const idx = ls.equipped.indexOf(skillId);
    if (idx < 0) return { ok: false, message: '该主公技未装配' };
    if (ls.equipped.length <= 1) {
      return { ok: false, message: '至少需保留 1 个主公技在战场上' };
    }
    ls.equipped.splice(idx, 1);
    this.persist(true);
    return { ok: true, message: `已卸下【${LORD_SKILL_MAP[skillId]?.name ?? skillId}】` };
  }

  // ==================== M4-4.1 城镇框架（9建筑/队列/加速/收取） ====================

  private ensureTownSave(nowMs: number = TimeService.now()) {
    if (!this.state.town) {
      this.state.town = createInitialTownSave(nowMs);
    }
    return this.state.town;
  }

  /** 获取城镇总览（自动结算已到期建造队列） */
  getTownSummary(nowMs: number = TimeService.now()): TownSummary {
    const town = this.ensureTownSave(nowMs);
    const finished = settleFinishedTownQueues(town, nowMs);
    if (finished.length > 0) {
      this.persist(true);
    }
    return evaluateTownSummary(this.state, nowMs);
  }

  /** 收取单个资源建筑气泡 */
  collectTownBuilding(
    buildingId: TownBuildingId,
    nowMs: number = TimeService.now(),
  ): { ok: boolean; message: string; added?: Record<string, number> } {
    const summary = this.getTownSummary(nowMs);
    const b = summary.buildings.find((x) => x.id === buildingId);
    if (!b || b.category !== 'resource' || !b.produceResource) {
      return { ok: false, message: '该建筑不产出资源' };
    }
    if (b.pendingAmount <= 0) {
      return { ok: false, message: '暂无可收取的资源' };
    }
    const town = this.ensureTownSave(nowMs);
    town.lastCollectAt[buildingId] = nowMs;
    const added = { [b.produceResource]: b.pendingAmount };
    this.resources.add(added, `town_collect_${buildingId}`, true);
    this.recordDailyMetric('collect_resource', 1);
    this.persist(true);
    return { ok: true, message: `收取【${b.name}】+${b.pendingAmount}`, added };
  }

  /** 一键收取全部资源建筑 */
  collectAllTownResources(nowMs: number = TimeService.now()): {
    ok: boolean;
    message: string;
    added: Record<string, number>;
  } {
    const summary = this.getTownSummary(nowMs);
    if (!summary.hasPendingResources) {
      return { ok: false, message: '暂无可收取的资源', added: {} };
    }
    const town = this.ensureTownSave(nowMs);
    const added: Record<string, number> = {};
    for (const b of summary.buildings) {
      if (b.category === 'resource' && b.produceResource && b.pendingAmount > 0) {
        town.lastCollectAt[b.id] = nowMs;
        added[b.produceResource] = (added[b.produceResource] ?? 0) + b.pendingAmount;
      }
    }
    this.resources.add(added, 'town_collect_all', true);
    this.recordDailyMetric('collect_resource', 1);
    this.persist(true);
    return { ok: true, message: '一键收取城镇资源成功！', added };
  }

  /** 发起建筑升级（扣费并加入建造队列） */
  startTownUpgrade(
    buildingId: TownBuildingId,
    nowMs: number = TimeService.now(),
  ): { ok: boolean; message: string } {
    const summary = this.getTownSummary(nowMs);
    const b = summary.buildings.find((x) => x.id === buildingId);
    if (!b) return { ok: false, message: '建筑不存在' };
    if (!b.canUpgrade) {
      return { ok: false, message: b.blockReason ?? '暂不可升级' };
    }
    const costMap: Record<string, number> = {};
    if (b.upgradeCost.coin > 0) costMap.coin = b.upgradeCost.coin;
    if (b.upgradeCost.wood > 0) costMap.wood = b.upgradeCost.wood;
    if (b.upgradeCost.iron > 0) costMap.iron = b.upgradeCost.iron;

    const spendRes = this.resources.spend(costMap, `town_upgrade_${buildingId}`, true);
    if (!spendRes.ok) {
      return {
        ok: false,
        message: `资源不足（需 铜钱${b.upgradeCost.coin}${b.upgradeCost.wood ? ` 木材${b.upgradeCost.wood}` : ''}${b.upgradeCost.iron ? ` 玄铁${b.upgradeCost.iron}` : ''}）`,
      };
    }

    const town = this.ensureTownSave(nowMs);
    town.queues.push({
      buildingId,
      targetLevel: b.level + 1,
      startAtMs: nowMs,
      endAtMs: nowMs + b.upgradeDurationSec * 1000,
    });
    this.persist(true);
    return { ok: true, message: `【${b.name}】开始扩建至 Lv.${b.level + 1}！` };
  }

  /** 加速建造队列（free: ≤10s免费秒完 / token: 加速令-5分 / ad: 广告-15分 / gem: 元宝秒完） */
  speedUpTownQueue(
    buildingId: TownBuildingId,
    mode: 'free' | 'token' | 'ad' | 'gem',
    nowMs: number = TimeService.now(),
  ): { ok: boolean; message: string; finished?: boolean } {
    const town = this.ensureTownSave(nowMs);
    settleFinishedTownQueues(town, nowMs);
    const q = town.queues.find((x) => x.buildingId === buildingId);
    if (!q) {
      return { ok: false, message: '该建筑未在建造队列中' };
    }
    const remainSec = Math.max(0, Math.ceil((q.endAtMs - nowMs) / 1000));
    const cfg = TOWN_BUILDING_MAP[buildingId];

    if (mode === 'free') {
      if (remainSec > TOWN_FREE_FINISH_SEC) {
        return { ok: false, message: `剩余 ${remainSec} 秒，需 ≤${TOWN_FREE_FINISH_SEC} 秒才可免费完成` };
      }
      q.endAtMs = nowMs;
    } else if (mode === 'token') {
      if (!this.resources.spend({ speed_token: 1 }, 'town_speedup_token', true).ok) {
        return { ok: false, message: '加速令不足' };
      }
      q.endAtMs = Math.max(nowMs, q.endAtMs - TOWN_SPEED_TOKEN_SEC * 1000);
    } else if (mode === 'ad') {
      const daily = this.ensureDailyData();
      const used = daily.adCounts.town_speedup ?? 0;
      if (used >= TOWN_AD_DAILY_LIMIT) {
        return { ok: false, message: `今日广告加速次数已用完 (${TOWN_AD_DAILY_LIMIT}/${TOWN_AD_DAILY_LIMIT})` };
      }
      daily.adCounts.town_speedup = used + 1;
      q.endAtMs = Math.max(nowMs, q.endAtMs - TOWN_AD_SPEEDUP_SEC * 1000);
      this.recordDailyMetric('share_or_ad', 1);
    } else if (mode === 'gem') {
      const gemCost = getTownInstantGemCost(remainSec);
      if (gemCost > 0 && !this.resources.spend({ gem: gemCost }, 'town_speedup_gem', true).ok) {
        return { ok: false, message: `元宝不足（需要 ${gemCost}）` };
      }
      q.endAtMs = nowMs;
    }

    const finishedList = settleFinishedTownQueues(town, nowMs);
    this.persist(true);
    const isDone = finishedList.includes(buildingId);
    return {
      ok: true,
      finished: isDone,
      message: isDone ? `【${cfg?.name ?? buildingId}】已竣工升至 Lv.${q.targetLevel}！` : `【${cfg?.name ?? buildingId}】建造时间已缩减！`,
    };
  }

  /** M3-3.1：领取单套典故永久收藏里程碑元宝奖励 */
  claimLoreCollectionReward(loreId: LoreBondId): { ok: boolean; message: string; rewardGem: number } {
    const cfg = LORE_BOND_MAP[loreId];
    if (!cfg) return { ok: false, message: '典故配置不存在', rewardGem: 0 };
    const summary = this.getLoreBondSummary();
    const col = summary.collections.find((c) => c.id === loreId);
    if (!col || col.achievedTier <= col.claimedTier || col.claimableGem <= 0) {
      return { ok: false, message: '暂无可领取的典故收藏奖励', rewardGem: 0 };
    }
    if (!this.state.loreCollectionClaimed) this.state.loreCollectionClaimed = {};
    this.state.loreCollectionClaimed[loreId] = col.achievedTier;
    const rewardGem = col.claimableGem;
    this.resources.add({ gem: rewardGem }, `lore_collection_${loreId}`, true);
    this.persist(true);
    return {
      ok: true,
      message: `【${cfg.name}】收藏激活！获得元宝 ×${rewardGem}`,
      rewardGem,
    };
  }

  /** M3-3.1：一键领取全部已达标典故收藏元宝奖励 */
  claimAllLoreCollectionRewards(): { ok: boolean; message: string; totalGem: number } {
    const summary = this.getLoreBondSummary();
    let totalGem = 0;
    if (!this.state.loreCollectionClaimed) this.state.loreCollectionClaimed = {};
    for (const col of summary.collections) {
      if (col.achievedTier > col.claimedTier && col.claimableGem > 0) {
        this.state.loreCollectionClaimed[col.id] = col.achievedTier;
        totalGem += col.claimableGem;
      }
    }
    if (totalGem <= 0) {
      return { ok: false, message: '暂无可领取的典故收藏奖励', totalGem: 0 };
    }
    this.resources.add({ gem: totalGem }, 'lore_collection_claim_all', true);
    this.persist(true);
    return {
      ok: true,
      message: `一键领取典故收藏奖励成功！获得元宝 ×${totalGem}`,
      totalGem,
    };
  }

  selectStage(stageId: number): void {
    const maxAllowed = Math.min(STAGE_CONFIGS.length, this.state.maxClearedStage + 1);
    this.state.currentStage = Math.max(1, Math.min(maxAllowed, stageId));
    this.persist(false);
  }

  /** 抽卡（旧版兼容入口，同步立即落盘） */
  pullGacha(count: 1 | 10, rng?: SeededRng): { ok: boolean; reason?: string; items: GachaPullItem[] } {
    const res = performGacha(this.state, count, rng ?? new SeededRng());
    if (res.ok) {
      this.recordDailyMetric('gacha_pull', 1);
      this.persist(true);
    }
    return res;
  }

  /** V1 招贤抽卡（4 阵营池/高级池/新手池，原子扣费转化 + 立即 flush 防切后台丢卡） */
  pullGachaV1(poolId: GachaPoolId, count: 1 | 10, rng?: SeededRng, nowMs: number = TimeService.now()) {
    const res = performGachaV1(this.state, this.resources, poolId, count, rng ?? new SeededRng(), nowMs);
    if (res.ok) {
      this.recordDailyMetric('gacha_pull', 1);
      this.persist(true);
    }
    return res;
  }

  setGachaDestiny(poolId: GachaPoolId, heroId: string) {
    const res = setGachaDestinyHero(this.state, poolId, heroId);
    if (res.ok) this.persist(true);
    return res;
  }

  setGachaSkipAnim(skip: boolean): void {
    const g = ensureGachaSave(this.state);
    if (g.skipAnim === skip) return;
    g.skipAnim = skip;
    this.persist(false);
  }

  claimGachaMilestone(pulls: number) {
    const res = claimGachaMilestone(this.state, this.resources, pulls);
    if (res.ok) this.persist(true);
    return res;
  }

  claimGachaLevelReward(level: number) {
    const res = claimGachaLevelReward(this.state, this.resources, level);
    if (res.ok) this.persist(true);
    return res;
  }

  buyFactionShopItem(itemId: string, nowMs: number = TimeService.now()) {
    const res = buyFactionShopItem(this.state, this.resources, itemId, nowMs);
    if (res.ok) this.persist(true);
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
      this.persist(false);
      return { ok: true, message: `已下阵 ${HERO_MAP[heroId]?.name ?? heroId}` };
    }
    if (this.state.team.length >= 5) {
      return { ok: false, message: '阵容已满 5 人，请先下阵一名英雄' };
    }
    this.state.team.push(heroId);
    this.persist(false);
    return { ok: true, message: `已上阵 ${HERO_MAP[heroId]?.name ?? heroId}` };
  }

  /** 确保 3 套预设方案数据结构存在 */
  private ensureLineupPresets(): void {
    if (!this.state.lineups) {
      this.state.lineups = {
        current: 0,
        presets: [
          { name: '方案一', heroIds: [...this.state.team] },
          { name: '方案二', heroIds: [...this.state.team] },
          { name: '方案三', heroIds: [...this.state.team] },
        ],
      };
    }
    while (this.state.lineups.presets.length < 3) {
      const idx = this.state.lineups.presets.length;
      this.state.lineups.presets.push({ name: `方案${['一', '二', '三'][idx] ?? idx + 1}`, heroIds: [] });
    }
  }

  getCurrentPresetIndex(): number {
    this.ensureLineupPresets();
    return this.state.lineups!.current;
  }

  getLineupPresets(): Array<{ name: string; heroIds: string[]; unlocked: boolean }> {
    this.ensureLineupPresets();
    const unlockedBC = (this.state.maxClearedStage ?? 0) >= 3;
    return this.state.lineups!.presets.map((p, idx) => ({
      name: p.name,
      heroIds: [...p.heroIds],
      unlocked: idx === 0 || unlockedBC,
    }));
  }

  /** 切换预设方案 A(0) / B(1) / C(2)，B/C 需通关 1-3 解锁 */
  switchPreset(index: number): { ok: boolean; message: string } {
    this.ensureLineupPresets();
    if (index < 0 || index >= 3) return { ok: false, message: '无效的布阵方案' };
    if (index > 0 && (this.state.maxClearedStage ?? 0) < 3) {
      return { ok: false, message: '通关 1-3 后解锁更多布阵方案' };
    }
    const lineups = this.state.lineups!;
    // 先保存当前方案
    lineups.presets[lineups.current].heroIds = [...this.state.team];
    lineups.current = index;
    const nextHeroIds = lineups.presets[index].heroIds.filter((id) => Boolean(this.state.heroes[id]));
    this.state.team = nextHeroIds.length > 0 ? [...nextHeroIds] : [...this.state.team];
    lineups.presets[index].heroIds = [...this.state.team];
    this.persist(false);
    return { ok: true, message: `已切换至【${lineups.presets[index].name}】` };
  }

  /** 重命名预设方案（限 1~4 字） */
  renamePreset(index: number, rawName: string): { ok: boolean; message: string } {
    this.ensureLineupPresets();
    if (index < 0 || index >= 3) return { ok: false, message: '无效方案' };
    const name = rawName.trim();
    if (name.length < 1 || name.length > 4) {
      return { ok: false, message: '方案名称需为 1~4 个字' };
    }
    this.state.lineups!.presets[index].name = name;
    this.persist(false);
    return { ok: true, message: `方案已更名为【${name}】` };
  }

  /** 直接设置当前方案槽位（严格去重、校验已拥有、最多 5 人） */
  setLineupSlots(heroIds: string[]): { ok: boolean; message: string } {
    this.ensureLineupPresets();
    const dedup: string[] = [];
    const seen = new Set<string>();
    for (const id of heroIds) {
      if (!id || seen.has(id) || !this.state.heroes[id]) continue;
      seen.add(id);
      dedup.push(id);
      if (dedup.length >= 5) break;
    }
    if (dedup.length === 0) {
      return { ok: false, message: '至少上阵 1 名门客' };
    }
    this.state.team = dedup;
    this.state.lineups!.presets[this.state.lineups!.current].heroIds = [...dedup];
    this.persist(false);
    return { ok: true, message: '布阵已保存' };
  }

  /** 拖拽互换两个槽位的英雄位置（支持拖到空槽移动） */
  swapLineupSlots(idxA: number, idxB: number): boolean {
    if (idxA === idxB || idxA < 0 || idxB < 0 || idxA >= 5 || idxB >= 5) return false;
    const slots: string[] = [0, 1, 2, 3, 4].map((i) => this.state.team[i] ?? '');
    if (!slots[idxA] && !slots[idxB]) return false;
    const tmp = slots[idxA];
    slots[idxA] = slots[idxB];
    slots[idxB] = tmp;
    const compacted = slots.filter(Boolean);
    if (compacted.length === 0) return false;
    this.state.team = compacted;
    this.ensureLineupPresets();
    this.state.lineups!.presets[this.state.lineups!.current].heroIds = [...compacted];
    this.persist(false);
    return true;
  }

  /** 一键推荐最强 5 人编队（升级为 V1 组合评分 + 羁绊 + 定位覆盖 + 射程居中排位） */
  autoFillBestTeam(): void {
    const best = computeBestLineup(this.state);
    if (best.length > 0) {
      this.state.team = best;
      this.ensureLineupPresets();
      this.state.lineups!.presets[this.state.lineups!.current].heroIds = [...best];
      this.persist(false);
    }
  }

  /** 英雄升级或进阶突破（V1 原子扣费：铜钱+粮草 / 铜钱+将符） */
  upgradeHero(heroId: string): {
    ok: boolean;
    message: string;
    action?: 'level' | 'tier';
    missingId?: string;
    currentAmount?: number;
    requiredAmount?: number;
    tierUnlockNote?: string | null;
  } {
    const hs = this.state.heroes[heroId];
    if (!hs) return { ok: false, message: '未拥有该英雄' };

    if (needsTierBreakthrough(hs)) {
      const cost = getTierBreakCost(hs.tier);
      const spend = this.resources.spend(
        { coin: cost.coin, tier_token: cost.tierToken },
        `hero_tier_${heroId}`,
        true,
      );
      if (!spend.ok) {
        return {
          ok: false,
          action: 'tier',
          message: `进阶需要 ${cost.coin} 铜钱与 ${cost.tierToken} 将符`,
          missingId: spend.missingId,
          currentAmount: spend.currentAmount,
          requiredAmount: spend.requiredAmount,
        };
      }
      hs.tier += 1;
      const tierUnlockNote = getTierUnlockDesc(hs.tier);
      this.recordDailyMetric('tier_or_star', 1);
      this.persist(true);
      return {
        ok: true,
        action: 'tier',
        tierUnlockNote,
        message: `进阶成功！当前 +${hs.tier} 阶`,
      };
    }

    const cost = getHeroLevelUpCost(hs.level);
    const spend = this.resources.spend(
      { coin: cost.coin, food: cost.food },
      `hero_lv_${heroId}`,
      false,
    );
    if (!spend.ok) {
      return {
        ok: false,
        action: 'level',
        message: `升级需要 ${cost.coin} 铜钱与 ${cost.food} 粮草`,
        missingId: spend.missingId,
        currentAmount: spend.currentAmount,
        requiredAmount: spend.requiredAmount,
      };
    }
    hs.level += 1;
    this.recordDailyMetric('hero_upgrade', 1);
    this.persist(false);
    return { ok: true, action: 'level', message: `升级至 Lv.${hs.level}` };
  }

  /** 未拥有英雄魂合成（R=20 / SR=40 / SSR=80 本体魂，关键操作立即落盘） */
  synthesizeHero(heroId: string): {
    ok: boolean;
    message: string;
    missingId?: string;
    currentAmount?: number;
    requiredAmount?: number;
  } {
    const cfg = HERO_MAP[heroId];
    if (!cfg) return { ok: false, message: '未知英雄' };
    if (this.state.heroes[heroId]) return { ok: false, message: '已拥有该英雄' };

    const need = getHeroSynthSoulCost(cfg.rarity);
    const soulKey = `soul_${heroId}`;
    const spend = this.resources.spend({ [soulKey]: need }, `hero_synth_${heroId}`, true);
    if (!spend.ok) {
      return {
        ok: false,
        message: `${cfg.name}魂不足（${spend.currentAmount ?? 0}/${need}）`,
        missingId: soulKey,
        currentAmount: spend.currentAmount,
        requiredAmount: need,
      };
    }

    this.state.heroes[heroId] = {
      id: heroId,
      level: 1,
      tier: 0,
      stars: 1,
      shards: this.resources.get(soulKey),
      skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 },
      skillPointTarget: 'ult',
      isNew: true,
    };
    this.persist(true);
    return { ok: true, message: `合成成功！获得新门客【${cfg.name}】` };
  }

  /** 持久化门客页视图模式（列表 / 网格） */
  setHeroViewMode(mode: 'list' | 'grid'): void {
    if (!this.state.settings) return;
    if (this.state.settings.heroViewMode === mode) return;
    this.state.settings.heroViewMode = mode;
    this.persist(false);
  }

  /** 消除新英雄「新」红点 */
  markHeroSeen(heroId: string): void {
    const hs = this.state.heroes[heroId];
    if (hs && hs.isNew) {
      hs.isNew = false;
      this.persist(false);
    }
  }

  /** 一键升级至当前阶位上限或资源耗尽（V1 UPG-05） */
  batchUpgradeHero(heroId: string): {
    ok: boolean;
    message: string;
    levelsGained: number;
    toLv: number;
    totalCoin: number;
    totalFood: number;
  } {
    const hs = this.state.heroes[heroId];
    if (!hs) return { ok: false, message: '未拥有该英雄', levelsGained: 0, toLv: 0, totalCoin: 0, totalFood: 0 };
    const plan = previewBatchUpgrade(hs, this.resources.get('coin'), this.resources.get('food'));
    if (plan.levelsGained <= 0) {
      return {
        ok: false,
        message: needsTierBreakthrough(hs) ? '已达当前阶位上限，请先进阶' : '铜钱或粮草不足',
        levelsGained: 0,
        toLv: hs.level,
        totalCoin: 0,
        totalFood: 0,
      };
    }
    const spend = this.resources.spend(
      { coin: plan.totalCoin, food: plan.totalFood },
      `hero_batch_lv_${heroId}`,
      false,
    );
    if (!spend.ok) {
      return { ok: false, message: '资源不足', levelsGained: 0, toLv: hs.level, totalCoin: 0, totalFood: 0 };
    }
    hs.level = plan.toLv;
    this.persist(false);
    return {
      ok: true,
      message: `一键升级成功！Lv.${plan.fromLv} → Lv.${plan.toLv}`,
      levelsGained: plan.levelsGained,
      toLv: plan.toLv,
      totalCoin: plan.totalCoin,
      totalFood: plan.totalFood,
    };
  }

  /** 循环切换升星技能点分配目标（STAR-06：普攻 -> 主动 -> 大招 -> 被动） */
  cycleHeroSkillPointTarget(heroId: string): SkillPointTarget | null {
    const hs = this.state.heroes[heroId];
    if (!hs) return null;
    const order: SkillPointTarget[] = ['basic', 'skill', 'ult', 'passive'];
    const cur = hs.skillPointTarget ?? 'ult';
    const next = order[(order.indexOf(cur) + 1) % order.length];
    hs.skillPointTarget = next;
    this.persist(false);
    return next;
  }

  /** 英雄三魂升星（本体魂 + 阵营魂 + 万能魂，技能点 +1，关键操作立即落盘） */
  starUpHero(heroId: string): {
    ok: boolean;
    message: string;
    missingId?: string;
    currentAmount?: number;
    requiredAmount?: number;
    upgradedSkill?: SkillPointTarget;
  } {
    const hs = this.state.heroes[heroId];
    const cfg = HERO_MAP[heroId];
    if (!hs || !cfg) return { ok: false, message: '未拥有该英雄' };
    const cost = getStarUpSoulCost(hs.stars);
    if (!cost) return { ok: false, message: '已达最高星级' };

    const soulKey = `soul_${heroId}`;
    const facKey = `faction_soul_${cfg.faction}`;
    const spend = this.resources.spend(
      { [soulKey]: cost.heroSoul, [facKey]: cost.factionSoul, any_soul: cost.anySoul },
      `hero_star_${heroId}`,
      true,
    );
    if (!spend.ok) {
      return {
        ok: false,
        message: '升星魂材料不足',
        missingId: spend.missingId,
        currentAmount: spend.currentAmount,
        requiredAmount: spend.requiredAmount,
      };
    }

    hs.stars += 1;
    hs.shards = this.resources.get(soulKey);
    if (!hs.skillLv) hs.skillLv = { basic: 1, skill: 1, ult: 1, passive: 1 };
    const target: SkillPointTarget = hs.skillPointTarget ?? 'ult';
    hs.skillLv[target] += 1;
    this.recordDailyMetric('tier_or_star', 1);
    this.persist(true);
    return {
      ok: true,
      upgradedSkill: target,
      message: `升星成功！当前 ★${hs.stars}，技能等级 +1`,
    };
  }

  /** 批量升星（BST-05：按已上阵优先、战力降序依次升星；共享魂不足自动安全跳过） */
  batchStarUpHeroes(heroIds: string[]): {
    succeeded: Array<{ heroId: string; newStar: number; skillTarget: SkillPointTarget }>;
    skipped: string[];
  } {
    const unique = Array.from(new Set(heroIds)).filter((id) => Boolean(this.state.heroes[id]));
    unique.sort((a, b) => {
      const depA = this.state.team.includes(a) ? 1 : 0;
      const depB = this.state.team.includes(b) ? 1 : 0;
      if (depA !== depB) return depB - depA;
      return calcHeroPower(this.state.heroes[b]) - calcHeroPower(this.state.heroes[a]);
    });

    const succeeded: Array<{ heroId: string; newStar: number; skillTarget: SkillPointTarget }> = [];
    const skipped: string[] = [];

    for (const id of unique) {
      const res = this.starUpHero(id);
      if (res.ok && res.upgradedSkill) {
        succeeded.push({
          heroId: id,
          newStar: this.state.heroes[id].stars,
          skillTarget: res.upgradedSkill,
        });
      } else {
        skipped.push(id);
      }
    }
    return { succeeded, skipped };
  }

  /** 城墙强化（原子扣费并同步 wall.lv） */
  upgradeWall(): {
    ok: boolean;
    message: string;
    missingId?: string;
    currentAmount?: number;
    requiredAmount?: number;
  } {
    const stats = calcWallStats(this.state.wallLevel);
    const spend = this.resources.spend({ coin: stats.upgradeGold }, 'wall_upgrade', false);
    if (!spend.ok) {
      return {
        ok: false,
        message: `铜钱不足（需要 ${stats.upgradeGold}）`,
        missingId: 'coin',
        currentAmount: this.resources.get('coin'),
        requiredAmount: stats.upgradeGold,
      };
    }
    this.state.wallLevel += 1;
    if (!this.state.wall) {
      this.state.wall = { lv: this.state.wallLevel, traps: [null, null, null], nobilityLv: 1, lastSalaryDay: '' };
    } else {
      this.state.wall.lv = this.state.wallLevel;
    }
    this.recordDailyMetric('wall_or_lord', 1);
    this.persist(false);
    return { ok: true, message: `城墙强化至 Lv.${this.state.wallLevel}` };
  }

  /** 检查是否满足爵位晋升条件 */
  canPromoteNobility(): {
    canPromote: boolean;
    isMax: boolean;
    reason?: string;
    missingId?: string;
    currentAmount?: number;
    requiredAmount?: number;
  } {
    const next = this.getNextNobilityConfig();
    if (!next) {
      return { canPromote: false, isMax: true, reason: '已封极品爵位' };
    }
    if (this.state.wallLevel < next.reqWallLv) {
      return { canPromote: false, isMax: false, reason: `需城墙达到 Lv.${next.reqWallLv}` };
    }
    if ((this.state.maxClearedStage ?? 0) < next.reqClearedStage) {
      const ch = Math.floor((next.reqClearedStage - 1) / 5) + 1;
      const st = ((next.reqClearedStage - 1) % 5) + 1;
      return { canPromote: false, isMax: false, reason: `需通关主线 ${ch}-${st}` };
    }
    const curCoin = this.resources.get('coin');
    if (curCoin < next.promoteCoin) {
      return {
        canPromote: false,
        isMax: false,
        reason: `铜钱不足（需要 ${next.promoteCoin}）`,
        missingId: 'coin',
        currentAmount: curCoin,
        requiredAmount: next.promoteCoin,
      };
    }
    return { canPromote: true, isMax: false };
  }

  /** 执行城主爵位晋升 */
  promoteNobility(): {
    ok: boolean;
    message: string;
    newLevel?: number;
    newName?: string;
    missingId?: string;
    currentAmount?: number;
    requiredAmount?: number;
  } {
    const check = this.canPromoteNobility();
    const next = this.getNextNobilityConfig();
    if (!check.canPromote || !next) {
      return {
        ok: false,
        message: check.reason ?? '暂未满足晋升条件',
        missingId: check.missingId,
        currentAmount: check.currentAmount,
        requiredAmount: check.requiredAmount,
      };
    }
    const spend = this.resources.spend({ coin: next.promoteCoin }, 'nobility_promote', true);
    if (!spend.ok) {
      return {
        ok: false,
        message: `铜钱不足（需要 ${next.promoteCoin}）`,
        missingId: 'coin',
        currentAmount: this.resources.get('coin'),
        requiredAmount: next.promoteCoin,
      };
    }
    if (!this.state.wall) {
      this.state.wall = { lv: this.state.wallLevel, traps: [null, null, null], nobilityLv: next.level, lastSalaryDay: '' };
    } else {
      this.state.wall.nobilityLv = next.level;
    }
    this.persist(true);
    return {
      ok: true,
      message: `恭贺主公晋升【${next.name}】！城防血量加成 +${Math.round(next.wallHpBonusPct * 100)}%`,
      newLevel: next.level,
      newName: next.name,
    };
  }

  /** 检查今日爵位俸禄是否可领（UTC+8 00:00 重置 + 防系统时间回退） */
  canClaimNobilitySalary(nowMs: number = TimeService.now()): boolean {
    const todayKey = TimeService.getBeijingDayKey(nowMs);
    const lastKey = Number(this.state.wall?.lastSalaryDay || '0');
    if (lastKey >= todayKey) return false;
    return true;
  }

  /** 领取每日爵位俸禄 */
  claimNobilitySalary(nowMs: number = TimeService.now()): {
    ok: boolean;
    message: string;
    coin?: number;
    gem?: number;
  } {
    if (!this.canClaimNobilitySalary(nowMs)) {
      return { ok: false, message: '今日爵位俸禄已领取，明日 00:00 刷新' };
    }
    const cfg = this.getNobilityConfig();
    this.resources.add({ coin: cfg.dailyCoin, gem: cfg.dailyGem }, 'nobility_salary', true);
    const todayStr = String(TimeService.getBeijingDayKey(nowMs));
    if (!this.state.wall) {
      this.state.wall = { lv: this.state.wallLevel, traps: [null, null, null], nobilityLv: 1, lastSalaryDay: todayStr };
    } else {
      this.state.wall.lastSalaryDay = todayStr;
    }
    this.persist(true);
    return {
      ok: true,
      message: `领取【${cfg.name}】俸禄：铜钱 +${cfg.dailyCoin}、元宝 +${cfg.dailyGem}`,
      coin: cfg.dailyCoin,
      gem: cfg.dailyGem,
    };
  }

  private ensureIdleData(nowMs: number = TimeService.now()): NonNullable<PlayerSaveData['idle']> {
    if (!this.state.idle) {
      this.state.idle = {
        lastClaimAt: this.state.lastIdleClaimMs || nowMs,
        fastAdUsedToday: 0,
        fastGemUsedToday: 0,
      };
    }
    return this.state.idle;
  }

  /** 预览当前挂机累积时长与预计收益 */
  getIdlePreview(nowMs: number = TimeService.now()) {
    return previewIdleRewards(this.state, nowMs);
  }

  /** 领取挂机收益（V1 公式 + 8h 封顶 + 防时间回退 + ≥4h 概率触发巡城事件，立即落盘） */
  claimIdleRewards(
    nowMs: number = TimeService.now(),
    rng: () => number = Math.random,
  ): {
    ok: boolean;
    message?: string;
    gold: number;
    expPill: number;
    stone: number;
    minutes: number;
    rewards?: Record<string, number>;
    patrolEvent?: PatrolEventConfig | null;
  } {
    const preview = previewIdleRewards(this.state, nowMs);
    if (!preview.canClaim || preview.effectiveMinutes <= 0) {
      return {
        ok: false,
        message: '挂机不足 1 分钟，请稍后再来',
        gold: 0,
        expPill: 0,
        stone: 0,
        minutes: 0,
      };
    }

    const calc = calcFixedMinutesIdleRewards(this.state.maxClearedStage, preview.effectiveMinutes, rng);
    const idle = this.ensureIdleData(nowMs);
    idle.lastClaimAt = nowMs;
    this.state.lastIdleClaimMs = nowMs;
    this.resources.add(calc.rewards, 'idle_claim', true);
    this.recordDailyMetric('collect_resource', 1);
    this.persist(true);

    const patrolEvent = rollPatrolEvent(preview.effectiveMinutes, this.lastPatrolEventId, rng);
    if (patrolEvent) this.lastPatrolEventId = patrolEvent.id;

    return {
      ok: true,
      gold: calc.coin,
      expPill: calc.food,
      stone: calc.tierToken,
      minutes: calc.minutes,
      rewards: calc.rewards,
      patrolEvent,
    };
  }

  /** 免费广告快速挂机（每日限 3 次，立即发放 2 小时收益且绝不清空原宝箱计时） */
  claimFastIdleByAd(rng: () => number = Math.random): {
    ok: boolean;
    message: string;
    rewards?: Record<string, number>;
    remainAdToday: number;
  } {
    const idle = this.ensureIdleData();
    if (idle.fastAdUsedToday >= FAST_IDLE_AD_DAILY_LIMIT) {
      return { ok: false, message: '今日免费广告快速挂机次数已用完', remainAdToday: 0 };
    }
    const calc = calcFixedMinutesIdleRewards(this.state.maxClearedStage, FAST_IDLE_MINUTES, rng);
    idle.fastAdUsedToday += 1;
    this.resources.add(calc.rewards, 'idle_fast_ad', true);
    this.persist(true);
    return {
      ok: true,
      message: '快速挂机成功！获得 2 小时离线收益',
      rewards: calc.rewards,
      remainAdToday: Math.max(0, FAST_IDLE_AD_DAILY_LIMIT - idle.fastAdUsedToday),
    };
  }

  /** 元宝快速挂机（每日限 3 次，60 元宝/次，立即发放 2 小时收益且绝不清空原宝箱计时） */
  claimFastIdleByGem(rng: () => number = Math.random): {
    ok: boolean;
    message: string;
    rewards?: Record<string, number>;
    remainGemToday: number;
    missingId?: string;
    currentAmount?: number;
    requiredAmount?: number;
  } {
    const idle = this.ensureIdleData();
    if (idle.fastGemUsedToday >= FAST_IDLE_GEM_DAILY_LIMIT) {
      return { ok: false, message: '今日元宝快速挂机次数已用完', remainGemToday: 0 };
    }
    const spend = this.resources.spend({ gem: FAST_IDLE_GEM_COST }, 'idle_fast_gem', true);
    if (!spend.ok) {
      return {
        ok: false,
        message: `元宝不足（需要 ${FAST_IDLE_GEM_COST} 元宝）`,
        remainGemToday: Math.max(0, FAST_IDLE_GEM_DAILY_LIMIT - idle.fastGemUsedToday),
        missingId: 'gem',
        currentAmount: spend.currentAmount,
        requiredAmount: FAST_IDLE_GEM_COST,
      };
    }
    const calc = calcFixedMinutesIdleRewards(this.state.maxClearedStage, FAST_IDLE_MINUTES, rng);
    idle.fastGemUsedToday += 1;
    this.resources.add(calc.rewards, 'idle_fast_gem_reward', true);
    this.persist(true);
    return {
      ok: true,
      message: `消耗 ${FAST_IDLE_GEM_COST} 元宝快速挂机成功！获得 2 小时离线收益`,
      rewards: calc.rewards,
      remainGemToday: Math.max(0, FAST_IDLE_GEM_DAILY_LIMIT - idle.fastGemUsedToday),
    };
  }

  /** 结算巡城典故二选一事件 */
  resolvePatrolEvent(eventId: string, choiceIndex: 0 | 1) {
    const res = resolvePatrolEventChoice(this.resources, eventId, choiceIndex);
    if (res.ok) this.persist(true);
    return res;
  }

  /** 结算关卡战斗奖励（关键操作同步立即落盘；重复挑战超过每日 20 次触发防通胀衰减） */
  settleBattle(
    stageId: number,
    victory: boolean,
    waveReached: number,
    totalWaves: number,
    stars: 1 | 2 | 3 = 3,
  ): {
    gold: number;
    expPill: number;
    stone: number;
    gem: number;
    firstClear: boolean;
    diminished?: boolean;
  } {
    const stage = getStageConfig(stageId);
    const st = ensureStageSave(this.state);
    // M4-4.3：结算守城兵（胜利返还一半，失败全损；两种情况都清空 inBattle 防重复返还）
    settleTroopsAfterBattle(this.state, victory);
    // M4-4.7：连败计数（通关清零；失败累计，达到阈值触发限时礼包）
    if (victory) clearStageFails(this.state, stageId);
    else recordStageDefeat(this.state, stageId);
    if (victory) {
      const firstClear = stageId > this.state.maxClearedStage;
      let gold = stage.rewardGold;
      let expPill = stage.rewardExpPill;
      let stone = stage.rewardStone;
      let diminished = false;

      if (!firstClear) {
        st.repeatClearToday += 1;
        if (st.repeatClearToday > REPEAT_FULL_CLEAR_DAILY_LIMIT) {
          gold = Math.max(1, Math.round(gold * 0.2));
          expPill = Math.max(1, Math.round(expPill * 0.2));
          stone = 0;
          diminished = true;
        }
      }

      const gem = firstClear ? stage.rewardGem : 0;
      this.state.gold += gold;
      this.state.expPill += expPill;
      this.state.stone += stone;
      this.state.gem += gem;

      st.cleared[String(stageId)] = true;
      const prevStars = st.stars[String(stageId)] ?? 0;
      if (stars > prevStars) {
        st.stars[String(stageId)] = stars;
      }

      if (firstClear) {
        this.state.maxClearedStage = stageId;
        st.highestCleared = Math.max(st.highestCleared, stageId);
        this.state.currentStage = Math.min(STAGE_CONFIGS.length, stageId + 1);
        st.currentSelected = this.state.currentStage;
      }
      this.persist(true);
      return {
        gold,
        expPill,
        stone,
        gem,
        firstClear,
        diminished,
      };
    }

    // 战败按波次比例给予 35% 安慰奖励，确保卡关也能养成突破
    const ratio = Math.max(0.15, (waveReached / Math.max(1, totalWaves)) * 0.35);
    const gold = Math.round(stage.rewardGold * ratio);
    const expPill = Math.round(stage.rewardExpPill * ratio);
    this.state.gold += gold;
    this.state.expPill += expPill;
    this.persist(true);
    return { gold, expPill, stone: 0, gem: 0, firstClear: false };
  }

  /** 记录某关卡最高星级（仅升高不降低） */
  recordStageStars(stageId: number, stars: 1 | 2 | 3): void {
    const st = ensureStageSave(this.state);
    const prev = st.stars[String(stageId)] ?? 0;
    this.recordDailyMetric('battle_or_sweep', 1);
    if (stars > prev) {
      st.stars[String(stageId)] = stars;
      st.cleared[String(stageId)] = true;
      this.persist(true);
    }
  }

  /** 领取章节通关宝箱 */
  claimChapterChest(chapter: number) {
    const res = claimChapterChestCore(this.state, this.resources, chapter);
    if (res.ok) this.persist(true);
    return res;
  }

  /** 三星扫荡（单次或 N 连，原子扣扫荡令 + 立即落盘） */
  sweepStage(stageId: number, times: number = 1) {
    const res = sweepStageCore(this.state, this.resources, stageId, times);
    if (res.ok) {
      this.recordDailyMetric('battle_or_sweep', times);
      this.persist(true);
    }
    return res;
  }

  /** 领取当前线性主线引导任务并切至下一条 */
  claimGuideTask() {
    const res = claimCurrentGuideTask(this.state, this.resources);
    if (res.ok) this.persist(true);
    return res;
  }

  /** 战前 3 步防呆检查 */
  checkPreBattle(stageId: number) {
    return checkPreBattleCore(this.state, this.getTeamPower(), stageId);
  }

  /** 战力构成占比 + 性价比前 3 提升途径 */
  getPowerBreakdown() {
    const codex = this.getCodexSummary();
    const master = this.getHeroMasterSummary();
    return calcPowerBreakdown(
      this.state,
      this.getTeamBonds(),
      this.resources,
      this.getLoreBondSummary(),
      codex.factionAtkPct + master.totalAtkPct,
      codex.factionWallHpPct + master.totalWallHpPct,
    );
  }

  /** 修改玩家昵称（首次免费，二次起 200 元宝；2~8 字） */
  renamePlayer(rawName: string): {
    ok: boolean;
    message: string;
    costGem?: number;
    missingId?: string;
    currentAmount?: number;
    requiredAmount?: number;
  } {
    const name = rawName.trim();
    if (name.length < 2 || name.length > 8) {
      return { ok: false, message: '昵称需为 2~8 个字' };
    }
    if (!this.state.profile) {
      this.state.profile = {
        name: '主公',
        avatar: 'hud_avatar_lord',
        nobility: 1,
        vip: 0,
        vipExp: 0,
        renamedCount: 0,
        redeemedCodes: [],
      };
    }
    if (this.state.profile.name === name) {
      return { ok: false, message: '新昵称与当前昵称相同' };
    }
    const costGem = this.state.profile.renamedCount === 0 ? 0 : 200;
    if (costGem > 0) {
      const spend = this.resources.spend({ gem: costGem }, 'rename_player', true);
      if (!spend.ok) {
        return {
          ok: false,
          message: `元宝不足（改名需要 ${costGem} 元宝）`,
          costGem,
          missingId: 'gem',
          currentAmount: spend.currentAmount,
          requiredAmount: costGem,
        };
      }
    }
    this.state.profile.name = name;
    this.state.profile.renamedCount += 1;
    this.persist(true);
    return {
      ok: true,
      costGem,
      message: costGem === 0 ? `首次免费改名成功：${name}` : `已消耗 ${costGem} 元宝改名为：${name}`,
    };
  }

  /** 切换玩家头像（默认城主或任意已拥有英雄 ID） */
  setPlayerAvatar(avatarKey: string): { ok: boolean; message: string } {
    if (avatarKey !== 'hud_avatar_lord' && !this.state.heroes[avatarKey]) {
      return { ok: false, message: '尚未拥有该门客，无法设为头像' };
    }
    if (!this.state.profile) {
      this.state.profile = {
        name: '主公',
        avatar: 'hud_avatar_lord',
        nobility: 1,
        vip: 0,
        vipExp: 0,
        renamedCount: 0,
        redeemedCodes: [],
      };
    }
    this.state.profile.avatar = avatarKey;
    this.persist(false);
    return { ok: true, message: '头像已更换' };
  }

  /** 切换通用设置项并持久化 */
  toggleSetting(key: 'music' | 'sfx' | 'vibrate' | 'powerSave' | 'autoBattle'): boolean {
    if (!this.state.settings) return false;
    this.state.settings[key] = !this.state.settings[key];
    this.persist(false);
    return this.state.settings[key];
  }

  /** 持久化战斗自动分项设置（自动选词条 + 自动大招） */
  setBattleAutoConfig(autoPerk: boolean, autoUlt: boolean): void {
    if (!this.state.settings) return;
    this.state.settings.autoPerk = autoPerk;
    this.state.settings.autoUlt = autoUlt;
    this.state.settings.autoBattle = autoPerk || autoUlt;
    this.persist(true);
  }

  /** 是否已解锁 3 倍速（通关 1-5 或 VIP >= 1） */
  isSpeed3Unlocked(): boolean {
    return (this.state.maxClearedStage ?? 0) >= 5 || (this.state.profile?.vip ?? 0) >= 1;
  }

  /** 持久化战斗倍速（未解锁高倍速时自动钳制至 x2，最高支持 x6） */
  setBattleSpeed(speed: 1 | 2 | 3 | 6): 1 | 2 | 3 | 6 {
    const safeSpeed: 1 | 2 | 3 | 6 = speed > 2 && !this.isSpeed3Unlocked() ? 2 : speed;
    if (this.state.settings) {
      this.state.settings.speed = safeSpeed;
      this.persist(false);
    }
    return safeSpeed;
  }

  /** 切换右侧已选词条面板折叠态并持久化 */
  toggleCollapsePerkPanel(): boolean {
    if (!this.state.settings) return false;
    this.state.settings.collapsePerkPanel = !this.state.settings.collapsePerkPanel;
    this.persist(false);
    return this.state.settings.collapsePerkPanel;
  }

  /** 切换左侧活动区折叠/展开并持久化 */
  toggleCollapseLeftEvents(): boolean {
    if (!this.state.settings) return false;
    this.state.settings.collapseLeftEvents = !this.state.settings.collapseLeftEvents;
    this.persist(false);
    return this.state.settings.collapseLeftEvents;
  }

  /** 兑换本地测试兑换码 */
  redeemGiftCode(rawCode: string) {
    const res = redeemGiftCodeCore(this.state, this.resources, rawCode);
    if (res.ok) this.persist(true);
    return res;
  }

  /** 获取某广告/分享场景今日已使用次数 */
  getDailyAdUsed(scene: AdSceneKey): number {
    return this.state.daily?.adCounts?.[scene] ?? 0;
  }

  private ensureDailyData(): NonNullable<PlayerSaveData['daily']> {
    if (!this.state.daily) {
      this.state.daily = {
        dayKey: TimeService.getBeijingDayKey(),
        resetAt: TimeService.now(),
        adCounts: {},
        skipConfirmKeys: [],
      };
    }
    if (!this.state.daily.adCounts) this.state.daily.adCounts = {};
    return this.state.daily;
  }

  /**
   * 战斗胜利【双倍领取】补发（严格仅翻倍常规掉落：铜钱 / 粮草 / 将符；首通元宝绝不翻倍）
   * 每日上限 5 次，调用前应确保激励视频已完整播放完成
   */
  claimBattleDoubleReward(regular: { gold: number; expPill: number; stone: number }): {
    ok: boolean;
    message: string;
    added?: Record<string, number>;
    remainToday: number;
  } {
    const limit = AD_DAILY_LIMITS.battle_double;
    const daily = this.ensureDailyData();
    const used = daily.adCounts.battle_double ?? 0;
    if (used >= limit) {
      return { ok: false, message: `今日双倍领取次数已用完（${limit}/${limit}）`, remainToday: 0 };
    }

    const added: Record<string, number> = {};
    if (regular.gold > 0) added.coin = regular.gold;
    if (regular.expPill > 0) added.food = regular.expPill;
    if (regular.stone > 0) added.tier_token = regular.stone;

    if (Object.keys(added).length === 0) {
      return { ok: false, message: '无可翻倍的常规掉落', remainToday: limit - used };
    }

    daily.adCounts.battle_double = used + 1;
    this.resources.add(added, 'battle_double_reward', true);
    this.persist(true);
    return {
      ok: true,
      message: '双倍常规掉落补发成功！',
      added,
      remainToday: Math.max(0, limit - (used + 1)),
    };
  }

  /** 三星通关每日首次分享奖励（招贤令 ×1，每日限 1 次） */
  claimDailyShareReward(): { ok: boolean; message: string; granted: boolean } {
    const limit = AD_DAILY_LIMITS.daily_share;
    const daily = this.ensureDailyData();
    const used = daily.adCounts.daily_share ?? 0;
    if (used >= limit) {
      return { ok: true, message: '战绩已分享（今日首享奖励已领取）', granted: false };
    }
    daily.adCounts.daily_share = used + 1;
    this.resources.add({ recruit_token: 1 }, 'daily_share_victory', true);
    this.persist(true);
    return { ok: true, message: '分享成功！获得每日首享奖励：招贤令 ×1', granted: true };
  }

  /** 查询独立背包聚合列表（单一真相源：直读 ResourceManager 与 save.bag） */
  getBagItems(category: BagCategory = 'all') {
    return getBagItems(this.state, this.resources, category);
  }

  /** 查询各背包分类红点状态 */
  getBagCategoryRedDots() {
    return getBagCategoryRedDots(this.state, this.resources);
  }

  /** 向背包添加礼包/消耗品道具（并立即落盘） */
  addBagItem(itemId: string, count: number): void {
    const qty = Math.max(0, Math.floor(count));
    if (qty <= 0) return;
    if (!this.state.bag) this.state.bag = {};
    this.state.bag[itemId] = (this.state.bag[itemId] ?? 0) + qty;
    this.persist(true);
  }

  /** 单次或批量使用背包礼包（严格钳制 [1, min(owned, 99)]，用完归 0 移除并立即落盘） */
  useBagItem(itemId: string, count: number = 1, rng: () => number = Math.random) {
    const res = useBagChest(this.state, this.resources, itemId, count, rng);
    if (res.ok) this.persist(true);
    return res;
  }

  /** M2-15 新手强引导：启动/切页自愈校验与老号豁免 */
  syncGuideAutoHeal(): boolean {
    const changed = syncNewbieGuideAutoHeal(this.state);
    if (changed) this.persist(true);
    return changed;
  }

  getCurrentGuideStep() {
    return getCurrentNewbieGuideStep(this.state);
  }

  isGuideFinished(): boolean {
    return isNewbieGuideFinished(this.state);
  }

  /** 单向推进强引导步骤并立即落盘 */
  advanceGuideStep(expectedStep?: number): boolean {
    const ok = advanceNewbieGuideStep(this.state, expectedStep);
    if (ok) this.persist(true);
    return ok;
  }

  /** 跳过新手强引导（置 999 并立即落盘） */
  skipNewbieGuide(): boolean {
    const ok = skipNewbieGuideCore(this.state);
    if (ok) this.persist(true);
    return ok;
  }

  // ==================== M4-4.4 日常任务与 7/30 日签到 ====================

  /** 记录日常任务埋点计数（仅累加当日） */
  recordDailyMetric(metricKey: string, delta: number = 1): void {
    const d = Math.max(1, Math.floor(delta));
    const daily = this.ensureDailyData();
    if (!daily.taskProgress) daily.taskProgress = { login: 1 };
    daily.taskProgress[metricKey] = (daily.taskProgress[metricKey] ?? 0) + d;
    // M4-4.8：同一埋点同步给战令任务
    recordPassMetric(this.state, this.resources, metricKey, d);
    // M4-4.9：同一埋点同步给活动框架（新人七日等）
    recordActivityMetric(this.state, metricKey, d);
  }

  getDailyTaskSummary(): DailyTaskSummary {
    return evaluateDailyTaskSummary(this.state);
  }

  claimDailyTask(taskId: string): { ok: boolean; message: string; rewards?: Record<string, number> } {
    const summary = this.getDailyTaskSummary();
    const item = summary.tasks.find((t) => t.config.id === taskId);
    if (!item) return { ok: false, message: '日常任务不存在' };
    if (!item.completed) return { ok: false, message: `任务未达成 (${item.progress}/${item.config.target})` };
    if (item.claimed) return { ok: false, message: '该任务奖励今日已领取' };

    const daily = this.ensureDailyData();
    if (!daily.taskClaimed) daily.taskClaimed = [];
    daily.taskClaimed.push(taskId);
    daily.activity = (daily.activity ?? 0) + item.config.activity;
    this.resources.add(item.config.rewards, `daily_task_${taskId}`, true);
    this.persist(true);
    return {
      ok: true,
      message: `完成【${item.config.title}】！活跃度 +${item.config.activity}`,
      rewards: item.config.rewards,
    };
  }

  claimDailyActivityChest(threshold: number): { ok: boolean; message: string; rewards?: Record<string, number> } {
    const summary = this.getDailyTaskSummary();
    const chest = summary.chests.find((c) => c.threshold === threshold);
    if (!chest) return { ok: false, message: '宝箱档位不存在' };
    if (!chest.reached) return { ok: false, message: `需活跃度达到 ${threshold}` };
    if (chest.claimed) return { ok: false, message: '该活跃度宝箱今日已领取' };

    const daily = this.ensureDailyData();
    if (!daily.chestClaimed) daily.chestClaimed = [];
    daily.chestClaimed.push(threshold);
    this.resources.add(chest.rewards, `daily_chest_${threshold}`, true);
    this.persist(true);
    return {
      ok: true,
      message: `开启 ${threshold} 活跃度宝箱！获得 ${chest.desc}`,
      rewards: chest.rewards,
    };
  }

  claimAllDailyTasks(): { ok: boolean; message: string; claimedCount: number } {
    let claimedCount = 0;
    const summary = this.getDailyTaskSummary();
    for (const t of summary.tasks) {
      if (t.completed && !t.claimed) {
        if (this.claimDailyTask(t.config.id).ok) claimedCount += 1;
      }
    }
    const summaryAfter = this.getDailyTaskSummary();
    for (const c of summaryAfter.chests) {
      if (c.reached && !c.claimed) {
        if (this.claimDailyActivityChest(c.threshold).ok) claimedCount += 1;
      }
    }
    if (claimedCount === 0) {
      return { ok: false, message: '暂无可领取的日常奖励', claimedCount: 0 };
    }
    return { ok: true, message: `一键领取 ${claimedCount} 项日常与宝箱奖励！`, claimedCount };
  }

  private ensureSigninData(todayKey: number = TimeService.getBeijingDayKey()) {
    if (!this.state.signin) {
      this.state.signin = {
        loginDays: 1,
        lastLoginDayKey: todayKey,
        newbieClaimed: [],
        monthlyCycleCount: 0,
        monthlySignedDays: 0,
        monthlyLastSignDayKey: 0,
      };
    }
    return this.state.signin;
  }

  getSigninSummary(nowMs: number = TimeService.now()): SigninSummary {
    return evaluateSigninSummary(this.state, TimeService.getBeijingDayKey(nowMs));
  }

  claimNewbie7Day(day: number, nowMs: number = TimeService.now()): { ok: boolean; message: string } {
    const todayKey = TimeService.getBeijingDayKey(nowMs);
    const signin = this.ensureSigninData(todayKey);
    const item = NEWBIE_7DAY_SIGNIN.find((x) => x.day === day);
    if (!item) return { ok: false, message: '7日奖励配置不存在' };
    if (signin.loginDays < day) return { ok: false, message: `累计登录满 ${day} 天解锁` };
    if (signin.newbieClaimed.includes(day)) return { ok: false, message: '该日迎新礼已领取' };

    signin.newbieClaimed.push(day);
    this.resources.add(item.rewards, `signin_7day_${day}`, true);
    this.persist(true);
    return { ok: true, message: `领取第 ${day} 日迎新礼：${item.desc}` };
  }

  claimMonthly30Day(isDoubleAd: boolean = false, nowMs: number = TimeService.now()): { ok: boolean; message: string } {
    if (this.timeRollbackDetected) {
      return { ok: false, message: '检测到系统时间异常，请校准后重试' };
    }
    const todayKey = TimeService.getBeijingDayKey(nowMs);
    const signin = this.ensureSigninData(todayKey);
    if (signin.monthlyLastSignDayKey >= todayKey) {
      return { ok: false, message: '今日已完成月度签到' };
    }

    const nextDay = signin.monthlySignedDays >= 30 ? 1 : signin.monthlySignedDays + 1;
    const cfg = MONTHLY_30DAY_SIGNIN[nextDay - 1];
    const mult = isDoubleAd ? 2 : 1;
    const rewards: Record<string, number> = {};
    for (const [k, v] of Object.entries(cfg.rewards)) {
      rewards[k] = v * mult;
    }

    signin.monthlySignedDays = nextDay;
    signin.monthlyLastSignDayKey = todayKey;
    if (nextDay >= 30) {
      signin.monthlyCycleCount += 1;
      signin.monthlySignedDays = 0;
    }
    if (isDoubleAd) this.recordDailyMetric('share_or_ad', 1);

    this.resources.add(rewards, `signin_30day_${nextDay}`, true);
    this.persist(true);
    return {
      ok: true,
      message: `${isDoubleAd ? '双倍' : ''}签到第 ${nextDay} 天成功！获得 ${cfg.desc}`,
    };
  }

  makeupMonthly30Day(nowMs: number = TimeService.now()): { ok: boolean; message: string } {
    const todayKey = TimeService.getBeijingDayKey(nowMs);
    const summary = this.getSigninSummary(nowMs);
    if (summary.monthlyMakeupCount <= 0) {
      return { ok: false, message: '当前没有漏签天数' };
    }
    if (!this.resources.spend({ gem: MONTHLY_MAKEUP_GEM_COST }, 'signin_30day_makeup', true).ok) {
      return { ok: false, message: `补签需要 ${MONTHLY_MAKEUP_GEM_COST} 元宝` };
    }
    const signin = this.ensureSigninData(todayKey);
    const nextDay = Math.min(30, signin.monthlySignedDays + 1);
    const cfg = MONTHLY_30DAY_SIGNIN[nextDay - 1];
    signin.monthlySignedDays = nextDay;
    this.resources.add(cfg.rewards, `signin_30day_makeup_${nextDay}`, true);
    this.persist(true);
    return { ok: true, message: `补签第 ${nextDay} 天成功！获得 ${cfg.desc}` };
  }

  // ==================== M4-4.5 邮件系统 ====================

  private ensureMailSave(nowMs: number = TimeService.now()) {
    if (!this.state.mails) {
      this.state.mails = createInitialMailSave(nowMs);
    }
    return this.state.mails;
  }

  /** 获取收件箱汇总（自动结算 30 天到期邮件转背包） */
  getMailSummary(nowMs: number = TimeService.now()): MailSummary {
    this.ensureMailSave(nowMs);
    const converted = sweepExpiredMails(this.state, this.resources, nowMs);
    if (converted > 0) this.persist(true);
    return buildMailSummary(this.state, converted);
  }

  /** 幂等下发单封本地/补偿/排行/活动邮件 */
  deliverMail(
    mail: Omit<MailItem, 'read' | 'claimed'> & { read?: boolean; claimed?: boolean },
    nowMs: number = TimeService.now(),
  ): boolean {
    const ok = deliverMailToSave(this.state, this.resources, mail, nowMs);
    if (ok) this.persist(true);
    return ok;
  }

  /** 从远端云接口增量拉取并合并全服广播/个人定向邮件 */
  async syncRemoteMails(provider: IMailProvider, nowMs: number = TimeService.now()): Promise<number> {
    const mails = this.ensureMailSave(nowMs);
    const uid = this.state.uid ?? 'local';
    const incoming = await provider.fetchPendingMails(uid, mails.ackedGlobalIds);
    let addedCount = 0;
    const ackIds: string[] = [];

    for (const item of incoming) {
      if (deliverMailToSave(this.state, this.resources, item, nowMs)) {
        addedCount += 1;
      }
      if (!mails.ackedGlobalIds.includes(item.mailId)) {
        mails.ackedGlobalIds.push(item.mailId);
      }
      ackIds.push(item.mailId);
    }

    if (mails.ackedGlobalIds.length > 500) {
      mails.ackedGlobalIds = mails.ackedGlobalIds.slice(-500);
    }
    if (addedCount > 0 || ackIds.length > 0) {
      this.persist(true);
    }
    if (ackIds.length > 0 && provider.ackMailPulled) {
      await provider.ackMailPulled(uid, ackIds);
    }
    return addedCount;
  }

  readMail(mailId: string): boolean {
    const mails = this.ensureMailSave();
    const m = mails.items.find((x) => x.mailId === mailId);
    if (!m || m.read) return false;
    m.read = true;
    this.persist(false);
    return true;
  }

  markAllMailsRead(): { ok: boolean; message: string; count: number } {
    const mails = this.ensureMailSave();
    let count = 0;
    for (const m of mails.items) {
      if (!m.read) {
        m.read = true;
        count += 1;
      }
    }
    if (count > 0) this.persist(true);
    return { ok: count > 0, message: count > 0 ? `已将 ${count} 封邮件标为已读` : '暂无未读邮件', count };
  }

  claimMail(mailId: string): { ok: boolean; message: string } {
    const mails = this.ensureMailSave();
    const m = mails.items.find((x) => x.mailId === mailId);
    if (!m) return { ok: false, message: '邮件不存在' };
    m.read = true;
    if (m.claimed || !hasAttachments(m)) {
      this.persist(false);
      return { ok: false, message: '该邮件无未领附件' };
    }
    m.claimed = true;
    grantMailAttachments(this.state, this.resources, m.attachments, `mail_claim_${mailId}`);
    this.persist(true);
    return { ok: true, message: `已领取【${m.title}】附件！` };
  }

  claimAllMails(): { ok: boolean; message: string; count: number } {
    const mails = this.ensureMailSave();
    let count = 0;
    for (const m of mails.items) {
      if (!m.claimed && hasAttachments(m)) {
        m.read = true;
        m.claimed = true;
        grantMailAttachments(this.state, this.resources, m.attachments, `mail_claim_all_${m.mailId}`);
        count += 1;
      }
    }
    if (count === 0) return { ok: false, message: '暂无可领取附件的邮件', count: 0 };
    this.persist(true);
    return { ok: true, message: `一键领取 ${count} 封邮件附件成功！`, count };
  }

  deleteMail(mailId: string): { ok: boolean; message: string } {
    const mails = this.ensureMailSave();
    const idx = mails.items.findIndex((x) => x.mailId === mailId);
    if (idx < 0) return { ok: false, message: '邮件不存在' };
    const m = mails.items[idx];
    if (!m.claimed && hasAttachments(m)) {
      return { ok: false, message: '请先领取附件后再删除' };
    }
    mails.items.splice(idx, 1);
    this.persist(true);
    return { ok: true, message: '已删除邮件' };
  }

  clearReadClaimedMails(): { ok: boolean; message: string; count: number } {
    const mails = this.ensureMailSave();
    const before = mails.items.length;
    mails.items = mails.items.filter((m) => !(m.read && m.claimed));
    const removed = before - mails.items.length;
    if (removed > 0) this.persist(true);
    return {
      ok: removed > 0,
      message: removed > 0 ? `已清理 ${removed} 封已读已领邮件` : '暂无可清理的已领邮件',
      count: removed,
    };
  }

  // ==================== M4-4.6 集市商店 ====================

  /** 获取集市当日货架汇总（跨天自动重置） */
  getMarketSummary(nowMs: number = TimeService.now()): MarketSummary {
    const before = this.state.market;
    const summary = buildMarketSummary(this.state, nowMs);
    if (this.state.market !== before) this.persist(true);
    return summary;
  }

  /** 购买集市货架指定格子 */
  buyMarketItem(slotIndex: number, nowMs: number = TimeService.now()): MarketActionResult {
    const res = buyMarketSlot(this.state, this.resources, slotIndex, nowMs);
    if (res.ok) this.persist(true);
    return res;
  }

  /** 刷新集市货架（首次免费，其后按元宝阶梯扣费） */
  refreshMarket(nowMs: number = TimeService.now()): MarketActionResult {
    const res = refreshMarketShelf(this.state, this.resources, nowMs);
    if (res.ok) this.persist(true);
    return res;
  }

  // ==================== M4-4.10 云存档与排行榜 ====================

  /** 本地存档摘要（战力 / 主线进度 / 昵称） */
  getLocalCloudSummary(nowMs: number = TimeService.now()): CloudSaveSummary {
    return buildSaveSummary(this.state, this.getTeamPower(), nowMs);
  }

  /** 两榜当前分值（战力榜、主线榜） */
  getRankScores(): Record<RankBoardId, number> {
    return {
      power: Math.max(0, Math.floor(this.getTeamPower())),
      stage: Math.max(0, Math.floor(this.state.maxClearedStage ?? 0)),
    };
  }

  private buildCloudEnvelope(nowMs: number, deviceId: string): Omit<CloudSaveEnvelope, 'revision'> {
    return {
      uid: this.state.uid ?? 'local',
      deviceId,
      savedAt: nowMs,
      summary: this.getLocalCloudSummary(nowMs),
      data: cloneSaveForCloud(this.state),
    };
  }

  private async pushCloud(
    provider: ICloudSaveProvider,
    expectedRevision: number,
    nowMs: number,
  ): Promise<CloudSyncResult> {
    const meta = ensureCloudMeta(this.state, nowMs);
    const hashAtPush = calcSaveHash(this.state);
    const envelope = this.buildCloudEnvelope(nowMs, meta.deviceId);
    try {
      const r = await provider.push(envelope.uid, envelope, expectedRevision);
      if (r.ok) {
        meta.syncedRevision = r.revision;
        meta.syncedHash = hashAtPush;
        meta.lastSyncAt = nowMs;
        meta.pendingPush = false;
        this.pendingCloudRemote = null;
        this.persist(true);
        return { status: 'pushed', message: '已上传云端', local: envelope.summary };
      }
      if (r.reason === 'conflict') {
        this.pendingCloudRemote = r.remote;
        return {
          status: 'conflict',
          message: '云存档有冲突，请选择保留哪一份',
          local: envelope.summary,
          remote: r.remote.summary,
        };
      }
      meta.pendingPush = true;
      this.persist(false);
      return { status: 'offline', message: '云服务暂不可用，已记录待同步', local: envelope.summary };
    } catch {
      meta.pendingPush = true;
      this.persist(false);
      return { status: 'offline', message: '网络异常，已记录待同步', local: envelope.summary };
    }
  }

  /** 用云端存档替换本地存档并立即落盘（覆盖前调用方必须已完成确认） */
  private applyCloudSave(remote: CloudSaveEnvelope, nowMs: number): void {
    const oldMeta = ensureCloudMeta(this.state, nowMs);
    const lastActive = this.state.lastActiveAt ?? 0;
    const { save } = migrateSave(JSON.parse(JSON.stringify(remote.data)), nowMs);
    save.cloud = {
      ...oldMeta,
      syncedRevision: remote.revision,
      syncedHash: '',
      lastSyncAt: nowMs,
      pendingPush: false,
    };
    // 保留较新的活跃时间，防止覆盖后误触发时间回退保护
    save.lastActiveAt = Math.max(lastActive, save.lastActiveAt ?? 0);
    this.state = save;
    this.persist(true);
    this.state.cloud!.syncedHash = calcSaveHash(this.state);
    this.pendingCloudRemote = null;
    this.persist(true);
  }

  /**
   * 云存档同步（失败不影响游戏）。冲突时不覆盖任何一方，返回双方摘要等待玩家决议。
   */
  async syncCloud(provider: ICloudSaveProvider, nowMs: number = TimeService.now()): Promise<CloudSyncResult> {
    if (!provider.isAvailable()) {
      return { status: 'offline', message: '云服务暂未开放' };
    }
    const meta = ensureCloudMeta(this.state, nowMs);
    const uid = this.state.uid ?? 'local';
    let remote: CloudSaveEnvelope | null;
    try {
      remote = await provider.pull(uid);
    } catch {
      return { status: 'offline', message: '网络异常，已记录待同步' };
    }

    const decision = decideSync(this.state, remote, calcSaveHash(this.state));
    switch (decision) {
      case 'noop':
        meta.lastSyncAt = nowMs;
        return { status: 'noop', message: '已是最新', local: this.getLocalCloudSummary(nowMs) };
      case 'pull':
        this.applyCloudSave(remote!, nowMs);
        return { status: 'pulled', message: '已从云端恢复', local: this.getLocalCloudSummary(nowMs) };
      case 'push':
        return this.pushCloud(provider, remote?.revision ?? 0, nowMs);
      default:
        this.pendingCloudRemote = remote;
        return {
          status: 'conflict',
          message: '云存档有冲突，请选择保留哪一份',
          local: this.getLocalCloudSummary(nowMs),
          remote: remote?.summary,
        };
    }
  }

  /** 冲突决议：'local' 用本地覆盖云端；'cloud' 用云端覆盖本地 */
  async resolveCloudConflict(
    provider: ICloudSaveProvider,
    choice: 'local' | 'cloud',
    nowMs: number = TimeService.now(),
  ): Promise<CloudSyncResult> {
    if (!provider.isAvailable()) return { status: 'offline', message: '云服务暂未开放' };
    let remote = this.pendingCloudRemote;
    if (!remote) {
      try {
        remote = await provider.pull(this.state.uid ?? 'local');
      } catch {
        return { status: 'offline', message: '网络异常，请稍后重试' };
      }
    }
    if (!remote) {
      return this.pushCloud(provider, 0, nowMs);
    }
    if (choice === 'cloud') {
      this.applyCloudSave(remote, nowMs);
      return { status: 'pulled', message: '已使用云端存档覆盖本地', local: this.getLocalCloudSummary(nowMs) };
    }
    return this.pushCloud(provider, remote.revision, nowMs);
  }

  /** 上报两榜分值（节流 + 合法性校验），返回本次实际上报的榜单 */
  async submitRankScores(
    provider: IRankProvider,
    nowMs: number = TimeService.now(),
    force = false,
  ): Promise<RankBoardId[]> {
    if (!provider.isAvailable()) return [];
    const meta = ensureCloudMeta(this.state, nowMs);
    const uid = this.state.uid ?? 'local';
    const name = this.state.profile?.name ?? '无名主公';
    const weekKey = getRankWeekKey(nowMs);
    const scores = this.getRankScores();
    const submitted: RankBoardId[] = [];
    for (const board of RANK_BOARDS) {
      const score = scores[board];
      if (!shouldSubmitRank(meta, board, score, nowMs, force)) continue;
      try {
        const ok = await provider.submitScore(board, { uid, name, score, weekKey, at: nowMs });
        if (ok) {
          meta.lastSubmit[board] = { score, at: nowMs };
          submitted.push(board);
        }
      } catch {
        // 弱网：静默跳过，下次重试
      }
    }
    if (submitted.length > 0) this.persist(false);
    return submitted;
  }

  /** 结算上一周两榜奖励（邮件幂等发放），返回本次新发放的邮件数 */
  async settleLastWeekRank(provider: IRankProvider, nowMs: number = TimeService.now()): Promise<number> {
    if (!provider.isAvailable()) return 0;
    const meta = ensureCloudMeta(this.state, nowMs);
    const uid = this.state.uid ?? 'local';
    const lastWeek = getRankWeekKey(nowMs) - 1;
    let sent = 0;
    for (const board of RANK_BOARDS) {
      if ((meta.settledWeek[board] ?? 0) >= lastWeek) continue;
      let my: { rank: number; score: number } | null;
      try {
        my = await provider.fetchMy(board, uid, lastWeek);
      } catch {
        continue; // 查询失败不标记已结算，下次重试
      }
      meta.settledWeek[board] = lastWeek;
      const reward = my ? getRankReward(my.rank) : null;
      if (my && reward) {
        const mail = buildRankRewardMail(board, lastWeek, uid, my.rank, reward, nowMs);
        if (deliverMailToSave(this.state, this.resources, mail, nowMs)) sent += 1;
      }
    }
    this.persist(true);
    return sent;
  }

  // ==================== M4-4.2 书院研究 ====================

  getResearchSummary(): ResearchSummary {
    return buildResearchSummary(this.state, this.resources);
  }

  /** 研究升一级（即时生效，成功后立即落盘） */
  researchUpgrade(id: ResearchId): ResearchActionResult {
    const res = upgradeResearch(this.state, this.resources, id);
    if (res.ok) this.persist(true);
    return res;
  }

  /** 战斗开局读取的研究加成 */
  getResearchBattleBonus(): ResearchBattleBonus {
    return getResearchBattleBonus(this.state);
  }

  // ==================== M4-4.3 兵营与守城兵 ====================

  getBarracksSummary(): BarracksSummary {
    return buildBarracksSummary(this.state);
  }

  trainTroops(id: TroopId, quantity: number): BarracksActionResult {
    const res = trainTroops(this.state, this.resources, id, quantity);
    if (res.ok) this.persist(true);
    return res;
  }

  setTroopCarry(id: TroopId, qty: number): BarracksActionResult {
    const res = setCarry(this.state, id, qty);
    if (res.ok) this.persist(true);
    return res;
  }

  autoCarryTroops(): BarracksActionResult {
    const res = autoCarryBest(this.state);
    this.persist(true);
    return res;
  }

  clearTroopCarry(): BarracksActionResult {
    const res = clearCarry(this.state);
    this.persist(true);
    return res;
  }

  /** 战斗开局：扣除携带的守城兵并立即落盘，返回开局护盾比例 */
  consumeTroopsForBattle(): { shieldPct: number; troopCount: number } {
    const r = consumeForBattle(this.state);
    this.persist(true);
    return { shieldPct: r.shieldPct, troopCount: r.troopCount };
  }

  // ==================== M4-4.7 商城、首充、月卡与 VIP ====================

  getShopSummary(nowMs: number = TimeService.now()): ShopSummary {
    return buildShopSummary(this.state, nowMs);
  }

  /**
   * 发起购买：校验 → 下单 → 支付 → 落盘 PAID → 幂等发货。
   * 取消/失败不发货；异常时订单保留，由 reconcileOrders 补发。
   */
  async purchaseProduct(
    provider: IPaymentProvider | null,
    productId: string,
    nowMs: number = TimeService.now(),
  ): Promise<ShopActionResult> {
    if (!provider || !provider.isAvailable()) return { ok: false, message: '支付暂未开放' };
    const orderable = checkProductOrderable(this.state, productId, nowMs);
    if (!orderable.ok) return orderable;
    if (this.purchasing) return { ok: false, message: '支付处理中，请稍候' };
    const product = PRODUCT_MAP[productId];

    this.purchasing = true;
    try {
      const created = await provider.createOrder(productId, product.priceFen);
      if (!created.ok) return { ok: false, message: created.message || '下单失败' };
      createOrderRecord(this.state, created.orderId, productId, nowMs);
      this.persist(true);

      const pay = await provider.pay(created.orderId);
      if (pay.status === 'cancelled') {
        setOrderStatus(this.state, created.orderId, 'CLOSED');
        this.persist(true);
        return { ok: false, message: '支付已取消' };
      }
      if (pay.status === 'failed') {
        // 失败回执不一定代表未扣款：订单保持 CREATED，掉单由 reconcileOrders 以服务端确认为准
        this.persist(true);
        return { ok: false, message: pay.message || '支付失败' };
      }
      setOrderStatus(this.state, created.orderId, 'PAID');
      this.persist(true);
      const res = deliverOrder(this.state, this.resources, created.orderId, nowMs);
      this.persist(true);
      return res;
    } catch {
      return { ok: false, message: '网络异常，如已扣款将自动补发' };
    } finally {
      this.purchasing = false;
    }
  }

  /** 掉单补发：以 Provider（服务端）确认已支付的订单为准，补发本地未发货的；开关关闭时也照常执行 */
  async reconcileOrders(provider: IPaymentProvider | null, nowMs: number = TimeService.now()): Promise<number> {
    if (!provider || !provider.isAvailable()) return 0;
    let paid: Array<{ orderId: string; productId: string; priceFen: number }>;
    try {
      paid = await provider.listPaidOrders();
    } catch {
      return 0;
    }
    let delivered = 0;
    for (const p of paid) {
      if (!PRODUCT_MAP[p.productId]) continue;
      if (this.state.shop?.deliveredOrderIds?.includes(p.orderId)) continue;
      createOrderRecord(this.state, p.orderId, p.productId, nowMs, 'PAID');
      setOrderStatus(this.state, p.orderId, 'PAID');
      const res = deliverOrder(this.state, this.resources, p.orderId, nowMs);
      if (res.ok) delivered += 1;
    }
    if (delivered > 0) this.persist(true);
    return delivered;
  }

  claimMonthCard(): ShopActionResult {
    const res = claimMonthCardDaily(this.state, this.resources);
    if (res.ok) this.persist(true);
    return res;
  }

  claimVipDailyGift(): ShopActionResult {
    const res = claimVipDaily(this.state, this.resources);
    if (res.ok) this.persist(true);
    return res;
  }

  claimFirstCharge(): ShopActionResult {
    const res = claimFirstChargeBonus(this.state, this.resources);
    if (res.ok) this.persist(true);
    return res;
  }

  buyExchange(id: string): ShopActionResult {
    const res = buyExchangeItem(this.state, this.resources, id);
    if (res.ok) this.persist(true);
    return res;
  }

  /** 看广告领元宝：先校验次数 → 展示广告 → 仅完整观看后扣次数发奖（失败/中途关闭不扣次数） */
  async claimAdGem(nowMs: number = TimeService.now()): Promise<ShopActionResult> {
    const pre = canClaimAdGem(this.state, nowMs);
    if (!pre.ok) return pre;
    const ad = await showRewardedVideo('shop_ad_gem');
    if (!ad.completed) return { ok: false, message: ad.reason ?? '广告未播放完成，未消耗次数' };
    const res = grantAdGem(this.state, this.resources, nowMs);
    if (res.ok) this.persist(true);
    return res;
  }

  // ==================== M4-4.8 战令（新官上任） ====================

  getPassSummary(nowMs: number = TimeService.now()): PassSummary {
    return buildPassSummary(this.state, this.resources, nowMs);
  }

  claimPassRewardAt(track: 'free' | 'paid', level: number): PassActionResult {
    const res = claimPassReward(this.state, this.resources, track, level);
    if (res.ok) this.persist(true);
    return res;
  }

  claimAllPassRewards(): PassActionResult {
    const res = claimAllPass(this.state, this.resources);
    if (res.ok) this.persist(true);
    return res;
  }

  /** 元宝买级（不涉及真钱，付费开关关闭时也可用） */
  buyPassLevelWithGem(): PassActionResult {
    const res = buyPassLevel(this.state, this.resources);
    if (res.ok) this.persist(true);
    return res;
  }

  /** 购买本赛季进阶令：走 4.7 订单流程（付费开关、支付提供者、幂等发货、掉单补发全部复用） */
  async purchasePassToken(provider: IPaymentProvider | null): Promise<ShopActionResult> {
    const pass = ensurePassToday(this.state, this.resources);
    if (pass.paid) return { ok: false, message: '进阶令已激活' };
    return this.purchaseProduct(provider, PASS_PRODUCT_ID);
  }

  // ==================== M4-4.9 活动框架 ====================

  getActivitySummary(id: string, nowMs: number = TimeService.now()): ActivitySummary | null {
    const sum = buildActivitySummary(this.state, this.resources, id, nowMs);
    return sum;
  }

  /** 首页入口列表（仅活动期/领奖期）；顺带结算已结束的活动（邮件兜底，幂等） */
  getActivityEntries(nowMs: number = TimeService.now()): ActivityEntry[] {
    const r = buildActivityEntries(this.state, this.resources, nowMs);
    if (r.dirty) this.persist(false);
    return r.entries;
  }

  claimActivityTaskReward(id: string, taskId: string): ActivityActionResult {
    const res = claimActivityTask(this.state, this.resources, id, taskId);
    if (res.ok) this.persist(true);
    return res;
  }

  claimActivityMilestoneReward(id: string, points: number): ActivityActionResult {
    const res = claimActivityMilestone(this.state, this.resources, id, points);
    if (res.ok) this.persist(true);
    return res;
  }

  claimAllActivityRewards(id: string): ActivityActionResult {
    const res = claimAllActivity(this.state, this.resources, id);
    if (res.ok) this.persist(true);
    return res;
  }
}
