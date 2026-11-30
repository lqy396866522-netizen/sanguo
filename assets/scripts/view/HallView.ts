import { Label, Node, UIOpacity, Vec3 } from 'cc';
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

    // 0. 纯净月夜古风背景（严格无任何残留 UI，适配长屏延展）
    const bgImg = createNode('HallBgImg', 750, 1334, this.root, 0, -60);
    void ArtAssetManager.inst.applyToNode(bgImg, 'resources', 'art/hall/bg_hall_main');

    // 1. 顶部状态栏（主公头像框 + 战力横幅 + 右上称号胶囊 + 4货币胶囊）
    const topBar = createNode('TopBar', 730, 140, this.root, 0, 526);

    const avaBtn = createNode('LordAvaBtn', 148, 136, topBar, -292, 0);
    avaBtn.addComponent(ButtonFX);
    const lordFrame = createNode('LordFrame', 148, 136, avaBtn, 0, 0);
    void ArtAssetManager.inst.applyToNode(lordFrame, 'resources', 'art/icons/hud_avatar_frame');
    createLabel(
      `VIP${profile?.vipLevel ?? 1}`,
      16,
      '#FFFFFF',
      avaBtn,
      0,
      -52,
      86,
      Label.HorizontalAlign.CENTER,
      '#5C2406',
      3,
      true,
    );
    bindThrottleClick(avaBtn, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      showPlayerInfoPopup(this.cb.modalLayer, this.store, this.cb.modalQueue, this.cb.onToast, () => this.render());
    });

    if (ENABLE_GM_DEBUG_PANEL) {
      createButton('GM测试', 84, 30, '#0284C7', '#FEF08A', this.root, -296, 434, () => {
        AudioManager.inst.playSfx('sfx_click', 0.7);
        showDebugPanelPopup(this.cb.modalLayer, this.store, this.cb.modalQueue, this.cb.onToast, () => this.render());
      }, 14);
    }

    // 战力横幅（新切图，点击弹战力构成）
    const powerPill = createNode('PowerPill', 176, 46, topBar, -140, 32);
    powerPill.addComponent(ButtonFX);
    void ArtAssetManager.inst.applyToNode(powerPill, 'resources', 'art/hall/hud_power_banner');
    createLabel(formatNum(power), 22, '#FFFBEB', powerPill, 22, 1, 120, Label.HorizontalAlign.LEFT, '#4A120A', 3, true);
    bindThrottleClick(powerPill, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      showPowerBreakdownPopup(this.cb.modalLayer, this.store, (route) => this.cb.onRoute(route));
    });

    // 右上角称号与主线进度胶囊（新切图）
    const titlePill = createNode('TitlePill', 206, 42, topBar, 256, 32);
    void ArtAssetManager.inst.applyToNode(titlePill, 'resources', 'art/hall/hud_title_pill');
    createLabel(
      `${profile?.name ?? '新晋主公'} · 主线 ${data.maxClearedStage}/${STAGE_CONFIGS.length}`,
      14,
      '#FFFFFF',
      titlePill,
      0,
      0,
      192,
      Label.HorizontalAlign.CENTER,
      '#141B36',
      2.5,
      true,
    );

    // 顶部 4 货币胶囊（新切图胶囊 + 新切图独立货币图标）
    const currencies: Array<{ id: string; icon: string; val: string; x: number }> = [
      { id: 'coin', icon: 'icon_gold', val: formatNum(this.store.resources.get('coin')), x: -158 },
      { id: 'gem', icon: 'icon_gem', val: formatNum(this.store.resources.get('gem')), x: -24 },
      { id: 'food', icon: 'icon_food', val: formatNum(this.store.resources.get('food')), x: 110 },
      { id: 'tier_token', icon: 'icon_jade', val: formatNum(this.store.resources.get('tier_token')), x: 244 },
    ];
    for (const c of currencies) {
      const pill = createNode(`Cur_${c.id}`, 124, 38, topBar, c.x, -22);
      pill.addComponent(ButtonFX);
      void ArtAssetManager.inst.applyToNode(pill, 'resources', 'art/hall/hud_currency_pill');
      const ic = createNode('Ic', 38, 38, pill, -44, 0);
      void ArtAssetManager.inst.applyToNode(ic, 'resources', `art/icons/${c.icon}`);
      createLabel(c.val, 17, '#FFFFFF', pill, 16, 0, 80, Label.HorizontalAlign.LEFT, '#161A33', 2.5, true);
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

    // 2. 章节标题横幅（带双侧祥云） + 【!】规则按钮
    const titleCap = createNode('TitleCap', 424, 56, this.root, -12, 404);
    void ArtAssetManager.inst.applyToNode(titleCap, 'resources', 'art/hall/hall_chapter_plaque');
    createLabel(
      `第 ${stage.chapter} 章 · ${stage.name}`,
      22,
      '#FFFBEB',
      titleCap,
      0,
      1,
      340,
      Label.HorizontalAlign.CENTER,
      '#2E170B',
      3.5,
      true,
    );
    const ruleBtn = createNode('BtnChapterRule', 46, 44, this.root, 224, 404);
    ruleBtn.addComponent(ButtonFX);
    void ArtAssetManager.inst.applyToNode(ruleBtn, 'resources', 'art/hall/hall_info_btn');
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
    const progBar = createNode('ChapterProgBar', 450, 72, this.root, 0, 336);
    const lineBg = createNode('LineBg', 344, 6, progBar, -14, 0);
    drawBox(lineBg, 344, 6, '#3B2838', 3);
    const fillRatio = Math.min(1, chapterProg.clearedCount / 5);
    if (fillRatio > 0) {
      const fw = Math.max(8, Math.round(344 * fillRatio));
      const lineFill = createNode('LineFill', fw, 6, lineBg, -172 + fw / 2, 0);
      drawBox(lineFill, fw, 6, '#F59E0B', 3);
    }

    chapterProg.nodes.forEach((n, idx) => {
      const nx = -176 + idx * 92;
      const nd = createNode(`ChNode_${n.stageId}`, n.cleared ? 52 : 46, n.cleared ? 52 : 46, progBar, nx, 0);
      nd.addComponent(ButtonFX);
      void ArtAssetManager.inst.applyToNode(
        nd,
        'resources',
        n.cleared ? 'art/hall/hall_node_done' : 'art/hall/hall_node_idle',
      );
      if (!n.cleared) {
        createLabel(
          `${idx + 1}`,
          18,
          '#E2E8F0',
          nd,
          0,
          0,
          36,
          Label.HorizontalAlign.CENTER,
          '#1C100B',
          2,
          true,
        );
      }
      bindThrottleClick(nd, () => {
        AudioManager.inst.playSfx('sfx_click', 0.65);
        const cfg = getStageConfig(n.stageId);
        this.cb.onToast(`${cfg.name}：${n.cleared ? `已通关（${n.stars}星）` : '未通关 · 首通元宝 +150'}`);
      });
    });

    // 第 5 关终点章节宝箱
    const chChest = createNode('ChapterChestBtn', 70, 68, progBar, 192, 2);
    chChest.addComponent(ButtonFX);
    const chChestImg = createNode('Img', 66, 48, chChest, 0, 8);
    void ArtAssetManager.inst.applyToNode(chChestImg, 'resources', 'art/hall/hall_chapter_chest');
    if (chapterProg.chestCanClaim) {
      const fb = chChestImg.addComponent(IdleBreath);
      fb.mode = BreathMode.Float;
      fb.amp = 3.5;
      fb.period = 1.4;
      const dot = createNode('Dot', 22, 22, chChest, 24, 24);
      void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
    }
    const chestCap = createNode('ChestCap', 54, 20, chChest, 0, -20);
    drawBox(chestCap, 54, 20, chapterProg.chestClaimed ? '#475569' : '#DC2626', 10, '#FEF08A', 1.2);
    createLabel(
      chapterProg.chestClaimed ? '已领' : `${chapterProg.clearedCount}/5`,
      13,
      '#FFFFFF',
      chestCap,
      0,
      0,
      50,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      2,
      true,
    );
    bindThrottleClick(chChest, () => {
      if (chapterProg.chestCanClaim) {
        const res = this.store.claimChapterChest(stage.chapter);
        if (res.ok && res.rewards) {
          AudioManager.inst.playSfx('sfx_coin', 0.9);
          ConfettiLayer.burst(this.root, new Vec3(192, 336, 0), 32);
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

    // 3. 中央圆角相框关卡预览（新相框 + 关卡图 + 地点/天时胶囊 + 左右紫色箭头）
    const centerFrame = createNode('StageDisplay', 460, 260, this.root, 0, 126);
    const thumbImg = createNode('ChapterThumb', 396, 224, centerFrame, 0, 0);
    void ArtAssetManager.inst.applyToNode(thumbImg, 'resources', `art/hall/hall_chapter_${getChapterThemeIndex(stage.chapter)}`);
    thumbImg.addComponent(ButtonFX);
    bindThrottleClick(thumbImg, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      showStageDetailPopup(this.cb.modalLayer, this.store, stage.id, {
        onChallenge: () => this.handleChallenge(stage.id),
        onSweep: (t) => this.handleSweep(stage.id, t),
      });
    });

    // 外框相框叠层（穿透点击到内部缩略图）
    const frameOverlay = createNode('StageFrameOverlay', 428, 248, centerFrame, 0, 0);
    void ArtAssetManager.inst.applyToNode(frameOverlay, 'resources', 'art/hall/hall_stage_frame');

    // 左上角：地点/星级胶囊
    const stageShortName = stage.name.replace(/^\d+-\d+\s*/, '');
    const locBadge = createNode('LocBadge', 128, 28, centerFrame, -124, 88);
    drawBox(locBadge, 128, 28, '#141B30', 14, '#94A3B8', 1, 210);
    createLabel(
      stageStars > 0 ? `${stageShortName} ${'★'.repeat(stageStars)}` : stageShortName,
      14,
      '#F8FAFC',
      locBadge,
      0,
      0,
      118,
      Label.HorizontalAlign.CENTER,
      '#0F172A',
      2,
      true,
    );

    // 右上角：天时胶囊（可点击看详述）
    const weatherBadge = createNode('WeatherBadge', 124, 28, centerFrame, 126, 88);
    weatherBadge.addComponent(ButtonFX);
    drawBox(weatherBadge, 124, 28, '#0F2942', 14, '#38BDF8', 1, 215);
    createLabel(
      `天时·${stage.weatherName ?? '清明'}`,
      14,
      '#E0F2FE',
      weatherBadge,
      0,
      0,
      114,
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

    // 左右紫色圆形切换箭头
    const canPrev = data.currentStage > 1;
    const prevBtn = createNode('BtnStagePrev', 64, 64, centerFrame, -206, 0);
    prevBtn.addComponent(ButtonFX);
    void ArtAssetManager.inst.applyToNode(prevBtn, 'resources', 'art/hall/hall_arrow_prev');
    if (!canPrev) {
      prevBtn.addComponent(UIOpacity).opacity = 125;
    }
    bindThrottleClick(prevBtn, () => {
      if (!canPrev) {
        this.cb.onToast('已经是第 1 关');
        return;
      }
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.store.selectStage(data.currentStage - 1);
      this.render();
    });

    const maxUnlocked = Math.min(STAGE_CONFIGS.length, data.maxClearedStage + 1);
    const canNext = data.currentStage < maxUnlocked;
    const nextBtn = createNode('BtnStageNext', 64, 64, centerFrame, 206, 0);
    nextBtn.addComponent(ButtonFX);
    void ArtAssetManager.inst.applyToNode(nextBtn, 'resources', 'art/hall/hall_arrow_next');
    if (!canNext) {
      nextBtn.addComponent(UIOpacity).opacity = 125;
    }
    bindThrottleClick(nextBtn, () => {
      if (!canNext) {
        this.cb.onToast('通关当前关卡后解锁下一关');
        return;
      }
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.store.selectStage(data.currentStage + 1);
      this.render();
    });

    // 相框下方：浅米色关卡信息胶囊条（可点击弹战力构成）
    const isFirst = stage.id > data.maxClearedStage;
    const powerInfoBtn = createNode('StagePowerInfo', 432, 44, this.root, 0, -24);
    powerInfoBtn.addComponent(ButtonFX);
    void ArtAssetManager.inst.applyToNode(powerInfoBtn, 'resources', 'art/hall/hall_stage_info_bar');
    createLabel(
      isFirst
        ? `共 ${stage.waves.length} 波 · 首通元宝 +${stage.rewardGem} · 推荐战力 ${formatNum(stage.recommendedPower)}`
        : `共 ${stage.waves.length} 波 · 铜钱${formatNum(stage.rewardGold)} 粮草${stage.rewardExpPill} · 推荐 ${formatNum(stage.recommendedPower)}`,
      15,
      '#5C3418',
      powerInfoBtn,
      20,
      0,
      368,
      Label.HorizontalAlign.CENTER,
      undefined,
      0,
      true,
    );
    bindThrottleClick(powerInfoBtn, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      showPowerBreakdownPopup(this.cb.modalLayer, this.store, (route) => this.cb.onRoute(route));
    });

    // 4. 线性主线引导任务条（新切图底框 + 黄色前往按钮）
    if (guideTask) {
      const taskBar = createNode('GuideTaskBar', 478, 72, this.root, 0, -92);
      GuideTargetRegistry.register('guide_task_bar', taskBar);
      taskBar.addComponent(ButtonFX);
      void ArtAssetManager.inst.applyToNode(taskBar, 'resources', 'art/hall/hall_task_bar_bg');
      const taskTitleLbl = createLabel(
        `任务 ${guideTask.index + 1}/${guideTask.total}：${guideTask.config.title} (${guideTask.progress}/${guideTask.config.target})`,
        15,
        guideTask.completed ? '#FEF08A' : '#F8FAFC',
        taskBar,
        -44,
        14,
        352,
        Label.HorizontalAlign.LEFT,
        '#1C100B',
        2,
        true,
      );
      taskTitleLbl.overflow = Label.Overflow.SHRINK;
      taskTitleLbl.enableWrapText = false;

      createLabel('奖励：', 14, '#CBD5E1', taskBar, -196, -14, 48, Label.HorizontalAlign.LEFT);
      const rewardGoldIc = createNode('RewardGoldIc', 18, 18, taskBar, -162, -14);
      void ArtAssetManager.inst.applyToNode(rewardGoldIc, 'resources', 'art/icons/icon_gold');
      const rewardLbl = createLabel(
        guideTask.config.rewardSummary,
        14,
        '#FDE047',
        taskBar,
        -16,
        -14,
        268,
        Label.HorizontalAlign.LEFT,
      );
      rewardLbl.overflow = Label.Overflow.SHRINK;
      rewardLbl.enableWrapText = false;

      const actBadge = createNode('TaskActBadge', 96, 48, taskBar, 178, 0);
      void ArtAssetManager.inst.applyToNode(actBadge, 'resources', 'art/hall/hall_btn_go');
      createLabel(
        guideTask.completed ? '领 取' : '前往 >',
        18,
        '#5C2D0C',
        actBadge,
        0,
        1,
        88,
        Label.HorizontalAlign.CENTER,
        undefined,
        0,
        true,
      );
      if (guideTask.completed) {
        const dot = createNode('TaskDot', 22, 22, actBadge, 42, 18);
        void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
      }

      bindThrottleClick(taskBar, () => {
        if (guideTask.completed) {
          const res = this.store.claimGuideTask();
          if (res.ok) {
            AudioManager.inst.playSfx('sfx_coin', 0.85);
            ConfettiLayer.burst(this.root, new Vec3(0, -92, 0), 22);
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

    // 5. 左侧 5 个活动入口（严格按设计图：商城 / 战令 / 新人七日 / 限时冲刺 / 赛季活动）
    const comingSoon = (name: string) => this.cb.onToast(`「${name}」即将开放，敬请期待！`);
    const shopSummary = this.store.getShopSummary();
    const passSummary = this.store.getPassSummary();
    const activityEntries = this.store.getActivityEntries();
    const newbieEntry = activityEntries.find((e) => e.id.includes('newbie') || e.name.includes('新人')) ?? activityEntries[0];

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
      {
        label: '战令',
        shortTag: '令',
        iconKey: 'act_battle_pass',
        accentHex: '#A78BFA',
        shine: false,
        dot: passSummary.redDot,
        onClick: () => this.openBattlePass(),
      },
      {
        label: newbieEntry ? newbieEntry.name : '新人七日',
        shortTag: '新',
        iconKey: 'act_newbie',
        accentHex: '#FBBF24',
        shine: false,
        dot: newbieEntry ? newbieEntry.redDot : false,
        onClick: () => (newbieEntry ? this.openActivity(newbieEntry.id) : comingSoon('新人七日')),
      },
      {
        label: '限时冲刺',
        shortTag: '冲',
        iconKey: 'act_rush',
        accentHex: '#F97316',
        badge: '5天11时',
        dot: true,
        onClick: () => comingSoon('限时冲刺'),
      },
      {
        label: '赛季活动',
        shortTag: '季',
        iconKey: 'act_season',
        accentHex: '#10B981',
        shine: false,
        dot: false,
        onClick: () => comingSoon('赛季活动'),
      },
    ];

    leftActs.forEach((a, i) => {
      createActivityButton(this.root, -306, 292 - i * 106, {
        label: a.label,
        shortTag: a.shortTag,
        iconKey: a.iconKey,
        accentHex: a.accentHex,
        badgeText: a.badge,
        hasRedDot: a.dot,
        shine: a.shine,
        size: 80,
        onClick: a.onClick,
      });
    });

    // 6. 右侧 4 个功能图标（严格按设计图：无黑条背景，依次为 签到 / 集市 / 邮件 / 排行）
    const signinHasDot = this.store.getSigninSummary().totalClaimable > 0;
    const mailHasDot = this.store.getMailSummary().redDotCount > 0;
    const marketHasDot = marketHasRedDot(this.store.data);
    const rightFuncs = [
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
      createActivityButton(this.root, 306, 240 - i * 106, {
        label: f.label,
        shortTag: f.shortTag,
        iconKey: f.iconKey,
        accentHex: f.accentHex,
        hasRedDot: f.dot,
        size: 76,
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

      const sweepRow = createNode('SweepRow', 410, 66, this.root, 0, -184);
      createButton(
        '扫荡 1 次',
        180,
        42,
        canOne ? '#1E3A5F' : '#475569',
        '#FEF08A',
        sweepRow,
        -100,
        10,
        () => this.handleSweep(stage.id, 1),
        18,
      );
      createButton(
        canMulti ? `扫荡 ×${multiCount}` : '扫荡 ×10',
        180,
        42,
        canMulti ? '#1E3A5F' : '#475569',
        '#FEF08A',
        sweepRow,
        100,
        10,
        () => this.handleSweep(stage.id, canMulti ? multiCount : 10),
        18,
      );
      createLabel(
        `扫荡令：${tokens}   今日剩余：${remain}/${SWEEP_DAILY_LIMIT}`,
        14,
        '#FEF08A',
        sweepRow,
        0,
        -24,
        390,
        Label.HorizontalAlign.CENTER,
        '#1C100B',
        2.5,
        true,
      );
    }

    // 8. 底部操作区（左下挂机宝箱 + 中央祥云「挑战」+ 右下背包/布阵）
    const actionY = -364;

    // 左下：挂机宝箱（修正错别字：挂机已满）
    const chestWrap = createNode('IdleChestBtn', 114, 130, this.root, -286, actionY + 18);
    chestWrap.addComponent(ButtonFX);
    const chestImg = createNode('ChestImg', 100, 98, chestWrap, 0, 14);
    void ArtAssetManager.inst.applyToNode(chestImg, 'resources', 'art/hall/hall_idle_chest');
    if (idlePreview.canClaim) {
      const fb = chestImg.addComponent(IdleBreath);
      fb.mode = BreathMode.Float;
      fb.amp = idlePreview.isFull ? 5.0 : 3.5;
      fb.period = idlePreview.isFull ? 1.2 : 1.9;
      const dot = createNode('ChestDot', 24, 24, chestWrap, 38, 48);
      void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
    }
    const idleCap = createNode('IdleCap', 102, 26, chestWrap, 0, -44);
    drawBox(idleCap, 102, 26, '#3B2314', 13, '#B88B5A', 1.2, 225);
    createLabel(
      idlePreview.isFull
        ? '挂机已满'
        : idlePreview.effectiveMinutes > 0
          ? `挂机 ${idlePreview.effectiveMinutes}分`
          : '巡逻中',
      15,
      idlePreview.isFull ? '#FACC15' : '#86EFAC',
      idleCap,
      0,
      0,
      96,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      2.5,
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

    // 正中央：鎏金祥云「挑 战」主按钮（等比 424:100 → 366:86，锐利无拉伸）
    const startBtn = createNode('BtnChallenge', 366, 86, this.root, 0, actionY - 6);
    GuideTargetRegistry.register('btn_challenge', startBtn);
    startBtn.addComponent(ButtonFX);
    void ArtAssetManager.inst.applyToNode(startBtn, 'resources', 'art/hall/btn_challenge_main');
    createLabel('挑  战', 38, '#FFFFFF', startBtn, 0, 2, 260, Label.HorizontalAlign.CENTER, '#8C3B08', 4.5, true);
    attachShineSweep(startBtn, 366, 86, 3.5);
    bindThrottleClick(startBtn, () => {
      AudioManager.inst.playSfx('sfx_click', 0.75);
      this.handleChallenge(data.currentStage);
    });

    // 右下上方：【背包】快捷入口
    createActivityButton(this.root, 298, actionY + 86, {
      label: '背包',
      shortTag: '包',
      iconKey: 'func_bag',
      accentHex: '#38BDF8',
      size: 78,
      onClick: () => this.cb.onRoute('bag'),
    });

    // 右下：【布阵】快捷入口
    const formBtn = createActivityButton(this.root, 298, actionY - 18, {
      label: '布阵',
      shortTag: '阵',
      iconKey: 'func_formation',
      accentHex: '#FBBF24',
      size: 80,
      onClick: () => this.cb.onOpenTeam(),
    });
    GuideTargetRegistry.register('btn_formation', formBtn);
  }

  destroy(): void {
    this.root.destroy();
  }
}
