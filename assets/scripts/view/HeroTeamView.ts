import { Label, Node } from 'cc';
import { FACTION_META, HERO_CONFIGS, HERO_MAP, ROLE_LABELS } from '../core/configs/HeroConfigs.ts';
import {
  calcHeroAtk,
  getHeroLevelUpCost,
  getStarUpShardCost,
  getTierBreakCost,
  needsTierBreakthrough,
} from '../core/meta/GrowthSystem.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import { createButton, createLabel, createNode, drawBox, formatNum, RARITY_COLORS } from './UIKit';

/**
 * 门客与 5 人编队界面：上阵管理 / 阵营羁绊总览 / 16英雄图鉴 / 升级进阶升星详情弹窗
 */
export class HeroTeamView {
  readonly root: Node;
  private store: PlayerStore;
  private onToast: (msg: string) => void;
  private selectedHeroId: string | null = null;

  constructor(parent: Node, store: PlayerStore, onToast: (msg: string) => void) {
    this.store = store;
    this.onToast = onToast;
    this.root = createNode('HeroTeamView', 750, 1140, parent, 0, 45);
    this.render();
  }

  render(): void {
    this.root.removeAllChildren();
    const data = this.store.data;
    const bonds = this.store.getTeamBonds();

    // 1. 顶部 5 人上阵槽位 + 阵营羁绊
    const teamPanel = createNode('TeamPanel', 690, 225, this.root, 0, 425);
    drawBox(teamPanel, 690, 225, '#172033', 18, '#334155', 2);
    createLabel(`上阵编队 (${data.team.length}/5)`, 24, '#F8FAFC', teamPanel, -210, 82, 240, Label.HorizontalAlign.LEFT);
    createButton('一键最强', 148, 42, '#0284C7', '#7DD3FC', teamPanel, 250, 82, () => {
      this.store.autoFillBestTeam();
      this.onToast('已按最高攻击力自动编队');
      this.render();
    }, 18);

    for (let i = 0; i < 5; i++) {
      const heroId = data.team[i];
      const sx = -260 + i * 130;
      const slot = createNode(`TeamSlot_${i}`, 114, 108, teamPanel, sx, 4);
      if (heroId && data.heroes[heroId]) {
        const cfg = HERO_MAP[heroId];
        const hs = data.heroes[heroId];
        drawBox(slot, 114, 108, '#1E293B', 12, RARITY_COLORS[cfg.rarity], 2.5);
        const ava = createNode('Avatar', 76, 76, slot, 0, 10);
        void ArtAssetManager.inst.applyToNode(ava, 'art_battle', `heroes/hero_${heroId}_avatar`);
        const cap = createNode('Cap', 108, 26, slot, 0, -36);
        drawBox(cap, 108, 26, '#090D1A', 6, undefined, 0, 215);
        createLabel(`${cfg.name} ${hs.level}级`, 14, '#FDE047', cap, 0, 0);
        slot.on(Node.EventType.TOUCH_END, () => {
          AudioManager.inst.playSfx('sfx_click', 0.6);
          this.selectedHeroId = heroId;
          this.render();
        });
      } else {
        drawBox(slot, 114, 108, '#0F172A', 12, '#475569', 1.5);
        createLabel('空位', 20, '#64748B', slot, 0, 0);
      }
    }

    const bondSummary = bonds.activations.length > 0
      ? `已激活羁绊：${bonds.activations.map((b) => `${b.label}(${b.effectDesc})`).join('  ')}`
      : '提示：上阵同阵营 2 / 3 / 4 人独立激活阵营羁绊，支持 2+3 / 2+2+1 混搭';
    createLabel(bondSummary, 18, '#F5D061', teamPanel, 0, -82, 660);

    // 2. 下方 16 英雄 4×4 图鉴网格
    const gridPanel = createNode('HeroGrid', 690, 740, this.root, 0, -82);
    drawBox(gridPanel, 690, 740, '#0F172A', 18, '#1E293B', 2);

    const sorted = [...HERO_CONFIGS].sort((a, b) => {
      const ownA = data.heroes[a.id] ? 1 : 0;
      const ownB = data.heroes[b.id] ? 1 : 0;
      if (ownA !== ownB) return ownB - ownA;
      const rOrder = { SSR: 3, SR: 2, R: 1 };
      return rOrder[b.rarity] - rOrder[a.rarity];
    });

    sorted.forEach((cfg, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const x = -246 + col * 164;
      const y = 264 - row * 176;
      const hs = data.heroes[cfg.id];
      const inTeam = data.team.includes(cfg.id);

      const card = createNode(`Hero_${cfg.id}`, 152, 162, gridPanel, x, y);
      const borderHex = inTeam ? '#4ADE80' : hs ? RARITY_COLORS[cfg.rarity] : '#334155';
      drawBox(card, 152, 162, hs ? '#1E293B' : '#111827', 14, borderHex, inTeam ? 3 : 2, hs ? 255 : 175);

      const ava = createNode('Avatar', 94, 94, card, 0, 18);
      void ArtAssetManager.inst.applyToNode(ava, 'art_battle', `heroes/hero_${cfg.id}_avatar`);

      const topTag = createNode('Tag', 140, 22, card, 0, 66);
      drawBox(topTag, 140, 22, '#090D1A', 6, undefined, 0, 195);
      createLabel(
        `${cfg.rarity} · ${FACTION_META[cfg.faction].name}`,
        14,
        hs ? FACTION_META[cfg.faction].colorHex : '#64748B',
        topTag,
        0,
        0,
      );
      createLabel(cfg.name, 19, hs ? '#FFFFFF' : '#94A3B8', card, 0, -34);
      if (hs) {
        createLabel(`Lv.${hs.level} ${'★'.repeat(hs.stars)}${inTeam ? ' · 阵' : ''}`, 14, inTeam ? '#4ADE80' : '#FDE047', card, 0, -58);
      } else {
        createLabel('招募解锁', 14, '#64748B', card, 0, -58);
      }

      card.on(Node.EventType.TOUCH_END, () => {
        AudioManager.inst.playSfx('sfx_click', 0.6);
        this.selectedHeroId = cfg.id;
        this.render();
      });
    });

    // 3. 英雄详情与养成弹窗
    if (this.selectedHeroId) {
      this.renderHeroModal(this.selectedHeroId);
    }
  }

  private renderHeroModal(heroId: string): void {
    const cfg = HERO_MAP[heroId];
    if (!cfg) return;
    const data = this.store.data;
    const hs = data.heroes[heroId];
    const inTeam = data.team.includes(heroId);

    const mask = createNode('ModalMask', 750, 1334, this.root, 0, -45);
    drawBox(mask, 750, 1334, '#020617', 0, undefined, 0, 200);
    mask.on(Node.EventType.TOUCH_END, () => {
      this.selectedHeroId = null;
      this.render();
    });

    const box = createNode('DetailBox', 640, 680, mask, 0, 20);
    drawBox(box, 640, 680, '#172033', 22, RARITY_COLORS[cfg.rarity], 3);
    box.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    createLabel(`${cfg.rarity} · ${cfg.name}（${cfg.title}）`, 32, RARITY_COLORS[cfg.rarity], box, 0, 285);
    createLabel(
      `阵营：${FACTION_META[cfg.faction].name}  |  定位：${ROLE_LABELS[cfg.role]}  |  射程：${cfg.range}  |  攻速：${cfg.attackInterval}s`,
      19,
      FACTION_META[cfg.faction].colorHex,
      box,
      0,
      240,
      600,
    );

    if (hs) {
      createLabel(
        `等级 Lv.${hs.level}（${hs.tier}阶）   星级 ${'★'.repeat(hs.stars)}   攻击力 ${formatNum(calcHeroAtk(hs))}`,
        21,
        '#F8FAFC',
        box,
        0,
        200,
      );
    }

    // 技能与被动天赋说明区
    const skillBox = createNode('SkillBox', 580, 290, box, 0, 22);
    drawBox(skillBox, 580, 290, '#0F172A', 14, '#334155', 1.5);
    createLabel(
      `【被动·${cfg.passiveName}】${cfg.passiveDesc}`,
      18,
      '#4ADE80',
      skillBox,
      0,
      106,
      540,
      Label.HorizontalAlign.LEFT,
    );
    createLabel(
      `【普攻·${cfg.basicAttack.name}】${cfg.basicAttack.desc}`,
      18,
      '#CBD5E1',
      skillBox,
      0,
      40,
      540,
      Label.HorizontalAlign.LEFT,
    );
    createLabel(
      `【技能·${cfg.activeSkill.name}】(CD ${cfg.activeSkill.cooldown}s)：${cfg.activeSkill.desc}`,
      18,
      '#7DD3FC',
      skillBox,
      0,
      -26,
      540,
      Label.HorizontalAlign.LEFT,
    );
    createLabel(
      `【大招·${cfg.ultimate.name}】(CD ${cfg.ultimate.cooldown}s)：${cfg.ultimate.desc}`,
      18,
      '#FDE047',
      skillBox,
      0,
      -96,
      540,
      Label.HorizontalAlign.LEFT,
    );

    if (hs) {
      const needTier = needsTierBreakthrough(hs);
      const upLabel = needTier
        ? `进阶突破 (${getTierBreakCost(hs.tier).stone}石)`
        : `升级 (${getHeroLevelUpCost(hs.level).expPill}丹)`;

      createButton(upLabel, 260, 64, '#0284C7', '#7DD3FC', box, -145, -165, () => {
        const res = this.store.upgradeHero(heroId);
        if (res.ok) AudioManager.inst.playSfx('sfx_levelup', 0.75);
        this.onToast(res.message);
        this.render();
      }, 21);

      const starCost = getStarUpShardCost(hs.stars);
      const starLabel = starCost === null ? '已满星' : `升星 (${hs.shards}/${starCost}碎片)`;
      createButton(starLabel, 260, 64, '#B45309', '#FDE047', box, 145, -165, () => {
        const res = this.store.starUpHero(heroId);
        if (res.ok) AudioManager.inst.playSfx('sfx_victory', 0.75);
        this.onToast(res.message);
        this.render();
      }, 21);

      createButton(
        inTeam ? '移出上阵阵容' : '加入 5 人上阵阵容',
        340,
        68,
        inTeam ? '#991B1B' : '#15803D',
        inTeam ? '#FCA5A5' : '#86EFAC',
        box,
        0,
        -255,
        () => {
          const res = this.store.toggleTeamHero(heroId);
          this.onToast(res.message);
          this.render();
        },
        24,
      );
    } else {
      createLabel('尚未拥有该英雄，请前往「招募」抽取解锁', 22, '#94A3B8', box, 0, -185);
    }

    createButton('✕', 52, 52, '#334155', '#94A3B8', box, 275, 295, () => {
      this.selectedHeroId = null;
      this.render();
    }, 24);
  }

  destroy(): void {
    this.root.destroy();
  }
}
