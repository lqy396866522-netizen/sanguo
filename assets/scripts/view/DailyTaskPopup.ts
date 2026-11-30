import { Label, Node, Vec3 } from 'cc';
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

export interface DailyTaskPopupOptions {
  store: PlayerStore;
  onToast: (msg: string) => void;
  onRoute: (route: 'hall' | 'team' | 'gacha' | 'wall' | 'town' | 'battle') => void;
  onChanged?: () => void;
}

/**
 * 《每日日常任务》弹窗（M4-4.4）：
 * - 顶部活跃度进度条 + 4 档活跃度宝箱（30 / 60 / 90 / 120）
 * - 8 项轻度日常任务（每页 4 项，共 2 页）+ 【一键领取】
 */
export class DailyTaskPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: DailyTaskPopupOptions;
  private page = 0;

  constructor(parent: Node, opts: DailyTaskPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    this.root = createNode('DailyTaskPopup', 750, 1334, parent, 0, 0);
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

    createLabel('每 日 任 务', 28, '#FEF08A', panel, 0, 496, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 496, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.close();
    }, 22);

    const summary = this.store.getDailyTaskSummary();

    // 1. 顶部活跃度进度条 + 4 档宝箱
    const actBox = createNode('ActivityBox', 666, 162, panel, 0, 386);
    drawBox(actBox, 666, 162, '#1B110C', 16, '#B88B5A', 1.6, 240);
    createLabel(
      `今日活跃度：${summary.activity} / ${summary.maxActivity}（每日 UTC+8 00:00 重置）`,
      17,
      '#FEF08A',
      actBox,
      0,
      56,
      620,
      Label.HorizontalAlign.CENTER,
    );

    const barBg = createNode('BarBg', 580, 14, actBox, 0, 22);
    drawBox(barBg, 580, 14, '#0F172A', 7);
    const ratio = Math.min(1, summary.activity / summary.maxActivity);
    if (ratio > 0) {
      const fw = Math.max(14, Math.round(580 * ratio));
      const barFill = createNode('Fill', fw, 14, barBg, -290 + fw / 2, 0);
      drawBox(barFill, fw, 14, '#F59E0B', 7);
    }

    summary.chests.forEach((c, idx) => {
      const cx = -234 + idx * 156;
      const canClaim = c.reached && !c.claimed;
      const box = createNode(`Chest_${c.threshold}`, 142, 66, actBox, cx, -34);
      box.addComponent(ButtonFX);
      drawBox(
        box,
        142,
        66,
        c.claimed ? '#1E293B' : canClaim ? '#14532D' : '#2F1E16',
        12,
        canClaim ? '#4ADE80' : c.reached ? '#FACC15' : '#64748B',
        canClaim ? 2.2 : 1.2,
      );
      createLabel(
        `${c.threshold} 活跃 ${c.claimed ? '✓' : canClaim ? '可领!' : ''}`,
        14,
        canClaim ? '#FEF08A' : c.claimed ? '#94A3B8' : '#E2E8F0',
        box,
        0,
        14,
        134,
        Label.HorizontalAlign.CENTER,
      );
      createLabel(c.desc, 10, '#7DD3FC', box, 0, -14, 134, Label.HorizontalAlign.CENTER);
      bindThrottleClick(box, () => {
        if (c.claimed) return;
        const r = this.store.claimDailyActivityChest(c.threshold);
        this.opts.onToast(r.message);
        if (r.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.85);
          ConfettiLayer.burst(this.root, new Vec3(cx, 352, 0), 18);
          this.opts.onChanged?.();
          this.render();
        }
      });
    });

    // 2. 任务列表（每页 4 项，共 2 页）
    const pageSize = 4;
    const totalPages = Math.ceil(summary.tasks.length / pageSize);
    this.page = Math.max(0, Math.min(totalPages - 1, this.page));
    const slice = summary.tasks.slice(this.page * pageSize, (this.page + 1) * pageSize);

    slice.forEach((t, idx) => {
      const cy = 204 - idx * 162;
      const canClaim = t.completed && !t.claimed;
      const card = createNode(`Task_${t.config.id}`, 666, 146, panel, 0, cy);
      drawBox(
        card,
        666,
        146,
        t.claimed ? '#1E1B18' : '#2F1E16',
        16,
        canClaim ? '#4ADE80' : t.completed ? '#FACC15' : '#8C5B35',
        canClaim ? 2.2 : 1.4,
        240,
      );

      createLabel(
        `${t.config.title}  (${t.progress}/${t.config.target})`,
        19,
        t.claimed ? '#94A3B8' : '#FEF08A',
        card,
        -90,
        36,
        450,
        Label.HorizontalAlign.LEFT,
        '#1C100B',
        2,
        true,
      );
      createLabel(
        `奖励：${t.config.rewardDesc}  ·  活跃度 +${t.config.activity}`,
        15,
        '#86EFAC',
        card,
        -90,
        -2,
        450,
        Label.HorizontalAlign.LEFT,
      );

      // 进度条
      const pRatio = Math.min(1, t.progress / t.config.target);
      const pBg = createNode('PBg', 360, 10, card, -135, -40);
      drawBox(pBg, 360, 10, '#140D09', 5);
      if (pRatio > 0) {
        const fw = Math.max(10, Math.round(360 * pRatio));
        const pFill = createNode('PFill', fw, 10, pBg, -180 + fw / 2, 0);
        drawBox(pFill, fw, 10, t.completed ? '#22C55E' : '#38BDF8', 5);
      }

      // 右侧按钮
      const btnText = t.claimed ? '已领取 ✓' : canClaim ? '领取' : '前往';
      const btnBg = t.claimed ? '#334155' : canClaim ? '#15803D' : '#B45309';
      createButton(btnText, 136, 48, btnBg, '#FEF08A', card, 244, 0, () => {
        if (t.claimed) return;
        if (canClaim) {
          const r = this.store.claimDailyTask(t.config.id);
          this.opts.onToast(r.message);
          if (r.ok) {
            AudioManager.inst.playSfx('sfx_coin', 0.85);
            ConfettiLayer.burst(this.root, new Vec3(244, cy, 0), 16);
            this.opts.onChanged?.();
            this.render();
          }
        } else {
          AudioManager.inst.playSfx('sfx_click', 0.65);
          this.close();
          this.opts.onRoute(t.config.route);
        }
      }, 16);
    });

    // 3. 底部翻页 + 【一键领取】
    createButton('◀ 上一页', 132, 44, this.page > 0 ? '#593320' : '#334155', '#FEF08A', panel, -236, -482, () => {
      if (this.page <= 0) return;
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.page -= 1;
      this.render();
    }, 15);
    createLabel(`${this.page + 1}/${totalPages}`, 17, '#FDE68A', panel, -124, -482, 70, Label.HorizontalAlign.CENTER);
    createButton('下一页 ▶', 132, 44, this.page < totalPages - 1 ? '#593320' : '#334155', '#FEF08A', panel, -12, -482, () => {
      if (this.page >= totalPages - 1) return;
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.page += 1;
      this.render();
    }, 15);

    const hasClaim = summary.totalClaimable > 0;
    createButton(
      hasClaim ? `一键领取 (${summary.totalClaimable})` : '暂无可领',
      216,
      50,
      hasClaim ? '#15803D' : '#475569',
      '#FEF08A',
      panel,
      212,
      -482,
      () => {
        const res = this.store.claimAllDailyTasks();
        this.opts.onToast(res.message);
        if (res.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.9);
          ConfettiLayer.burst(this.root, new Vec3(212, -482, 0), 24);
          this.opts.onChanged?.();
          this.render();
        }
      },
      17,
    );
  }
}
