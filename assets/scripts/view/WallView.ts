import { Label, Node } from 'cc';
import { calcTotalWallBattleStats, calcWallStats } from '../core/meta/GrowthSystem.ts';
import type { RedDotSystem } from '../core/RedDotSystem.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ButtonFX } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import { LordSkillPopup } from './LordSkillPopup';
import type { ModalQueue } from './ModalQueue';
import { attachRedDot } from './RedDotView';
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

export interface WallViewDeps {
  onToast: (msg: string) => void;
  modalQueue?: ModalQueue;
  redDot?: RedDotSystem;
  onRoute?: (target: string) => void;
}

/**
 * 3.4 城墙防御与城主爵位主页面（缓存复用，底部保留全局 5 Tab 导航栏）
 */
export class WallView {
  private root: Node;
  private store: PlayerStore;
  private deps: WallViewDeps;

  constructor(parent: Node, store: PlayerStore, deps: WallViewDeps) {
    this.store = store;
    this.deps = deps;
    this.root = createNode('WallView', DESIGN_W, DESIGN_H, parent, 0, 0);
    this.render();
  }

  render(): void {
    destroyChildren(this.root);

    // 暖棕古风背景底
    const bg = createNode('WallBg', DESIGN_W, DESIGN_H, this.root, 0, 0);
    drawBox(bg, DESIGN_W, DESIGN_H, '#1D120C', 0);

    const wallLv = this.store.data.wallLevel;
    const nobCfg = this.store.getNobilityConfig();
    const nextNob = this.store.getNextNobilityConfig();
    const stats = this.store.getWallStats();
    const nextStats = calcTotalWallBattleStats(wallLv + 1, nobCfg.level, this.store.getTeamHeroSaves());
    const curCoin = this.store.resources.get('coin');
    const curGem = this.store.resources.get('gem');

    // 1. 顶部资源栏与页面标题（避开微信胶囊安全区 y <= 576）
    const topBar = createNode('WallTopBar', 710, 74, this.root, 0, 558);
    drawBox(topBar, 710, 74, '#2B1B12', 16, '#D4A36A', 2, 240);
    createLabel('城防与爵位', 28, '#FEF08A', topBar, -226, 0, 220, Label.HorizontalAlign.LEFT, '#1C100B', 3, true);
    createLabel(`铜钱 ${formatNum(curCoin)}`, 20, '#FDE047', topBar, 46, 0, 210, Label.HorizontalAlign.RIGHT, '#1C100B', 2, true);
    createLabel(`元宝 ${formatNum(curGem)}`, 20, '#38BDF8', topBar, 240, 0, 180, Label.HorizontalAlign.RIGHT, '#1C100B', 2, true);

    // 2. 上部：城墙实战总览与血量拆解卡片（y = 356, h = 296）
    const overview = createNode('WallOverviewCard', 710, 296, this.root, 0, 356);
    drawBox(overview, 710, 296, '#281810', 18, '#B45309', 2.2, 245);

    const wallThumb = createNode('WallArtPreview', 670, 126, overview, 0, 62);
    void ArtAssetManager.inst.applyToNode(wallThumb, 'art_battle', 'env/wall_main');

    const titleBadge = createNode('WallLvBadge', 236, 42, overview, -216, 108);
    drawBox(titleBadge, 236, 42, '#1C100B', 12, '#F59E0B', 2, 220);
    createLabel(`主城城墙  Lv.${wallLv}`, 21, '#FEF08A', titleBadge, 0, 0, 220, Label.HorizontalAlign.CENTER, '#1C100B', 2.5, true);

    const lordBtn = createNode('BtnLordSkills', 176, 42, overview, 6, 108);
    lordBtn.addComponent(ButtonFX);
    drawBox(lordBtn, 176, 42, '#B45309', 12, '#FEF08A', 2, 225);
    createLabel('主公技 (3槽)', 18, '#FEF08A', lordBtn, 0, 0, 164, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
    bindThrottleClick(lordBtn, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      new LordSkillPopup(this.root.parent ?? this.root, {
        store: this.store,
        onToast: this.deps.onToast,
        onChanged: () => this.render(),
      });
    });

    const drBadge = createNode('WallDrBadge', 210, 42, overview, 226, 108);
    drawBox(drBadge, 210, 42, '#1E293B', 12, '#38BDF8', 2, 225);
    createLabel(
      `城防减伤 ${(stats.damageReduce * 100).toFixed(1)}%`,
      20,
      '#7DD3FC',
      drBadge,
      0,
      0,
      196,
      Label.HorizontalAlign.CENTER,
      '#0F172A',
      2,
      true,
    );

    // 实战血量公式拆解条 + 规则说明按钮
    const formulaBox = createNode('WallFormulaBox', 670, 122, overview, 0, -72);
    drawBox(formulaBox, 670, 122, '#1B110C', 14, '#8C5B35', 1.8, 240);
    createLabel(
      `实战城墙总血量：${formatNum(stats.maxHp)}`,
      25,
      '#4ADE80',
      formulaBox,
      -20,
      32,
      560,
      Label.HorizontalAlign.LEFT,
      '#052E16',
      2.5,
      true,
    );
    const extraTxt =
      stats.collectionHpBonus > 0
        ? ` + 收藏图鉴大师 ${formatNum(stats.collectionHpBonus)} (+${Math.round(stats.collectionBonusPct * 100)}%)`
        : '';
    createLabel(
      `基础 ${formatNum(stats.baseMaxHp)} + 守护 ${formatNum(stats.heroGuardHpBonus)} + 爵位 ${formatNum(stats.nobilityHpBonus)} (+${Math.round(stats.nobilityBonusPct * 100)}%)${extraTxt}`,
      14,
      '#E2E8F0',
      formulaBox,
      0,
      -10,
      646,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2,
    );
    createLabel(
      `当前上阵 5 门客总守护：${formatNum(stats.heroGuardTotal)}（每 1 点守护折算 8 点城墙血量）`,
      15,
      '#FDE68A',
      formulaBox,
      0,
      -40,
      636,
      Label.HorizontalAlign.LEFT,
    );

    const infoBtn = createNode('BtnWallRule', 34, 34, formulaBox, 304, 32);
    drawBox(infoBtn, 34, 34, '#D97706', 17, '#FEF08A', 1.5);
    createLabel('?', 20, '#FFFFFF', infoBtn, 0, 0, 34, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
    bindThrottleClick(infoBtn, () => {
      this.deps.modalQueue?.showRule({
        title: '城墙血量与减伤说明',
        content:
          `1. 实战总血量 = (基础城墙血量 + 上阵门客总守护 × 8) × (1 + 爵位加成)。\n` +
          `2. 城墙强化可同时提升基础血量与城防减伤（减伤上限 40.0%）。\n` +
          `3. 提升城主爵位可获得全城防百分比加成与每日俸禄，并解锁更多城镇建造与书院研究队列。`,
      });
    });

    // 3. 中部：城主爵位晋升与每日俸禄卡片（y = 32, h = 312）
    const nobCard = createNode('NobilityCard', 710, 312, this.root, 0, 32);
    drawBox(nobCard, 710, 312, '#2B1B12', 18, '#F59E0B', 2.4, 245);

    createLabel(
      `当前爵位：【${nobCfg.name}】（${nobCfg.level}/9 阶）`,
      25,
      '#FEF08A',
      nobCard,
      -120,
      118,
      430,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2.5,
      true,
    );
    createLabel(
      nobCfg.titleDesc,
      16,
      '#CBD5E1',
      nobCard,
      -120,
      86,
      430,
      Label.HorizontalAlign.LEFT,
    );

    // 每日俸禄按钮
    const canSalary = this.store.canClaimNobilitySalary();
    const salaryBtn = createNode('BtnClaimSalary', 206, 62, nobCard, 224, 102);
    salaryBtn.addComponent(ButtonFX);
    drawBox(
      salaryBtn,
      206,
      62,
      canSalary ? '#15803D' : '#475569',
      12,
      canSalary ? '#86EFAC' : '#94A3B8',
      2,
    );
    createLabel(
      canSalary ? '领取今日俸禄' : '今日俸禄已领',
      20,
      canSalary ? '#FFFFFF' : '#CBD5E1',
      salaryBtn,
      0,
      0,
      192,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      2,
      true,
    );
    if (this.deps.redDot) {
      attachRedDot(salaryBtn, this.deps.redDot, 'tab.wall.salary', 90, 24, 22);
    }
    bindThrottleClick(salaryBtn, () => {
      const res = this.store.claimNobilitySalary();
      if (res.ok) AudioManager.inst.playSfx('sfx_victory', 0.75);
      this.deps.onToast(res.message);
      this.render();
    });

    // 当前特权 & 下一爵位对比区
    const privBox = createNode('NobilityPrivBox', 666, 126, nobCard, 0, -4);
    drawBox(privBox, 666, 126, '#1B110C', 12, '#8C5B35', 1.6, 235);
    createLabel(
      `每日俸禄：铜钱 +${formatNum(nobCfg.dailyCoin)}  |  元宝 +${nobCfg.dailyGem}`,
      18,
      '#FDE047',
      privBox,
      0,
      36,
      630,
      Label.HorizontalAlign.LEFT,
    );
    createLabel(
      `爵位特权：城防血量 +${Math.round(nobCfg.wallHpBonusPct * 100)}%   |   建造队列 ${nobCfg.buildQueueLimit}   |   研究队列 ${nobCfg.researchQueueLimit}`,
      17,
      '#7DD3FC',
      privBox,
      0,
      2,
      630,
      Label.HorizontalAlign.LEFT,
    );

    const promoteCheck = this.store.canPromoteNobility();
    if (nextNob) {
      const ch = Math.floor((nextNob.reqClearedStage - 1) / 5) + 1;
      const st = ((nextNob.reqClearedStage - 1) % 5) + 1;
      const wallOk = wallLv >= nextNob.reqWallLv;
      const stageOk = (this.store.data.maxClearedStage ?? 0) >= nextNob.reqClearedStage;
      createLabel(
        `下一阶【${nextNob.name}】要求：城墙 Lv.${nextNob.reqWallLv}${wallOk ? ' ✓' : ''}  |  通关 ${ch}-${st}${stageOk ? ' ✓' : ''}  |  铜钱 ${formatNum(nextNob.promoteCoin)}`,
        16,
        promoteCheck.canPromote ? '#86EFAC' : '#FCA5A5',
        privBox,
        0,
        -34,
        630,
        Label.HorizontalAlign.LEFT,
      );
    } else {
      createLabel(
        '主公已封极品爵位【一字并肩王】，享全服最高城防与俸禄特权！',
        17,
        '#FDE047',
        privBox,
        0,
        -34,
        630,
        Label.HorizontalAlign.LEFT,
      );
    }

    // 晋升爵位按钮
    const promoBtn = createNode('BtnPromoteNobility', 320, 62, nobCard, 0, -108);
    promoBtn.addComponent(ButtonFX);
    const promoActive = promoteCheck.canPromote;
    drawBox(
      promoBtn,
      320,
      62,
      promoActive ? '#D97706' : '#475569',
      14,
      promoActive ? '#FEF08A' : '#94A3B8',
      2.2,
    );
    const promoText = promoteCheck.isMax
      ? '已封极品爵位'
      : promoActive
        ? `晋升【${nextNob?.name}】`
        : promoteCheck.reason ?? '暂未满足条件';
    createLabel(
      promoText,
      21,
      promoActive ? '#FFFFFF' : '#CBD5E1',
      promoBtn,
      0,
      0,
      300,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      2.5,
      true,
    );
    if (this.deps.redDot) {
      attachRedDot(promoBtn, this.deps.redDot, 'tab.wall.nobility', 148, 24, 22);
    }
    bindThrottleClick(promoBtn, () => {
      const res = this.store.promoteNobility();
      if (res.ok) {
        AudioManager.inst.playSfx('sfx_victory', 0.85);
        this.deps.onToast(res.message);
        this.render();
      } else if (res.missingId && this.deps.modalQueue) {
        this.deps.modalQueue.showResourceShortage({
          resourceId: res.missingId,
          currentAmount: res.currentAmount ?? 0,
          requiredAmount: res.requiredAmount ?? 0,
          maxClearedStage: this.store.data.maxClearedStage,
          onRoute: (t) => this.deps.onRoute?.(t),
        });
      } else {
        this.deps.onToast(res.message);
      }
    });

    // 4. 下部：城墙强化面板（y = -270, h = 256）
    const upCard = createNode('WallUpgradeCard', 710, 256, this.root, 0, -270);
    drawBox(upCard, 710, 256, '#2B1B12', 18, '#D4A36A', 2, 245);

    const baseNow = calcWallStats(wallLv);
    const baseNext = calcWallStats(wallLv + 1);
    const hpDelta = nextStats.maxHp - stats.maxHp;
    const drDeltaPct = ((baseNext.damageReduce - baseNow.damageReduce) * 100).toFixed(1);

    createLabel(
      `城墙强化：Lv.${wallLv}  →  Lv.${wallLv + 1}`,
      23,
      '#FEF08A',
      upCard,
      0,
      92,
      640,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      2.5,
      true,
    );
    createLabel(
      `实战总血量：${formatNum(stats.maxHp)} → ${formatNum(nextStats.maxHp)} (+${formatNum(hpDelta)})`,
      20,
      '#4ADE80',
      upCard,
      0,
      46,
      640,
      Label.HorizontalAlign.CENTER,
      '#052E16',
      2,
      true,
    );
    createLabel(
      `城防减伤：${(baseNow.damageReduce * 100).toFixed(1)}% → ${(baseNext.damageReduce * 100).toFixed(1)}% (+${drDeltaPct}%)`,
      19,
      '#7DD3FC',
      upCard,
      0,
      10,
      640,
      Label.HorizontalAlign.CENTER,
      '#0F172A',
      2,
    );

    const canAffordUp = curCoin >= baseNow.upgradeGold;
    createLabel(
      `本次强化消耗：铜钱 ${formatNum(baseNow.upgradeGold)}（当前拥有 ${formatNum(curCoin)}）`,
      17,
      canAffordUp ? '#FDE68A' : '#FCA5A5',
      upCard,
      0,
      -26,
      640,
      Label.HorizontalAlign.CENTER,
    );

    const upBtn = createNode('BtnUpgradeWall', 300, 64, upCard, 0, -82);
    upBtn.addComponent(ButtonFX);
    drawBox(
      upBtn,
      300,
      64,
      canAffordUp ? '#0284C7' : '#475569',
      14,
      canAffordUp ? '#7DD3FC' : '#94A3B8',
      2.2,
    );
    createLabel(
      '强化城墙 +1',
      23,
      canAffordUp ? '#FFFFFF' : '#CBD5E1',
      upBtn,
      0,
      0,
      280,
      Label.HorizontalAlign.CENTER,
      '#0C4A6E',
      2.5,
      true,
    );
    if (this.deps.redDot) {
      attachRedDot(upBtn, this.deps.redDot, 'tab.wall.upgrade', 138, 24, 22);
    }
    bindThrottleClick(upBtn, () => {
      const res = this.store.upgradeWall();
      if (res.ok) {
        AudioManager.inst.playSfx('sfx_levelup', 0.75);
        this.deps.onToast(res.message);
        this.render();
      } else if (res.missingId && this.deps.modalQueue) {
        this.deps.modalQueue.showResourceShortage({
          resourceId: res.missingId,
          currentAmount: res.currentAmount ?? 0,
          requiredAmount: res.requiredAmount ?? 0,
          maxClearedStage: this.store.data.maxClearedStage,
          onRoute: (t) => this.deps.onRoute?.(t),
        });
      } else {
        this.deps.onToast(res.message);
      }
    });

    // 5. 底部城防机关槽位预览条（y = -466, h = 104，避开底部 120px 导航栏）
    const trapBar = createNode('WallTrapPreview', 710, 104, this.root, 0, -466);
    drawBox(trapBar, 710, 104, '#24160F', 14, '#8C5B35', 1.6, 235);
    createLabel('城防机关', 20, '#FEF08A', trapBar, -276, 14, 130, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
    createLabel('敬请期待', 15, '#94A3B8', trapBar, -276, -16, 130, Label.HorizontalAlign.CENTER);

    const trapNames = ['滚木槽位', '火油罐槽位', '拒马弩车'];
    trapNames.forEach((name, idx) => {
      const slot = createNode(`TrapSlot_${idx}`, 160, 72, trapBar, -88 + idx * 176, 0);
      drawBox(slot, 160, 72, '#1A110C', 10, '#64748B', 1.5);
      createLabel(name, 16, '#CBD5E1', slot, 0, 12, 150, Label.HorizontalAlign.CENTER);
      createLabel('城墙 Lv.5 开放', 13, '#94A3B8', slot, 0, -14, 150, Label.HorizontalAlign.CENTER);
      bindThrottleClick(slot, () => {
        this.deps.onToast('城防机关（滚木/火油/弩车）即将开放，敬请期待！');
      });
    });

    // 保留空按钮引用防止未使用的 import 警告
    void createButton;
  }

  destroy(): void {
    if (this.root.isValid) {
      this.root.destroy();
    }
  }
}
