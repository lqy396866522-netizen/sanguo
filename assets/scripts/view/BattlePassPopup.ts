import { Label, Node, Vec3 } from 'cc';
import { ITEM_CONFIG_MAP } from '../core/configs/ItemConfigs.ts';
import { PASS_PRODUCT_PRICE_FEN } from '../core/configs/BattlePassConfigs.ts';
import type { PassCellState, PassSummary } from '../core/meta/BattlePassSystem.ts';
import type { IPaymentProvider } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ConfettiLayer } from '../fx';
import type { ModalQueue } from './ModalQueue';
import { createButton, createLabel, createNode, destroyChildren, drawBox, formatNum } from './UIKit';

export interface BattlePassPopupOptions {
  store: PlayerStore;
  provider: IPaymentProvider | null;
  modalQueue: ModalQueue;
  onToast: (msg: string) => void;
  onChanged?: () => void;
}

type PassTab = 'reward' | 'task';

const PAGE_SIZE = 6;
const NAMES: Record<string, string> = { gem: '元宝', coin: '铜钱', food: '粮草' };

function resName(id: string): string {
  return NAMES[id] ?? ITEM_CONFIG_MAP[id]?.name ?? id;
}

function rewardsText(r: Record<string, number>): string {
  return Object.entries(r)
    .map(([id, n]) => `${resName(id)}×${formatNum(n)}`)
    .join(' ');
}

function yuan(fen: number): string {
  return `¥${(fen / 100).toFixed(fen % 100 === 0 ? 0 : 2)}`;
}

/**
 * 《新官上任》战令弹窗（M4-4.8）：奖励（免费/进阶双轨）与任务两个页签，一键领取、元宝买级、进阶令购买。
 * 付费开关关闭且未购买进阶令时，完全隐藏进阶轨与购买入口。
 */
export class BattlePassPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: BattlePassPopupOptions;
  private tab: PassTab = 'reward';
  private page = 0;
  private busy = false;
  private lockedUntil = 0;

  constructor(parent: Node, opts: BattlePassPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    const s = this.store.getPassSummary();
    const target = s.rows.find((r) => r.free.state === 'claimable' || r.paid?.state === 'claimable')?.level ?? s.level + 1;
    this.page = Math.max(0, Math.min(Math.ceil(s.rows.length / PAGE_SIZE) - 1, Math.floor((target - 1) / PAGE_SIZE)));
    this.root = createNode('BattlePassPopup', 750, 1334, parent, 0, 0);
    this.render();
  }

  close(): void {
    if (this.root.isValid) this.root.destroy();
  }

  private guard(fn: () => void): () => void {
    return () => {
      const now = Date.now();
      if (this.busy || now < this.lockedUntil) return;
      this.lockedUntil = now + 300;
      fn();
    };
  }

  private afterResult(res: { ok: boolean; message: string; rewards?: Record<string, number>; shortage?: { resourceId: string; currentAmount: number; requiredAmount: number } }, celebrate: boolean): void {
    if (res.ok) {
      const extra = res.rewards ? `：${rewardsText(res.rewards)}` : '';
      this.opts.onToast(`${res.message}${extra}`);
      if (celebrate) ConfettiLayer.burst(this.root, new Vec3(0, 80, 0), 40);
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
        onRoute: () => this.opts.onToast('元宝可通过广告、活动或充值获得'),
      });
      return;
    }
    this.opts.onToast(res.message);
    this.render();
  }

  private async doBuyPass(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const overlay = createNode('PayingMask', 750, 1334, this.root, 0, 0);
    drawBox(overlay, 750, 1334, '#000000', 0, undefined, 0, 160);
    overlay.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });
    createLabel('支付中…', 30, '#FEF08A', overlay, 0, 0, 400, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    const res = await this.store.purchasePassToken(this.opts.provider);
    this.busy = false;
    if (!this.root.isValid) return;
    this.afterResult(res, true);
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

    createLabel('新 官 上 任', 28, '#FEF08A', panel, 0, 496, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 496, () => {
      if (this.busy) return;
      this.close();
      this.opts.onChanged?.();
    }, 22);

    const s = this.store.getPassSummary();

    createLabel(`第 ${s.seasonId + 1} 赛季 · 剩余 ${s.daysLeft} 天`, 16, '#FDE68A', panel, 0, 446, 600, Label.HorizontalAlign.CENTER);

    // 控件 04：等级与经验条
    createLabel(`Lv.${s.level}`, 34, '#FFFFFF', panel, -260, 400, 120, Label.HorizontalAlign.LEFT, '#1C100B', 3, true);
    const bar = createNode('XpBar', 440, 22, panel, 40, 400);
    drawBox(bar, 440, 22, '#1E293B', 11, '#64748B', 1.5);
    const ratio = s.maxed ? 1 : s.xpInLevel / s.xpPerLevel;
    const fillW = Math.max(8, Math.round(440 * ratio));
    const fill = createNode('XpFill', fillW, 18, bar, -(440 - fillW) / 2, 0);
    drawBox(fill, fillW, 18, '#F59E0B', 9);
    createLabel(s.maxed ? '已满级' : `经验 ${s.xpInLevel}/${s.xpPerLevel}`, 14, '#FFFFFF', bar, 0, 0, 300, Label.HorizontalAlign.CENTER);

    // 控件 05：页签
    (['reward', 'task'] as PassTab[]).forEach((t, i) => {
      const active = t === this.tab;
      const btn = createButton(
        t === 'reward' ? '奖励' : '任务',
        300,
        50,
        active ? '#B45309' : '#593320',
        active ? '#FEF08A' : '#8C5B35',
        panel,
        i === 0 ? -160 : 160,
        344,
        () => {
          if (this.busy || t === this.tab) return;
          this.tab = t;
          this.render();
        },
        21,
      );
      if (t === 'reward' && s.redDot) {
        const d = createNode('Dot', 16, 16, btn, 130, 18);
        drawBox(d, 16, 16, '#EF4444', 8, '#FEF08A', 1.2);
      }
    });

    if (this.tab === 'reward') this.renderRewards(panel, s);
    else this.renderTasks(panel, s);
  }

  private renderRewards(panel: Node, s: PassSummary): void {
    const totalPages = Math.ceil(s.rows.length / PAGE_SIZE);
    this.page = Math.max(0, Math.min(totalPages - 1, this.page));
    const slice = s.rows.slice(this.page * PAGE_SIZE, (this.page + 1) * PAGE_SIZE);

    createLabel('免费', 16, '#86EFAC', panel, s.showPaidTrack ? -110 : 60, 296, 200, Label.HorizontalAlign.CENTER);
    if (s.showPaidTrack) createLabel('进阶', 16, '#FCA5A5', panel, 190, 296, 200, Label.HorizontalAlign.CENTER);

    slice.forEach((row, idx) => {
      const y = 230 - idx * 88;
      createLabel(`${row.level}级`, 22, '#FEF08A', panel, -290, y, 90, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
      const freeX = s.showPaidTrack ? -110 : 60;
      const freeW = s.showPaidTrack ? 250 : 480;
      this.renderCell(panel, freeX, y, freeW, row.free.rewards, row.free.state, () => {
        this.afterResult(this.store.claimPassRewardAt('free', row.level), false);
      });
      if (row.paid) {
        const paid = row.paid;
        this.renderCell(panel, 190, y, 250, paid.rewards, paid.state, () => {
          this.afterResult(this.store.claimPassRewardAt('paid', row.level), false);
        });
      }
    });

    // 翻页
    createButton('◀', 76, 38, this.page > 0 ? '#593320' : '#334155', '#FEF08A', panel, -90, -310, () => {
      if (this.page <= 0) return;
      this.page -= 1;
      this.render();
    }, 16);
    createLabel(`${this.page + 1} / ${totalPages}`, 16, '#FDE68A', panel, 0, -310, 80, Label.HorizontalAlign.CENTER);
    createButton('▶', 76, 38, this.page < totalPages - 1 ? '#593320' : '#334155', '#FEF08A', panel, 90, -310, () => {
      if (this.page >= totalPages - 1) return;
      this.page += 1;
      this.render();
    }, 16);

    // 一键领取 / 买级
    const canClaim = s.claimableCount > 0;
    createButton(canClaim ? `一键领取（${s.claimableCount}）` : '暂无可领', 300, 58, canClaim ? '#15803D' : '#475569', '#FEF08A', panel, -170, -380, this.guard(() => {
      if (!canClaim) {
        this.opts.onToast('暂无可领取的奖励');
        return;
      }
      this.afterResult(this.store.claimAllPassRewards(), true);
    }), 20);
    createButton(s.maxed ? '已满级' : `买级 元宝×${s.buyLevelGem}`, 300, 58, s.maxed ? '#475569' : '#B45309', '#FEF08A', panel, 170, -380, this.guard(() => {
      if (s.maxed) {
        this.opts.onToast('已满级');
        return;
      }
      this.opts.modalQueue.showConfirm({
        title: '确认买级',
        content: `花费 ${s.buyLevelGem} 元宝提升 1 级？`,
        confirmText: '确认',
        cancelText: '取消',
        onConfirm: () => this.afterResult(this.store.buyPassLevelWithGem(), false),
      });
    }), 20);

    // 购买进阶令（仅付费开关开启且支付可用）
    const payReady = s.payEnabled && this.opts.provider !== null && this.opts.provider.isAvailable();
    if (s.paid) {
      createLabel('进阶令已激活', 18, '#86EFAC', panel, 0, -450, 400, Label.HorizontalAlign.CENTER);
    } else if (payReady) {
      createButton(`购买进阶令 ${yuan(PASS_PRODUCT_PRICE_FEN)}`, 360, 58, '#9F1239', '#FEF08A', panel, 0, -450, this.guard(() => {
        this.opts.modalQueue.showConfirm({
          title: '确认支付',
          content: `确认支付 ${yuan(PASS_PRODUCT_PRICE_FEN)} 购买本赛季进阶令？`,
          confirmText: '确认支付',
          cancelText: '取消',
          onConfirm: () => {
            void this.doBuyPass();
          },
        });
      }), 20);
    }
    createLabel('赛季结束时未领取的奖励会通过邮件补发', 13, '#94A3B8', panel, 0, -505, 600, Label.HorizontalAlign.CENTER);
  }

  private renderCell(
    panel: Node,
    x: number,
    y: number,
    w: number,
    rewards: Record<string, number>,
    state: PassCellState,
    onClaim: () => void,
  ): void {
    const cell = createNode('Cell', w, 76, panel, x, y);
    const claimable = state === 'claimable';
    drawBox(
      cell,
      w,
      76,
      state === 'claimed' ? '#1E1B18' : '#2F1E16',
      12,
      claimable ? '#4ADE80' : state === 'claimed' ? '#475569' : '#8C5B35',
      claimable ? 2.4 : 1.2,
      240,
    );
    const label =
      state === 'claimed' ? '已领取 ✓' : state === 'need_pass' ? '需进阶令' : state === 'locked' ? '未达成' : '';
    createLabel(
      rewardsText(rewards),
      14,
      state === 'claimed' ? '#64748B' : '#E2E8F0',
      cell,
      0,
      claimable ? 16 : 10,
      w - 20,
      Label.HorizontalAlign.CENTER,
    );
    if (claimable) {
      createButton('领取', 100, 30, '#15803D', '#FEF08A', cell, 0, -20, this.guard(onClaim), 15);
    } else {
      createLabel(label, 14, state === 'claimed' ? '#86EFAC' : '#94A3B8', cell, 0, -20, w - 20, Label.HorizontalAlign.CENTER);
    }
  }

  private renderTasks(panel: Node, s: PassSummary): void {
    const daily = s.tasks.filter((t) => t.config.period === 'daily');
    const weekly = s.tasks.filter((t) => t.config.period === 'weekly');
    const draw = (label: string, list: typeof s.tasks, startY: number) => {
      createLabel(label, 18, '#FDE68A', panel, -250, startY + 38, 300, Label.HorizontalAlign.LEFT, '#1C100B', 2, true);
      list.forEach((t, i) => {
        const row = createNode(`Task_${t.config.id}`, 666, 56, panel, 0, startY - i * 64);
        drawBox(row, 666, 56, t.done ? '#1E2A20' : '#2F1E16', 12, t.done ? '#4ADE80' : '#8C5B35', 1.4, 240);
        createLabel(t.config.title, 18, '#F8FAFC', row, -140, 0, 360, Label.HorizontalAlign.LEFT);
        createLabel(`${t.progress}/${t.config.target}`, 17, t.done ? '#86EFAC' : '#E2E8F0', row, 150, 0, 100, Label.HorizontalAlign.CENTER);
        createLabel(t.done ? '已完成 ✓' : `经验 +${t.config.xp}`, 15, t.done ? '#86EFAC' : '#FDE68A', row, 262, 0, 130, Label.HorizontalAlign.CENTER);
      });
    };
    draw('每日任务（0 点重置）', daily, 260);
    draw('每周任务（周一 0 点重置）', weekly, -100);
    createLabel('任务自动记分，无需手动领取', 14, '#94A3B8', panel, 0, -430, 600, Label.HorizontalAlign.CENTER);
  }
}
