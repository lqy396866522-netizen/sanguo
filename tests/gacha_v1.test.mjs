import assert from 'node:assert/strict';
import test from 'node:test';
import { HERO_MAP } from '../assets/scripts/core/configs/HeroConfigs.ts';
import {
  calcGachaCostPlan,
  getPoolState,
} from '../assets/scripts/core/meta/GachaSystem.ts';
import { SeededRng } from '../assets/scripts/core/SeededRng.ts';
import { TimeService } from '../assets/scripts/core/TimeService.ts';
import { LocalRepository } from '../assets/scripts/data/LocalRepository.ts';
import { PlayerStore } from '../assets/scripts/data/PlayerStore.ts';

function createMemRepo() {
  const map = new Map();
  return new LocalRepository(
    {
      getItem: (k) => (map.has(k) ? map.get(k) : null),
      setItem: (k, v) => map.set(k, v),
      removeItem: (k) => map.delete(k),
    },
    30,
  );
}

test('M1-07 T-01: 每日免费单抽、招贤令优先 + 元宝 150/抽自动补差', () => {
  const now = Date.UTC(2026, 10, 29, 4, 0, 0);
  TimeService.setMockNow(now);
  try {
    const store = new PlayerStore(createMemRepo());
    // 初始招贤令 1，元宝 2400，今日免费未用
    const planFree = calcGachaCostPlan(store.data, store.resources, 'immortal', 1, now);
    assert.equal(planFree.canFree, true);
    assert.equal(planFree.tokensToUse, 0);
    assert.equal(planFree.gemsToUse, 0);

    const resFree = store.pullGachaV1('immortal', 1, new SeededRng(1), now);
    assert.equal(resFree.ok, true);
    assert.equal(resFree.usedFree, true);
    assert.equal(store.resources.get('recruit_token'), 1, '免费抽不扣招贤令');
    assert.equal(store.resources.get('gem'), 2400);

    // 再抽十连：1 张招贤令 + 9 * 150 = 1350 元宝
    const plan10 = calcGachaCostPlan(store.data, store.resources, 'immortal', 10, now);
    assert.equal(plan10.tokensToUse, 1);
    assert.equal(plan10.gemsToUse, 1350);
    assert.equal(plan10.affordable, true);

    const res10 = store.pullGachaV1('immortal', 10, new SeededRng(2), now);
    assert.equal(res10.ok, true);
    assert.equal(store.resources.get('recruit_token'), 0);
    assert.equal(store.resources.get('gem'), 2400 - 1350);
    // 阵营池只出仙神阵营英雄且十连必有至少 1 SR+
    assert.ok(res10.items.every((it) => HERO_MAP[it.heroId].faction === 'immortal'));
    assert.ok(res10.items.some((it) => it.rarity === 'SR' || it.rarity === 'SSR'));
  } finally {
    TimeService.setMockNow(null);
  }
});

test('M1-07 T-02: 第 60 抽硬保底必出 SSR + 天命定向必出目标 + 更换天命保底减半', () => {
  const repo = createMemRepo();
  const store = new PlayerStore(repo);
  store.resources.add({ recruit_token: 100 }, 'rich');

  // 仙神池设天命定向为太阴星君
  assert.equal(store.setGachaDestiny('immortal', 'taiyin').ok, true);
  const st = getPoolState(store.data, 'immortal');
  st.sinceSSR = 59; // 下一抽为第 60 抽硬保底

  const res = store.pullGachaV1('immortal', 1, new SeededRng(99));
  assert.equal(res.ok, true);
  assert.equal(res.items[0].rarity, 'SSR');
  assert.equal(res.items[0].heroId, 'taiyin', '第 60 抽硬保底必须产出天命定向 SSR');
  assert.equal(st.sinceSSR, 0, '出 SSR 后保底清零');

  // 累积 40 抽后更换天命 -> 保底进度减半为 20
  st.sinceSSR = 40;
  const chg = store.setGachaDestiny('immortal', 'wukong');
  assert.equal(chg.ok, true);
  assert.equal(chg.pityHalved, true);
  assert.equal(st.sinceSSR, 20);

  // 立即重启读档，刚抽到的太阴星君不丢
  const reloaded = new PlayerStore(repo);
  assert.ok(reloaded.data.heroes['taiyin']);
});

test('M1-07 T-03: 重复英雄精准转化（SSR: 20魂+10印+1万能魂）+ 招贤等级与里程碑领奖', () => {
  const store = new PlayerStore(createMemRepo());
  store.resources.add({ recruit_token: 30 }, 'rich');

  // 已拥有 wukong，设天命定向 wukong 并触发第 60 抽必出重复 SSR
  store.setGachaDestiny('immortal', 'wukong');
  getPoolState(store.data, 'immortal').sinceSSR = 59;
  const beforeSoul = store.resources.get('soul_wukong');
  const beforeSeal = store.resources.get('recruit_seal');
  const beforeAny = store.resources.get('any_soul');

  const res = store.pullGachaV1('immortal', 1, new SeededRng(7));
  assert.equal(res.ok, true);
  assert.equal(res.items[0].heroId, 'wukong');
  assert.equal(res.items[0].isNew, false);
  assert.equal(store.resources.get('soul_wukong'), beforeSoul + 20);
  assert.equal(store.resources.get('recruit_seal'), beforeSeal + 10);
  assert.equal(store.resources.get('any_soul'), beforeAny + 1);

  // 再抽 10 连触发招贤等级 Lv.2 与 10 抽里程碑
  store.pullGachaV1('immortal', 10, new SeededRng(8));
  assert.ok(store.data.gacha.level >= 2);
  assert.equal(store.claimGachaMilestone(10).ok, true);
  assert.equal(store.claimGachaMilestone(10).ok, false, '不可重复领取');
  assert.equal(store.claimGachaLevelReward(2).ok, true);
});

test('M1-07 T-04: 阵营商店周限购与跨周一 UTC+8 00:00 自动刷新', () => {
  // 2026-11-29 周日 北京时间 23:59:00 = UTC 2026-11-29 15:59:00
  const sunNight = Date.UTC(2026, 10, 29, 15, 59, 0);
  const monMorning = sunNight + 120_000; // 跨过周一 00:00
  TimeService.setMockNow(sunNight);
  try {
    const store = new PlayerStore(createMemRepo());
    store.resources.add({ recruit_seal: 200 }, 'rich');

    // shop_wukong_soul 每周限购 2 次，每次 30 招贤印
    assert.equal(store.buyFactionShopItem('shop_wukong_soul', sunNight).ok, true);
    assert.equal(store.buyFactionShopItem('shop_wukong_soul', sunNight).ok, true);
    assert.equal(store.buyFactionShopItem('shop_wukong_soul', sunNight).ok, false, '达到本周限购上限');

    // 跨过周一 00:00 自动恢复限购
    assert.equal(store.buyFactionShopItem('shop_wukong_soul', monMorning).ok, true);
  } finally {
    TimeService.setMockNow(null);
  }
});

test('M1-07 T-05: 2000 抽蒙特卡洛统计（硬保底永不超 60 抽，综合 SSR 率落于合理区间）', () => {
  const store = new PlayerStore(createMemRepo());
  store.resources.add({ recruit_token: 2500 }, 'sim');
  const rng = new SeededRng(2026);
  let ssrCount = 0;
  let maxGap = 0;
  let curGap = 0;

  for (let i = 0; i < 200; i++) {
    const res = store.pullGachaV1('demon', 10, rng);
    assert.equal(res.ok, true);
    for (const it of res.items) {
      if (it.rarity === 'SSR') {
        ssrCount += 1;
        curGap = 0;
      } else {
        curGap += 1;
        if (curGap > maxGap) maxGap = curGap;
      }
    }
  }
  assert.ok(maxGap <= 59, `最大未出 SSR 间隔不应超过 59 抽，实际 ${maxGap}`);
  const rate = ssrCount / 2000;
  assert.ok(rate >= 0.022 && rate <= 0.055, `综合含保底 SSR 概率应落在 2.2%~5.5%，实际 ${(rate * 100).toFixed(2)}%`);
});
