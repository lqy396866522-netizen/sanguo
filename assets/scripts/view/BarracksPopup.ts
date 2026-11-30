import { Label, Node } from 'cc';
import type { TroopView } from '../core/meta/BarracksSystem.ts';
import type { BarracksActionResult } from '../core/meta/BarracksSystem.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import type { ModalQueue } from './ModalQueue';
import { createButton, createLabel, createNode, destroyChildren, drawBox, formatNum } from './UIKit';

export interface BarracksPopupOptions {
  store: PlayerStore;
  modalQueue: ModalQueue;
  onToast: (msg: string) => void;
  onChanged?: () => void;
}

function costText(t: TroopView): string {
  const c = t.config.cost;
  const parts: string[] = [];
  if (c.coin > 0) parts.push(`铜钱 ${formatNum(c.coin)}`);
  if (c.food > 0) parts.push(`粮草 ${formatNum(c.food)}`);
  if (c.iron > 0) parts.push(`玄铁 ${formatNum(c.iron)}`);
  return `每个：${parts.join(' ')}`;
}

/**
 * 《守城兵营》弹窗（M4-4.3）：即时造兵、携带方案、开局护盾预估
 */
export class BarracksPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: BarracksPopupOptions;
  private lockedUntil = 0;

  constructor(parent: Node, opts: BarracksPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    this.root = createNode('BarracksPopup', 750, 1334, parent, 0, 0);
    this.render();
  }

  close(): void {
    if (this.root.isValid) this.root.destroy();
  }

  /** 统一 300ms 防连点 */
  private guard(fn: () => void): () => void {
    return () => {
      const now = Date.now();
      if (now < this.lockedUntil) return;
      this.lockedUntil = now + 300;
      fn();
    };
  }

  private handle(res: BarracksActionResult): void {
    if (res.ok) {
      this.opts.onToast(res.message);
      this.opts.onChanged?.();
      this.render();
      return;
    }
    if (res.shortage) {
      this.opts.modalQueue.showResourceShortage({
        resourceId: res.shortage.resourceId,
        currentAmount: res.shortage.currentAmount,
        requiredAmount: res.shortage.requiredAmount,
        maxClearedStage: this.store.data.maxClearedStage,
        onRoute: () => this.opts.onToast('可前往城镇收取资源，或主线挂机获取'),
      });
      return;
    }
    this.opts.onToast(res.message);
  }

  render(): void {
    if (!this.root.isValid) return;
    destroyChildren(this.root);

    const mask = createNode('Mask', 750, 1334, this.root, 0, 0);
    drawBox(mask, 750, 1334, '#000000', 0, undefined, 0, 185);
    mask.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    const panel = createNode('Panel', 706, 860, this.root, 0, 20);
    drawBox(panel, 706, 860, '#241610', 22, '#D4A36A', 2.5, 250);

    // 控件 01 / 02
    createLabel('守 城 兵 营', 28, '#FEF08A', panel, 0, 396, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 396, () => {
      this.close();
      this.opts.onChanged?.();
    }, 22);

    const s = this.store.getBarracksSummary();
    // 控件 03
    createLabel(
      `兵营 Lv.${s.barracksLv} · 携带 ${s.carryTotal}/${s.carryCap} · 预估开局护盾 +${(s.shieldPct * 100).toFixed(1)}%${s.shieldCapped ? '（已封顶）' : ''}`,
      16,
      '#FDE68A',
      panel,
      0,
      346,
      660,
      Label.HorizontalAlign.CENTER,
    );

    // 控件 04：兵种行
    s.troops.forEach((t, i) => this.renderRow(panel, t, 230 - i * 170));

    // 控件 07 / 08
    createButton('一键携带最优', 280, 60, '#B45309', '#FEF08A', panel, -160, -300, this.guard(() => {
      this.handle(this.store.autoCarryTroops());
    }), 20);
    createButton('清空携带', 280, 60, '#475569', '#FEF08A', panel, 160, -300, this.guard(() => {
      this.handle(this.store.clearTroopCarry());
    }), 20);

    createLabel(
      '战斗开局扣除携带的守城兵并转为城墙护盾；胜利返还一半，失败或中途退出全部损失',
      14,
      '#94A3B8',
      panel,
      0,
      -380,
      660,
      Label.HorizontalAlign.CENTER,
    );
  }

  private renderRow(panel: Node, t: TroopView, y: number): void {
    const row = createNode(`Troop_${t.config.id}`, 666, 150, panel, 0, y);
    drawBox(row, 666, 150, t.unlocked ? '#2F1E16' : '#1E1B18', 16, t.unlocked ? t.config.colorHex : '#475569', 2, 240);

    createLabel(
      `${t.config.name}  护盾 +${(t.config.shieldPct * 100).toFixed(1)}%/个`,
      22,
      t.unlocked ? '#FEF08A' : '#94A3B8',
      row,
      -150,
      46,
      360,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2,
      true,
    );

    if (!t.unlocked) {
      createLabel(`兵营 Lv.${t.config.unlockLv} 解锁`, 20, '#94A3B8', row, -150, 0, 360, Label.HorizontalAlign.LEFT);
      return;
    }

    createLabel(`库存 ${t.stock}/${t.stockCap}`, 18, '#E2E8F0', row, -150, 14, 360, Label.HorizontalAlign.LEFT);
    createLabel(costText(t), 15, '#86EFAC', row, -150, -16, 360, Label.HorizontalAlign.LEFT);

    // 控件 05：造兵
    createButton('造×1', 110, 46, '#15803D', '#FEF08A', row, -230, -52, this.guard(() => {
      this.handle(this.store.trainTroops(t.config.id, 1));
    }), 17);
    createButton('造×10', 110, 46, '#15803D', '#FEF08A', row, -110, -52, this.guard(() => {
      this.handle(this.store.trainTroops(t.config.id, 10));
    }), 17);

    // 控件 06：携带 − / ＋
    createLabel('携带', 16, '#FDE68A', row, 150, 46, 80, Label.HorizontalAlign.CENTER);
    createButton('−', 56, 56, '#593320', '#FEF08A', row, 80, -4, this.guard(() => {
      this.handle(this.store.setTroopCarry(t.config.id, Math.max(0, t.carry - 1)));
    }), 28);
    createLabel(`${t.carry}`, 28, '#FFFFFF', row, 150, -4, 70, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
    createButton('＋', 56, 56, '#593320', '#FEF08A', row, 220, -4, this.guard(() => {
      this.handle(this.store.setTroopCarry(t.config.id, t.carry + 1));
    }), 28);
  }
}
