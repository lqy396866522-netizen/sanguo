import {
  _decorator,
  Component,
  director,
  Director,
  Label,
  Node,
  profiler,
  ResolutionPolicy,
  view,
} from 'cc';
import type { BagCategory } from './core/configs/ItemConfigs.ts';
import { createP0RedDotSystem } from './core/RedDotRegistry.ts';
import type { RedDotSystem } from './core/RedDotSystem.ts';
import { PlayerStore } from './data/PlayerStore.ts';
import { ButtonFX } from './fx';
import { ArtAssetManager } from './view/ArtAssetManager';
import { AudioManager } from './view/AudioManager';
import { BagView } from './view/BagView';
import { BattleView } from './view/BattleView';
import { FormationView } from './view/FormationView';
import { GachaView } from './view/GachaView';
import { GuideOverlay, GuideTargetRegistry } from './view/GuideOverlay';
import { HallView } from './view/HallView';
import { HeroTeamView } from './view/HeroTeamView';
import { ModalQueue } from './view/ModalQueue';
import { attachRedDot } from './view/RedDotView';
import { createLabel, createNode, DESIGN_H, DESIGN_W, drawBox, showToast } from './view/UIKit';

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
  private activeView: { destroy: () => void } | null = null;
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
  }

  protected onDestroy(): void {
    this.guideOverlay?.destroy();
    this.guideOverlay = null;
    GuideTargetRegistry.clear();
    this.disposeRedDot?.();
    this.unsubLifecycle?.();
    if (this.visHandler && typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.visHandler);
    }
  }

  private bindAppLifecycle(): void {
    this.unsubLifecycle = this.store.onLifecycle((evt) => {
      if (evt === 'time_rollback') {
        showToast(this.toastLayer, '检测到系统时间异常，本次离线收益暂不发放');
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

  /** 存档双档均损坏时的强制模态兜底弹窗（【重试读取】/【重置新档】+ 二次确认） */
  private showSaveCorruptedModal(): void {
    this.modalLayer.removeAllChildren();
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
        this.modalLayer.removeAllChildren();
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
      this.modalLayer.removeAllChildren();
      this.switchTab('hall');
      showToast(this.toastLayer, '已为您创建全新存档');
    });
  }

  private renderNavBar(): void {
    this.navBar.removeAllChildren();
    // 图 2 同款暖棕木质底条 + 顶部浅金线
    drawBox(this.navBar, DESIGN_W, 120, '#593320', 0, '#D4A36A', 2.5);

    const tabs: Array<{ key: MainTab; label: string; iconBase: string; x: number; redDotPath: string }> = [
      { key: 'town', label: '城镇', iconBase: 'tab_town', x: -292, redDotPath: 'tab.town' },
      { key: 'hall', label: '主线', iconBase: 'tab_main', x: -146, redDotPath: 'tab.stage' },
      { key: 'team', label: '门客', iconBase: 'tab_hero', x: 0, redDotPath: 'tab.hero' },
      { key: 'gacha', label: '招贤', iconBase: 'tab_gacha', x: 146, redDotPath: 'tab.gacha' },
      { key: 'wall', label: '城墙', iconBase: 'tab_wall', x: 292, redDotPath: 'tab.wall' },
    ];

    for (const t of tabs) {
      const selected = this.activeTab === t.key;
      const item = createNode(`Tab_${t.key}`, 144, 118, this.navBar, t.x, 2);
      item.addComponent(ButtonFX);

      if (selected) {
        const hi = createNode('HiBg', 142, 116, item, 0, 0);
        drawBox(hi, 142, 116, '#F2C97D', 10, '#FEF08A', 2, 200);
      }

      const iconSz = selected ? 98 : 82;
      const iconY = selected ? 18 : 14;
      const iconNode = createNode('Icon', iconSz, iconSz, item, 0, iconY);
      const stateSuffix = selected ? 'on' : 'off';
      void ArtAssetManager.inst.applyToNode(iconNode, 'resources', `art/icons/${t.iconBase}_${stateSuffix}`);

      // 无底框白色/暖金幼圆粗体 + 深棕外描边，自然压在图标底部 1/4 处
      createLabel(
        t.label,
        selected ? 23 : 20,
        selected ? '#FEF08A' : '#FFFFFF',
        item,
        0,
        -32,
        130,
        Label.HorizontalAlign.CENTER,
        '#361A0B',
        3.5,
        true,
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

  private switchTab(tab: MainTab): void {
    if (this.battleNode) return;
    const toast = (msg: string) => showToast(this.toastLayer, msg);

    // 「城镇」为三期建设占位；「城墙」点击直接快捷强化城墙
    if (tab === 'town') {
      toast('「城镇建设」将在下个版本开放，敬请期待！');
      return;
    }
    if (tab === 'wall') {
      const res = this.store.upgradeWall();
      if (res.ok) AudioManager.inst.playSfx('sfx_levelup', 0.75);
      toast(res.message);
      if (this.activeTab === 'hall' && this.activeView) {
        (this.activeView as HallView).render();
      }
      return;
    }

    this.activeTab = tab;
    this.activeView?.destroy();
    this.activeView = null;
    this.pageLayer.removeAllChildren();
    this.renderNavBar();

    if (tab === 'hall') {
      this.activeView = new HallView(this.pageLayer, this.store, {
        modalLayer: this.modalLayer,
        modalQueue: this.modalQueue,
        onStartBattle: (stageId) => this.enterBattle(stageId),
        onOpenTeam: () => this.openFormation(),
        onRoute: (action) => {
          if (action === 'team') this.switchTab('team');
          else if (action === 'formation') this.openFormation();
          else if (action === 'gacha') this.switchTab('gacha');
          else if (action === 'wall') this.switchTab('wall');
          else if (action === 'bag') this.openBag('all');
          else if (action === 'battle') this.enterBattle(this.store.data.currentStage);
        },
        onToast: toast,
      });
    } else if (tab === 'team') {
      this.activeView = new HeroTeamView(this.pageLayer, this.store, {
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
    } else if (tab === 'gacha') {
      this.activeView = new GachaView(this.pageLayer, this.store, {
        onToast: toast,
        modalQueue: this.modalQueue,
        onOpenFormation: () => this.openFormation(),
      });
    }
  }

  private openBag(initialCategory: BagCategory = 'all'): void {
    if (this.battleNode) return;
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
    if (this.battleNode) {
      this.battleNode.destroy();
      this.battleNode = null;
    }
    this.activeView?.destroy();
    this.activeView = null;
    this.pageLayer.removeAllChildren();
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
