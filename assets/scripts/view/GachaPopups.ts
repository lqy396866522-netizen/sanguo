import { Label, Node } from 'cc';
import {
  FACTION_SHOP_ITEMS,
  GACHA_LEVEL_REWARDS,
  GACHA_MILESTONE_REWARDS,
  GACHA_POOLS,
  type GachaPoolId,
} from '../core/configs/GachaConfigs.ts';
import { HERO_MAP } from '../core/configs/HeroConfigs.ts';
import {
  ensureFactionShopWeek,
  ensureGachaSave,
  getPoolSsrIds,
  getPoolState,
} from '../core/meta/GachaSystem.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { AudioManager } from './AudioManager';
import type { ModalQueue } from './ModalQueue';
import {
  bindThrottleClick,
  createButton,
  createLabel,
  createNode,
  drawBox,
  RARITY_COLORS,
} from './UIKit';

function buildPopupShell(parent: Node, title: string, w: number, h: number, onClose: () => void): Node {
  const mask = createNode('GachaPopupMask', 750, 1334, parent, 0, 0);
  drawBox(mask, 750, 1334, '#000000', 0, undefined, 0, 190);
  mask.on(Node.EventType.TOUCH_END, () => {
    mask.destroy();
    onClose();
  });

  const panel = createNode('Panel', w, h, mask, 0, 16);
  drawBox(panel, w, h, '#2B1B12', 18, '#FEF08A', 3, 252);
  panel.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
    e.propagationStopped = true;
  });

  createLabel(title, 28, '#FEF08A', panel, 0, h / 2 - 44, w - 120, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
  createButton('×', 46, 46, '#593320', '#D4A36A', panel, w / 2 - 38, h / 2 - 42, () => {
    mask.destroy();
    onClose();
  }, 24);
  return panel;
}

/** 1. 卡池详情弹窗（池内英雄、概率公示、保底规则、近 50 条历史） */
export function openPoolDetailPopup(parent: Node, store: PlayerStore, poolId: GachaPoolId, onClose: () => void): void {
  const cfg = GACHA_POOLS[poolId];
  const st = getPoolState(store.data, poolId);
  const panel = buildPopupShell(parent, `${cfg.name} · 概率与记录`, 640, 820, onClose);

  createLabel(
    `基础概率：SSR 2.0%（随招贤等级最高 +1.0%） · SR 18.0% · R 80.0%\n软硬保底：第 40 抽起每抽 SSR 概率 +6%，第 ${cfg.hardPity} 抽必出 SSR\n十连保底：每次十连至少获得 1 名 SR 及以上门客`,
    17,
    '#CBD5E1',
    panel,
    0,
    296,
    580,
    Label.HorizontalAlign.LEFT,
  );

  const heroNames = cfg.heroIds
    .map((id) => {
      const h = HERO_MAP[id];
      return h ? `[${h.rarity}]${h.name}` : id;
    })
    .join('  ');
  createLabel(`池内门客：${heroNames}`, 16, '#FEF08A', panel, 0, 178, 580, Label.HorizontalAlign.LEFT);

  createLabel(`本池近 10 条招募记录（共保留 50 条，当前已保底 ${st.sinceSSR}/${cfg.hardPity}）：`, 17, '#86EFAC', panel, 0, 82, 580, Label.HorizontalAlign.LEFT);

  const hist = (st.history ?? []).slice(0, 10);
  if (hist.length === 0) {
    createLabel('暂无招募记录', 20, '#94A3B8', panel, 0, -60);
  } else {
    hist.forEach((h, idx) => {
      const hero = HERO_MAP[h.heroId];
      const y = 34 - idx * 36;
      createLabel(
        `${idx + 1}. [${h.rarity}] ${hero?.name ?? h.heroId}`,
        17,
        RARITY_COLORS[h.rarity],
        panel,
        -120,
        y,
        320,
        Label.HorizontalAlign.LEFT,
      );
      const dt = new Date(h.ts);
      const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
      createLabel(
        `${pad(dt.getHours())}:${pad(dt.getMinutes())}:${pad(dt.getSeconds())}`,
        15,
        '#94A3B8',
        panel,
        180,
        y,
        160,
        Label.HorizontalAlign.RIGHT,
      );
    });
  }
}

/** 2. 招贤赐福弹窗（天命定向 SSR 选择 + 累计招募里程碑领取） */
export function openBlessingPopup(
  parent: Node,
  store: PlayerStore,
  poolId: GachaPoolId,
  modalQueue: ModalQueue | undefined,
  onToast: (msg: string) => void,
  onRefresh: () => void,
): void {
  const render = () => {
    const old = parent.getChildByName('GachaPopupMask');
    if (old) old.destroy();

    const g = ensureGachaSave(store.data);
    const st = getPoolState(store.data, poolId);
    const ssrIds = getPoolSsrIds(poolId);
    const panel = buildPopupShell(parent, '招贤赐福 · 天命定向与里程碑', 650, 880, onRefresh);

    // 上半区：天命定向
    createLabel(
      `当前卡池【${GACHA_POOLS[poolId].name}】天命定向（保底必出选定 SSR）`,
      19,
      '#FEF08A',
      panel,
      0,
      344,
      600,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2,
      true,
    );

    if (ssrIds.length <= 1) {
      const only = HERO_MAP[ssrIds[0]];
      createLabel(
        `本池 SSR 已自动锁定：【${only?.name ?? '西楚霸王'}】（无需手动更换）`,
        18,
        '#86EFAC',
        panel,
        0,
        290,
      );
    } else {
      ssrIds.slice(0, 4).forEach((hid, idx) => {
        const hero = HERO_MAP[hid];
        if (!hero) return;
        const selected = st.destinyHeroId === hid;
        const x = -210 + idx * 140;
        const card = createNode(`Dest_${hid}`, 128, 90, panel, x, 274);
        drawBox(card, 128, 90, selected ? '#78350F' : '#3B2518', 12, selected ? '#FEF08A' : '#8C5B35', selected ? 3 : 1.5);
        createLabel(hero.name, 18, selected ? '#FEF08A' : '#FFFFFF', card, 0, 14, 120, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
        createLabel(selected ? '✓ 已定向' : '点击定向', 14, selected ? '#86EFAC' : '#CBD5E1', card, 0, -20);
        bindThrottleClick(card, () => {
          if (selected) return;
          const apply = () => {
            const res = store.setGachaDestiny(poolId, hid);
            onToast(res.message);
            render();
          };
          if (st.destinyHeroId && st.sinceSSR > 0 && modalQueue) {
            modalQueue.showConfirm({
              title: '更换天命定向警告',
              content: `当前已累积 ${st.sinceSSR} 抽保底，更换天命将重置为 ${Math.floor(st.sinceSSR / 2)} 抽，确定更换？`,
              danger: true,
              onConfirm: apply,
            });
          } else {
            apply();
          }
        });
      });
    }

    // 下半区：累计招募里程碑
    createLabel(
      `累计招募里程碑（当前累计 ${g.totalPulls} 抽）`,
      20,
      '#FEF08A',
      panel,
      0,
      166,
      600,
      Label.HorizontalAlign.LEFT,
      '#1C100B',
      2,
      true,
    );

    GACHA_MILESTONE_REWARDS.forEach((m, idx) => {
      const y = 96 - idx * 96;
      const claimed = g.milestoneClaimed.includes(m.pulls);
      const reached = g.totalPulls >= m.pulls;
      const row = createNode(`Mile_${m.pulls}`, 600, 82, panel, 0, y);
      drawBox(row, 600, 82, '#3B2518', 12, reached && !claimed ? '#86EFAC' : '#8C5B35', 1.8);

      createLabel(`累计 ${m.pulls} 抽`, 20, '#FEF08A', row, -210, 16, 150, Label.HorizontalAlign.LEFT, '#1C100B', 2, true);
      createLabel(m.desc, 16, '#E2E8F0', row, -56, -18, 420, Label.HorizontalAlign.LEFT);

      const btnLabel = claimed ? '已领取' : reached ? '领取' : `${g.totalPulls}/${m.pulls}`;
      createButton(
        btnLabel,
        124,
        48,
        claimed ? '#475569' : reached ? '#16A34A' : '#334155',
        claimed ? '#94A3B8' : reached ? '#86EFAC' : '#64748B',
        row,
        218,
        0,
        () => {
          if (claimed || !reached) return;
          const res = store.claimGachaMilestone(m.pulls);
          if (res.ok) AudioManager.inst.playSfx('sfx_victory', 0.75);
          onToast(res.message);
          render();
        },
        17,
      );
    });
  };
  render();
}

/** 3. 阵营商店弹窗（招贤印兑换，每周一 UTC+8 00:00 刷新限购） */
export function openFactionShopPopup(
  parent: Node,
  store: PlayerStore,
  onToast: (msg: string) => void,
  onRefresh: () => void,
): void {
  const render = () => {
    const old = parent.getChildByName('GachaPopupMask');
    if (old) old.destroy();

    const bought = ensureFactionShopWeek(store.data);
    const seals = store.resources.get('recruit_seal');
    const panel = buildPopupShell(parent, '阵营商店 · 招贤印兑换', 650, 880, onRefresh);

    createLabel(
      `当前招贤印：${seals}   （重复门客自动转化招贤印 · 每周一 00:00 刷新限购）`,
      17,
      '#FDE047',
      panel,
      0,
      356,
      600,
    );

    FACTION_SHOP_ITEMS.slice(0, 8).forEach((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = col === 0 ? -152 : 152;
      const y = 240 - row * 156;
      const used = bought[item.id] ?? 0;
      const soldOut = used >= item.weeklyLimit;
      const enough = seals >= item.sealPrice;

      const card = createNode(`Shop_${item.id}`, 286, 138, panel, x, y);
      drawBox(card, 286, 138, '#3B2518', 12, !soldOut && enough ? '#FEF08A' : '#8C5B35', 1.8);
      createLabel(item.name, 19, '#FFFFFF', card, 0, 38, 260, Label.HorizontalAlign.CENTER, '#1C100B', 2, true);
      createLabel(`本周限购 ${used}/${item.weeklyLimit}`, 15, '#CBD5E1', card, 0, 6);

      createButton(
        soldOut ? '已售罄' : `${item.sealPrice} 招贤印`,
        180,
        44,
        soldOut ? '#475569' : enough ? '#D97706' : '#64748B',
        soldOut ? '#94A3B8' : '#FEF08A',
        card,
        0,
        -38,
        () => {
          const res = store.buyFactionShopItem(item.id);
          if (res.ok) AudioManager.inst.playSfx('sfx_levelup', 0.75);
          onToast(res.message);
          render();
        },
        16,
      );
    });
  };
  render();
}

/** 4. 招贤等级奖励弹窗 */
export function openGachaLevelPopup(
  parent: Node,
  store: PlayerStore,
  onToast: (msg: string) => void,
  onRefresh: () => void,
): void {
  const render = () => {
    const old = parent.getChildByName('GachaPopupMask');
    if (old) old.destroy();

    const g = ensureGachaSave(store.data);
    const panel = buildPopupShell(parent, `招贤等级奖励（当前 Lv.${g.level}）`, 640, 840, onRefresh);

    GACHA_LEVEL_REWARDS.slice(0, 7).forEach((entry, idx) => {
      const y = 290 - idx * 96;
      const claimed = g.levelRewardClaimed.includes(entry.level);
      const reached = g.level >= entry.level;
      const row = createNode(`LvRew_${entry.level}`, 590, 82, panel, 0, y);
      drawBox(row, 590, 82, '#3B2518', 12, reached && !claimed ? '#86EFAC' : '#8C5B35', 1.8);

      createLabel(`Lv.${entry.level}`, 22, '#FEF08A', row, -230, 0, 90, Label.HorizontalAlign.LEFT, '#1C100B', 2, true);
      createLabel(entry.desc, 16, '#E2E8F0', row, -42, 0, 340, Label.HorizontalAlign.LEFT);

      createButton(
        claimed ? '已领取' : reached ? '领取' : '未达成',
        120,
        46,
        claimed ? '#475569' : reached ? '#16A34A' : '#334155',
        claimed ? '#94A3B8' : '#86EFAC',
        row,
        214,
        0,
        () => {
          if (claimed || !reached) return;
          const res = store.claimGachaLevelReward(entry.level);
          if (res.ok) AudioManager.inst.playSfx('sfx_victory', 0.75);
          onToast(res.message);
          render();
        },
        17,
      );
    });
  };
  render();
}
