import { GACHA_LEVEL_REWARDS, GACHA_MILESTONE_REWARDS } from './configs/GachaConfigs.ts';
import { HERO_MAP } from './configs/HeroConfigs.ts';
import {
  calcWallStats,
  getHeroLevelUpCost,
  getStarUpSoulCost,
  getTierBreakCost,
  needsTierBreakthrough,
} from './meta/GrowthSystem.ts';
import { marketHasRedDot } from './meta/MarketSystem.ts';
import { activityHasRedDot } from './meta/ActivitySystem.ts';
import { passHasRedDot } from './meta/BattlePassSystem.ts';
import { shopHasRedDot } from './meta/ShopSystem.ts';
import { getCurrentGuideTask } from './meta/StageManager.ts';
import { RedDotSystem } from './RedDotSystem.ts';
import { TimeService } from './TimeService.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';

const SYNTH_THRESHOLDS: Record<'R' | 'SR' | 'SSR', number> = {
  R: 20,
  SR: 40,
  SSR: 80,
};

const GACHA_MILESTONES = [10, 30, 60, 100, 200];

/**
 * 构建并绑定 P0 全量树状红点规则（零轮询，订阅 store / resources / dailyReset）
 */
export function createP0RedDotSystem(store: PlayerStore): {
  system: RedDotSystem;
  dispose: () => void;
} {
  const sys = new RedDotSystem();

  // ---------------- 主线 Tab 叶子 ----------------
  sys.registerLeaf(
    'tab.stage.chest',
    () => {
      const s = store.data;
      const chapters = Math.floor((s.maxClearedStage ?? 0) / 5);
      let count = 0;
      for (let ch = 1; ch <= chapters; ch++) {
        if (!s.stage?.chapterChestClaimed?.[String(ch)]) count += 1;
      }
      return count;
    },
    ['stage', 'store'],
  );

  sys.registerLeaf(
    'tab.stage.idle_full',
    () => {
      const s = store.data;
      const safeMs = TimeService.getSafeOfflineMs(
        s.lastIdleClaimMs,
        s.lastActiveAt ?? 0,
        TimeService.now(),
        12,
      );
      // 累积 ≥ 4 小时提醒领取
      return safeMs >= 4 * 3600_000 ? 1 : 0;
    },
    ['idle', 'app_show', 'store'],
  );

  sys.registerLeaf(
    'tab.stage.sweep_ready',
    () => {
      const tokens = store.resources.get('sweep_token');
      if (tokens <= 0) return 0;
      const stars = store.data.stage?.stars ?? {};
      const hasThreeStar = Object.values(stars).some((v) => v === 3);
      return hasThreeStar ? 1 : 0;
    },
    ['resource', 'stage', 'daily_reset', 'store'],
  );

  sys.registerLeaf(
    'tab.stage.guide_task',
    () => {
      const task = getCurrentGuideTask(store.data);
      return task && task.completed ? 1 : 0;
    },
    ['stage', 'hero', 'gacha', 'wall', 'store'],
  );

  sys.registerParent('tab.stage', [
    'tab.stage.chest',
    'tab.stage.idle_full',
    'tab.stage.sweep_ready',
    'tab.stage.guide_task',
  ]);

  // ---------------- 门客 Tab 叶子（落实防板凳红点疲劳） ----------------
  sys.registerLeaf(
    'tab.hero.lineup_empty',
    () => {
      const s = store.data;
      const ownedCount = Object.keys(s.heroes).length;
      return s.team.length < 5 && ownedCount > s.team.length ? 1 : 0;
    },
    ['hero', 'store'],
  );

  sys.registerLeaf(
    'tab.hero.deployed_upgrade',
    () => {
      const s = store.data;
      const coin = store.resources.get('coin');
      const food = store.resources.get('food');
      let count = 0;
      // 严格只检查已上阵英雄，防止板凳英雄导致红点永远消不掉
      for (const hid of s.team) {
        const hs = s.heroes[hid];
        if (!hs || needsTierBreakthrough(hs)) continue;
        const cost = getHeroLevelUpCost(hs.level);
        if (coin >= cost.coin && food >= cost.food) count += 1;
      }
      return count;
    },
    ['resource', 'hero', 'store'],
  );

  sys.registerLeaf(
    'tab.hero.deployed_tier',
    () => {
      const s = store.data;
      const coin = store.resources.get('coin');
      const tierToken = store.resources.get('tier_token');
      let count = 0;
      for (const hid of s.team) {
        const hs = s.heroes[hid];
        if (!hs || !needsTierBreakthrough(hs)) continue;
        const cost = getTierBreakCost(hs.tier);
        if (coin >= cost.coin && tierToken >= cost.tierToken) count += 1;
      }
      return count;
    },
    ['resource', 'hero', 'store'],
  );

  sys.registerLeaf(
    'tab.hero.any_star',
    () => {
      const s = store.data;
      if ((s.maxClearedStage ?? 0) < 2) return 0; // 通关 1-2 解锁升星
      const anySoul = store.resources.get('any_soul');
      let count = 0;
      for (const hs of Object.values(s.heroes)) {
        const cfg = HERO_MAP[hs.id];
        const cost = getStarUpSoulCost(hs.stars);
        if (!cfg || !cost) continue;
        const heroSoul = store.resources.get(`soul_${hs.id}`);
        const factionSoul = store.resources.get(`faction_soul_${cfg.faction}`);
        if (heroSoul >= cost.heroSoul && factionSoul >= cost.factionSoul && anySoul >= cost.anySoul) {
          count += 1;
        }
      }
      return count;
    },
    ['resource', 'hero', 'stage', 'store'],
  );

  sys.registerLeaf(
    'tab.hero.any_new',
    () => {
      let count = 0;
      for (const hs of Object.values(store.data.heroes)) {
        if (hs.isNew) count += 1;
      }
      return count;
    },
    ['hero', 'store'],
  );

  sys.registerLeaf(
    'tab.hero.lore_bond',
    () => {
      const summary = store.getLoreBondSummary();
      return summary.totalClaimableGem > 0 ? 1 : 0;
    },
    ['hero', 'store'],
  );

  sys.registerLeaf(
    'tab.hero.codex',
    () => {
      const summary = store.getCodexSummary();
      return summary.totalClaimableCount > 0 ? 1 : 0;
    },
    ['hero', 'stage', 'store'],
  );

  sys.registerLeaf(
    'tab.hero.master',
    () => {
      const summary = store.getHeroMasterSummary();
      return summary.totalClaimableStages > 0 ? 1 : 0;
    },
    ['hero', 'store'],
  );

  sys.registerParent('tab.hero', [
    'tab.hero.lineup_empty',
    'tab.hero.deployed_upgrade',
    'tab.hero.deployed_tier',
    'tab.hero.any_star',
    'tab.hero.any_new',
    'tab.hero.lore_bond',
    'tab.hero.codex',
    'tab.hero.master',
  ]);

  // ---------------- 招贤 Tab 叶子 ----------------
  sys.registerLeaf(
    'tab.gacha.free',
    () => {
      const todayKey = TimeService.getBeijingDayKey();
      const usedDay = store.data.gacha?.freeUsedDayKey ?? 0;
      return usedDay < todayKey ? 1 : 0;
    },
    ['gacha', 'daily_reset', 'store'],
  );

  sys.registerLeaf(
    'tab.gacha.token',
    () => (store.resources.get('recruit_token') >= 1 ? 1 : 0),
    ['resource', 'gacha', 'store'],
  );

  sys.registerLeaf(
    'tab.gacha.milestone',
    () => {
      const total = store.data.gacha?.totalPulls ?? store.data.totalPulls ?? 0;
      const claimed = store.data.gacha?.milestoneClaimed ?? store.data.claimedMilestones ?? [];
      let count = 0;
      for (const m of GACHA_MILESTONE_REWARDS) {
        if (total >= m.pulls && !claimed.includes(m.pulls)) count += 1;
      }
      return count;
    },
    ['gacha', 'store'],
  );

  sys.registerLeaf(
    'tab.gacha.level_reward',
    () => {
      const lv = store.data.gacha?.level ?? 1;
      const claimed = store.data.gacha?.levelRewardClaimed ?? [];
      let count = 0;
      for (const r of GACHA_LEVEL_REWARDS) {
        if (lv >= r.level && !claimed.includes(r.level)) count += 1;
      }
      return count;
    },
    ['gacha', 'store'],
  );

  sys.registerParent('tab.gacha', ['tab.gacha.free', 'tab.gacha.token', 'tab.gacha.milestone', 'tab.gacha.level_reward']);

  // ---------------- 城墙 Tab（通关 1-2 未解锁守卫） ----------------
  sys.registerLeaf(
    'tab.wall.upgrade',
    () => {
      const stats = calcWallStats(store.data.wallLevel);
      return store.resources.get('coin') >= stats.upgradeGold ? 1 : 0;
    },
    ['resource', 'stage', 'store'],
  );

  sys.registerLeaf(
    'tab.wall.nobility',
    () => (store.canPromoteNobility().canPromote ? 1 : 0),
    ['resource', 'stage', 'store'],
  );

  sys.registerLeaf(
    'tab.wall.salary',
    () => (store.canClaimNobilitySalary() ? 1 : 0),
    ['store', 'daily_reset', 'app_show'],
  );

  sys.registerParent(
    'tab.wall',
    ['tab.wall.upgrade', 'tab.wall.nobility', 'tab.wall.salary'],
    () => (store.data.maxClearedStage ?? 0) >= 2,
  );

  // ---------------- 城镇 Tab（通关 1-3 未解锁守卫，P0 恒为 0） ----------------
  // ---------------- 城镇 Tab 叶子（通关 1-3 解锁守卫） ----------------
  sys.registerLeaf(
    'tab.town.collect',
    () => {
      const s = store.getTownSummary();
      return s.hasReadyToCollect ? 1 : 0;
    },
    ['stage', 'store'],
  );
  sys.registerLeaf(
    'tab.town.research',
    () => (store.getResearchSummary().hasRedDot ? 1 : 0),
    ['resource', 'store'],
  );
  sys.registerParent('tab.town', ['tab.town.collect', 'tab.town.research'], () => (store.data.maxClearedStage ?? 0) >= 3);

  // ---------------- 首页右侧功能红点（M4-4.4 日常 / 签到） ----------------
  sys.registerLeaf(
    'hall.daily',
    () => (store.getDailyTaskSummary().totalClaimable > 0 ? 1 : 0),
    ['daily_reset', 'stage', 'hero', 'gacha', 'wall', 'idle', 'store'],
  );
  sys.registerLeaf(
    'hall.signin',
    () => (store.getSigninSummary().totalClaimable > 0 ? 1 : 0),
    ['daily_reset', 'store'],
  );
  sys.registerLeaf(
    'hall.activity',
    () => (activityHasRedDot(store.data) ? 1 : 0),
    ['daily_reset', 'store'],
  );
  sys.registerLeaf(
    'hall.pass',
    () => (passHasRedDot(store.data) ? 1 : 0),
    ['daily_reset', 'store'],
  );
  sys.registerLeaf(
    'hall.shop',
    () => (shopHasRedDot(store.data) ? 1 : 0),
    ['daily_reset', 'store'],
  );
  sys.registerLeaf(
    'hall.market',
    () => (marketHasRedDot(store.data) ? 1 : 0),
    ['daily_reset', 'store'],
  );
  sys.registerLeaf(
    'hall.mail',
    () => (store.getMailSummary().redDotCount > 0 ? 1 : 0),
    ['store'],
  );

  // ---------------- 背包入口红点 ----------------
  sys.registerLeaf(
    'entry.bag',
    () => {
      const s = store.data;
      // 可开启礼包
      for (const amt of Object.values(s.bag ?? {})) {
        if (amt > 0) return 1;
      }
      // 未拥有英雄的魂达到合成门槛
      for (const [soulKey, amt] of Object.entries(s.souls ?? {})) {
        if (!soulKey.startsWith('soul_')) continue;
        const heroId = soulKey.slice(5);
        if (s.heroes[heroId]) continue;
        const cfg = HERO_MAP[heroId];
        if (cfg && amt >= SYNTH_THRESHOLDS[cfg.rarity]) return 1;
      }
      return 0;
    },
    ['resource', 'hero', 'store'],
  );

  // 绑定事件源：零每帧轮询
  const unsubStore = store.subscribe(() => {
    sys.recalcByEvent('store');
    sys.recalcByEvent('stage');
  });
  const unsubRes = store.resources.onChange(() => sys.recalcByEvent('resource'));
  const unsubDaily = store.onDailyReset(() => sys.recalcByEvent('daily_reset'));
  const unsubLife = store.onLifecycle((evt) => {
    if (evt === 'app_show') sys.recalcByEvent('app_show');
  });

  sys.recalcAll();

  return {
    system: sys,
    dispose: () => {
      unsubStore();
      unsubRes();
      unsubDaily();
      unsubLife();
    },
  };
}
