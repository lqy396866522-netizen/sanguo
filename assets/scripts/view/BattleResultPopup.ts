import { Label, Node, Vec3 } from 'cc';
import { AD_DAILY_LIMITS, shareBattleVictory, showRewardedVideo } from '../core/AdService.ts';
import {
  type DefeatDiagnosisItem,
  type DiagnosisRoute,
  getStarMissReason,
} from '../core/battle/BattleDiagnosis.ts';
import type { BattleWorld } from '../core/battle/BattleWorld.ts';
import { STAGE_CONFIGS } from '../core/configs/StageConfigs.ts';
import type { DpsEntry } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ConfettiLayer } from '../fx';
import { AudioManager } from './AudioManager';
import {
  bindThrottleClick,
  createButton,
  createLabel,
  createNode,
  DESIGN_H,
  DESIGN_W,
  drawBox,
  formatNum,
  showToast,
} from './UIKit';

export interface BattleEndRewardData {
  gold: number;
  expPill: number;
  stone: number;
  gem: number;
  firstClear: boolean;
  diminished?: boolean;
}

export interface VictoryPopupCallbacks {
  onReturnHall: () => void;
  onReplay: () => void;
  onNextStage: (nextStageId: number) => void;
}

export interface DefeatPopupCallbacks {
  onReturnHall: () => void;
  onReplay: () => void;
  onRoute: (route: DiagnosisRoute) => void;
}

/**
 * 1. 广告复活拦截弹窗（10 秒倒计时，每局限 1 次）
 * 仅在 Boss 关或波次 ≥ 5 城墙归零时于失败页之前弹出
 */
export function showReviveInterceptPopup(
  modalLayer: Node,
  stageName: string,
  waveNo: number,
  totalWaves: number,
  onReviveSuccess: () => void,
  onGiveUp: () => void,
): void {
  modalLayer.removeAllChildren();
  const mask = createNode('ReviveMask', DESIGN_W, DESIGN_H, modalLayer, 0, 0);
  drawBox(mask, DESIGN_W, DESIGN_H, '#020617', 0, undefined, 0, 215);

  const box = createNode('ReviveBox', 610, 480, mask, 0, 20);
  drawBox(box, 610, 480, '#2B1B12', 20, '#F59E0B', 3, 252);

  createLabel('城墙危急 · 紧急增援！', 34, '#FEF08A', box, 0, 180, 540, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);
  createLabel(
    `${stageName} · 第 ${waveNo}/${totalWaves} 波`,
    20,
    '#CBD5E1',
    box,
    0,
    130,
    520,
    Label.HorizontalAlign.CENTER,
  );

  let remainSec = 10;
  let paused = false;
  let finished = false;

  const lblCountdown = createLabel('10s', 48, '#FACC15', box, 0, 56, 200, Label.HorizontalAlign.CENTER, '#2B1408', 4, true);
  createLabel(
    '观看激励视频立即复活：\n城墙恢复 30% 血量 + 全场敌人击退并眩晕 2 秒',
    21,
    '#86EFAC',
    box,
    0,
    -24,
    540,
    Label.HorizontalAlign.CENTER,
  );
  createLabel(
    '注：每局限复活 1 次，使用复活后本局最高评为 2 星',
    17,
    '#FDE68A',
    box,
    0,
    -84,
    540,
    Label.HorizontalAlign.CENTER,
  );

  const timerId = setInterval(() => {
    if (finished || !mask.isValid) {
      clearInterval(timerId);
      return;
    }
    if (paused) return;
    remainSec -= 1;
    if (lblCountdown.isValid) lblCountdown.string = `${Math.max(0, remainSec)}s`;
    if (remainSec <= 0) {
      finished = true;
      clearInterval(timerId);
      modalLayer.removeAllChildren();
      onGiveUp();
    }
  }, 1000);

  const stopAndClean = () => {
    finished = true;
    clearInterval(timerId);
  };

  createButton('看广告复活', 248, 70, '#D97706', '#FFFFFF', box, -134, -168, () => {
    if (finished || paused) return;
    paused = true;
    AudioManager.inst.playSfx('sfx_click', 0.75);
    void showRewardedVideo('battle_revive').then((adRes) => {
      if (!mask.isValid || finished) return;
      if (adRes.completed) {
        stopAndClean();
        AudioManager.inst.playSfx('sfx_levelup', 0.9);
        modalLayer.removeAllChildren();
        onReviveSuccess();
      } else {
        showToast(modalLayer, adRes.reason ?? '广告未播放完成，未消耗次数');
        // 暂停倒计时 3 秒供玩家重试或放弃
        setTimeout(() => {
          if (!finished && mask.isValid) paused = false;
        }, 3000);
      }
    });
  }, 24);

  createButton('放弃挑战', 208, 70, '#475569', '#E2E8F0', box, 152, -168, () => {
    if (finished) return;
    stopAndClean();
    AudioManager.inst.playSfx('sfx_click', 0.7);
    modalLayer.removeAllChildren();
    onGiveUp();
  }, 22);
}

/** 内部：本局详细战报弹层（点击【战报】展示全队输出柱状图） */
function showDpsReportOverlay(parent: Node, dpsList: DpsEntry[], killCount: number, elapsedSec: number): void {
  const overlay = createNode('DpsReportMask', DESIGN_W, DESIGN_H, parent, 0, 0);
  drawBox(overlay, DESIGN_W, DESIGN_H, '#000000', 0, undefined, 0, 185);
  overlay.on(Node.EventType.TOUCH_END, () => overlay.destroy());

  const panel = createNode('DpsPanel', 620, 560, overlay, 0, 10);
  drawBox(panel, 620, 560, '#1E1410', 18, '#D4A36A', 2.5, 252);
  panel.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
    e.propagationStopped = true;
  });

  createLabel('本局详细战报', 30, '#FEF08A', panel, 0, 230, 520, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);
  createLabel(
    `总击杀：${killCount}   战斗耗时：${Math.max(1, Math.round(elapsedSec))} 秒`,
    19,
    '#CBD5E1',
    panel,
    0,
    186,
    520,
    Label.HorizontalAlign.CENTER,
  );

  dpsList.slice(0, 5).forEach((entry, idx) => {
    const y = 112 - idx * 68;
    const row = createNode(`DpsRow_${idx}`, 560, 56, panel, 0, y);
    drawBox(row, 560, 56, '#2B1B12', 10, idx === 0 ? '#F59E0B' : '#593320', 1.5);

    createLabel(
      `${idx === 0 ? '👑 ' : `${idx + 1}. `}${entry.name} Lv.${entry.level}`,
      20,
      idx === 0 ? '#FEF08A' : '#FFFFFF',
      row,
      -120,
      10,
      280,
      Label.HorizontalAlign.LEFT,
    );
    createLabel(
      `${formatNum(entry.damage)} (${(entry.share * 100).toFixed(1)}%)`,
      19,
      '#86EFAC',
      row,
      150,
      10,
      220,
      Label.HorizontalAlign.RIGHT,
    );

    const track = createNode('Track', 520, 10, row, 0, -14);
    drawBox(track, 520, 10, '#111827', 5);
    const fw = Math.max(8, Math.round(520 * Math.min(1, entry.share)));
    const fill = createNode('Fill', fw, 10, track, -260 + fw / 2, 0);
    drawBox(fill, fw, 10, idx === 0 ? '#F59E0B' : '#38BDF8', 5);
  });

  createButton('关闭战报', 240, 58, '#593320', '#FEF08A', panel, 0, -228, () => {
    AudioManager.inst.playSfx('sfx_click', 0.7);
    overlay.destroy();
  }, 22);
}

/**
 * 2. 胜利结算页（1~3 星评价 / 首通与常规掉落区分 / 双倍领取 / 战报 / 三星分享 / 下一关）
 */
export function showVictoryResultPopup(
  modalLayer: Node,
  store: PlayerStore,
  world: BattleWorld,
  stars: 1 | 2 | 3,
  reward: BattleEndRewardData,
  cb: VictoryPopupCallbacks,
): void {
  modalLayer.removeAllChildren();
  const mask = createNode('VictoryMask', DESIGN_W, DESIGN_H, modalLayer, 0, 0);
  drawBox(mask, DESIGN_W, DESIGN_H, '#020617', 0, undefined, 0, 220);

  const box = createNode('VictoryBox', 640, 860, mask, 0, 10);
  drawBox(box, 640, 860, '#2B1B12', 22, '#F59E0B', 3, 252);

  createLabel('守城大捷！', 42, '#FEF08A', box, 0, 376, 520, Label.HorizontalAlign.CENTER, '#451A03', 4, true);
  createLabel(
    `${world.stage.name}  ·  通关波次 ${world.totalWaves}/${world.totalWaves}`,
    20,
    '#CBD5E1',
    box,
    0,
    326,
    560,
    Label.HorizontalAlign.CENTER,
  );

  // 1~3 星展示区
  const starStr = `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}`;
  createLabel(starStr, 56, '#FACC15', box, 0, 266, 360, Label.HorizontalAlign.CENTER, '#451A03', 4, true);
  const wallHpRatio = world.wallHp / Math.max(1, world.wallMaxHp);
  createLabel(
    getStarMissReason(stars, wallHpRatio, world.revived),
    17,
    stars === 3 ? '#86EFAC' : '#FDE68A',
    box,
    0,
    214,
    580,
    Label.HorizontalAlign.CENTER,
  );

  // 战利品分区卡（清晰区分首通奖励与常规掉落）
  const dropCard = createNode('DropCard', 580, 174, box, 0, 102);
  drawBox(dropCard, 580, 174, '#1E140E', 14, '#8C6239', 1.8);

  if (reward.firstClear && reward.gem > 0) {
    createLabel(
      `【首通奖励（不参与双倍）】  元宝 +${reward.gem}`,
      21,
      '#FACC15',
      dropCard,
      0,
      54,
      540,
      Label.HorizontalAlign.LEFT,
      '#2B1408',
      2,
      true,
    );
  } else {
    createLabel(
      reward.diminished ? '【重复挑战掉落（今日超 20 次已衰减）】' : '【常规通关掉落】',
      20,
      reward.diminished ? '#FCA5A5' : '#94A3B8',
      dropCard,
      0,
      54,
      540,
      Label.HorizontalAlign.LEFT,
    );
  }

  const regularParts = [
    `铜钱 +${formatNum(reward.gold)}`,
    `粮草 +${reward.expPill}`,
    reward.stone > 0 ? `将符 +${reward.stone}` : '',
  ].filter(Boolean);
  createLabel(
    `常规掉落：${regularParts.join('    ')}`,
    22,
    '#4ADE80',
    dropCard,
    0,
    6,
    540,
    Label.HorizontalAlign.LEFT,
    '#14291E',
    2,
    true,
  );
  createLabel(
    '基础 1 倍奖励已安全入账存档，防止意外掉线丢单',
    16,
    '#94A3B8',
    dropCard,
    0,
    -48,
    540,
    Label.HorizontalAlign.LEFT,
  );

  // MVP + 战报按钮
  const dpsList = world.getDpsLeaderboard();
  const mvp = dpsList[0];
  const mvpBar = createNode('MvpBar', 580, 74, box, 0, -34);
  drawBox(mvpBar, 580, 74, '#3B2518', 12, '#B88B5A', 1.5);
  createLabel(
    mvp
      ? `本场 MVP：${mvp.name}（输出 ${formatNum(mvp.damage)} · ${(mvp.share * 100).toFixed(1)}%）`
      : `总击杀：${world.killCount}`,
    19,
    '#FEF08A',
    mvpBar,
    -64,
    0,
    410,
    Label.HorizontalAlign.LEFT,
  );
  createButton('战报', 102, 46, '#475569', '#FFFFFF', mvpBar, 224, 0, () => {
    AudioManager.inst.playSfx('sfx_click', 0.7);
    showDpsReportOverlay(mask, dpsList, world.killCount, world.elapsed);
  }, 19);

  // 双倍领取按钮（常规掉落 ×2，每日限 5 次）
  let doubleClaimed = false;
  const doubleContainer = createNode('DoubleWrap', 580, 74, box, 0, -132);
  const renderDoubleBtn = () => {
    doubleContainer.removeAllChildren();
    const used = store.getDailyAdUsed('battle_double');
    const remain = Math.max(0, AD_DAILY_LIMITS.battle_double - used);
    const canDouble = !doubleClaimed && remain > 0 && (reward.gold > 0 || reward.expPill > 0 || reward.stone > 0);
    const label = doubleClaimed
      ? '已双倍领取常规掉落'
      : remain > 0
        ? `看广告双倍领取（常规掉落 ×2 · 剩 ${remain}/5）`
        : '今日双倍领取次数已用完（5/5）';

    const btn = createNode('BtnDouble', 540, 66, doubleContainer, 0, 0);
    drawBox(btn, 540, 66, canDouble ? '#15803D' : '#546E7A', 14, canDouble ? '#86EFAC' : '#94A3B8', 2);
    createLabel(label, 21, '#FFFFFF', btn, 0, 0, 510, Label.HorizontalAlign.CENTER, '#14291E', 2.5, true);
    if (canDouble) {
      bindThrottleClick(btn, () => {
        AudioManager.inst.playSfx('sfx_click', 0.75);
        void showRewardedVideo('battle_double').then((adRes) => {
          if (!mask.isValid) return;
          if (!adRes.completed) {
            showToast(modalLayer, adRes.reason ?? '广告未播放完成，未消耗次数');
            return;
          }
          const claim = store.claimBattleDoubleReward({
            gold: reward.gold,
            expPill: reward.expPill,
            stone: reward.stone,
          });
          if (claim.ok) {
            doubleClaimed = true;
            AudioManager.inst.playSfx('sfx_coin', 0.9);
            showToast(modalLayer, `双倍补发成功：铜钱+${formatNum(reward.gold)} 粮草+${reward.expPill}`);
            renderDoubleBtn();
          } else {
            showToast(modalLayer, claim.message);
          }
        });
      });
    }
  };
  renderDoubleBtn();

  // 三星专属【炫耀战绩 / 分享】按钮
  if (stars === 3) {
    const shareWrap = createNode('ShareWrap', 540, 56, box, 0, -214);
    const renderShareBtn = () => {
      shareWrap.removeAllChildren();
      const sharedToday = store.getDailyAdUsed('daily_share') >= AD_DAILY_LIMITS.daily_share;
      createButton(
        sharedToday ? '炫耀三星战绩（分享给好友）' : '炫耀三星战绩（每日首享送招贤令 ×1）',
        540,
        52,
        '#0284C7',
        '#FFFFFF',
        shareWrap,
        0,
        0,
        () => {
          AudioManager.inst.playSfx('sfx_click', 0.7);
          void shareBattleVictory(`我在《主公别放箭》三星通关了 ${world.stage.name}！`).then((res) => {
            if (!mask.isValid) return;
            if (!res.completed) {
              showToast(modalLayer, res.reason ?? '分享取消');
              return;
            }
            const grant = store.claimDailyShareReward();
            if (grant.granted) AudioManager.inst.playSfx('sfx_coin', 0.85);
            showToast(modalLayer, grant.message);
            renderShareBtn();
          });
        },
        19,
      );
    };
    renderShareBtn();
  }

  // 底部 3 操作按钮：再战一次 / 返回主线 / 下一关
  const hasNext = world.stage.id < STAGE_CONFIGS.length;
  const bottomY = -330;
  if (hasNext) {
    createButton('再战一次', 176, 68, '#475569', '#FFFFFF', box, -196, bottomY, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      cb.onReplay();
    }, 21);
    createButton('返回主线', 176, 68, '#78350F', '#FEF08A', box, 0, bottomY, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      cb.onReturnHall();
    }, 21);
    createButton('下一关', 176, 68, '#D97706', '#FFFFFF', box, 196, bottomY, () => {
      AudioManager.inst.playSfx('sfx_click', 0.75);
      cb.onNextStage(world.stage.id + 1);
    }, 22);
  } else {
    createButton('再战一次', 240, 68, '#475569', '#FFFFFF', box, -140, bottomY, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      cb.onReplay();
    }, 22);
    createButton('返回主线', 240, 68, '#D97706', '#FEF08A', box, 140, bottomY, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      cb.onReturnHall();
    }, 22);
  }

  ConfettiLayer.burst(mask, new Vec3(0, 220, 0), 75);
}

/**
 * 3. 失败智能诊断结算页（失守波次 / 击杀 / MVP / 1~2 条智能诊断与一键前往）
 */
export function showDefeatDiagnosisPopup(
  modalLayer: Node,
  world: BattleWorld,
  reward: BattleEndRewardData,
  suggestions: DefeatDiagnosisItem[],
  cb: DefeatPopupCallbacks,
): void {
  modalLayer.removeAllChildren();
  const mask = createNode('DefeatMask', DESIGN_W, DESIGN_H, modalLayer, 0, 0);
  drawBox(mask, DESIGN_W, DESIGN_H, '#020617', 0, undefined, 0, 220);

  const box = createNode('DefeatBox', 640, 780, mask, 0, 10);
  drawBox(box, 640, 780, '#2B1B12', 22, '#EF4444', 3, 252);

  createLabel('城墙失守', 42, '#FCA5A5', box, 0, 336, 480, Label.HorizontalAlign.CENTER, '#450A0A', 4, true);
  createLabel(
    `${world.stage.name}  ·  城墙在第 ${world.waveIndex + 1}/${world.totalWaves} 波被攻破`,
    21,
    '#F8FAFC',
    box,
    0,
    280,
    580,
    Label.HorizontalAlign.CENTER,
  );

  // 战况与安慰奖摘要
  const dpsList = world.getDpsLeaderboard();
  const mvp = dpsList[0];
  const summaryCard = createNode('DefeatSummary', 580, 124, box, 0, 182);
  drawBox(summaryCard, 580, 124, '#1E140E', 14, '#8C6239', 1.8);
  createLabel(
    `本局击杀：${world.killCount}   最高输出：${mvp ? `${mvp.name}（${formatNum(mvp.damage)}）` : '无'}`,
    20,
    '#FDE68A',
    summaryCard,
    -44,
    28,
    450,
    Label.HorizontalAlign.LEFT,
  );
  createLabel(
    `破敌安慰奖励：铜钱 +${formatNum(reward.gold)}   粮草 +${reward.expPill}`,
    20,
    '#86EFAC',
    summaryCard,
    -44,
    -24,
    450,
    Label.HorizontalAlign.LEFT,
  );
  createButton('战报', 96, 46, '#475569', '#FFFFFF', summaryCard, 226, 0, () => {
    AudioManager.inst.playSfx('sfx_click', 0.7);
    showDpsReportOverlay(mask, dpsList, world.killCount, world.elapsed);
  }, 19);

  // 智能失败诊断区（最多 2 条）
  createLabel('战局智能诊断 · 推荐优先补强', 23, '#FEF08A', box, 0, 82, 560, Label.HorizontalAlign.CENTER, '#2B1408', 2.5, true);

  suggestions.slice(0, 2).forEach((sug, idx) => {
    const y = -8 - idx * 124;
    const card = createNode(`Diag_${idx}`, 580, 106, box, 0, y);
    drawBox(card, 580, 106, '#3B2518', 14, '#D4A36A', 2);

    createLabel(`${idx + 1}. ${sug.title}`, 22, '#FEF08A', card, -76, 22, 396, Label.HorizontalAlign.LEFT, '#2B1408', 2, true);
    createLabel(sug.desc, 17, '#E2E8F0', card, -76, -20, 396, Label.HorizontalAlign.LEFT);

    createButton(sug.buttonText, 128, 54, '#15803D', '#FFFFFF', card, 204, 0, () => {
      AudioManager.inst.playSfx('sfx_click', 0.75);
      cb.onRoute(sug.route);
    }, 19);
  });

  // 底部按钮：重新挑战 / 返回主线
  createButton('重新挑战', 250, 70, '#D97706', '#FFFFFF', box, -142, -310, () => {
    AudioManager.inst.playSfx('sfx_click', 0.75);
    cb.onReplay();
  }, 23);
  createButton('返回主线', 250, 70, '#475569', '#FFFFFF', box, 142, -310, () => {
    AudioManager.inst.playSfx('sfx_click', 0.7);
    cb.onReturnHall();
  }, 23);
}
