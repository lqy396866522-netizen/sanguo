import { Label, Node, Vec3 } from 'cc';
import { ITEM_CONFIG_MAP } from '../core/configs/ItemConfigs.ts';
import { VIP_MAX_LEVEL, VIP_THRESHOLD_FEN, getVipDailyGift, getVipIdleHours } from '../core/configs/ShopConfigs.ts';
import type { ShopActionResult, ShopSummary } from '../core/meta/ShopSystem.ts';
import type { IPaymentProvider } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ConfettiLayer } from '../fx';
import type { ModalQueue } from './ModalQueue';
import { createButton, createLabel, createNode, destroyChildren, drawBox, formatNum } from './UIKit';

export type ShopTab = 'recommend' | 'gem' | 'exchange' | 'vip';

export interface ShopPopupOptions {
  store: PlayerStore;
  provider: IPaymentProvider | null;
  modalQueue: ModalQueue;
  onToast: (msg: string) => void;
  onChanged?: () => void;
  initialTab?: ShopTab;
}

const NAMES: Record<string, string> = { gem: '元宝', coin: '铜钱', food: '粮草' };
const TAB_LABELS: Record<ShopTab, string> = { recommend: '推荐', gem: '元宝', exchange: '道具', vip: 'VIP' };

function resName(id: string): string {
  return NAMES[id] ?? ITEM_CONFIG_MAP[id]?.name ?? id;
}

function rewardsText(r: Record<string, number> | undefined): string {
  return Object.entries(r ?? {})
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${resName(id)}×${formatNum(n)}`)
    .join(' ');
}

function yuan(fen: number): string {
  return `¥${(fen / 100).toFixed(fen % 100 === 0 ? 0 : 2)}`;
}

/**
 * 《百宝阁》商城弹窗（M4-4.7）：推荐 / 元宝 / 道具 / VIP。
 * 付费总开关关闭时仅显示「道具」「VIP」，付费入口全部隐藏。
 */
export class ShopPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: ShopPopupOptions;
  private tab: ShopTab;
  private busy = false;
  private lockedUntil = 0;

  constructor(parent: Node, opts: ShopPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    const s = this.store.getShopSummary();
    const tabs = this.availableTabs(s);
    this.tab = opts.initialTab && tabs.includes(opts.initialTab) ? opts.initialTab : tabs[0];
    this.root = createNode('ShopPopup', 750, 1334, parent, 0, 0);
    this.render();
  }

  close(): void {
    if (this.root.isValid) this.root.destroy();
  }

  private availableTabs(s: ShopSummary): ShopTab[] {
    const payOn = s.payEnabled && this.opts.provider !== null && this.opts.provider.isAvailable();
    return payOn ? ['recommend', 'gem', 'exchange', 'vip'] : ['exchange', 'vip'];
  }

  private payReady(s: ShopSummary): boolean {
    return s.payEnabled && this.opts.provider !== null && this.opts.provider.isAvailable();
  }

  private guard(fn: () => void): () => void {
    return () => {
      const now = Date.now();
      if (this.busy || now < this.lockedUntil) return;
      this.lockedUntil = now + 300;
      fn();
    };
  }

  private afterResult(res: ShopActionResult, celebrate = true): void {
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
        onRoute: () => this.opts.onToast('元宝可通过广告、充值或活动获得'),
      });
      return;
    }
    this.opts.onToast(res.message);
    this.render();
  }

  /** 支付二次确认 → 支付中遮罩 → 结果 */
  private confirmAndPay(productId: string, name: string, priceFen: number): void {
    this.opts.modalQueue.showConfirm({
      title: '确认支付',
      content: `确认支付 ${yuan(priceFen)} 购买 ${name}？`,
      confirmText: '确认支付',
      cancelText: '取消',
      onConfirm: () => {
        void this.doPay(productId);
      },
    });
  }

  private async doPay(productId: string): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    const overlay = createNode('PayingMask', 750, 1334, this.root, 0, 0);
    drawBox(overlay, 750, 1334, '#000000', 0, undefined, 0, 160);
    overlay.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });
    createLabel('支付中…', 30, '#FEF08A', overlay, 0, 0, 400, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);

    const res = await this.store.purchaseProduct(this.opts.provider, productId);
    this.busy = false;
    if (!this.root.isValid) return;
    this.afterResult(res);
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

    createLabel('百 宝 阁', 28, '#FEF08A', panel, 0, 496, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 496, () => {
      if (this.busy) return;
      this.close();
      this.opts.onChanged?.();
    }, 22);

    const s = this.store.getShopSummary();
    const tabs = this.availableTabs(s);
    if (!tabs.includes(this.tab)) this.tab = tabs[0];

    createLabel(
      `元宝 ${formatNum(this.store.resources.get('gem'))}   铜钱 ${formatNum(this.store.resources.get('coin'))}`,
      18,
      '#FDE68A',
      panel,
      0,
      446,
      660,
      Label.HorizontalAlign.CENTER,
    );

    const tabW = tabs.length === 2 ? 300 : 160;
    const gap = tabW + 14;
    const startX = -((tabs.length - 1) * gap) / 2;
    tabs.forEach((t, i) => {
      const active = t === this.tab;
      const btn = createButton(
        TAB_LABELS[t],
        tabW,
        52,
        active ? '#B45309' : '#593320',
        active ? '#FEF08A' : '#8C5B35',
        panel,
        startX + i * gap,
        396,
        () => {
          if (this.busy || t === this.tab) return;
          this.tab = t;
          this.render();
        },
        22,
      );
      const dot = t === 'recommend' ? s.redDot.recommend : t === 'exchange' ? s.redDot.exchange : t === 'vip' ? s.redDot.vip : false;
      if (dot) {
        const d = createNode('Dot', 16, 16, btn, tabW / 2 - 12, 18);
        drawBox(d, 16, 16, '#EF4444', 8, '#FEF08A', 1.2);
      }
    });

    if (this.tab === 'recommend') this.renderRecommend(panel, s);
    else if (this.tab === 'gem') this.renderGem(panel, s);
    else if (this.tab === 'exchange') this.renderExchange(panel, s);
    else this.renderVip(panel, s);

    if (!s.payEnabled) {
      createLabel('充值功能暂未开放', 14, '#94A3B8', panel, 0, -500, 660, Label.HorizontalAlign.CENTER);
    }
  }

  // ---------------- 推荐 ----------------
  private renderRecommend(panel: Node, s: ShopSummary): void {
    const mc = s.monthCard;
    const card = createNode('MonthCard', 666, 190, panel, 0, 260);
    drawBox(card, 666, 190, '#2F1E16', 16, '#FACC15', 2.2, 240);
    createLabel('月卡', 26, '#FEF08A', card, -250, 62, 120, Label.HorizontalAlign.LEFT, '#1C100B', 2, true);
    createLabel(
      `${yuan(mc.product.priceFen)} · 立即得元宝×${mc.product.gem} · 每日领元宝×${mc.product.dailyGem}（${mc.product.days} 天）`,
      16,
      '#E2E8F0',
      card,
      -40,
      22,
      560,
      Label.HorizontalAlign.LEFT,
    );
    createLabel(
      mc.active ? `剩余 ${mc.remainDays} 天` : '未激活',
      16,
      mc.active ? '#86EFAC' : '#94A3B8',
      card,
      -40,
      -10,
      560,
      Label.HorizontalAlign.LEFT,
    );
    if (mc.canClaim) {
      createButton(`领取今日 ${mc.product.dailyGem} 元宝`, 280, 54, '#15803D', '#FEF08A', card, -150, -62, this.guard(() => {
        this.afterResult(this.store.claimMonthCard());
      }), 18);
    } else if (mc.active) {
      createButton('今日已领', 280, 54, '#475569', '#FEF08A', card, -150, -62, () => undefined, 18);
    }
    createButton(mc.active ? '续费' : '购买', 200, 54, '#B45309', '#FEF08A', card, 200, -62, this.guard(() => {
      this.confirmAndPay(mc.product.id, mc.product.name, mc.product.priceFen);
    }), 20);

    // 触发礼包
    let y = 90;
    if (s.triggerGift) {
      const g = s.triggerGift;
      const gc = createNode('TriggerGift', 666, 150, panel, 0, y);
      drawBox(gc, 666, 150, '#33141B', 16, '#EF4444', 2.2, 240);
      createLabel(`限时 · ${g.product.name}`, 22, '#FCA5A5', gc, -200, 46, 300, Label.HorizontalAlign.LEFT, '#1C100B', 2, true);
      const rewards = { gem: g.product.gem, ...(g.product.rewards ?? {}) };
      createLabel(rewardsText(rewards), 16, '#E2E8F0', gc, -40, 8, 560, Label.HorizontalAlign.LEFT);
      const remainH = Math.max(0, Math.ceil((g.expireAt - Date.now()) / 3600_000));
      createLabel(`第 ${g.stageId} 关连败触发 · 剩余约 ${remainH} 小时`, 14, '#FDE68A', gc, -40, -22, 560, Label.HorizontalAlign.LEFT);
      createButton(`购买 ${yuan(g.product.priceFen)}`, 220, 50, '#B45309', '#FEF08A', gc, 200, -54, this.guard(() => {
        this.confirmAndPay(g.product.id, g.product.name, g.product.priceFen);
      }), 19);
      y -= 170;
    }

    // 每日首充
    const fc = createNode('FirstCharge', 666, 130, panel, 0, y);
    drawBox(fc, 666, 130, '#2F1E16', 16, s.firstCharge.claimable ? '#4ADE80' : '#8C5B35', 2, 240);
    createLabel('每日首充', 22, '#FEF08A', fc, -250, 38, 160, Label.HorizontalAlign.LEFT, '#1C100B', 2, true);
    createLabel(`当日首次充值可领：${rewardsText(s.firstCharge.rewards)}`, 16, '#E2E8F0', fc, -40, 4, 560, Label.HorizontalAlign.LEFT);
    if (s.firstCharge.claimable) {
      createButton('领取首充奖励', 240, 48, '#15803D', '#FEF08A', fc, 0, -38, this.guard(() => {
        this.afterResult(this.store.claimFirstCharge());
      }), 18);
    } else {
      createLabel(s.firstCharge.paidToday ? '今日奖励已领取' : '今日尚未充值', 15, '#94A3B8', fc, 0, -38, 400, Label.HorizontalAlign.CENTER);
    }
  }

  // ---------------- 元宝 ----------------
  private renderGem(panel: Node, s: ShopSummary): void {
    s.gemPacks.forEach((g, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const card = createNode(`Gem_${g.product.id}`, 330, 190, panel, col === 0 ? -172 : 172, 250 - row * 210);
      drawBox(card, 330, 190, '#2F1E16', 16, g.firstBonusAvailable ? '#FACC15' : '#8C5B35', g.firstBonusAvailable ? 2.4 : 1.4, 240);
      createLabel(`元宝 ×${formatNum(g.product.gem)}`, 24, '#FEF08A', card, 0, 54, 300, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
      createLabel(
        g.firstBonusAvailable ? `首次额外赠送 ×${formatNum(g.product.firstBonusGem ?? 0)}` : '已享受首次赠送',
        15,
        g.firstBonusAvailable ? '#FCA5A5' : '#94A3B8',
        card,
        0,
        14,
        300,
        Label.HorizontalAlign.CENTER,
      );
      createButton(yuan(g.product.priceFen), 200, 54, '#B45309', '#FEF08A', card, 0, -52, this.guard(() => {
        this.confirmAndPay(g.product.id, g.product.name, g.product.priceFen);
      }), 22);
    });
  }

  // ---------------- 道具 ----------------
  private renderExchange(panel: Node, s: ShopSummary): void {
    // 看广告领元宝
    const ad = createNode('AdGem', 666, 120, panel, 0, 290);
    drawBox(ad, 666, 120, '#132A23', 16, '#22C55E', 2, 240);
    createLabel('观看广告领元宝', 22, '#86EFAC', ad, -190, 30, 300, Label.HorizontalAlign.LEFT, '#1C100B', 2, true);
    createLabel(`今日已领 ${s.ad.used}/${s.ad.limit} · 每次元宝 ×${s.ad.reward}`, 16, '#E2E8F0', ad, -190, -8, 340, Label.HorizontalAlign.LEFT);
    const adLeft = s.ad.used < s.ad.limit;
    createButton(adLeft ? `看广告 +${s.ad.reward}` : '今日已满', 200, 56, adLeft ? '#15803D' : '#475569', '#FEF08A', ad, 210, 0, this.guard(() => {
      if (!adLeft) {
        this.opts.onToast('今日广告次数已用完');
        return;
      }
      this.busy = true;
      void this.store.claimAdGem().then((res) => {
        this.busy = false;
        if (!this.root.isValid) return;
        this.afterResult(res);
      });
    }), 18);

    s.exchange.forEach((e, i) => {
      const row = createNode(`Ex_${e.config.id}`, 666, 100, panel, 0, 170 - i * 116);
      drawBox(row, 666, 100, '#2F1E16', 16, '#8C5B35', 1.6, 240);
      createLabel(`${e.config.name} ×${formatNum(e.config.count)}`, 22, '#FEF08A', row, -190, 18, 320, Label.HorizontalAlign.LEFT, '#1C100B', 2, true);
      createLabel(`元宝 ${e.config.costGem} · 今日 ${e.bought}/${e.config.dailyLimit}`, 16, '#E2E8F0', row, -190, -16, 320, Label.HorizontalAlign.LEFT);
      const full = e.bought >= e.config.dailyLimit;
      createButton(full ? '今日已满' : '兑换', 160, 52, full ? '#475569' : '#15803D', '#FEF08A', row, 230, 0, this.guard(() => {
        if (full) {
          this.opts.onToast('今日已兑换满');
          return;
        }
        this.afterResult(this.store.buyExchange(e.config.id), false);
      }), 18);
    });
  }

  // ---------------- VIP ----------------
  private renderVip(panel: Node, s: ShopSummary): void {
    createLabel(`VIP ${s.vip}`, 40, '#FEF08A', panel, 0, 300, 400, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createLabel(`累计充值 ${yuan(s.totalPaidFen)}`, 18, '#E2E8F0', panel, 0, 255, 400, Label.HorizontalAlign.CENTER);

    const bar = createNode('VipBar', 560, 22, panel, 0, 220);
    drawBox(bar, 560, 22, '#1E293B', 11, '#64748B', 1.5);
    const fillW = Math.max(8, Math.round(560 * s.vipProgress));
    const fill = createNode('VipFill', fillW, 18, bar, -(560 - fillW) / 2, 0);
    drawBox(fill, fillW, 18, '#F59E0B', 9);
    createLabel(
      s.nextVipNeedFen === null ? '已达最高等级' : `距 VIP${s.vip + 1} 还需 ${yuan(s.nextVipNeedFen)}（累计门槛 ${yuan(VIP_THRESHOLD_FEN[s.vip + 1])}）`,
      15,
      '#FDE68A',
      panel,
      0,
      190,
      600,
      Label.HorizontalAlign.CENTER,
    );

    const lines: string[] = [
      `当前权益：${s.vip >= 1 ? '3/6 倍速已解锁' : '3/6 倍速（VIP1 解锁）'}`,
      `每日礼包：${s.vip >= 1 ? rewardsText(getVipDailyGift(s.vip)) : 'VIP1 起可领'}`,
      `挂机上限：+${getVipIdleHours(s.vip)} 小时（总上限封顶 12 小时）`,
    ];
    if (s.vip < VIP_MAX_LEVEL) {
      const nxt = s.vip + 1;
      lines.push(`下一级 VIP${nxt}：每日礼包 ${rewardsText(getVipDailyGift(nxt))}，挂机上限 +${getVipIdleHours(nxt)} 小时`);
    }
    lines.forEach((t, i) => {
      createLabel(t, 17, '#E2E8F0', panel, 0, 130 - i * 44, 620, Label.HorizontalAlign.CENTER);
    });

    const claimable = s.vipDaily.claimable;
    createButton(
      s.vip < 1 ? 'VIP1 起可领每日礼包' : claimable ? '领取每日礼包' : '今日已领',
      320,
      60,
      claimable ? '#15803D' : '#475569',
      '#FEF08A',
      panel,
      0,
      -110,
      this.guard(() => {
        if (!claimable) {
          this.opts.onToast(s.vip < 1 ? 'VIP1 起可领取每日礼包' : '今日已领取');
          return;
        }
        this.afterResult(this.store.claimVipDailyGift());
      }),
      20,
    );
  }
}
