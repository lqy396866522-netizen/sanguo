import { Label, Node, Vec3 } from 'cc';
import {
  FACTION_POOL_IDS,
  GACHA_POOLS,
  getGachaLevelNeedExp,
  type GachaPoolId,
} from '../core/configs/GachaConfigs.ts';
import { FACTION_META, HERO_MAP } from '../core/configs/HeroConfigs.ts';
import {
  calcGachaCostPlan,
  ensureGachaSave,
  getPoolState,
} from '../core/meta/GachaSystem.ts';
import type { GachaPullItem } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ButtonFX, ConfettiLayer } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import {
  openBlessingPopup,
  openFactionShopPopup,
  openGachaLevelPopup,
  openPoolDetailPopup,
} from './GachaPopups';
import { LineupRecommendPopup } from './LineupRecommendPopup';
import type { ModalQueue } from './ModalQueue';
import {
  bindThrottleClick,
  createButton,
  createLabel,
  createNode,
  destroyChildren,
  drawBox,
  formatNum,
  RARITY_COLORS,
} from './UIKit';

export interface GachaViewDeps {
  onToast: (msg: string) => void;
  modalQueue?: ModalQueue;
  onOpenFormation?: () => void;
}

/**
 * 招贤招募页（M1-07）：
 * - 顶部招贤令/元宝 + 招贤等级进度条
 * - 右侧三按钮：阵营商店 / 阵容推荐 / 招贤赐福
 * - 中部保底气泡 + 4 阵营卡池令卡（右下角放大镜看概率与历史）
 * - 底部每日免费单抽 / 招贤令优先+元宝 150/抽补差二次确认 / 跳过动画 / 卡池大类切换
 * - 独立翻牌结果页（逐张翻/全部翻开 + 再抽 N 次 + 确认）
 */
export class GachaView {
  readonly root: Node;
  private store: PlayerStore;
  private deps: GachaViewDeps;

  private activeCategory: 'faction' | 'advanced' | 'newbie' = 'faction';
  private activeFactionPool: GachaPoolId = 'immortal';
  private lastResults: GachaPullItem[] = [];
  private revealedSet = new Set<number>();
  private lastPullCount: 1 | 10 = 1;
  private recPopup: LineupRecommendPopup | null = null;

  constructor(parent: Node, store: PlayerStore, deps: GachaViewDeps) {
    this.store = store;
    this.deps = deps;
    this.root = createNode('GachaView', 750, 1140, parent, 0, 45);
    this.render();
  }

  private get currentPoolId(): GachaPoolId {
    if (this.activeCategory === 'advanced') return 'advanced';
    if (this.activeCategory === 'newbie') return 'newbie';
    return this.activeFactionPool;
  }

  render(): void {
    destroyChildren(this.root);

    // 背景图（缺图自动暖棕古风底兜底）
    const bg = createNode('GachaBg', 750, 1140, this.root, 0, 0);
    drawBox(bg, 750, 1140, '#231610', 0);
    void ArtAssetManager.inst.applyToNode(bg, 'resources', 'art/gacha/bg_gacha_hall');

    if (this.lastResults.length > 0) {
      this.renderResultOverlay();
      return;
    }

    this.renderTopBar();
    this.renderRightButtons();
    this.renderCenterPools();
    this.renderBottomControls();
  }

  /** 1. 顶部资源栏 + 招贤等级条 */
  private renderTopBar(): void {
    const g = ensureGachaSave(this.store.data);
    const tokens = this.store.resources.get('recruit_token');
    const gems = this.store.resources.get('gem');

    const top = createNode('TopBar', 706, 112, this.root, 0, 496);
    drawBox(top, 706, 112, '#2B1B12', 16, '#D4A36A', 2, 232);

    // 招贤令 & 元宝
    createLabel(`招贤令：${formatNum(tokens)}`, 21, '#FCA5A5', top, -220, 28, 220, Label.HorizontalAlign.LEFT, '#1C100B', 2, true);
    createLabel(`元宝：${formatNum(gems)}`, 21, '#FEF08A', top, 60, 28, 220, Label.HorizontalAlign.LEFT, '#1C100B', 2, true);

    // 招贤等级徽章（点开领等级奖励）
    const needExp = getGachaLevelNeedExp(g.level);
    const lvBadge = createNode('GachaLvBadge', 132, 38, top, -264, -24);
    lvBadge.addComponent(ButtonFX);
    drawBox(lvBadge, 132, 38, '#D97706', 10, '#FEF08A', 2);
    createLabel(`招贤 Lv.${g.level}`, 17, '#FFFFFF', lvBadge, 0, 0, 126, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
    bindThrottleClick(lvBadge, () => {
      openGachaLevelPopup(this.root, this.store, this.deps.onToast, () => this.render());
    });

    // 经验进度条
    const expBg = createNode('ExpBg', 340, 20, top, -10, -24);
    drawBox(expBg, 340, 20, '#0F172A', 10, '#8C5B35', 1.5);
    const ratio = Math.max(0.04, Math.min(1, g.exp / Math.max(1, needExp)));
    const fw = Math.round(334 * ratio);
    const expFill = createNode('ExpFill', fw, 14, expBg, -167 + fw / 2, 0);
    drawBox(expFill, fw, 14, '#22C55E', 7);
    createLabel(`${g.exp}/${needExp}`, 14, '#FFFFFF', expBg, 0, 0, 200, Label.HorizontalAlign.CENTER, '#1C100B', 2);

    // 规则「!」
    const info = createNode('BtnLvInfo', 36, 36, top, 198, -24);
    drawBox(info, 36, 36, '#593320', 18, '#FEF08A', 1.5);
    createLabel('!', 20, '#FEF08A', info, 0, 0);
    bindThrottleClick(info, () => {
      this.deps.modalQueue?.showRule({
        title: '招贤等级说明',
        content: '• 每次招募固定获得 +10 招贤经验\n• 每升 1 级 SSR 基础概率 +0.05%（最高 +1.0%）\n• 达到 Lv.3 解锁【高级招募】全阵营高概率池\n• 点击左侧「招贤 Lv.x」徽章可领取每级成长礼包',
      });
    });
  }

  /** 2. 右侧三按钮：阵营商店 / 阵容推荐 / 招贤赐福 */
  private renderRightButtons(): void {
    const col = createNode('RightCol', 100, 310, this.root, 292, 260);
    const btns = [
      {
        key: 'gacha_shop',
        label: '阵营商店',
        short: '店',
        y: 100,
        onClick: () => {
          if (this.store.data.maxClearedStage < 4) {
            this.deps.onToast('通关 1-4 后开启阵营商店');
            return;
          }
          openFactionShopPopup(this.root, this.store, this.deps.onToast, () => this.render());
        },
      },
      {
        key: 'gacha_recommend',
        label: '阵容推荐',
        short: '荐',
        y: 0,
        onClick: () => {
          this.recPopup?.destroy();
          this.recPopup = new LineupRecommendPopup(this.root, this.store, {
            onToast: this.deps.onToast,
            modalQueue: this.deps.modalQueue,
            onApply: (ids) => {
              this.store.setLineupSlots(ids);
              this.deps.onOpenFormation?.();
            },
            onGoGacha: () => {},
          });
        },
      },
      {
        key: 'gacha_blessing',
        label: '招贤赐福',
        short: '福',
        y: -100,
        onClick: () => {
          openBlessingPopup(
            this.root,
            this.store,
            this.currentPoolId,
            this.deps.modalQueue,
            this.deps.onToast,
            () => this.render(),
          );
        },
      },
    ];

    for (const b of btns) {
      const n = createNode(`Btn_${b.key}`, 88, 86, col, 0, b.y);
      n.addComponent(ButtonFX);
      const ic = createNode('Ic', 56, 56, n, 0, 10);
      const fb = createNode('Fb', 52, 52, ic, 0, 0);
      drawBox(fb, 52, 52, '#3B2518', 14, '#FEF08A', 2);
      createLabel(b.short, 22, '#FEF08A', fb, 0, 0);
      void ArtAssetManager.inst.applyToNode(ic, 'resources', `art/icons/${b.key}`, () => {
        if (fb.isValid) fb.active = false;
      });
      createLabel(b.label, 15, '#FFFFFF', n, 0, -28, 92, Label.HorizontalAlign.CENTER, '#1C100B', 2.5, true);
      bindThrottleClick(n, b.onClick);
    }
  }

  /** 3. 中部保底气泡 + 卡池卡片展示区 */
  private renderCenterPools(): void {
    const poolId = this.currentPoolId;
    const cfg = GACHA_POOLS[poolId];
    const st = getPoolState(this.store.data, poolId);
    const remain = Math.max(1, cfg.hardPity - st.sinceSSR);
    const destinyName = st.destinyHeroId ? HERO_MAP[st.destinyHeroId]?.name : null;

    // 保底气泡
    const bubble = createNode('PityBubble', 520, 96, this.root, -40, 290);
    drawBox(bubble, 520, 96, '#3B2518', 18, '#FEF08A', 2.5, 240);
    const pityLine =
      poolId === 'newbie'
        ? '新手十连特惠：仅限 1 次，必得 1 名 SSR + 2 名 SR+！'
        : `【${cfg.name}】再抽 ${remain} 次，必得 ${destinyName ? `天命 SSR·${destinyName}` : 'SSR 传说门客'}`;
    createLabel(pityLine, 19, '#FEF08A', bubble, 0, 12, 488, Label.HorizontalAlign.CENTER, '#1C100B', 2.5, true);
    createLabel(cfg.shortDesc, 15, '#CBD5E1', bubble, 0, -24, 488);
    bindThrottleClick(bubble, () => {
      openPoolDetailPopup(this.root, this.store, poolId, () => {});
    });

    // 中部卡池卡片
    if (this.activeCategory === 'faction') {
      FACTION_POOL_IDS.forEach((fid, idx) => {
        const fc = GACHA_POOLS[fid];
        const selected = this.activeFactionPool === fid;
        const x = -255 + idx * 170;
        const w = selected ? 162 : 148;
        const h = selected ? 236 : 212;
        const card = createNode(`PoolCard_${fid}`, w, h, this.root, x, 46);
        card.addComponent(ButtonFX);
        drawBox(card, w, h, selected ? '#451A03' : '#2B1B12', 14, selected ? '#FEF08A' : fc.accentHex, selected ? 3.5 : 2, 245);
        if (fc.cardArtKey) {
          void ArtAssetManager.inst.applyToNode(card, 'resources', fc.cardArtKey);
        }
        createLabel(
          FACTION_META[fc.faction!].name,
          selected ? 26 : 22,
          selected ? '#FEF08A' : '#FFFFFF',
          card,
          0,
          14,
          140,
          Label.HorizontalAlign.CENTER,
          '#1C100B',
          3,
          true,
        );
        createLabel(selected ? '当前选中' : '点击切换', 14, selected ? '#86EFAC' : '#CBD5E1', card, 0, -24, 130, Label.HorizontalAlign.CENTER, '#1C100B', 2);

        bindThrottleClick(card, () => {
          this.activeFactionPool = fid;
          this.render();
        });

        // 右下角放大镜（REC-21）
        const mag = createNode('Mag', 34, 34, card, w / 2 - 22, -h / 2 + 22);
        drawBox(mag, 34, 34, '#1E140E', 17, '#FEF08A', 1.5);
        createLabel('🔍', 16, '#FFFFFF', mag, 0, 0);
        mag.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
          e.propagationStopped = true;
          openPoolDetailPopup(this.root, this.store, fid, () => {});
        });
      });
    } else {
      // 高级池 / 新手池居中展示大卡
      const big = createNode('BigPoolCard', 440, 236, this.root, 0, 46);
      drawBox(big, 440, 236, '#3B2518', 18, cfg.accentHex, 3, 245);
      createLabel(cfg.name, 34, '#FEF08A', big, 0, 42, 400, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
      createLabel(cfg.shortDesc, 20, '#E2E8F0', big, 0, -14, 400);
      createButton('查看概率与记录', 200, 44, '#593320', '#FEF08A', big, 0, -76, () => {
        openPoolDetailPopup(this.root, this.store, poolId, () => {});
      }, 16);
    }
  }

  /** 4. 底部招募按钮 + 跳过动画 + 卡池大类切换 */
  private renderBottomControls(): void {
    const g = ensureGachaSave(this.store.data);
    const poolId = this.currentPoolId;
    const plan1 = calcGachaCostPlan(this.store.data, this.store.resources, poolId, 1);
    const plan10 = calcGachaCostPlan(this.store.data, this.store.resources, poolId, 10);

    // 单抽按钮（新手池不显示单抽）
    if (poolId !== 'newbie') {
      const label1 = plan1.canFree
        ? '每日免费 1 次'
        : plan1.gemsToUse > 0
          ? `招募 1 次 (${plan1.gemsToUse}元宝)`
          : '招募 1 次 (1令)';
      createButton(
        label1,
        304,
        78,
        plan1.canFree ? '#16A34A' : '#D97706',
        '#FEF08A',
        this.root,
        -168,
        -190,
        () => this.requestPull(1),
        20,
      );
    }

    // 十连按钮
    const label10 =
      plan10.tokensToUse === 10
        ? '招募 10 次 (10令)'
        : plan10.tokensToUse > 0
          ? `招募 10 次 (${plan10.tokensToUse}令+${plan10.gemsToUse}宝)`
          : `招募 10 次 (${plan10.gemsToUse}元宝)`;
    createButton(
      label10,
      poolId === 'newbie' ? 420 : 304,
      78,
      '#B45309',
      '#FEF08A',
      this.root,
      poolId === 'newbie' ? 0 : 168,
      -190,
      () => this.requestPull(10),
      20,
    );

    // 跳过动画勾选框（REC-33）
    const skipRow = createNode('SkipRow', 190, 38, this.root, 0, -264);
    const box = createNode('Box', 28, 28, skipRow, -68, 0);
    drawBox(box, 28, 28, g.skipAnim ? '#16A34A' : '#1E140E', 6, '#FEF08A', 2);
    createLabel(g.skipAnim ? '✓' : '', 19, '#FFFFFF', box, 0, 0);
    createLabel('跳过翻牌动画', 18, '#FEF08A', skipRow, 22, 0, 140, Label.HorizontalAlign.LEFT, '#1C100B', 2);
    bindThrottleClick(skipRow, () => {
      this.store.setGachaSkipAnim(!g.skipAnim);
      this.render();
    });

    // 底部卡池大类切换条（阵营招募 / 高级招募 / 新手招募）
    const cats: Array<{ key: 'faction' | 'advanced' | 'newbie'; label: string; hidden?: boolean }> = [
      { key: 'faction', label: '阵营招募' },
      { key: 'advanced', label: g.level >= 3 ? '高级招募' : '高级招募🔒' },
      { key: 'newbie', label: '新手十连', hidden: Boolean(g.newbieUsed) },
    ];
    const visible = cats.filter((c) => !c.hidden);
    const gap = 210;
    const startX = -((visible.length - 1) * gap) / 2;

    visible.forEach((c, i) => {
      const sel = this.activeCategory === c.key;
      const tab = createNode(`Cat_${c.key}`, 190, 58, this.root, startX + i * gap, -350);
      tab.addComponent(ButtonFX);
      drawBox(tab, 190, 58, sel ? '#D97706' : '#3B2518', 14, sel ? '#FEF08A' : '#8C5B35', sel ? 3 : 1.5);
      createLabel(c.label, 19, sel ? '#FEF08A' : '#FFFFFF', tab, 0, 0, 180, Label.HorizontalAlign.CENTER, '#1C100B', 2, sel);
      bindThrottleClick(tab, () => {
        if (c.key === 'advanced' && g.level < 3) {
          this.deps.onToast('招贤等级达到 Lv.3 解锁高级招募');
          return;
        }
        this.activeCategory = c.key;
        this.render();
      });
    });
  }

  private requestPull(count: 1 | 10): void {
    const poolId = this.currentPoolId;
    const plan = calcGachaCostPlan(this.store.data, this.store.resources, poolId, count);

    if (!plan.affordable) {
      if (this.deps.modalQueue) {
        this.deps.modalQueue.showResourceShortage({
          resourceId: 'gem',
          currentAmount: this.store.resources.get('gem'),
          requiredAmount: plan.gemsToUse,
          maxClearedStage: this.store.data.maxClearedStage,
          onRoute: () => this.deps.onToast('推进主线首通与章节宝箱可获得大量元宝与招贤令'),
        });
      } else {
        this.deps.onToast(`元宝不足，还差 ${plan.missingGem} 元宝`);
      }
      return;
    }

    const execute = () => {
      const res = this.store.pullGachaV1(poolId, count);
      if (!res.ok) {
        this.deps.onToast(res.reason ?? '招募失败');
        return;
      }
      this.lastPullCount = count;
      this.lastResults = res.items;
      this.revealedSet.clear();
      const skip = Boolean(this.store.data.gacha?.skipAnim);
      if (skip) {
        res.items.forEach((_, idx) => this.revealedSet.add(idx));
      }
      const hasSsr = res.items.some((x) => x.rarity === 'SSR');
      AudioManager.inst.playSfx(hasSsr ? 'sfx_victory' : 'sfx_card', 0.85);
      this.render();
      if (hasSsr) {
        ConfettiLayer.burst(this.root, new Vec3(0, 120, 0), 70);
        this.deps.onToast('鸿运当头！招募到 SSR 传说门客！');
      }
    };

    // 消耗元宝 ≥ 100 时弹二次确认（支持今日不再提示）
    if (plan.gemsToUse >= 100 && this.deps.modalQueue) {
      const tokenPart = plan.tokensToUse > 0 ? `招贤令 ×${plan.tokensToUse} + ` : '';
      this.deps.modalQueue.showConfirm({
        title: '招贤确认',
        content: `招贤令不足，本次将消耗 ${tokenPart}元宝 ×${plan.gemsToUse}，确定招募？`,
        confirmKey: `gacha_gem_${count}`,
        allowSkipToday: true,
        onConfirm: execute,
      });
    } else {
      execute();
    }
  }

  /** 5. 抽卡翻牌结果页（REC-40 ~ REC-45） */
  private renderResultOverlay(): void {
    const panel = createNode('ResultOverlay', 710, 980, this.root, 0, 20);
    drawBox(panel, 710, 980, '#241610', 20, '#FEF08A', 3, 248);

    const allRevealed = this.revealedSet.size >= this.lastResults.length;
    createLabel(
      `招募结果（${GACHA_POOLS[this.currentPoolId].name} · 共 ${this.lastResults.length} 抽）`,
      24,
      '#FEF08A',
      panel,
      0,
      432,
      640,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      3,
      true,
    );

    const cols = this.lastResults.length === 1 ? 1 : 5;
    this.lastResults.forEach((item, idx) => {
      const cfg = HERO_MAP[item.heroId];
      if (!cfg) return;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const w = cols === 1 ? 230 : 126;
      const h = cols === 1 ? 280 : 210;
      const x = cols === 1 ? 0 : -268 + col * 134;
      const y = cols === 1 ? 30 : 180 - row * 238;
      const opened = this.revealedSet.has(idx);

      const card = createNode(`Res_${idx}`, w, h, panel, x, y);
      card.addComponent(ButtonFX);
      if (!opened) {
        drawBox(card, w, h, '#3B2518', 14, item.rarity === 'SSR' ? '#FEF08A' : '#D4A36A', item.rarity === 'SSR' ? 3.5 : 2);
        createLabel('点此翻牌', 18, '#FEF08A', card, 0, 0);
        bindThrottleClick(card, () => {
          this.revealedSet.add(idx);
          AudioManager.inst.playSfx(item.rarity === 'SSR' ? 'sfx_victory' : 'sfx_card', 0.8);
          this.render();
        });
      } else {
        const rColor = RARITY_COLORS[item.rarity];
        drawBox(card, w, h, item.rarity === 'SSR' ? '#451A03' : '#2B1B12', 14, rColor, item.rarity === 'SSR' ? 3.5 : 2);
        const avaSz = cols === 1 ? 132 : 84;
        const ava = createNode('Ava', avaSz, avaSz, card, 0, 18);
        void ArtAssetManager.inst.applyToNode(ava, 'art_battle', `heroes/hero_${item.heroId}_avatar`);
        createLabel(`${item.rarity}·${FACTION_META[cfg.faction].name}`, 13, rColor, card, 0, h / 2 - 18);
        createLabel(cfg.name, cols === 1 ? 24 : 16, '#FFFFFF', card, 0, -h / 2 + 54, w - 8, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
        const subTxt = item.isNew
          ? '★ 新门客'
          : `魂+${item.shardsGained} 印+${item.sealGained ?? 0}`;
        createLabel(subTxt, 12, item.isNew ? '#86EFAC' : '#FEF08A', card, 0, -h / 2 + 24, w - 6);
      }
    });

    if (!allRevealed) {
      createButton('全部翻开', 300, 68, '#D97706', '#FEF08A', panel, 0, -390, () => {
        this.lastResults.forEach((_, idx) => this.revealedSet.add(idx));
        AudioManager.inst.playSfx('sfx_card', 0.8);
        this.render();
      }, 22);
    } else {
      createButton('确 认', 240, 68, '#16A34A', '#86EFAC', panel, -146, -390, () => {
        const hasNew = this.lastResults.some((x) => x.isNew);
        this.lastResults = [];
        this.revealedSet.clear();
        this.render();
        if (hasNew && this.store.data.team.length < 5) {
          this.deps.onToast('获得新门客，快去「布阵」上阵吧！');
        }
      }, 22);

      if (this.currentPoolId !== 'newbie') {
        createButton(`再抽 ${this.lastPullCount} 次`, 240, 68, '#D97706', '#FEF08A', panel, 146, -390, () => {
          this.lastResults = [];
          this.revealedSet.clear();
          this.requestPull(this.lastPullCount);
        }, 22);
      }
    }
  }

  destroy(): void {
    this.recPopup?.destroy();
    if (this.root.isValid) this.root.destroy();
  }
}
