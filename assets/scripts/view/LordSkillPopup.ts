import { Label, Node, Vec3 } from 'cc';
import {
  getLordSkillEffectDesc,
  getLordSkillUpgradeCost,
  LORD_SKILL_CONFIGS,
  LORD_SKILL_MAP,
} from '../core/configs/LordSkillConfigs.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ConfettiLayer } from '../fx';
import { AudioManager } from './AudioManager';
import {
  createButton,
  createLabel,
  createNode,
  destroyChildren,
  drawBox,
  formatNum,
} from './UIKit';

export interface LordSkillPopupOptions {
  store: PlayerStore;
  onToast: (msg: string) => void;
  onChanged?: () => void;
}

/**
 * 《主公技与军令装配》弹窗（M3-3.5）：
 * - 顶部展示 3 个已装配出战的主公技槽位
 * - 下方列出全部 5 个主公技，支持消耗铜钱升级（Lv.1~10）与装配/卸下切换
 */
export class LordSkillPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: LordSkillPopupOptions;

  constructor(parent: Node, opts: LordSkillPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    this.root = createNode('LordSkillPopup', 750, 1334, parent, 0, 0);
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

    createLabel('主 公 技 与 军 令', 28, '#FEF08A', panel, 0, 496, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 496, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.close();
    }, 22);

    const ls = this.store.getLordSkills();
    const coin = this.store.resources.get('coin');

    // 1. 顶部 3 出战槽位预览
    const eqBar = createNode('EquippedBar', 666, 108, panel, 0, 410);
    drawBox(eqBar, 666, 108, '#1B110C', 14, '#B88B5A', 1.5, 240);
    createLabel(
      `已装配主公技 (${ls.equipped.length}/3) · 铜钱 ${formatNum(coin)}`,
      16,
      '#FDE68A',
      eqBar,
      0,
      36,
      620,
      Label.HorizontalAlign.CENTER,
    );

    for (let i = 0; i < 3; i++) {
      const sid = ls.equipped[i];
      const sx = -210 + i * 210;
      const slot = createNode(`EqSlot_${i}`, 194, 54, eqBar, sx, -14);
      if (sid && LORD_SKILL_MAP[sid]) {
        const cfg = LORD_SKILL_MAP[sid];
        const lv = Math.max(1, ls.levels[sid] ?? 1);
        drawBox(slot, 194, 54, '#2F1E16', 10, cfg.colorHex, 2);
        createLabel(`${cfg.name} Lv.${lv}`, 15, '#FEF08A', slot, 0, 10, 184, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
        createLabel(`军令 ${cfg.costCommand} · CD ${cfg.cooldown}s`, 12, '#7DD3FC', slot, 0, -12, 184, Label.HorizontalAlign.CENTER);
      } else {
        drawBox(slot, 194, 54, '#140D09', 10, '#475569', 1.2);
        createLabel('空槽位', 15, '#64748B', slot, 0, 0, 184, Label.HorizontalAlign.CENTER);
      }
    }

    // 2. 5 个主公技卡片列表
    LORD_SKILL_CONFIGS.forEach((cfg, idx) => {
      const cy = 266 - idx * 164;
      const lv = Math.max(1, ls.levels[cfg.id] ?? 1);
      const isEquipped = ls.equipped.includes(cfg.id);
      const isMax = lv >= cfg.maxLevel;
      const cost = getLordSkillUpgradeCost(lv);
      const canAfford = !isMax && coin >= cost;

      const card = createNode(`LordCard_${cfg.id}`, 666, 148, panel, 0, cy);
      drawBox(card, 666, 148, '#2F1E16', 14, isEquipped ? cfg.colorHex : '#8C5B35', isEquipped ? 2.2 : 1.4, 240);

      createLabel(
        `${cfg.name}  Lv.${lv}/${cfg.maxLevel}`,
        20,
        '#FEF08A',
        card,
        -110,
        46,
        380,
        Label.HorizontalAlign.LEFT,
        '#1C100B',
        2.5,
        true,
      );
      createLabel(
        `军令消耗 ${cfg.costCommand} · 冷却 ${cfg.cooldown}s`,
        14,
        '#FDBA74',
        card,
        -110,
        16,
        380,
        Label.HorizontalAlign.LEFT,
      );
      createLabel(
        getLordSkillEffectDesc(cfg.id, lv),
        15,
        '#86EFAC',
        card,
        -110,
        -14,
        410,
        Label.HorizontalAlign.LEFT,
      );
      createLabel(cfg.descTemplate, 12, '#CBD5E1', card, -110, -44, 410, Label.HorizontalAlign.LEFT);

      // 右侧按钮：升级 + 装配/卸下
      createButton(
        isMax ? '已满级' : `升级 ${formatNum(cost)}`,
        134,
        44,
        isMax ? '#334155' : canAfford ? '#0284C7' : '#475569',
        canAfford ? '#FEF08A' : '#CBD5E1',
        card,
        244,
        28,
        () => {
          const res = this.store.upgradeLordSkill(cfg.id);
          this.opts.onToast(res.message);
          if (res.ok) {
            AudioManager.inst.playSfx('sfx_levelup', 0.75);
            ConfettiLayer.burst(this.root, new Vec3(244, cy + 28, 0), 14);
            this.opts.onChanged?.();
            this.render();
          }
        },
        14,
      );

      createButton(
        isEquipped ? '已装配(卸下)' : '装配出战',
        134,
        42,
        isEquipped ? '#15803D' : '#B45309',
        '#FEF08A',
        card,
        244,
        -28,
        () => {
          const res = isEquipped ? this.store.unequipLordSkill(cfg.id) : this.store.equipLordSkill(cfg.id);
          this.opts.onToast(res.message);
          if (res.ok) {
            AudioManager.inst.playSfx('sfx_click', 0.7);
            this.opts.onChanged?.();
            this.render();
          }
        },
        14,
      );
    });
  }
}
