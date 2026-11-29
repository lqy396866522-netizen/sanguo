import { Label, Node } from 'cc';
import {
  clearCurrentStage3Star,
  grantAllCoreResources,
  grantAllFactionSouls,
  grantAllHeroSouls,
  grantBagChests,
  grantSingleResource,
  levelUpTeamHeroes,
  unlockAllHeroes,
  unlockAllStages,
} from '../core/meta/DebugHelper.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ButtonFX } from '../fx';
import { AudioManager } from './AudioManager';
import type { ModalQueue } from './ModalQueue';
import {
  bindThrottleClick,
  createButton,
  createLabel,
  createNode,
  DESIGN_H,
  DESIGN_W,
  destroyChildren,
  drawBox,
  formatNum,
} from './UIKit';

type DebugTab = 'res' | 'hero' | 'stage';

/**
 * 首页 GM 调试面板（支持添加任意货币/阵营魂/全英雄魂/背包礼包、解锁全英雄与关卡进度）
 */
export function showDebugPanelPopup(
  modalLayer: Node,
  store: PlayerStore,
  modalQueue: ModalQueue,
  onToast: (msg: string) => void,
  onChanged: () => void,
): void {
  let activeTab: DebugTab = 'res';

  const mask = createNode('DebugMask', DESIGN_W, DESIGN_H, modalLayer, 0, 0);
  drawBox(mask, DESIGN_W, DESIGN_H, '#000000', 0, undefined, 0, 185);
  const close = () => {
    if (mask.isValid) mask.destroy();
    onChanged();
  };
  mask.on(Node.EventType.TOUCH_END, close);

  const panel = createNode('DebugPanel', 660, 880, mask, 0, 10);
  drawBox(panel, 660, 880, '#1E1410', 20, '#38BDF8', 3, 252);
  panel.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
    e.propagationStopped = true;
  });

  createLabel('GM 测试调试面板', 30, '#7DD3FC', panel, 0, 392, 480, Label.HorizontalAlign.CENTER, '#0F172A', 3, true);

  const closeBtn = createNode('BtnClose', 50, 50, panel, 286, 392);
  closeBtn.addComponent(ButtonFX);
  drawBox(closeBtn, 50, 50, '#334155', 25, '#7DD3FC', 2);
  createLabel('×', 30, '#FFFFFF', closeBtn, 0, 2, 46, Label.HorizontalAlign.CENTER);
  bindThrottleClick(closeBtn, () => {
    AudioManager.inst.playSfx('sfx_click', 0.65);
    close();
  });

  const tabBar = createNode('DebugTabs', 600, 52, panel, 0, 326);
  const body = createNode('DebugBody', 610, 680, panel, 0, -46);

  const tabs: Array<{ key: DebugTab; label: string }> = [
    { key: 'res', label: '货币与材料' },
    { key: 'hero', label: '门客与魂石' },
    { key: 'stage', label: '关卡与引导' },
  ];

  const renderBody = () => {
    destroyChildren(tabBar);
    destroyChildren(body);

    tabs.forEach((t, idx) => {
      const sel = activeTab === t.key;
      createButton(
        t.label,
        186,
        46,
        sel ? '#0284C7' : '#334155',
        sel ? '#FEF08A' : '#E2E8F0',
        tabBar,
        -196 + idx * 196,
        0,
        () => {
          AudioManager.inst.playSfx('sfx_click', 0.65);
          activeTab = t.key;
          renderBody();
        },
        19,
      );
    });

    if (activeTab === 'res') {
      createButton('一键全加常用资源（测试大礼包）', 540, 62, '#D97706', '#FFFFFF', body, 0, 294, () => {
        grantAllCoreResources(store);
        onToast('已发放：铜钱+10万 元宝+1万 粮草+5万 将符+200 招贤/扫荡令+50 等');
        onChanged();
        renderBody();
      }, 21);

      const singles: Array<{ id: string; label: string; amount: number }> = [
        { id: 'coin', label: '铜钱 +5万', amount: 50000 },
        { id: 'gem', label: '元宝 +5000', amount: 5000 },
        { id: 'food', label: '粮草 +2万', amount: 20000 },
        { id: 'tier_token', label: '将符 +100', amount: 100 },
        { id: 'recruit_token', label: '招贤令 +20', amount: 20 },
        { id: 'sweep_token', label: '扫荡令 +20', amount: 20 },
        { id: 'recruit_seal', label: '招贤印 +50', amount: 50 },
        { id: 'any_soul', label: '万能魂 +50', amount: 50 },
        { id: 'speed_token', label: '加速令 +20', amount: 20 },
        { id: 'wood', label: '木材 +500', amount: 500 },
        { id: 'iron', label: '铁矿 +500', amount: 500 },
      ];

      singles.forEach((it, idx) => {
        const col = idx % 2;
        const row = Math.floor(idx / 2);
        const x = col === 0 ? -142 : 142;
        const y = 204 - row * 68;
        const cur = store.resources.get(it.id);
        createButton(
          `${it.label} (现${formatNum(cur)})`,
          266,
          54,
          '#1E293B',
          '#86EFAC',
          body,
          x,
          y,
          () => {
            grantSingleResource(store, it.id, it.amount);
            onToast(`已添加 ${it.label}`);
            onChanged();
            renderBody();
          },
          17,
        );
      });

      createButton('4 大阵营魂各 +50', 266, 54, '#7C3AED', '#FFFFFF', body, 142, 204 - 5 * 68, () => {
        grantAllFactionSouls(store, 50);
        onToast('仙神/妖灵/名将/奇谋 阵营魂各 +50');
        onChanged();
        renderBody();
      }, 17);
    } else if (activeTab === 'hero') {
      const ownedCnt = Object.keys(store.data.heroes).length;
      createLabel(
        `当前拥有门客：${ownedCnt}/16   当前阵容战力：${formatNum(store.getTeamPower())}`,
        21,
        '#FEF08A',
        body,
        0,
        290,
        560,
      );

      createButton('一键解锁全部 16 名门客', 520, 66, '#15803D', '#FFFFFF', body, 0, 206, () => {
        const added = unlockAllHeroes(store);
        onToast(added > 0 ? `已解锁 ${added} 名新门客（现共 16 名）` : '已拥有全部 16 名门客');
        onChanged();
        renderBody();
      }, 22);

      createButton('全部 16 英雄本体魂各 +50', 520, 66, '#0284C7', '#FFFFFF', body, 0, 120, () => {
        grantAllHeroSouls(store, 50);
        onToast('全部 16 名英雄本体魂各 +50');
        onChanged();
        renderBody();
      }, 22);

      createButton('当前上阵门客全体 +5 级（自动进阶）', 520, 66, '#D97706', '#FFFFFF', body, 0, 34, () => {
        levelUpTeamHeroes(store, 5);
        onToast(`上阵门客已全部 +5 级，战力升至 ${formatNum(store.getTeamPower())}`);
        onChanged();
        renderBody();
      }, 21);

      createButton('发放背包礼包（铜钱/粮箱/魂锦盒 各+10）', 520, 66, '#7C3AED', '#FFFFFF', body, 0, -52, () => {
        grantBagChests(store, 10);
        onToast('已往背包发放 3 种测试礼包各 10 个');
        onChanged();
        renderBody();
      }, 20);
    } else {
      createLabel(
        `当前选中：第 ${store.data.currentStage} 关   最高已通关：第 ${store.data.maxClearedStage} 关`,
        21,
        '#FEF08A',
        body,
        0,
        290,
        560,
      );

      createButton('当前关卡直接 3 星通关（含首通奖）', 520, 66, '#15803D', '#FFFFFF', body, 0, 206, () => {
        const sid = clearCurrentStage3Star(store);
        onToast(`第 ${sid} 关已按 3 星通关结算，自动解锁下一关！`);
        onChanged();
        renderBody();
      }, 21);

      createButton('一键解锁全部 20 关（全 3 星可扫荡）', 520, 66, '#0284C7', '#FFFFFF', body, 0, 120, () => {
        unlockAllStages(store);
        onToast('已解锁全部 20 关（全 3 星评价）');
        onChanged();
        renderBody();
      }, 21);

      createButton('跳过新手强引导（置为已完成）', 520, 66, '#475569', '#FFFFFF', body, 0, 34, () => {
        store.skipNewbieGuide();
        onToast('已跳过新手强引导');
        onChanged();
        renderBody();
      }, 21);

      createButton('重置全新存档（清空本地测试数据）', 520, 66, '#991B1B', '#FCA5A5', body, 0, -90, () => {
        modalQueue.showConfirm({
          title: '确认重置全新存档？',
          content: '将清空当前设备所有进度与测试资源，恢复为新号初始状态，确定继续？',
          danger: true,
          confirmText: '确认重置',
          onConfirm: () => {
            store.resetToFreshSave();
            onToast('已重置为全新存档');
            close();
          },
        });
      }, 21);
    }
  };

  renderBody();
}
