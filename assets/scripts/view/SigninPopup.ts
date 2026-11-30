import { Label, Node, Vec3 } from 'cc';
import { MONTHLY_MAKEUP_GEM_COST } from '../core/configs/DailyTaskConfigs.ts';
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

type SigninTab = 'newbie7' | 'monthly30';

export interface SigninPopupOptions {
  store: PlayerStore;
  onToast: (msg: string) => void;
  onChanged?: () => void;
}

/**
 * 《每日签到》双页签弹窗（M4-4.4）：
 * - 【7日迎新】：助力前 7 天 60 抽目标
 * - 【30日签到】：6×5 月度循环签到，支持今日签 / 广告双倍签 / 元宝补签
 */
export class SigninPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: SigninPopupOptions;
  private tab: SigninTab;

  constructor(parent: Node, opts: SigninPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    const summary = opts.store.getSigninSummary();
    this.tab = summary.newbieAllClaimed ? 'monthly30' : 'newbie7';
    this.root = createNode('SigninPopup', 750, 1334, parent, 0, 0);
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

    createLabel('每 日 签 到', 28, '#FEF08A', panel, 0, 496, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 496, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.close();
    }, 22);

    const summary = this.store.getSigninSummary();

    // 页签切换
    const tabs: Array<{ id: SigninTab; label: string; x: number; dot: boolean }> = [
      { id: 'newbie7', label: '7 日迎新豪礼', x: -168, dot: summary.newbieClaimableDays.length > 0 },
      { id: 'monthly30', label: `30 日签到 (${summary.monthlySignedDays}/30)`, x: 168, dot: summary.monthlyCanSignToday },
    ];
    tabs.forEach((t) => {
      const active = this.tab === t.id;
      const btn = createNode(`Tab_${t.id}`, 320, 48, panel, t.x, 428);
      btn.addComponent(ButtonFX);
      drawBox(btn, 320, 48, active ? '#B45309' : '#3B2518', 12, active ? '#FEF08A' : '#8C5B35', active ? 2.2 : 1.2);
      createLabel(t.label, 18, active ? '#FEF08A' : '#E2E8F0', btn, 0, 0, 300, Label.HorizontalAlign.CENTER, '#1C100B', 2, active);
      if (t.dot) {
        const d = createNode('Dot', 16, 16, btn, 144, 18);
        drawBox(d, 16, 16, '#EF4444', 8, '#FEF08A', 1.2);
      }
      bindThrottleClick(btn, () => {
        if (this.tab === t.id) return;
        AudioManager.inst.playSfx('sfx_click', 0.65);
        this.tab = t.id;
        this.render();
      });
    });

    if (this.tab === 'newbie7') {
      this.renderNewbie7Tab(panel, summary);
    } else {
      this.renderMonthly30Tab(panel, summary);
    }
  }

  private renderNewbie7Tab(panel: Node, summary: ReturnType<PlayerStore['getSigninSummary']>): void {
    createLabel(
      `已累计登录 ${summary.loginDays} 天 · 7日累计送 招贤令×18 + 元宝×1350`,
      17,
      '#86EFAC',
      panel,
      0,
      368,
      640,
      Label.HorizontalAlign.CENTER,
    );

    summary.newbieItems.forEach((it, idx) => {
      const cy = 286 - idx * 116;
      const canClaim = it.unlocked && !it.claimed;
      const card = createNode(`Newbie_${it.day}`, 666, 102, panel, 0, cy);
      drawBox(
        card,
        666,
        102,
        it.claimed ? '#1E1B18' : it.highlight ? '#3B1E14' : '#2F1E16',
        14,
        canClaim ? '#4ADE80' : it.highlight ? '#F59E0B' : '#8C5B35',
        canClaim ? 2.4 : 1.4,
        240,
      );

      createLabel(
        `第 ${it.day} 天${it.highlight ? ' 【重磅】' : ''}`,
        20,
        it.highlight ? '#FDE047' : '#FEF08A',
        card,
        -220,
        0,
        180,
        Label.HorizontalAlign.LEFT,
        '#1C100B',
        2.5,
        true,
      );
      createLabel(it.desc, 16, '#F8FAFC', card, 10, 0, 320, Label.HorizontalAlign.LEFT);

      const btnTxt = it.claimed ? '已领取 ✓' : canClaim ? '领取' : `第${it.day}天解锁`;
      createButton(
        btnTxt,
        134,
        46,
        canClaim ? '#15803D' : '#334155',
        canClaim ? '#FEF08A' : '#94A3B8',
        card,
        246,
        0,
        () => {
          if (!canClaim) {
            this.opts.onToast(it.claimed ? '该日奖励已领取' : `累计登录满 ${it.day} 天解锁`);
            return;
          }
          const r = this.store.claimNewbie7Day(it.day);
          this.opts.onToast(r.message);
          if (r.ok) {
            AudioManager.inst.playSfx('sfx_coin', 0.9);
            ConfettiLayer.burst(this.root, new Vec3(246, cy, 0), 18);
            this.opts.onChanged?.();
            this.render();
          }
        },
        15,
      );
    });
  }

  private renderMonthly30Tab(panel: Node, summary: ReturnType<PlayerStore['getSigninSummary']>): void {
    createLabel(
      `第 ${summary.monthlyCycleCount + 1} 轮月签 · 已签 ${summary.monthlySignedDays}/30 天${summary.monthlyMakeupCount > 0 ? ` · 可补签 ${summary.monthlyMakeupCount} 天` : ''}`,
      16,
      '#FDE68A',
      panel,
      0,
      368,
      640,
      Label.HorizontalAlign.CENTER,
    );

    // 6 列 × 5 行网格
    summary.monthlyItems.forEach((it, idx) => {
      const col = idx % 6;
      const row = Math.floor(idx / 6);
      const cx = -275 + col * 110;
      const cy = 286 - row * 144;
      const card = createNode(`Month_${it.day}`, 102, 130, panel, cx, cy);
      drawBox(
        card,
        102,
        130,
        it.signed ? '#1E293B' : it.isToday ? '#14532D' : '#2F1E16',
        12,
        it.isToday ? '#4ADE80' : it.highlight ? '#FACC15' : '#8C5B35',
        it.isToday ? 2.5 : 1.2,
        240,
      );
      createLabel(
        `第${it.day}天`,
        14,
        it.signed ? '#94A3B8' : '#FEF08A',
        card,
        0,
        44,
        94,
        Label.HorizontalAlign.CENTER,
      );
      createLabel(it.desc.replace(' + ', '\n'), 11, '#86EFAC', card, 0, -4, 94, Label.HorizontalAlign.CENTER);
      createLabel(
        it.signed ? '已签 ✓' : it.isToday ? '今日可签' : '',
        12,
        it.isToday ? '#FDE047' : '#94A3B8',
        card,
        0,
        -46,
        94,
        Label.HorizontalAlign.CENTER,
      );
    });

    // 底部操作按钮：今日签到 / 广告双倍签 / 补签
    createButton(
      summary.monthlyCanSignToday ? '今日签到' : '今日已签',
      196,
      52,
      summary.monthlyCanSignToday ? '#15803D' : '#475569',
      '#FEF08A',
      panel,
      -218,
      -462,
      () => {
        const r = this.store.claimMonthly30Day(false);
        this.opts.onToast(r.message);
        if (r.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.85);
          ConfettiLayer.burst(this.root, new Vec3(-218, -462, 0), 18);
          this.opts.onChanged?.();
          this.render();
        }
      },
      16,
    );

    createButton(
      '看广告双倍签',
      206,
      52,
      summary.monthlyCanSignToday ? '#7C3AED' : '#475569',
      '#FEF08A',
      panel,
      0,
      -462,
      () => {
        const r = this.store.claimMonthly30Day(true);
        this.opts.onToast(r.message);
        if (r.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.9);
          ConfettiLayer.burst(this.root, new Vec3(0, -462, 0), 22);
          this.opts.onChanged?.();
          this.render();
        }
      },
      16,
    );

    createButton(
      summary.monthlyMakeupCount > 0 ? `补签 (${MONTHLY_MAKEUP_GEM_COST}💎)` : '无需补签',
      196,
      52,
      summary.monthlyMakeupCount > 0 ? '#B45309' : '#475569',
      '#FEF08A',
      panel,
      218,
      -462,
      () => {
        const r = this.store.makeupMonthly30Day();
        this.opts.onToast(r.message);
        if (r.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.85);
          this.opts.onChanged?.();
          this.render();
        }
      },
      16,
    );
  }
}
