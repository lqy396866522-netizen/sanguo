import { Label, Node, Vec3 } from 'cc';
import { RESEARCH_BRANCH_LABELS, RESEARCH_BRANCHES } from '../core/configs/ResearchConfigs.ts';
import type { ResearchItemView } from '../core/meta/ResearchSystem.ts';
import type { ResearchBranch } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ConfettiLayer } from '../fx';
import { AudioManager } from './AudioManager';
import type { ModalQueue } from './ModalQueue';
import { createButton, createLabel, createNode, destroyChildren, drawBox, formatNum } from './UIKit';

export interface ResearchPopupOptions {
  store: PlayerStore;
  modalQueue: ModalQueue;
  onToast: (msg: string) => void;
  onChanged?: () => void;
}

function costText(item: ResearchItemView): string {
  const c = item.cost;
  const parts: string[] = [];
  if (c.coin > 0) parts.push(`铜钱 ${formatNum(c.coin)}`);
  if (c.wood > 0) parts.push(`木材 ${formatNum(c.wood)}`);
  if (c.iron > 0) parts.push(`玄铁 ${formatNum(c.iron)}`);
  return `消耗：${parts.join('  ')}`;
}

/**
 * 《太学书院研究》弹窗（M4-2）：兵法 / 天时 / 经济 三分支共 10 项即时研究
 */
export class ResearchPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: ResearchPopupOptions;
  private branch: ResearchBranch = 'war';
  private lockedUntil = 0;

  constructor(parent: Node, opts: ResearchPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    this.root = createNode('ResearchPopup', 750, 1334, parent, 0, 0);
    this.render();
  }

  close(): void {
    if (this.root.isValid) this.root.destroy();
  }

  render(): void {
    if (!this.root.isValid) return;
    destroyChildren(this.root);

    const mask = createNode('Mask', 750, 1334, this.root, 0, 0);
    drawBox(mask, 750, 1334, '#000000', 0, undefined, 0, 185);
    mask.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    const panel = createNode('Panel', 706, 1080, this.root, 0, 10);
    drawBox(panel, 706, 1080, '#241610', 22, '#D4A36A', 2.5, 250);

    // 控件 01 / 02
    createLabel('太 学 书 院', 28, '#FEF08A', panel, 0, 496, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 496, () => {
      this.close();
      this.opts.onChanged?.();
    }, 22);

    const summary = this.store.getResearchSummary();

    // 控件 03
    createLabel(
      `书院 Lv.${summary.academyLv} · 已研究 ${summary.totalLevel} 级 · 研究即时生效`,
      15,
      '#FDE68A',
      panel,
      0,
      446,
      660,
      Label.HorizontalAlign.CENTER,
    );

    // 控件 04：分支页签（带红点）
    RESEARCH_BRANCHES.forEach((b, i) => {
      const active = b === this.branch;
      const tab = createButton(
        RESEARCH_BRANCH_LABELS[b],
        200,
        52,
        active ? '#B45309' : '#593320',
        active ? '#FEF08A' : '#8C5B35',
        panel,
        -214 + i * 214,
        396,
        () => {
          if (b === this.branch) return;
          this.branch = b;
          this.render();
        },
        22,
      );
      if (summary.branchRedDot[b]) {
        const dot = createNode('Dot', 16, 16, tab, 90, 20);
        drawBox(dot, 16, 16, '#EF4444', 8, '#FEF08A', 1.2);
      }
    });

    // 控件 05：研究条目
    const items = summary.items.filter((it) => it.config.branch === this.branch);
    items.forEach((it, idx) => this.renderItem(panel, it, 290 - idx * 140));

    createLabel(
      '书院等级决定可研究的阶数；研究不增加英雄攻击，仅提供便利与容错',
      14,
      '#94A3B8',
      panel,
      0,
      -490,
      660,
      Label.HorizontalAlign.CENTER,
    );
  }

  private renderItem(panel: Node, it: ResearchItemView, y: number): void {
    const card = createNode(`Research_${it.config.id}`, 666, 126, panel, 0, y);
    drawBox(
      card,
      666,
      126,
      '#2F1E16',
      16,
      it.canUpgradeNow ? '#4ADE80' : it.maxed ? '#FACC15' : '#8C5B35',
      it.canUpgradeNow ? 2.4 : 1.4,
      240,
    );

    createLabel(
      `${it.config.name}  Lv.${it.level}/${it.config.maxLevel}`,
      22,
      '#FEF08A',
      card,
      -110,
      38,
      420,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2,
      true,
    );
    createLabel(
      it.maxed ? `当前：${it.currentText}（已满级）` : `当前：${it.currentText} → 下一级：${it.nextText}`,
      15,
      '#E2E8F0',
      card,
      -110,
      6,
      420,
      Label.HorizontalAlign.LEFT,
    );
    createLabel(
      it.maxed ? '—' : it.academyOk ? costText(it) : `需书院 Lv.${it.requiredAcademyLv}`,
      15,
      it.maxed ? '#64748B' : !it.academyOk ? '#F87171' : it.affordable ? '#86EFAC' : '#F87171',
      card,
      -110,
      -26,
      420,
      Label.HorizontalAlign.LEFT,
    );

    // 控件 06：研究按钮
    const label = it.maxed ? '已满级' : !it.academyOk ? `书院 Lv.${it.requiredAcademyLv}` : '研究';
    const fill = it.maxed ? '#475569' : !it.academyOk ? '#475569' : it.affordable ? '#15803D' : '#B45309';
    createButton(label, 150, 56, fill, '#FEF08A', card, 246, 0, () => this.onClickUpgrade(it), 18);
  }

  private onClickUpgrade(it: ResearchItemView): void {
    const now = Date.now();
    if (now < this.lockedUntil) return;
    this.lockedUntil = now + 300;
    if (it.maxed) return;
    if (!it.academyOk) {
      this.opts.onToast(`需书院 Lv.${it.requiredAcademyLv}`);
      return;
    }
    const res = this.store.researchUpgrade(it.config.id);
    if (res.ok) {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      ConfettiLayer.burst(this.root, new Vec3(0, 80, 0), 40);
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
        onRoute: () => this.opts.onToast('可前往城镇收取木材/玄铁，或主线挂机获取铜钱'),
      });
      return;
    }
    this.opts.onToast(res.message);
  }
}
