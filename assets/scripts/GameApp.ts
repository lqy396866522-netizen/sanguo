import {
  _decorator,
  Component,
  director,
  Director,
  game,
  Label,
  Node,
  profiler,
  ResolutionPolicy,
  view,
} from 'cc';
import type { BagCategory } from './core/configs/ItemConfigs.ts';
import { createP0RedDotSystem } from './core/RedDotRegistry.ts';
import type { RedDotSystem } from './core/RedDotSystem.ts';
import { type DiagnosticErrorEntry, RuntimeDiagnostics } from './core/RuntimeDiagnostics.ts';
import { getCloudProvider } from './data/CloudService.ts';
import { getPaymentProvider } from './data/PaymentService.ts';
import { PlayerStore } from './data/PlayerStore.ts';
import { ButtonFX } from './fx';
import { ArtAssetManager } from './view/ArtAssetManager';
import { AudioManager } from './view/AudioManager';
import { BagView } from './view/BagView';
import { BarracksPopup } from './view/BarracksPopup';
import { BattleView } from './view/BattleView';
import { FormationView } from './view/FormationView';
import { GachaView } from './view/GachaView';
import { GuideOverlay, GuideTargetRegistry } from './view/GuideOverlay';
import { HallView } from './view/HallView';
import { HeroTeamView } from './view/HeroTeamView';
import { MarketPopup } from './view/MarketPopup';
import { ResearchPopup } from './view/ResearchPopup';
import { ModalQueue } from './view/ModalQueue';
import { attachRedDot } from './view/RedDotView';
import { createLabel, createNode, DESIGN_H, DESIGN_W, destroyChildren, drawBox, showToast } from './view/UIKit';
import { TownView } from './view/TownView';
import { WallView } from './view/WallView';

const { ccclass } = _decorator;

type MainTab = 'town' | 'hall' | 'team' | 'gacha' | 'wall';

/**
 * 唯一入口控制器（挂载于 assets/scenes/Main.scene，保留原 .meta UUID）
 * 升级底部 5 Tab 选中 / 未选中高清双态图标导航栏（城镇 / 主线 / 门客 / 招贤 / 城墙）
 */
@ccclass('GameApp')
export class GameApp extends Component {
  private store!: PlayerStore;
  private pageLayer!: Node;
  private navBar!: Node;
  private toastLayer!: Node;

  private activeTab: MainTab = 'hall';
  private activeView: { render?: () => void; destroy: () => void } | null = null;
  private tabContainers: Partial<Record<MainTab, Node>> = {};
  private tabViews: Partial<Record<MainTab, { render: () => void; destroy: () => void }>> = {};
  private lastSwitchAt = 0;
  private formationView: FormationView | null = null;
  private bagView: BagView | null = null;
  private battleNode: Node | null = null;
  private modalLayer!: Node;
  private modalQueue!: ModalQueue;
  private guideOverlay: GuideOverlay | null = null;
  private redDot!: RedDotSystem;
  private disposeRedDot: (() => void) | null = null;
  private unsubLifecycle: (() => void) | null = null;
  private visHandler: (() => void) | null = null;
  private diagCleanup: (() => void) | null = null;

  public getModalQueue(): ModalQueue {
    return this.modalQueue;
  }

  public getRedDotSystem(): RedDotSystem {
    return this.redDot;
  }

  protected onLoad(): void {
    view.setDesignResolutionSize(DESIGN_W, DESIGN_H, ResolutionPolicy.SHOW_ALL);
    profiler?.hideStats();

    this.store = new PlayerStore();
    const rd = createP0RedDotSystem(this.store);
    this.redDot = rd.system;
    this.disposeRedDot = rd.dispose;
    AudioManager.inst.init(this.node);
    AudioManager.inst.applySettings(
      this.store.data.settings?.music !== false,
      this.store.data.settings?.sfx !== false,
    );

    const bg = createNode('AppBg', DESIGN_W, DESIGN_H, this.node, 0, 0);
    drawBox(bg, DESIGN_W, DESIGN_H, '#0B1120', 0);

    this.pageLayer = createNode('PageLayer', DESIGN_W, DESIGN_H, this.node, 0, 0);
    this.navBar = createNode('BottomNav', DESIGN_W, 120, this.node, 0, -607);
    this.modalLayer = createNode('ModalLayer', DESIGN_W, DESIGN_H, this.node, 0, 0);
    this.toastLayer = createNode('ToastLayer', DESIGN_W, DESIGN_H, this.node, 0, 0);
    this.modalQueue = new ModalQueue(this.modalLayer, this.toastLayer, this.store);
    this.store.syncGuideAutoHeal();
    this.guideOverlay = new GuideOverlay(this.node, this.store, this.modalQueue);

    this.bindAppLifecycle();
    this.bindDiagnostics();
    // 启动后延迟同步云存档与榜单（失败静默，不阻塞进入游戏）
    setTimeout(() => this.autoCloudSync(), 3000);
    // M4-4.7 掉单补发：启动后延迟对账已支付未发货订单（失败静默；付费开关关闭也会补发）
    setTimeout(() => {
      void this.store.reconcileOrders(getPaymentProvider()).then((n) => {
        if (n > 0 && this.toastLayer?.isValid) showToast(this.toastLayer, `已补发 ${n} 笔订单`);
      });
    }, 4000);

    this.renderNavBar();
    this.switchTab('hall');
    AudioManager.inst.playBgm('bgm_hall');

    // 启动读档异常/回滚提示
    if (this.store.loadStatus === 'recovered_from_backup') {
      showToast(this.toastLayer, '已为您自动恢复最近一次安全存档');
    } else if (this.store.loadStatus === 'corrupted') {
      this.showSaveCorruptedModal();
    } else if (this.store.timeRollbackDetected) {
      showToast(this.toastLayer, '检测到系统时间异常，本次离线收益暂不发放');
    }

    // 若上一次运行曾发生崩溃或 WebGL 上下文丢失，启动时弹出诊断日志供排查
    const prevErrors = RuntimeDiagnostics.readSavedErrors();
    if (prevErrors.length > 0) {
      this.showDiagnosticModal(prevErrors[prevErrors.length - 1], true);
    }
  }

  protected onDestroy(): void {
    this.diagCleanup?.();
    this.diagCleanup = null;
    this.guideOverlay?.destroy();
    this.guideOverlay = null;
    GuideTargetRegistry.clear();
    this.disposeRedDot?.();
    this.unsubLifecycle?.();
    if (this.visHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visHandler);
    }
  }

  /** 云存档同步 + 榜单上报（M4-4.10）：失败静默；冲突仅 Toast 提示，不强制弹窗 */
  private autoCloudSync(): void {
    const cloud = getCloudProvider();
    if (!cloud || !cloud.isAvailable()) return;
    void (async () => {
      try {
        const r = await this.store.syncCloud(cloud);
        if (r.status === 'conflict') {
          showToast(this.toastLayer, '云存档有冲突，请在【排行 → 云存档】处理');
        }
        await this.store.submitRankScores(cloud);
      } catch {
        // 弱网静默
      }
    })();
  }

  private bindAppLifecycle(): void {
    this.unsubLifecycle = this.store.onLifecycle((evt) => {
      if (evt === 'time_rollback') {
        showToast(this.toastLayer, '检测到系统时间异常，本次离线收益暂不发放');
      } else if (evt === 'app_hide') {
        this.autoCloudSync();
      } else if (evt === 'storage_full') {
        showToast(this.toastLayer, '本地存储空间不足，请清理微信缓存');
      } else if (evt === 'app_show' && !this.battleNode && this.activeTab === 'hall' && this.activeView) {
        (this.activeView as HallView).render();
      }
    });

    const g = globalThis as unknown as {
      wx?: { onHide?: (cb: () => void) => void; onShow?: (cb: () => void) => void };
    };
    if (g.wx?.onHide) g.wx.onHide(() => this.store.onAppHide());
    if (g.wx?.onShow) g.wx.onShow(() => this.store.onAppShow());

    if (typeof document !== 'undefined') {
      this.visHandler = () => {
        if (document.hidden) this.store.onAppHide();
        else this.store.onAppShow();
      };
      document.addEventListener('visibilitychange', this.visHandler);
    }
  }

  /** 挂载全局异常、Promise 拒收与 WebGL Context Lost 诊断监听 */
  private bindDiagnostics(): void {
    const cleanups: Array<() => void> = [];
    const reportAndShow = (kind: DiagnosticErrorEntry['kind'], msg: string, stack?: string) => {
      const entry = RuntimeDiagnostics.recordError(kind, msg, stack);
      console.error('[SG_DIAG]', kind, msg, { memory: entry.memoryMb, trail: entry.trail, stack });
      if (this.toastLayer && this.toastLayer.isValid) {
        this.showDiagnosticModal(entry, false);
      }
    };

    if (typeof window !== 'undefined') {
      const onWinErr = (ev: ErrorEvent) => {
        reportAndShow('error', ev.message || '未知脚本错误', ev.error?.stack);
      };
      const onRej = (ev: PromiseRejectionEvent) => {
        const reason = ev.reason as { message?: string; stack?: string } | string;
        const msg = typeof reason === 'string' ? reason : (reason?.message ?? String(reason));
        const stack = typeof reason === 'object' ? reason?.stack : undefined;
        reportAndShow('rejection', msg, stack);
      };
      window.addEventListener('error', onWinErr);
      window.addEventListener('unhandledrejection', onRej);
      cleanups.push(() => {
        window.removeEventListener('error', onWinErr);
        window.removeEventListener('unhandledrejection', onRej);
      });
    }

    const canvas = (game as unknown as { canvas?: HTMLCanvasElement }).canvas;
    if (canvas && typeof canvas.addEventListener === 'function') {
      const onLost = (ev: Event) => {
        ev.preventDefault();
        reportAndShow('webgl_lost', 'WebGL 渲染上下文丢失（可能因显存/内存溢出或浏览器 GPU 进程重置）');
      };
      const onRestored = () => {
        RuntimeDiagnostics.recordTrail('WebGL 上下文已恢复');
        if (this.toastLayer?.isValid) showToast(this.toastLayer, 'WebGL 上下文已恢复');
        this.activeView?.render?.();
      };
      canvas.addEventListener('webglcontextlost', onLost);
      canvas.addEventListener('webglcontextrestored', onRestored);
      cleanups.push(() => {
        canvas.removeEventListener('webglcontextlost', onLost);
        canvas.removeEventListener('webglcontextrestored', onRestored);
      });
    }

    this.diagCleanup = () => cleanups.forEach((fn) => fn());
  }

  /** 屏幕顶层诊断日志面板（展示报错原因、堆内存与最后操作轨迹） */
  private showDiagnosticModal(entry: DiagnosticErrorEntry, isPreviousCrash: boolean): void {
    const old = this.toastLayer.getChildByName('DiagModalMask');
    if (old && old.isValid) old.destroy();

    const mask = createNode('DiagModalMask', DESIGN_W, DESIGN_H, this.toastLayer, 0, 0);
    drawBox(mask, DESIGN_W, DESIGN_H, '#000000', 0, undefined, 0, 185);

    const panel = createNode('DiagPanel', 650, 740, mask, 0, 10);
    drawBox(panel, 650, 740, '#1E1410', 18, '#EF4444', 3, 252);

    createLabel(
      isPreviousCrash ? '检测到上次运行异常/白屏记录' : '运行时异常诊断日志',
      28,
      '#FCA5A5',
      panel,
      0,
      318,
      590,
      Label.HorizontalAlign.CENTER,
      '#2B1408',
      3,
      true,
    );

    const trailText = entry.trail.slice(-6).join('\n') || '无操作轨迹';
    const detail =
      `类型：${entry.kind}   时间：${entry.ts}\n` +
      (entry.memoryMb ? `JS 堆内存：${entry.memoryMb}\n` : '') +
      `\n错误信息：\n${entry.message}\n` +
      (entry.stack ? `\n堆栈片段：\n${entry.stack.slice(0, 260)}\n` : '') +
      `\n最近操作轨迹：\n${trailText}`;

    createLabel(detail, 17, '#F8FAFC', panel, 0, 18, 596, Label.HorizontalAlign.LEFT);

    const clearBtn = createNode('BtnClearDiag', 260, 62, panel, 0, -304);
    clearBtn.addComponent(ButtonFX);
    drawBox(clearBtn, 260, 62, '#B91C1C', 12, '#FCA5A5', 2);
    createLabel('清除记录并关闭', 22, '#FFFFFF', clearBtn, 0, 0, 240, Label.HorizontalAlign.CENTER);
    clearBtn.on(Node.EventType.TOUCH_END, () => {
      RuntimeDiagnostics.clearSavedErrors();
      if (mask.isValid) mask.destroy();
    });
  }

  /** 存档双档均损坏时的强制模态兜底弹窗（【重试读取】/【重置新档】+ 二次确认） */
  private showSaveCorruptedModal(): void {
    destroyChildren(this.modalLayer);
    const mask = createNode('CorruptMask', DESIGN_W, DESIGN_H, this.modalLayer, 0, 0);
    drawBox(mask, DESIGN_W, DESIGN_H, '#000000', 0, undefined, 0, 195);
    mask.on(Node.EventType.TOUCH_END, () => {
      /* 强制弹窗点遮罩不可关闭 */
    });

    const panel = createNode('CorruptPanel', 560, 340, mask, 0, 20);
    drawBox(panel, 560, 340, '#2B1B12', 16, '#D4A36A', 3, 248);

    createLabel('存档读取异常', 32, '#FEF08A', panel, 0, 118, 480, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);
    createLabel(
      '本地主存档与备份均受损，请尝试重新读取或重置新档。',
      22,
      '#F8FAFC',
      panel,
      0,
      36,
      480,
      Label.HorizontalAlign.CENTER,
      '#2B1408',
      2,
    );

    let lockedUntil = 0;
    const retryBtn = createNode('BtnRetry', 210, 68, panel, -125, -96);
    retryBtn.addComponent(ButtonFX);
    drawBox(retryBtn, 210, 68, '#D97706', 12, '#FEF08A', 2);
    createLabel('重试读取', 24, '#FFFFFF', retryBtn, 0, 0, 190, Label.HorizontalAlign.CENTER, '#361A0B', 3, true);
    retryBtn.on(Node.EventType.TOUCH_END, () => {
      if (Date.now() < lockedUntil) return;
      lockedUntil = Date.now() + 300;
      AudioManager.inst.playSfx('sfx_click', 0.7);
      if (this.store.reloadFromRepo()) {
        destroyChildren(this.modalLayer);
        this.clearTabCache();
        this.switchTab('hall');
        showToast(this.toastLayer, '存档读取成功');
      } else {
        showToast(this.toastLayer, '仍无法读取本地存档，请尝试重置或联系客服');
      }
    });

    const resetBtn = createNode('BtnReset', 210, 68, panel, 125, -96);
    resetBtn.addComponent(ButtonFX);
    drawBox(resetBtn, 210, 68, '#991B1B', 12, '#FCA5A5', 2);
    createLabel('重置新档', 24, '#FFFFFF', resetBtn, 0, 0, 190, Label.HorizontalAlign.CENTER, '#361A0B', 3, true);
    resetBtn.on(Node.EventType.TOUCH_END, () => {
      if (Date.now() < lockedUntil) return;
      lockedUntil = Date.now() + 300;
      AudioManager.inst.playSfx('sfx_click', 0.7);
      this.showResetConfirmModal();
    });
  }

  private showResetConfirmModal(): void {
    const confirmMask = createNode('ResetConfirmMask', DESIGN_W, DESIGN_H, this.modalLayer, 0, 0);
    drawBox(confirmMask, DESIGN_W, DESIGN_H, '#000000', 0, undefined, 0, 160);
    confirmMask.on(Node.EventType.TOUCH_END, () => confirmMask.destroy());

    const box = createNode('ConfirmBox', 500, 290, confirmMask, 0, 20);
    drawBox(box, 500, 290, '#2B1B12', 14, '#FCA5A5', 2.5, 252);
    box.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    createLabel('确认重置新档？', 28, '#FCA5A5', box, 0, 96, 440, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);
    createLabel(
      '重置将清空当前设备本地进度且不可恢复，确定继续？',
      21,
      '#F8FAFC',
      box,
      0,
      20,
      440,
      Label.HorizontalAlign.CENTER,
      '#2B1408',
      2,
    );

    const cancelBtn = createNode('BtnCancel', 180, 62, box, -108, -82);
    cancelBtn.addComponent(ButtonFX);
    drawBox(cancelBtn, 180, 62, '#475569', 10, '#CBD5E1', 2);
    createLabel('取消', 23, '#FFFFFF', cancelBtn, 0, 0, 160, Label.HorizontalAlign.CENTER, '#1E293B', 2.5, true);
    cancelBtn.on(Node.EventType.TOUCH_END, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      confirmMask.destroy();
    });

    const okBtn = createNode('BtnConfirmReset', 180, 62, box, 108, -82);
    okBtn.addComponent(ButtonFX);
    drawBox(okBtn, 180, 62, '#B91C1C', 10, '#FECACA', 2);
    createLabel('确认重置', 23, '#FFFFFF', okBtn, 0, 0, 160, Label.HorizontalAlign.CENTER, '#361A0B', 2.5, true);
    okBtn.on(Node.EventType.TOUCH_END, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      this.store.resetToFreshSave();
      destroyChildren(this.modalLayer);
      this.clearTabCache();
      this.switchTab('hall');
      showToast(this.toastLayer, '已为您创建全新存档');
    });
  }

  private renderNavBar(): void {
    destroyChildren(this.navBar);
    // 新设计图浅米色圆角导航底条
    const navBg = createNode('NavBg', DESIGN_W + 4, 126, this.navBar, 0, -2);
    void ArtAssetManager.inst.applyToNode(navBg, 'resources', 'art/hall/nav_bar_bg');

    const tabs: Array<{ key: MainTab; label: string; iconBase: string; x: number; redDotPath: string }> = [
      { key: 'town', label: '城镇', iconBase: 'tab_town', x: -290, redDotPath: 'tab.town' },
      { key: 'hall', label: '主线', iconBase: 'tab_main', x: -145, redDotPath: 'tab.stage' },
      { key: 'team', label: '门客', iconBase: 'tab_hero', x: 0, redDotPath: 'tab.hero' },
      { key: 'gacha', label: '招贤', iconBase: 'tab_gacha', x: 145, redDotPath: 'tab.gacha' },
      { key: 'wall', label: '城墙', iconBase: 'tab_wall', x: 290, redDotPath: 'tab.wall' },
    ];

    for (const t of tabs) {
      const selected = this.activeTab === t.key;
      const item = createNode(`Tab_${t.key}`, 142, 122, this.navBar, t.x, 4);
      item.addComponent(ButtonFX);

      if (selected) {
        const hi = createNode('HiBg', 134, 118, item, 0, 2);
        void ArtAssetManager.inst.applyToNode(hi, 'resources', 'art/hall/tab_selected_bg');
      }

      const iconW = selected ? 82 : 72;
      const iconH = selected ? 70 : 62;
      const iconY = selected ? 18 : 14;
      const iconNode = createNode('Icon', iconW, iconH, item, 0, iconY);
      void ArtAssetManager.inst.applyToNode(iconNode, 'resources', `art/icons/${t.iconBase}`);

      // 设计图同款深棕文字
      createLabel(
        t.label,
        selected ? 21 : 19,
        selected ? '#5C2D0C' : '#6D4C3D',
        item,
        0,
        -34,
        130,
        Label.HorizontalAlign.CENTER,
        undefined,
        0,
        selected,
      );

      // 绑定事件驱动红点（零轮询，销毁自动退订）
      attachRedDot(item, this.redDot, t.redDotPath, 38, 36, 24);
      if (t.key === 'team') GuideTargetRegistry.register('tab_team', item);
      else if (t.key === 'gacha') GuideTargetRegistry.register('tab_gacha', item);

      item.on(Node.EventType.TOUCH_END, () => {
        AudioManager.inst.playSfx('sfx_click', 0.7);
        this.switchTab(t.key);
      });
    }
  }

  private clearTabCache(): void {
    for (const key of ['hall', 'team', 'gacha', 'wall'] as const) {
      const view = this.tabViews[key];
      if (view) {
        try {
          view.destroy();
        } catch {
          // 忽略销毁期异常
        }
      }
      const box = this.tabContainers[key];
      if (box && box.isValid) {
        box.destroy();
      }
    }
    this.tabViews = {};
    this.tabContainers = {};
    this.activeView = null;
    destroyChildren(this.pageLayer);
  }

  private switchTab(tab: MainTab): void {
    if (this.battleNode) return;
    const now = Date.now();
    if (now - this.lastSwitchAt < 90 && this.tabViews[tab]) return;
    this.lastSwitchAt = now;
    RuntimeDiagnostics.recordTrail(`switchTab:${tab}`);
    const toast = (msg: string) => showToast(this.toastLayer, msg);

    // 「城镇」通关 1-3 解锁；「城墙」通关 1-2 解锁
    if (tab === 'town' && (this.store.data.maxClearedStage ?? 0) < 3) {
      toast('通关主线 1-3 后解锁「主城城镇」系统');
      return;
    }
    if (tab === 'wall' && (this.store.data.maxClearedStage ?? 0) < 2) {
      toast('通关主线 1-2 后解锁「城墙与爵位」系统');
      return;
    }

    const cacheKey = tab;
    this.activeTab = tab;
    this.renderNavBar();

    // 隐藏其他已缓存页签，仅显示目标页签（避免频繁销毁重建导致 WebGL 纹理/Graphics 抖动）
    for (const key of ['town', 'hall', 'team', 'gacha', 'wall'] as const) {
      const box = this.tabContainers[key];
      if (box && box.isValid) {
        box.active = key === cacheKey;
      }
    }

    try {
      const cachedView = this.tabViews[cacheKey];
      const cachedBox = this.tabContainers[cacheKey];
      if (cachedView && cachedBox && cachedBox.isValid) {
        this.activeView = cachedView;
        cachedView.render();
        return;
      }

      const container = createNode(`TabPage_${cacheKey}`, DESIGN_W, DESIGN_H, this.pageLayer, 0, 0);
      this.tabContainers[cacheKey] = container;

      if (tab === 'town') {
        const tv = new TownView(container, this.store, {
          onToast: toast,
          onRouteGacha: () => this.switchTab('gacha'),
          onOpenMarket: () => {
            new MarketPopup(this.modalLayer, {
              store: this.store,
              modalQueue: this.modalQueue,
              onToast: toast,
            });
          },
          onOpenAcademy: () => {
            new ResearchPopup(this.modalLayer, {
              store: this.store,
              modalQueue: this.modalQueue,
              onToast: toast,
              onChanged: () => this.tabViews.town?.render(),
            });
          },
          onOpenBarracks: () => {
            new BarracksPopup(this.modalLayer, {
              store: this.store,
              modalQueue: this.modalQueue,
              onToast: toast,
              onChanged: () => this.tabViews.town?.render(),
            });
          },
          redDot: this.redDot,
        });
        this.tabViews.town = tv;
        this.activeView = tv;
      } else if (tab === 'hall') {
        const hv = new HallView(container, this.store, {
          modalLayer: this.modalLayer,
          modalQueue: this.modalQueue,
          onStartBattle: (stageId) => this.enterBattle(stageId),
          onOpenTeam: () => this.openFormation(),
          onRoute: (action) => {
            if (action === 'team') this.switchTab('team');
            else if (action === 'formation') this.openFormation();
            else if (action === 'gacha') this.switchTab('gacha');
            else if (action === 'wall') this.switchTab('wall');
            else if (action === 'town') this.switchTab('town');
            else if (action === 'bag') this.openBag('all');
            else if (action === 'battle') this.enterBattle(this.store.data.currentStage);
          },
          onToast: toast,
        });
        this.tabViews.hall = hv;
        this.activeView = hv;
      } else if (tab === 'team') {
        const tv = new HeroTeamView(container, this.store, {
          onToast: toast,
          modalQueue: this.modalQueue,
          redDot: this.redDot,
          onOpenFormation: () => this.openFormation(),
          onOpenBag: (category) => this.openBag(category),
          onRoute: (target) => {
            if (target === 'gacha' || target === 'gacha_shop') this.switchTab('gacha');
            else if (target === 'hall_idle' || target === 'hall_stage' || target === 'hall_sweep') this.switchTab('hall');
            else toast('该功能将在后续里程碑开放');
          },
        });
        this.tabViews.team = tv;
        this.activeView = tv;
      } else if (tab === 'gacha') {
        const gv = new GachaView(container, this.store, {
          onToast: toast,
          modalQueue: this.modalQueue,
          onOpenFormation: () => this.openFormation(),
        });
        this.tabViews.gacha = gv;
        this.activeView = gv;
      } else if (tab === 'wall') {
        const wv = new WallView(container, this.store, {
          onToast: toast,
          modalQueue: this.modalQueue,
          redDot: this.redDot,
          onRoute: (target) => {
            if (target === 'gacha' || target === 'gacha_shop') this.switchTab('gacha');
            else if (target === 'team') this.switchTab('team');
            else this.switchTab('hall');
          },
        });
        this.tabViews.wall = wv;
        this.activeView = wv;
      }
    } catch (err) {
      const e = err as { message?: string; stack?: string };
      const entry = RuntimeDiagnostics.recordError('view_catch', e?.message ?? String(err), e?.stack);
      console.error('[SG_DIAG] switchTab error', err);
      this.showDiagnosticModal(entry, false);
    }
  }

  private openBag(initialCategory: BagCategory = 'all'): void {
    if (this.battleNode) return;
    RuntimeDiagnostics.recordTrail(`openBag:${initialCategory}`);
    this.bagView?.destroy();
    const toast = (msg: string) => showToast(this.toastLayer, msg);
    this.bagView = new BagView(
      this.modalLayer,
      this.store,
      {
        modalQueue: this.modalQueue,
        onToast: toast,
        onGoStarUp: (_heroId) => {
          this.bagView = null;
          this.switchTab('team');
          toast('请在门客列表中点击对应门客进行升星');
        },
        onRoute: (target) => {
          this.bagView = null;
          if (target === 'gacha') this.switchTab('gacha');
          else if (target === 'team') this.switchTab('team');
          else this.switchTab('hall');
        },
        onClose: () => {
          this.bagView = null;
          if (this.activeTab === 'hall' && this.activeView) {
            (this.activeView as HallView).render();
          } else if (this.activeTab === 'team' && this.activeView) {
            (this.activeView as HeroTeamView).render();
          }
        },
      },
      initialCategory,
    );
  }

  private openFormation(): void {
    if (this.battleNode) return;
    RuntimeDiagnostics.recordTrail('openFormation');
    this.formationView?.destroy();
    const toast = (msg: string) => showToast(this.toastLayer, msg);
    this.formationView = new FormationView(this.modalLayer, this.store, {
      onToast: toast,
      modalQueue: this.modalQueue,
      onGoGacha: () => {
        this.formationView?.destroy();
        this.formationView = null;
        this.switchTab('gacha');
      },
      onClose: () => {
        this.formationView?.destroy();
        this.formationView = null;
        if (this.activeTab === 'hall' && this.activeView) {
          (this.activeView as HallView).render();
        } else if (this.activeTab === 'team' && this.activeView) {
          (this.activeView as HeroTeamView).render();
        }
      },
    });
  }

  private enterBattle(stageId: number): void {
    RuntimeDiagnostics.recordTrail(`enterBattle:${stageId}`);
    if (this.battleNode) {
      this.battleNode.destroy();
      this.battleNode = null;
    }
    this.clearTabCache();
    this.navBar.active = false;

    this.battleNode = createNode('BattleRoot', DESIGN_W, DESIGN_H, this.pageLayer, 0, 0);
    const bv = this.battleNode.addComponent(BattleView);
    bv.init(this.store, stageId, {
      onExit: () => this.exitBattle(),
      onReplay: (sid) => this.enterBattle(sid),
      onNextStage: (nextId) => {
        this.store.selectStage(nextId);
        this.enterBattle(nextId);
      },
      onRoute: (route) => {
        this.exitBattle();
        if (route === 'team') this.switchTab('team');
        else if (route === 'formation') this.openFormation();
        else if (route === 'gacha') this.switchTab('gacha');
        else if (route === 'wall') this.switchTab('wall');
      },
    });
  }

  private exitBattle(): void {
    if (this.battleNode) {
      this.battleNode.destroy();
      this.battleNode = null;
    }
    this.navBar.active = true;
    AudioManager.inst.playBgm('bgm_hall');
    this.switchTab('hall');
    this.autoCloudSync();
  }
}

director.on(Director.EVENT_AFTER_SCENE_LAUNCH, () => {
  const scene = director.getScene();
  if (!scene) return;
  const canvas = scene.getChildByName('Canvas');
  if (canvas && !canvas.getComponent(GameApp)) {
    canvas.addComponent(GameApp);
  }
});
