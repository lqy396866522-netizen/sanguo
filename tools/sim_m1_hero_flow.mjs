#!/usr/bin/env node
/**
 * M1-04 门客养成多轮数据模拟（无引擎，纯 PlayerStore + GrowthSystem）
 * node tools/sim_m1_hero_flow.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  calcHeroAtk,
  calcHeroPower,
  calcTotalHeroLevel,
  getHeroLevelUpCost,
  getHeroMaxLevel,
  getTierBreakCost,
  needsTierBreakthrough,
} from '../assets/scripts/core/meta/GrowthSystem.ts';
import { LocalRepository } from '../assets/scripts/data/LocalRepository.ts';
import { PlayerStore } from '../assets/scripts/data/PlayerStore.ts';
import { HERO_MAP } from '../assets/scripts/core/configs/HeroConfigs.ts';

const LOG_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '../.cursor/debug-721904.log');
const SESSION = '721904';

function logEntry(message, data, hypothesisId = 'SIM') {
  const line = JSON.stringify({
    sessionId: SESSION,
    timestamp: Date.now(),
    location: 'tools/sim_m1_hero_flow.mjs',
    message,
    data,
    hypothesisId,
    runId: 'sim-m1-04',
  });
  fs.appendFileSync(LOG_PATH, line + '\n');
  console.log(message, data);
}

function memRepo() {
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

function assertNonNeg(store, label) {
  const ids = ['coin', 'food', 'tier_token', 'gem'];
  for (const id of ids) {
    const v = store.resources.get(id);
    if (v < 0 || !Number.isFinite(v)) {
      throw new Error(`${label}: 负数/非法 ${id}=${v}`);
    }
  }
}

/** 模拟 A：单英雄 0 阶 Lv1→Lv20 进阶→再升到 1 阶满级，统计总消耗与战力曲线 */
function simFullTierLoop() {
  const store = new PlayerStore(memRepo());
  const hid = 'wukong';
  store.resources.add({ coin: 50_000_000, food: 25_000_000, tier_token: 500 }, 'sim_seed');

  let totalCoin = 0;
  let totalFood = 0;
  let totalTier = 0;
  let steps = 0;
  const powerCurve = [];

  while (store.data.heroes[hid].tier < 2) {
    const hs = store.data.heroes[hid];
    const beforeCoin = store.resources.get('coin');
    const beforeFood = store.resources.get('food');
    const beforeTier = store.resources.get('tier_token');

    const r = store.upgradeHero(hid);
    if (!r.ok) throw new Error(`upgrade fail @ tier${hs.tier} lv${hs.level}: ${r.message}`);
    steps += 1;

    if (r.action === 'level') {
      totalCoin += beforeCoin - store.resources.get('coin');
      totalFood += beforeFood - store.resources.get('food');
    } else {
      totalTier += beforeTier - store.resources.get('tier_token');
      totalCoin += beforeCoin - store.resources.get('coin');
      powerCurve.push({
        tier: store.data.heroes[hid].tier,
        level: store.data.heroes[hid].level,
        atk: calcHeroAtk(store.data.heroes[hid]),
        power: calcHeroPower(store.data.heroes[hid]),
        note: r.tierUnlockNote,
      });
    }
    assertNonNeg(store, 'simA');
  }

  logEntry('SIM-A 0→2阶突破循环', {
    steps,
    totalCoinSpent: totalCoin,
    totalFoodSpent: totalFood,
    totalTierSpent: totalTier,
    final: {
      tier: store.data.heroes[hid].tier,
      level: store.data.heroes[hid].level,
      maxLv: getHeroMaxLevel(store.data.heroes[hid].tier),
      power: calcHeroPower(store.data.heroes[hid]),
    },
    tierBreakpoints: powerCurve,
  }, 'H1');
}

/** 模拟 B：长按连升 80 次（中间不断资源校验 + 存档双写字段一致性） */
function simLongPressBurst() {
  const store = new PlayerStore(memRepo());
  const hid = store.data.team[0];
  store.resources.add({ coin: 2_000_000, food: 1_000_000 }, 'sim_burst');
  let okCount = 0;
  let failAt = null;

  for (let i = 0; i < 80; i++) {
    const r = store.upgradeHero(hid);
    if (r.ok) okCount++;
    else {
      failAt = { i, ...r };
      break;
    }
    const coin = store.resources.get('coin');
    const food = store.resources.get('food');
    if (store.data.gold !== coin || store.data.expPill !== food) {
      throw new Error(`双写漂移 gold=${store.data.gold} coin=${coin}`);
    }
    assertNonNeg(store, 'simB');
  }
  store.flush();

  logEntry('SIM-B 连升80次至资源耗尽/上限', {
    okCount,
    failAt,
    finalLv: store.data.heroes[hid].level,
    finalTier: store.data.heroes[hid].tier,
    coinLeft: store.resources.get('coin'),
    foodLeft: store.resources.get('food'),
  }, 'H2');
}

/** 模拟 C：抽卡 200 连后 shards vs soul_* 是否与 sync 一致 */
function simGachaSoulDrift() {
  const store = new PlayerStore(memRepo());
  store.resources.add({ gem: 200_000 }, 'sim_gacha');
  const drift = [];

  for (let i = 0; i < 200; i++) {
    const r = store.pullGacha(1);
    if (!r.ok) break;
    for (const it of r.items) {
      const hs = store.data.heroes[it.heroId];
      const soul = store.resources.get(`soul_${it.heroId}`);
      if (hs && hs.shards !== soul) {
        drift.push({ heroId: it.heroId, shards: hs.shards, soul });
      }
    }
  }
  store.flush();
  const afterPersistDrift = [];
  for (const [id, hs] of Object.entries(store.data.heroes)) {
    const soul = store.resources.get(`soul_${id}`);
    if (hs.shards !== soul) afterPersistDrift.push({ id, shards: hs.shards, soul });
  }

  logEntry('SIM-C 200抽后 shards vs soul 漂移', {
    pulls: store.data.totalPulls,
    driftDuring: drift.length,
    driftSamples: drift.slice(0, 5),
    afterFlushDrift: afterPersistDrift.length,
    afterFlushSamples: afterPersistDrift.slice(0, 8),
  }, 'H3');
}

/** 模拟 D：详情弹窗升星路径（starUpHero）资源是否只扣 shards 不扣 soul */
function simStarUpDualTrack() {
  const store = new PlayerStore(memRepo());
  const hid = store.data.team[0];
  store.data.heroes[hid].shards = 100;
  store.resources.add({ [`soul_${hid}`]: 100 }, 'sync');
  const soulBefore = store.resources.get(`soul_${hid}`);
  const r = store.starUpHero(hid);
  const soulAfter = store.resources.get(`soul_${hid}`);

  const shardsAfter = store.data.heroes[hid].shards;
  const spentOk = r.ok && soulAfter === soulBefore - 20 && shardsAfter === soulAfter;
  logEntry('SIM-D starUpHero 经 soul_* 原子扣魂', {
    ok: r.ok,
    message: r.message,
    soulBefore,
    soulAfter,
    shardsAfter,
    atomicSpendOk: spentOk,
  }, 'H4');
}

/** 模拟 E：全 16 英雄魂合成门槛抽检 */
function simSynthAllRarities() {
  const store = new PlayerStore(memRepo());
  const results = [];
  for (const [id, cfg] of Object.entries(HERO_MAP)) {
    if (store.data.heroes[id]) continue;
    const need = cfg.rarity === 'R' ? 20 : cfg.rarity === 'SR' ? 40 : 80;
    store.resources.add({ [`soul_${id}`]: need }, 'sim');
    const r = store.synthesizeHero(id);
    results.push({ id, rarity: cfg.rarity, need, ok: r.ok });
    assertNonNeg(store, 'simE');
  }
  logEntry('SIM-E 未拥有英雄魂合成抽检', {
    synthesized: results.filter((x) => x.ok).length,
    total: results.length,
    totalLevel: calcTotalHeroLevel(store.data),
    owned: Object.keys(store.data.heroes).length,
  }, 'H5');
}

try {
  if (fs.existsSync(LOG_PATH)) fs.unlinkSync(LOG_PATH);
} catch {
  /* */
}

simFullTierLoop();
simLongPressBurst();
simGachaSoulDrift();
simStarUpDualTrack();
simSynthAllRarities();
console.log('DONE sim_m1_hero_flow →', LOG_PATH);