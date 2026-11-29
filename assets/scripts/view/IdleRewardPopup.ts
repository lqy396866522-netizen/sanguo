import { Label, Node } from 'cc';
import { showRewardedVideo } from '../core/AdService.ts';
import type { PatrolEventConfig } from '../core/configs/IdleEventConfigs.ts';
import {
  FAST_IDLE_AD_DAILY_LIMIT,
  FAST_IDLE_GEM_COST,
  FAST_IDLE_GEM_DAILY_LIMIT,
  formatIdleDuration,
} from '../core/meta/IdleSystem.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ButtonFX } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import type { ModalQueue } from './ModalQueue';
import {
  bindThrottleClick,
  createButton,
  createLabel,
  createNode,
  DESIGN_H,
  DESIGN_W,
  destroyChildren,
  drawBox,
  formatNum,
} from './UIKit';

export interface IdlePopupCallbacks {
  onToast: (msg: string) => void;
  onChanged: () => void;
  onGoChallenge?: () => void;
}

/**
 * 巡城典故二选一事件弹窗（累积 ≥ 4h 领取挂机时 20% 概率触发）
 */
export function showPatrolEventPopup(
  modalLayer: Node,
  store: PlayerStore,
  eventCfg: PatrolEventConfig,
  onToast: (msg: string) => void,
  onDone: () => void,
): void {
  const mask = createNode('PatrolEventMask', DESIGN_W, DESIGN_H, modalLayer, 0, 0);
  drawBox(mask, DESIGN_W, DESIGN_H, '#000000', 0, undefined, 0, 195);

  const panel = createNode('PatrolPanel', 630, 620, mask, 0, 10);
  drawBox(panel, 630, 620, '#2B1B12', 20, '#F59E0B', 3, 252);

  createLabel(`巡城奇遇 · ${eventCfg.title}`, 32, '#FEF08A', panel, 0, 254, 560, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);

  const storyBox = createNode('StoryBox', 566, 156, panel, 0, 136);
  drawBox(storyBox, 566, 156, '#1E140E', 14, '#8C6239', 1.8);
  createLabel(eventCfg.story, 21, '#F8FAFC', storyBox, 0, 0, 526, Label.HorizontalAlign.LEFT);

  const body = createNode('PatrolBody', 580, 320, panel, 0, -110);

  const renderResult = (outcomeText: string, rewardText: string) => {
    destroyChildren(body);
    const resBox = createNode('OutcomeBox', 566, 176, body, 0, 40);
    drawBox(resBox, 566, 176, '#3B2518', 14, '#86EFAC', 2);
    createLabel(outcomeText, 21, '#FEF08A', resBox, 0, 36, 520, Label.HorizontalAlign.LEFT);
    createLabel(`获得奖励：${rewardText}`, 22, '#4ADE80', resBox, 0, -34, 520, Label.HorizontalAlign.LEFT, '#14291E', 2, true);

    createButton('收下离去', 260, 66, '#D97706', '#FFFFFF', body, 0, -104, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      if (mask.isValid) mask.destroy();
      onDone();
    }, 23);
  };

  eventCfg.choices.forEach((choice, idx) => {
    const canAfford = !choice.cost || store.resources.canAfford(choice.cost);
    const y = 78 - idx * 144;
    const card = createNode(`Choice_${idx}`, 566, 124, body, 0, y);
    card.addComponent(ButtonFX);
    drawBox(
      card,
      566,
      124,
      canAfford ? (idx === 0 ? '#451A03' : '#1E293B') : '#334155',
      14,
      canAfford ? (idx === 0 ? '#FACC15' : '#94A3B8') : '#64748B',
      2,
    );

    const tag = idx === 0 ? '甲' : '乙';
    createLabel(
      `【${tag}】${choice.label}`,
      23,
      canAfford ? '#FEF08A' : '#94A3B8',
      card,
      -50,
      30,
      430,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2,
      true,
    );
    createLabel(
      choice.costText ? `${choice.costText}   →   ${choice.rewardText}` : `零消耗   →   ${choice.rewardText}`,
      18,
      canAfford ? '#86EFAC' : '#FCA5A5',
      card,
      -50,
      -18,
      430,
      Label.HorizontalAlign.LEFT,
    );

    const pill = createNode('PickPill', 112, 48, card, 206, 0);
    drawBox(pill, 112, 48, canAfford ? '#15803D' : '#546E7A', 10);
    createLabel(canAfford ? '选择' : '不足', 20, '#FFFFFF', pill, 0, 0, 100, Label.HorizontalAlign.CENTER);

    bindThrottleClick(card, () => {
      if (!canAfford) {
        onToast('当前资源不足，请选择另一保底方案');
        return;
      }
      const res = store.resolvePatrolEvent(eventCfg.id, idx as 0 | 1);
      if (res.ok) {
        AudioManager.inst.playSfx('sfx_coin', 0.9);
        renderResult(res.outcomeText ?? '巡城颇有收获！', choice.rewardText);
      } else {
        onToast(res.message);
      }
    });
  });
}

/**
 * 挂机收益弹窗（实时进度条 / 每小时效率 / 预计掉落 / 领取 / 快速挂机双轨道 / 提升途径）
 */
export function showIdleRewardPopup(
  modalLayer: Node,
  store: PlayerStore,
  modalQueue: ModalQueue,
  cb: IdlePopupCallbacks,
): void {
  const mask = createNode('IdleRewardMask', DESIGN_W, DESIGN_H, modalLayer, 0, 0);
  drawBox(mask, DESIGN_W, DESIGN_H, '#000000', 0, undefined, 0, 185);

  let closed = false;
  let timerId: ReturnType<typeof setInterval> | null = null;
  const close = () => {
    if (closed) return;
    closed = true;
    if (timerId) {
      clearInterval(timerId);
      timerId = null;
    }
    if (mask.isValid) mask.destroy();
    cb.onChanged();
  };
  mask.on(Node.EventType.TOUCH_END, close);

  const panel = createNode('IdlePanel', 640, 790, mask, 0, 10);
  drawBox(panel, 640, 790, '#2B1B12', 20, '#D4A36A', 3, 252);
  panel.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
    e.propagationStopped = true;
  });

  createLabel('挂机巡城收益', 32, '#FEF08A', panel, 0, 344, 480, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);

  const closeBtn = createNode('BtnClose', 50, 50, panel, 276, 344);
  closeBtn.addComponent(ButtonFX);
  drawBox(closeBtn, 50, 50, '#593320', 25, '#D4A36A', 2);
  createLabel('×', 30, '#FFFFFF', closeBtn, 0, 2, 46, Label.HorizontalAlign.CENTER, '#2B1408', 2.5, true);
  bindThrottleClick(closeBtn, () => {
    AudioManager.inst.playSfx('sfx_click', 0.7);
    close();
  });

  const body = createNode('IdleBody', 600, 680, panel, 0, -28);

  const renderBody = () => {
    if (!body.isValid || closed) return;
    destroyChildren(body);

    const pv = store.getIdlePreview();
    const idleData = store.data.idle ?? { lastClaimAt: store.data.lastIdleClaimMs, fastAdUsedToday: 0, fastGemUsedToday: 0 };

    // 1. 顶部宝箱与实时时长进度条
    const chestIcon = createNode('ChestIcon', 96, 96, body, -214, 276);
    void ArtAssetManager.inst.applyToNode(chestIcon, 'resources', 'art/hall/hall_idle_chest');

    const timeStr = `${formatIdleDuration(pv.safeMs)} / ${formatIdleDuration(pv.capMs)}`;
    createLabel(
      pv.isFull ? `已满仓 · ${timeStr}` : `累积巡城：${timeStr}`,
      23,
      pv.isFull ? '#FACC15' : '#FEF08A',
      body,
      56,
      298,
      400,
      Label.HorizontalAlign.LEFT,
      '#2B1408',
      2.5,
      true,
    );

    const track = createNode('ProgTrack', 400, 24, body, 56, 254);
    drawBox(track, 400, 24, '#1E140E', 12, '#8C6239', 1.5);
    const ratio = Math.min(1, pv.safeMs / Math.max(1, pv.capMs));
    if (ratio > 0) {
      const fw = Math.max(14, Math.round(396 * ratio));
      const fill = createNode('Fill', fw, 20, track, -198 + fw / 2, 0);
      drawBox(fill, fw, 20, pv.isFull ? '#F59E0B' : '#22C55E', 10);
    }

    // 2. 当前效率卡 + 【收益提升途径】按钮
    const rateCard = createNode('RateCard', 580, 108, body, 0, 152);
    drawBox(rateCard, 580, 108, '#3B2518', 14, '#8C6239', 1.8);
    createLabel(
      `当前主线挂机基准（最高第 ${Math.max(1, store.data.maxClearedStage)} 关）`,
      19,
      '#FDE68A',
      rateCard,
      -68,
      26,
      410,
      Label.HorizontalAlign.LEFT,
    );
    const rateLine = pv.tierTokenPerHour > 0
      ? `铜钱 ${formatNum(pv.coinPerHour)}/时   粮草 ${formatNum(pv.foodPerHour)}/时   将符 ${pv.tierTokenPerHour}/时`
      : `铜钱 ${formatNum(pv.coinPerHour)}/时   粮草 ${formatNum(pv.foodPerHour)}/时（第 2 章起掉将符）`;
    createLabel(rateLine, 18, '#86EFAC', rateCard, -68, -20, 410, Label.HorizontalAlign.LEFT);

    createButton('提升效率', 118, 50, '#0284C7', '#FFFFFF', rateCard, 212, 0, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      modalQueue.showRule({
        title: '挂机收益提升途径',
        content:
          `1. 推进更高主线关卡：每多通关 1 关，挂机铜钱与粮草速率永久提升；通关第 2 章（1-5 之后）解锁将符挂机产出！\n\n` +
          `2. 延长离线挂机上限：当前上限为 ${pv.capHours} 小时，后续解锁爵位、书院科技与 VIP 可进一步扩充至最高 12 小时。\n\n` +
          `3. 巡城奇遇彩蛋：单次累积满 4 小时领取挂机，有 20% 概率触发华夏典故二选一奇遇，额外赢取元宝/阵营魂/招贤令！`,
      });
    }, 18);

    // 3. 当前预计掉落卡
    const dropCard = createNode('DropCard', 580, 178, body, 0, -14);
    drawBox(dropCard, 580, 178, '#1E140E', 14, '#D4A36A', 1.8);
    createLabel('当前可领取收益预览', 21, '#FEF08A', dropCard, 0, 62, 540, Label.HorizontalAlign.CENTER, '#2B1408', 2, true);

    const previewItems = [
      { icon: 'icon_gold', name: '铜钱', val: formatNum(pv.coin) },
      { icon: 'icon_food', name: '粮草', val: formatNum(pv.food) },
      { icon: 'icon_tier_token', name: '将符', val: pv.tierToken > 0 ? `${pv.tierToken}` : '第2章解锁' },
    ];
    previewItems.forEach((it, idx) => {
      const ix = -175 + idx * 175;
      const cell = createNode(`Drop_${idx}`, 152, 82, dropCard, ix, -6);
      drawBox(cell, 152, 82, '#2B1B12', 10, '#593320', 1.2);
      const ic = createNode('Ic', 40, 40, cell, -44, 0);
      void ArtAssetManager.inst.applyToNode(ic, 'resources', `art/icons/${it.icon}`);
      createLabel(it.name, 16, '#CBD5E1', cell, 22, 16, 86, Label.HorizontalAlign.LEFT);
      createLabel(it.val, 18, '#4ADE80', cell, 22, -16, 86, Label.HorizontalAlign.LEFT, '#14291E', 2, true);
    });

    createLabel(
      pv.fullHours >= 1
        ? `已满 ${pv.fullHours} 小时：领取时每小时 25% 概率额外附赠随机门客魂`
        : '累积满 1 小时有概率掉落随机门客魂，满 4 小时概率触发巡城奇遇',
      16,
      '#94A3B8',
      dropCard,
      0,
      -68,
      550,
      Label.HorizontalAlign.CENTER,
    );

    // 4. 【领取收益】主按钮
    createButton(
      pv.canClaim ? `领取挂机收益（${pv.effectiveMinutes} 分钟）` : '挂机不足 1 分钟',
      460,
      68,
      pv.canClaim ? '#D97706' : '#546E7A',
      '#FFFFFF',
      body,
      0,
      -156,
      () => {
        if (!pv.canClaim) {
          cb.onToast('挂机不足 1 分钟，请稍后再来');
          return;
        }
        const res = store.claimIdleRewards();
        if (!res.ok) {
          cb.onToast(res.message ?? '领取失败');
          return;
        }
        AudioManager.inst.playSfx('sfx_coin', 0.9);
        const items = Object.entries(res.rewards ?? {}).map(([resourceId, amount]) => ({ resourceId, amount }));
        const triggeredEvent = res.patrolEvent ?? null;
        close();
        modalQueue.showSummary({
          title: `挂机收益已入账（${res.minutes} 分钟）`,
          items,
        });
        if (triggeredEvent) {
          showPatrolEventPopup(modalLayer, store, triggeredEvent, cb.onToast, () => cb.onChanged());
        }
      },
      23,
    );

    // 5. 【快速挂机】双轨道按钮（3次免费广告 -> 3次 60 元宝，绝不清空宝箱计时）
    const remainAd = Math.max(0, FAST_IDLE_AD_DAILY_LIMIT - idleData.fastAdUsedToday);
    const remainGem = Math.max(0, FAST_IDLE_GEM_DAILY_LIMIT - idleData.fastGemUsedToday);

    let fastLabel = '今日快速挂机已用完';
    let fastColor = '#546E7A';
    let fastMode: 'ad' | 'gem' | 'none' = 'none';

    if (remainAd > 0) {
      fastMode = 'ad';
      fastLabel = `快速挂机 2 小时 · 免费广告（剩 ${remainAd}/${FAST_IDLE_AD_DAILY_LIMIT}）`;
      fastColor = '#15803D';
    } else if (remainGem > 0) {
      fastMode = 'gem';
      fastLabel = `快速挂机 2 小时 · ${FAST_IDLE_GEM_COST} 元宝（剩 ${remainGem}/${FAST_IDLE_GEM_DAILY_LIMIT}）`;
      fastColor = '#B45309';
    }

    createButton(fastLabel, 460, 64, fastColor, '#FFFFFF', body, 0, -242, () => {
      if (fastMode === 'none') {
        cb.onToast('今日快速挂机次数已全部用完，明日 00:00 重置');
        return;
      }
      AudioManager.inst.playSfx('sfx_click', 0.75);
      if (fastMode === 'ad') {
        void showRewardedVideo('idle_fast').then((adRes) => {
          if (!adRes.completed) {
            cb.onToast(adRes.reason ?? '广告未播放完成，未消耗次数');
            return;
          }
          const fastRes = store.claimFastIdleByAd();
          if (fastRes.ok && fastRes.rewards) {
            AudioManager.inst.playSfx('sfx_coin', 0.9);
            modalQueue.showSummary({
              title: '快速挂机成功（2 小时收益）',
              items: Object.entries(fastRes.rewards).map(([resourceId, amount]) => ({ resourceId, amount })),
            });
            cb.onChanged();
            renderBody();
          } else {
            cb.onToast(fastRes.message);
          }
        });
      } else {
        const fastRes = store.claimFastIdleByGem();
        if (fastRes.ok && fastRes.rewards) {
          AudioManager.inst.playSfx('sfx_coin', 0.9);
          modalQueue.showSummary({
            title: '快速挂机成功（2 小时收益）',
            items: Object.entries(fastRes.rewards).map(([resourceId, amount]) => ({ resourceId, amount })),
          });
          cb.onChanged();
          renderBody();
        } else if (fastRes.missingId === 'gem') {
          modalQueue.showResourceShortage({
            resourceId: 'gem',
            currentAmount: fastRes.currentAmount ?? 0,
            requiredAmount: fastRes.requiredAmount ?? FAST_IDLE_GEM_COST,
            maxClearedStage: store.data.maxClearedStage,
            onRoute: () => cb.onToast('可通过主线首通、章节宝箱或引导任务获取元宝'),
          });
        } else {
          cb.onToast(fastRes.message);
        }
      }
    }, 20);

    createLabel(
      '快速挂机立即获得 2 小时收益，不影响当前挂机宝箱计时',
      16,
      '#CBD5E1',
      body,
      0,
      -298,
      540,
      Label.HorizontalAlign.CENTER,
    );
  };

  renderBody();
  timerId = setInterval(() => {
    if (closed || !mask.isValid) {
      if (timerId) clearInterval(timerId);
      return;
    }
    renderBody();
  }, 1000);
}
