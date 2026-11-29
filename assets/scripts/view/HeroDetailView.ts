import { Label, Node } from 'cc';
import { FACTION_META, HERO_MAP, ROLE_LABELS } from '../core/configs/HeroConfigs.ts';
import type { RouteTarget } from '../core/configs/ResourceSourceConfigs.ts';
import {
  calcHeroAtk,
  calcHeroGuard,
  calcHeroPower,
  getHeroLevelUpCost,
  getHeroMaxLevel,
  getStarUpSoulCost,
  getTierBreakCost,
  needsTierBreakthrough,
  previewBatchUpgrade,
} from '../core/meta/GrowthSystem.ts';
import type { SkillPointTarget } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ButtonFX } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import type { ModalQueue } from './ModalQueue';
import {
  bindLongPressRepeat,
  bindThrottleClick,
  createButton,
  createLabel,
  createNode,
  destroyChildren,
  drawBox,
  formatNum,
  RARITY_COLORS,
} from './UIKit';

export type DetailSubTab = 'upgrade' | 'star' | 'weapon' | 'gem' | 'ascend';

export interface HeroDetailViewDeps {
  heroOrder: string[];
  initialHeroId: string;
  initialTab?: DetailSubTab;
  onToast: (msg: string) => void;
  modalQueue?: ModalQueue;
  onRoute?: (target: RouteTarget) => void;
  onOpenBatchStar: () => void;
  onClose: () => void;
}

const SKILL_TARGET_LABELS: Record<SkillPointTarget, string> = {
  basic: '普攻',
  skill: '主动技',
  ult: '必杀大招',
  passive: '被动天赋',
};

/**
 * 独立门客详情全屏页（M1-05）：
 * - 头部标签 / 立绘互动 / 左右箭头切换相邻英雄（保持当前子页签）/ 左侧批量升星
 * - 4 技能详情点击预览 / 战力「!」说明
 * - 底部 5 子页签：升级（含一键升级预计算确认）/ 升星（三魂 + 技能点「⇆」自由分配）/ 专武·宝石·飞升占位
 */
export class HeroDetailView {
  readonly root: Node;
  private store: PlayerStore;
  private deps: HeroDetailViewDeps;
  private currentHeroId: string;
  private activeSubTab: DetailSubTab;
  private portraitTapCount = 0;

  constructor(parent: Node, store: PlayerStore, deps: HeroDetailViewDeps) {
    this.store = store;
    this.deps = deps;
    this.currentHeroId = deps.initialHeroId;
    this.activeSubTab = deps.initialTab ?? 'upgrade';
    this.root = createNode('HeroDetailView', 750, 1334, parent, 0, 0);
    this.store.markHeroSeen(this.currentHeroId);
    this.render();
  }

  render(): void {
    destroyChildren(this.root);
    const cfg = HERO_MAP[this.currentHeroId];
    const hs = this.store.data.heroes[this.currentHeroId];
    if (!cfg || !hs) {
      this.deps.onClose();
      return;
    }

    // 全屏暖棕古风遮罩底
    const bg = createNode('DetailBg', 750, 1334, this.root, 0, 0);
    drawBox(bg, 750, 1334, '#1B110C', 0);
    bg.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    // 1. 头部：稀有度 + 名称 + 称号 + 阵营/定位标签 + 左上角快捷返回
    const header = createNode('Header', 706, 118, this.root, 0, 560);
    drawBox(header, 706, 118, '#2B1B12', 16, RARITY_COLORS[cfg.rarity], 2.5, 240);
    createButton('‹ 返回', 92, 44, '#3B2518', '#FEF08A', header, -296, 26, () => {
      this.deps.onClose();
    }, 20);
    createLabel(
      `${cfg.rarity} · ${cfg.name}（${cfg.title}）`,
      30,
      RARITY_COLORS[cfg.rarity],
      header,
      0,
      26,
      620,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      3,
      true,
    );
    createLabel(
      `阵营：${FACTION_META[cfg.faction].name}   |   定位：${ROLE_LABELS[cfg.role]}   |   射程：${cfg.range}`,
      18,
      FACTION_META[cfg.faction].colorHex,
      header,
      0,
      -26,
      640,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      2,
    );

    // 2. 立绘区 + 左右切换箭头 + 左侧【批量升星】
    const stage = createNode('PortraitArea', 706, 300, this.root, 0, 340);
    drawBox(stage, 706, 300, '#241710', 18, '#8C5B35', 1.8, 225);

    const portrait = createNode('HeroPortrait', 210, 210, stage, 0, 18);
    void ArtAssetManager.inst.applyToNode(portrait, 'art_battle', `heroes/hero_${cfg.id}_avatar`);
    bindThrottleClick(portrait, () => {
      this.portraitTapCount += 1;
      if (this.portraitTapCount % 5 === 0) {
        this.deps.onToast(`【${cfg.name}】主公放心，有我在城墙万无一失！`);
      }
    });

    // 左侧批量升星按钮（DET-08）
    const bStarBtn = createNode('BtnBatchStar', 92, 92, stage, -286, 72);
    bStarBtn.addComponent(ButtonFX);
    const bIcon = createNode('Icon', 54, 54, bStarBtn, 0, 12);
    void ArtAssetManager.inst.applyToNode(bIcon, 'resources', 'art/icons/tool_batch_star');
    createLabel('批量升星', 15, '#FEF08A', bStarBtn, 0, -28, 92, Label.HorizontalAlign.CENTER, '#1C100B', 2.5, true);
    bindThrottleClick(bStarBtn, () => {
      if (this.store.data.maxClearedStage < 2) {
        this.deps.onToast('通关 1-2 后开启升星功能');
        return;
      }
      this.deps.onOpenBatchStar();
    });

    // 左右切换英雄箭头（DET-01，保持当前子页签）
    const order = this.deps.heroOrder.filter((id) => Boolean(this.store.data.heroes[id]));
    const idx = order.indexOf(this.currentHeroId);
    const hasPrev = idx > 0;
    const hasNext = idx >= 0 && idx < order.length - 1;

    const prevBtn = createButton('◀', 56, 78, hasPrev ? '#593320' : '#2E231D', hasPrev ? '#FEF08A' : '#64748B', stage, -308, -32, () => {
      if (!hasPrev) return;
      this.currentHeroId = order[idx - 1];
      this.store.markHeroSeen(this.currentHeroId);
      this.render();
    }, 26);
    prevBtn.name = 'BtnPrevHero';

    const nextBtn = createButton('▶', 56, 78, hasNext ? '#593320' : '#2E231D', hasNext ? '#FEF08A' : '#64748B', stage, 308, -32, () => {
      if (!hasNext) return;
      this.currentHeroId = order[idx + 1];
      this.store.markHeroSeen(this.currentHeroId);
      this.render();
    }, 26);
    nextBtn.name = 'BtnNextHero';

    // 战力条 + 规则「!」
    const power = calcHeroPower(hs);
    const pBar = createNode('PowerBar', 340, 42, stage, 0, -118);
    drawBox(pBar, 340, 42, '#3B2518', 21, '#D4A36A', 2);
    createLabel(`战力 ${formatNum(power)}`, 21, '#FEF08A', pBar, -14, 0, 260, Label.HorizontalAlign.CENTER, '#1C100B', 2.5, true);
    const infoBtn = createNode('BtnPowerInfo', 30, 30, pBar, 144, 0);
    drawBox(infoBtn, 30, 30, '#D97706', 15, '#FEF08A', 1.5);
    createLabel('!', 18, '#FFFFFF', infoBtn, 0, 0, 30, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
    bindThrottleClick(infoBtn, () => {
      this.deps.modalQueue?.showRule({
        title: '门客战力说明',
        content: `当前战力：${formatNum(power)}\n公式：(攻击 ${formatNum(calcHeroAtk(hs))} × 3 + 守护 ${formatNum(calcHeroGuard(hs))}) × 技能总等级加成\n• 每次升星增加属性倍率与 1 点自由技能点\n• 英雄守护值直接折算为战斗中的城墙最大血量`,
      });
    });

    // 3. 4 个技能展示栏（DET-04）
    const slv = hs.skillLv ?? { basic: 1, skill: 1, ult: 1, passive: 1 };
    const skillRow = createNode('SkillRow', 706, 108, this.root, 0, 126);
    drawBox(skillRow, 706, 108, '#2B1B12', 14, '#8C5B35', 1.5, 235);
    const skills: Array<{ key: SkillPointTarget; name: string; desc: string; lv: number; color: string }> = [
      { key: 'basic', name: cfg.basicAttack.name, desc: cfg.basicAttack.desc, lv: slv.basic, color: '#22C55E' },
      { key: 'skill', name: cfg.activeSkill.name, desc: cfg.activeSkill.desc, lv: slv.skill, color: '#38BDF8' },
      { key: 'ult', name: cfg.ultimate.name, desc: cfg.ultimate.desc, lv: slv.ult, color: '#F59E0B' },
      { key: 'passive', name: cfg.passiveName, desc: cfg.passiveDesc, lv: slv.passive, color: '#C084FC' },
    ];
    skills.forEach((sk, i) => {
      const x = -255 + i * 170;
      const card = createNode(`Skill_${sk.key}`, 156, 86, skillRow, x, 0);
      drawBox(card, 156, 86, '#3B2518', 10, sk.color, 2);
      createLabel(SKILL_TARGET_LABELS[sk.key], 14, sk.color, card, 0, 24, 148, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
      createLabel(sk.name, 16, '#FFFFFF', card, 0, 0, 148, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
      createLabel(`Lv.${sk.lv}`, 15, '#FEF08A', card, 0, -24, 148, Label.HorizontalAlign.CENTER, '#1C100B', 2);
      bindThrottleClick(card, () => {
        const bonusNote =
          sk.key === 'basic'
            ? '每级普攻伤害 +12%'
            : sk.key === 'skill'
              ? '每级主动技伤害 +15%，CD -3%'
              : sk.key === 'ult'
                ? '每级大招伤害 +18%'
                : '每级被动效果 +15%';
        this.deps.modalQueue?.showRule({
          title: `${sk.name}（Lv.${sk.lv}）`,
          content: `类型：${SKILL_TARGET_LABELS[sk.key]}\n效果：${sk.desc}\n\n升星技能点加成：${bonusNote}`,
        });
      });
    });

    // 4. 中下部养成操作面板（升级 / 升星）
    if (this.activeSubTab === 'upgrade') {
      this.renderUpgradePane();
    } else if (this.activeSubTab === 'star') {
      this.renderStarPane();
    }

    // 5. 底部 5 子页签 + 左下角【返回】
    this.renderBottomSubTabs();
  }

  private renderUpgradePane(): void {
    const hs = this.store.data.heroes[this.currentHeroId];
    const pane = createNode('UpgradePane', 706, 460, this.root, 0, -172);
    drawBox(pane, 706, 460, '#2B1B12', 16, '#D4A36A', 2, 240);

    const maxLv = getHeroMaxLevel(hs.tier);
    const needTier = needsTierBreakthrough(hs);
    const curAtk = calcHeroAtk(hs);
    const curGuard = calcHeroGuard(hs);
    const nextMock = { ...hs, level: needTier ? hs.level : hs.level + 1, tier: needTier ? hs.tier + 1 : hs.tier };
    const nextAtk = calcHeroAtk(nextMock);
    const nextGuard = calcHeroGuard(nextMock);

    const lblLv = createLabel(
      `当前等级：Lv.${hs.level} / ${maxLv}   （当前 +${hs.tier} 阶）`,
      24,
      '#FEF08A',
      pane,
      0,
      176,
      640,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      2.5,
      true,
    );

    const attrBox = createNode('AttrBox', 640, 146, pane, 0, 62);
    drawBox(attrBox, 640, 146, '#1E140E', 12, '#8C5B35', 1.5);
    const lblAtk = createLabel(
      `攻击力：${formatNum(curAtk)}  →  ${formatNum(nextAtk)}  (+${formatNum(nextAtk - curAtk)})`,
      22,
      '#86EFAC',
      attrBox,
      0,
      32,
      600,
    );
    const lblGuard = createLabel(
      `城墙守护：${formatNum(curGuard)}  →  ${formatNum(nextGuard)}  (+${formatNum(nextGuard - curGuard)})`,
      22,
      '#7DD3FC',
      attrBox,
      0,
      -26,
      600,
    );

    if (needTier) {
      const tc = getTierBreakCost(hs.tier);
      createLabel(
        `进阶消耗：铜钱 ${formatNum(tc.coin)}   |   将符 ${tc.tierToken}`,
        20,
        '#FEF08A',
        pane,
        0,
        -56,
      );
      createButton('进阶突破 (+10级上限)', 340, 72, '#16A34A', '#86EFAC', pane, 0, -148, () => {
        const res = this.store.upgradeHero(this.currentHeroId);
        if (res.ok) {
          AudioManager.inst.playSfx('sfx_victory', 0.75);
          if (res.tierUnlockNote) {
            this.deps.modalQueue?.showRule({ title: `进阶成功 +${this.store.data.heroes[this.currentHeroId].tier}阶`, content: res.tierUnlockNote });
          }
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
      }, 22);
    } else {
      const lc = getHeroLevelUpCost(hs.level);
      const lblCost = createLabel(
        `单次消耗：铜钱 ${formatNum(lc.coin)}   |   粮草 ${formatNum(lc.food)}`,
        20,
        '#FEF08A',
        pane,
        0,
        -56,
      );

      // 局部更新文本，避免详情页每次升级全页重建大图与节点
      const updateLabelsLight = (): boolean => {
        const cur = this.store.data.heroes[this.currentHeroId];
        if (!cur || needsTierBreakthrough(cur) || !lblLv.isValid || !lblAtk.isValid || !lblGuard.isValid || !lblCost.isValid) {
          return false;
        }
        const mLv = getHeroMaxLevel(cur.tier);
        const ca = calcHeroAtk(cur);
        const cg = calcHeroGuard(cur);
        const nm = { ...cur, level: cur.level + 1 };
        const na = calcHeroAtk(nm);
        const ng = calcHeroGuard(nm);
        const nextLc = getHeroLevelUpCost(cur.level);
        lblLv.string = `当前等级：Lv.${cur.level} / ${mLv}   （当前 +${cur.tier} 阶）`;
        lblAtk.string = `攻击力：${formatNum(ca)}  →  ${formatNum(na)}  (+${formatNum(na - ca)})`;
        lblGuard.string = `城墙守护：${formatNum(cg)}  →  ${formatNum(ng)}  (+${formatNum(ng - cg)})`;
        lblCost.string = `单次消耗：铜钱 ${formatNum(nextLc.coin)}   |   粮草 ${formatNum(nextLc.food)}`;
        return true;
      };

      // 升级按钮（支持长按连升）
      const upBtn = createNode('BtnSingleUp', 270, 72, pane, -155, -148);
      upBtn.addComponent(ButtonFX);
      drawBox(upBtn, 270, 72, '#0284C7', 14, '#7DD3FC', 2.5);
      createLabel('升级 +1（长按）', 22, '#FFFFFF', upBtn, 0, 0, 250, Label.HorizontalAlign.CENTER, '#0C4A6E', 2.5, true);
      bindLongPressRepeat(
        upBtn,
        () => {
          const r = this.store.upgradeHero(this.currentHeroId);
          if (r.ok) {
            AudioManager.inst.playSfx('sfx_levelup', 0.65);
            if (!updateLabelsLight()) this.render();
            return !needsTierBreakthrough(this.store.data.heroes[this.currentHeroId]);
          }
          this.deps.onToast(r.message);
          return false;
        },
        () => {
          const r = this.store.upgradeHero(this.currentHeroId);
          if (r.ok) {
            AudioManager.inst.playSfx('sfx_levelup', 0.7);
            if (!updateLabelsLight()) this.render();
          } else if (r.missingId && this.deps.modalQueue) {
            this.deps.modalQueue.showResourceShortage({
              resourceId: r.missingId,
              currentAmount: r.currentAmount ?? 0,
              requiredAmount: r.requiredAmount ?? 0,
              maxClearedStage: this.store.data.maxClearedStage,
              onRoute: (t) => this.deps.onRoute?.(t),
            });
          } else {
            this.deps.onToast(r.message);
          }
        },
      );

      // 一键升级按钮（UPG-05：预计算汇总确认）
      createButton('一键升级', 270, 72, '#D97706', '#FEF08A', pane, 155, -148, () => {
        const plan = previewBatchUpgrade(
          hs,
          this.store.resources.get('coin'),
          this.store.resources.get('food'),
        );
        if (plan.levelsGained <= 0) {
          this.deps.onToast('当前铜钱或粮草不足以继续升级');
          return;
        }
        const runBatch = () => {
          const r = this.store.batchUpgradeHero(this.currentHeroId);
          if (r.ok) {
            AudioManager.inst.playSfx('sfx_victory', 0.75);
            this.deps.onToast(r.message);
            this.render();
          }
        };
        if (this.deps.modalQueue) {
          this.deps.modalQueue.showConfirm({
            title: '一键升级确认',
            content: `将从 Lv.${plan.fromLv} 升至 Lv.${plan.toLv}（+${plan.levelsGained} 级）\n消耗铜钱 ${formatNum(plan.totalCoin)}、粮草 ${formatNum(plan.totalFood)}`,
            onConfirm: runBatch,
          });
        } else {
          runBatch();
        }
      }, 22);
    }
  }

  /** 「升星」子页签（三魂 + 技能点「⇆」自由分配） */
  private renderStarPane(): void {
    const cfg = HERO_MAP[this.currentHeroId];
    const hs = this.store.data.heroes[this.currentHeroId];
    const pane = createNode('StarPane', 706, 460, this.root, 0, -172);
    drawBox(pane, 706, 460, '#2B1B12', 16, '#F59E0B', 2, 240);

    const cost = getStarUpSoulCost(hs.stars);
    const starTitle = cost
      ? `星级突破：${'★'.repeat(hs.stars)} (${hs.stars}星)  →  ${'★'.repeat(hs.stars + 1)} (${hs.stars + 1}星)`
      : `已达当前版本最高星级：★★★★★ (5星)`;
    createLabel(starTitle, 23, '#FEF08A', pane, 0, 184, 650, Label.HorizontalAlign.CENTER, '#1C100B', 2.5, true);

    // 技能点目标「⇆」分配条（STAR-06）
    const target: SkillPointTarget = hs.skillPointTarget ?? 'ult';
    const curSkillLv = hs.skillLv?.[target] ?? 1;
    const skillBar = createNode('SkillPointBar', 640, 70, pane, 0, 108);
    drawBox(skillBar, 640, 70, '#1E140E', 12, '#A855F7', 2);
    createLabel(
      `升星技能点目标：【${SKILL_TARGET_LABELS[target]}】 Lv.${curSkillLv} → Lv.${curSkillLv + 1}`,
      20,
      '#E9D5FF',
      skillBar,
      -52,
      0,
      460,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2,
      true,
    );
    const swapBtn = createButton('⇆ 切换', 112, 46, '#7E22CE', '#E9D5FF', skillBar, 246, 0, () => {
      this.store.cycleHeroSkillPointTarget(this.currentHeroId);
      this.render();
    }, 18);
    swapBtn.name = 'BtnSwapSkillTarget';

    if (!cost) {
      createLabel('该门客已满 ★5，静待 P2 红星飞升开放！', 22, '#94A3B8', pane, 0, -20);
      return;
    }

    // 三格魂材料展示（本体魂 / 阵营魂 / 万能魂）
    const soulKey = `soul_${cfg.id}`;
    const facKey = `faction_soul_${cfg.faction}`;
    const materials = [
      { id: soulKey, label: `${cfg.name}魂`, icon: 'icon_faction_soul', have: this.store.resources.get(soulKey), need: cost.heroSoul },
      { id: facKey, label: `${FACTION_META[cfg.faction].name}魂`, icon: 'icon_faction_soul', have: this.store.resources.get(facKey), need: cost.factionSoul },
      { id: 'any_soul', label: '万能魂', icon: 'icon_any_soul', have: this.store.resources.get('any_soul'), need: cost.anySoul },
    ];

    let allEnough = true;
    materials.forEach((m, i) => {
      const ok = m.have >= m.need;
      if (!ok) allEnough = false;
      const x = -206 + i * 206;
      const cell = createNode(`Mat_${i}`, 186, 126, pane, x, -16);
      drawBox(cell, 186, 126, '#3B2518', 12, ok ? '#4ADE80' : '#EF4444', 2);
      const ic = createNode('Icon', 54, 54, cell, 0, 22);
      void ArtAssetManager.inst.applyToNode(ic, 'resources', `art/icons/${m.icon}`);
      createLabel(m.label, 16, '#FFFFFF', cell, 0, -18, 176, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
      createLabel(
        `${m.have} / ${m.need} ${ok ? '✔' : ''}`,
        17,
        ok ? '#86EFAC' : '#FCA5A5',
        cell,
        0,
        -44,
        176,
        Label.HorizontalAlign.CENTER,
        '#1C100B',
        2,
      );
      bindThrottleClick(cell, () => {
        this.deps.modalQueue?.showResourceShortage({
          resourceId: m.id,
          currentAmount: m.have,
          requiredAmount: m.need,
          maxClearedStage: this.store.data.maxClearedStage,
          onRoute: (t) => this.deps.onRoute?.(t),
        });
      });
    });

    // 升星主按钮（STAR-07）
    createButton(
      allEnough ? '立 即 升 星' : '魂材料不足',
      340,
      72,
      allEnough ? '#D97706' : '#475569',
      allEnough ? '#FEF08A' : '#94A3B8',
      pane,
      0,
      -156,
      () => {
        const res = this.store.starUpHero(this.currentHeroId);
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
      },
      24,
    );
  }

  private renderBottomSubTabs(): void {
    // 上移至 y = -486，完全避开底部 120px 全局导航栏（y = -607）遮挡
    const bar = createNode('DetailBottomBar', 716, 96, this.root, 0, -486);
    drawBox(bar, 716, 96, '#593320', 14, '#D4A36A', 2.5);

    // 左下角返回箭头（DET-02）
    createButton('←', 82, 66, '#3B2518', '#FEF08A', bar, -302, 0, () => {
      this.deps.onClose();
    }, 28);

    const tabs: Array<{ key: DetailSubTab; label: string; unlocked: boolean; lockTip?: string }> = [
      { key: 'upgrade', label: '升级', unlocked: true },
      { key: 'star', label: '升星', unlocked: this.store.data.maxClearedStage >= 2, lockTip: '通关 1-2 后解锁升星' },
      { key: 'weapon', label: '专武', unlocked: false, lockTip: '专武系统将在 P1 阶段开放' },
      { key: 'gem', label: '宝石', unlocked: false, lockTip: '宝石系统将在 P2 阶段开放' },
      { key: 'ascend', label: '飞升', unlocked: false, lockTip: '飞升系统敬请期待' },
    ];

    tabs.forEach((t, i) => {
      const sel = this.activeSubTab === t.key;
      const x = -182 + i * 112;
      const btn = createNode(`SubTab_${t.key}`, 100, 68, bar, x, 0);
      btn.addComponent(ButtonFX);
      drawBox(
        btn,
        100,
        68,
        sel ? '#D97706' : t.unlocked ? '#3B2518' : '#261A14',
        12,
        sel ? '#FEF08A' : '#8C5B35',
        sel ? 2.5 : 1.5,
      );
      createLabel(
        t.unlocked ? t.label : `${t.label}🔒`,
        18,
        sel ? '#FEF08A' : t.unlocked ? '#FFFFFF' : '#94A3B8',
        btn,
        0,
        0,
        98,
        Label.HorizontalAlign.CENTER,
        '#1C100B',
        2,
        sel,
      );
      bindThrottleClick(btn, () => {
        if (!t.unlocked) {
          this.deps.onToast(t.lockTip ?? '尚未解锁');
          return;
        }
        this.activeSubTab = t.key;
        this.render();
      });
    });
  }

  destroy(): void {
    this.root.destroy();
  }
}
