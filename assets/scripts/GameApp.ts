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
import { PlayerStore } from './data/PlayerStore.ts';
import { ButtonFX } from './fx';
import { ArtAssetManager } from './view/ArtAssetManager';
import { AudioManager } from './view/AudioManager';
import { BattleView } from './view/BattleView';
import { GachaView } from './view/GachaView';
import { HallView } from './view/HallView';
import { HeroTeamView } from './view/HeroTeamView';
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
  private battleNode: Node | null = null;

  protected onLoad(): void {
    view.setDesignResolutionSize(DESIGN_W, DESIGN_H, ResolutionPolicy.SHOW_ALL);
    profiler?.hideStats();

    this.store = new PlayerStore();
    AudioManager.inst.init(this.node);

    const bg = createNode('AppBg', DESIGN_W, DESIGN_H, this.node, 0, 0);
    drawBox(bg, DESIGN_W, DESIGN_H, '#0B1120', 0);

    this.pageLayer = createNode('PageLayer', DESIGN_W, DESIGN_H, this.node, 0, 0);
    this.navBar = createNode('BottomNav', DESIGN_W, 120, this.node, 0, -607);
    this.toastLayer = createNode('ToastLayer', DESIGN_W, DESIGN_H, this.node, 0, 0);

    this.renderNavBar();
    this.switchTab('hall');
    AudioManager.inst.playBgm('bgm_hall');
  }

  private renderNavBar(): void {
    this.navBar.removeAllChildren();
    // 图 2 同款暖棕木质底条 + 顶部浅金线
    drawBox(this.navBar, DESIGN_W, 120, '#593320', 0, '#D4A36A', 2.5);

    const tabs: Array<{ key: MainTab; label: string; iconBase: string; x: number }> = [
      { key: 'town', label: '城镇', iconBase: 'tab_town', x: -292 },
      { key: 'hall', label: '主线', iconBase: 'tab_main', x: -146 },
      { key: 'team', label: '门客', iconBase: 'tab_hero', x: 0 },
      { key: 'gacha', label: '招贤', iconBase: 'tab_gacha', x: 146 },
      { key: 'wall', label: '城墙', iconBase: 'tab_wall', x: 292 },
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
        onStartBattle: (stageId) => this.enterBattle(stageId),
        onOpenTeam: () => this.switchTab('team'),
        onToast: toast,
      });
    } else if (tab === 'team') {
      this.activeView = new HeroTeamView(this.pageLayer, this.store, toast);
    } else if (tab === 'gacha') {
      this.activeView = new GachaView(this.pageLayer, this.store, toast);
    }
  }

  private enterBattle(stageId: number): void {
    this.activeView?.destroy();
    this.activeView = null;
    this.pageLayer.removeAllChildren();
    this.navBar.active = false;

    this.battleNode = createNode('BattleRoot', DESIGN_W, DESIGN_H, this.pageLayer, 0, 0);
    const bv = this.battleNode.addComponent(BattleView);
    bv.init(this.store, stageId, () => this.exitBattle());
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
