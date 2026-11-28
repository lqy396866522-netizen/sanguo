import { Node, Vec3 } from 'cc';
import { FACTION_META, HERO_MAP } from '../core/configs/HeroConfigs.ts';
import { GACHA_COST_SINGLE, GACHA_COST_TEN, PITY_SSR_LIMIT } from '../core/meta/GachaSystem.ts';
import type { GachaPullItem } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ConfettiLayer } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import { createButton, createLabel, createNode, drawBox, formatNum, RARITY_COLORS } from './UIKit';

/**
 * 招募抽卡界面：单抽 / 十连 / 50抽大保底进度 / 抽卡结果翻转展示
 */
export class GachaView {
  readonly root: Node;
  private store: PlayerStore;
  private onToast: (msg: string) => void;
  private lastResults: GachaPullItem[] = [];

  constructor(parent: Node, store: PlayerStore, onToast: (msg: string) => void) {
    this.store = store;
    this.onToast = onToast;
    this.root = createNode('GachaView', 750, 1140, parent, 0, 45);
    this.render();
  }

  render(): void {
    this.root.removeAllChildren();
    const data = this.store.data;
    const remainSsr = Math.max(1, PITY_SSR_LIMIT - data.pitySsrCount);

    // 顶部横幅
    const banner = createNode('Banner', 690, 210, this.root, 0, 420);
    drawBox(banner, 690, 210, '#23153C', 22, '#F59E0B', 3);
    createLabel('华夏群英 · 万仙招贤台', 36, '#FDE047', banner, 0, 56);
    createLabel('仙神 · 妖灵 · 名将 · 奇谋 16 位古今神话英雄全收录', 22, '#E2E8F0', banner, 0, 10);
    createLabel(
      `当前元宝：${formatNum(data.gem)}   |   距 SSR 大保底还差 ${remainSsr} 抽`,
      22,
      '#4ADE80',
      banner,
      0,
      -42,
    );
    createLabel('概率：SSR 8% · SR 27% · R 65%（十连必出 SR+，重复自动转升星碎片）', 18, '#94A3B8', banner, 0, -78);

    // 中间抽卡结果展示区
    const resultPanel = createNode('ResultPanel', 690, 540, this.root, 0, 18);
    drawBox(resultPanel, 690, 540, '#111827', 20, '#334155', 2);

    if (this.lastResults.length === 0) {
      createLabel('点击下方按钮招募英雄', 28, '#94A3B8', resultPanel, 0, 20);
      createLabel('新手开局已赠送 2400 元宝，建议直接体验「十连招募」！', 21, '#FBBF24', resultPanel, 0, -28);
    } else {
      createLabel(`本次招募结果（共 ${this.lastResults.length} 抽）`, 24, '#F8FAFC', resultPanel, 0, 232);
      const cols = this.lastResults.length === 1 ? 1 : 5;
      this.lastResults.forEach((item, idx) => {
        const cfg = HERO_MAP[item.heroId];
        if (!cfg) return;
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        const cardW = cols === 1 ? 220 : 124;
        const cardH = cols === 1 ? 260 : 196;
        const x = cols === 1 ? 0 : -264 + col * 132;
        const y = cols === 1 ? -10 : 88 - row * 214;

        const card = createNode(`Pull_${idx}`, cardW, cardH, resultPanel, x, y);
        const rColor = RARITY_COLORS[item.rarity];
        drawBox(card, cardW, cardH, item.rarity === 'SSR' ? '#3B2507' : '#1E293B', 14, rColor, item.rarity === 'SSR' ? 3.5 : 2);
        const avaSize = cols === 1 ? 132 : 84;
        const ava = createNode('Avatar', avaSize, avaSize, card, 0, 14);
        void ArtAssetManager.inst.applyToNode(ava, 'art_battle', `heroes/hero_${item.heroId}_avatar`);
        createLabel(`${item.rarity}·${FACTION_META[cfg.faction].name}`, 15, rColor, card, 0, cardH / 2 - 18);
        createLabel(cfg.name, cols === 1 ? 26 : 18, '#FFFFFF', card, 0, -cardH / 2 + 48);
        createLabel(
          item.isNew ? 'NEW 新英雄!' : `碎片 +${item.shardsGained}`,
          15,
          item.isNew ? '#4ADE80' : '#FDE047',
          card,
          0,
          -cardH / 2 + 22,
        );
      });
    }

    // 底部单抽 & 十连按钮
    createButton(
      `招募 1 次 (${GACHA_COST_SINGLE}元宝)`,
      310,
      82,
      '#1D4ED8',
      '#93C5FD',
      this.root,
      -175,
      -340,
      () => this.doPull(1),
      23,
    );
    createButton(
      `十连招募 (${GACHA_COST_TEN}元宝)`,
      310,
      82,
      '#B45309',
      '#FDE047',
      this.root,
      175,
      -340,
      () => this.doPull(10),
      24,
    );
  }

  private doPull(count: 1 | 10): void {
    const res = this.store.pullGacha(count);
    if (!res.ok) {
      this.onToast(res.reason ?? '招募失败');
      return;
    }
    this.lastResults = res.items;
    const hasSsr = res.items.some((x) => x.rarity === 'SSR');
    AudioManager.inst.playSfx(hasSsr ? 'sfx_victory' : 'sfx_card', 0.85);
    this.render();
    if (hasSsr) {
      ConfettiLayer.burst(this.root, new Vec3(0, 120, 0), 65);
      this.onToast('鸿运当头！抽中 SSR 神话英雄！');
    }
  }

  destroy(): void {
    this.root.destroy();
  }
}
