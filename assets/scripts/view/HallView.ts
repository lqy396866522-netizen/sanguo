import { Label, Node, Vec3 } from 'cc';
import { HERO_MAP } from '../core/configs/HeroConfigs.ts';
import type { RouteTarget } from '../core/configs/ResourceSourceConfigs.ts';
import { getChapterThemeIndex, getStageConfig, STAGE_CONFIGS } from '../core/configs/StageConfigs.ts';
import { calcIdleRewards } from '../core/meta/GrowthSystem.ts';
import { ENABLE_GM_DEBUG_PANEL } from '../core/meta/DebugHelper.ts';
import { getCloudProvider } from '../data/CloudService.ts';
import { getPaymentProvider } from '../data/PaymentService.ts';
import { marketHasRedDot } from '../core/meta/MarketSystem.ts';
import {
  getChapterProgress,
  getCurrentGuideTask,
  getStageStars,
  SWEEP_DAILY_LIMIT,
} from '../core/meta/StageManager.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { BreathMode, ButtonFX, ConfettiLayer, IdleBreath } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import { DailyTaskPopup } from './DailyTaskPopup';
import { showDebugPanelPopup } from './DebugPanelPopup';
import { GuideTargetRegistry } from './GuideOverlay';
import { showPlayerInfoPopup, showPowerBreakdownPopup, showStageDetailPopup } from './HallPopups';
import { showIdleRewardPopup } from './IdleRewardPopup';
import { MailPopup } from './MailPopup';
import { ActivityPopup } from './ActivityPopup';
import { BattlePassPopup } from './BattlePassPopup';
import { MarketPopup } from './MarketPopup';
import { ShopPopup, type ShopTab } from './ShopPopup';
import { RankPopup } from './RankPopup';
import type { ModalQueue } from './ModalQueue';
import { SigninPopup } from './SigninPopup';
import {
  attachShineSweep,
  bindThrottleClick,
  createActivityButton,
  createButton,
  createLabel,
  createNode,
  destroyChildren,
  drawBox,
  formatNum,
} from './UIKit';

export type HallRouteAction = 'team' | 'formation' | 'gacha' | 'wall' | 'bag' | 'battle' | 'stage_chest' | 'town';

export interface HallCallbacks {
  modalLayer: Node;
  modalQueue: ModalQueue;
  onStartBattle: (stageId: number) => void;
  onOpenTeam: () => void;
  onRoute: (action: HallRouteAction) => void;
  onToast: (msg: string) => void;
}

/**
 * V1 主线大厅（M1-08 改造）：
 * - 顶部 V1 四货币高清图标 + 玩家信息弹窗 + 战力构成弹窗
 * - 章节 4 进度节点 + 第 5 关章节宝箱
 * - 宣纸关卡画卷（历史星级 + 天时标签 + 关卡详情弹窗）
 * - 线性主线引导任务条（配置驱动，未完成直跳 / 完成领奖切下一条）
 * - 战前 3 步检查（空阵容拦截 / 未满 5 人提醒 / 战力偏低提示支持今日不再提示）
 * - 三星扫荡（单次 / ×10，原子扣扫荡令 + 每日 50 次上限）
 * - 左侧活动列折叠持久化 + 右下角【背包】与【布阵】入口
 */
export class HallView {
  readonly root: Node;
  private store: PlayerStore;
  private cb: HallCallbacks;

  constructor(parent: Node, store: PlayerStore, cb: HallCallbacks) {
    this.store = store;
    this.cb = cb;
    this.root = createNode('HallView', 750, 1214, parent, 0, 60);
    ArtAssetManager.inst.preloadHall();
    this.render();
  }

  /** 打开商城（M4-4.7）；付费开关关闭时自动只显示道具与 VIP */
  private openShop(tab: ShopTab): void {
    new ShopPopup(this.cb.modalLayer, {
      store: this.store,
      provider: getPaymentProvider(),
      modalQueue: this.cb.modalQueue,
      onToast: this.cb.onToast,
      onChanged: () => this.render(),
      initialTab: tab,
    });
  }

  /** 打开活动弹窗（M4-4.9） */
  private openActivity(activityId: string): void {
    new ActivityPopup(this.cb.modalLayer, {
      store: this.store,
      activityId,
      onToast: this.cb.onToast,
      onChanged: () => this.render(),
    });
  }

  /** 打开战令（M4-4.8）；付费开关关闭时自动隐藏进阶轨 */
  private openBattlePass(): void {
    new BattlePassPopup(this.cb.modalLayer, {
      store: this.store,
      provider: getPaymentProvider(),
      modalQueue: this.cb.modalQueue,
      onToast: this.cb.onToast,
      onChanged: () => this.render(),
    });
  }

  private handleChallenge(stageId: number): void {
    const check = this.store.checkPreBattle(stageId);
    if (check.ok) {
      this.cb.onStartBattle(stageId);
      return;
    }

    if (check.warningKind === 'empty') {
      this.cb.onToast(check.message ?? '请先布阵');
      this.cb.onOpenTeam();
      return;
    }

    if (check.warningKind === 'not_full') {
      this.cb.modalQueue.showConfirm({
        title: '阵容未满员',
        content: check.message ?? '还有门客未上阵，是否先前往布阵？',
        confirmText: '前往布阵',
        cancelText: '继续挑战',
        onConfirm: () => this.cb.onOpenTeam(),
        onCancel: () => this.cb.onStartBattle(stageId),
      });
      return;
    }

    if (check.warningKind === 'low_power') {
      this.cb.modalQueue.showConfirm({
        title: '战力偏低提示',
        content: check.message ?? '当前战力低于推荐 70%，是否先去提升战力？',
        confirmText: '仍要挑战',
        cancelText: '去提升',
        confirmKey: `low_power_stage_${stageId}`,
        allowSkipToday: true,
        onConfirm: () => this.cb.onStartBattle(stageId),
        onCancel: () => {
          showPowerBreakdownPopup(this.cb.modalLayer, this.store, (route) => this.cb.onRoute(route));
        },
      });
    }
  }

  private handleSweep(stageId: number, times: number): void {
    const res = this.store.sweepStage(stageId, times);
    if (res.ok && res.rewards) {
      AudioManager.inst.playSfx('sfx_coin', 0.85);
      ConfettiLayer.burst(this.root, new Vec3(0, -190, 0), 26);
      this.cb.modalQueue.showSummary({
        title: `扫荡成功 ×${res.times}`,
        subtitle: getStageConfig(stageId).name,
        items: Object.entries(res.rewards).map(([resourceId, amount]) => ({ resourceId, amount })),
      });
      this.render();
    } else if (res.missingId === 'sweep_token') {
      this.cb.modalQueue.showResourceShortage({
        resourceId: 'sweep_token',
        currentAmount: res.currentAmount ?? 0,
        requiredAmount: res.requiredAmount ?? times,
        maxClearedStage: this.store.data.maxClearedStage,
        onRoute: (target: RouteTarget) => this.handleSourceRoute(target),
      });
    } else {
      this.cb.onToast(res.message);
    }
  }

  private handleSourceRoute(target: RouteTarget): void {
    if (target === 'gacha' || target === 'gacha_shop') this.cb.onRoute('gacha');
    else if (target === 'hall_idle' || target === 'hall_stage' || target === 'hall_sweep') this.render();
    else this.cb.onToast('该途径将在后续里程碑开放');
  }

  render(): void {
    destroyChildren(this.root);
    const data = this.store.data;
    const stage = getStageConfig(data.currentStage);
    const power = this.store.getTeamPower();
    const idlePreview = this.store.getIdlePreview();
    const chapterProg = getChapterProgress(data, stage.chapter);
    const stageStars = getStageStars(data, stage.id);
    const guideTask = getCurrentGuideTask(data);
    const profile = data.profile;

    // 0. 极简 Q 版古风背景
    const bgImg = createNode('HallBgImg', 750, 1334, this.root, 0, -60);
    void ArtAssetManager.inst.applyToNode(bgImg, 'resources', 'art/hall/bg_hall_main');

    // 1. 顶部状态栏（头像可点 + 战力可点 + V1 四货币高清图标）
    const topBar = createNode('TopBar', 720, 114, this.root, 0, 532);

    const avaBtn = createNode('LordAvaBtn', 118, 118, topBar, -300, 2);
    avaBtn.addComponent(ButtonFX);
    const lordAva = createNode('LordAva', 90, 90, avaBtn, 0, -2);
    if (profile?.avatar && profile.avatar !== 'hud_avatar_lord' && HERO_MAP[profile.avatar]) {
      void ArtAssetManager.inst.applyToNode(lordAva, 'resources', `art/heroes/hero_${profile.avatar}`);
    } else {
      void ArtAssetManager.inst.applyToNode(lordAva, 'resources', 'art/icons/hud_avatar_lord');
    }
    const lordFrame = createNode('LordFrame', 114, 114, avaBtn, 0, 0);
    void ArtAssetManager.inst.applyToNode(lordFrame, 'resources', 'art/icons/hud_avatar_frame');
    bindThrottleClick(avaBtn, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      showPlayerInfoPopup(this.cb.modalLayer, this.store, this.cb.modalQueue, this.cb.onToast, () => this.render());
    });

    if (ENABLE_GM_DEBUG_PANEL) {
      createButton('GM测试', 88, 34, '#0284C7', '#FEF08A', this.root, -296, 442, () => {
        AudioManager.inst.playSfx('sfx_click', 0.7);
        showDebugPanelPopup(this.cb.modalLayer, this.store, this.cb.modalQueue, this.cb.onToast, () => this.render());
      }, 15);
    }

    // 战力胶囊（点击弹战力构成）
    const powerPill = createNode('PowerPill', 210, 38, topBar, -134, 24);
    powerPill.addComponent(ButtonFX);
    drawBox(powerPill, 210, 38, '#2C1914', 19, '#B88B5A', 1.2, 165);
    const powIcon = createNode('PowIcon', 36, 36, powerPill, -84, 0);
    void ArtAssetManager.inst.applyToNode(powIcon, 'resources', 'art/icons/icon_power');
    createLabel(formatNum(power), 23, '#FEF08A', powerPill, 14, 0, 140, Label.HorizontalAlign.LEFT, '#3B1A08', 3.5, true);
    bindThrottleClick(powerPill, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      showPowerBreakdownPopup(this.cb.modalLayer, this.store, (route) => this.cb.onRoute(route));
    });

    // 昵称与主线进度
    createLabel(
      `${profile?.name ?? '主公'}  ·  主线 ${data.maxClearedStage}/${STAGE_CONFIGS.length}`,
      18,
      '#FFFFFF',
      topBar,
      190,
      24,
      280,
      Label.HorizontalAlign.RIGHT,
      '#2B160C',
      3,
      true,
    );

    // 顶部 4 货币条（正式切换 V1 高清图标：铜钱 / 元宝 / 粮草 / 将符）
    const currencies: Array<{ id: string; icon: string; val: string; x: number }> = [
      { id: 'coin', icon: 'icon_gold', val: formatNum(this.store.resources.get('coin')), x: -175 },
      { id: 'gem', icon: 'icon_gem', val: formatNum(this.store.resources.get('gem')), x: -35 },
      { id: 'food', icon: 'icon_food', val: formatNum(this.store.resources.get('food')), x: 105 },
      { id: 'tier_token', icon: 'icon_tier_token', val: formatNum(this.store.resources.get('tier_token')), x: 245 },
    ];
    for (const c of currencies) {
      const pill = createNode(`Cur_${c.id}`, 132, 34, topBar, c.x, -26);
      pill.addComponent(ButtonFX);
      drawBox(pill, 132, 34, '#1B1528', 17, undefined, 0, 145);
      const ic = createNode('Ic', 34, 34, pill, -46, 0);
      void ArtAssetManager.inst.applyToNode(ic, 'resources', `art/icons/${c.icon}`);
      createLabel(c.val, 18, '#FFFFFF', pill, 14, 0, 86, Label.HorizontalAlign.LEFT, '#24120A', 3, true);
      bindThrottleClick(pill, () => {
        AudioManager.inst.playSfx('sfx_click', 0.65);
        this.cb.modalQueue.showResourceShortage({
          resourceId: c.id,
          currentAmount: this.store.resources.get(c.id),
          requiredAmount: this.store.resources.get(c.id) + 1,
          maxClearedStage: data.maxClearedStage,
          onRoute: (target) => this.handleSourceRoute(target),
        });
      });
    }

    // 2. 章节标题牌 + 【!】规则按钮
    const titleCap = createNode('TitleCap', 440, 50, this.root, 0, 438);
    drawBox(titleCap, 440, 50, '#2A1D2B', 25, '#B88B5A', 1.8, 185);
    createLabel(
      `第 ${stage.chapter} 章 · ${stage.name}`,
      24,
      '#FFFBEB',
      titleCap,
      -12,
      0,
      360,
      Label.HorizontalAlign.CENTER,
      '#2E170B',
      3.5,
      true,
    );
    const ruleBtn = createNode('BtnChapterRule', 34, 34, titleCap, 194, 0);
    ruleBtn.addComponent(ButtonFX);
    drawBox(ruleBtn, 34, 34, '#593320', 17, '#FEF08A', 1.5);
    createLabel('!', 20, '#FEF08A', ruleBtn, 0, 0, 30, Label.HorizontalAlign.CENTER, '#2B1408', 2, true);
    bindThrottleClick(ruleBtn, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.cb.modalQueue.showRule({
        title: `第 ${stage.chapter} 章进度规则`,
        content:
          `每章共 5 关：前 4 关首通各得 150 元宝，第 5 关章节 Boss 首通得 200 元宝。\n\n` +
          `通关本章全部 5 关后，可开启右侧章节宝箱，领取：\n招贤令×3 + 元宝×200 + 将符×15 + 阵营魂×5！`,
      });
    });

    // 2.5 章节 4 进度节点 + 第 5 关章节宝箱
    const progBar = createNode('ChapterProgBar', 450, 56, this.root, 0, 376);
    drawBox(progBar, 450, 44, '#1B1528', 22, '#8C6239', 1.2, 155);
    // 轨道底线
    const lineBg = createNode('LineBg', 310, 6, progBar, -34, 0);
    drawBox(lineBg, 310, 6, '#3B2838', 3);
    const fillRatio = Math.min(1, chapterProg.clearedCount / 5);
    if (fillRatio > 0) {
      const fw = Math.max(8, Math.round(310 * fillRatio));
      const lineFill = createNode('LineFill', fw, 6, lineBg, -155 + fw / 2, 0);
      drawBox(lineFill, fw, 6, '#F59E0B', 3);
    }

    chapterProg.nodes.forEach((n, idx) => {
      const nx = -182 + idx * 88;
      const nd = createNode(`ChNode_${n.stageId}`, 44, 44, progBar, nx, 0);
      nd.addComponent(ButtonFX);
      drawBox(nd, 38, 38, n.cleared ? '#D97706' : '#2E1E17', 19, n.cleared ? '#FEF08A' : '#8C6239', 2);
      createLabel(
        n.cleared ? '✓' : `${idx + 1}`,
        18,
        n.cleared ? '#FEF08A' : '#CBD5E1',
        nd,
        0,
        0,
        36,
        Label.HorizontalAlign.CENTER,
        '#2B1408',
        2,
        true,
      );
      bindThrottleClick(nd, () => {
        AudioManager.inst.playSfx('sfx_click', 0.65);
        const cfg = getStageConfig(n.stageId);
        this.cb.onToast(`${cfg.name}：${n.cleared ? `已通关（${n.stars}星）` : '未通关 · 首通元宝 +150'}`);
      });
    });

    // 第 5 关终点章节宝箱
    const chChest = createNode('ChapterChestBtn', 58, 58, progBar, 184, 2);
    chChest.addComponent(ButtonFX);
    const chChestImg = createNode('Img', 52, 52, chChest, 0, 2);
    void ArtAssetManager.inst.applyToNode(chChestImg, 'resources', 'art/hall/hall_idle_chest');
    if (chapterProg.chestCanClaim) {
      const fb = chChestImg.addComponent(IdleBreath);
      fb.mode = BreathMode.Float;
      fb.amp = 3.5;
      fb.period = 1.4;
      const dot = createNode('Dot', 22, 22, chChest, 20, 20);
      void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
    } else if (chapterProg.chestClaimed) {
      createLabel('已领', 14, '#CBD5E1', chChest, 0, -18, 54, Label.HorizontalAlign.CENTER, '#1C100B', 2.5, true);
    } else {
      createLabel(`${chapterProg.clearedCount}/5`, 14, '#FEF08A', chChest, 0, -18, 54, Label.HorizontalAlign.CENTER, '#1C100B', 2.5, true);
    }
    bindThrottleClick(chChest, () => {
      if (chapterProg.chestCanClaim) {
        const res = this.store.claimChapterChest(stage.chapter);
        if (res.ok && res.rewards) {
          AudioManager.inst.playSfx('sfx_coin', 0.9);
          ConfettiLayer.burst(this.root, new Vec3(184, 376, 0), 32);
          this.cb.modalQueue.showSummary({
            title: `第 ${stage.chapter} 章通关宝箱`,
            items: Object.entries(res.rewards).map(([resourceId, amount]) => ({ resourceId, amount })),
          });
          this.render();
          return;
        }
      }
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.cb.modalQueue.showRule({
        title: `第 ${stage.chapter} 章通关宝箱`,
        content:
          `宝箱内容：招贤令×3、元宝×200、将符×15、阵营魂×5\n\n` +
          (chapterProg.chestClaimed
            ? '状态：本章宝箱已领取。'
            : `领取条件：通关第 ${stage.chapter} 章全部 5 关（当前 ${chapterProg.clearedCount}/5）。`),
      });
    });

    // 3. 中央米白宣纸画卷（点击弹「关卡详情」；右上角天时标签；左上角星级）
    const centerFrame = createNode('StageDisplay', 440, 286, this.root, 0, 128);
    const paperMat = createNode('PaperMat', 410, 244, centerFrame, 0, 10);
    drawBox(paperMat, 410, 244, '#F5EDE0', 18, '#D6C2A3', 3, 245);
    const thumbImg = createNode('ChapterThumb', 390, 224, centerFrame, 0, 10);
    void ArtAssetManager.inst.applyToNode(thumbImg, 'resources', `art/hall/hall_chapter_${getChapterThemeIndex(stage.chapter)}`);
    thumbImg.addComponent(ButtonFX);
    bindThrottleClick(thumbImg, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      showStageDetailPopup(this.cb.modalLayer, this.store, stage.id, {
        onChallenge: () => this.handleChallenge(stage.id),
        onSweep: (t) => this.handleSweep(stage.id, t),
      });
    });

    // 画卷左上角：历史星级角标
    const starBadge = createNode('StarBadge', 112, 30, centerFrame, -132, 102);
    drawBox(starBadge, 112, 30, '#1B1528', 15, '#D4A36A', 1.2, 200);
    createLabel(
      stageStars > 0 ? `${'★'.repeat(stageStars)}${'☆'.repeat(3 - stageStars)}` : '首通未破',
      16,
      stageStars === 3 ? '#FACC15' : '#E2E8F0',
      starBadge,
      0,
      0,
      104,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      2,
      true,
    );

    // 画卷右上角：天时标签（可点击看详述）
    const weatherBadge = createNode('WeatherBadge', 118, 30, centerFrame, 130, 102);
    weatherBadge.addComponent(ButtonFX);
    drawBox(weatherBadge, 118, 30, '#0F2942', 15, '#38BDF8', 1.2, 210);
    createLabel(
      `天时·${stage.weatherName ?? '清明'}`,
      16,
      '#7DD3FC',
      weatherBadge,
      0,
      0,
      110,
      Label.HorizontalAlign.CENTER,
      '#082F49',
      2,
      true,
    );
    bindThrottleClick(weatherBadge, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.cb.modalQueue.showRule({
        title: `本关天时：${stage.weatherName ?? '清明'}`,
        content: stage.weatherDesc ?? '天朗气清，无特殊增减益。',
      });
    });

    // 画卷右下角小提示
    const detailHint = createNode('DetailHint', 96, 26, centerFrame, 140, -84);
    drawBox(detailHint, 96, 26, '#1B1528', 13, undefined, 0, 170);
    createLabel('点击查详情', 14, '#FEF08A', detailHint, 0, 0, 90, Label.HorizontalAlign.CENTER);

    // 左右关卡切换箭头（边界置灰提示）
    const canPrev = data.currentStage > 1;
    createButton('◀', 54, 54, canPrev ? '#3B2838' : '#546E7A', canPrev ? '#FDE047' : '#CBD5E1', centerFrame, -200, 10, () => {
      if (!canPrev) {
        this.cb.onToast('已经是第 1 关');
        return;
      }
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.store.selectStage(data.currentStage - 1);
      this.render();
    }, 24);

    const maxUnlocked = Math.min(STAGE_CONFIGS.length, data.maxClearedStage + 1);
    const canNext = data.currentStage < maxUnlocked;
    createButton('▶', 54, 54, canNext ? '#3B2838' : '#546E7A', canNext ? '#FDE047' : '#CBD5E1', centerFrame, 200, 10, () => {
      if (!canNext) {
        this.cb.onToast('通关当前关卡后解锁下一关');
        return;
      }
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.store.selectStage(data.currentStage + 1);
      this.render();
    }, 24);

    // 画卷下方：推荐战力与波次奖励（可点击弹战力构成）
    const isFirst = stage.id > data.maxClearedStage;
    const powerInfoBtn = createNode('StagePowerInfo', 460, 34, this.root, 0, -24);
    powerInfoBtn.addComponent(ButtonFX);
    createLabel(
      isFirst
        ? `共 ${stage.waves.length} 波 · 首通元宝 +${stage.rewardGem} · 推荐战力 ${formatNum(stage.recommendedPower)}`
        : `共 ${stage.waves.length} 波 · 奖励 铜钱${formatNum(stage.rewardGold)} 粮草${stage.rewardExpPill} · 推荐 ${formatNum(stage.recommendedPower)}`,
      17,
      isFirst ? '#FEF08A' : '#FFFFFF',
      powerInfoBtn,
      0,
      0,
      460,
      Label.HorizontalAlign.CENTER,
      '#2E170B',
      3.2,
      true,
    );
    bindThrottleClick(powerInfoBtn, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      showPowerBreakdownPopup(this.cb.modalLayer, this.store, (route) => this.cb.onRoute(route));
    });

    // 4. 线性主线引导任务条（配置驱动）
    if (guideTask) {
      const taskBar = createNode('GuideTaskBar', 520, 62, this.root, 0, -96);
      GuideTargetRegistry.register('guide_task_bar', taskBar);
      taskBar.addComponent(ButtonFX);
      drawBox(
        taskBar,
        520,
        62,
        guideTask.completed ? '#451A03' : '#261812',
        14,
        guideTask.completed ? '#FACC15' : '#B88B5A',
        guideTask.completed ? 2.5 : 1.5,
        225,
      );
      createLabel(
        `任务 ${guideTask.index + 1}/${guideTask.total}：${guideTask.config.title} (${guideTask.progress}/${guideTask.config.target})`,
        17,
        guideTask.completed ? '#FEF08A' : '#F8FAFC',
        taskBar,
        -56,
        12,
        378,
        Label.HorizontalAlign.LEFT,
        '#1C100B',
        2,
        true,
      );
      createLabel(
        `奖励：${guideTask.config.rewardSummary}`,
        15,
        '#86EFAC',
        taskBar,
        -56,
        -14,
        378,
        Label.HorizontalAlign.LEFT,
      );

      const actBadge = createNode('TaskActBadge', 96, 40, taskBar, 198, 0);
      drawBox(actBadge, 96, 40, guideTask.completed ? '#15803D' : '#B45309', 10, '#FEF08A', 1.5);
      createLabel(
        guideTask.completed ? '领取' : '前往',
        18,
        '#FFFFFF',
        actBadge,
        0,
        0,
        88,
        Label.HorizontalAlign.CENTER,
        '#2B1408',
        2,
        true,
      );
      if (guideTask.completed) {
        const dot = createNode('TaskDot', 20, 20, actBadge, 44, 18);
        void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
      }

      bindThrottleClick(taskBar, () => {
        if (guideTask.completed) {
          const res = this.store.claimGuideTask();
          if (res.ok) {
            AudioManager.inst.playSfx('sfx_coin', 0.85);
            ConfettiLayer.burst(this.root, new Vec3(0, -96, 0), 22);
            this.cb.onToast(res.message);
            this.render();
          }
        } else {
          AudioManager.inst.playSfx('sfx_click', 0.7);
          const r = guideTask.config.route;
          if (r === 'battle') this.handleChallenge(data.currentStage);
          else if (r === 'stage_chest') this.cb.onToast('请点击上方章节进度条最右侧的章节宝箱领取！');
          else this.cb.onRoute(r);
        }
      });
    }

    // 5. 左侧活动列 + 可折叠切换箭头
    const comingSoon = (name: string) => this.cb.onToast(`「${name}」即将开放，敬请期待！`);
    const shopSummary = this.store.getShopSummary();
    const passSummary = this.store.getPassSummary();
    // M4-4.9 活动框架：仅活动期/领奖期的活动才出现入口
    const activityEntries = this.store.getActivityEntries();
    const collapsed = Boolean(data.settings?.collapseLeftEvents);
    // 左侧活动按钮个数（决定收起按钮的位置，避免与最后一个按钮重叠）
    let leftActCount = 5;
    if (!collapsed) {
      const leftActs = [
        {
          label: '商城',
          shortTag: '商',
          iconKey: 'act_shop',
          accentHex: '#F59E0B',
          shine: false,
          dot: shopSummary.redDot.any,
          onClick: () => this.openShop('recommend'),
        },
        ...(shopSummary.payEnabled
          ? [
              {
                label: '每日首充',
                shortTag: '充',
                iconKey: 'act_first_charge',
                accentHex: '#EF4444',
                shine: true,
                dot: shopSummary.firstCharge.claimable,
                floatAnim: true,
                onClick: () => this.openShop('recommend'),
              },
            ]
          : []),
        {
          label: '战令',
          shortTag: '令',
          iconKey: 'act_battle_pass',
          accentHex: '#A78BFA',
          shine: false,
          dot: passSummary.redDot,
          onClick: () => this.openBattlePass(),
        },
        ...activityEntries.map((e) => ({
          label: e.name,
          shortTag: e.shortTag,
          iconKey: e.iconKey,
          accentHex: e.accentHex,
          shine: false,
          dot: e.redDot,
          onClick: () => this.openActivity(e.id),
        })),
        { label: '限时冲刺', shortTag: '冲', iconKey: 'act_rush', accentHex: '#F97316', badge: '5天11时', dot: true, onClick: () => comingSoon('限时冲刺') },
        { label: '赛季活动', shortTag: '季', iconKey: 'act_season', accentHex: '#10B981', shine: true, dot: true, onClick: () => comingSoon('赛季活动') },
        { label: '观影宝藏', shortTag: '影', iconKey: 'act_ad_treasure', accentHex: '#38BDF8', dot: true, onClick: () => comingSoon('观影宝藏') },
      ];
      leftActCount = leftActs.length;
      leftActs.forEach((a, i) => {
        createActivityButton(this.root, -306, 336 - i * 102, {
          label: a.label,
          shortTag: a.shortTag,
          iconKey: a.iconKey,
          accentHex: a.accentHex,
          badgeText: a.badge,
          hasRedDot: a.dot,
          shine: a.shine,
          floatAnim: a.floatAnim,
          size: 78,
          onClick: a.onClick,
        });
      });
    }

    const collapseY = collapsed ? 360 : 336 - leftActCount * 102 + 20;
    const collapseBtn = createNode('BtnCollapseLeft', 82, 34, this.root, -306, collapseY);
    collapseBtn.addComponent(ButtonFX);
    drawBox(collapseBtn, 82, 34, '#2A1D2B', 17, '#B88B5A', 1.2, 195);
    createLabel(
      collapsed ? '活动 ▼' : '收起 ▲',
      15,
      '#FEF08A',
      collapseBtn,
      0,
      0,
      78,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      2,
      true,
    );
    bindThrottleClick(collapseBtn, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.store.toggleCollapseLeftEvents();
      this.render();
    });

    // 6. 右侧功能竖列
    const rightStrip = createNode('RightFuncStrip', 92, 446, this.root, 308, 170);
    drawBox(rightStrip, 92, 446, '#1D182C', 46, undefined, 0, 130);

    const dailyHasDot = this.store.getDailyTaskSummary().totalClaimable > 0;
    const signinHasDot = this.store.getSigninSummary().totalClaimable > 0;
    const mailHasDot = this.store.getMailSummary().redDotCount > 0;
    const marketHasDot = marketHasRedDot(this.store.data);
    const rightFuncs = [
      {
        label: '日常',
        shortTag: '日',
        iconKey: 'func_daily',
        accentHex: '#FBBF24',
        dot: dailyHasDot,
        onClick: () => {
          new DailyTaskPopup(this.cb.modalLayer, {
            store: this.store,
            onToast: this.cb.onToast,
            onRoute: (r) => {
              if (r === 'battle') this.handleChallenge(data.currentStage);
              else if (r === 'hall') this.render();
              else this.cb.onRoute(r);
            },
            onChanged: () => this.render(),
          });
        },
      },
      {
        label: '签到',
        shortTag: '签',
        iconKey: 'func_signin',
        accentHex: '#F472B6',
        dot: signinHasDot,
        onClick: () => {
          new SigninPopup(this.cb.modalLayer, {
            store: this.store,
            onToast: this.cb.onToast,
            onChanged: () => this.render(),
          });
        },
      },
      {
        label: '集市',
        shortTag: '市',
        iconKey: 'func_market',
        accentHex: '#34D399',
        dot: marketHasDot,
        onClick: () => {
          new MarketPopup(this.cb.modalLayer, {
            store: this.store,
            modalQueue: this.cb.modalQueue,
            onToast: this.cb.onToast,
            onChanged: () => this.render(),
          });
        },
      },
      {
        label: '邮件',
        shortTag: '邮',
        iconKey: 'func_mail',
        accentHex: '#60A5FA',
        dot: mailHasDot,
        onClick: () => {
          new MailPopup(this.cb.modalLayer, {
            store: this.store,
            onToast: this.cb.onToast,
            onChanged: () => this.render(),
          });
        },
      },
      {
        label: '排行',
        shortTag: '榜',
        iconKey: 'func_rank',
        accentHex: '#C084FC',
        dot: false,
        onClick: () => {
          new RankPopup(this.cb.modalLayer, {
            store: this.store,
            provider: getCloudProvider(),
            modalQueue: this.cb.modalQueue,
            modalLayer: this.cb.modalLayer,
            onToast: this.cb.onToast,
            onChanged: () => this.render(),
          });
        },
      },
    ];
    rightFuncs.forEach((f, i) => {
      createActivityButton(this.root, 308, 340 - i * 86, {
        label: f.label,
        shortTag: f.shortTag,
        iconKey: f.iconKey,
        accentHex: f.accentHex,
        hasRedDot: f.dot,
        size: 70,
        onClick: f.onClick,
      });
    });

    // 7. 三星扫荡操作栏（仅当前关已 3 星通关时展示）
    if (stageStars >= 3) {
      const tokens = this.store.resources.get('sweep_token');
      const usedToday = data.stage?.sweepUsedToday ?? 0;
      const remain = Math.max(0, SWEEP_DAILY_LIMIT - usedToday);
      const multiCount = Math.min(10, Math.max(1, Math.min(tokens, remain)));
      const canOne = tokens >= 1 && remain >= 1;
      const canMulti = tokens >= 2 && remain >= 2;

      const sweepRow = createNode('SweepRow', 410, 74, this.root, 0, -214);
      createButton(
        '扫荡 1 次',
        186,
        52,
        canOne ? '#0284C7' : '#546E7A',
        '#FFFFFF',
        sweepRow,
        -102,
        8,
        () => this.handleSweep(stage.id, 1),
        20,
      );
      createButton(
        canMulti ? `扫荡 ×${multiCount}` : '扫荡 ×10',
        186,
        52,
        canMulti ? '#0F766E' : '#546E7A',
        '#FFFFFF',
        sweepRow,
        102,
        8,
        () => this.handleSweep(stage.id, canMulti ? multiCount : 10),
        20,
      );
      createLabel(
        `扫荡令：${tokens}   今日剩余：${remain}/${SWEEP_DAILY_LIMIT}`,
        15,
        '#FEF08A',
        sweepRow,
        0,
        -30,
        390,
        Label.HorizontalAlign.CENTER,
        '#1C100B',
        2.5,
        true,
      );
    }

    // 8. 底部案几黄金操作区
    const actionY = -356;

    // 左下：挂机宝箱（点击打开 V1 挂机收益与快速挂机弹窗）
    const chestWrap = createNode('IdleChestBtn', 118, 124, this.root, -284, actionY + 6);
    chestWrap.addComponent(ButtonFX);
    const chestImg = createNode('ChestImg', 108, 108, chestWrap, 0, 8);
    void ArtAssetManager.inst.applyToNode(chestImg, 'resources', 'art/hall/hall_idle_chest');
    if (idlePreview.canClaim) {
      const fb = chestImg.addComponent(IdleBreath);
      fb.mode = BreathMode.Float;
      fb.amp = idlePreview.isFull ? 6.0 : 4.0;
      fb.period = idlePreview.isFull ? 1.2 : 1.9;
      const dot = createNode('ChestDot', 24, 24, chestWrap, 40, 44);
      void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
    }
    createLabel(
      idlePreview.isFull
        ? '挂机已满!'
        : idlePreview.effectiveMinutes > 0
          ? `挂机 ${idlePreview.effectiveMinutes}分`
          : '巡逻中',
      17,
      idlePreview.isFull ? '#FACC15' : '#86EFAC',
      chestWrap,
      0,
      -42,
      128,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      3.5,
      true,
    );
    bindThrottleClick(chestWrap, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      showIdleRewardPopup(this.cb.modalLayer, this.store, this.cb.modalQueue, {
        onToast: this.cb.onToast,
        onChanged: () => this.render(),
        onGoChallenge: () => this.handleChallenge(data.currentStage),
      });
    });

    // 正中央：超大鎏金祥云「挑 战」主按钮（接入战前 3 步检查）
    const startBtn = createNode('BtnChallenge', 386, 98, this.root, 0, actionY);
    GuideTargetRegistry.register('btn_challenge', startBtn);
    startBtn.addComponent(ButtonFX);
    void ArtAssetManager.inst.applyToNode(startBtn, 'resources', 'art/hall/btn_challenge_main');
    createLabel('挑  战', 40, '#FFFFFF', startBtn, 0, 2, 280, Label.HorizontalAlign.CENTER, '#6B2F08', 4.5, true);
    attachShineSweep(startBtn, 386, 98, 2.5);
    bindThrottleClick(startBtn, () => {
      AudioManager.inst.playSfx('sfx_click', 0.75);
      this.handleChallenge(data.currentStage);
    });

    // 右下上方：【背包】快捷入口（复用 func_bag.png）
    createActivityButton(this.root, 290, actionY + 124, {
      label: '背包',
      shortTag: '包',
      iconKey: 'func_bag',
      accentHex: '#38BDF8',
      size: 78,
      onClick: () => this.cb.onRoute('bag'),
    });

    // 右下：【布阵】快捷入口
    const formBtn = createActivityButton(this.root, 290, actionY + 12, {
      label: '布阵',
      shortTag: '阵',
      iconKey: 'func_formation',
      accentHex: '#FBBF24',
      size: 84,
      onClick: () => this.cb.onOpenTeam(),
    });
    GuideTargetRegistry.register('btn_formation', formBtn);
  }

  destroy(): void {
    this.root.destroy();
  }
}
