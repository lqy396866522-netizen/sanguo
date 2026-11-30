import type { ResourceManager } from '../ResourceManager.ts';
import type { MailItem, MailSaveData, MailSummary, MailType, PlayerSaveData } from '../types.ts';
import { TimeService } from '../TimeService.ts';

export const MAIL_EXPIRE_MS = 30 * 86400_000;
export const MAIL_MAX_COUNT = 100;

export const MAIL_TYPE_LABELS: Record<MailType, string> = {
  system: '系统',
  rank: '排行',
  activity: '活动',
  compensate: '补偿',
};

export function createWelcomeMail(nowMs: number = TimeService.now()): MailItem {
  return {
    mailId: 'sys_welcome_v1',
    type: 'system',
    title: '主公启程 · 开服欢迎礼',
    content: '欢迎主公进驻主城！随信奉上启程军资，祝主公招贤纳士、早日扫平群魔！',
    sender: '主城内政官',
    attachments: { gem: 100, recruit_token: 1, coin: 2000 },
    createdAt: nowMs,
    expireAt: nowMs + MAIL_EXPIRE_MS,
    read: false,
    claimed: false,
  };
}

export function createInitialMailSave(nowMs: number = TimeService.now()): MailSaveData {
  return {
    items: [createWelcomeMail(nowMs)],
    deliveredIds: ['sys_welcome_v1'],
    ackedGlobalIds: ['sys_welcome_v1'],
  };
}

/** 将附件分发到 ResourceManager 与 save.bag（chest_* 进入背包，其余进入资源） */
export function grantMailAttachments(
  save: PlayerSaveData,
  resources: ResourceManager,
  attachments: Record<string, number>,
  sourceTag: string,
): void {
  const directRes: Record<string, number> = {};
  for (const [id, rawCount] of Object.entries(attachments ?? {})) {
    const qty = Math.max(0, Math.floor(rawCount));
    if (qty <= 0) continue;
    if (id.startsWith('chest_')) {
      if (!save.bag) save.bag = {};
      save.bag[id] = (save.bag[id] ?? 0) + qty;
    } else {
      directRes[id] = (directRes[id] ?? 0) + qty;
    }
  }
  if (Object.keys(directRes).length > 0) {
    resources.add(directRes, sourceTag, true);
  }
}

export function hasAttachments(mail: MailItem): boolean {
  return Object.values(mail.attachments ?? {}).some((v) => v > 0);
}

/** 清理过期邮件：若有未领附件则自动转入资源/背包 */
export function sweepExpiredMails(
  save: PlayerSaveData,
  resources: ResourceManager,
  nowMs: number = TimeService.now(),
): number {
  if (!save.mails) save.mails = createInitialMailSave(nowMs);
  const alive: MailItem[] = [];
  let convertedCount = 0;

  for (const m of save.mails.items) {
    if (m.expireAt <= nowMs) {
      if (!m.claimed && hasAttachments(m)) {
        grantMailAttachments(save, resources, m.attachments, `mail_expired_${m.mailId}`);
        convertedCount += 1;
      }
    } else {
      alive.push(m);
    }
  }

  save.mails.items = alive;
  return convertedCount;
}

/** 幂等下发单封邮件，超上限 100 封时自动淘汰最早邮件（有未领附件先转背包） */
export function deliverMailToSave(
  save: PlayerSaveData,
  resources: ResourceManager,
  input: Omit<MailItem, 'read' | 'claimed'> & { read?: boolean; claimed?: boolean },
  nowMs: number = TimeService.now(),
): boolean {
  if (!save.mails) save.mails = createInitialMailSave(nowMs);
  if (save.mails.deliveredIds.includes(input.mailId)) {
    return false;
  }

  const mail: MailItem = {
    ...input,
    createdAt: input.createdAt || nowMs,
    expireAt: input.expireAt || (input.createdAt || nowMs) + MAIL_EXPIRE_MS,
    read: Boolean(input.read),
    claimed: hasAttachments({ ...input, read: false, claimed: false }) ? Boolean(input.claimed) : true,
  };

  save.mails.deliveredIds.push(mail.mailId);
  if (save.mails.deliveredIds.length > 500) {
    save.mails.deliveredIds = save.mails.deliveredIds.slice(-500);
  }
  save.mails.items.unshift(mail);

  while (save.mails.items.length > MAIL_MAX_COUNT) {
    // 优先移除最早的已读且已领邮件
    let removeIdx = -1;
    for (let i = save.mails.items.length - 1; i >= 0; i--) {
      const x = save.mails.items[i];
      if (x.read && x.claimed) {
        removeIdx = i;
        break;
      }
    }
    if (removeIdx < 0) removeIdx = save.mails.items.length - 1;
    const [removed] = save.mails.items.splice(removeIdx, 1);
    if (removed && !removed.claimed && hasAttachments(removed)) {
      grantMailAttachments(save, resources, removed.attachments, `mail_overflow_${removed.mailId}`);
    }
  }

  return true;
}

export function buildMailSummary(save: PlayerSaveData, convertedCount: number = 0): MailSummary {
  const items = [...(save.mails?.items ?? [])].sort((a, b) => {
    const aUnclaimed = !a.claimed && hasAttachments(a) ? 1 : 0;
    const bUnclaimed = !b.claimed && hasAttachments(b) ? 1 : 0;
    if (aUnclaimed !== bUnclaimed) return bUnclaimed - aUnclaimed;
    return b.createdAt - a.createdAt;
  });

  let unreadCount = 0;
  let claimableCount = 0;
  for (const m of items) {
    if (!m.read) unreadCount += 1;
    if (!m.claimed && hasAttachments(m)) claimableCount += 1;
  }

  return {
    items,
    unreadCount,
    claimableCount,
    redDotCount: unreadCount + claimableCount,
    autoConvertedExpiredCount: convertedCount,
  };
}
