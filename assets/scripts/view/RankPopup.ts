import { Label, Node } from 'cc';
import {
  getRankWeekKey,
  getWeekRemainDays,
  RANK_BOARD_LABELS,
  RANK_REFRESH_COOLDOWN_MS,
  RANK_TOP_LIMIT,
  sanitizeRankEntries,
} from '../core/meta/RankSystem.ts';
import type { RankBoardId, RankEntry } from '../core/types.ts';
import type { CloudProvider } from '../data/CloudService.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { CloudSyncPopup } from './CloudSyncPopup';
import type { ModalQueue } from './ModalQueue';
import { createButton, createLabel, createNode, destroyChildren, drawBox, formatNum } from './UIKit';

export interface RankPopupOptions {
  store: PlayerStore;
  provider: CloudProvider | null;
  modalQueue: ModalQueue;
  modalLayer: Node;
  onToast: (msg: string) => void;
  onChanged?: () => void;
}

type LoadState = 'idle' | 'loading' | 'ok' | 'unavailable' | 'error';

const PAGE_SIZE = 8;
const RANK_COLORS = ['#FACC15', '#CBD5E1', '#FB923C'];

/**
 * 《天下榜》弹窗（M4-4.10）：战力榜 / 主线榜（前 100）+ 我的名次 + 云存档入口；好友榜预留置灰
 */
export class RankPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: RankPopupOptions;
  private board: RankBoardId = 'power';
  private state: LoadState = 'idle';
  private entries: RankEntry[] = [];
  private my: { rank: number; score: number } | null = null;
  private page = 0;
  private loadToken = 0;
  private refreshLockedUntil = 0;

  constructor(parent: Node, opts: RankPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    this.root = createNode('RankPopup', 750, 1334, parent, 0, 0);
    this.render();
    void this.load(true);
  }

  close(): void {
    this.loadToken += 1;
    if (this.root.isValid) this.root.destroy();
  }

  /** 上报本人分值 → 结算上周奖励 → 拉取榜单与名次；用 token 丢弃过期响应 */
  private async load(force: boolean): Promise<void> {
    const provider = this.opts.provider;
    if (!provider || !provider.isAvailable()) {
      this.state = 'unavailable';
      this.render();
      return;
    }
    const token = ++this.loadToken;
    this.state = 'loading';
    this.render();
    try {
      await this.store.submitRankScores(provider, Date.now(), force);
      const sent = await this.store.settleLastWeekRank(provider, Date.now());
      if (sent > 0) {
        this.opts.onToast('上周榜单奖励已发送至邮箱');
        this.opts.onChanged?.();
      }
      const weekKey = getRankWeekKey();
      const raw = await provider.fetchTop(this.board, weekKey, RANK_TOP_LIMIT);
      const my = await provider.fetchMy(this.board, this.store.data.uid ?? 'local', weekKey);
      if (token !== this.loadToken || !this.root.isValid) return;
      this.entries = sanitizeRankEntries(raw, this.board);
      this.my = my;
      this.state = 'ok';
    } catch {
      if (token !== this.loadToken || !this.root.isValid) return;
      this.state = 'error';
    }
    this.page = 0;
    this.render();
  }

  private formatScore(score: number): string {
    return this.board === 'power' ? formatNum(score) : `第 ${score} 关`;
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

    // 控件 01
    createLabel('天 下 榜', 28, '#FEF08A', panel, 0, 496, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 496, () => this.close(), 22);

    // 控件 02：页签
    const tabs: Array<{ id: RankBoardId | 'friend'; label: string }> = [
      { id: 'power', label: RANK_BOARD_LABELS.power },
      { id: 'stage', label: RANK_BOARD_LABELS.stage },
      { id: 'friend', label: '好友榜' },
    ];
    tabs.forEach((t, i) => {
      const active = t.id === this.board;
      const fill = t.id === 'friend' ? '#334155' : active ? '#B45309' : '#593320';
      createButton(t.label, 200, 52, fill, active ? '#FEF08A' : '#8C5B35', panel, -214 + i * 214, 436, () => {
        if (t.id === 'friend') {
          this.opts.onToast('好友榜将在开放数据域接入后开放');
          return;
        }
        if (t.id === this.board) return;
        this.board = t.id;
        this.entries = [];
        this.my = null;
        void this.load(false);
      }, 20, t.id === 'friend' ? '#94A3B8' : '#FFFFFF');
    });

    // 控件 08：周提示
    createLabel(
      `本周还剩 ${getWeekRemainDays()} 天结算 · 奖励通过邮件发放 · 仅展示前 ${RANK_TOP_LIMIT} 名`,
      14,
      '#FDE68A',
      panel,
      0,
      388,
      660,
      Label.HorizontalAlign.CENTER,
    );

    this.renderBody(panel);
    this.renderFooter(panel);
  }

  private renderBody(panel: Node): void {
    if (this.state === 'loading' || this.state === 'idle') {
      createLabel('加载中…', 24, '#94A3B8', panel, 0, 60, 400, Label.HorizontalAlign.CENTER);
      return;
    }
    if (this.state === 'unavailable') {
      createLabel('云服务暂未开放', 24, '#94A3B8', panel, 0, 60, 400, Label.HorizontalAlign.CENTER);
      return;
    }
    if (this.state === 'error') {
      createButton('网络异常，点击重试', 280, 60, '#B45309', '#FEF08A', panel, 0, 60, () => {
        void this.load(false);
      }, 20);
      return;
    }
    if (this.entries.length === 0) {
      createLabel('暂无上榜玩家', 24, '#94A3B8', panel, 0, 60, 400, Label.HorizontalAlign.CENTER);
      return;
    }

    const myUid = this.store.data.uid ?? 'local';
    const totalPages = Math.ceil(this.entries.length / PAGE_SIZE);
    this.page = Math.max(0, Math.min(totalPages - 1, this.page));
    const slice = this.entries.slice(this.page * PAGE_SIZE, (this.page + 1) * PAGE_SIZE);
    slice.forEach((e, idx) => {
      const rank = this.page * PAGE_SIZE + idx + 1;
      const isMe = e.uid === myUid;
      const row = createNode(`Row_${rank}`, 666, 66, panel, 0, 330 - idx * 74);
      drawBox(row, 666, 66, isMe ? '#4A3416' : '#2F1E16', 12, isMe ? '#FEF08A' : '#8C5B35', isMe ? 2.4 : 1.2, 240);
      createLabel(`${rank}`, 26, RANK_COLORS[rank - 1] ?? '#E2E8F0', row, -290, 0, 70, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
      createLabel(e.name, 20, isMe ? '#FEF08A' : '#F8FAFC', row, -80, 0, 360, Label.HorizontalAlign.LEFT);
      createLabel(this.formatScore(e.score), 20, '#86EFAC', row, 230, 0, 180, Label.HorizontalAlign.RIGHT);
    });

    if (totalPages > 1) {
      createButton('◀', 76, 38, this.page > 0 ? '#593320' : '#334155', '#FEF08A', panel, -90, -290, () => {
        if (this.page <= 0) return;
        this.page -= 1;
        this.render();
      }, 16);
      createLabel(`${this.page + 1} / ${totalPages}`, 16, '#FDE68A', panel, 0, -290, 80, Label.HorizontalAlign.CENTER);
      createButton('▶', 76, 38, this.page < totalPages - 1 ? '#593320' : '#334155', '#FEF08A', panel, 90, -290, () => {
        if (this.page >= totalPages - 1) return;
        this.page += 1;
        this.render();
      }, 16);
    }
  }

  private renderFooter(panel: Node): void {
    // 控件 05：我的名次
    const bar = createNode('MyRank', 666, 70, panel, 0, -370);
    drawBox(bar, 666, 70, '#3B2A14', 14, '#FACC15', 2, 240);
    const scores = this.store.getRankScores();
    const myScoreText = this.formatScore(scores[this.board]);
    const rankText = this.my ? `第 ${this.my.rank} 名` : `未上榜（前 ${RANK_TOP_LIMIT} 名可见）`;
    createLabel(`我的名次：${rankText}`, 20, '#FEF08A', bar, -120, 0, 380, Label.HorizontalAlign.LEFT, '#1C100B', 2, true);
    createLabel(myScoreText, 20, '#86EFAC', bar, 230, 0, 180, Label.HorizontalAlign.RIGHT);

    // 控件 06：刷新
    createButton('刷新榜单', 220, 56, '#15803D', '#FEF08A', panel, -150, -460, () => {
      const now = Date.now();
      if (now < this.refreshLockedUntil) {
        this.opts.onToast('刷新太频繁，请稍后再试');
        return;
      }
      this.refreshLockedUntil = now + RANK_REFRESH_COOLDOWN_MS;
      void this.load(true);
    }, 20);

    // 控件 07：云存档
    let cloudLockedUntil = 0;
    createButton('云存档', 220, 56, '#1D4ED8', '#FEF08A', panel, 150, -460, () => {
      const now = Date.now();
      if (now < cloudLockedUntil) return;
      cloudLockedUntil = now + 300;
      new CloudSyncPopup(this.opts.modalLayer, {
        store: this.store,
        provider: this.opts.provider,
        modalQueue: this.opts.modalQueue,
        onToast: this.opts.onToast,
        onChanged: this.opts.onChanged,
      });
    }, 20);
  }
}
