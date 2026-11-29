import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calcHeroAtk,
  calcHeroGuard,
  calcHeroPower,
  calcTotalHeroLevel,
  getHeroLevelUpCost,
  getHeroMaxLevel,
  getHeroSynthSoulCost,
  getTierBreakCost,
  getTierUnlockDesc,
  needsTierBreakthrough,
} from '../assets/scripts/core/meta/GrowthSystem.ts';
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

test('M1-04 T-01: V1 等级上限 (20 + 10*tier)、升级消耗与差 1 点原子不扣', () => {
  assert.equal(getHeroMaxLevel(0), 20);
  assert.equal(getHeroMaxLevel(1), 30);
  assert.equal(getHeroMaxLevel(3), 50);

  // V1 5.3 表数值核对：Lv.1 -> 40 铜 / 20 粮；Lv.10 -> 1592 铜；Lv.20 -> 4829 铜
  assert.equal(getHeroLevelUpCost(1).coin, 40);
  assert.equal(getHeroLevelUpCost(1).food, 20);
  assert.equal(getHeroLevelUpCost(10).coin, 1592);

  const store = new PlayerStore(createMemRepo());
  const hid = store.data.team[0];

  // 清空资源并只给刚好够铜钱但差 1 点粮草
  store.resources.spend({ coin: store.resources.get('coin'), food: store.resources.get('food') }, 'clear');
  store.resources.add({ coin: 40, food: 19 }, 'test_shortage');
  const failRes = store.upgradeHero(hid);
  assert.equal(failRes.ok, false);
  assert.equal(failRes.missingId, 'food');
  assert.equal(store.resources.get('coin'), 40, '原子扣费失败不得扣除铜钱');
  assert.equal(store.resources.get('food'), 19);
  assert.equal(store.data.heroes[hid].level, 1);

  // 补齐 1 点粮草 -> 刚好升级成功
  store.resources.add({ food: 1 }, 'add_1');
  const okRes = store.upgradeHero(hid);
  assert.equal(okRes.ok, true);
  assert.equal(okRes.action, 'level');
  assert.equal(store.data.heroes[hid].level, 2);
  assert.equal(store.resources.get('coin'), 0);
  assert.equal(store.resources.get('food'), 0);
});

test('M1-04 T-02: 升至 Lv.20 触发将符进阶上限 +10，3/6/9 阶输出突破文案', () => {
  const store = new PlayerStore(createMemRepo());
  const hid = store.data.team[0];
  store.resources.add({ coin: 5_000_000, food: 2_000_000, tier_token: 300 }, 'rich');

  // 连升 19 次到达 Lv.20
  for (let i = 0; i < 19; i++) {
    const r = store.upgradeHero(hid);
    assert.equal(r.ok, true);
    assert.equal(r.action, 'level');
  }
  assert.equal(store.data.heroes[hid].level, 20);
  assert.equal(needsTierBreakthrough(store.data.heroes[hid]), true);

  // 下一次触发 0 -> 1 阶突破（消耗 10 将符 + upgradeCoin(20)*10 铜钱）
  const beforeTokens = store.resources.get('tier_token');
  const expectedTierCost = getTierBreakCost(0);
  assert.equal(expectedTierCost.tierToken, 10);

  const tierRes = store.upgradeHero(hid);
  assert.equal(tierRes.ok, true);
  assert.equal(tierRes.action, 'tier');
  assert.equal(store.data.heroes[hid].tier, 1);
  assert.equal(store.resources.get('tier_token'), beforeTokens - 10);
  assert.equal(getHeroMaxLevel(store.data.heroes[hid].tier), 30);

  // 验证 3 / 6 / 9 阶质变文案
  assert.ok(getTierUnlockDesc(3)?.includes('被动'));
  assert.ok(getTierUnlockDesc(6)?.includes('主动技'));
  assert.ok(getTierUnlockDesc(9)?.includes('必杀'));
  assert.equal(getTierUnlockDesc(1), null);
});

test('M1-04 T-03: 魂合成（R20 / SR40 / SSR80）边界校验与防重复合成', () => {
  assert.equal(getHeroSynthSoulCost('R'), 20);
  assert.equal(getHeroSynthSoulCost('SR'), 40);
  assert.equal(getHeroSynthSoulCost('SSR'), 80);

  const store = new PlayerStore(createMemRepo());
  // xiangyu 为未拥有 SSR（门槛 80 魂）
  assert.equal(store.data.heroes['xiangyu'], undefined);

  store.resources.add({ soul_xiangyu: 79 }, 'gacha');
  const fail = store.synthesizeHero('xiangyu');
  assert.equal(fail.ok, false);
  assert.equal(store.resources.get('soul_xiangyu'), 79);

  store.resources.add({ soul_xiangyu: 1 }, 'gacha');
  const ok = store.synthesizeHero('xiangyu');
  assert.equal(ok.ok, true);
  assert.ok(store.data.heroes['xiangyu']);
  assert.equal(store.data.heroes['xiangyu'].level, 1);
  assert.equal(store.data.heroes['xiangyu'].isNew, true);
  assert.equal(store.resources.get('soul_xiangyu'), 0);

  // 重复合成拦截
  store.resources.add({ soul_xiangyu: 100 }, 'gacha');
  assert.equal(store.synthesizeHero('xiangyu').ok, false);
  assert.equal(store.resources.get('soul_xiangyu'), 100);
});

test('M1-04 T-03b: 升星走三魂原子扣减，差 1 魂不扣', () => {
  const store = new PlayerStore(createMemRepo());
  const hid = 'wukong';
  store.resources.add({ soul_wukong: 9, faction_soul_immortal: 5, any_soul: 2 }, 'test');
  assert.equal(store.starUpHero(hid).ok, false);
  assert.equal(store.resources.get('soul_wukong'), 9);
  store.resources.add({ soul_wukong: 1 }, 'test');
  assert.equal(store.starUpHero(hid).ok, true);
  assert.equal(store.data.heroes[hid].stars, 2);
  assert.equal(store.resources.get('soul_wukong'), 0);
  assert.equal(store.data.heroes[hid].shards, 0);
});

test('M1-04 T-04: V1 战力/守护/总等级公式与列表/网格视图模式持久化', () => {
  const repo = createMemRepo();
  const store = new PlayerStore(repo);
  const hs = store.data.heroes[store.data.team[0]];
  assert.ok(calcHeroAtk(hs) > 0);
  assert.ok(calcHeroGuard(hs) > 0);
  assert.equal(calcHeroPower(hs), calcHeroAtk(hs) * 3 + calcHeroGuard(hs));
  assert.equal(calcTotalHeroLevel(store.data), Object.keys(store.data.heroes).length);

  store.setHeroViewMode('grid');
  store.flush();
  const reloaded = new PlayerStore(repo);
  assert.equal(reloaded.data.settings.heroViewMode, 'grid');
});

test('M1-04 T-06: 连续高频升级至阶位上限稳态收敛，不透支资源且状态一致', () => {
  const store = new PlayerStore(createMemRepo());
  const hid = store.data.team[0];
  store.resources.add({ coin: 100000, food: 100000 }, 'test', false);

  for (let i = 0; i < 19; i++) {
    const res = store.upgradeHero(hid);
    assert.equal(res.ok, true);
    assert.equal(res.action, 'level');
  }
  assert.equal(store.data.heroes[hid].level, 20);
  // 第 20 次触发进阶突破校验（无将符时拦截且不扣铜钱）
  const coinBefore = store.resources.get('coin');
  store.data.resources.tier_token = 0;
  store.data.stone = 0;
  const tierFail = store.upgradeHero(hid);
  assert.equal(tierFail.ok, false);
  assert.equal(tierFail.action, 'tier');
  assert.equal(store.resources.get('coin'), coinBefore);
});
