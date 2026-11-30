import assert from 'node:assert/strict';
import test from 'node:test';
import { MAIL_EXPIRE_MS } from '../assets/scripts/core/meta/MailSystem.ts';
import { createP0RedDotSystem } from '../assets/scripts/core/RedDotRegistry.ts';
import { TimeService } from '../assets/scripts/core/TimeService.ts';
import { PlayerStore } from '../assets/scripts/data/PlayerStore.ts';

class MemoryRepo {
  constructor() {
    this.data = null;
  }
  load() {
    return this.data ? JSON.parse(JSON.stringify(this.data)) : null;
  }
  save(d) {
    this.data = JSON.parse(JSON.stringify(d));
  }
  clear() {
    this.data = null;
  }
}

test('M4-4.5 T-01: 初始欢迎礼、幂等发件去重、单领/一键已读/一键领取/清理', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);

  const s0 = store.getMailSummary();
  assert.equal(s0.items.length, 1);
  assert.equal(s0.items[0].mailId, 'sys_welcome_v1');

  const now = TimeService.now();
  // 下发一封排行结算邮件
  const ok1 = store.deliverMail({
    mailId: 'rank_power_w1_u1',
    type: 'rank',
    title: '战力榜周结算第1名',
    content: '恭喜主公拔得头筹！',
    sender: '榜单结算官',
    attachments: { gem: 300, chest_coin_small: 2 },
    createdAt: now,
    expireAt: now + MAIL_EXPIRE_MS,
  }, now);
  assert.equal(ok1, true);

  // 同 mailId 幂等拦截
  const dup = store.deliverMail({
    mailId: 'rank_power_w1_u1',
    type: 'rank',
    title: '重复',
    content: '重复',
    sender: '榜单结算官',
    attachments: { gem: 300 },
    createdAt: now,
    expireAt: now + MAIL_EXPIRE_MS,
  }, now);
  assert.equal(dup, false);

  // 未领附件前禁止删除
  assert.equal(store.deleteMail('rank_power_w1_u1').ok, false);

  const gem0 = store.resources.get('gem');
  const claimAll = store.claimAllMails();
  assert.equal(claimAll.ok, true);
  assert.equal(claimAll.count, 2);
  assert.equal(store.resources.get('gem'), gem0 + 400); // 100 + 300
  assert.equal(store.data.bag.chest_coin_small, 2);

  // 清理已读已领邮件
  const clr = store.clearReadClaimedMails();
  assert.equal(clr.ok, true);
  assert.equal(clr.count, 2);
  assert.equal(store.getMailSummary().items.length, 0);
});

test('M4-4.5 T-02: 30天到期邮件未领附件自动转背包与资源', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const t0 = TimeService.now();

  store.deliverMail({
    mailId: 'act_expired_1',
    type: 'activity',
    title: '活动未领补发',
    content: '活动已结束',
    sender: '活动官',
    attachments: { gem: 88, chest_food_small: 3 },
    createdAt: t0,
    expireAt: t0 + MAIL_EXPIRE_MS,
  }, t0);

  const gemBefore = store.resources.get('gem');
  // 模拟快进 31 天
  const t31 = t0 + 31 * 86400_000;
  const summary = store.getMailSummary(t31);
  assert.equal(summary.autoConvertedExpiredCount, 2); // welcome + act_expired_1
  assert.equal(summary.items.length, 0);
  assert.equal(store.resources.get('gem'), gemBefore + 188);
  assert.equal(store.data.bag.chest_food_small, 3);
});

test('M4-4.5 T-03: IMailProvider 远端广播/个人增量拉取与 hall.mail 红点联动', async () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const { system, dispose } = createP0RedDotSystem(store);

  system.recalcAll();
  assert.equal(system.getCount('hall.mail'), 1);

  const now = TimeService.now();
  let ackedByServer = [];
  const mockProvider = {
    async fetchPendingMails(_uid, ackedIds) {
      assert.ok(ackedIds.includes('sys_welcome_v1'));
      return [
        {
          mailId: 'global_maint_1',
          type: 'compensate',
          title: '停服维护补偿',
          content: '感谢支持',
          sender: '系统',
          attachments: { gem: 200 },
          createdAt: now,
          expireAt: now + MAIL_EXPIRE_MS,
        },
      ];
    },
    async ackMailPulled(_uid, ids) {
      ackedByServer = ids;
    },
  };

  const added = await store.syncRemoteMails(mockProvider, now);
  assert.equal(added, 1);
  assert.deepEqual(ackedByServer, ['global_maint_1']);

  // 全部领取并已读后，红点归零
  store.claimAllMails();
  store.markAllMailsRead();
  system.recalcAll();
  assert.equal(system.getCount('hall.mail'), 0);

  dispose();
});
