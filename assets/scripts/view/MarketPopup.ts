import { Label, Node, Vec3 } from 'cc';
import { ITEM_CONFIG_MAP } from '../core/configs/ItemConfigs.ts';
import { MARKET_SKIP_CONFIRM_GEM } from '../core/configs/MarketConfigs.ts';
import type { MarketActionResult, MarketSlotView, MarketSummary } from '../core/meta/MarketSystem.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ButtonFX, ConfettiLayer } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import type { ModalQueue } from './ModalQueue';
import {
  bindThrottleClick,
  createButton,
  createLabel,
  createNode,
  destroyChildren,
  drawBox,
  formatNum,
} from './UIKit';

export interface MarketPopupOptions {
  store: PlayerStore;
  modalQueue: ModalQueue;
  onToast: (msg: string) => void;
  onChanged?: () => void;
}

const FALLBACK_NAMES: Record<string, string> = { coin: '铜钱', gem: '元宝', food: '粮草' };
const RARITY_BORDER: Record<string, string> = { R: '#94A3B8', SR: '#A78BFA', SSR: '#FACC15' };

function resName(id: string): string {
  return ITEM_CONFIG_MAP[id]?.name ?? FALLBACK_NAMES[id] ?? id;
}

/**
 * 《繁华集市》弹窗（M4-4.6）：6 格每日货架 + 免费/元宝刷新 + 元宝二次确认 + 折扣格按集市等级解锁
 */
export class MarketPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: MarketPopupOptions;

  constructor(parent: Node, opts: MarketPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    this.root = createNode('MarketPopup', 750, 1334, parent, 0, 0);
    this.render();
  }

  close(): void {
    if (this.root.isValid) this.root.destroy();
  }

  render(): void {
    destroyChildren(this.root);

    const mask = createNode('Mask', 750, 1334, this.root, 0, 0);
    drawBox(mask, 750, 1334, '#000000', 0, undefined, 0, 185);
    mask.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    const panel = createNode('Panel', 706, 1080, this.root, 0, 10);
    drawBox(panel, 706, 1080, '#241610', 22, '#D4A36A', 2.5, 250);

    // 控件 01 / 02
    createLabel('繁 华 集 市', 28, '#FEF08A', panel, 0, 496, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 496, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.close();
      this.opts.onChanged?.();
    }, 22);

    const summary = this.store.getMarketSummary();

    // 控件 03
    createLabel(
      `集市 Lv.${summary.marketLv} · 今日已刷新 ${summary.refreshCount}/${summary.maxRefresh} 次 · 每日 0:00 重置货架`,
      15,
      '#FDE68A',
      panel,
      0,
      446,
      660,
      Label.HorizontalAlign.CENTER,
    );

    // 控件 04 / 05：2 列 × 3 行货架
    summary.slots.forEach((slot, i) => {
      const col = i % 2;
      const row = Math.floor(i / 2);
      this.renderSlot(panel, slot, col === 0 ? -172 : 172, 300 - row * 260);
    });

    this.renderRefreshButton(panel, summary);

    // 控件 09
    createLabel(
      '货品每格限购 1 次 · 刷新会替换全部货品（含已售罄）',
      14,
      '#94A3B8',
      panel,
      0,
      -490,
      660,
      Label.HorizontalAlign.CENTER,
    );
  }

  private renderSlot(panel: Node, slot: MarketSlotView, x: number, y: number): void {
    const card = createNode(`Slot_${slot.index}`, 330, 240, panel, x, y);
    card.addComponent(ButtonFX);

    if (slot.locked || !slot.goods) {
      drawBox(card, 330, 240, '#1E1B18', 16, '#475569', 1.6, 240);
      createLabel('🔒', 44, '#94A3B8', card, 0, 36, 200, Label.HorizontalAlign.CENTER);
      createLabel(
        `集市 Lv.${slot.unlockLv} 解锁（${Math.round(slot.discount * 10)}折）`,
        18,
        '#94A3B8',
        card,
        0,
        -34,
        300,
        Label.HorizontalAlign.CENTER,
      );
      bindThrottleClick(card, () => {
        this.opts.onToast(`集市升到 Lv.${slot.unlockLv} 解锁折扣货架`);
      });
      return;
    }

    const goods = slot.goods;
    const cfg = ITEM_CONFIG_MAP[goods.resourceId];
    const rarity = cfg?.rarity ?? 'R';
    const canAfford = this.store.resources.get(slot.priceRes) >= slot.price;
    drawBox(
      card,
      330,
      240,
      slot.sold ? '#1E1B18' : '#2F1E16',
      16,
      slot.sold ? '#475569' : RARITY_BORDER[rarity] ?? '#D4A36A',
      slot.sold ? 1.4 : 2.4,
      240,
    );

    const iconWrap = createNode('Icon', 96, 96, card, 0, 56);
    if (cfg) {
      void ArtAssetManager.inst.applyToNode(iconWrap, cfg.iconBundle ?? 'resources', cfg.icon);
    }
    createLabel(
      `${resName(goods.resourceId)} ×${formatNum(goods.count)}`,
      19,
      slot.sold ? '#64748B' : '#F8FAFC',
      card,
      0,
      -22,
      310,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      2,
      true,
    );

    const priceColor = slot.sold ? '#64748B' : canAfford ? '#FEF08A' : '#F87171';
    const priceText =
      slot.discount < 1
        ? `${resName(slot.priceRes)} ${formatNum(slot.price)}（原${formatNum(slot.originalPrice)}）`
        : `${resName(slot.priceRes)} ${formatNum(slot.price)}`;
    createLabel(priceText, 18, priceColor, card, 0, -62, 310, Label.HorizontalAlign.CENTER);

    if (slot.discount < 1 && !slot.sold) {
      const tag = createNode('DiscountTag', 70, 30, card, 125, 100);
      drawBox(tag, 70, 30, '#DC2626', 8, '#FEF08A', 1.4);
      createLabel(`${Math.round(slot.discount * 10)}折`, 16, '#FFFFFF', tag, 0, 0, 66);
    }

    if (slot.sold) {
      const stamp = createNode('SoldStamp', 150, 50, card, 0, 20);
      drawBox(stamp, 150, 50, '#000000', 10, '#EF4444', 2.5, 170);
      createLabel('已售罄', 24, '#EF4444', stamp, 0, 0, 140, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
      return;
    }

    bindThrottleClick(card, () => this.onClickSlot(slot));
  }

  private onClickSlot(slot: MarketSlotView): void {
    if (!slot.goods || slot.sold) return;
    const doBuy = () => this.doBuy(slot.index);
    if (slot.needConfirm) {
      this.opts.modalQueue.showConfirm({
        title: '确认购买',
        content: `花费 ${slot.price} 元宝购买 ${resName(slot.goods.resourceId)} ×${slot.goods.count}？`,
        confirmText: '确认',
        cancelText: '取消',
        confirmKey: slot.allowSkipConfirm ? 'market_buy' : undefined,
        allowSkipToday: slot.allowSkipConfirm,
        onConfirm: doBuy,
      });
      return;
    }
    doBuy();
  }

  private doBuy(slotIndex: number): void {
    const res = this.store.buyMarketItem(slotIndex);
    this.afterAction(res, true);
  }

  private renderRefreshButton(panel: Node, summary: MarketSummary): void {
    const exhausted = summary.refreshesLeft <= 0;
    const label = exhausted
      ? '今日刷新已用完'
      : summary.freeRefreshAvailable
        ? '免费刷新'
        : `元宝刷新 ×${summary.nextRefreshGem}`;
    const fill = exhausted ? '#475569' : summary.freeRefreshAvailable ? '#15803D' : '#B45309';
    let lockedUntil = 0;
    createButton(label, 280, 64, fill, '#FEF08A', panel, 0, -420, () => {
      const now = Date.now();
      if (now < lockedUntil) return;
      lockedUntil = now + 300;
      this.onClickRefresh(summary);
    }, 22);
  }

  private onClickRefresh(summary: MarketSummary): void {
    if (summary.refreshesLeft <= 0) {
      this.opts.onToast('今日刷新次数已用完');
      return;
    }
    const doRefresh = () => {
      const res = this.store.refreshMarket();
      this.afterAction(res, false);
    };
    if (summary.nextRefreshGem > 0) {
      const gem = summary.nextRefreshGem;
      this.opts.modalQueue.showConfirm({
        title: '确认刷新',
        content: `花费 ${gem} 元宝刷新货架？未购买的货品将被替换`,
        confirmText: '确认',
        cancelText: '取消',
        confirmKey: gem >= MARKET_SKIP_CONFIRM_GEM ? 'market_refresh' : undefined,
        allowSkipToday: gem >= MARKET_SKIP_CONFIRM_GEM,
        onConfirm: doRefresh,
      });
      return;
    }
    doRefresh();
  }

  private afterAction(res: MarketActionResult, celebrate: boolean): void {
    if (res.ok) {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      if (celebrate) ConfettiLayer.burst(this.root, new Vec3(0, 80, 0), 40);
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
        onRoute: () => this.opts.onToast('该途径请前往主页或招贤获取'),
      });
      return;
    }
    this.opts.onToast(res.message);
    this.render();
  }
}
