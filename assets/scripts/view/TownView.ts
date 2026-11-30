import { Label, Node, Vec3 } from 'cc';
import type { RedDotSystem } from '../core/RedDotSystem.ts';
import { TOWN_BUILDING_MAP } from '../core/configs/TownConfigs.ts';
import type { TownBuildingId } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ButtonFX, ConfettiLayer } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import { TownBuildingPopup } from './TownBuildingPopup';
import {
  bindThrottleClick,
  createButton,
  createLabel,
  createNode,
  destroyChildren,
  drawBox,
  formatNum,
} from './UIKit';

export interface TownViewDeps {
  onToast: (msg: string) => void;
  onRouteGacha: () => void;
  onOpenMarket?: () => void;
  onOpenAcademy?: () => void;
  onOpenBarracks?: () => void;
  redDot?: RedDotSystem;
}

function formatSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/**
 * 独立全屏《主城城镇》页签（M4-4.1 · 9 建筑 / 气泡收取 / 队列与加速）
 */
export class TownView {
  readonly root: Node;
  private store: PlayerStore;
  private deps: TownViewDeps;
  private activePopup: TownBuildingPopup | null = null;
  private tickTimer: ReturnType<typeof setInterval> | null = null;

  constructor(parent: Node, store: PlayerStore, deps: TownViewDeps) {
    this.store = store;
    this.deps = deps;
    this.root = createNode('TownView', 750, 1334, parent, 0, 0);
    this.render();
    this.tickTimer = setInterval(() => {
      if (!this.root.isValid || !this.root.activeInHierarchy) return;
      const summary = this.store.getTownSummary();
      if (summary.activeQueues.length > 0) {
        this.render();
      }
    }, 1000);
  }

  render(): void {
    destroyChildren(this.root);

    // 1. 背景图（优先加载 gpt-ge 城镇背景，无图时兜底深棕沙盘底色）
    const bg = createNode('TownBg', 750, 1334, this.root, 0, 0);
    drawBox(bg, 750, 1334, '#21150E', 0);
    void ArtAssetManager.inst.applyToNode(bg, 'resources', 'art/town/bg_town_main');

    const summary = this.store.getTownSummary();
    const res = this.store.resources;

    // 2. 顶部资源栏（铜钱 / 粮草 / 木材 / 玄铁 / 加速令）
    const topBar = createNode('TownTopBar', 710, 96, this.root, 0, 548);
    drawBox(topBar, 710, 96, '#241610', 16, '#D4A36A', 2, 235);
    createLabel('主 城 建 设', 24, '#FEF08A', topBar, -220, 22, 220, Label.HorizontalAlign.LEFT, '#1C100B', 2.5, true);
    createLabel(
      `府邸加成：产量 +${Math.round(summary.mansionOutputPct * 100)}% · 城墙 +${Math.round(summary.mansionWallHpPct * 100)}%`,
      15,
      '#86EFAC',
      topBar,
      110,
      22,
      430,
      Label.HorizontalAlign.RIGHT,
    );

    const resItems = [
      { label: '铜钱', val: formatNum(res.get('coin')), x: -272 },
      { label: '粮草', val: formatNum(res.get('food')), x: -136 },
      { label: '木材', val: formatNum(res.get('wood')), x: 0 },
      { label: '玄铁', val: formatNum(res.get('iron')), x: 136 },
      { label: '加速令', val: formatNum(res.get('speed_token')), x: 272 },
    ];
    resItems.forEach((it) => {
      createLabel(`${it.label} ${it.val}`, 15, '#FDE68A', topBar, it.x, -20, 130, Label.HorizontalAlign.CENTER);
    });

    // 3. 建造队列状态栏
    const queueBar = createNode('QueueBar', 710, 62, this.root, 0, 456);
    drawBox(queueBar, 710, 62, '#1B110C', 14, '#8C5B35', 1.6, 230);
    if (summary.activeQueues.length === 0) {
      createLabel(
        `建造队列 (${summary.activeQueues.length}/${summary.maxQueues})：空闲中 · 点击下方任意建筑即可升级`,
        16,
        '#CBD5E1',
        queueBar,
        0,
        0,
        660,
        Label.HorizontalAlign.CENTER,
      );
    } else {
      const firstQ = summary.activeQueues[0];
      const bInfo = summary.buildings.find((x) => x.id === firstQ.buildingId);
      createLabel(
        `队列 (${summary.activeQueues.length}/${summary.maxQueues})：${bInfo?.name ?? firstQ.buildingId} → Lv.${firstQ.targetLevel}  剩余 ${formatSec(bInfo?.remainSec ?? 0)}`,
        16,
        '#FEF08A',
        queueBar,
        -76,
        0,
        500,
        Label.HorizontalAlign.LEFT,
      );
      createButton('加速', 110, 40, '#0284C7', '#FEF08A', queueBar, 276, 0, () => {
        this.openBuildingPopup(firstQ.buildingId);
      }, 15);
    }

    // 4. 3×3 Q版城镇建筑沙盘（9 座建筑）
    summary.buildings.forEach((b, idx) => {
      const col = idx % 3;
      const row = Math.floor(idx / 3);
      const bx = -226 + col * 226;
      const by = 278 - row * 244;
      const cfg = TOWN_BUILDING_MAP[b.id];
      const isUpgrading = Boolean(b.upgradingItem);

      const card = createNode(`Building_${b.id}`, 208, 224, this.root, bx, by);
      card.addComponent(ButtonFX);
      drawBox(
        card,
        208,
        224,
        '#2A1A12',
        16,
        isUpgrading ? '#38BDF8' : b.pendingAmount > 0 ? '#4ADE80' : cfg.colorHex,
        isUpgrading || b.pendingAmount > 0 ? 2.4 : 1.6,
        232,
      );

      // Q版建筑图标（自动回退文字徽章）
      const iconBg = createNode('IconBg', 120, 114, card, 0, 24);
      const fb = createLabel(cfg.name.slice(0, 2), 28, cfg.colorHex, iconBg, 0, 0, 110, Label.HorizontalAlign.CENTER, '#1C100B', 2.5, true);
      const img = createNode('Img', 116, 116, iconBg, 0, 0);
      void ArtAssetManager.inst.applyToNode(img, 'resources', `art/town/${cfg.iconKey}`, () => {
        if (fb.isValid) fb.node.active = false;
      });

      createLabel(b.name, 19, '#FEF08A', card, 0, -52, 196, Label.HorizontalAlign.CENTER, '#1C100B', 2.5, true);
      createLabel(
        isUpgrading ? `扩建中 ${formatSec(b.remainSec)}` : `Lv.${b.level}`,
        15,
        isUpgrading ? '#7DD3FC' : '#FDE68A',
        card,
        0,
        -80,
        196,
        Label.HorizontalAlign.CENTER,
      );

      // 资源气泡角标
      if (b.pendingAmount > 0) {
        const bubble = createNode('Bubble', 112, 28, card, 38, 92);
        drawBox(bubble, 112, 28, '#15803D', 14, '#86EFAC', 1.5);
        createLabel(`+${formatNum(b.pendingAmount)}`, 14, '#FEF08A', bubble, 0, 0, 104, Label.HorizontalAlign.CENTER);
      }

      bindThrottleClick(card, () => {
        AudioManager.inst.playSfx('sfx_click', 0.68);
        this.openBuildingPopup(b.id);
      });
    });

    // 5. 底部【一键收取】操作栏（避开底部 120px 导航栏）
    const pendingEntries = Object.entries(summary.totalPendingByResource);
    const resNames: Record<string, string> = { wood: '木', iron: '铁', coin: '钱', food: '粮' };
    const previewStr =
      pendingEntries.length > 0
        ? `待收：${pendingEntries.map(([k, v]) => `${resNames[k] ?? k}+${formatNum(v)}`).join('  ')}`
        : '各资源建筑稳步生产中...';
    createLabel(previewStr, 16, '#FDE68A', this.root, -110, -448, 430, Label.HorizontalAlign.LEFT, '#1C100B', 2);

    const collectBtn = createButton(
      summary.hasPendingResources ? '一键收取' : '暂无可收',
      188,
      54,
      summary.hasPendingResources ? '#15803D' : '#475569',
      '#FEF08A',
      this.root,
      236,
      -448,
      () => {
        const resAll = this.store.collectAllTownResources();
        this.deps.onToast(resAll.message);
        if (resAll.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.9);
          ConfettiLayer.burst(this.root, new Vec3(236, -448, 0), 24);
          this.render();
        }
      },
      18,
    );
    if (summary.hasReadyToCollect) {
      const dot = createNode('Dot', 18, 18, collectBtn, 82, 20);
      drawBox(dot, 18, 18, '#EF4444', 9, '#FEF08A', 1.2);
    }
  }

  private openBuildingPopup(buildingId: TownBuildingId): void {
    this.activePopup?.close();
    this.activePopup = new TownBuildingPopup(this.root, {
      store: this.store,
      buildingId,
      onToast: this.deps.onToast,
      onRouteGacha: this.deps.onRouteGacha,
      onOpenMarket: this.deps.onOpenMarket,
      onOpenAcademy: this.deps.onOpenAcademy,
      onOpenBarracks: this.deps.onOpenBarracks,
      onChanged: () => this.render(),
    });
  }

  destroy(): void {
    if (this.tickTimer !== null) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
    this.activePopup?.close();
    if (this.root.isValid) this.root.destroy();
  }
}
