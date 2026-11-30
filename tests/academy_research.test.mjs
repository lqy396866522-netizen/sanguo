import assert from 'node:assert/strict';
import test from 'node:test';
import { BattleWorld, FOCUS_COOLDOWN } from '../assets/scripts/core/battle/BattleWorld.ts';
import { RESEARCH_CONFIGS } from '../assets/scripts/core/configs/ResearchConfigs.ts';
import { WEATHER_CONFIGS } from '../assets/scripts/core/configs/WeatherConfigs.ts';
import { calcHeroAtk } from '../assets/scripts/core/meta/GrowthSystem.ts';
import { previewIdleRewards } from '../assets/scripts/core/meta/IdleSystem.ts';
import {
  applyWeatherResearch,
  getRequiredAcademyLv,
  getResearchCost,
} from '../assets/scripts/core/meta/ResearchSystem.ts';
import { createP0RedDotSystem } from '../assets/scripts/core/RedDotRegistry.ts';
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
  store.resources.add({ coin: 5_000_000, wood: 50_000, iron: 50_000 }, 'test');
}

function setAcademy(store, lv) {
  store.data.town.levels.academy = lv;
}

function makeWorld(store, extra = {}) {
  return new BattleWorld({
    stageId: 1,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
    seed: 7,
    research: store.getResearchBattleBonus(),
    ...extra,
  });
}

test('M4-2 T-01: 10 项研究配置完整，消耗与书院门槛公式', () => {
  assert.equal(RESEARCH_CONFIGS.length, 10);
  assert.equal(new Set(RESEARCH_CONFIGS.map((c) => c.id)).size, 10);
  const cfg = RESEARCH_CONFIGS.find((c) => c.id === 'war_command');
  assert.equal(getRequiredAcademyLv(cfg, 1), 3);
  assert.equal(getRequiredAcademyLv(cfg, 3), 7);
  assert.deepEqual(getResearchCost(cfg, 1), { coin: 4000, wood: 0, iron: 60 });
  assert.equal(getResearchCost(cfg, 4).coin, 32000); // 4000 * 4^1.5
});

test('M4-2 T-02: 升阶校验——书院等级不足/资源差 1/刚好够/满级/重复点击', () => {
  const store = new PlayerStore(new MemoryRepo());
  const id = 'war_perk_refresh'; // Lv1 需书院 2，Lv2 需书院 4
  const cost1 = getResearchCost(RESEARCH_CONFIGS.find((c) => c.id === id), 1);

  // 书院 Lv.1 不够
  rich(store);
  const noLv = store.researchUpgrade(id);
  assert.equal(noLv.ok, false);
  assert.match(noLv.message, /书院 Lv\.2/);
  assert.equal(store.getResearchSummary().items.find((i) => i.config.id === id).level, 0);

  setAcademy(store, 2);
  // 铜钱差 1
  const coinNow = store.resources.get('coin');
  store.resources.spend({ coin: coinNow - (cost1.coin - 1) }, 'test');
  const short = store.researchUpgrade(id);
  assert.equal(short.ok, false);
  assert.equal(short.shortage.resourceId, 'coin');
  assert.equal(store.resources.get('coin'), cost1.coin - 1);

  // 刚好够：扣完并升级
  store.resources.add({ coin: 1 }, 'test');
  const woodBefore = store.resources.get('wood');
  const ironBefore = store.resources.get('iron');
  assert.equal(store.researchUpgrade(id).ok, true);
  assert.equal(store.resources.get('coin'), 0);
  assert.equal(store.resources.get('iron'), ironBefore - cost1.iron);
  assert.equal(store.resources.get('wood'), woodBefore);

  // 立即再点：2 级需书院 4 且资源已空，拒绝且不扣
  assert.equal(store.researchUpgrade(id).ok, false);

  // 满级后拒绝
  rich(store);
  setAcademy(store, 10);
  assert.equal(store.researchUpgrade(id).ok, true);
  const coinFull = store.resources.get('coin');
  const over = store.researchUpgrade(id);
  assert.equal(over.ok, false);
  assert.equal(over.message, '已满级');
  assert.equal(store.resources.get('coin'), coinFull);
});

test('M4-2 T-03: 研究等级重启后恢复；旧档无 research 字段自动懒创建', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  rich(store);
  setAcademy(store, 10);
  store.researchUpgrade('eco_farm');
  store.researchUpgrade('eco_farm');

  const store2 = new PlayerStore(repo);
  assert.equal(store2.getResearchSummary().items.find((i) => i.config.id === 'eco_farm').level, 2);

  delete store2.data.research;
  assert.equal(store2.getResearchSummary().totalLevel, 0);
  store2.data.research = { levels: { eco_farm: 99, unknown_x: 3 } };
  assert.equal(store2.getResearchSummary().items.find((i) => i.config.id === 'eco_farm').level, 5);
});

test('M4-2 T-04: 战斗加成——免费刷新次数、锁定 2 张、军令恢复、开局军令、集火冷却', () => {
  const store = new PlayerStore(new MemoryRepo());
  const base = makeWorld(store);
  assert.equal(base.perkFreeRefreshLeft, 1);
  assert.equal(base.perkLockMax, 1);
  assert.equal(base.command, 30);

  rich(store);
  setAcademy(store, 20);
  for (const id of ['war_perk_refresh', 'war_perk_refresh', 'war_perk_lock', 'war_command', 'war_command', 'war_focus', 'war_focus', 'war_start_cmd', 'war_start_cmd']) {
    assert.equal(store.researchUpgrade(id).ok, true, id);
  }
  const w = makeWorld(store);
  assert.equal(w.perkFreeRefreshLeft, 3);
  assert.equal(w.perkLockMax, 2);
  assert.equal(w.command, 60);

  // 军令恢复 +20%：每秒 3.6（20 步 × 0.05s）
  const before = w.command;
  for (let i = 0; i < 20; i++) w.step(0.05);
  const gained = w.command - before;
  assert.ok(gained > 3.5 && gained < 3.7, `got ${gained}`);

  // 集火冷却 8 - 1.2 = 6.8
  assert.ok(Math.abs(w.focusCooldownMax - (FOCUS_COOLDOWN - 1.2)) < 1e-9);
  assert.equal(base.focusCooldownMax, FOCUS_COOLDOWN);
});

test('M4-2 T-05: 词条锁定 2 张——两张原位保留；默认只能锁 1 张', () => {
  const store = new PlayerStore(new MemoryRepo());
  rich(store);
  setAcademy(store, 20);
  store.researchUpgrade('war_perk_lock');
  store.researchUpgrade('war_perk_refresh');
  store.researchUpgrade('war_perk_refresh');

  const w = makeWorld(store);
  w.pendingOffers = w.rollTraitOffers();
  w.status = 'choosing_trait';
  const ids = w.pendingOffers.map((o) => o.trait.id);
  const r = w.refreshPendingOffers([0, 2], 'free');
  assert.equal(r.ok, true);
  assert.equal(r.offers[0].trait.id, ids[0]);
  assert.equal(r.offers[2].trait.id, ids[2]);
  assert.equal(new Set(r.offers.map((o) => o.trait.id)).size, 3);

  // 未研究时传入 2 个锁，只有第 1 个生效
  const store2 = new PlayerStore(new MemoryRepo());
  const w2 = makeWorld(store2, { seed: 11 });
  w2.pendingOffers = w2.rollTraitOffers();
  w2.status = 'choosing_trait';
  const ids2 = w2.pendingOffers.map((o) => o.trait.id);
  const r2 = w2.refreshPendingOffers([0, 2], 'free');
  assert.equal(r2.offers[0].trait.id, ids2[0]);
  assert.ok(r2.ok);
});

test('M4-2 T-06: 天时增减益——有利放大、不利缩小（上限 50%），中性天时不变', () => {
  const fog = WEATHER_CONFIGS.night_fog; // 射程 0.85（不利）、敌速 1.1（不利）
  const out = applyWeatherResearch(fog, 0, 0.3);
  assert.ok(Math.abs(out.heroRangeMult - (1 - 0.15 * 0.7)) < 1e-9);
  assert.ok(Math.abs(out.enemySpeedMult - (1 + 0.1 * 0.7)) < 1e-9);

  const capped = applyWeatherResearch(fog, 0, 5);
  assert.ok(Math.abs(capped.heroRangeMult - (1 - 0.15 * 0.5)) < 1e-9);

  const thunder = WEATHER_CONFIGS.thunderstorm; // 雷伤 1.2（有利）、冻结 -0.5（不利）
  const obs = applyWeatherResearch(thunder, 0.5, 0);
  assert.ok(Math.abs(obs.lightningDmgMult - 1.3) < 1e-9);
  assert.equal(obs.freezeDurDelta, thunder.freezeDurDelta);

  const clear = applyWeatherResearch(WEATHER_CONFIGS.clear, 0.5, 0.5);
  assert.deepEqual(clear, WEATHER_CONFIGS.clear);
  assert.equal(applyWeatherResearch(fog, 0, 0), fog);

  // 战斗内生效（第 1 关天时来自关卡配置，加成按其幅度调整）
  const store = new PlayerStore(new MemoryRepo());
  rich(store);
  setAcademy(store, 20);
  const w0 = makeWorld(store, { weatherOverride: 'night_fog' });
  for (let i = 0; i < 5; i++) store.researchUpgrade('sky_avoid');
  const w1 = makeWorld(store, { weatherOverride: 'night_fog' });
  assert.ok(w1.weather.heroRangeMult > w0.weather.heroRangeMult);
  assert.ok(w1.weather.enemySpeedMult < w0.weather.enemySpeedMult);
});

test('M4-2 T-07: 勤耕提升城镇产出、节流降低升级消耗、广积提升挂机上限（封顶 12h）', () => {
  const store = new PlayerStore(new MemoryRepo());
  rich(store);
  setAcademy(store, 20);

  const lumber0 = store.getTownSummary().buildings.find((b) => b.id === 'lumber');
  const cost0 = lumber0.upgradeCost;

  for (let i = 0; i < 5; i++) store.researchUpgrade('eco_farm');
  for (let i = 0; i < 5; i++) store.researchUpgrade('eco_thrift');
  for (let i = 0; i < 4; i++) store.researchUpgrade('eco_hoard');

  const lumber1 = store.getTownSummary().buildings.find((b) => b.id === 'lumber');
  assert.ok(lumber1.ratePerHour > lumber0.ratePerHour);
  assert.equal(lumber1.upgradeCost.coin, Math.round(cost0.coin * 0.85));

  const preview = previewIdleRewards(store.data);
  assert.equal(preview.capHours, 12);
});

test('M4-2 T-08: tab.town.research 红点（有可研究项时亮，买不起/无解锁项时灭）', () => {
  const store = new PlayerStore(new MemoryRepo());
  const { system, dispose } = createP0RedDotSystem(store);
  system.recalcAll();
  assert.equal(system.getCount('tab.town.research'), 0); // 书院 Lv.1，所有研究都未解锁

  rich(store);
  setAcademy(store, 2);
  system.recalcAll();
  assert.equal(system.getCount('tab.town.research'), 1);
  dispose();
});
