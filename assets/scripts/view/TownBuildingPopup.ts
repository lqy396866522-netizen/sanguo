import { Label, Node, Vec3 } from 'cc';
import {
  getTownInstantGemCost,
  TOWN_AD_DAILY_LIMIT,
  TOWN_BUILDING_MAP,
  TOWN_FREE_FINISH_SEC,
} from '../core/configs/TownConfigs.ts';
import type { TownBuildingId } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ConfettiLayer } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import {
  createButton,
  createLabel,
  createNode,
  destroyChildren,
  drawBox,
  formatNum,
} from './UIKit';

export interface TownBuildingPopupOptions {
  store: PlayerStore;
  buildingId: TownBuildingId;
  onToast: (msg: string) => void;
  onRouteGacha: () => void;
  /** 集市建筑「前往集市」：关闭本弹窗后由外层打开集市商店 */
  onOpenMarket?: () => void;
  /** 书院建筑「前往书院」：关闭本弹窗后由外层打开书院研究 */
  onOpenAcademy?: () => void;
  /** 兵营建筑「前往兵营」：关闭本弹窗后由外层打开守城兵营 */
  onOpenBarracks?: () => void;
  onChanged?: () => void;
}

function formatRemainSec(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/**
 * 《城镇建筑详情与升级》弹窗（M4-4.1）
 */
export class TownBuildingPopup {
  readonly root: Node;
  private store: PlayerStore;
  private opts: TownBuildingPopupOptions;

  constructor(parent: Node, opts: TownBuildingPopupOptions) {
    this.store = opts.store;
    this.opts = opts;
    this.root = createNode('TownBuildingPopup', 750, 1334, parent, 0, 0);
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

    const summary = this.store.getTownSummary();
    const b = summary.buildings.find((x) => x.id === this.opts.buildingId);
    const cfg = TOWN_BUILDING_MAP[this.opts.buildingId];
    if (!b || !cfg) {
      this.close();
      return;
    }

    const panel = createNode('Panel', 660, 760, this.root, 0, 20);
    drawBox(panel, 660, 760, '#241610', 22, cfg.colorHex, 2.5, 250);

    createLabel(`${b.name}  Lv.${b.level}/${b.maxLevel}`, 26, '#FEF08A', panel, 0, 336, 480, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('✕', 46, 46, '#593320', '#FEF08A', panel, 294, 336, () => {
      AudioManager.inst.playSfx('sfx_click', 0.65);
      this.close();
    }, 22);

    // 建筑图标与简介
    const iconWrap = createNode('IconWrap', 148, 148, panel, -206, 206);
    drawBox(iconWrap, 148, 148, '#1B110C', 16, cfg.colorHex, 2);
    const fallbackLbl = createLabel(cfg.name.slice(0, 2), 34, cfg.colorHex, iconWrap, 0, 0, 130, Label.HorizontalAlign.CENTER, '#1C100B', 2.5, true);
    const iconImg = createNode('Img', 132, 132, iconWrap, 0, 0);
    void ArtAssetManager.inst.applyToNode(iconImg, 'resources', `art/town/${cfg.iconKey}`, () => {
      if (fallbackLbl.isValid) fallbackLbl.node.active = false;
    });

    createLabel(cfg.desc, 16, '#E2E8F0', panel, 86, 232, 390, Label.HorizontalAlign.LEFT);

    // 产出/加成信息卡
    const infoBox = createNode('InfoBox', 600, 128, panel, 0, 50);
    drawBox(infoBox, 600, 128, '#1B110C', 14, '#8C5B35', 1.5, 240);
    if (b.category === 'resource' && b.produceResource) {
      const resNames: Record<string, string> = { wood: '木材', iron: '玄铁', coin: '铜钱', food: '粮草' };
      const rName = resNames[b.produceResource] ?? b.produceResource;
      createLabel(
        `当前产量：${formatNum(b.ratePerHour)} ${rName} / 小时（含府邸+${Math.round(summary.mansionOutputPct * 100)}%）`,
        17,
        '#86EFAC',
        infoBox,
        -60,
        28,
        440,
        Label.HorizontalAlign.LEFT,
      );
      createLabel(
        `当前待收取：${formatNum(b.pendingAmount)} ${rName}`,
        17,
        '#FEF08A',
        infoBox,
        -60,
        -16,
        440,
        Label.HorizontalAlign.LEFT,
      );
      createButton(
        '收取',
        120,
        52,
        b.pendingAmount > 0 ? '#15803D' : '#475569',
        '#FEF08A',
        infoBox,
        220,
        0,
        () => {
          const res = this.store.collectTownBuilding(b.id);
          this.opts.onToast(res.message);
          if (res.ok) {
            AudioManager.inst.playSfx('sfx_coin', 0.85);
            ConfettiLayer.burst(this.root, new Vec3(220, 50, 0), 16);
            this.opts.onChanged?.();
            this.render();
          }
        },
        16,
      );
    } else if (b.id === 'mansion') {
      createLabel(
        `当前加成：全城产量 +${Math.round(summary.mansionOutputPct * 100)}%  ·  城墙血量 +${Math.round(summary.mansionWallHpPct * 100)}%`,
        17,
        '#86EFAC',
        infoBox,
        0,
        20,
        560,
        Label.HorizontalAlign.CENTER,
      );
      createLabel(
        `其余建筑最高可升至 Lv.${b.level}`,
        16,
        '#FDE68A',
        infoBox,
        0,
        -20,
        560,
        Label.HorizontalAlign.CENTER,
      );
    } else {
      createLabel(
        b.id === 'recruit'
          ? '功能状态：招贤馆已开放，可随时前往抽卡'
          : b.id === 'market'
            ? '功能状态：集市已开放，每日刷新货架，升级解锁折扣货架'
            : b.id === 'academy'
              ? '功能状态：书院已开放，可研究兵法/天时/经济 10 项科技'
              : b.id === 'barracks'
                ? '功能状态：兵营已开放，可造守城兵并携带出战，开局转城墙护盾'
            : '功能状态：可提前升级筹备，专属玩法将在后续版本开放',
        16,
        '#7DD3FC',
        infoBox,
        -70,
        0,
        420,
        Label.HorizontalAlign.LEFT,
      );
      createButton(
        b.id === 'recruit' ? '前往招贤' : b.id === 'market' ? '前往集市' : b.id === 'academy' ? '前往书院' : b.id === 'barracks' ? '前往兵营' : '查看预告',
        130,
        48,
        '#B45309',
        '#FEF08A',
        infoBox,
        215,
        0,
        () => {
          if (b.id === 'recruit') {
            this.close();
            this.opts.onRouteGacha();
          } else if (b.id === 'market' && this.opts.onOpenMarket) {
            this.close();
            this.opts.onOpenMarket();
          } else if (b.id === 'academy' && this.opts.onOpenAcademy) {
            this.close();
            this.opts.onOpenAcademy();
          } else if (b.id === 'barracks' && this.opts.onOpenBarracks) {
            this.close();
            this.opts.onOpenBarracks();
          } else {
            this.opts.onToast(`【${b.name}】专属功能将在后续版本开放，升级可提前积累等级优势！`);
          }
        },
        15,
      );
    }

    // 底部：升级区 或 建造队列加速区
    const actionBox = createNode('ActionBox', 600, 260, panel, 0, -174);
    drawBox(actionBox, 600, 260, '#2F1E16', 16, '#B88B5A', 1.6, 240);

    if (b.upgradingItem) {
      createLabel(
        `正在扩建至 Lv.${b.upgradingItem.targetLevel} · 剩余 ${formatRemainSec(b.remainSec)}`,
        20,
        '#FEF08A',
        actionBox,
        0,
        92,
        560,
        Label.HorizontalAlign.CENTER,
        '#1C100B',
        2.5,
        true,
      );

      const freeOk = b.remainSec <= TOWN_FREE_FINISH_SEC;
      const tokens = this.store.resources.get('speed_token');
      const adUsed = this.store.data.daily?.adCounts?.town_speedup ?? 0;
      const adRemain = Math.max(0, TOWN_AD_DAILY_LIMIT - adUsed);
      const gemCost = getTownInstantGemCost(b.remainSec);

      createButton(
        freeOk ? '免费秒建!' : `免费(≤${TOWN_FREE_FINISH_SEC}s)`,
        250,
        54,
        freeOk ? '#15803D' : '#475569',
        '#FEF08A',
        actionBox,
        -136,
        24,
        () => {
          const r = this.store.speedUpTownQueue(b.id, 'free');
          this.opts.onToast(r.message);
          if (r.ok) {
            AudioManager.inst.playSfx('sfx_levelup', 0.8);
            this.opts.onChanged?.();
            this.render();
          }
        },
        16,
      );

      createButton(
        `加速令-5分 (${tokens})`,
        250,
        54,
        tokens >= 1 ? '#0284C7' : '#475569',
        '#FEF08A',
        actionBox,
        136,
        24,
        () => {
          const r = this.store.speedUpTownQueue(b.id, 'token');
          this.opts.onToast(r.message);
          if (r.ok) {
            AudioManager.inst.playSfx('sfx_click', 0.75);
            this.opts.onChanged?.();
            this.render();
          }
        },
        16,
      );

      createButton(
        `广告-15分 (${adRemain}/${TOWN_AD_DAILY_LIMIT})`,
        250,
        54,
        adRemain > 0 ? '#7C3AED' : '#475569',
        '#FEF08A',
        actionBox,
        -136,
        -50,
        () => {
          const r = this.store.speedUpTownQueue(b.id, 'ad');
          this.opts.onToast(r.message);
          if (r.ok) {
            AudioManager.inst.playSfx('sfx_click', 0.75);
            this.opts.onChanged?.();
            this.render();
          }
        },
        16,
      );

      createButton(
        `元宝秒完 (${gemCost}💎)`,
        250,
        54,
        '#B45309',
        '#FEF08A',
        actionBox,
        136,
        -50,
        () => {
          const r = this.store.speedUpTownQueue(b.id, 'gem');
          this.opts.onToast(r.message);
          if (r.ok) {
            AudioManager.inst.playSfx('sfx_levelup', 0.85);
            ConfettiLayer.burst(this.root, new Vec3(0, 0, 0), 20);
            this.opts.onChanged?.();
            this.render();
          }
        },
        16,
      );
    } else if (b.level >= b.maxLevel) {
      createLabel('该建筑已达到当前版本最高等级！', 20, '#4ADE80', actionBox, 0, 0, 540, Label.HorizontalAlign.CENTER);
    } else {
      createLabel(
        `下一级 Lv.${b.level + 1} · 建造耗时 ${formatRemainSec(b.upgradeDurationSec)}`,
        19,
        '#FEF08A',
        actionBox,
        0,
        88,
        560,
        Label.HorizontalAlign.CENTER,
      );
      const cCoin = this.store.resources.get('coin');
      const cWood = this.store.resources.get('wood');
      const cIron = this.store.resources.get('iron');
      const enough = cCoin >= b.upgradeCost.coin && cWood >= b.upgradeCost.wood && cIron >= b.upgradeCost.iron;
      createLabel(
        `消耗：铜钱 ${formatNum(b.upgradeCost.coin)}${b.upgradeCost.wood > 0 ? `  ·  木材 ${formatNum(b.upgradeCost.wood)}` : ''}${b.upgradeCost.iron > 0 ? `  ·  玄铁 ${formatNum(b.upgradeCost.iron)}` : ''}`,
        17,
        enough ? '#86EFAC' : '#FCA5A5',
        actionBox,
        0,
        36,
        560,
        Label.HorizontalAlign.CENTER,
      );
      if (b.blockReason) {
        createLabel(`提示：${b.blockReason}`, 15, '#FBBF24', actionBox, 0, -6, 560, Label.HorizontalAlign.CENTER);
      }

      createButton(
        b.canUpgrade ? `升级至 Lv.${b.level + 1}` : b.blockReason ?? '暂不可升级',
        300,
        58,
        b.canUpgrade && enough ? '#0284C7' : '#475569',
        '#FEF08A',
        actionBox,
        0,
        -68,
        () => {
          const r = this.store.startTownUpgrade(b.id);
          this.opts.onToast(r.message);
          if (r.ok) {
            AudioManager.inst.playSfx('sfx_click', 0.8);
            this.opts.onChanged?.();
            this.render();
          }
        },
        18,
      );
    }
  }
}
