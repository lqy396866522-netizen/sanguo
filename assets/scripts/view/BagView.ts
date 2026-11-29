import { Label, Node, Vec3 } from 'cc';
import { BAG_CATEGORY_TABS, type BagCategory } from '../core/configs/ItemConfigs.ts';
import { BAG_BATCH_USE_MAX, type BagItemEntry } from '../core/meta/BagSystem.ts';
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
  DESIGN_H,
  DESIGN_W,
  destroyChildren,
  drawBox,
  formatNum,
  RARITY_COLORS,
} from './UIKit';

export interface BagViewCallbacks {
  modalQueue: ModalQueue;
  onToast: (msg: string) => void;
  onGoStarUp: (heroId: string) => void;
  onRoute: (target: 'gacha' | 'hall' | 'team') => void;
  onClose: () => void;
}

const PAGE_SIZE = 12; // 4 列 × 3 行，保证零溢出且点击精准

/**
 * 独立 6 分类背包弹窗（M1-11）
 * - 单一真相源聚合：直接读写 ResourceManager 与 save.bag
 * - 支持 6 分类红点、整理排序、礼包单次/批量开启（≤99 钳制）、英雄魂合成与直跳升星
 */
export class BagView {
  readonly root: Node;
  private store: PlayerStore;
  private cb: BagViewCallbacks;
  private activeCategory: BagCategory;
  private selectedId: string | null = null;
  private pageIndex = 0;

  constructor(
    parent: Node,
    store: PlayerStore,
    cb: BagViewCallbacks,
    initialCategory: BagCategory = 'all',
  ) {
    this.store = store;
    this.cb = cb;
    this.activeCategory = initialCategory;
    this.root = createNode('BagViewMask', DESIGN_W, DESIGN_H, parent, 0, 0);
    drawBox(this.root, DESIGN_W, DESIGN_H, '#000000', 0, undefined, 0, 185);
    this.root.on(Node.EventType.TOUCH_END, () => this.close());
    this.render();
  }

  private close(): void {
    this.destroy();
    this.cb.onClose();
  }

  destroy(): void {
    if (this.root.isValid) this.root.destroy();
  }

  render(): void {
    if (!this.root.isValid) return;
    destroyChildren(this.root);

    const items = this.store.getBagItems(this.activeCategory);
    const redDots = this.store.getBagCategoryRedDots();

    const totalPages = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
    this.pageIndex = Math.max(0, Math.min(totalPages - 1, this.pageIndex));

    if (!this.selectedId || !items.some((x) => x.config.id === this.selectedId)) {
      this.selectedId = items[0]?.config.id ?? null;
    }
    const selectedItem = items.find((x) => x.config.id === this.selectedId) ?? null;

    // 主面板
    const panel = createNode('BagPanel', 690, 1080, this.root, 0, 10);
    drawBox(panel, 690, 1080, '#2B1B12', 22, '#D4A36A', 3, 252);
    panel.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    // 1. 顶部标题栏 + 整理 + 关闭
    createLabel('主公背包', 32, '#FEF08A', panel, -140, 494, 260, Label.HorizontalAlign.LEFT, '#2B1408', 3, true);

    createButton('整理', 102, 46, '#0284C7', '#FFFFFF', panel, 186, 494, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      this.pageIndex = 0;
      this.selectedId = items[0]?.config.id ?? null;
      this.cb.onToast('背包已按可合成与稀有度整理完毕');
      this.render();
    }, 20);

    const closeBtn = createNode('BtnClose', 50, 50, panel, 294, 494);
    closeBtn.addComponent(ButtonFX);
    drawBox(closeBtn, 50, 50, '#593320', 25, '#D4A36A', 2);
    createLabel('×', 30, '#FFFFFF', closeBtn, 0, 2, 46, Label.HorizontalAlign.CENTER, '#2B1408', 2.5, true);
    bindThrottleClick(closeBtn, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      this.close();
    });

    // 2. 6 分类页签栏
    BAG_CATEGORY_TABS.forEach((tab, idx) => {
      const selected = this.activeCategory === tab.key;
      const tx = -270 + idx * 108;
      const btn = createNode(`BagTab_${tab.key}`, 102, 46, panel, tx, 424);
      btn.addComponent(ButtonFX);
      drawBox(btn, 102, 46, selected ? '#B45309' : '#3B2518', 10, selected ? '#FEF08A' : '#8C6239', 1.8);
      createLabel(tab.label, 19, selected ? '#FEF08A' : '#E2E8F0', btn, 0, 0, 96, Label.HorizontalAlign.CENTER, '#2B1408', 2, true);

      if (redDots[tab.key]) {
        const dot = createNode('Dot', 18, 18, btn, 42, 18);
        void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
      }

      bindThrottleClick(btn, () => {
        if (this.activeCategory === tab.key) return;
        AudioManager.inst.playSfx('sfx_click', 0.65);
        this.activeCategory = tab.key;
        this.pageIndex = 0;
        this.selectedId = null;
        this.render();
      });
    });

    // 3. 中部 4×3 物品网格区
    const gridBox = createNode('GridBox', 648, 520, panel, 0, 124);
    drawBox(gridBox, 648, 520, '#1E140E', 16, '#8C6239', 1.8);

    if (items.length === 0) {
      const emptyMsg =
        this.activeCategory === 'equip'
          ? '通关后续章节解锁神兵专武与宝石系统'
          : this.activeCategory === 'chest'
            ? '当前暂无未开启的礼包或资源袋'
            : '该分类下暂无道具，快去推图与招贤收集吧！';
      createLabel(emptyMsg, 22, '#94A3B8', gridBox, 0, 10, 560, Label.HorizontalAlign.CENTER);
    } else {
      const slice = items.slice(this.pageIndex * PAGE_SIZE, (this.pageIndex + 1) * PAGE_SIZE);
      slice.forEach((entry, idx) => {
        const col = idx % 4;
        const row = Math.floor(idx / 4);
        const gx = -232 + col * 154;
        const gy = 170 - row * 158;
        const isSel = entry.config.id === this.selectedId;

        const cell = createNode(`Cell_${entry.config.id}`, 142, 142, gridBox, gx, gy);
        cell.addComponent(ButtonFX);
        const borderCol = isSel ? '#FEF08A' : RARITY_COLORS[entry.config.rarity];
        drawBox(cell, 142, 142, isSel ? '#593320' : '#2B1B12', 14, borderCol, isSel ? 3.5 : 2);

        const iconNode = createNode('Icon', 82, 82, cell, 0, 14);
        const bundle = entry.config.iconBundle ?? 'resources';
        void ArtAssetManager.inst.applyToNode(iconNode, bundle, entry.config.icon);

        createLabel(
          entry.config.name,
          15,
          '#F8FAFC',
          cell,
          0,
          -44,
          132,
          Label.HorizontalAlign.CENTER,
          '#1C100B',
          2,
          true,
        );

        // 右下数量角标
        const qtyTag = createNode('Qty', 64, 24, cell, 36, -18);
        drawBox(qtyTag, 64, 24, '#0F172A', 8, undefined, 0, 195);
        createLabel(`×${formatNum(entry.count)}`, 14, '#FEF08A', qtyTag, 0, 0, 60, Label.HorizontalAlign.CENTER);

        // 可合成/可用红点
        if (entry.hasRedDot) {
          const dot = createNode('Dot', 20, 20, cell, 56, 56);
          void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
        }

        bindThrottleClick(cell, () => {
          AudioManager.inst.playSfx('sfx_click', 0.65);
          this.selectedId = entry.config.id;
          this.render();
        });
      });

      // 多页翻页条
      if (totalPages > 1) {
        createButton('上一页', 100, 34, this.pageIndex > 0 ? '#475569' : '#334155', '#FFFFFF', gridBox, -110, -234, () => {
          if (this.pageIndex > 0) {
            this.pageIndex -= 1;
            this.render();
          }
        }, 16);
        createLabel(`${this.pageIndex + 1} / ${totalPages}`, 18, '#FEF08A', gridBox, 0, -234, 90, Label.HorizontalAlign.CENTER);
        createButton('下一页', 100, 34, this.pageIndex < totalPages - 1 ? '#475569' : '#334155', '#FFFFFF', gridBox, 110, -234, () => {
          if (this.pageIndex < totalPages - 1) {
            this.pageIndex += 1;
            this.render();
          }
        }, 16);
      }
    }

    // 4. 底部选中物品详情卡与动态操作区
    const detailCard = createNode('DetailCard', 648, 338, panel, 0, -338);
    drawBox(detailCard, 648, 338, '#3B2518', 16, '#D4A36A', 2);

    if (!selectedItem) {
      createLabel('点选上方道具查看详情与操作', 21, '#CBD5E1', detailCard, 0, 0, 520, Label.HorizontalAlign.CENTER);
      return;
    }

    this.renderDetailCard(detailCard, selectedItem);
  }

  private renderDetailCard(card: Node, item: BagItemEntry): void {
    const cfg = item.config;

    const iconWrap = createNode('IconWrap', 110, 110, card, -244, 86);
    drawBox(iconWrap, 110, 110, '#2B1B12', 14, RARITY_COLORS[cfg.rarity], 2.5);
    const ic = createNode('Ic', 86, 86, iconWrap, 0, 0);
    void ArtAssetManager.inst.applyToNode(ic, cfg.iconBundle ?? 'resources', cfg.icon);

    createLabel(
      `${cfg.name}  [${cfg.rarity}]`,
      25,
      '#FEF08A',
      card,
      58,
      116,
      440,
      Label.HorizontalAlign.LEFT,
      '#2B1408',
      2.5,
      true,
    );
    createLabel(
      `当前持有：${formatNum(item.count)}`,
      20,
      '#86EFAC',
      card,
      58,
      78,
      440,
      Label.HorizontalAlign.LEFT,
    );
    createLabel(cfg.desc, 18, '#F8FAFC', card, 58, 22, 440, Label.HorizontalAlign.LEFT);
    createLabel(`获取途径：${cfg.sourceDesc}`, 16, '#CBD5E1', card, 0, -48, 596, Label.HorizontalAlign.LEFT);

    // 动态操作按钮区
    const btnY = -118;
    if (cfg.usable && cfg.storage === 'bag') {
      if (item.count > 1) {
        createButton('使用 1 个', 236, 62, '#D97706', '#FFFFFF', card, -134, btnY, () => {
          this.handleUseChest(cfg.id, 1);
        }, 22);
        createButton('批量使用', 236, 62, '#15803D', '#FFFFFF', card, 134, btnY, () => {
          AudioManager.inst.playSfx('sfx_click', 0.7);
          this.showBatchUsePopup(item);
        }, 22);
      } else {
        createButton('立即使用', 320, 62, '#D97706', '#FFFFFF', card, 0, btnY, () => {
          this.handleUseChest(cfg.id, 1);
        }, 22);
      }
    } else if (cfg.heroId) {
      if (item.ownedHero) {
        createButton('前往升星', 320, 62, '#D97706', '#FFFFFF', card, 0, btnY, () => {
          AudioManager.inst.playSfx('sfx_click', 0.75);
          const hid = cfg.heroId!;
          this.destroy();
          this.cb.onGoStarUp(hid);
        }, 22);
      } else {
        const label = item.canSynthesize
          ? `立即合成新门客（${item.count}/${item.synthNeed}）`
          : `魂数不足（${item.count}/${item.synthNeed}）`;
        createButton(label, 380, 62, item.canSynthesize ? '#15803D' : '#546E7A', '#FFFFFF', card, 0, btnY, () => {
          if (!item.canSynthesize) {
            this.cb.onToast(`还差 ${item.synthNeed - item.count} 个魂即可合成`);
            return;
          }
          const res = this.store.synthesizeHero(cfg.heroId!);
          if (res.ok) {
            AudioManager.inst.playSfx('sfx_levelup', 0.9);
            ConfettiLayer.burst(this.root, new Vec3(0, 80, 0), 40);
            this.cb.onToast(res.message);
            this.render();
          } else {
            this.cb.onToast(res.message);
          }
        }, 21);
      }
    } else {
      const btnText = cfg.id === 'speed_token' ? '使用说明' : '前往获取';
      createButton(btnText, 300, 62, '#0284C7', '#FFFFFF', card, 0, btnY, () => {
        AudioManager.inst.playSfx('sfx_click', 0.7);
        if (cfg.id === 'speed_token') {
          this.cb.onToast('通关 1-3 开启城镇建设后，加速令可用于建筑与科技研究加速');
          return;
        }
        const route = cfg.sourceRoute ?? 'hall';
        this.destroy();
        this.cb.onRoute(route);
      }, 21);
    }
  }

  private handleUseChest(itemId: string, count: number): void {
    const res = this.store.useBagItem(itemId, count);
    if (res.ok && res.rewards) {
      AudioManager.inst.playSfx('sfx_coin', 0.9);
      this.cb.modalQueue.showSummary({
        title: res.message,
        items: Object.entries(res.rewards).map(([resourceId, amount]) => ({ resourceId, amount })),
      });
      this.render();
    } else {
      this.cb.onToast(res.message);
    }
  }

  /** 批量使用数量选择子弹窗（严格钳制 [1, min(owned, 99)]） */
  private showBatchUsePopup(item: BagItemEntry): void {
    const maxCanUse = Math.min(item.count, BAG_BATCH_USE_MAX);
    let chosen = maxCanUse;

    const subMask = createNode('BatchUseMask', DESIGN_W, DESIGN_H, this.root, 0, 0);
    drawBox(subMask, DESIGN_W, DESIGN_H, '#000000', 0, undefined, 0, 170);
    subMask.on(Node.EventType.TOUCH_END, () => subMask.destroy());

    const box = createNode('BatchUseBox', 560, 380, subMask, 0, 20);
    drawBox(box, 560, 380, '#2B1B12', 18, '#FACC15', 3, 254);
    box.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    createLabel(`批量开启 · ${item.config.name}`, 28, '#FEF08A', box, 0, 136, 480, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);
    createLabel(
      `当前持有：${item.count}（单次最多开启 ${maxCanUse} 个）`,
      18,
      '#CBD5E1',
      box,
      0,
      90,
      480,
      Label.HorizontalAlign.CENTER,
    );

    const lblCount = createLabel(`${chosen}`, 40, '#86EFAC', box, 0, 22, 180, Label.HorizontalAlign.CENTER, '#14291E', 3, true);
    const updateCount = (next: number) => {
      chosen = Math.max(1, Math.min(maxCanUse, Math.floor(next)));
      lblCount.string = `${chosen}`;
    };

    createButton('-10', 84, 48, '#475569', '#FFFFFF', box, -206, 22, () => updateCount(chosen - 10), 19);
    createButton('-1', 72, 48, '#475569', '#FFFFFF', box, -118, 22, () => updateCount(chosen - 1), 20);
    createButton('+1', 72, 48, '#475569', '#FFFFFF', box, 118, 22, () => updateCount(chosen + 1), 20);
    createButton('+10', 84, 48, '#475569', '#FFFFFF', box, 206, 22, () => updateCount(chosen + 10), 19);

    createButton(`最大 (${maxCanUse})`, 160, 42, '#0284C7', '#FFFFFF', box, 0, -40, () => updateCount(maxCanUse), 18);

    createButton('取消', 200, 62, '#475569', '#E2E8F0', box, -124, -126, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      subMask.destroy();
    }, 22);
    createButton('确认开启', 200, 62, '#15803D', '#FFFFFF', box, 124, -126, () => {
      subMask.destroy();
      this.handleUseChest(item.config.id, chosen);
    }, 22);
  }
}
