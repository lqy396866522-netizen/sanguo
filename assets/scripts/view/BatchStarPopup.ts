import { Label, Node } from 'cc';
import { HERO_MAP } from '../core/configs/HeroConfigs.ts';
import { getStarUpSoulCost } from '../core/meta/GrowthSystem.ts';
import type { SkillPointTarget } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { AudioManager } from './AudioManager';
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

const SKILL_SHORT: Record<SkillPointTarget, string> = {
  basic: '普攻',
  skill: '主动',
  ult: '大招',
  passive: '被动',
};

/**
 * 批量升星弹窗（M1-05 BST-01 ~ BST-05）：
 * - 列出全部三格魂已满足的可升星门客（默认全选）
 * - 支持逐行勾选与行内快捷切换技能点目标
 * - 一键按「已上阵优先、战力降序」升星，共享魂不足自动安全跳过并弹汇总
 */
export class BatchStarPopup {
  readonly root: Node;
  private store: PlayerStore;
  private modalQueue?: ModalQueue;
  private onToast: (msg: string) => void;
  private onDone: () => void;
  private selectedIds = new Set<string>();

  constructor(
    parent: Node,
    store: PlayerStore,
    onToast: (msg: string) => void,
    onDone: () => void,
    modalQueue?: ModalQueue,
  ) {
    this.store = store;
    this.onToast = onToast;
    this.onDone = onDone;
    this.modalQueue = modalQueue;
    this.root = createNode('BatchStarPopup', 750, 1334, parent, 0, 0);

    // 默认全选所有当前满足三魂条件的门客
    for (const id of this.getEligibleHeroIds()) {
      this.selectedIds.add(id);
    }
    this.render();
  }

  private getEligibleHeroIds(): string[] {
    const anyHave = this.store.resources.get('any_soul');
    const result: string[] = [];
    for (const hs of Object.values(this.store.data.heroes)) {
      const cfg = HERO_MAP[hs.id];
      const cost = getStarUpSoulCost(hs.stars);
      if (!cfg || !cost) continue;
      const heroHave = this.store.resources.get(`soul_${hs.id}`);
      const facHave = this.store.resources.get(`faction_soul_${cfg.faction}`);
      if (heroHave >= cost.heroSoul && facHave >= cost.factionSoul && anyHave >= cost.anySoul) {
        result.push(hs.id);
      }
    }
    return result;
  }

  render(): void {
    destroyChildren(this.root);
    const mask = createNode('Mask', 750, 1334, this.root, 0, 0);
    drawBox(mask, 750, 1334, '#000000', 0, undefined, 0, 185);
    mask.on(Node.EventType.TOUCH_END, () => this.destroy());

    const panel = createNode('Panel', 620, 700, mask, 0, 20);
    drawBox(panel, 620, 700, '#2B1B12', 18, '#FEF08A', 3, 250);
    panel.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    createLabel('批量升星', 30, '#FEF08A', panel, 0, 304, 400, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('×', 48, 48, '#593320', '#D4A36A', panel, 272, 308, () => this.destroy(), 24);

    const eligible = this.getEligibleHeroIds();
    if (eligible.length === 0) {
      createLabel('暂无满足三魂条件的可升星门客', 22, '#94A3B8', panel, 0, 20);
      createButton('我知道了', 220, 62, '#D97706', '#FEF08A', panel, 0, -280, () => this.destroy(), 22);
      return;
    }

    let sumHeroSoul = 0;
    let sumFacSoul = 0;
    let sumAnySoul = 0;

    eligible.slice(0, 6).forEach((hid, idx) => {
      const hs = this.store.data.heroes[hid];
      const cfg = HERO_MAP[hid];
      const cost = getStarUpSoulCost(hs.stars)!;
      const checked = this.selectedIds.has(hid);
      if (checked) {
        sumHeroSoul += cost.heroSoul;
        sumFacSoul += cost.factionSoul;
        sumAnySoul += cost.anySoul;
      }

      const y = 212 - idx * 74;
      const row = createNode(`Row_${hid}`, 572, 64, panel, 0, y);
      drawBox(row, 572, 64, '#3B2518', 10, checked ? '#86EFAC' : '#8C5B35', 1.8);

      // 勾选框
      const chk = createNode('Chk', 36, 36, row, -252, 0);
      drawBox(chk, 36, 36, checked ? '#16A34A' : '#1E140E', 8, '#FEF08A', 1.8);
      createLabel(checked ? '✓' : '', 22, '#FFFFFF', chk, 0, 0);
      bindThrottleClick(chk, () => {
        if (this.selectedIds.has(hid)) this.selectedIds.delete(hid);
        else this.selectedIds.add(hid);
        this.render();
      });

      createLabel(
        `${cfg.name}  ★${hs.stars} → ★${hs.stars + 1}`,
        19,
        RARITY_COLORS[cfg.rarity],
        row,
        -76,
        0,
        260,
        Label.HorizontalAlign.LEFT,
        '#1C100B',
        2,
        true,
      );

      // 行内技能点目标切换按钮（BST-03）
      const target: SkillPointTarget = hs.skillPointTarget ?? 'ult';
      createButton(`⇆ ${SKILL_SHORT[target]}+1`, 128, 42, '#6B21A8', '#E9D5FF', row, 198, 0, () => {
        this.store.cycleHeroSkillPointTarget(hid);
        this.render();
      }, 15);
    });

    createLabel(
      `已选 ${this.selectedIds.size} 名  |  预计消耗：本体魂 ${sumHeroSoul} · 阵营魂 ${sumFacSoul} · 万能魂 ${sumAnySoul}`,
      16,
      '#CBD5E1',
      panel,
      0,
      -230,
      580,
    );

    createButton('一键升星', 300, 68, '#16A34A', '#86EFAC', panel, 0, -296, () => {
      if (this.selectedIds.size === 0) {
        this.onToast('请至少选择 1 名门客');
        return;
      }
      const res = this.store.batchStarUpHeroes(Array.from(this.selectedIds));
      if (res.succeeded.length > 0) {
        AudioManager.inst.playSfx('sfx_victory', 0.85);
        const msg =
          res.skipped.length > 0
            ? `成功升星 ${res.succeeded.length} 名门客（${res.skipped.length} 名因共享魂不足已跳过）`
            : `成功升星 ${res.succeeded.length} 名门客！`;
        this.onToast(msg);
      } else {
        this.onToast('魂材料不足，未能完成升星');
      }
      this.destroy();
      this.onDone();
    }, 24);
  }

  destroy(): void {
    if (this.root.isValid) this.root.destroy();
  }
}
