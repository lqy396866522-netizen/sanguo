import { Label, Node, UIOpacity, Vec3 } from 'cc';
import {
  ENEMY_WEAKNESS_TABLE,
  HERO_CODEX_FIRST_GEM,
  HERO_CODEX_MILESTONES,
} from '../core/configs/CodexConfigs.ts';
import { FACTION_META, HERO_CONFIGS, HERO_MAP, ROLE_LABELS } from '../core/configs/HeroConfigs.ts';
import { ARCHETYPE_BOUNDS, MONSTER_TEMPLATES } from '../core/configs/MonsterConfigs.ts';
import type { MonsterId } from '../core/types.ts';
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

type CodexTab = 'hero' | 'enemy';

export interface CodexPopupOptions {
  store: PlayerStore;
  onToast: (msg: string) => void;
  onChanged?: () => void;
}

/**
 * 《英雄与敌人图鉴》弹窗（M3-3.2）：
 * - 【英雄图鉴 (16)】：阵营收集加成摘要 + 4/8/12/16 里程碑 + 首次获得激活礼
 * - 【敌人弱点 (20)】：8 原型与 20 怪弱点/克制推荐 + 章节解锁 + 首次遭遇情报礼
 */
export class CodexPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: CodexPopupOptions;
  private tab: CodexTab = 'hero';
  private heroPage = 0;
  private enemyPage = 0;

  constructor(parent: Node, opts: CodexPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    this.root = createNode('CodexPopup', 750, 1334, parent, 0, 0);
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

    createLabel('英 雄 与 敌 人 图 鉴', 28, '#FEF08A', panel, 0, 496, 400, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 316, 496, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.close();
    }, 22);

    const summary = this.store.getCodexSummary();

    // 顶部页签切换
    const tabs: Array<{ id: CodexTab; label: string; x: number }> = [
      { id: 'hero', label: `英雄图鉴 (${summary.ownedHeroCount}/${summary.totalHeroCount})`, x: -168 },
      { id: 'enemy', label: `敌人弱点 (${summary.unlockedEnemyCount}/${summary.totalEnemyCount})`, x: 168 },
    ];
    tabs.forEach((t) => {
      const active = this.tab === t.id;
      const btn = createNode(`Tab_${t.id}`, 320, 46, panel, t.x, 434);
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

    if (this.tab === 'hero') {
      this.renderHeroTab(panel, summary);
    } else {
      this.renderEnemyTab(panel, summary);
    }
  }

  private renderHeroTab(panel: Node, summary: ReturnType<PlayerStore['getCodexSummary']>): void {
    // 1. 阵营收集加成摘要 + 【一键领取】
    const sumBar = createNode('HeroSumBar', 666, 82, panel, 0, 356);
    drawBox(sumBar, 666, 82, '#1B110C', 14, '#B88B5A', 1.5, 240);
    const atkPct = Math.round(summary.factionAtkPct * 100);
    const wallPct = Math.round(summary.factionWallHpPct * 100);
    const facShort = summary.factionBonus
      .map((f) => `${FACTION_META[f.faction].name}${f.ownedCount}/${f.totalCount}`)
      .join(' · ');
    createLabel(
      `阵营收集永久加成：全队攻击 +${atkPct}%   城墙血量 +${wallPct}%`,
      17,
      '#86EFAC',
      sumBar,
      -84,
      16,
      470,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2,
      true,
    );
    createLabel(facShort, 14, '#FDE68A', sumBar, -84, -14, 470, Label.HorizontalAlign.LEFT);

    const hasHeroClaim = summary.claimableHeroes.length > 0 || summary.claimableMilestones.length > 0;
    const claimAllBtn = createButton(
      hasHeroClaim ? '一键领图鉴' : '已领齐',
      148,
      44,
      hasHeroClaim ? '#15803D' : '#475569',
      hasHeroClaim ? '#FEF08A' : '#CBD5E1',
      sumBar,
      244,
      0,
      () => {
        if (!hasHeroClaim) {
          this.opts.onToast('暂无可领取的英雄图鉴奖励');
          return;
        }
        const res = this.store.claimAllCodexRewards();
        if (res.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.85);
          ConfettiLayer.burst(this.root, new Vec3(0, 356, 0), 24);
          this.opts.onToast(res.message);
          this.opts.onChanged?.();
          this.render();
        }
      },
      15,
    );
    if (hasHeroClaim) {
      const dot = createNode('Dot', 16, 16, claimAllBtn, 66, 18);
      void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
    }

    // 2. 4 / 8 / 12 / 16 收集里程碑条
    const mileBar = createNode('MilestoneBar', 666, 86, panel, 0, 260);
    drawBox(mileBar, 666, 86, '#2F1E16', 14, '#8C5B35', 1.4, 240);
    const claimedMilestones = new Set(this.store.data.codex?.milestoneClaimed ?? []);
    HERO_CODEX_MILESTONES.forEach((m, idx) => {
      const mx = -246 + idx * 164;
      const reached = summary.ownedHeroCount >= m.count;
      const claimed = claimedMilestones.has(m.count);
      const canClaim = reached && !claimed;
      const node = createNode(`Mile_${m.count}`, 152, 68, mileBar, mx, 0);
      node.addComponent(ButtonFX);
      drawBox(
        node,
        152,
        68,
        claimed ? '#1E293B' : canClaim ? '#14532D' : '#1B110C',
        10,
        canClaim ? '#4ADE80' : reached ? '#FACC15' : '#64748B',
        canClaim ? 2.2 : 1.2,
      );
      createLabel(
        `${m.count}名英雄 ${claimed ? '✓' : canClaim ? '可领!' : ''}`,
        14,
        canClaim ? '#FEF08A' : claimed ? '#94A3B8' : '#E2E8F0',
        node,
        0,
        14,
        144,
        Label.HorizontalAlign.CENTER,
        '#1C100B',
        2,
        canClaim,
      );
      createLabel(m.desc, 11, '#7DD3FC', node, 0, -14, 144, Label.HorizontalAlign.CENTER);
      bindThrottleClick(node, () => {
        if (claimed) return;
        const res = this.store.claimCodexMilestone(m.count);
        this.opts.onToast(res.message);
        if (res.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.85);
          ConfettiLayer.burst(this.root, new Vec3(mx, 260, 0), 16);
          this.opts.onChanged?.();
          this.render();
        }
      });
    });

    // 3. 英雄网格（每页 8 名，2 行×4 列，共 2 页）
    const pageSize = 8;
    const totalPages = Math.ceil(HERO_CONFIGS.length / pageSize);
    this.heroPage = Math.max(0, Math.min(totalPages - 1, this.heroPage));
    const slice = HERO_CONFIGS.slice(this.heroPage * pageSize, (this.heroPage + 1) * pageSize);
    const heroClaimed = new Set(this.store.data.codex?.heroClaimed ?? []);

    slice.forEach((cfg, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const cx = -246 + col * 164;
      const cy = 62 - row * 282;
      const owned = Boolean(this.store.data.heroes[cfg.id]);
      const claimed = heroClaimed.has(cfg.id);
      const canClaim = owned && !claimed;
      const firstGem = HERO_CODEX_FIRST_GEM[cfg.rarity];

      const card = createNode(`HeroCodex_${cfg.id}`, 152, 264, panel, cx, cy);
      card.addComponent(ButtonFX);
      drawBox(
        card,
        152,
        264,
        owned ? '#2F1E16' : '#1A120E',
        14,
        canClaim ? '#4ADE80' : owned ? RARITY_COLORS[cfg.rarity] : '#475569',
        canClaim ? 2.6 : 1.5,
        240,
      );

      const ava = createNode('Ava', 92, 92, card, 0, 56);
      void ArtAssetManager.inst.applyToNode(ava, 'art_battle', `heroes/hero_${cfg.id}_avatar`);
      if (!owned) {
        const op = ava.addComponent(UIOpacity);
        op.opacity = 95;
      }

      createLabel(cfg.name, 17, owned ? '#FEF08A' : '#94A3B8', card, 0, -14, 140, Label.HorizontalAlign.CENTER, '#1C100B', 2.5, owned);
      createLabel(
        `${cfg.rarity} · ${FACTION_META[cfg.faction].name}`,
        13,
        RARITY_COLORS[cfg.rarity],
        card,
        0,
        -38,
        140,
        Label.HorizontalAlign.CENTER,
      );
      createLabel(ROLE_LABELS[cfg.role] ?? cfg.role, 12, '#CBD5E1', card, 0, -58, 140, Label.HorizontalAlign.CENTER);

      const statusLabel = !owned
        ? '未收集'
        : claimed
          ? '已收录 ✓'
          : `领 +${firstGem}💎`;
      const btnBg = !owned ? '#334155' : claimed ? '#1E293B' : '#15803D';
      const btnTextCol = canClaim ? '#FEF08A' : owned ? '#86EFAC' : '#94A3B8';
      const statusBox = createNode('StatusBtn', 124, 34, card, 0, -96);
      drawBox(statusBox, 124, 34, btnBg, 8);
      createLabel(statusLabel, 14, btnTextCol, statusBox, 0, 0, 118, Label.HorizontalAlign.CENTER);

      if (canClaim) {
        const dot = createNode('Dot', 16, 16, card, 62, 114);
        void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
      }

      bindThrottleClick(card, () => {
        if (!owned) {
          this.opts.onToast(`【${cfg.name}】尚未拥有，可在招贤馆招募解锁`);
          return;
        }
        if (claimed) {
          this.opts.onToast(`【${cfg.name}】(${FACTION_META[cfg.faction].name}·${ROLE_LABELS[cfg.role]}) 已收录`);
          return;
        }
        const res = this.store.claimHeroCodexReward(cfg.id);
        this.opts.onToast(res.message);
        if (res.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.85);
          ConfettiLayer.burst(this.root, new Vec3(cx, cy, 0), 16);
          this.opts.onChanged?.();
          this.render();
        }
      });
    });

    this.renderPager(panel, this.heroPage, totalPages, (next) => {
      this.heroPage = next;
      this.render();
    });
  }

  private renderEnemyTab(panel: Node, summary: ReturnType<PlayerStore['getCodexSummary']>): void {
    const sumBar = createNode('EnemySumBar', 666, 66, panel, 0, 364);
    drawBox(sumBar, 666, 66, '#1B110C', 14, '#B88B5A', 1.5, 240);
    createLabel(
      `已解锁第 1~${summary.maxReachChapter} 章敌军情报 (${summary.unlockedEnemyCount}/${summary.totalEnemyCount})`,
      17,
      '#FDE68A',
      sumBar,
      -84,
      0,
      470,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2,
      true,
    );

    const hasEnemyClaim = summary.claimableEnemies.length > 0;
    const claimAllBtn = createButton(
      hasEnemyClaim ? `领情报礼(${summary.claimableEnemies.length})` : '已领齐',
      154,
      42,
      hasEnemyClaim ? '#15803D' : '#475569',
      hasEnemyClaim ? '#FEF08A' : '#CBD5E1',
      sumBar,
      240,
      0,
      () => {
        if (!hasEnemyClaim) {
          this.opts.onToast('暂无可领取的敌怪情报奖励');
          return;
        }
        const res = this.store.claimAllCodexRewards();
        if (res.ok) {
          AudioManager.inst.playSfx('sfx_coin', 0.85);
          ConfettiLayer.burst(this.root, new Vec3(0, 364, 0), 22);
          this.opts.onToast(res.message);
          this.opts.onChanged?.();
          this.render();
        }
      },
      14,
    );
    if (hasEnemyClaim) {
      const dot = createNode('Dot', 16, 16, claimAllBtn, 68, 16);
      void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
    }

    const allIds = Object.keys(MONSTER_TEMPLATES) as MonsterId[];
    const pageSize = 4;
    const totalPages = Math.ceil(allIds.length / pageSize);
    this.enemyPage = Math.max(0, Math.min(totalPages - 1, this.enemyPage));
    const slice = allIds.slice(this.enemyPage * pageSize, (this.enemyPage + 1) * pageSize);
    const enemyClaimed = new Set(this.store.data.codex?.enemyClaimed ?? []);

    slice.forEach((mid, idx) => {
      const tpl = MONSTER_TEMPLATES[mid];
      const weak = ENEMY_WEAKNESS_TABLE[mid];
      const unlocked = tpl.unlockChapter <= summary.maxReachChapter;
      const claimed = enemyClaimed.has(mid);
      const canClaim = unlocked && !claimed;
      const cy = 224 - idx * 176;

      const card = createNode(`EnemyCard_${mid}`, 666, 162, panel, 0, cy);
      drawBox(
        card,
        666,
        162,
        unlocked ? '#2F1E16' : '#1A120E',
        16,
        canClaim ? '#4ADE80' : unlocked ? tpl.colorHex : '#475569',
        canClaim ? 2.2 : 1.4,
        240,
      );

      // 左侧编号与原型徽章
      const badge = createNode('Badge', 88, 118, card, -270, 0);
      drawBox(badge, 88, 118, '#1B110C', 12, tpl.colorHex, 1.5);
      createLabel(mid, 18, tpl.colorHex, badge, 0, 32, 80, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
      createLabel(ARCHETYPE_BOUNDS[tpl.archetype].name, 16, '#FEF08A', badge, 0, 4, 80, Label.HorizontalAlign.CENTER);
      createLabel(`护甲 ${tpl.def}`, 13, '#CBD5E1', badge, 0, -24, 80, Label.HorizontalAlign.CENTER);
      createLabel(`第${tpl.unlockChapter}章`, 12, '#94A3B8', badge, 0, -44, 80, Label.HorizontalAlign.CENTER);

      // 中间信息与弱点说明
      createLabel(
        `${tpl.name}${tpl.archetype === 'A8' ? ' 【首领】' : ''}`,
        20,
        unlocked ? '#FEF08A' : '#94A3B8',
        card,
        -10,
        54,
        400,
        Label.HorizontalAlign.LEFT,
        '#1C100B',
        2.5,
        true,
      );
      createLabel(
        unlocked ? `机制：${weak.mechanism}` : `第 ${tpl.unlockChapter} 章解锁后查看弱点情报`,
        14,
        unlocked ? '#F8FAFC' : '#64748B',
        card,
        -10,
        20,
        400,
        Label.HorizontalAlign.LEFT,
      );
      if (unlocked) {
        const counters = weak.counterHeroes.map((hid) => HERO_MAP[hid]?.name ?? hid).join('、');
        createLabel(`弱点：${weak.weakness}`, 14, '#86EFAC', card, -10, -14, 400, Label.HorizontalAlign.LEFT);
        createLabel(`推荐克制：${counters}`, 14, '#7DD3FC', card, -10, -48, 400, Label.HorizontalAlign.LEFT);
      }

      // 右侧领奖按钮
      const isBoss = tpl.archetype === 'A8';
      const gem = isBoss ? 20 : 10;
      const btnText = !unlocked ? '未解锁' : claimed ? '已收录' : `领 +${gem}💎`;
      const btn = createButton(
        btnText,
        118,
        44,
        canClaim ? '#15803D' : '#334155',
        canClaim ? '#FEF08A' : '#94A3B8',
        card,
        258,
        0,
        () => {
          if (!canClaim) {
            this.opts.onToast(unlocked ? '该敌怪情报奖励已领取' : `推进至第 ${tpl.unlockChapter} 章自动解锁`);
            return;
          }
          const res = this.store.claimEnemyCodexReward(mid);
          this.opts.onToast(res.message);
          if (res.ok) {
            AudioManager.inst.playSfx('sfx_coin', 0.85);
            ConfettiLayer.burst(this.root, new Vec3(258, cy, 0), 16);
            this.opts.onChanged?.();
            this.render();
          }
        },
        14,
      );
      if (canClaim) {
        const dot = createNode('Dot', 16, 16, btn, 50, 16);
        void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
      }
    });

    this.renderPager(panel, this.enemyPage, totalPages, (next) => {
      this.enemyPage = next;
      this.render();
    });
  }

  private renderPager(panel: Node, curPage: number, totalPages: number, onGo: (page: number) => void): void {
    createButton('◀ 上一页', 140, 42, curPage > 0 ? '#593320' : '#334155', '#FEF08A', panel, -190, -488, () => {
      if (curPage <= 0) return;
      AudioManager.inst.playSfx('sfx_click', 0.65);
      onGo(curPage - 1);
    }, 16);
    createLabel(`第 ${curPage + 1} / ${totalPages} 页`, 18, '#FDE68A', panel, 0, -488, 160, Label.HorizontalAlign.CENTER);
    createButton('下一页 ▶', 140, 42, curPage < totalPages - 1 ? '#593320' : '#334155', '#FEF08A', panel, 190, -488, () => {
      if (curPage >= totalPages - 1) return;
      AudioManager.inst.playSfx('sfx_click', 0.65);
      onGo(curPage + 1);
    }, 16);
  }
}
