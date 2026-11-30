import { Label, Node } from 'cc';
import type { CloudSaveSummary, CloudSyncResult } from '../core/types.ts';
import type { CloudProvider } from '../data/CloudService.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import type { ModalQueue } from './ModalQueue';
import { createButton, createLabel, createNode, destroyChildren, drawBox, formatNum } from './UIKit';

export interface CloudSyncPopupOptions {
  store: PlayerStore;
  provider: CloudProvider | null;
  modalQueue: ModalQueue;
  onToast: (msg: string) => void;
  onChanged?: () => void;
}

function fmtTime(ms: number): string {
  if (!ms) return '从未同步';
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getMonth() + 1}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

/**
 * 《云存档》弹窗（M4-4.10）：立即同步、本地/云端摘要对比、冲突决议（均需二次确认，绝不静默覆盖）
 */
export class CloudSyncPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: CloudSyncPopupOptions;
  private busy = false;
  private conflict: { local: CloudSaveSummary; remote: CloudSaveSummary } | null = null;
  private remoteSummary: CloudSaveSummary | null = null;
  private lockedUntil = 0;

  constructor(parent: Node, opts: CloudSyncPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    this.root = createNode('CloudSyncPopup', 750, 1334, parent, 0, 0);
    this.render();
  }

  close(): void {
    if (this.root.isValid) this.root.destroy();
  }

  private get available(): boolean {
    return Boolean(this.opts.provider && this.opts.provider.isAvailable());
  }

  private applyResult(res: CloudSyncResult): void {
    this.opts.onToast(res.message);
    if (res.remote) this.remoteSummary = res.remote;
    if (res.status === 'conflict' && res.local && res.remote) {
      this.conflict = { local: res.local, remote: res.remote };
    } else {
      this.conflict = null;
    }
    if (res.status === 'pulled' || res.status === 'pushed') this.opts.onChanged?.();
  }

  private async doSync(): Promise<void> {
    if (!this.opts.provider || this.busy) return;
    this.busy = true;
    this.render();
    const res = await this.store.syncCloud(this.opts.provider);
    this.busy = false;
    if (!this.root.isValid) return;
    this.applyResult(res);
    this.render();
  }

  private async doResolve(choice: 'local' | 'cloud'): Promise<void> {
    if (!this.opts.provider || this.busy) return;
    this.busy = true;
    this.render();
    const res = await this.store.resolveCloudConflict(this.opts.provider, choice);
    this.busy = false;
    if (!this.root.isValid) return;
    this.applyResult(res);
    this.render();
  }

  private summaryLine(s: CloudSaveSummary): string {
    return `战力 ${formatNum(s.power)} / 第 ${s.maxClearedStage} 关`;
  }

  private confirmOverwrite(choice: 'local' | 'cloud'): void {
    if (!this.conflict) return;
    const { local, remote } = this.conflict;
    let content: string;
    if (choice === 'local') {
      content = `将用本地存档覆盖云端（云端：${this.summaryLine(remote)}）`;
    } else {
      content = `将用云端存档覆盖本地（本地：${this.summaryLine(local)}）`;
      if (remote.power < local.power || remote.maxClearedStage < local.maxClearedStage) {
        content += '\n云端进度低于本地，覆盖后将回档！';
      }
    }
    this.opts.modalQueue.showConfirm({
      title: choice === 'local' ? '确认覆盖云端' : '确认覆盖本地',
      content,
      confirmText: '确认覆盖',
      cancelText: '取消',
      danger: true,
      onConfirm: () => {
        void this.doResolve(choice);
      },
    });
  }

  render(): void {
    if (!this.root.isValid) return;
    destroyChildren(this.root);

    const mask = createNode('Mask', 750, 1334, this.root, 0, 0);
    drawBox(mask, 750, 1334, '#000000', 0, undefined, 0, 185);
    mask.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    const panel = createNode('Panel', 706, 800, this.root, 0, 0);
    drawBox(panel, 706, 800, '#241610', 22, '#D4A36A', 2.5, 250);

    createLabel('云 存 档', 28, '#FEF08A', panel, 0, 356, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    // 控件 14：冲突态关闭 = 不覆盖任何一方
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 356, () => this.close(), 22);

    if (!this.available) {
      createLabel('云服务暂未开放', 24, '#94A3B8', panel, 0, 0, 400, Label.HorizontalAlign.CENTER);
      return;
    }

    const meta = this.store.data.cloud;
    const local = this.store.getLocalCloudSummary();

    // 控件 09
    this.renderCard(panel, '本地存档', -160, 200, [
      `昵称：${local.name}`,
      this.summaryLine(local),
      `最近同步：${fmtTime(meta?.lastSyncAt ?? 0)}`,
      meta?.pendingPush ? '状态：有改动待上传' : '状态：无待上传改动',
    ]);

    // 控件 10
    const remote = this.conflict?.remote ?? this.remoteSummary;
    this.renderCard(
      panel,
      '云端存档',
      160,
      200,
      remote
        ? [`昵称：${remote.name}`, this.summaryLine(remote), `云端保存：${fmtTime(remote.savedAt)}`]
        : ['点击【立即同步】查看云端存档'],
    );

    if (this.conflict) {
      createLabel(
        '⚠ 本地与云端都有新改动，请选择保留哪一份（覆盖前会再次确认）',
        16,
        '#F87171',
        panel,
        0,
        40,
        640,
        Label.HorizontalAlign.CENTER,
      );
      // 控件 12 / 13
      createButton('使用本地覆盖云端', 300, 60, '#B45309', '#FEF08A', panel, -170, -50, () => {
        this.confirmOverwrite('local');
      }, 19);
      createButton('使用云端覆盖本地', 300, 60, '#9F1239', '#FEF08A', panel, 170, -50, () => {
        this.confirmOverwrite('cloud');
      }, 19);
    }

    // 控件 11
    createButton(this.busy ? '同步中…' : '立即同步', 300, 64, this.busy ? '#475569' : '#15803D', '#FEF08A', panel, 0, this.conflict ? -170 : -60, () => {
      const now = Date.now();
      if (this.busy || now < this.lockedUntil) return;
      this.lockedUntil = now + 300;
      void this.doSync();
    }, 22);

    createLabel(
      '云端同步失败不会影响游戏，将在下次进入或切后台时自动重试',
      14,
      '#94A3B8',
      panel,
      0,
      -330,
      640,
      Label.HorizontalAlign.CENTER,
    );
  }

  private renderCard(panel: Node, title: string, x: number, y: number, lines: string[]): void {
    const card = createNode(`Card_${title}`, 320, 220, panel, x, y);
    drawBox(card, 320, 220, '#2F1E16', 16, '#8C5B35', 1.6, 240);
    createLabel(title, 22, '#FEF08A', card, 0, 82, 300, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
    lines.forEach((l, i) => {
      createLabel(l, 16, '#E2E8F0', card, 0, 36 - i * 36, 300, Label.HorizontalAlign.CENTER);
    });
  }
}
