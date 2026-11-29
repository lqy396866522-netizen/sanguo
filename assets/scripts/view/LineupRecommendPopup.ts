import { Label, Node } from 'cc';
import { HERO_MAP } from '../core/configs/HeroConfigs.ts';
import {
  applyRecommendedLineup,
  RECOMMENDED_LINEUPS,
} from '../core/meta/FormationAdvisor.ts';
import { getHeroSynthSoulCost } from '../core/meta/GrowthSystem.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ArtAssetManager } from './ArtAssetManager';
import type { ModalQueue } from './ModalQueue';
import {
  bindThrottleClick,
  createButton,
  createLabel,
  createNode,
  destroyChildren,
  drawBox,
  RARITY_COLORS,
} from './UIKit';

export interface LineupRecommendDeps {
  onToast: (msg: string) => void;
  modalQueue?: ModalQueue;
  onApply: (heroIds: string[]) => void;
  onGoGacha: () => void;
}

/**
 * 5 大体系阵容推荐弹窗（M1-06 FM-20 ~ FM-23，招贤页亦可直接复用）
 */
export class LineupRecommendPopup {
  readonly root: Node;
  private store: PlayerStore;
  private deps: LineupRecommendDeps;

  constructor(parent: Node, store: PlayerStore, deps: LineupRecommendDeps) {
    this.store = store;
    this.deps = deps;
    this.root = createNode('LineupRecommendPopup', 750, 1334, parent, 0, 0);
    this.render();
  }

  render(): void {
    destroyChildren(this.root);
    const mask = createNode('Mask', 750, 1334, this.root, 0, 0);
    drawBox(mask, 750, 1334, '#000000', 0, undefined, 0, 190);
    mask.on(Node.EventType.TOUCH_END, () => this.destroy());

    const panel = createNode('Panel', 670, 980, mask, 0, 10);
    drawBox(panel, 670, 980, '#2B1B12', 18, '#FEF08A', 3, 252);
    panel.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    createLabel('推荐阵容（5 大体系）', 28, '#FEF08A', panel, 0, 444, 480, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('×', 48, 48, '#593320', '#D4A36A', panel, 296, 446, () => this.destroy(), 24);

    RECOMMENDED_LINEUPS.forEach((rec, idx) => {
      const y = 316 - idx * 172;
      const card = createNode(`Rec_${rec.id}`, 626, 156, panel, 0, y);
      drawBox(card, 626, 156, '#3B2518', 14, '#8C5B35', 1.8);

      createLabel(
        `${rec.name}  [${rec.tag}]`,
        19,
        '#FEF08A',
        card,
        -96,
        54,
        390,
        Label.HorizontalAlign.LEFT,
        '#1C100B',
        2,
        true,
      );

      // 体系说明「!」（FM-23）
      const infoBtn = createNode('InfoBtn', 28, 28, card, 128, 54);
      drawBox(infoBtn, 28, 28, '#D97706', 14, '#FEF08A', 1.5);
      createLabel('!', 17, '#FFFFFF', infoBtn, 0, 0);
      bindThrottleClick(infoBtn, () => {
        this.deps.modalQueue?.showRule({
          title: `${rec.name} · 体系详解`,
          content: `${rec.desc}\n\n${rec.reactionHint}`,
        });
      });

      // 一键上阵（FM-21）
      createButton('一键上阵', 124, 38, '#16A34A', '#86EFAC', card, 232, 54, () => {
        const res = applyRecommendedLineup(rec.heroIds, this.store.data.heroes);
        if (res.applied.length === 0) {
          this.deps.onToast('暂未拥有该体系任何门客，请先前往招贤');
          return;
        }
        this.deps.onApply(res.applied);
        const tip =
          res.missing.length > 0
            ? `已上阵 ${res.applied.length}/5 人，缺失位置可自由补齐`
            : `已一键套用【${rec.name}】！`;
        this.deps.onToast(tip);
        this.destroy();
      }, 15);

      // 5 个英雄头像（已拥有亮，未拥有灰+缺标，点缺失弹获取途径跳招贤 FM-22）
      rec.heroIds.forEach((hid, hIdx) => {
        const cfg = HERO_MAP[hid];
        if (!cfg) return;
        const owned = Boolean(this.store.data.heroes[hid]);
        const hx = -236 + hIdx * 92;
        const slot = createNode(`H_${hid}`, 78, 82, card, hx, -16);
        drawBox(slot, 78, 82, owned ? '#2B1B12' : '#14110F', 10, owned ? RARITY_COLORS[cfg.rarity] : '#475569', 2, owned ? 255 : 175);
        const ava = createNode('Ava', 54, 54, slot, 0, 10);
        void ArtAssetManager.inst.applyToNode(ava, 'art_battle', `heroes/hero_${hid}_avatar`);
        createLabel(owned ? cfg.name : `${cfg.name}(缺)`, 11, owned ? '#FFFFFF' : '#94A3B8', slot, 0, -28, 76);

        if (!owned) {
          bindThrottleClick(slot, () => {
            const have = this.store.resources.get(`soul_${hid}`);
            const need = getHeroSynthSoulCost(cfg.rarity);
            if (this.deps.modalQueue) {
              this.deps.modalQueue.showConfirm({
                title: `获取 ${cfg.name}`,
                content: `当前尚未拥有【${cfg.name}】（魂进度 ${have}/${need}）\n是否立即前往「招贤」定向招募？`,
                confirmText: '去招贤',
                onConfirm: () => {
                  this.destroy();
                  this.deps.onGoGacha();
                },
              });
            } else {
              this.destroy();
              this.deps.onGoGacha();
            }
          });
        }
      });

      createLabel(rec.desc, 13, '#CBD5E1', card, 212, -16, 174, Label.HorizontalAlign.LEFT);
    });
  }

  destroy(): void {
    if (this.root.isValid) this.root.destroy();
  }
}
