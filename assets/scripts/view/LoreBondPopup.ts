import { Label, Node, UIOpacity, Vec3 } from 'cc';
import { FACTION_META, HERO_MAP } from '../core/configs/HeroConfigs.ts';
import { LORE_BOND_CONFIGS } from '../core/configs/LoreBondConfigs.ts';
import { evaluateTeamBonds } from '../core/meta/BondSystem.ts';
import type { FactionId, LoreBondConfig } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ButtonFX, ConfettiLayer } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import {
  bindThrottleClick,
  createButton,
  createLabel,
  createNode,
  destroyChildren,
  drawBox,
  RARITY_COLORS,
} from './UIKit';

type BondTab = 'lore' | 'faction';

export interface LoreBondPopupOptions {
  store: PlayerStore;
  previewTeamIds?: string[];
  onToast: (msg: string) => void;
  onChanged?: () => void;
}

/**
 * 《羁绊与典故总览》弹窗（M3-3.1）：
 * - 顶部永久收藏总加成 + 【一键领取】元宝激活礼
 * - 【典故羁绊 (6)】/【阵营羁绊 (4)】双页签切换
 * - 每页展示 3 张典故卡（共 2 页），含成员头像、2/3 人效果、收藏 3 阶进度与单套领奖
 */
export class LoreBondPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: LoreBondPopupOptions;
  private tab: BondTab = 'lore';
  private page = 0;

  constructor(parent: Node, opts: LoreBondPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    this.root = createNode('LoreBondPopup', 750, 1334, parent, 0, 0);
    this.render();
  }

  close(): void {
    if (this.root.isValid) this.root.destroy();
  }

  render(): void {
    destroyChildren(this.root);

    // 遮罩层（拦截点击防穿透）
    const mask = createNode('Mask', 750, 1334, this.root, 0, 0);
    drawBox(mask, 750, 1334, '#000000', 0, undefined, 0, 185);
    mask.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    // 主面板
    const panel = createNode('Panel', 706, 1080, this.root, 0, 10);
    drawBox(panel, 706, 1080, '#241610', 22, '#D4A36A', 2.5, 250);

    // 标题栏 + 关闭按钮
    createLabel('羁 绊 与 典 故', 28, '#FEF08A', panel, 0, 496, 360, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 496, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.close();
    }, 22);

    const previewIds = this.opts.previewTeamIds ?? this.store.data.team;
    const loreSummary = this.store.getLoreBondSummary(previewIds);
    const factionSummary = evaluateTeamBonds(previewIds);

    // 顶部永久收藏总览条 + 【一键领取】
    const sumBar = createNode('CollectionSummaryBar', 666, 78, panel, 0, 424);
    drawBox(sumBar, 666, 78, '#1B110C', 14, '#B88B5A', 1.5, 240);
    const atkPctStr = `${Math.round(loreSummary.collectionAtkPct * 100)}%`;
    const wallPctStr = `${Math.round(loreSummary.collectionWallHpPct * 100)}%`;
    createLabel(
      `永久收藏总加成：全队攻击 +${atkPctStr}   城墙血量 +${wallPctStr}`,
      18,
      '#86EFAC',
      sumBar,
      -80,
      14,
      470,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2,
      true,
    );
    createLabel(
      `上阵已激活典故：${loreSummary.activeList.length}/${LORE_BOND_CONFIGS.length}   待领激活礼：${loreSummary.totalClaimableGem} 元宝`,
      15,
      '#FDE68A',
      sumBar,
      -80,
      -15,
      470,
      Label.HorizontalAlign.LEFT,
    );

    const hasClaimable = loreSummary.totalClaimableGem > 0;
    const claimAllBtn = createButton(
      hasClaimable ? `一键领 +${loreSummary.totalClaimableGem}` : '已领齐',
      154,
      46,
      hasClaimable ? '#15803D' : '#475569',
      hasClaimable ? '#FEF08A' : '#CBD5E1',
      sumBar,
      240,
      0,
      () => {
        if (!hasClaimable) {
          this.opts.onToast('当前暂无可领取的典故激活奖励');
          return;
        }
        const res = this.store.claimAllLoreCollectionRewards();
        if (res.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.85);
          ConfettiLayer.burst(this.root, new Vec3(0, 420, 0), 26);
          this.opts.onToast(res.message);
          this.opts.onChanged?.();
          this.render();
        }
      },
      16,
    );
    if (hasClaimable) {
      const dot = createNode('Dot', 18, 18, claimAllBtn, 68, 18);
      void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
    }

    // 双子页签：【典故羁绊 (6)】 / 【阵营羁绊 (4)】
    const tabs: Array<{ id: BondTab; label: string; x: number }> = [
      { id: 'lore', label: `典故羁绊 (${LORE_BOND_CONFIGS.length})`, x: -168 },
      { id: 'faction', label: `阵营羁绊 (4)`, x: 168 },
    ];
    tabs.forEach((t) => {
      const active = this.tab === t.id;
      const btn = createNode(`Tab_${t.id}`, 320, 46, panel, t.x, 348);
      btn.addComponent(ButtonFX);
      drawBox(btn, 320, 46, active ? '#B45309' : '#3B2518', 12, active ? '#FEF08A' : '#8C5B35', active ? 2.2 : 1.2);
      createLabel(t.label, 18, active ? '#FEF08A' : '#E2E8F0', btn, 0, 0, 300, Label.HorizontalAlign.CENTER, '#1C100B', 2, active);
      bindThrottleClick(btn, () => {
        if (this.tab === t.id) return;
        AudioManager.inst.playSfx('sfx_click', 0.65);
        this.tab = t.id;
        this.render();
      });
    });

    if (this.tab === 'lore') {
      this.renderLoreTab(panel, previewIds, loreSummary);
    } else {
      this.renderFactionTab(panel, factionSummary);
    }
  }

  private renderLoreTab(
    panel: Node,
    previewIds: string[],
    loreSummary: ReturnType<PlayerStore['getLoreBondSummary']>,
  ): void {
    const pageSize = 3;
    const totalPages = Math.ceil(LORE_BOND_CONFIGS.length / pageSize);
    this.page = Math.max(0, Math.min(totalPages - 1, this.page));
    const slice = LORE_BOND_CONFIGS.slice(this.page * pageSize, (this.page + 1) * pageSize);
    const teamSet = new Set(previewIds.filter(Boolean));

    slice.forEach((cfg, idx) => {
      const act = loreSummary.activations.find((a) => a.id === cfg.id)!;
      const col = loreSummary.collections.find((c) => c.id === cfg.id)!;
      const cy = 194 - idx * 246;
      this.renderLoreCard(panel, cfg, act, col, teamSet, cy);
    });

    // 底部分页栏
    createButton('◀ 上一页', 140, 42, this.page > 0 ? '#593320' : '#334155', '#FEF08A', panel, -190, -488, () => {
      if (this.page <= 0) return;
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.page -= 1;
      this.render();
    }, 16);
    createLabel(`第 ${this.page + 1} / ${totalPages} 页`, 18, '#FDE68A', panel, 0, -488, 160, Label.HorizontalAlign.CENTER);
    createButton('下一页 ▶', 140, 42, this.page < totalPages - 1 ? '#593320' : '#334155', '#FEF08A', panel, 190, -488, () => {
      if (this.page >= totalPages - 1) return;
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.page += 1;
      this.render();
    }, 16);
  }

  private renderLoreCard(
    panel: Node,
    cfg: LoreBondConfig,
    act: ReturnType<PlayerStore['getLoreBondSummary']>['activations'][number],
    col: ReturnType<PlayerStore['getLoreBondSummary']>['collections'][number],
    teamSet: Set<string>,
    cy: number,
  ): void {
    const isActive = act.tier > 0;
    const card = createNode(`LoreCard_${cfg.id}`, 666, 230, panel, 0, cy);
    drawBox(card, 666, 230, '#2F1E16', 16, isActive ? '#FACC15' : '#8C5B35', isActive ? 2.4 : 1.4, 240);

    // 标题行
    createLabel(cfg.name, 22, '#FEF08A', card, -190, 90, 260, Label.HorizontalAlign.LEFT, '#1C100B', 2.5, true);
    const statusTxt =
      act.tier >= 3
        ? `上阵 ${act.deployedCount}/3 · 满档激活`
        : act.tier === 2
          ? `上阵 ${act.deployedCount}/3 · 已激活`
          : `上阵 ${act.deployedCount}/3 · 未激活`;
    createLabel(
      statusTxt,
      16,
      act.tier >= 3 ? '#4ADE80' : act.tier === 2 ? '#FDE047' : '#94A3B8',
      card,
      195,
      90,
      240,
      Label.HorizontalAlign.RIGHT,
      '#1C100B',
      2,
      isActive,
    );

    // 典故简介
    createLabel(cfg.storyDesc, 13, '#D6D3D1', card, 0, 64, 628, Label.HorizontalAlign.LEFT);

    // 左侧 3 名成员头像
    cfg.heroIds.forEach((hid, i) => {
      const hCfg = HERO_MAP[hid];
      const hs = this.store.data.heroes[hid];
      const deployed = teamSet.has(hid);
      const hx = -268 + i * 96;
      const box = createNode(`Mem_${hid}`, 84, 92, card, hx, -2);
      drawBox(box, 84, 92, hs ? '#3B2518' : '#1E140E', 10, deployed ? '#4ADE80' : hs ? RARITY_COLORS[hCfg.rarity] : '#475569', deployed ? 2.5 : 1.5);
      const ava = createNode('Ava', 54, 54, box, 0, 12);
      void ArtAssetManager.inst.applyToNode(ava, 'art_battle', `heroes/hero_${hid}_avatar`);
      if (!hs) {
        const op = ava.addComponent(UIOpacity);
        op.opacity = 110;
      }
      createLabel(hCfg?.name ?? hid, 12, hs ? '#FFFFFF' : '#94A3B8', box, 0, -24, 80, Label.HorizontalAlign.CENTER, '#1C100B', 2);
      createLabel(
        hs ? `${hs.stars}★` : '未拥有',
        11,
        hs ? '#FACC15' : '#64748B',
        box,
        0,
        -38,
        80,
        Label.HorizontalAlign.CENTER,
      );
      if (deployed) {
        const tag = createNode('Tag', 36, 18, box, 22, 34);
        drawBox(tag, 36, 18, '#15803D', 6);
        createLabel('出战', 11, '#FFFFFF', tag, 0, 0, 34, Label.HorizontalAlign.CENTER);
      }
    });

    // 右侧战斗羁绊档位效果
    createLabel(
      `[2人] ${cfg.tier2Desc}`,
      15,
      act.tier >= 2 ? '#4ADE80' : '#CBD5E1',
      card,
      152,
      20,
      340,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2,
      act.tier >= 2,
    );
    createLabel(
      `[3人] ${cfg.tier3Desc}`,
      15,
      act.tier >= 3 ? '#FACC15' : '#94A3B8',
      card,
      152,
      -6,
      340,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2,
      act.tier >= 3,
    );

    // 底部收藏加成 + 领奖按钮
    const nextTier = cfg.collectionTiers.find((t) => t.tier > col.achievedTier);
    const colDesc =
      col.achievedTier > 0
        ? `收藏 ${col.achievedTier}/3 阶（攻+${Math.round(col.atkPct * 100)}% 墙+${Math.round(col.wallHpPct * 100)}%）${nextTier ? ` · 下阶需：${nextTier.label}` : ' · 已满阶'}`
        : `收藏 0/3 阶（收集 ${col.ownedCount}/${col.totalMembers} · ${col.totalStars}★）· 1阶需：${cfg.collectionTiers[0].label}`;
    createLabel(colDesc, 13, '#7DD3FC', card, -76, -80, 470, Label.HorizontalAlign.LEFT);

    const canClaim = col.claimableGem > 0;
    const btnTxt = canClaim
      ? `领 +${col.claimableGem}💎`
      : col.achievedTier >= 3
        ? '已满阶'
        : `未达标`;
    const claimBtn = createButton(
      btnTxt,
      138,
      36,
      canClaim ? '#15803D' : '#334155',
      canClaim ? '#FEF08A' : '#94A3B8',
      card,
      248,
      -80,
      () => {
        if (!canClaim) {
          this.opts.onToast(col.achievedTier >= 3 ? '该典故收藏奖励已全部领取' : '收集更多成员或升星即可解锁激活礼');
          return;
        }
        const res = this.store.claimLoreCollectionReward(cfg.id);
        if (res.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.85);
          ConfettiLayer.burst(this.root, new Vec3(248, cy - 80, 0), 18);
          this.opts.onToast(res.message);
          this.opts.onChanged?.();
          this.render();
        }
      },
      14,
    );
    if (canClaim) {
      const dot = createNode('Dot', 16, 16, claimBtn, 60, 14);
      void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
    }
  }

  private renderFactionTab(panel: Node, factionSummary: ReturnType<typeof evaluateTeamBonds>): void {
    const factions: Array<{ id: FactionId; tiers: string }> = [
      { id: 'immortal', tiers: '2人：大招CD -8%\n3人：主动技CD -15%\n4人：大招后3s全队攻速 +20%' },
      { id: 'demon', tiers: '2人：毒烧时长 +30%\n3人：毒烧伤害 +30%\n4人：毒烧死亡爆裂 80% 攻击并扩散' },
      { id: 'general', tiers: '2人：暴击率 +10%\n3人：暴击伤害 +30%\n4人：对 <30% 血量敌人增伤 +40%' },
      { id: 'strategist', tiers: '2人：技能范围 +15%\n3人：控场效果 +20% 且时长 +1s\n4人：每4次主动技减大招CD 3s' },
    ];

    factions.forEach((f, idx) => {
      const meta = FACTION_META[f.id];
      const count = factionSummary.counts[f.id] ?? 0;
      const act = factionSummary.activations.find((a) => a.faction === f.id);
      const cy = 224 - idx * 176;
      const card = createNode(`FacCard_${f.id}`, 666, 160, panel, 0, cy);
      drawBox(card, 666, 160, '#2F1E16', 16, act ? meta.colorHex : '#8C5B35', act ? 2.5 : 1.4, 240);
      createLabel(`${meta.name}阵营（上阵 ${count} 人）`, 22, meta.colorHex, card, -140, 52, 360, Label.HorizontalAlign.LEFT, '#1C100B', 2.5, true);
      createLabel(
        act ? `已激活 ${act.tier} 人档` : '未激活（需 ≥ 2 人）',
        16,
        act ? '#4ADE80' : '#94A3B8',
        card,
        200,
        52,
        220,
        Label.HorizontalAlign.RIGHT,
      );
      createLabel(f.tiers, 16, '#F8FAFC', card, 0, -14, 620, Label.HorizontalAlign.LEFT);
    });
  }
}
