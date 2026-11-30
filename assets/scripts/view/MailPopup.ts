import { Label, Node, Vec3 } from 'cc';
import { ITEM_CONFIG_MAP } from '../core/configs/ItemConfigs.ts';
import { hasAttachments, MAIL_TYPE_LABELS } from '../core/meta/MailSystem.ts';
import type { MailItem } from '../core/types.ts';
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
  formatNum,
} from './UIKit';

export interface MailPopupOptions {
  store: PlayerStore;
  onToast: (msg: string) => void;
  onChanged?: () => void;
}

function formatAttachmentsText(attachments: Record<string, number>): string {
  return Object.entries(attachments ?? {})
    .filter(([, v]) => v > 0)
    .map(([id, cnt]) => {
      const cfg = ITEM_CONFIG_MAP[id];
      return `${cfg?.name ?? id} ×${formatNum(cnt)}`;
    })
    .join('   ');
}

/**
 * 《收件箱邮件》弹窗（M4-4.5）：
 * - 列表视图：4 封/页 + 翻页 + 一键已读 / 一键领取 / 清理已领
 * - 详情视图：阅读正文、查看附件、单领附件、删除单封
 */
export class MailPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: MailPopupOptions;
  private selectedMailId: string | null = null;
  private page = 0;

  constructor(parent: Node, opts: MailPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    this.root = createNode('MailPopup', 750, 1334, parent, 0, 0);
    const summary = this.store.getMailSummary();
    if (summary.autoConvertedExpiredCount > 0) {
      this.opts.onToast(`有 ${summary.autoConvertedExpiredCount} 封过期邮件附件已自动转入背包`);
      this.opts.onChanged?.();
    }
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

    createLabel('主 城 邮 局', 28, '#FEF08A', panel, 0, 496, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 496, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.close();
    }, 22);

    const summary = this.store.getMailSummary();

    if (this.selectedMailId) {
      const mail = summary.items.find((x) => x.mailId === this.selectedMailId);
      if (mail) {
        this.renderDetail(panel, mail);
        return;
      }
      this.selectedMailId = null;
    }

    this.renderList(panel, summary);
  }

  private renderList(panel: Node, summary: ReturnType<PlayerStore['getMailSummary']>): void {
    createLabel(
      `共 ${summary.items.length}/100 封 · 未读 ${summary.unreadCount} · 待领附件 ${summary.claimableCount}（邮件保留 30 天，到期附件自动转背包）`,
      14,
      '#FDE68A',
      panel,
      0,
      436,
      660,
      Label.HorizontalAlign.CENTER,
    );

    if (summary.items.length === 0) {
      createLabel('收件箱空空如也 ~', 22, '#94A3B8', panel, 0, 40, 400, Label.HorizontalAlign.CENTER);
    } else {
      const pageSize = 4;
      const totalPages = Math.ceil(summary.items.length / pageSize);
      this.page = Math.max(0, Math.min(totalPages - 1, this.page));
      const slice = summary.items.slice(this.page * pageSize, (this.page + 1) * pageSize);
      const now = Date.now();

      slice.forEach((m, idx) => {
        const cy = 296 - idx * 172;
        const canClaim = !m.claimed && hasAttachments(m);
        const remainDays = Math.max(1, Math.ceil((m.expireAt - now) / 86400_000));
        const card = createNode(`Mail_${m.mailId}`, 666, 154, panel, 0, cy);
        card.addComponent(ButtonFX);
        drawBox(
          card,
          666,
          154,
          m.read && m.claimed ? '#1E1B18' : '#2F1E16',
          16,
          canClaim ? '#4ADE80' : !m.read ? '#FACC15' : '#8C5B35',
          canClaim || !m.read ? 2.2 : 1.4,
          240,
        );

        const typeTag = MAIL_TYPE_LABELS[m.type] ?? '系统';
        createLabel(
          `【${typeTag}】${m.title}`,
          19,
          m.read ? '#CBD5E1' : '#FEF08A',
          card,
          -60,
          44,
          500,
          Label.HorizontalAlign.LEFT,
          '#1C100B',
          2,
          !m.read,
        );
        createLabel(
          `发件人：${m.sender}  ·  有效期剩 ${remainDays} 天`,
          14,
          '#94A3B8',
          card,
          -60,
          12,
          500,
          Label.HorizontalAlign.LEFT,
        );
        const attTxt = hasAttachments(m) ? formatAttachmentsText(m.attachments) : '纯文本邮件（无附件）';
        createLabel(
          attTxt,
          14,
          canClaim ? '#86EFAC' : '#64748B',
          card,
          -60,
          -28,
          500,
          Label.HorizontalAlign.LEFT,
        );

        createLabel(
          canClaim ? '待领 >' : m.read ? '已读 >' : '未读 >',
          16,
          canClaim ? '#4ADE80' : !m.read ? '#FACC15' : '#94A3B8',
          card,
          256,
          0,
          110,
          Label.HorizontalAlign.RIGHT,
        );

        if (!m.read || canClaim) {
          const dot = createNode('Dot', 16, 16, card, 314, 58);
          drawBox(dot, 16, 16, '#EF4444', 8, '#FEF08A', 1.2);
        }

        bindThrottleClick(card, () => {
          AudioManager.inst.playSfx('sfx_click', 0.65);
          this.store.readMail(m.mailId);
          this.selectedMailId = m.mailId;
          this.opts.onChanged?.();
          this.render();
        });
      });

      if (totalPages > 1) {
        createButton('◀', 76, 38, this.page > 0 ? '#593320' : '#334155', '#FEF08A', panel, -90, -396, () => {
          if (this.page <= 0) return;
          this.page -= 1;
          this.render();
        }, 16);
        createLabel(`${this.page + 1} / ${totalPages}`, 16, '#FDE68A', panel, 0, -396, 80, Label.HorizontalAlign.CENTER);
        createButton('▶', 76, 38, this.page < totalPages - 1 ? '#593320' : '#334155', '#FEF08A', panel, 90, -396, () => {
          if (this.page >= totalPages - 1) return;
          this.page += 1;
          this.render();
        }, 16);
      }
    }

    // 底部 3 大操作按钮：一键已读 / 一键领取 / 清理已领
    createButton(
      '一键已读',
      188,
      50,
      summary.unreadCount > 0 ? '#0284C7' : '#475569',
      '#FEF08A',
      panel,
      -224,
      -474,
      () => {
        const r = this.store.markAllMailsRead();
        this.opts.onToast(r.message);
        if (r.ok) {
          AudioManager.inst.playSfx('sfx_click', 0.7);
          this.opts.onChanged?.();
          this.render();
        }
      },
      16,
    );

    createButton(
      summary.claimableCount > 0 ? `一键领取 (${summary.claimableCount})` : '一键领取',
      210,
      54,
      summary.claimableCount > 0 ? '#15803D' : '#475569',
      '#FEF08A',
      panel,
      0,
      -474,
      () => {
        const r = this.store.claimAllMails();
        this.opts.onToast(r.message);
        if (r.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.9);
          ConfettiLayer.burst(this.root, new Vec3(0, -474, 0), 24);
          this.opts.onChanged?.();
          this.render();
        }
      },
      17,
    );

    createButton(
      '清理已领',
      188,
      50,
      '#593320',
      '#FDE68A',
      panel,
      224,
      -474,
      () => {
        const r = this.store.clearReadClaimedMails();
        this.opts.onToast(r.message);
        if (r.ok) {
          AudioManager.inst.playSfx('sfx_click', 0.7);
          this.opts.onChanged?.();
          this.render();
        }
      },
      16,
    );
  }

  private renderDetail(panel: Node, m: MailItem): void {
    createButton('← 返回列表', 150, 42, '#593320', '#FEF08A', panel, -252, 434, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.selectedMailId = null;
      this.render();
    }, 15);

    const bodyBox = createNode('DetailBody', 660, 720, panel, 0, 24);
    drawBox(bodyBox, 660, 720, '#1B110C', 16, '#8C5B35', 1.6, 240);

    createLabel(
      `【${MAIL_TYPE_LABELS[m.type] ?? '系统'}】${m.title}`,
      23,
      '#FEF08A',
      bodyBox,
      0,
      308,
      610,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2.5,
      true,
    );
    createLabel(`发件人：${m.sender}`, 15, '#94A3B8', bodyBox, 0, 266, 610, Label.HorizontalAlign.LEFT);
    createLabel(m.content, 18, '#F8FAFC', bodyBox, 0, 130, 610, Label.HorizontalAlign.LEFT);

    const attBox = createNode('AttBox', 610, 180, bodyBox, 0, -160);
    drawBox(attBox, 610, 180, '#2F1E16', 14, '#B88B5A', 1.4, 240);
    createLabel('邮件附件奖励：', 17, '#FDE68A', attBox, 0, 56, 570, Label.HorizontalAlign.LEFT);
    const hasAtt = hasAttachments(m);
    createLabel(
      hasAtt ? formatAttachmentsText(m.attachments) : '（本邮件无附件）',
      18,
      hasAtt ? '#86EFAC' : '#94A3B8',
      attBox,
      0,
      -8,
      570,
      Label.HorizontalAlign.LEFT,
    );

    const canClaim = !m.claimed && hasAtt;
    createButton(
      canClaim ? '领取附件' : '已领取',
      220,
      54,
      canClaim ? '#15803D' : '#475569',
      '#FEF08A',
      panel,
      -130,
      -448,
      () => {
        if (!canClaim) return;
        const r = this.store.claimMail(m.mailId);
        this.opts.onToast(r.message);
        if (r.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.9);
          ConfettiLayer.burst(this.root, new Vec3(-130, -448, 0), 20);
          this.opts.onChanged?.();
          this.render();
        }
      },
      18,
    );

    createButton(
      '删除邮件',
      200,
      54,
      canClaim ? '#475569' : '#7F1D1D',
      '#FCA5A5',
      panel,
      130,
      -448,
      () => {
        const r = this.store.deleteMail(m.mailId);
        this.opts.onToast(r.message);
        if (r.ok) {
          AudioManager.inst.playSfx('sfx_click', 0.7);
          this.selectedMailId = null;
          this.opts.onChanged?.();
          this.render();
        }
      },
      18,
    );
  }
}
