import { Label, Node, tween, Vec3 } from 'cc';
import {
  getAvailableSources,
  getResourceMeta,
  type RouteTarget,
} from '../core/configs/ResourceSourceConfigs.ts';
import { ModalQueueCore, type ModalTask } from '../core/ModalQueueCore.ts';
import { formatNum } from '../core/ResourceManager.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ButtonFX } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import {
  bindThrottleClick,
  createLabel,
  createNode,
  DESIGN_H,
  DESIGN_W,
  drawBox,
  showToast,
} from './UIKit';

export interface ConfirmModalOptions {
  title: string;
  content: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  mandatory?: boolean;
  /** 仅元宝消耗 ≥ 100 时传入 key 并设 allowSkipToday = true；不可逆操作禁止传入 */
  confirmKey?: string;
  allowSkipToday?: boolean;
  onConfirm: () => void;
  onCancel?: () => void;
}

export interface ShortageModalOptions {
  resourceId: string;
  currentAmount: number;
  requiredAmount: number;
  maxClearedStage: number;
  onRoute: (target: RouteTarget) => void;
}

export interface RuleModalOptions {
  title: string;
  content: string;
}

export interface SummaryItem {
  resourceId: string;
  amount: number;
}

export interface SummaryModalOptions {
  title: string;
  subtitle?: string;
  items: SummaryItem[];
}

type ModalPayload =
  | { kind: 'confirm'; opts: ConfirmModalOptions }
  | { kind: 'shortage'; opts: ShortageModalOptions }
  | { kind: 'rule'; opts: RuleModalOptions }
  | { kind: 'summary'; opts: SummaryModalOptions };

/**
 * 全局通用模态弹窗队列管理器（GEN-03 / GEN-04 / GEN-05 / GEN-06 / GEN-10）
 * - 同时仅显示 1 个模态弹窗，队列上限 5，关闭后依次出队
 */
export class ModalQueue {
  private layer: Node;
  private toastLayer: Node;
  private store: PlayerStore;
  private core: ModalQueueCore<ModalPayload>;
  private activeMask: Node | null = null;
  private seq = 0;

  constructor(layer: Node, toastLayer: Node, store: PlayerStore) {
    this.layer = layer;
    this.toastLayer = toastLayer;
    this.store = store;
    this.core = new ModalQueueCore<ModalPayload>((task) => this.renderTask(task), 5);
  }

  showConfirm(opts: ConfirmModalOptions): void {
    // 若允许今日不再提示且今日已勾选，直接免弹窗执行
    if (opts.allowSkipToday && opts.confirmKey && this.store.shouldSkipConfirm(opts.confirmKey)) {
      opts.onConfirm();
      return;
    }
    this.core.enqueue({
      id: `confirm_${++this.seq}`,
      payload: { kind: 'confirm', opts },
      mandatory: opts.mandatory,
    });
  }

  showResourceShortage(opts: ShortageModalOptions): void {
    this.core.enqueue({
      id: `shortage_${++this.seq}`,
      payload: { kind: 'shortage', opts },
    });
  }

  showRule(opts: RuleModalOptions): void {
    this.core.enqueue({
      id: `rule_${++this.seq}`,
      payload: { kind: 'rule', opts },
    });
  }

  showSummary(opts: SummaryModalOptions): void {
    this.core.enqueue({
      id: `summary_${++this.seq}`,
      payload: { kind: 'summary', opts },
    });
  }

  closeCurrent(): void {
    if (this.activeMask && this.activeMask.isValid) {
      this.activeMask.destroy();
    }
    this.activeMask = null;
    this.core.dismissCurrent();
  }

  private renderTask(task: ModalTask<ModalPayload>): void {
    if (this.activeMask && this.activeMask.isValid) {
      this.activeMask.destroy();
    }

    const mask = createNode(`Modal_${task.id}`, DESIGN_W, DESIGN_H, this.layer, 0, 0);
    drawBox(mask, DESIGN_W, DESIGN_H, '#000000', 0, undefined, 0, 180);
    this.activeMask = mask;

    const mandatory = Boolean(task.mandatory);
    mask.on(Node.EventType.TOUCH_END, () => {
      if (mandatory) return;
      if (task.payload.kind === 'confirm') {
        task.payload.opts.onCancel?.();
      }
      this.closeCurrent();
    });

    const p = task.payload;
    let panel: Node;
    if (p.kind === 'confirm') panel = this.buildConfirmPanel(mask, p.opts);
    else if (p.kind === 'shortage') panel = this.buildShortagePanel(mask, p.opts);
    else if (p.kind === 'rule') panel = this.buildRulePanel(mask, p.opts);
    else panel = this.buildSummaryPanel(mask, p.opts);

    panel.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    panel.setScale(new Vec3(0.88, 0.88, 1));
    tween(panel).to(0.16, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
  }

  private buildConfirmPanel(mask: Node, opts: ConfirmModalOptions): Node {
    const h = opts.allowSkipToday && opts.confirmKey ? 350 : 300;
    const panel = createNode('ConfirmPanel', 520, h, mask, 0, 20);
    drawBox(panel, 520, h, '#2B1B12', 16, opts.danger ? '#FCA5A5' : '#D4A36A', 3, 250);

    createLabel(
      opts.title,
      28,
      opts.danger ? '#FCA5A5' : '#FEF08A',
      panel,
      0,
      h / 2 - 48,
      460,
      Label.HorizontalAlign.CENTER,
      '#2B1408',
      3,
      true,
    );
    createLabel(
      opts.content,
      22,
      '#F8FAFC',
      panel,
      0,
      opts.allowSkipToday ? 28 : 10,
      460,
      Label.HorizontalAlign.CENTER,
      '#2B1408',
      2,
    );

    let skipToday = false;
    if (opts.allowSkipToday && opts.confirmKey) {
      const checkRow = createNode('SkipRow', 260, 40, panel, 0, -34);
      const box = createNode('CheckBox', 28, 28, checkRow, -96, 0);
      drawBox(box, 28, 28, '#1E293B', 6, '#D4A36A', 2);
      const tick = createLabel('', 20, '#86EFAC', box, 0, 0, 28, Label.HorizontalAlign.CENTER, undefined, 0, true);
      createLabel('今日不再提示', 20, '#E2E8F0', checkRow, 18, 0, 180, Label.HorizontalAlign.LEFT, '#2B1408', 2);
      checkRow.on(Node.EventType.TOUCH_END, () => {
        skipToday = !skipToday;
        tick.string = skipToday ? '✓' : '';
      });
    }

    const btnY = -h / 2 + 58;
    const cancelBtn = createNode('BtnCancel', 190, 62, panel, -112, btnY);
    cancelBtn.addComponent(ButtonFX);
    drawBox(cancelBtn, 190, 62, '#475569', 12, '#CBD5E1', 2);
    createLabel(opts.cancelText ?? '取消', 23, '#FFFFFF', cancelBtn, 0, 0, 170, Label.HorizontalAlign.CENTER, '#1E293B', 2.5, true);
    bindThrottleClick(cancelBtn, () => {
      opts.onCancel?.();
      this.closeCurrent();
    });

    const okBtn = createNode('BtnConfirm', 190, 62, panel, 112, btnY);
    okBtn.addComponent(ButtonFX);
    drawBox(okBtn, 190, 62, opts.danger ? '#B91C1C' : '#D97706', 12, opts.danger ? '#FECACA' : '#FEF08A', 2);
    createLabel(opts.confirmText ?? '确认', 23, '#FFFFFF', okBtn, 0, 0, 170, Label.HorizontalAlign.CENTER, '#361A0B', 2.5, true);
    bindThrottleClick(okBtn, () => {
      if (skipToday && opts.confirmKey) {
        this.store.markSkipConfirmToday(opts.confirmKey);
      }
      this.closeCurrent();
      opts.onConfirm();
    });

    return panel;
  }

  private buildShortagePanel(mask: Node, opts: ShortageModalOptions): Node {
    const meta = getResourceMeta(opts.resourceId);
    const sources = getAvailableSources(opts.resourceId);
    const h = Math.max(320, 210 + sources.length * 88);
    const panel = createNode('ShortagePanel', 550, h, mask, 0, 20);
    drawBox(panel, 550, h, '#2B1B12', 16, '#D4A36A', 3, 250);

    createLabel(`${meta.name}不足`, 28, '#FEF08A', panel, 0, h / 2 - 44, 420, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);
    createLabel(
      `当前持有 ${formatNum(opts.currentAmount)} / 需要 ${formatNum(opts.requiredAmount)}`,
      21,
      '#FCA5A5',
      panel,
      0,
      h / 2 - 84,
      480,
      Label.HorizontalAlign.CENTER,
      '#2B1408',
      2,
    );

    // 右上角关闭按钮
    const closeBtn = createNode('BtnClose', 48, 48, panel, 240, h / 2 - 38);
    closeBtn.addComponent(ButtonFX);
    drawBox(closeBtn, 48, 48, '#593320', 24, '#D4A36A', 2);
    createLabel('×', 28, '#FFFFFF', closeBtn, 0, 2, 48, Label.HorizontalAlign.CENTER, '#2B1408', 2, true);
    bindThrottleClick(closeBtn, () => this.closeCurrent());

    const startY = h / 2 - 150;
    sources.forEach((src, i) => {
      const rowY = startY - i * 86;
      const row = createNode(`Src_${i}`, 496, 74, panel, 0, rowY);
      drawBox(row, 496, 74, '#3B2518', 12, '#8C5B35', 1.5);
      createLabel(src.title, 22, '#FEF08A', row, -76, 14, 310, Label.HorizontalAlign.LEFT, '#2B1408', 2, true);
      createLabel(src.desc, 17, '#CBD5E1', row, -76, -15, 310, Label.HorizontalAlign.LEFT);

      const unlocked = !src.unlockStage || opts.maxClearedStage >= src.unlockStage;
      const goBtn = createNode('BtnGo', 118, 48, row, 172, 0);
      goBtn.addComponent(ButtonFX);
      drawBox(goBtn, 118, 48, unlocked ? '#16A34A' : '#475569', 10, unlocked ? '#86EFAC' : '#94A3B8', 2);
      createLabel(unlocked ? '前往' : '未解锁', 20, '#FFFFFF', goBtn, 0, 0, 110, Label.HorizontalAlign.CENTER, '#14532D', 2, true);
      bindThrottleClick(goBtn, () => {
        if (!unlocked) {
          showToast(this.toastLayer, `通关 1-${src.unlockStage} 后解锁该途径`);
          return;
        }
        this.closeCurrent();
        opts.onRoute(src.route);
      });
    });

    return panel;
  }

  private buildRulePanel(mask: Node, opts: RuleModalOptions): Node {
    const panel = createNode('RulePanel', 540, 440, mask, 0, 20);
    drawBox(panel, 540, 440, '#2B1B12', 16, '#D4A36A', 3, 250);
    createLabel(opts.title, 28, '#FEF08A', panel, 0, 174, 480, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);
    createLabel(opts.content, 21, '#F1F5F9', panel, 0, 20, 470, Label.HorizontalAlign.LEFT, '#2B1408', 1.5);

    const okBtn = createNode('BtnKnown', 220, 62, panel, 0, -162);
    okBtn.addComponent(ButtonFX);
    drawBox(okBtn, 220, 62, '#D97706', 12, '#FEF08A', 2);
    createLabel('我知道了', 23, '#FFFFFF', okBtn, 0, 0, 200, Label.HorizontalAlign.CENTER, '#361A0B', 2.5, true);
    bindThrottleClick(okBtn, () => this.closeCurrent());
    return panel;
  }

  private buildSummaryPanel(mask: Node, opts: SummaryModalOptions): Node {
    AudioManager.inst.playSfx('sfx_levelup', 0.7);
    const panel = createNode('SummaryPanel', 540, 390, mask, 0, 20);
    drawBox(panel, 540, 390, '#2B1B12', 16, '#FEF08A', 3, 250);
    createLabel(opts.title, 28, '#FEF08A', panel, 0, 148, 480, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);
    if (opts.subtitle) {
      createLabel(opts.subtitle, 19, '#CBD5E1', panel, 0, 108, 480, Label.HorizontalAlign.CENTER);
    }

    const cols = Math.min(4, Math.max(1, opts.items.length));
    const gap = 114;
    const startX = -((cols - 1) * gap) / 2;
    opts.items.slice(0, 8).forEach((item, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const x = startX + col * gap;
      const y = 32 - row * 108;
      const meta = getResourceMeta(item.resourceId);

      const cell = createNode(`Item_${idx}`, 94, 94, panel, x, y);
      drawBox(cell, 94, 94, '#3B2518', 12, meta.colorHex, 2);
      const iconBox = createNode('Icon', 56, 56, cell, 0, 10);
      const fallback = createLabel(meta.shortTag, 24, meta.colorHex, iconBox, 0, 0, 56, Label.HorizontalAlign.CENTER, '#2B1408', 2.5, true);
      void ArtAssetManager.inst.applyToNode(iconBox, 'resources', `art/icons/${meta.iconKey}`, () => {
        if (fallback.node.isValid) fallback.node.active = false;
      });
      createLabel(`×${formatNum(item.amount)}`, 18, '#FFFFFF', cell, 0, -30, 90, Label.HorizontalAlign.CENTER, '#2B1408', 2.5, true);
    });

    const okBtn = createNode('BtnSummaryOk', 220, 62, panel, 0, -142);
    okBtn.addComponent(ButtonFX);
    drawBox(okBtn, 220, 62, '#16A34A', 12, '#86EFAC', 2);
    createLabel('确定', 24, '#FFFFFF', okBtn, 0, 0, 200, Label.HorizontalAlign.CENTER, '#14532D', 2.5, true);
    bindThrottleClick(okBtn, () => this.closeCurrent());
    return panel;
  }
}
