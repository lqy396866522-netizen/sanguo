import { Label, Node, Vec3 } from 'cc';
import { ITEM_CONFIG_MAP } from '../core/configs/ItemConfigs.ts';
import type { ActivityActionResult, ActivitySummary } from '../core/meta/ActivitySystem.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ConfettiLayer } from '../fx';
import { createButton, createLabel, createNode, destroyChildren, drawBox, formatNum } from './UIKit';

export interface ActivityPopupOptions {
  store: PlayerStore;
  activityId: string;
  onToast: (msg: string) => void;
  onChanged?: () => void;
}

const NAMES: Record<string, string> = { gem: '元宝', coin: '铜钱', food: '粮草' };

function rewardsText(r: Record<string, number> | undefined): string {
  return Object.entries(r ?? {})
    .filter(([, n]) => n > 0)
    .map(([id, n]) => `${NAMES[id] ?? ITEM_CONFIG_MAP[id]?.name ?? id}×${formatNum(n)}`)
    .join(' ');
}

/**
 * 通用活动弹窗（M4-4.9）：积分里程碑宝箱 + 按天页签的任务列表 + 一键领取。
 * 新人七日使用；限时冲刺等后续活动沿用同一结构。
 */
export class ActivityPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: ActivityPopupOptions;
  private selectedDay = 1;
  private lockedUntil = 0;

  constructor(parent: Node, opts: ActivityPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    const s = this.store.getActivitySummary(opts.activityId);
    if (!s || s.window.phase === 'ended' || s.window.phase === 'upcoming') {
      opts.onToast('活动已结束');
      this.root = createNode('ActivityPopup', 750, 1334, parent, 0, 0);
      this.root.destroy();
      return;
    }
    this.selectedDay = Math.max(1, Math.min(s.window.daysTotal, s.window.day));
    this.root = createNode('ActivityPopup', 750, 1334, parent, 0, 0);
    this.render();
  }

  close(): void {
    if (this.root.isValid) this.root.destroy();
  }

  private guard(fn: () => void): () => void {
    return () => {
      const now = Date.now();
      if (now < this.lockedUntil) return;
      this.lockedUntil = now + 300;
      fn();
    };
  }

  private afterResult(res: ActivityActionResult, celebrate: boolean): void {
    this.opts.onToast(res.ok && res.rewards ? `${res.message}` : res.message);
    if (res.ok) {
      if (celebrate) ConfettiLayer.burst(this.root, new Vec3(0, 80, 0), 40);
      this.opts.onChanged?.();
    }
    this.render();
  }

  render(): void {
    if (!this.root.isValid) return;
    destroyChildren(this.root);
    const s = this.store.getActivitySummary(this.opts.activityId);
    if (!s || s.window.phase === 'ended' || s.window.phase === 'upcoming') {
      this.opts.onToast('活动已结束');
      this.close();
      this.opts.onChanged?.();
      return;
    }

    const mask = createNode('Mask', 750, 1334, this.root, 0, 0);
    drawBox(mask, 750, 1334, '#000000', 0, undefined, 0, 185);
    mask.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    const panel = createNode('Panel', 706, 1080, this.root, 0, 10);
    drawBox(panel, 706, 1080, '#241610', 22, '#D4A36A', 2.5, 250);

    createLabel(s.name, 28, '#FEF08A', panel, 0, 496, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 496, () => {
      this.close();
      this.opts.onChanged?.();
    }, 22);

    const w = s.window;
    createLabel(
      w.phase === 'grace'
        ? `领奖期 · 剩余 ${w.daysLeft} 天（仅可领取奖励）`
        : `第 ${w.day} / ${w.daysTotal} 天 · 剩余 ${w.daysLeft} 天`,
      16,
      '#FDE68A',
      panel,
      0,
      446,
      620,
      Label.HorizontalAlign.CENTER,
    );

    this.renderMilestones(panel, s);
    this.renderDayTabs(panel, s);
    this.renderTasks(panel, s);

    const claimable = s.claimableCount > 0;
    createButton(claimable ? `一键领取（${s.claimableCount}）` : '暂无可领', 320, 58, claimable ? '#15803D' : '#475569', '#FEF08A', panel, 0, -330, this.guard(() => {
      if (!claimable) {
        this.opts.onToast('暂无可领取的奖励');
        return;
      }
      this.afterResult(this.store.claimAllActivityRewards(this.opts.activityId), true);
    }), 21);
    createLabel(
      '第 N 天的任务从第 N 天起才开始计数；活动结束时未领取的奖励会通过邮件补发',
      13,
      '#94A3B8',
      panel,
      0,
      -420,
      640,
      Label.HorizontalAlign.CENTER,
    );
  }

  private renderMilestones(panel: Node, s: ActivitySummary): void {
    createLabel(`积分 ${s.points} / ${s.maxPoints}`, 20, '#FFFFFF', panel, 0, 400, 400, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
    const n = s.milestones.length;
    const gap = 108;
    s.milestones.forEach((m, i) => {
      const x = (i - (n - 1) / 2) * gap;
      const box = createNode(`Milestone_${m.config.points}`, 96, 100, panel, x, 330);
      drawBox(box, 96, 100, m.claimed ? '#1E1B18' : '#2F1E16', 12, m.claimable ? '#FACC15' : m.claimed ? '#475569' : '#8C5B35', m.claimable ? 3 : 1.4, 240);
      createLabel(`${m.config.points}分`, 16, '#FDE68A', box, 0, 30, 90, Label.HorizontalAlign.CENTER);
      createLabel(m.claimed ? '已领 ✓' : m.claimable ? '可领取' : '未达成', 14, m.claimed ? '#86EFAC' : m.claimable ? '#FACC15' : '#94A3B8', box, 0, 0, 90, Label.HorizontalAlign.CENTER);
      createLabel(rewardsText(m.config.rewards).split(' ')[0] ?? '', 12, '#E2E8F0', box, 0, -30, 90, Label.HorizontalAlign.CENTER);
      box.on(Node.EventType.TOUCH_END, this.guard(() => {
        if (m.claimed) {
          this.opts.onToast('该宝箱已领取');
          return;
        }
        if (!m.reached) {
          this.opts.onToast(`还差 ${m.config.points - s.points} 分：${m.config.rewardDesc}`);
          return;
        }
        this.afterResult(this.store.claimActivityMilestoneReward(this.opts.activityId, m.config.points), true);
      }));
    });
  }

  private renderDayTabs(panel: Node, s: ActivitySummary): void {
    const total = s.window.daysTotal;
    const gap = 88;
    for (let d = 1; d <= total; d++) {
      const x = (d - 1 - (total - 1) / 2) * gap;
      const unlocked = s.window.phase === 'grace' || d <= s.window.day;
      const active = d === this.selectedDay;
      const btn = createButton(
        unlocked ? `${d}` : `🔒`,
        76,
        48,
        active ? '#B45309' : unlocked ? '#593320' : '#334155',
        active ? '#FEF08A' : '#8C5B35',
        panel,
        x,
        250,
        () => {
          if (!unlocked) {
            this.opts.onToast(`第 ${d} 天开启`);
            return;
          }
          this.selectedDay = d;
          this.render();
        },
        20,
      );
      if (s.dayClaimable[d - 1]) {
        const dot = createNode('Dot', 14, 14, btn, 30, 18);
        drawBox(dot, 14, 14, '#EF4444', 7, '#FEF08A', 1.2);
      }
    }
  }

  private renderTasks(panel: Node, s: ActivitySummary): void {
    const list = s.tasks.filter((t) => t.config.day === this.selectedDay);
    list.forEach((t, i) => {
      const y = 140 - i * 130;
      const row = createNode(`Task_${t.config.id}`, 666, 112, panel, 0, y);
      drawBox(row, 666, 112, t.claimed ? '#1E1B18' : '#2F1E16', 14, t.claimable ? '#4ADE80' : t.claimed ? '#475569' : '#8C5B35', t.claimable ? 2.4 : 1.4, 240);
      createLabel(t.config.title, 20, t.claimed ? '#94A3B8' : '#F8FAFC', row, -130, 30, 400, Label.HorizontalAlign.LEFT, '#1C100B', 2, true);
      createLabel(`进度 ${t.progress}/${t.config.target} · 积分 +${t.config.points}`, 15, '#E2E8F0', row, -130, 0, 400, Label.HorizontalAlign.LEFT);
      createLabel(`奖励：${t.config.rewardDesc}`, 14, '#86EFAC', row, -130, -28, 400, Label.HorizontalAlign.LEFT);
      if (t.claimed) {
        createLabel('已领取 ✓', 18, '#86EFAC', row, 250, 0, 140, Label.HorizontalAlign.CENTER);
      } else if (t.claimable) {
        createButton('领取', 130, 54, '#15803D', '#FEF08A', row, 250, 0, this.guard(() => {
          this.afterResult(this.store.claimActivityTaskReward(this.opts.activityId, t.config.id), false);
        }), 20);
      } else {
        createLabel(t.unlocked ? '未完成' : '未解锁', 17, '#94A3B8', row, 250, 0, 140, Label.HorizontalAlign.CENTER);
      }
    });
  }
}
