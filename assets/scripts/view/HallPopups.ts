import { Label, Node } from 'cc';
import { HERO_MAP } from '../core/configs/HeroConfigs.ts';
import { getStageConfig } from '../core/configs/StageConfigs.ts';
import { getStageStars, LOCAL_GIFT_CODES, SWEEP_DAILY_LIMIT } from '../core/meta/StageManager.ts';
import type { FactionId } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { ButtonFX } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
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

const FACTION_LABEL_MAP: Record<FactionId, string> = {
  immortal: '仙神',
  demon: '妖灵',
  general: '名将',
  strategist: '奇谋',
};

const PRESET_NICKNAMES = [
  '卧龙主公',
  '赤壁统帅',
  '无双城主',
  '九天星君',
  '虎啸山林',
  '风云谋士',
  '神机大帅',
  '凌云镇将',
];

function createModalShell(
  parent: Node,
  title: string,
  width: number,
  height: number,
  onClose?: () => void,
): { mask: Node; panel: Node; close: () => void } {
  const mask = createNode('HallPopupMask', DESIGN_W, DESIGN_H, parent, 0, 0);
  drawBox(mask, DESIGN_W, DESIGN_H, '#000000', 0, undefined, 0, 175);
  const close = () => {
    if (mask.isValid) mask.destroy();
    onClose?.();
  };
  mask.on(Node.EventType.TOUCH_END, close);

  const panel = createNode('HallPopupPanel', width, height, mask, 0, 10);
  drawBox(panel, width, height, '#2B1B12', 18, '#D4A36A', 3, 250);
  panel.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
    e.propagationStopped = true;
  });

  createLabel(title, 30, '#FEF08A', panel, 0, height / 2 - 42, width - 100, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);

  const closeBtn = createNode('BtnClose', 52, 52, panel, width / 2 - 42, height / 2 - 42);
  closeBtn.addComponent(ButtonFX);
  drawBox(closeBtn, 52, 52, '#593320', 26, '#D4A36A', 2);
  createLabel('×', 32, '#FFFFFF', closeBtn, 0, 2, 48, Label.HorizontalAlign.CENTER, '#2B1408', 2.5, true);
  bindThrottleClick(closeBtn, () => {
    AudioManager.inst.playSfx('sfx_click', 0.7);
    close();
  });

  return { mask, panel, close };
}

/**
 * 玩家信息弹窗（档案改名 / 更换头像 / 游戏设置 / 礼包兑换）
 */
export function showPlayerInfoPopup(
  modalLayer: Node,
  store: PlayerStore,
  modalQueue: ModalQueue,
  onToast: (msg: string) => void,
  onChanged: () => void,
): void {
  type SubTab = 'profile' | 'avatar' | 'settings' | 'gift';
  let activeTab: SubTab = 'profile';
  let nameIdx = 0;

  const { panel } = createModalShell(modalLayer, '主公档案', 650, 740);
  const tabBar = createNode('SubTabBar', 600, 56, panel, 0, 268);
  const body = createNode('SubBody', 600, 560, panel, 0, -48);

  const tabs: Array<{ key: SubTab; label: string }> = [
    { key: 'profile', label: '档案改名' },
    { key: 'avatar', label: '更换头像' },
    { key: 'settings', label: '游戏设置' },
    { key: 'gift', label: '礼包兑换' },
  ];

  const renderContent = () => {
    destroyChildren(tabBar);
    destroyChildren(body);

    tabs.forEach((t, idx) => {
      const selected = activeTab === t.key;
      const btn = createNode(`Tab_${t.key}`, 142, 48, tabBar, -222 + idx * 148, 0);
      btn.addComponent(ButtonFX);
      drawBox(btn, 142, 48, selected ? '#B45309' : '#3B2518', 10, selected ? '#FEF08A' : '#8C6239', 2);
      createLabel(t.label, 21, selected ? '#FEF08A' : '#E2E8F0', btn, 0, 0, 134, Label.HorizontalAlign.CENTER, '#2B1408', 2, true);
      bindThrottleClick(btn, () => {
        AudioManager.inst.playSfx('sfx_click', 0.65);
        activeTab = t.key;
        renderContent();
      });
    });

    const data = store.data;
    const profile = data.profile ?? {
      name: '主公',
      avatar: 'hud_avatar_lord',
      nobility: 1,
      vip: 0,
      vipExp: 0,
      renamedCount: 0,
    };

    if (activeTab === 'profile') {
      // 头像与基础信息卡
      const infoCard = createNode('InfoCard', 580, 190, body, 0, 170);
      drawBox(infoCard, 580, 190, '#3B2518', 14, '#8C6239', 2);

      const avaNode = createNode('AvaPreview', 108, 108, infoCard, -210, 8);
      if (profile.avatar && profile.avatar !== 'hud_avatar_lord' && HERO_MAP[profile.avatar]) {
        void ArtAssetManager.inst.applyToNode(avaNode, 'resources', `art/heroes/hero_${profile.avatar}`);
      } else {
        void ArtAssetManager.inst.applyToNode(avaNode, 'resources', 'art/icons/hud_avatar_lord');
      }
      const frame = createNode('AvaFrame', 128, 128, infoCard, -210, 10);
      void ArtAssetManager.inst.applyToNode(frame, 'resources', 'art/icons/hud_avatar_frame');

      const days = Math.max(1, Math.floor((Date.now() - (data.createdAt ?? Date.now())) / 86400_000) + 1);
      createLabel(`主公昵称：${profile.name}`, 26, '#FEF08A', infoCard, 55, 56, 360, Label.HorizontalAlign.LEFT, '#2B1408', 2.5, true);
      createLabel(`UID：${data.uid ?? 'SG-LOCAL'}`, 19, '#CBD5E1', infoCard, 55, 16, 360, Label.HorizontalAlign.LEFT);
      createLabel(`当前战力：${formatNum(store.getTeamPower())}   主线：第 ${data.maxClearedStage} 关`, 20, '#86EFAC', infoCard, 55, -20, 360, Label.HorizontalAlign.LEFT);
      createLabel(`爵位 Lv.${profile.nobility}   VIP ${profile.vip}   创角第 ${days} 天`, 19, '#FDE68A', infoCard, 55, -56, 360, Label.HorizontalAlign.LEFT);

      // 改名区（兼容微信真机与浏览器预览）
      const renameCard = createNode('RenameCard', 580, 250, body, 0, -76);
      drawBox(renameCard, 580, 250, '#3B2518', 14, '#8C6239', 2);
      const isFree = profile.renamedCount === 0;
      const candidate = PRESET_NICKNAMES[nameIdx % PRESET_NICKNAMES.length];

      createLabel('修改主公雅号', 24, '#FEF08A', renameCard, 0, 86, 480, Label.HorizontalAlign.CENTER, '#2B1408', 2.5, true);
      createLabel(
        isFree ? '首次修改昵称完全免费（限 2~8 字）' : '后续修改昵称需消耗 200 元宝（限 2~8 字）',
        19,
        isFree ? '#86EFAC' : '#FCD34D',
        renameCard,
        0,
        46,
        520,
        Label.HorizontalAlign.CENTER,
      );

      const previewBox = createNode('NamePreviewBox', 340, 56, renameCard, -75, -14);
      drawBox(previewBox, 340, 56, '#1E140E', 10, '#D4A36A', 2);
      createLabel(candidate, 24, '#FFFFFF', previewBox, 0, 0, 310, Label.HorizontalAlign.CENTER, '#2B1408', 2, true);

      createButton('换个雅号', 156, 56, '#475569', '#FFFFFF', renameCard, 188, -14, () => {
        AudioManager.inst.playSfx('sfx_click', 0.65);
        nameIdx = (nameIdx + 1) % PRESET_NICKNAMES.length;
        renderContent();
      }, 20);

      createButton(
        isFree ? '确认改名（免费）' : '确认改名（200 元宝）',
        340,
        62,
        isFree ? '#15803D' : '#D97706',
        '#FFFFFF',
        renameCard,
        0,
        -88,
        () => {
          const res = store.renamePlayer(candidate);
          if (res.ok) {
            AudioManager.inst.playSfx('sfx_levelup', 0.75);
            onToast(res.message);
            onChanged();
            renderContent();
          } else if (res.missingId === 'gem') {
            modalQueue.showResourceShortage({
              resourceId: 'gem',
              currentAmount: res.currentAmount ?? 0,
              requiredAmount: res.requiredAmount ?? 200,
              maxClearedStage: store.data.maxClearedStage,
              onRoute: () => onToast('可通过通关主线、章节宝箱或引导任务获取元宝'),
            });
          } else {
            onToast(res.message);
          }
        },
        22,
      );
    } else if (activeTab === 'avatar') {
      createLabel('选择已解锁头像（点击即刻生效）', 21, '#FDE68A', body, 0, 236, 560, Label.HorizontalAlign.CENTER);
      const ownedIds = ['hud_avatar_lord', ...Object.keys(data.heroes)];
      const cols = 4;
      const cellW = 136;
      const cellH = 132;
      const maxShow = Math.min(ownedIds.length, 12);

      for (let i = 0; i < maxShow; i++) {
        const key = ownedIds[i];
        const col = i % cols;
        const row = Math.floor(i / cols);
        const x = -204 + col * cellW;
        const y = 148 - row * cellH;
        const isCurrent = (profile.avatar || 'hud_avatar_lord') === key;

        const cell = createNode(`AvaCell_${key}`, 118, 118, body, x, y);
        cell.addComponent(ButtonFX);
        drawBox(cell, 118, 118, isCurrent ? '#78350F' : '#3B2518', 14, isCurrent ? '#FEF08A' : '#8C6239', isCurrent ? 3 : 1.5);

        const img = createNode('Img', 78, 78, cell, 0, 12);
        if (key === 'hud_avatar_lord') {
          void ArtAssetManager.inst.applyToNode(img, 'resources', 'art/icons/hud_avatar_lord');
        } else {
          void ArtAssetManager.inst.applyToNode(img, 'resources', `art/heroes/hero_${key}`);
        }
        const lbl = key === 'hud_avatar_lord' ? '城主' : (HERO_MAP[key]?.name ?? key);
        createLabel(lbl, 17, isCurrent ? '#FEF08A' : '#FFFFFF', cell, 0, -40, 110, Label.HorizontalAlign.CENTER, '#2B1408', 2, true);

        bindThrottleClick(cell, () => {
          const res = store.setPlayerAvatar(key);
          if (res.ok) {
            AudioManager.inst.playSfx('sfx_click', 0.7);
            onToast(`已更换头像为【${lbl}】`);
            onChanged();
            renderContent();
          }
        });
      }
    } else if (activeTab === 'settings') {
      const settings = data.settings;
      const rows: Array<{ key: 'music' | 'sfx' | 'vibrate' | 'powerSave' | 'autoBattle'; label: string; desc: string }> = [
        { key: 'music', label: '背景音乐', desc: '主城与战斗场景古风配乐' },
        { key: 'sfx', label: '游戏音效', desc: '按钮点击、技能释放与战报音效' },
        { key: 'vibrate', label: '震动反馈', desc: '大招爆发与 Boss 登场轻震提示' },
        { key: 'powerSave', label: '省电模式', desc: '降低非关键粒子刷新以节省电量' },
        { key: 'autoBattle', label: '自动大招', desc: '进入战斗后默认自动释放英雄大招' },
      ];

      rows.forEach((r, idx) => {
        const y = 190 - idx * 96;
        const row = createNode(`Set_${r.key}`, 580, 82, body, 0, y);
        drawBox(row, 580, 82, '#3B2518', 12, '#8C6239', 1.5);
        createLabel(r.label, 23, '#FEF08A', row, -100, 14, 340, Label.HorizontalAlign.LEFT, '#2B1408', 2, true);
        createLabel(r.desc, 17, '#CBD5E1', row, -100, -18, 340, Label.HorizontalAlign.LEFT);

        const isOn = Boolean(settings?.[r.key]);
        createButton(isOn ? '已开启' : '已关闭', 126, 48, isOn ? '#15803D' : '#475569', '#FFFFFF', row, 200, 0, () => {
          const next = store.toggleSetting(r.key);
          if (r.key === 'music' || r.key === 'sfx') {
            AudioManager.inst.applySettings(
              Boolean(store.data.settings?.music),
              Boolean(store.data.settings?.sfx),
            );
          }
          AudioManager.inst.playSfx('sfx_click', 0.65);
          onToast(`${r.label}${next ? '已开启' : '已关闭'}`);
          renderContent();
        }, 19);
      });
    } else if (activeTab === 'gift') {
      createLabel('测试福利兑换码（每个兑换码限领 1 次）', 21, '#FDE68A', body, 0, 224, 560, Label.HorizontalAlign.CENTER);
      const redeemed = data.profile?.redeemedCodes ?? [];
      const entries = Object.entries(LOCAL_GIFT_CODES);

      entries.forEach(([code, info], idx) => {
        const y = 128 - idx * 124;
        const used = redeemed.includes(code);
        const card = createNode(`Gift_${code}`, 580, 108, body, 0, y);
        drawBox(card, 580, 108, '#3B2518', 14, used ? '#64748B' : '#D4A36A', 2);

        createLabel(`${info.label}  [${code}]`, 23, used ? '#94A3B8' : '#FEF08A', card, -70, 20, 380, Label.HorizontalAlign.LEFT, '#2B1408', 2, true);
        const rewardText = Object.entries(info.rewards)
          .map(([k, v]) => `${k === 'gem' ? '元宝' : k === 'coin' ? '铜钱' : k === 'food' ? '粮草' : k === 'tier_token' ? '将符' : k === 'recruit_token' ? '招贤令' : k === 'sweep_token' ? '扫荡令' : '万能魂'}×${v}`)
          .join('  ');
        createLabel(rewardText, 18, '#CBD5E1', card, -70, -20, 380, Label.HorizontalAlign.LEFT);

        createButton(used ? '已领取' : '立即兑换', 132, 54, used ? '#546E7A' : '#D97706', '#FFFFFF', card, 200, 0, () => {
          const res = store.redeemGiftCode(code);
          if (res.ok && res.rewards) {
            AudioManager.inst.playSfx('sfx_coin', 0.85);
            modalQueue.showSummary({
              title: `兑换成功 · ${res.label ?? code}`,
              items: Object.entries(res.rewards).map(([resourceId, amount]) => ({ resourceId, amount })),
            });
            onChanged();
            renderContent();
          } else {
            onToast(res.message);
          }
        }, 19);
      });
    }
  };

  renderContent();
}

/**
 * 战力构成与最划算前 3 条提升途径弹窗
 */
export function showPowerBreakdownPopup(
  modalLayer: Node,
  store: PlayerStore,
  onRoute: (route: 'team' | 'formation' | 'gacha' | 'wall') => void,
): void {
  const report = store.getPowerBreakdown();
  const { panel, close } = createModalShell(modalLayer, '战力构成与提升指南', 640, 740);

  createLabel(
    `当前总战力：${formatNum(report.totalPower)}`,
    26,
    '#FEF08A',
    panel,
    0,
    274,
    560,
    Label.HorizontalAlign.CENTER,
    '#2B1408',
    3,
    true,
  );

  // 5 项战力条形图
  report.items.forEach((it, idx) => {
    const y = 216 - idx * 46;
    const pct = Math.round(it.ratio * 100);
    createLabel(it.label, 20, '#F8FAFC', panel, -225, y, 120, Label.HorizontalAlign.LEFT, '#2B1408', 2, true);

    const track = createNode(`Track_${idx}`, 320, 22, panel, 15, y);
    drawBox(track, 320, 22, '#1E140E', 11, '#8C6239', 1);
    const fillW = Math.max(12, Math.round(316 * it.ratio));
    const fill = createNode('Fill', fillW, 18, track, -158 + fillW / 2, 0);
    drawBox(fill, fillW, 18, it.colorHex, 9);

    createLabel(`${pct}%`, 19, '#FEF08A', panel, 232, y, 80, Label.HorizontalAlign.RIGHT, '#2B1408', 2, true);
  });

  createLabel('推荐提升途径（按性价比排序）', 23, '#86EFAC', panel, 0, -24, 560, Label.HorizontalAlign.CENTER, '#2B1408', 2.5, true);

  report.suggestions.forEach((sug, idx) => {
    const y = -98 - idx * 92;
    const card = createNode(`Sug_${idx}`, 580, 80, panel, 0, y);
    drawBox(card, 580, 80, '#3B2518', 12, '#D4A36A', 1.8);

    createLabel(`${idx + 1}. ${sug.title}`, 21, '#FEF08A', card, -72, 16, 400, Label.HorizontalAlign.LEFT, '#2B1408', 2, true);
    createLabel(sug.desc, 16, '#CBD5E1', card, -72, -16, 400, Label.HorizontalAlign.LEFT);

    createButton('前往', 110, 48, '#15803D', '#FFFFFF', card, 212, 0, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      close();
      onRoute(sug.route);
    }, 20);
  });
}

/**
 * 关卡详情弹窗（敌人弱点 / 天时说明 / 首通与重复掉落 / 星级 / 挑战与扫荡入口）
 */
export function showStageDetailPopup(
  modalLayer: Node,
  store: PlayerStore,
  stageId: number,
  callbacks: {
    onChallenge: () => void;
    onSweep: (times: number) => void;
  },
): void {
  const cfg = getStageConfig(stageId);
  const stars = getStageStars(store.data, stageId);
  const isFirst = stageId > store.data.maxClearedStage;
  const teamPower = store.getTeamPower();
  const sweepUsed = store.data.stage?.sweepUsedToday ?? 0;
  const sweepTokens = store.resources.get('sweep_token');

  const { panel, close } = createModalShell(modalLayer, `第 ${cfg.chapter} 章 · ${cfg.name}`, 640, 720);

  // 星级与战力对比
  const starStr = stars > 0 ? `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}` : '尚未通关';
  createLabel(
    `历史评分：${starStr}   波次：共 ${cfg.waves.length} 波`,
    22,
    stars === 3 ? '#FACC15' : '#E2E8F0',
    panel,
    0,
    264,
    560,
    Label.HorizontalAlign.CENTER,
    '#2B1408',
    2.5,
    true,
  );

  const powerOk = teamPower >= Math.floor(cfg.recommendedPower * 0.7);
  createLabel(
    `当前战力 ${formatNum(teamPower)}  /  推荐战力 ${formatNum(cfg.recommendedPower)}`,
    21,
    powerOk ? '#86EFAC' : '#FCA5A5',
    panel,
    0,
    224,
    560,
    Label.HorizontalAlign.CENTER,
    '#2B1408',
    2,
    true,
  );

  // 天时信息块
  const weatherBox = createNode('WeatherBox', 576, 98, panel, 0, 140);
  drawBox(weatherBox, 576, 98, '#3B2518', 12, '#38BDF8', 1.8);
  createLabel(`本关天时：${cfg.weatherName ?? '清明'}`, 22, '#7DD3FC', weatherBox, 0, 24, 540, Label.HorizontalAlign.LEFT, '#2B1408', 2, true);
  createLabel(cfg.weatherDesc ?? '天朗气清，无特殊增减益。', 18, '#E2E8F0', weatherBox, 0, -16, 540, Label.HorizontalAlign.LEFT);

  // 敌人特征与弱点标签
  const enemyBox = createNode('EnemyBox', 576, 120, panel, 0, 14);
  drawBox(enemyBox, 576, 120, '#3B2518', 12, '#F59E0B', 1.8);
  createLabel('敌军特征与弱点提示', 21, '#FCD34D', enemyBox, 0, 36, 540, Label.HorizontalAlign.LEFT, '#2B1408', 2, true);
  const tags = (cfg.enemyTags ?? ['均衡妖潮']).join('  |  ');
  createLabel(tags, 18, '#FFFFFF', enemyBox, 0, 0, 540, Label.HorizontalAlign.LEFT);
  const recFactions = (cfg.recommendedFactions ?? ['immortal', 'general'])
    .map((f) => FACTION_LABEL_MAP[f])
    .join(' / ');
  createLabel(`推荐阵营：${recFactions}`, 18, '#86EFAC', enemyBox, 0, -34, 540, Label.HorizontalAlign.LEFT);

  // 掉落预览
  const rewardBox = createNode('RewardBox', 576, 130, panel, 0, -130);
  drawBox(rewardBox, 576, 130, '#3B2518', 12, '#D4A36A', 1.8);
  createLabel(
    isFirst ? '首通奖励预览' : '重复通关 / 扫荡奖励预览',
    21,
    '#FEF08A',
    rewardBox,
    0,
    38,
    540,
    Label.HorizontalAlign.LEFT,
    '#2B1408',
    2,
    true,
  );
  const dropLine = isFirst
    ? `元宝 +${cfg.rewardGem}   铜钱 +${formatNum(cfg.rewardGold)}   粮草 +${cfg.rewardExpPill}   将符 +${cfg.rewardStone}`
    : `铜钱 +${formatNum(cfg.rewardGold)}   粮草 +${cfg.rewardExpPill}   将符 +${Math.max(1, Math.round(cfg.rewardStone * 0.5))}`;
  createLabel(dropLine, 19, '#FFFFFF', rewardBox, 0, 0, 540, Label.HorizontalAlign.LEFT);
  createLabel(
    `今日已扫荡：${sweepUsed}/${SWEEP_DAILY_LIMIT}   持有扫荡令：${sweepTokens}`,
    17,
    '#CBD5E1',
    rewardBox,
    0,
    -36,
    540,
    Label.HorizontalAlign.LEFT,
  );

  // 底部操作按钮
  if (stars >= 3) {
    const canSweep = sweepTokens >= 1 && sweepUsed < SWEEP_DAILY_LIMIT;
    createButton(
      '扫荡 1 次',
      230,
      66,
      canSweep ? '#0284C7' : '#546E7A',
      '#FFFFFF',
      panel,
      -132,
      -278,
      () => {
        close();
        callbacks.onSweep(1);
      },
      23,
    );
    createButton(
      '进入挑战',
      230,
      66,
      '#D97706',
      '#FFFFFF',
      panel,
      132,
      -278,
      () => {
        close();
        callbacks.onChallenge();
      },
      23,
    );
  } else {
    createButton(
      '进入挑战',
      340,
      66,
      '#D97706',
      '#FFFFFF',
      panel,
      0,
      -278,
      () => {
        close();
        callbacks.onChallenge();
      },
      24,
    );
  }
}
