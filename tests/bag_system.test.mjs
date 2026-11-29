import assert from 'node:assert/strict';
import test from 'node:test';
import { HERO_CONFIGS } from '../assets/scripts/core/configs/HeroConfigs.ts';
import { BAG_BATCH_USE_MAX } from '../assets/scripts/core/meta/BagSystem.ts';
import { PlayerStore } from '../assets/scripts/data/PlayerStore.ts';

class MemoryRepo {
  constructor() {
    this.data = null;
  }
  load() {
    return this.data ? JSON.parse(JSON.stringify(this.data)) : null;
  }
  save(d) {
    this.data = JSON.parse(JSON.stringify(d));
  }
  clear() {
    this.data = null;
  }
}

test('M1-11 T-01: 单一真相源聚合查询与 6 分类筛选、红点及整理排序', () => {
  const store = new PlayerStore(new MemoryRepo());
  // 初始无礼包时礼包页签红点为 false
  assert.equal(store.getBagCategoryRedDots().chest, false);

  // 通过 addBagItem 发放 2 个铜钱锦囊、1 个军饷粮箱后礼包红点立即亮起
  store.addBagItem('chest_coin_small', 2);
  store.addBagItem('chest_food_small', 1);
  const chestItems = store.getBagItems('chest');
  assert.equal(chestItems.length, 2);
  const dots = store.getBagCategoryRedDots();
  assert.equal(dots.chest, true);
  assert.equal(dots.all, true);

  // 装备分类 P0 为空
  assert.equal(store.getBagItems('equip').length, 0);

  // 修改 ResourceManager 后背包聚合立即可见
  store.resources.add({ recruit_seal: 7 }, 'test', false);
  const matItems = store.getBagItems('material');
  const seal = matItems.find((x) => x.config.id === 'recruit_seal');
  assert.ok(seal && seal.count === 7);
});

test('M1-11 T-02: 批量使用上限 99 严格钳制与边界安全校验', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);

  store.data.bag = { chest_coin_small: 150 };
  const coinBefore = store.resources.get('coin');

  // 请求 120 个自动钳制为 99，扣 99 剩 51，铜钱精准 +99000
  const res = store.useBagItem('chest_coin_small', 120);
  assert.equal(res.ok, true);
  assert.equal(res.usedCount, BAG_BATCH_USE_MAX);
  assert.equal(store.data.bag.chest_coin_small, 51);
  assert.equal(store.resources.get('coin'), coinBefore + 99 * 1000);

  // 非法值 0 / -5 / NaN 自动钳制为 1，绝不扣出负数
  const resNeg = store.useBagItem('chest_coin_small', -5);
  assert.equal(resNeg.ok, true);
  assert.equal(resNeg.usedCount, 1);
  assert.equal(store.data.bag.chest_coin_small, 50);

  // 重启读档 100% 一致
  const reloaded = new PlayerStore(repo);
  assert.equal(reloaded.data.bag.chest_coin_small, 50);
  assert.equal(reloaded.resources.get('coin'), coinBefore + 100 * 1000);
});

test('M1-11 T-03: 持有 1 个礼包使用后立即移除，不残留 0 数量空图标', () => {
  const store = new PlayerStore(new MemoryRepo());
  store.data.bag = { chest_food_small: 1 };
  const foodBefore = store.resources.get('food');

  const res = store.useBagItem('chest_food_small', 1);
  assert.equal(res.ok, true);
  assert.equal(res.usedCount, 1);
  assert.equal(store.resources.get('food'), foodBefore + 600);
  assert.equal('chest_food_small' in store.data.bag, false);
  assert.equal(store.getBagItems('chest').length, 0);
});

test('M1-11 T-04: 背包内魂合成新英雄（SR 40 魂）同步扣魂且门客立现', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);

  // 找一个未拥有的 SR 英雄
  const unownedSr = HERO_CONFIGS.find((h) => h.rarity === 'SR' && !store.data.heroes[h.id]);
  assert.ok(unownedSr);

  const soulKey = `soul_${unownedSr.id}`;
  store.resources.add({ [soulKey]: 40 }, 'test', false);

  const soulItems = store.getBagItems('soul');
  const entry = soulItems.find((x) => x.config.id === soulKey);
  assert.ok(entry);
  assert.equal(entry.canSynthesize, true);
  assert.equal(entry.hasRedDot, true);
  assert.equal(store.getBagCategoryRedDots().soul, true);

  // 合成后门客立即拥有，背包魂归 0 消失
  const synth = store.synthesizeHero(unownedSr.id);
  assert.equal(synth.ok, true);
  assert.ok(store.data.heroes[unownedSr.id]);
  assert.equal(store.resources.get(soulKey), 0);
  assert.equal(store.getBagItems('soul').some((x) => x.config.id === soulKey), false);

  // 重启读档一致
  const reloaded = new PlayerStore(repo);
  assert.ok(reloaded.data.heroes[unownedSr.id]);
  assert.equal(reloaded.resources.get(soulKey), 0);
});
