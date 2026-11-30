import { Label, Node, Vec3 } from 'cc';
import { HERO_MASTER_CONFIGS } from '../core/configs/HeroMasterConfigs.ts';
import type { HeroMasterTrack } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ButtonFX, ConfettiLayer } from '../fx';
import { AudioManager } from './AudioManager';
import {
  bindThrottleClick,
  createButton,
  createLabel,
  createNode,
  destroyChildren,
  drawBox,
} from './UIKit';

export interface HeroMasterPopupOptions {
  store: PlayerStore;
  onToast: (msg: string) => void;
  onChanged?: () => void;
}

/**
 * 《门客大师》弹窗（M3-3.3）：
 * - 三条永久成长线：等级大师 / 星级大师 / 进阶大师（每线 8 阶，分 2 页展示）
 * - 顶部汇总全队永久加成 + 【一键领取】
 */
export class HeroMasterPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: HeroMasterPopupOptions;
  private activeTrack: HeroMasterTrack = 'level';
  private page = 0;

  constructor(parent: Node, opts: HeroMasterPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    this.root = createNode('HeroMasterPopup', 750, 1334, parent, 0, 0);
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

    createLabel('门 客 大 师', 28, '#FEF08A', panel, 0, 496, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 496, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.close();
    }, 22);

    const summary = this.store.getHeroMasterSummary();

    // 1. 顶部永久属性总览 + 【一键领取】
    const sumBar = createNode('MasterSumBar', 666, 86, panel, 0, 420);
    drawBox(sumBar, 666, 86, '#1B110C', 14, '#B88B5A', 1.5, 240);
    const atkPct = Math.round(summary.totalAtkPct * 100);
    const critPct = Math.round(summary.totalCritRate * 100);
    const cdmgPct = Math.round(summary.totalCritDmg * 100);
    const wallPct = Math.round(summary.totalWallHpPct * 100);
    createLabel(
      `全队永久加成：攻击 +${atkPct}%  暴击 +${critPct}%  暴伤 +${cdmgPct}%  城墙 +${wallPct}%`,
      16,
      '#86EFAC',
      sumBar,
      -84,
      16,
      476,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2,
      true,
    );
    const curTrack = summary.tracks[this.activeTrack];
    createLabel(
      `${curTrack.label}：当前累计 ${curTrack.currentValue}${curTrack.nextThreshold ? ` · 下阶需 ${curTrack.nextThreshold}` : ' · 已满阶'}`,
      15,
      '#FDE68A',
      sumBar,
      -84,
      -16,
      476,
      Label.HorizontalAlign.LEFT,
    );

    const hasClaim = summary.totalClaimableStages > 0;
    const claimAllBtn = createButton(
      hasClaim ? `一键领(${summary.totalClaimableStages})` : '已领齐',
      148,
      46,
      hasClaim ? '#15803D' : '#475569',
      hasClaim ? '#FEF08A' : '#CBD5E1',
      sumBar,
      244,
      0,
      () => {
        if (!hasClaim) {
          this.opts.onToast('暂无可领取的门客大师奖励');
          return;
        }
        const res = this.store.claimAllHeroMasterRewards();
        if (res.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.85);
          ConfettiLayer.burst(this.root, new Vec3(0, 420, 0), 24);
          this.opts.onToast(res.message);
          this.opts.onChanged?.();
          this.render();
        }
      },
      15,
    );
    if (hasClaim) {
      const dot = createNode('Dot', 16, 16, claimAllBtn, 66, 18);
      void drawRedDotFallback(dot);
    }

    // 2. 三线页签切换
    const tracks: Array<{ id: HeroMasterTrack; x: number }> = [
      { id: 'level', x: -222 },
      { id: 'stars', x: 0 },
      { id: 'tier', x: 222 },
    ];
    tracks.forEach((t) => {
      const ts = summary.tracks[t.id];
      const active = this.activeTrack === t.id;
      const tabBtn = createNode(`Track_${t.id}`, 212, 62, panel, t.x, 336);
      tabBtn.addComponent(ButtonFX);
      drawBox(tabBtn, 212, 62, active ? '#B45309' : '#3B2518', 12, active ? '#FEF08A' : '#8C5B35', active ? 2.2 : 1.2);
      createLabel(`${ts.label}`, 17, active ? '#FEF08A' : '#E2E8F0', tabBtn, 0, 12, 198, Label.HorizontalAlign.CENTER, '#1C100B', 2, active);
      createLabel(
        `${ts.currentValue} (${ts.achievedStage}/${ts.maxStage}阶)`,
        13,
        '#7DD3FC',
        tabBtn,
        0,
        -14,
        198,
        Label.HorizontalAlign.CENTER,
      );
      if (ts.claimableStages.length > 0) {
        const dot = createNode('Dot', 16, 16, tabBtn, 92, 22);
        void drawRedDotFallback(dot);
      }
      bindThrottleClick(tabBtn, () => {
        if (this.activeTrack === t.id) return;
        AudioManager.inst.playSfx('sfx_click', 0.65);
        this.activeTrack = t.id;
        this.page = 0;
        this.render();
      });
    });

    // 3. 阶梯列表（每页 4 阶，共 2 页）
    const list = HERO_MASTER_CONFIGS[this.activeTrack];
    const pageSize = 4;
    const totalPages = Math.ceil(list.length / pageSize);
    this.page = Math.max(0, Math.min(totalPages - 1, this.page));
    const slice = list.slice(this.page * pageSize, (this.page + 1) * pageSize);

    slice.forEach((cfg, idx) => {
      const cy = 204 - idx * 174;
      const reached = curTrack.currentValue >= cfg.threshold;
      const claimed = curTrack.claimedStage >= cfg.stage;
      const canClaim = reached && !claimed;

      const card = createNode(`MasterCard_${cfg.stage}`, 666, 158, panel, 0, cy);
      drawBox(
        card,
        666,
        158,
        claimed ? '#1E1B18' : '#2F1E16',
        16,
        canClaim ? '#4ADE80' : reached ? '#FACC15' : '#8C5B35',
        canClaim ? 2.4 : 1.4,
        240,
      );

      createLabel(
        `第 ${cfg.stage} 阶 · ${curTrack.label}达成 ${cfg.threshold}`,
        20,
        reached ? '#FEF08A' : '#CBD5E1',
        card,
        -90,
        46,
        450,
        Label.HorizontalAlign.LEFT,
        '#1C100B',
        2.5,
        true,
      );

      const effParts: string[] = [];
      if (cfg.atkPct > 0) effParts.push(`全队攻击 +${Math.round(cfg.atkPct * 100)}%`);
      if (cfg.critRate > 0) effParts.push(`暴击率 +${Math.round(cfg.critRate * 100)}%`);
      if (cfg.critDmg > 0) effParts.push(`暴击伤害 +${Math.round(cfg.critDmg * 100)}%`);
      if (cfg.wallHpPct > 0) effParts.push(`城墙血量 +${Math.round(cfg.wallHpPct * 100)}%`);
      createLabel(
        `累计属性：${effParts.join(' · ')}`,
        15,
        '#86EFAC',
        card,
        -90,
        10,
        450,
        Label.HorizontalAlign.LEFT,
      );
      createLabel(
        `里程碑奖励：${cfg.rewardDesc}`,
        14,
        '#7DD3FC',
        card,
        -90,
        -22,
        450,
        Label.HorizontalAlign.LEFT,
      );

      // 进度条
      const ratio = Math.min(1, curTrack.currentValue / cfg.threshold);
      const barBg = createNode('BarBg', 420, 12, card, -105, -52);
      drawBox(barBg, 420, 12, '#140D09', 6);
      if (ratio > 0) {
        const fw = Math.max(12, Math.round(420 * ratio));
        const barFill = createNode('Fill', fw, 12, barBg, -210 + fw / 2, 0);
        drawBox(barFill, fw, 12, reached ? '#22C55E' : '#F59E0B', 6);
      }
      createLabel(
        `${Math.min(curTrack.currentValue, cfg.threshold)} / ${cfg.threshold}`,
        12,
        '#F8FAFC',
        barBg,
        0,
        0,
        140,
        Label.HorizontalAlign.CENTER,
      );

      // 右侧领奖按钮
      const btnText = claimed ? '已领取 ✓' : canClaim ? '领取' : '未达成';
      const btn = createButton(
        btnText,
        134,
        46,
        canClaim ? '#15803D' : '#334155',
        canClaim ? '#FEF08A' : '#94A3B8',
        card,
        248,
        0,
        () => {
          if (!canClaim) {
            this.opts.onToast(claimed ? '该阶里程碑奖励已领取' : `还需 ${cfg.threshold - curTrack.currentValue} 即可达成`);
            return;
          }
          const res = this.store.claimHeroMasterTrack(this.activeTrack);
          this.opts.onToast(res.message);
          if (res.ok) {
            AudioManager.inst.playSfx('sfx_coin', 0.85);
            ConfettiLayer.burst(this.root, new Vec3(248, cy, 0), 18);
            this.opts.onChanged?.();
            this.render();
          }
        },
        16,
      );
      if (canClaim) {
        const dot = createNode('Dot', 16, 16, btn, 58, 18);
        void drawRedDotFallback(dot);
      }
    });

    // 底部分页
    createButton('◀ 上一页', 140, 42, this.page > 0 ? '#593320' : '#334155', '#FEF08A', panel, -190, -488, () => {
      if (this.page <= 0) return;
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.page -= 1;
      this.render();
    }, 16);
    createLabel(`第 ${this.page + 1} / ${totalPages} 页`, 18, '#FDE68A', panel, 0, -488, 160, Label.HorizontalAlign.CENTER);
    createButton('下一页 ▶', 140, 42, this.page < totalPages - 1 ? '#593320' : '#334155', '#FEF08A', panel, 190, -488, () => {
      if (this.page >= totalPages - 1) return;
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.page += 1;
      this.render();
    }, 16);
  }
}

function drawRedDotFallback(node: Node): void {
  drawBox(node, 16, 16, '#EF4444', 8, '#FEF08A', 1.2);
}
