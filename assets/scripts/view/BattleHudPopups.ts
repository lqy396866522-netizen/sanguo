import { Label, Node } from 'cc';
import type { BattleWorld } from '../core/battle/BattleWorld.ts';
import { HERO_MAP } from '../core/configs/HeroConfigs.ts';
import type { TraitConfig } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { AudioManager } from './AudioManager';
import {
  createButton,
  createLabel,
  createNode,
  DESIGN_H,
  DESIGN_W,
  destroyChildren,
  drawBox,
  formatNum,
  TRAIT_COLORS,
} from './UIKit';

/**
 * 1. 详细战报统计弹窗（支持【输出排行 / 控制与辅助】双视角切换）
 */
export function showDetailedBattleStatsPopup(
  modalLayer: Node,
  world: BattleWorld,
  onClose: () => void,
): void {
  let mode: 'dps' | 'support' = 'dps';
  const mask = createNode('StatsMask', DESIGN_W, DESIGN_H, modalLayer, 0, 0);
  drawBox(mask, DESIGN_W, DESIGN_H, '#020617', 0, undefined, 0, 190);
  const close = () => {
    if (mask.isValid) mask.destroy();
    onClose();
  };
  mask.on(Node.EventType.TOUCH_END, close);

  const panel = createNode('StatsPanel', 640, 720, mask, 0, 10);
  drawBox(panel, 640, 720, '#2B1B12', 20, '#D4A36A', 3, 252);
  panel.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
    e.propagationStopped = true;
  });

  createLabel('详细战报统计', 32, '#FEF08A', panel, 0, 306, 480, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);
  createLabel(
    `${world.stage.name}  ·  第 ${world.waveIndex + 1}/${world.totalWaves} 波  ·  击杀 ${world.killCount}`,
    18,
    '#CBD5E1',
    panel,
    0,
    262,
    560,
  );

  const tabBar = createNode('TabBar', 520, 48, panel, 0, 206);
  const body = createNode('StatsBody', 590, 420, panel, 0, -28);

  const renderBody = () => {
    destroyChildren(tabBar);
    destroyChildren(body);

    createButton(
      '输出伤害榜',
      230,
      46,
      mode === 'dps' ? '#D97706' : '#3B2518',
      mode === 'dps' ? '#FEF08A' : '#CBD5E1',
      tabBar,
      -126,
      0,
      () => {
        AudioManager.inst.playSfx('sfx_click', 0.65);
        mode = 'dps';
        renderBody();
      },
      19,
    );
    createButton(
      '控制与辅助榜',
      230,
      46,
      mode === 'support' ? '#0284C7' : '#3B2518',
      mode === 'support' ? '#FEF08A' : '#CBD5E1',
      tabBar,
      126,
      0,
      () => {
        AudioManager.inst.playSfx('sfx_click', 0.65);
        mode = 'support';
        renderBody();
      },
      19,
    );

    const list = world.getDpsLeaderboard();
    const sorted =
      mode === 'dps'
        ? list
        : [...list].sort(
            (a, b) =>
              b.controlTriggers * 100 + b.healOrShield - (a.controlTriggers * 100 + a.healOrShield),
          );

    const maxSupport = Math.max(
      1,
      ...sorted.map((s) => s.controlTriggers * 100 + s.healOrShield),
    );

    sorted.slice(0, 5).forEach((entry, idx) => {
      const y = 166 - idx * 80;
      const row = createNode(`StatRow_${idx}`, 580, 68, body, 0, y);
      drawBox(row, 580, 68, '#1E140E', 12, idx === 0 ? '#F59E0B' : '#593320', 1.6);

      createLabel(
        `${idx + 1}. ${entry.name} Lv.${entry.level}`,
        20,
        idx === 0 ? '#FEF08A' : '#FFFFFF',
        row,
        -150,
        14,
        240,
        Label.HorizontalAlign.LEFT,
      );

      if (mode === 'dps') {
        createLabel(
          `伤害 ${formatNum(entry.damage)} (${(entry.share * 100).toFixed(1)}%)  ·  击杀 ${entry.kills}  ·  大招 ${entry.ultCasts}`,
          16,
          '#86EFAC',
          row,
          82,
          14,
          380,
          Label.HorizontalAlign.RIGHT,
        );
      } else {
        createLabel(
          `控制 ${entry.controlTriggers} 次  ·  治疗/护盾 ${formatNum(entry.healOrShield)}  ·  大招 ${entry.ultCasts}`,
          16,
          '#7DD3FC',
          row,
          82,
          14,
          380,
          Label.HorizontalAlign.RIGHT,
        );
      }

      const ratio =
        mode === 'dps'
          ? Math.min(1, entry.share)
          : Math.min(1, (entry.controlTriggers * 100 + entry.healOrShield) / maxSupport);
      const track = createNode('Track', 540, 12, row, 0, -16);
      drawBox(track, 540, 12, '#0F172A', 6);
      const fw = Math.max(8, Math.round(540 * ratio));
      const fill = createNode('Fill', fw, 12, track, -270 + fw / 2, 0);
      drawBox(fill, fw, 12, mode === 'dps' ? (idx === 0 ? '#F59E0B' : '#22C55E') : '#38BDF8', 6);
    });
  };

  renderBody();

  createButton('继续战斗', 260, 62, '#D97706', '#FFFFFF', panel, 0, -304, () => {
    AudioManager.inst.playSfx('sfx_click', 0.7);
    close();
  }, 22);
}

/**
 * 2. 不可逆二次确认弹窗（退出战斗 / 重新开始，不提供今日不再提示）
 */
export function showIrreversibleBattleConfirm(
  modalLayer: Node,
  title: string,
  content: string,
  confirmText: string,
  onConfirm: () => void,
  onCancel: () => void,
): void {
  const mask = createNode('BattleConfirmMask', DESIGN_W, DESIGN_H, modalLayer, 0, 0);
  drawBox(mask, DESIGN_W, DESIGN_H, '#000000', 0, undefined, 0, 195);

  const box = createNode('ConfirmBox', 540, 320, mask, 0, 20);
  drawBox(box, 540, 320, '#2B1B12', 18, '#EF4444', 3, 254);

  createLabel(title, 30, '#FCA5A5', box, 0, 108, 460, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);
  createLabel(content, 21, '#F8FAFC', box, 0, 22, 460, Label.HorizontalAlign.CENTER);

  createButton('继续战斗', 200, 62, '#475569', '#FFFFFF', box, -118, -94, () => {
    AudioManager.inst.playSfx('sfx_click', 0.7);
    if (mask.isValid) mask.destroy();
    onCancel();
  }, 21);
  createButton(confirmText, 200, 62, '#B91C1C', '#FFFFFF', box, 118, -94, () => {
    AudioManager.inst.playSfx('sfx_click', 0.75);
    if (mask.isValid) mask.destroy();
    onConfirm();
  }, 21);
}

/**
 * 3. 完整暂停菜单弹窗（继续 / 重新开始 / 战斗设置 / 退出战斗）
 */
export function showBattlePauseMenuPopup(
  modalLayer: Node,
  store: PlayerStore,
  cb: {
    onResume: () => void;
    onReplay: () => void;
    onExit: () => void;
  },
): void {
  const mask = createNode('PauseMenuMask', DESIGN_W, DESIGN_H, modalLayer, 0, 0);
  drawBox(mask, DESIGN_W, DESIGN_H, '#020617', 0, undefined, 0, 195);

  const panel = createNode('PausePanel', 560, 620, mask, 0, 10);
  drawBox(panel, 560, 620, '#2B1B12', 20, '#D4A36A', 3, 252);

  createLabel('战斗已暂停', 34, '#FEF08A', panel, 0, 250, 460, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);

  // 快捷战斗设置（音乐 / 音效 / 震动）
  const setWrap = createNode('SetWrap', 500, 180, panel, 0, 102);
  const renderSettings = () => {
    destroyChildren(setWrap);
    const s = store.data.settings;
    const items: Array<{ key: 'music' | 'sfx' | 'vibrate'; label: string }> = [
      { key: 'music', label: '背景音乐' },
      { key: 'sfx', label: '战斗音效' },
      { key: 'vibrate', label: '震动反馈' },
    ];
    items.forEach((it, idx) => {
      const y = 56 - idx * 58;
      const row = createNode(`SRow_${it.key}`, 480, 48, setWrap, 0, y);
      drawBox(row, 480, 48, '#3B2518', 10, '#8C6239', 1.2);
      createLabel(it.label, 20, '#F8FAFC', row, -90, 0, 240, Label.HorizontalAlign.LEFT);
      const on = Boolean(s?.[it.key]);
      createButton(on ? '开' : '关', 96, 36, on ? '#15803D' : '#475569', '#FFFFFF', row, 174, 0, () => {
        store.toggleSetting(it.key);
        if (it.key === 'music' || it.key === 'sfx') {
          AudioManager.inst.applySettings(
            Boolean(store.data.settings?.music),
            Boolean(store.data.settings?.sfx),
          );
        }
        AudioManager.inst.playSfx('sfx_click', 0.65);
        renderSettings();
      }, 18);
    });
  };
  renderSettings();

  createButton('继续战斗', 360, 66, '#15803D', '#FFFFFF', panel, 0, -56, () => {
    AudioManager.inst.playSfx('sfx_click', 0.7);
    if (mask.isValid) mask.destroy();
    cb.onResume();
  }, 23);

  createButton('重新开始本关', 360, 62, '#D97706', '#FFFFFF', panel, 0, -140, () => {
    AudioManager.inst.playSfx('sfx_click', 0.7);
    showIrreversibleBattleConfirm(
      modalLayer,
      '确认重新开始？',
      '将放弃当前波次进度并重新挑战本关，确定继续？',
      '确认重开',
      () => {
        if (mask.isValid) mask.destroy();
        cb.onReplay();
      },
      () => {},
    );
  }, 21);

  createButton('退出返回主城', 360, 62, '#991B1B', '#FFFFFF', panel, 0, -222, () => {
    AudioManager.inst.playSfx('sfx_click', 0.7);
    showIrreversibleBattleConfirm(
      modalLayer,
      '确认退出战斗？',
      '退出将视为放弃，本局不发放任何奖励（不消耗资源），确定退出？',
      '确认退出',
      () => {
        if (mask.isValid) mask.destroy();
        cb.onExit();
      },
      () => {},
    );
  }, 21);
}

/**
 * 4. 已选词条详情气泡弹窗（点击右侧已选词条项触发）
 */
export function showSelectedTraitDetailPopup(
  modalLayer: Node,
  trait: TraitConfig,
  stacks: number,
  onClose: () => void,
): void {
  const style = TRAIT_COLORS[trait.color];
  const mask = createNode('TraitDetailMask', DESIGN_W, DESIGN_H, modalLayer, 0, 0);
  drawBox(mask, DESIGN_W, DESIGN_H, '#020617', 0, undefined, 0, 175);
  const close = () => {
    if (mask.isValid) mask.destroy();
    onClose();
  };
  mask.on(Node.EventType.TOUCH_END, close);

  const panel = createNode('TraitDetailPanel', 560, 380, mask, 0, 20);
  drawBox(panel, 560, 380, style.bg, 20, style.border, 3, 252);
  panel.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
    e.propagationStopped = true;
  });

  const owner = trait.heroId ? (HERO_MAP[trait.heroId]?.name ?? '') : style.label;
  createLabel(`[${owner}] ${trait.name}`, 28, style.border, panel, 0, 128, 500, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
  createLabel(`当前等级：Lv.${stacks} / ${trait.maxStacks}`, 20, '#FEF08A', panel, 0, 78, 460);

  const curDesc = trait.levelDescs[Math.max(0, stacks - 1)] ?? trait.desc;
  createLabel(`当前效果：${curDesc}`, 21, '#F8FAFC', panel, 0, 10, 490, Label.HorizontalAlign.LEFT);

  if (stacks < trait.maxStacks && trait.levelDescs[stacks]) {
    createLabel(`下级效果：${trait.levelDescs[stacks]}`, 18, '#86EFAC', panel, 0, -54, 490, Label.HorizontalAlign.LEFT);
  } else {
    createLabel('已达该词条最高等级！', 18, '#FACC15', panel, 0, -54, 490, Label.HorizontalAlign.CENTER);
  }

  createButton('关闭并继续', 240, 58, '#D97706', '#FFFFFF', panel, 0, -132, () => {
    AudioManager.inst.playSfx('sfx_click', 0.7);
    close();
  }, 21);
}
