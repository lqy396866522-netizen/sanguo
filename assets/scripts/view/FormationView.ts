import { EventTouch, Label, Node, UIOpacity, UITransform, Vec3 } from 'cc';
import { FACTION_META, HERO_CONFIGS, HERO_MAP } from '../core/configs/HeroConfigs.ts';
import { evaluateTeamBonds } from '../core/meta/BondSystem.ts';
import { calcHeroPower } from '../core/meta/GrowthSystem.ts';
import type { FactionId, HeroConfig } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ButtonFX } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import { LineupRecommendPopup } from './LineupRecommendPopup';
import { LoreBondPopup } from './LoreBondPopup';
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
import { GuideTargetRegistry } from './GuideOverlay';

type FactionFilter = 'all' | FactionId;
const PRESET_NAME_POOL = ['推图主力', '毒爆队', '冰火队', '暴击队', '控场队', '守城队'];

export interface FormationViewDeps {
  onToast: (msg: string) => void;
  modalQueue?: ModalQueue;
  onGoGacha: () => void;
  onClose: () => void;
}

/**
 * 独立全屏布阵页（M1-06 FM-01 ~ FM-15）：
 * - 顶部预设方案 A/B/C（通关 1-3 解锁 B/C）+ 战术改名
 * - 5 个上阵槽位（3 号位标注「居中·覆盖广」，支持点击下阵、横向拖拽换位、满槽替换模式）
 * - 备选区阵营筛选 + 一键最强 / 清空 / 推荐阵容 / 保存确认
 */
export class FormationView {
  readonly root: Node;
  private store: PlayerStore;
  private deps: FormationViewDeps;
  private draftSlots: string[] = [];
  private factionFilter: FactionFilter = 'all';
  private pendingReplaceHeroId: string | null = null;
  private recPopup: LineupRecommendPopup | null = null;
  private dragGhost: Node | null = null;
  private dragHoverFrame: Node | null = null;

  constructor(parent: Node, store: PlayerStore, deps: FormationViewDeps) {
    this.store = store;
    this.deps = deps;
    this.root = createNode('FormationView', 750, 1334, parent, 0, 0);
    this.syncDraftFromStore();
    this.render();
  }

  private syncDraftFromStore(): void {
    const team = this.store.data.team;
    this.draftSlots = [0, 1, 2, 3, 4].map((i) => team[i] ?? '');
    this.pendingReplaceHeroId = null;
  }

  private getActiveIds(): string[] {
    return this.draftSlots.filter(Boolean);
  }

  render(): void {
    this.clearDragVisuals();
    destroyChildren(this.root);

    const bg = createNode('Bg', 750, 1334, this.root, 0, 0);
    drawBox(bg, 750, 1334, '#1B110C', 0);
    bg.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    // 标题栏
    createLabel('布 阵 编 队', 30, '#FEF08A', this.root, 0, 610, 300, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createButton('← 返回', 112, 46, '#593320', '#FEF08A', this.root, -296, 610, () => {
      this.saveAndClose();
    }, 18);

    this.renderPresetTabs();
    this.renderFormationSlots();
    this.renderCandidateArea();
    this.renderBottomButtons();
  }

  /** 1. 预设方案 A / B / C 页签（FM-10 / FM-11） */
  private renderPresetTabs(): void {
    const bar = createNode('PresetBar', 706, 58, this.root, 0, 540);
    const curIdx = this.store.getCurrentPresetIndex();
    const presets = this.store.getLineupPresets();

    presets.forEach((p, idx) => {
      const sel = idx === curIdx;
      const x = -236 + idx * 204;
      const tab = createNode(`Preset_${idx}`, 188, 48, bar, x, 0);
      tab.addComponent(ButtonFX);
      drawBox(tab, 188, 48, sel ? '#D97706' : p.unlocked ? '#3B2518' : '#261A14', 12, sel ? '#FEF08A' : '#8C5B35', sel ? 2.5 : 1.5);
      createLabel(
        p.unlocked ? p.name : `${p.name}🔒`,
        18,
        sel ? '#FEF08A' : p.unlocked ? '#FFFFFF' : '#94A3B8',
        tab,
        0,
        0,
        178,
        Label.HorizontalAlign.CENTER,
        '#1C100B',
        2,
        sel,
      );
      bindThrottleClick(tab, () => {
        if (sel) return;
        // 切换前先保存当前合法草稿
        const active = this.getActiveIds();
        if (active.length > 0) this.store.setLineupSlots(active);
        const res = this.store.switchPreset(idx);
        this.deps.onToast(res.message);
        if (res.ok) {
          this.syncDraftFromStore();
          this.render();
        }
      });
    });

    // 快捷改名按钮
    createButton('改名', 80, 44, '#593320', '#D4A36A', bar, 306, 0, () => {
      const curName = presets[curIdx]?.name ?? '方案一';
      const nextIdx = (PRESET_NAME_POOL.indexOf(curName) + 1) % PRESET_NAME_POOL.length;
      const r = this.store.renamePreset(curIdx, PRESET_NAME_POOL[nextIdx]);
      this.deps.onToast(r.message);
      this.render();
    }, 16);
  }

  /** 2. 上阵 5 槽位（支持拖拽换位 + 3 号位居中提示 + 替换模式高亮） */
  private renderFormationSlots(): void {
    const panel = createNode('SlotPanel', 706, 224, this.root, 0, 384);
    drawBox(panel, 706, 224, '#2B1B12', 16, '#D4A36A', 2, 242);

    const activeIds = this.getActiveIds();
    const bonds = evaluateTeamBonds(activeIds);
    const totalPower = activeIds.reduce((acc, id) => {
      const hs = this.store.data.heroes[id];
      return acc + (hs ? calcHeroPower(hs) : 0);
    }, 0);

    createLabel(
      this.pendingReplaceHeroId
        ? `替换模式：请点击任意槽位换入【${HERO_MAP[this.pendingReplaceHeroId]?.name ?? ''}】`
        : `出战编队 (${activeIds.length}/5)  战力 ${formatNum(totalPower)}  （按住槽位左右拖动可换位）`,
      17,
      this.pendingReplaceHeroId ? '#86EFAC' : '#FEF08A',
      panel,
      0,
      86,
      680,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      2,
      true,
    );

    for (let i = 0; i < 5; i++) {
      const hid = this.draftSlots[i];
      const sx = -268 + i * 134;
      const slot = createNode(`Slot_${i}`, 120, 114, panel, sx, 6);
      const isReplaceHighlight = Boolean(this.pendingReplaceHeroId);

      if (hid && this.store.data.heroes[hid]) {
        const cfg = HERO_MAP[hid];
        const hs = this.store.data.heroes[hid];
        drawBox(
          slot,
          120,
          114,
          '#3B2518',
          12,
          isReplaceHighlight ? '#4ADE80' : RARITY_COLORS[cfg.rarity],
          isReplaceHighlight ? 3.5 : 2.2,
        );
        const ava = createNode('Ava', 68, 68, slot, 0, 14);
        void ArtAssetManager.inst.applyToNode(ava, 'art_battle', `heroes/hero_${hid}_avatar`);
        createLabel(`${cfg.name}`, 14, '#FFFFFF', slot, 0, -28, 112, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
        createLabel(`Lv.${hs.level} 射${cfg.range}`, 11, '#FEF08A', slot, 0, -45, 112);

        // 支持短按（下阵或替换）+ 浏览器/触屏拖拽换位（完整覆盖 TOUCH_MOVE / TOUCH_END / TOUCH_CANCEL）
        const slotCenters = [-268, -134, 0, 134, 268];
        const panelUT = panel.getComponent(UITransform);
        const rootUT = this.root.getComponent(UITransform);
        let startUiX = 0;
        let startUiY = 0;
        let isDragging = false;
        let hoverSlotIdx = i;

        const calcTargetSlot = (e: EventTouch): number => {
          const loc = e.getUILocation();
          if (!panelUT) return i;
          const local = panelUT.convertToNodeSpaceAR(new Vec3(loc.x, loc.y, 0));
          let bestIdx = 0;
          let bestDist = Infinity;
          for (let k = 0; k < 5; k++) {
            const d = Math.abs(local.x - slotCenters[k]);
            if (d < bestDist) {
              bestDist = d;
              bestIdx = k;
            }
          }
          return bestIdx;
        };

        const createGhost = (e: EventTouch) => {
          this.clearDragVisuals();
          const ghost = createNode('DragGhost', 118, 112, this.root, 0, 0);
          drawBox(ghost, 118, 112, '#3B2518', 12, '#FEF08A', 3, 225);
          const gAva = createNode('Ava', 66, 66, ghost, 0, 12);
          void ArtAssetManager.inst.applyToNode(gAva, 'art_battle', `heroes/hero_${hid}_avatar`);
          createLabel(cfg.name, 14, '#FEF08A', ghost, 0, -32, 110, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
          const op = ghost.addComponent(UIOpacity);
          op.opacity = 210;
          this.dragGhost = ghost;

          const hover = createNode('DragHoverFrame', 126, 120, panel, slotCenters[i], 6);
          drawBox(hover, 126, 120, '#22C55E', 14, '#86EFAC', 3.5, 48);
          this.dragHoverFrame = hover;

          const loc = e.getUILocation();
          if (rootUT) {
            const p = rootUT.convertToNodeSpaceAR(new Vec3(loc.x, loc.y, 0));
            ghost.setPosition(p.x, p.y, 0);
          }
        };

        const finishTouch = (e: EventTouch, isCancel: boolean) => {
          const wasDragging = isDragging;
          const targetIdx = wasDragging ? calcTargetSlot(e) : i;
          isDragging = false;
          this.clearDragVisuals();

          if (wasDragging) {
            if (targetIdx !== i) {
              const tmp = this.draftSlots[i];
              this.draftSlots[i] = this.draftSlots[targetIdx];
              this.draftSlots[targetIdx] = tmp;
              AudioManager.inst.playSfx('sfx_click', 0.75);
              this.deps.onToast(`已将 ${cfg.name} 换至 ${targetIdx + 1} 号位`);
              this.render();
            }
            return;
          }

          if (isCancel) return;
          AudioManager.inst.playSfx('sfx_click', 0.65);
          if (this.pendingReplaceHeroId) {
            this.draftSlots[i] = this.pendingReplaceHeroId;
            this.pendingReplaceHeroId = null;
          } else {
            this.draftSlots[i] = '';
          }
          this.render();
        };

        slot.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
          const loc = e.getUILocation();
          startUiX = loc.x;
          startUiY = loc.y;
          isDragging = false;
          hoverSlotIdx = i;
        });

        slot.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
          if (this.pendingReplaceHeroId) return;
          const loc = e.getUILocation();
          const dist = Math.hypot(loc.x - startUiX, loc.y - startUiY);
          if (!isDragging && dist >= 12) {
            isDragging = true;
            createGhost(e);
          }
          if (isDragging) {
            if (this.dragGhost && this.dragGhost.isValid && rootUT) {
              const p = rootUT.convertToNodeSpaceAR(new Vec3(loc.x, loc.y, 0));
              this.dragGhost.setPosition(p.x, p.y, 0);
            }
            const nextHover = calcTargetSlot(e);
            if (nextHover !== hoverSlotIdx) {
              hoverSlotIdx = nextHover;
              if (this.dragHoverFrame && this.dragHoverFrame.isValid) {
                this.dragHoverFrame.setPosition(slotCenters[hoverSlotIdx], 6, 0);
              }
            }
          }
        });

        slot.on(Node.EventType.TOUCH_END, (e: EventTouch) => finishTouch(e, false));
        slot.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => finishTouch(e, true));
      } else {
        drawBox(slot, 120, 114, '#1E140E', 12, isReplaceHighlight ? '#4ADE80' : '#64748B', isReplaceHighlight ? 3 : 1.5);
        createLabel(i === 2 ? '空槽\n(居中位)' : '空槽', 16, '#94A3B8', slot, 0, 0);
        bindThrottleClick(slot, () => {
          if (this.pendingReplaceHeroId) {
            this.draftSlots[i] = this.pendingReplaceHeroId;
            this.pendingReplaceHeroId = null;
            this.render();
          } else {
            this.deps.onToast('请在下方备选区选择门客上阵');
          }
        });
      }

      // 3 号位居中覆盖提示
      if (i === 2) {
        createLabel('居中·覆盖广', 12, '#86EFAC', panel, sx, -64, 118, Label.HorizontalAlign.CENTER, '#1C100B', 2);
      }
    }

    const lore = this.store.getLoreBondSummary(activeIds);
    const bondParts: string[] = [];
    if (bonds.activations.length > 0) bondParts.push(bonds.activations.map((b) => `${b.label}(${b.effectDesc})`).join(' · '));
    if (lore.activeList.length > 0) bondParts.push(`典故：${lore.activeList.map((l) => `${l.name}(${l.deployedCount}/3)`).join(' · ')}`);
    const bondTxt =
      bondParts.length > 0
        ? `已激活：${bondParts.join('  |  ')}`
        : '提示：上阵同阵营或典故组合激活强力羁绊（点击查看）';
    const bondBar = createNode('BondBar', 680, 28, panel, 0, -90);
    createLabel(bondTxt, 14, '#FDE047', bondBar, 0, 0, 680, Label.HorizontalAlign.CENTER, '#1C100B', 2);
    bindThrottleClick(bondBar, () => {
      new LoreBondPopup(this.root, {
        store: this.store,
        previewTeamIds: activeIds,
        onToast: this.deps.onToast,
        onChanged: () => this.render(),
      });
    });
  }

  /** 3. 备选区（阵营筛选 + 已拥有英雄网格） */
  private renderCandidateArea(): void {
    // 阵营筛选行
    const filterRow = createNode('FacFilter', 706, 38, this.root, 0, 232);
    const factions: Array<{ key: FactionFilter; label: string }> = [
      { key: 'all', label: '全部' },
      { key: 'immortal', label: '仙神' },
      { key: 'demon', label: '妖灵' },
      { key: 'general', label: '名将' },
      { key: 'strategist', label: '奇谋' },
    ];
    factions.forEach((f, idx) => {
      const sel = this.factionFilter === f.key;
      const tab = createNode(`F_${f.key}`, 130, 34, filterRow, -276 + idx * 138, 0);
      drawBox(tab, 130, 34, sel ? '#D97706' : '#2B1B12', 10, sel ? '#FEF08A' : '#8C5B35', 1.5);
      createLabel(f.label, 16, sel ? '#FEF08A' : '#CBD5E1', tab, 0, 0);
      bindThrottleClick(tab, () => {
        this.factionFilter = f.key;
        this.render();
      });
    });

    const box = createNode('CandidateBox', 706, 650, this.root, 0, -124);
    drawBox(box, 706, 650, '#1E140E', 16, '#8C5B35', 2, 235);

    const ownedConfigs: HeroConfig[] = HERO_CONFIGS.filter((c) => {
      if (!this.store.data.heroes[c.id]) return false;
      if (this.factionFilter !== 'all' && c.faction !== this.factionFilter) return false;
      return true;
    }).sort((a, b) => {
      const pA = calcHeroPower(this.store.data.heroes[a.id]);
      const pB = calcHeroPower(this.store.data.heroes[b.id]);
      return pB - pA;
    });

    if (ownedConfigs.length === 0) {
      createLabel('该阵营暂无已拥有门客', 22, '#94A3B8', box, 0, 20);
      return;
    }

    ownedConfigs.slice(0, 16).forEach((cfg, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const x = -252 + col * 168;
      const y = 236 - row * 156;
      const hs = this.store.data.heroes[cfg.id];
      const slotIdx = this.draftSlots.indexOf(cfg.id);
      const inTeam = slotIdx >= 0;
      const isPending = this.pendingReplaceHeroId === cfg.id;

      const card = createNode(`Cand_${cfg.id}`, 156, 144, box, x, y);
      const border = isPending ? '#FACC15' : inTeam ? '#4ADE80' : RARITY_COLORS[cfg.rarity];
      drawBox(card, 156, 144, '#2B1B12', 12, border, inTeam || isPending ? 3 : 1.8);

      const ava = createNode('Ava', 78, 78, card, 0, 16);
      void ArtAssetManager.inst.applyToNode(ava, 'art_battle', `heroes/hero_${cfg.id}_avatar`);
      createLabel(cfg.name, 17, '#FFFFFF', card, 0, -32, 148, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
      createLabel(
        `Lv.${hs.level} ${inTeam ? `· ${slotIdx + 1}号位` : FACTION_META[cfg.faction].name}`,
        13,
        inTeam ? '#4ADE80' : '#FEF08A',
        card,
        0,
        -54,
      );

      bindThrottleClick(card, () => {
        if (inTeam) {
          // 已上阵 -> 下阵（FM-05）
          this.draftSlots[slotIdx] = '';
          this.pendingReplaceHeroId = null;
          this.render();
          return;
        }
        // 未上阵 -> 放入最左空槽；若 5 槽已满进入替换模式（FM-04）
        const emptyIdx = this.draftSlots.indexOf('');
        if (emptyIdx >= 0) {
          this.draftSlots[emptyIdx] = cfg.id;
          this.pendingReplaceHeroId = null;
        } else {
          this.pendingReplaceHeroId = this.pendingReplaceHeroId === cfg.id ? null : cfg.id;
        }
        this.render();
      });
    });
  }

  /** 4. 底部 4 按钮：一键最强 / 清空 / 推荐阵容 / 保存确认 */
  private renderBottomButtons(): void {
    const bar = createNode('BottomBtns', 706, 108, this.root, 0, -540);

    createButton('一键最强', 162, 62, '#0284C7', '#7DD3FC', bar, -264, 0, () => {
      this.store.autoFillBestTeam();
      this.syncDraftFromStore();
      this.deps.onToast('已为你配置最强阵容');
      this.render();
    }, 18);

    createButton('清空', 126, 62, '#991B1B', '#FCA5A5', bar, -104, 0, () => {
      if (this.getActiveIds().length === 0) return;
      const doClear = () => {
        this.draftSlots = ['', '', '', '', ''];
        this.pendingReplaceHeroId = null;
        this.render();
      };
      if (this.deps.modalQueue) {
        this.deps.modalQueue.showConfirm({
          title: '清空当前阵容',
          content: '确定要卸下当前方案的所有上阵门客吗？',
          danger: true,
          onConfirm: doClear,
        });
      } else {
        doClear();
      }
    }, 18);

    createButton('推荐阵容', 162, 62, '#7E22CE', '#E9D5FF', bar, 56, 0, () => {
      this.recPopup?.destroy();
      this.recPopup = new LineupRecommendPopup(this.root, this.store, {
        onToast: this.deps.onToast,
        modalQueue: this.deps.modalQueue,
        onApply: (heroIds) => {
          this.draftSlots = [0, 1, 2, 3, 4].map((i) => heroIds[i] ?? '');
          this.pendingReplaceHeroId = null;
          this.render();
        },
        onGoGacha: () => {
          this.destroy();
          this.deps.onGoGacha();
        },
      });
    }, 18);

    const saveBtn = createButton('保存出战', 186, 66, '#16A34A', '#86EFAC', bar, 246, 0, () => {
      this.saveAndClose();
    }, 20);
    if (this.store.getCurrentGuideStep()?.step === 9) {
      GuideTargetRegistry.register('btn_formation_save', saveBtn);
    }
  }

  private saveAndClose(): void {
    const active = this.getActiveIds();
    if (active.length === 0) {
      this.deps.onToast('至少上阵 1 名门客');
      return;
    }
    const res = this.store.setLineupSlots(active);
    if (res.ok && this.store.getCurrentGuideStep()?.step === 9) {
      this.store.advanceGuideStep(9);
    }
    this.deps.onToast(res.message);
    this.deps.onClose();
  }

  private clearDragVisuals(): void {
    if (this.dragGhost && this.dragGhost.isValid) this.dragGhost.destroy();
    if (this.dragHoverFrame && this.dragHoverFrame.isValid) this.dragHoverFrame.destroy();
    this.dragGhost = null;
    this.dragHoverFrame = null;
  }

  destroy(): void {
    this.clearDragVisuals();
    this.recPopup?.destroy();
    if (this.root.isValid) this.root.destroy();
  }
}
