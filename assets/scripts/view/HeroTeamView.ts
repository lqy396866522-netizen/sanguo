import { Label, Node } from 'cc';
import { FACTION_META, HERO_CONFIGS, HERO_MAP, ROLE_LABELS } from '../core/configs/HeroConfigs.ts';
import type { BagCategory } from '../core/configs/ItemConfigs.ts';
import type { RouteTarget } from '../core/configs/ResourceSourceConfigs.ts';
import {
  calcHeroPower,
  calcTotalHeroLevel,
  getHeroLevelUpCost,
  getHeroMaxLevel,
  getHeroSynthSoulCost,
  getTierBreakCost,
  needsTierBreakthrough,
} from '../core/meta/GrowthSystem.ts';
import type { RedDotSystem } from '../core/RedDotSystem.ts';
import type { FactionId, HeroConfig } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ButtonFX } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import { BatchStarPopup } from './BatchStarPopup';
import { CodexPopup } from './CodexPopup';
import { GuideTargetRegistry } from './GuideOverlay';
import { HeroDetailView } from './HeroDetailView';
import { HeroMasterPopup } from './HeroMasterPopup';
import { LoreBondPopup } from './LoreBondPopup';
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

type FactionFilter = 'all' | FactionId;
type SortKey = 'power' | 'level' | 'rarity' | 'star';

export interface HeroTeamViewDeps {
  onToast: (msg: string) => void;
  modalQueue?: ModalQueue;
  redDot?: RedDotSystem;
  onRoute?: (target: RouteTarget) => void;
  onOpenFormation?: () => void;
  onOpenBag?: (category: BagCategory) => void;
}

const SORT_LABELS: Record<SortKey, string> = {
  power: '战力',
  level: '等级',
  rarity: '稀有度',
  star: '星级',
};
const SORT_ORDER: SortKey[] = ['power', 'level', 'rarity', 'star'];

/**
 * 门客列表页（M1-04）：
 * - 顶部 5 人编队栏 + 6 按钮工具栏 + 总等级条
 * - 列表视图（行内短按/长按加速连升 + 满上限变进阶 + 进度条）与网格视图（4×4 收集 + 魂合成）双态切换
 * - 阵营筛选 / 排序 / 仅看可升级 / 已上阵优先
 */
export class HeroTeamView {
  readonly root: Node;
  private store: PlayerStore;
  private deps: HeroTeamViewDeps;

  private selectedHeroId: string | null = null;
  private synthHeroId: string | null = null;
  private detailView: HeroDetailView | null = null;
  private batchStarPopup: BatchStarPopup | null = null;
  private factionFilter: FactionFilter = 'all';
  private sortKey: SortKey = 'power';
  private onlyUpgradable = false;
  private deployedFirst = true;
  private listPage = 0;

  // 局部刷新引用（避免普通升级/长按连升时整页 removeAllChildren 重建触发 WebGL 上下文压力）
  private lblTeamHeader: Label | null = null;
  private lblTotalLv: Label | null = null;
  private slotLvLabels = new Map<string, Label>();
  private rowUpdaters = new Map<string, () => boolean>();

  constructor(parent: Node, store: PlayerStore, deps: HeroTeamViewDeps) {
    this.store = store;
    this.deps = deps;
    this.root = createNode('HeroTeamView', 750, 1140, parent, 0, 45);
    this.render();
  }

  private get viewMode(): 'list' | 'grid' {
    return this.store.data.settings?.heroViewMode ?? 'list';
  }

  render(): void {
    destroyChildren(this.root);
    this.slotLvLabels.clear();
    this.rowUpdaters.clear();
    this.renderTeamPanel();
    this.renderToolbar();
    this.renderFilterBar();

    if (this.viewMode === 'list') {
      this.renderListView();
    } else {
      this.renderGridView();
    }

    if (this.selectedHeroId) {
      this.openHeroDetail(this.selectedHeroId);
    } else if (this.synthHeroId) {
      this.renderSynthModal(this.synthHeroId);
    }
  }

  private openHeroDetail(heroId: string): void {
    this.detailView?.destroy();
    const order = this.getFilteredHeroes(false).map((c) => c.id);
    this.detailView = new HeroDetailView(this.root.parent ?? this.root, this.store, {
      heroOrder: order.length > 0 ? order : Object.keys(this.store.data.heroes),
      initialHeroId: heroId,
      onToast: this.deps.onToast,
      modalQueue: this.deps.modalQueue,
      onRoute: (t) => {
        this.selectedHeroId = null;
        this.detailView?.destroy();
        this.detailView = null;
        this.deps.onRoute?.(t);
      },
      onOpenBatchStar: () => this.openBatchStarPopup(),
      onClose: () => {
        this.selectedHeroId = null;
        this.detailView?.destroy();
        this.detailView = null;
        this.render();
      },
    });
  }

  private openBatchStarPopup(): void {
    this.batchStarPopup?.destroy();
    this.batchStarPopup = new BatchStarPopup(
      this.root.parent ?? this.root,
      this.store,
      this.deps.onToast,
      () => {
        this.batchStarPopup = null;
        if (this.detailView) this.detailView.render();
        this.render();
      },
      this.deps.modalQueue,
    );
  }

  /** 1. 顶部 5 人上阵编队栏 */
  private renderTeamPanel(): void {
    const data = this.store.data;
    const bonds = this.store.getTeamBonds();

    const teamPanel = createNode('TeamPanel', 706, 186, this.root, 0, 458);
    drawBox(teamPanel, 706, 186, '#2B1B12', 16, '#A16207', 2, 240);

    this.lblTeamHeader = createLabel(
      `上阵编队 (${data.team.length}/5)  战力 ${formatNum(this.store.getTeamPower())}`,
      21,
      '#FEF08A',
      teamPanel,
      -100,
      70,
      440,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2.5,
      true,
    );

    const bestBtn = createButton('一键最强', 132, 36, '#0284C7', '#7DD3FC', teamPanel, 274, 70, () => {
      this.store.autoFillBestTeam();
      this.deps.onToast('已为你配置最强阵容');
      this.render();
    }, 17);
    bestBtn.name = 'BtnAutoBest';

    for (let i = 0; i < 5; i++) {
      const heroId = data.team[i];
      const sx = -268 + i * 134;
      const slot = createNode(`TeamSlot_${i}`, 118, 92, teamPanel, sx, 2);
      if (heroId && data.heroes[heroId]) {
        const cfg = HERO_MAP[heroId];
        const hs = data.heroes[heroId];
        drawBox(slot, 118, 92, '#3B2518', 12, RARITY_COLORS[cfg.rarity], 2.5);
        const ava = createNode('Avatar', 64, 64, slot, 0, 10);
        void ArtAssetManager.inst.applyToNode(ava, 'art_battle', `heroes/hero_${heroId}_avatar`);
        const slotLv = createLabel(
          `${cfg.name} Lv.${hs.level}`,
          13,
          '#FEF08A',
          slot,
          0,
          -32,
          112,
          Label.HorizontalAlign.CENTER,
          '#1C100B',
          2.5,
          true,
        );
        this.slotLvLabels.set(heroId, slotLv);
        bindThrottleClick(slot, () => {
          this.store.markHeroSeen(heroId);
          this.selectedHeroId = heroId;
          this.render();
        });
      } else {
        drawBox(slot, 118, 92, '#1E140E', 12, '#64748B', 1.5);
        createLabel('空位', 18, '#94A3B8', slot, 0, 0);
      }
    }

    const lore = this.store.getLoreBondSummary();
    const parts: string[] = [];
    if (bonds.activations.length > 0) parts.push(bonds.activations.map((b) => `${b.label}(${b.effectDesc})`).join(' · '));
    if (lore.activeList.length > 0) parts.push(`典故：${lore.activeList.map((l) => `${l.name}(${l.deployedCount}/3)`).join(' · ')}`);
    const bondSummary =
      parts.length > 0
        ? `已激活：${parts.join('  |  ')}`
        : '上阵同阵营或典故组合激活强力羁绊（点击查看）';
    const bondBar = createNode('BondBar', 680, 28, teamPanel, 0, -68);
    createLabel(bondSummary, 14, '#FDE047', bondBar, 0, 0, 670, Label.HorizontalAlign.CENTER, '#1C100B', 2);
    bindThrottleClick(bondBar, () => {
      new LoreBondPopup(this.root.parent ?? this.root, {
        store: this.store,
        onToast: this.deps.onToast,
        onChanged: () => this.render(),
      });
    });
  }

  /** 2. 顶部 6 按钮工具栏 + 总等级条 */
  private renderToolbar(): void {
    const bar = createNode('Toolbar', 706, 86, this.root, 0, 314);
    drawBox(bar, 706, 86, '#3B2518', 14, '#8C5B35', 1.5, 230);

    const tools: Array<{ key: string; label: string; short: string; color: string; onClick: () => void }> = [
      {
        key: 'func_formation',
        label: '布阵',
        short: '阵',
        color: '#38BDF8',
        onClick: () => {
          if (this.deps.onOpenFormation) this.deps.onOpenFormation();
          else this.deps.onToast('请在主城或门客页打开布阵');
        },
      },
      {
        key: 'tool_batch_star',
        label: '批量升星',
        short: '星',
        color: '#FBBF24',
        onClick: () => {
          if (this.store.data.maxClearedStage < 2) {
            this.deps.onToast('通关 1-2 后开启升星功能');
          } else {
            this.openBatchStarPopup();
          }
        },
      },
      {
        key: 'func_bag',
        label: '门客背包',
        short: '包',
        color: '#FB923C',
        onClick: () => {
          if (this.deps.onOpenBag) this.deps.onOpenBag('soul');
          else this.deps.onToast('请从主城打开背包');
        },
      },
      {
        key: 'tool_codex',
        label: '图鉴',
        short: '鉴',
        color: '#A78BFA',
        onClick: () => {
          new CodexPopup(this.root.parent ?? this.root, {
            store: this.store,
            onToast: this.deps.onToast,
            onChanged: () => this.render(),
          });
        },
      },
      {
        key: 'tool_bond',
        label: '羁绊',
        short: '绊',
        color: '#F472B6',
        onClick: () => {
          new LoreBondPopup(this.root.parent ?? this.root, {
            store: this.store,
            onToast: this.deps.onToast,
            onChanged: () => this.render(),
          });
        },
      },
      {
        key: 'tool_master',
        label: '门客大师',
        short: '师',
        color: '#FACC15',
        onClick: () => {
          new HeroMasterPopup(this.root.parent ?? this.root, {
            store: this.store,
            onToast: this.deps.onToast,
            onChanged: () => this.render(),
          });
        },
      },
    ];

    tools.forEach((t, i) => {
      const x = -285 + i * 114;
      const btn = createNode(`Tool_${t.key}`, 96, 76, bar, x, 0);
      btn.addComponent(ButtonFX);
      const iconBox = createNode('Icon', 48, 48, btn, 0, 10);
      const fb = createNode('Fb', 44, 44, iconBox, 0, 0);
      drawBox(fb, 44, 44, '#1E140E', 10, t.color, 2);
      createLabel(t.short, 20, t.color, fb, 0, 0, 40, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
      void ArtAssetManager.inst.applyToNode(iconBox, 'resources', `art/icons/${t.key}`, () => {
        if (fb.isValid) fb.active = false;
      });
      createLabel(t.label, 15, '#FFFFFF', btn, 0, -24, 96, Label.HorizontalAlign.CENTER, '#1C100B', 2.5, true);
      if (t.key === 'tool_bond' && this.store.getLoreBondSummary().totalClaimableGem > 0) {
        const dot = createNode('RedDot', 18, 18, btn, 32, 26);
        void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
      }
      if (t.key === 'tool_codex' && this.store.getCodexSummary().totalClaimableCount > 0) {
        const dot = createNode('RedDot', 18, 18, btn, 32, 26);
        void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
      }
      if (t.key === 'tool_master' && this.store.getHeroMasterSummary().totalClaimableStages > 0) {
        const dot = createNode('RedDot', 18, 18, btn, 32, 26);
        void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
      }
      bindThrottleClick(btn, t.onClick);
    });
  }

  /** 3. 总等级条 + 视图/阵营/排序/过滤栏 */
  private renderFilterBar(): void {
    const row1 = createNode('FilterRow1', 706, 40, this.root, 0, 246);
    const totalLv = calcTotalHeroLevel(this.store.data);
    this.lblTotalLv = createLabel(
      `总等级 ${totalLv}`,
      20,
      '#FEF08A',
      row1,
      -268,
      0,
      160,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2.5,
      true,
    );

    // 视图切换：列表 / 网格
    const isList = this.viewMode === 'list';
    const viewBtn = createNode('BtnViewMode', 112, 34, row1, -110, 0);
    viewBtn.addComponent(ButtonFX);
    drawBox(viewBtn, 112, 34, '#593320', 10, '#FEF08A', 1.8);
    createLabel(isList ? '切换网格' : '切换列表', 16, '#FFFFFF', viewBtn, 0, 0, 108, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
    bindThrottleClick(viewBtn, () => {
      this.listPage = 0;
      this.store.setHeroViewMode(isList ? 'grid' : 'list');
      this.render();
    });

    // 排序循环按钮
    const sortBtn = createNode('BtnSort', 118, 34, row1, 18, 0);
    sortBtn.addComponent(ButtonFX);
    drawBox(sortBtn, 118, 34, '#3B2518', 10, '#D4A36A', 1.5);
    createLabel(`排序:${SORT_LABELS[this.sortKey]}`, 15, '#FEF08A', sortBtn, 0, 0, 114, Label.HorizontalAlign.CENTER, '#1C100B', 2);
    bindThrottleClick(sortBtn, () => {
      const idx = (SORT_ORDER.indexOf(this.sortKey) + 1) % SORT_ORDER.length;
      this.sortKey = SORT_ORDER[idx];
      this.listPage = 0;
      this.render();
    });

    // 仅看可升级勾选
    const upgBtn = createNode('BtnOnlyUpg', 132, 34, row1, 154, 0);
    drawBox(upgBtn, 132, 34, this.onlyUpgradable ? '#166534' : '#3B2518', 10, this.onlyUpgradable ? '#86EFAC' : '#8C5B35', 1.5);
    createLabel(`${this.onlyUpgradable ? '✓' : '○'} 仅可升级`, 15, '#FFFFFF', upgBtn, 0, 0, 126, Label.HorizontalAlign.CENTER, '#1C100B', 2);
    bindThrottleClick(upgBtn, () => {
      this.onlyUpgradable = !this.onlyUpgradable;
      this.listPage = 0;
      this.render();
    });

    // 已上阵优先勾选
    const depBtn = createNode('BtnDeployedFirst', 112, 34, row1, 286, 0);
    drawBox(depBtn, 112, 34, this.deployedFirst ? '#1E3A8A' : '#3B2518', 10, this.deployedFirst ? '#7DD3FC' : '#8C5B35', 1.5);
    createLabel(`${this.deployedFirst ? '✓' : '○'} 阵置顶`, 15, '#FFFFFF', depBtn, 0, 0, 106, Label.HorizontalAlign.CENTER, '#1C100B', 2);
    bindThrottleClick(depBtn, () => {
      this.deployedFirst = !this.deployedFirst;
      this.listPage = 0;
      this.render();
    });

    // 第 2 行：5 个阵营过滤页签
    const row2 = createNode('FilterRow2', 706, 36, this.root, 0, 202);
    const factions: Array<{ key: FactionFilter; label: string }> = [
      { key: 'all', label: '全部' },
      { key: 'immortal', label: '仙神' },
      { key: 'demon', label: '妖灵' },
      { key: 'general', label: '名将' },
      { key: 'strategist', label: '奇谋' },
    ];
    factions.forEach((f, idx) => {
      const sel = this.factionFilter === f.key;
      const tab = createNode(`Fac_${f.key}`, 130, 32, row2, -276 + idx * 138, 0);
      drawBox(tab, 130, 32, sel ? '#D97706' : '#2B1B12', 10, sel ? '#FEF08A' : '#8C5B35', 1.5);
      createLabel(f.label, 16, sel ? '#FEF08A' : '#CBD5E1', tab, 0, 0, 120, Label.HorizontalAlign.CENTER, '#1C100B', 2, sel);
      bindThrottleClick(tab, () => {
        this.factionFilter = f.key;
        this.listPage = 0;
        this.render();
      });
    });
  }

  private isHeroUpgradable(heroId: string): boolean {
    const hs = this.store.data.heroes[heroId];
    if (!hs) return false;
    const coin = this.store.resources.get('coin');
    if (needsTierBreakthrough(hs)) {
      const c = getTierBreakCost(hs.tier);
      return coin >= c.coin && this.store.resources.get('tier_token') >= c.tierToken;
    }
    const c = getHeroLevelUpCost(hs.level);
    return coin >= c.coin && this.store.resources.get('food') >= c.food;
  }

  private getFilteredHeroes(includeUnowned: boolean): HeroConfig[] {
    const data = this.store.data;
    const rOrder = { SSR: 3, SR: 2, R: 1 };

    let list = HERO_CONFIGS.filter((cfg) => {
      if (this.factionFilter !== 'all' && cfg.faction !== this.factionFilter) return false;
      const owned = Boolean(data.heroes[cfg.id]);
      if (!includeUnowned && !owned) return false;
      if (this.onlyUpgradable && !this.isHeroUpgradable(cfg.id)) return false;
      return true;
    });

    list.sort((a, b) => {
      const hsA = data.heroes[a.id];
      const hsB = data.heroes[b.id];
      if (Boolean(hsA) !== Boolean(hsB)) return hsA ? -1 : 1;

      if (this.deployedFirst) {
        const idxA = data.team.indexOf(a.id);
        const idxB = data.team.indexOf(b.id);
        const depA = idxA >= 0 ? 1 : 0;
        const depB = idxB >= 0 ? 1 : 0;
        if (depA !== depB) return depB - depA;
        if (depA && depB && idxA !== idxB) return idxA - idxB;
      }

      if (hsA && hsB) {
        if (this.sortKey === 'power') return calcHeroPower(hsB) - calcHeroPower(hsA);
        if (this.sortKey === 'level') return hsB.level - hsA.level;
        if (this.sortKey === 'star') return hsB.stars - hsA.stars;
      }
      return rOrder[b.rarity] - rOrder[a.rarity];
    });

    return list;
  }

  /** 4A. 列表视图（高效养成：行内短按/长按连升 + 满上限变进阶） */
  private renderListView(): void {
    const panel = createNode('HeroListPanel', 706, 700, this.root, 0, -174);
    drawBox(panel, 706, 700, '#1E140E', 16, '#8C5B35', 2, 235);

    const heroes = this.getFilteredHeroes(false);
    if (heroes.length === 0) {
      createLabel('暂无符合条件的已拥有门客', 22, '#94A3B8', panel, 0, 20);
      return;
    }

    const pageSize = 5;
    const totalPages = Math.max(1, Math.ceil(heroes.length / pageSize));
    this.listPage = Math.max(0, Math.min(totalPages - 1, this.listPage));
    const slice = heroes.slice(this.listPage * pageSize, (this.listPage + 1) * pageSize);

    slice.forEach((cfg, idx) => {
      const hs = this.store.data.heroes[cfg.id];
      if (!hs) return;
      const inTeam = this.store.data.team.includes(cfg.id);
      const y = 266 - idx * 124;

      const row = createNode(`Row_${cfg.id}`, 674, 112, panel, 0, y);
      drawBox(row, 674, 112, '#2B1B12', 14, inTeam ? '#4ADE80' : RARITY_COLORS[cfg.rarity], inTeam ? 2.5 : 1.8);

      // 头像（点击进详情）
      const ava = createNode('Avatar', 84, 84, row, -276, 0);
      drawBox(ava, 84, 84, '#1E293B', 10, RARITY_COLORS[cfg.rarity], 2);
      void ArtAssetManager.inst.applyToNode(ava, 'art_battle', `heroes/hero_${cfg.id}_avatar`);
      bindThrottleClick(ava, () => {
        this.store.markHeroSeen(cfg.id);
        this.selectedHeroId = cfg.id;
        this.render();
      });

      // 阵营小徽章
      const facBadge = createNode('FacIcon', 26, 26, ava, -30, 30);
      void ArtAssetManager.inst.applyToNode(facBadge, 'resources', `art/icons/faction_${cfg.faction}`);

      // 中部信息：名称+阶数 / 战力 / 等级与阶位进度条
      const tierStr = hs.tier > 0 ? ` +${hs.tier}` : '';
      createLabel(
        `${cfg.name}${tierStr}  ${'★'.repeat(hs.stars)}${inTeam ? ' [阵]' : ''}`,
        20,
        '#FFFFFF',
        row,
        -46,
        32,
        340,
        Label.HorizontalAlign.LEFT,
        '#1C100B',
        2.5,
        true,
      );

      const power = calcHeroPower(hs);
      const maxLv = getHeroMaxLevel(hs.tier);
      const prevCap = hs.tier === 0 ? 1 : getHeroMaxLevel(hs.tier - 1);
      const ratio = Math.max(0, Math.min(1, (hs.level - prevCap) / Math.max(1, maxLv - prevCap)));

      const lblStat = createLabel(
        `战力 ${formatNum(power)}   Lv.${hs.level}/${maxLv}`,
        17,
        '#FEF08A',
        row,
        -46,
        2,
        340,
        Label.HorizontalAlign.LEFT,
        '#1C100B',
        2,
      );

      // 离下次进阶进度条
      const barBg = createNode('ProgBg', 310, 14, row, -62, -30);
      drawBox(barBg, 310, 14, '#0F172A', 7, '#64748B', 1);
      const fillW = Math.max(12, Math.round(306 * ratio));
      const barFill = createNode('ProgFill', fillW, 10, barBg, -153 + fillW / 2, 0);
      drawBox(barFill, fillW, 10, ratio >= 1 ? '#22C55E' : '#F59E0B', 5);

      // 右侧【升级】/【进阶】按钮（短按防连点，长按加速连升）
      const needTier = needsTierBreakthrough(hs);
      const canAfford = this.isHeroUpgradable(cfg.id);
      const actBtn = createNode('BtnAct', 168, 76, row, 232, 0);
      if (idx === 0) GuideTargetRegistry.register('hero_upgrade_first', actBtn);
      actBtn.addComponent(ButtonFX);

      if (needTier) {
        const c = getTierBreakCost(hs.tier);
        drawBox(actBtn, 168, 76, canAfford ? '#16A34A' : '#475569', 12, canAfford ? '#86EFAC' : '#94A3B8', 2);
        createLabel('进 阶', 22, '#FFFFFF', actBtn, 0, 14, 160, Label.HorizontalAlign.CENTER, '#14532D', 2.5, true);
        createLabel(
          `${formatNum(c.coin)}铜 ${c.tierToken}符`,
          14,
          '#FEF08A',
          actBtn,
          0,
          -18,
          162,
          Label.HorizontalAlign.CENTER,
          '#1C100B',
          2,
        );
        bindThrottleClick(actBtn, () => this.handleUpgradeAction(cfg.id, false));
      } else {
        const c = getHeroLevelUpCost(hs.level);
        drawBox(actBtn, 168, 76, canAfford ? '#0284C7' : '#475569', 12, canAfford ? '#7DD3FC' : '#94A3B8', 2);
        createLabel('升 级', 22, '#FFFFFF', actBtn, 0, 14, 160, Label.HorizontalAlign.CENTER, '#0C4A6E', 2.5, true);
        const lblCost = createLabel(
          `${formatNum(c.coin)}铜 ${formatNum(c.food)}粮`,
          14,
          '#FEF08A',
          actBtn,
          0,
          -18,
          162,
          Label.HorizontalAlign.CENTER,
          '#1C100B',
          2,
        );
        // 局部刷新闭包：普通升级仅原地更新文本与进度条，不销毁重建整页；进入进阶态时返回 false 触发整页刷新
        this.rowUpdaters.set(cfg.id, () => {
          const curHs = this.store.data.heroes[cfg.id];
          if (!curHs || needsTierBreakthrough(curHs) || !lblStat.isValid || !lblCost.isValid) {
            return false;
          }
          const curMax = getHeroMaxLevel(curHs.tier);
          const curPrev = curHs.tier === 0 ? 1 : getHeroMaxLevel(curHs.tier - 1);
          const curRatio = Math.max(0, Math.min(1, (curHs.level - curPrev) / Math.max(1, curMax - curPrev)));
          lblStat.string = `战力 ${formatNum(calcHeroPower(curHs))}   Lv.${curHs.level}/${curMax}`;
          const nextCost = getHeroLevelUpCost(curHs.level);
          lblCost.string = `${formatNum(nextCost.coin)}铜 ${formatNum(nextCost.food)}粮`;
          const nw = Math.max(12, Math.round(306 * curRatio));
          if (barFill.isValid) {
            barFill.setPosition(-153 + nw / 2, 0, 0);
            drawBox(barFill, nw, 10, curRatio >= 1 ? '#22C55E' : '#F59E0B', 5);
          }
          if (actBtn.isValid) {
            const afford = this.isHeroUpgradable(cfg.id);
            drawBox(actBtn, 168, 76, afford ? '#0284C7' : '#475569', 12, afford ? '#7DD3FC' : '#94A3B8', 2);
          }
          return true;
        });
        // 接入 M0-02 长按加速连升（0.4s -> 0.12s -> 0.06s）
        bindLongPressRepeat(
          actBtn,
          () => this.handleUpgradeAction(cfg.id, true),
          () => this.handleUpgradeAction(cfg.id, false),
        );
      }
    });

    // 分页条（超过 5 人时显示）
    if (totalPages > 1) {
      createButton('上一页', 120, 38, '#593320', '#D4A36A', panel, -140, -320, () => {
        if (this.listPage > 0) {
          this.listPage -= 1;
          this.render();
        }
      }, 16);
      createLabel(`${this.listPage + 1} / ${totalPages}`, 18, '#FEF08A', panel, 0, -320);
      createButton('下一页', 120, 38, '#593320', '#D4A36A', panel, 140, -320, () => {
        if (this.listPage < totalPages - 1) {
          this.listPage += 1;
          this.render();
        }
      }, 16);
    }
  }

  /** 局部更新头部战力、总等级与当前英雄行，避免整页销毁重建 */
  private refreshHeroUpgradeLight(heroId: string): boolean {
    if (this.lblTeamHeader && this.lblTeamHeader.isValid) {
      this.lblTeamHeader.string = `上阵编队 (${this.store.data.team.length}/5)  战力 ${formatNum(this.store.getTeamPower())}`;
    }
    if (this.lblTotalLv && this.lblTotalLv.isValid) {
      this.lblTotalLv.string = `总等级 ${calcTotalHeroLevel(this.store.data)}`;
    }
    const slotLbl = this.slotLvLabels.get(heroId);
    const hs = this.store.data.heroes[heroId];
    const cfg = HERO_MAP[heroId];
    if (slotLbl && slotLbl.isValid && hs && cfg) {
      slotLbl.string = `${cfg.name} Lv.${hs.level}`;
    }
    const rowUpdater = this.rowUpdaters.get(heroId);
    return rowUpdater ? rowUpdater() : false;
  }

  /** 执行单次升级/进阶；返回 true 表示允许长按继续连击 */
  private handleUpgradeAction(heroId: string, isLongPressTick: boolean): boolean {
    const hs = this.store.data.heroes[heroId];
    if (!hs) return false;
    // 长按连升到阶位上限时自动停止，不自动帮玩家扣将符进阶
    if (isLongPressTick && needsTierBreakthrough(hs)) {
      this.deps.onToast('已达当前阶位上限，请点击「进阶」突破');
      this.render();
      return false;
    }

    const res = this.store.upgradeHero(heroId);
    if (res.ok) {
      AudioManager.inst.playSfx('sfx_levelup', 0.7);
      if (res.action === 'tier') {
        if (res.tierUnlockNote) {
          this.deps.modalQueue?.showRule({
            title: `进阶突破 +${this.store.data.heroes[heroId].tier} 阶`,
            content: res.tierUnlockNote,
          });
        }
        this.render();
        return false;
      }
      // 普通升级优先走局部刷新；若已满当前阶位需切换为「进阶」按钮态再全量重绘一次
      if (!this.refreshHeroUpgradeLight(heroId)) {
        this.render();
      }
      return !needsTierBreakthrough(this.store.data.heroes[heroId]);
    }

    if (isLongPressTick) {
      this.deps.onToast(res.message);
      this.render();
      return false;
    }

    // 短按资源不足 -> 拉起 M0-02 通用获取途径弹窗
    if (res.missingId && this.deps.modalQueue) {
      this.deps.modalQueue.showResourceShortage({
        resourceId: res.missingId,
        currentAmount: res.currentAmount ?? 0,
        requiredAmount: res.requiredAmount ?? 0,
        maxClearedStage: this.store.data.maxClearedStage,
        onRoute: (target) => this.deps.onRoute?.(target),
      });
    } else {
      this.deps.onToast(res.message);
    }
    return false;
  }

  /** 4B. 网格视图（4×4 全图鉴收集 + 未拥有魂合成） */
  private renderGridView(): void {
    const gridPanel = createNode('HeroGrid', 706, 700, this.root, 0, -174);
    drawBox(gridPanel, 706, 700, '#1E140E', 16, '#8C5B35', 2, 235);

    const sorted = this.getFilteredHeroes(true);
    if (sorted.length === 0) {
      createLabel('暂无符合条件的门客', 22, '#94A3B8', gridPanel, 0, 20);
      return;
    }

    sorted.slice(0, 16).forEach((cfg, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const x = -252 + col * 168;
      const y = 252 - row * 168;
      const hs = this.store.data.heroes[cfg.id];
      const inTeam = this.store.data.team.includes(cfg.id);
      const soulHave = this.store.resources.get(`soul_${cfg.id}`);
      const soulNeed = getHeroSynthSoulCost(cfg.rarity);
      const canSynth = !hs && soulHave >= soulNeed;

      const card = createNode(`Hero_${cfg.id}`, 156, 156, gridPanel, x, y);
      const borderHex = inTeam ? '#4ADE80' : canSynth ? '#FACC15' : hs ? RARITY_COLORS[cfg.rarity] : '#475569';
      drawBox(card, 156, 156, hs ? '#2B1B12' : '#14110F', 14, borderHex, inTeam || canSynth ? 3 : 2, hs ? 255 : 185);

      const ava = createNode('Avatar', 88, 88, card, 0, 16);
      void ArtAssetManager.inst.applyToNode(ava, 'art_battle', `heroes/hero_${cfg.id}_avatar`);

      const topTag = createNode('Tag', 142, 22, card, 0, 62);
      drawBox(topTag, 142, 22, '#090D1A', 6, undefined, 0, 195);
      createLabel(
        `${cfg.rarity} · ${FACTION_META[cfg.faction].name}`,
        13,
        hs ? FACTION_META[cfg.faction].colorHex : '#94A3B8',
        topTag,
        0,
        0,
      );
      createLabel(cfg.name, 18, hs ? '#FFFFFF' : '#94A3B8', card, 0, -34, 150, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
      if (hs) {
        createLabel(
          `Lv.${hs.level} ${'★'.repeat(hs.stars)}${inTeam ? '·阵' : ''}`,
          13,
          inTeam ? '#4ADE80' : '#FDE047',
          card,
          0,
          -56,
        );
      } else {
        createLabel(
          canSynth ? `可合成 (${soulHave}/${soulNeed})` : `魂 ${soulHave}/${soulNeed}`,
          13,
          canSynth ? '#FACC15' : '#94A3B8',
          card,
          0,
          -56,
        );
      }

      bindThrottleClick(card, () => {
        if (hs) {
          this.store.markHeroSeen(cfg.id);
          this.selectedHeroId = cfg.id;
        } else {
          this.synthHeroId = cfg.id;
        }
        this.render();
      });
    });
  }

  /** 未拥有英雄「获取途径与魂合成」弹窗（HERO-42 / HERO-43） */
  private renderSynthModal(heroId: string): void {
    const cfg = HERO_MAP[heroId];
    if (!cfg) return;
    const have = this.store.resources.get(`soul_${heroId}`);
    const need = getHeroSynthSoulCost(cfg.rarity);
    const canSynth = have >= need;

    const mask = createNode('SynthMask', 750, 1334, this.root, 0, -45);
    drawBox(mask, 750, 1334, '#020617', 0, undefined, 0, 195);
    mask.on(Node.EventType.TOUCH_END, () => {
      this.synthHeroId = null;
      this.render();
    });

    const box = createNode('SynthBox', 540, 380, mask, 0, 20);
    drawBox(box, 540, 380, '#2B1B12', 18, RARITY_COLORS[cfg.rarity], 3);
    box.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    createLabel(`${cfg.rarity} · ${cfg.name}`, 28, RARITY_COLORS[cfg.rarity], box, 0, 138, 480, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createLabel(
      `阵营：${FACTION_META[cfg.faction].name}  |  定位：${ROLE_LABELS[cfg.role]}`,
      19,
      '#CBD5E1',
      box,
      0,
      96,
    );
    createLabel(`英雄魂进度：${have} / ${need}`, 24, canSynth ? '#86EFAC' : '#FEF08A', box, 0, 24);
    createLabel('可通过「招贤招募」重复转化或「阵营商店」兑换获取本体魂', 17, '#94A3B8', box, 0, -24, 460);

    createButton(
      canSynth ? '魂合成解锁' : `魂不足 (${have}/${need})`,
      210,
      62,
      canSynth ? '#16A34A' : '#475569',
      canSynth ? '#86EFAC' : '#94A3B8',
      box,
      -120,
      -116,
      () => {
        const res = this.store.synthesizeHero(heroId);
        if (res.ok) {
          AudioManager.inst.playSfx('sfx_victory', 0.8);
          this.synthHeroId = null;
        }
        this.deps.onToast(res.message);
        this.render();
      },
      20,
    );

    createButton('前往招贤', 210, 62, '#D97706', '#FEF08A', box, 120, -116, () => {
      this.synthHeroId = null;
      this.deps.onRoute?.('gacha');
    }, 20);
  }

  destroy(): void {
    this.detailView?.destroy();
    this.batchStarPopup?.destroy();
    this.root.destroy();
  }
}
