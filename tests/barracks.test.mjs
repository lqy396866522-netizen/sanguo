import assert from 'node:assert/strict';
import test from 'node:test';
import { BattleWorld } from '../assets/scripts/core/battle/BattleWorld.ts';
import {
  getCarryCap,
  getTroopStockCap,
  TROOP_CONFIGS,
  TROOP_SHIELD_CAP_PCT,
} from '../assets/scripts/core/configs/BarracksConfigs.ts';
import { calcShieldPct } from '../assets/scripts/core/meta/BarracksSystem.ts';
import { calcHeroAtk } from '../assets/scripts/core/meta/GrowthSystem.ts';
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

function rich(store) {
  store.resources.add({ coin: 5_000_000, food: 500_000, iron: 50_000 }, 'test');
}

function setBarracks(store, lv) {
  store.data.town.levels.barracks = lv;
}

function row(store, id) {
  return store.getBarracksSummary().troops.find((t) => t.config.id === id);
}

test('M4-3 T-01: 配置与上限公式、解锁门槛', () => {
  assert.equal(TROOP_CONFIGS.length, 3);
  assert.equal(getTroopStockCap(1), 25);
  assert.equal(getTroopStockCap(6), 50);
  assert.equal(getCarryCap(1), 12);
  assert.equal(getCarryCap(6), 22);

  const store = new PlayerStore(new MemoryRepo());
  rich(store);
  const s1 = store.getBarracksSummary();
  assert.deepEqual(s1.troops.map((t) => t.unlocked), [true, false, false]);
  assert.equal(store.trainTroops('archer', 1).ok, false);
  setBarracks(store, 3);
  assert.equal(store.trainTroops('archer', 1).ok, true);
  assert.equal(store.trainTroops('heavy', 1).ok, false);
  setBarracks(store, 6);
  assert.equal(store.trainTroops('heavy', 1).ok, true);
});

test('M4-3 T-02: 造兵扣费——刚好够/差 1/库存封顶/×10 只造余量', () => {
  const store = new PlayerStore(new MemoryRepo());
  const cur = (id) => store.resources.get(id);

  // 刀盾兵 200 铜钱 + 100 粮草；差 1 粮草
  store.resources.spend({ coin: cur('coin'), food: cur('food') }, 'test');
  store.resources.add({ coin: 200, food: 99 }, 'test');
  const short = store.trainTroops('shield', 1);
  assert.equal(short.ok, false);
  assert.equal(short.shortage.resourceId, 'food');
  assert.equal(cur('coin'), 200);
  assert.equal(row(store, 'shield').stock, 0);

  // 刚好够
  store.resources.add({ food: 1 }, 'test');
  assert.equal(store.trainTroops('shield', 1).ok, true);
  assert.equal(cur('coin'), 0);
  assert.equal(cur('food'), 0);
  assert.equal(row(store, 'shield').stock, 1);

  // 库存封顶（Lv.1 上限 25）：已有 1，×10 三次 → 11、21、25（第三次只造余量 4）
  rich(store);
  assert.equal(store.trainTroops('shield', 10).count, 10);
  assert.equal(store.trainTroops('shield', 10).count, 10);
  const last = store.trainTroops('shield', 10);
  assert.equal(last.count, 4);
  assert.equal(row(store, 'shield').stock, 25);
  const coinBefore = cur('coin');
  const full = store.trainTroops('shield', 1);
  assert.equal(full.ok, false);
  assert.equal(full.message, '库存已满');
  assert.equal(cur('coin'), coinBefore);
});

test('M4-3 T-03: 携带校验——库存、总携带上限、一键最优、清空', () => {
  const store = new PlayerStore(new MemoryRepo());
  rich(store);
  setBarracks(store, 6); // 库存上限 50，携带上限 22
  store.trainTroops('shield', 10);
  store.trainTroops('archer', 10);
  store.trainTroops('heavy', 10);

  assert.equal(store.setTroopCarry('shield', 11).ok, false); // 库存不足
  assert.equal(store.setTroopCarry('heavy', 10).ok, true);
  assert.equal(store.setTroopCarry('archer', 10).ok, true);
  const over = store.setTroopCarry('shield', 3); // 10+10+3 = 23 > 22
  assert.equal(over.ok, false);
  assert.equal(over.message, '已达携带上限');
  assert.equal(store.setTroopCarry('shield', 2).ok, true);
  assert.equal(store.getBarracksSummary().carryTotal, 22);

  store.clearTroopCarry();
  assert.equal(store.getBarracksSummary().carryTotal, 0);

  store.autoCarryTroops();
  const s = store.getBarracksSummary();
  assert.equal(s.troops.find((t) => t.config.id === 'heavy').carry, 10);
  assert.equal(s.troops.find((t) => t.config.id === 'archer').carry, 10);
  assert.equal(s.troops.find((t) => t.config.id === 'shield').carry, 2);
});

test('M4-3 T-04: 护盾计算与 30% 封顶', () => {
  assert.equal(calcShieldPct({ shield: 10 }).pct, 0.08);
  assert.equal(calcShieldPct({ heavy: 5, archer: 4 }).pct, 0.21);
  const capped = calcShieldPct({ heavy: 20, archer: 20 });
  assert.equal(capped.pct, TROOP_SHIELD_CAP_PCT);
  assert.equal(capped.capped, true);
});

test('M4-3 T-05: 开局扣兵并写 inBattle；BattleWorld 护盾数值；胜利返还 50% 取整', () => {
  const store = new PlayerStore(new MemoryRepo());
  rich(store);
  setBarracks(store, 6);
  store.trainTroops('shield', 7);
  store.trainTroops('heavy', 5);
  store.setTroopCarry('shield', 7);
  store.setTroopCarry('heavy', 5);

  const r = store.consumeTroopsForBattle();
  assert.equal(r.troopCount, 12);
  assert.equal(r.shieldPct, Number((7 * 0.008 + 5 * 0.03).toFixed(4)));
  assert.equal(row(store, 'shield').stock, 0);
  assert.equal(row(store, 'heavy').stock, 0);
  assert.deepEqual(store.data.barracks.inBattle, { shield: 7, heavy: 5 });

  const world = new BattleWorld({
    stageId: 1,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    wallMaxHp: 10000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    seed: 5,
    startWallShieldPct: r.shieldPct,
  });
  assert.equal(world.wallShield, Math.round(10000 * r.shieldPct));

  // 胜利：shield floor(3.5)=3，heavy floor(2.5)=2
  store.settleBattle(1, true, 20, 20, 3);
  assert.equal(row(store, 'shield').stock, 3);
  assert.equal(row(store, 'heavy').stock, 2);
  assert.deepEqual(store.data.barracks.inBattle, {});

  // 重复结算不会重复返还
  store.settleBattle(1, true, 20, 20, 3);
  assert.equal(row(store, 'shield').stock, 3);
  assert.equal(row(store, 'heavy').stock, 2);
});

test('M4-3 T-06: 失败全损；返还不超库存上限；护盾上限不超 50%', () => {
  const store = new PlayerStore(new MemoryRepo());
  rich(store);
  setBarracks(store, 6);
  store.trainTroops('heavy', 10);
  store.setTroopCarry('heavy', 10);
  store.consumeTroopsForBattle();
  store.settleBattle(1, false, 3, 20, 1);
  assert.equal(row(store, 'heavy').stock, 0);

  // 返还封顶：库存上限 50，已满 50 则携带 10 返还 5 全部被丢弃
  store.trainTroops('shield', 50);
  store.trainTroops('shield', 50);
  assert.equal(row(store, 'shield').stock, 50);
  store.setTroopCarry('shield', 10);
  store.consumeTroopsForBattle();
  store.trainTroops('shield', 50); // 补回库存到满
  assert.equal(row(store, 'shield').stock, 50);
  store.settleBattle(1, true, 20, 20, 3);
  assert.equal(row(store, 'shield').stock, 50);

  const w = new BattleWorld({
    stageId: 1,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    wallMaxHp: 1000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    startWallShieldPct: 0.9,
  });
  assert.equal(w.wallShield, 500);
});

test('M4-3 T-07: 残留 inBattle 在启动时清理（视为已损失）；开战前再次残留也不返还；重启存档恢复', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  rich(store);
  setBarracks(store, 6);
  store.trainTroops('archer', 10);
  store.setTroopCarry('archer', 10);
  store.consumeTroopsForBattle();
  assert.deepEqual(store.data.barracks.inBattle, { archer: 10 });

  // 杀进程后重启：残留被清空且库存不返还
  const store2 = new PlayerStore(repo);
  assert.deepEqual(store2.data.barracks.inBattle, {});
  assert.equal(store2.getBarracksSummary().troops.find((t) => t.config.id === 'archer').stock, 0);

  // 库存与携带方案持久化
  store2.resources.add({ coin: 100000, iron: 5000 }, 'test');
  store2.trainTroops('archer', 5);
  store2.setTroopCarry('archer', 5);
  const store3 = new PlayerStore(repo);
  const s = store3.getBarracksSummary();
  assert.equal(s.troops.find((t) => t.config.id === 'archer').stock, 5);
  assert.equal(s.troops.find((t) => t.config.id === 'archer').carry, 5);

  // 旧档无 barracks 字段：懒创建
  delete store3.data.barracks;
  assert.equal(store3.getBarracksSummary().carryTotal, 0);
});

test('M4-3 T-08: 携带超过当前库存时开局按 min 取，不出现负库存；无携带时护盾 0', () => {
  const store = new PlayerStore(new MemoryRepo());
  rich(store);
  setBarracks(store, 6);
  store.trainTroops('shield', 10);
  store.setTroopCarry('shield', 10);
  // 库存被意外减少（直接改存档模拟）
  store.data.barracks.stock.shield = 4;
  const r = store.consumeTroopsForBattle();
  assert.equal(r.troopCount, 4);
  assert.equal(store.data.barracks.stock.shield, 0);

  const none = store.consumeTroopsForBattle();
  assert.equal(none.troopCount, 0);
  assert.equal(none.shieldPct, 0);
});
