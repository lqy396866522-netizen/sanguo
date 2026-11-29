import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads';
import { BattleWorld } from '../assets/scripts/core/battle/BattleWorld.ts';
import { BALANCE } from '../assets/scripts/core/battle/BudgetCalc.ts';
import { HERO_CONFIGS } from '../assets/scripts/core/configs/HeroConfigs.ts';
import {
  calcAnchoredStageScale,
  getStageConfig,
  STAGE_CONFIGS,
} from '../assets/scripts/core/configs/StageConfigs.ts';
import { evaluateTeamBonds } from '../assets/scripts/core/meta/BondSystem.ts';
import { RECOMMENDED_LINEUPS } from '../assets/scripts/core/meta/FormationAdvisor.ts';
import {
  calcHeroAtk,
  calcHeroPower,
  calcTotalWallBattleStats,
} from '../assets/scripts/core/meta/GrowthSystem.ts';
import { SeededRng } from '../assets/scripts/core/SeededRng.ts';

function buildTeamSaves(heroIds, level, stars, tier) {
  return heroIds.map((id) => ({
    id,
    level: Math.max(1, Math.round(level)),
    tier: Math.max(0, Math.round(tier)),
    stars: Math.max(1, Math.min(5, Math.round(stars))),
    shards: 0,
    skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 },
  }));
}

function calcLineupPower(teamSaves, bonds, wallLv) {
  let sum = 0;
  for (const hs of teamSaves) sum += calcHeroPower(hs);
  const bondBonus =
    1 + bonds.activations.length * 0.06 + bonds.generalCritRate * 0.5 + bonds.immortalSkillCdReduce * 0.5;
  return Math.round(sum * bondBonus + wallLv * 50);
}

function buildRandomLineups(count = 10) {
  const rng = new SeededRng(20261129);
  const allIds = HERO_CONFIGS.map((h) => h.id);
  const out = [];
  for (let i = 0; i < count; i++) {
    const pool = [...allIds];
    const picked = [];
    while (picked.length < 5 && pool.length > 0) {
      const idx = Math.floor(rng.next() * pool.length);
      picked.push(pool.splice(idx, 1)[0]);
    }
    out.push({ id: `rand_${i + 1}`, name: `随机队#${i + 1}`, heroIds: picked });
  }
  return out;
}

function runSingleBattle(stageId, heroIds, level, stars, tier, wallLv, seed = 1001) {
  const teamSaves = buildTeamSaves(heroIds, level, stars, tier);
  const bonds = evaluateTeamBonds(heroIds);
  const wall = calcTotalWallBattleStats(wallLv, Math.min(9, 1 + Math.floor(stageId / 6)), teamSaves);
  const world = new BattleWorld({
    stageId,
    teamSaves,
    bonds,
    wallMaxHp: wall.maxHp,
    wallDamageReduce: wall.damageReduce,
    heroAtkCalculator: calcHeroAtk,
    autoUlt: true,
    seed,
  });

  const maxTime = 500;
  while (world.status !== 'victory' && world.status !== 'defeat' && world.elapsed < maxTime) {
    if (world.status === 'choosing_trait') {
      const offer = world.pendingOffers.find((o) => o.recommended) ?? world.pendingOffers[0];
      if (offer) world.chooseTrait(offer.trait.id);
      else break;
      continue;
    }
    world.step(0.15);
  }

  const hpRatio = world.wallHp / Math.max(1, world.wallMaxHp);
  const starsEarned = world.status === 'victory' ? (hpRatio >= 0.8 ? 3 : hpRatio >= 0.4 ? 2 : 1) : 0;
  const avgDepth = (kind) => {
    const b = world.killDepthByKind[kind];
    return b && b.count > 0 ? b.sum / b.count : null;
  };
  const bossTime =
    world.bossSpawnedAt >= 0 && world.bossKilledAt >= 0 ? world.bossKilledAt - world.bossSpawnedAt : null;

  return {
    victory: world.status === 'victory',
    starsEarned,
    elapsed: world.elapsed,
    wallHpRatio: hpRatio,
    battleLevel: world.battleLevel,
    peakAlive: world.peakAliveEnemies,
    leaked: world.leakedCount,
    downAssist: world.downAssistTriggered,
    bossTime,
    releaseDepth: avgDepth('release'),
    pressureDepth: avgDepth('pressure'),
    power: calcLineupPower(teamSaves, bonds, wallLv),
  };
}

function evalStageAtFactor(stageId, allLineups, factor) {
  const anchor = calcAnchoredStageScale(stageId);
  const baseWallLv = Math.max(1, Math.round(1 + (stageId - 1) * 0.7));
  const lv = Math.max(1, Math.round(anchor.targetHeroLv * factor));
  const tier = Math.floor(lv / 10);
  const stars = Math.max(1, Math.min(5, Math.round(anchor.targetStars * Math.min(1.25, Math.max(0.7, factor)))));
  const wallLv = Math.max(1, Math.round(baseWallLv * factor));

  let recWins = 0;
  let randWins = 0;
  let totalStars = 0;
  let powerSum = 0;
  let peakAliveMax = 0;
  let relDepthSum = 0;
  let relDepthCnt = 0;
  let preDepthSum = 0;
  let preDepthCnt = 0;
  let bossTimeSum = 0;
  let bossTimeCnt = 0;
  let assistCnt = 0;

  allLineups.forEach((lp, idx) => {
    const res = runSingleBattle(stageId, lp.heroIds, lv, stars, tier, wallLv, 1000 + stageId * 31 + idx);
    powerSum += res.power;
    if (res.victory) {
      if (idx < RECOMMENDED_LINEUPS.length) recWins += 1;
      else randWins += 1;
      totalStars += res.starsEarned;
    }
    if (res.peakAlive > peakAliveMax) peakAliveMax = res.peakAlive;
    if (res.releaseDepth !== null) {
      relDepthSum += res.releaseDepth;
      relDepthCnt += 1;
    }
    if (res.pressureDepth !== null) {
      preDepthSum += res.pressureDepth;
      preDepthCnt += 1;
    }
    if (res.bossTime !== null) {
      bossTimeSum += res.bossTime;
      bossTimeCnt += 1;
    }
    if (res.downAssist > 0) assistCnt += 1;
  });

  const recCount = RECOMMENDED_LINEUPS.length;
  const randCount = Math.max(1, allLineups.length - recCount);
  return {
    stageId,
    name: getStageConfig(stageId).name,
    lv,
    stars,
    tier,
    wallLv,
    recommendedPower: Math.round(powerSum / allLineups.length),
    winRate: (recWins + randWins) / allLineups.length,
    recWinRate: recWins / recCount,
    randWinRate: randWins / randCount,
    avgStars: Number((totalStars / allLineups.length).toFixed(2)),
    peakAliveMax,
    releaseDepth: relDepthCnt > 0 ? Number(((relDepthSum / relDepthCnt) * 100).toFixed(1)) : 0,
    pressureDepth: preDepthCnt > 0 ? Number(((preDepthSum / preDepthCnt) * 100).toFixed(1)) : 0,
    bossSec: bossTimeCnt > 0 ? Number((bossTimeSum / bossTimeCnt).toFixed(1)) : 0,
    assistCnt,
  };
}

function calibrateSingleStage(stageId, allLineups) {
  let lo = 0.2;
  let hi = 2.6;
  let bestFactor = 1.0;
  let bestDiff = 999;
  let bestSnapshot = null;

  for (let iter = 0; iter < 5; iter++) {
    const mid = (lo + hi) * 0.5;
    const snap = evalStageAtFactor(stageId, allLineups, mid);
    const diff = Math.abs(snap.winRate - 0.75);
    if (diff < bestDiff) {
      bestDiff = diff;
      bestFactor = mid;
      bestSnapshot = snap;
    }
    if (snap.winRate < 0.72) lo = mid;
    else if (snap.winRate > 0.82) hi = mid;
    else break;
  }
  return { ...bestSnapshot, factor: Number(bestFactor.toFixed(2)) };
}

/** Part A：靶场长窗采样（每档位连续测 30s 抹平大招 CD 波动）实测真实 P(t) */
function runRangeDpsCalibration() {
  const stage = getStageConfig(3);
  const lvPoints = [1, 4, 8, 12, 16];
  const perLineup = [];

  for (const lineup of RECOMMENDED_LINEUPS) {
    const teamSaves = buildTeamSaves(lineup.heroIds, 5, 1, 0);
    const bonds = evaluateTeamBonds(lineup.heroIds);
    const wall = calcTotalWallBattleStats(3, 1, teamSaves);
    const row = [];

    for (const targetLv of lvPoints) {
      const world = new BattleWorld({
        stageId: 3,
        teamSaves,
        bonds,
        wallMaxHp: wall.maxHp,
        wallDamageReduce: wall.damageReduce,
        heroAtkCalculator: calcHeroAtk,
        autoUlt: true,
        seed: 42,
        rangeTestMode: true,
      });
      // 先升到目标局内等级并选好词条
      let guard = 0;
      while ((world.battleLevel < targetLv || world.status === 'choosing_trait') && guard < 60) {
        guard += 1;
        if (world.status === 'choosing_trait') {
          const offer = world.pendingOffers.find((o) => o.recommended) ?? world.pendingOffers[0];
          if (offer) world.chooseTrait(offer.trait.id);
          else break;
        } else {
          world.gainExpWithCatchup(world.expToNext + 1, true);
        }
      }
      // 连续跑 30 秒稳定输出，统计平均 DPS
      const dmgBefore = world.heroes.reduce((s, h) => s + h.totalDamage, 0);
      const tEnd = world.elapsed + 30;
      let steps = 0;
      while (world.elapsed < tEnd && world.status !== 'victory' && world.status !== 'defeat' && steps < 2000) {
        steps += 1;
        if (world.status === 'choosing_trait') {
          const offer = world.pendingOffers[0];
          if (offer) world.chooseTrait(offer.trait.id);
          else break;
          continue;
        }
        world.step(0.05);
      }
      const dmgAfter = world.heroes.reduce((s, h) => s + h.totalDamage, 0);
      row.push((dmgAfter - dmgBefore) / 30 / stage.baseEnemyHp);
    }
    perLineup.push(row);
  }

  const medianDps = lvPoints.map((_, i) => {
    const vals = perLineup.map((r) => r[i]).sort((a, b) => a - b);
    return vals[Math.floor(vals.length / 2)];
  });
  const baseDps = medianDps[0];
  return {
    lvPoints,
    baseDpsPerSecInHp0: Number(baseDps.toFixed(2)),
    pGrowthByLevel: lvPoints.map((lv, i) => `Lv.${lv}:${(medianDps[i] / Math.max(1e-6, baseDps)).toFixed(2)}x`),
  };
}

if (!isMainThread) {
  const { stageIds, allLineups } = workerData;
  const out = stageIds.map((sid) => calibrateSingleStage(sid, allLineups));
  parentPort.postMessage(out);
} else {
  const t0 = Date.now();
  const range = runRangeDpsCalibration();
  console.log('=== PART A: 靶场 30s 稳态实测 P(Lv) ===');
  console.log(JSON.stringify(range, null, 2));

  const randomLineups = buildRandomLineups(10);
  const allLineups = [...RECOMMENDED_LINEUPS, ...randomLineups];
  const workerCount = Math.min(8, Math.max(2, os.cpus().length - 1));
  const buckets = Array.from({ length: workerCount }, () => []);
  for (let sid = 1; sid <= STAGE_CONFIGS.length; sid++) {
    buckets[(sid - 1) % workerCount].push(sid);
  }

  const selfFile = fileURLToPath(import.meta.url);
  const promises = buckets
    .filter((b) => b.length > 0)
    .map(
      (stageIds) =>
        new Promise((resolve, reject) => {
          const w = new Worker(selfFile, {
            workerData: { stageIds, allLineups },
            execArgv: ['--experimental-strip-types'],
          });
          w.on('message', resolve);
          w.on('error', reject);
          w.on('exit', (code) => {
            if (code !== 0) reject(new Error(`Worker exited ${code}`));
          });
        }),
    );

  const chunks = await Promise.all(promises);
  const sweep = chunks.flat().sort((a, b) => a.stageId - b.stageId);
  const costSec = ((Date.now() - t0) / 1000).toFixed(1);

  const avgWin = sweep.reduce((s, r) => s + r.winRate, 0) / sweep.length;
  const avgRecWin = sweep.reduce((s, r) => s + r.recWinRate, 0) / sweep.length;
  const avgRandWin = sweep.reduce((s, r) => s + r.randWinRate, 0) / sweep.length;
  const bossRows = sweep.filter((r) => r.bossSec > 0);
  const avgBossSec = bossRows.reduce((s, r) => s + r.bossSec, 0) / Math.max(1, bossRows.length);
  const avgRelDepth = sweep.reduce((s, r) => s + r.releaseDepth, 0) / sweep.length;
  const avgPreDepth = sweep.reduce((s, r) => s + r.pressureDepth, 0) / sweep.length;
  const maxPeakAlive = Math.max(...sweep.map((r) => r.peakAliveMax));

  console.log(`\n=== PART B: 50 关全量多核批测完成 (${costSec}s, ${workerCount} workers) ===`);
  console.log(
    JSON.stringify(
      {
        stagesTested: sweep.length,
        avgOverallWinRate: (avgWin * 100).toFixed(1) + '%',
        avgRecommendedTeamWinRate: (avgRecWin * 100).toFixed(1) + '%',
        avgRandomTeamWinRate: (avgRandWin * 100).toFixed(1) + '%',
        avgBossKillSec: avgBossSec.toFixed(1) + 's',
        avgReleaseKillDepth: avgRelDepth.toFixed(1) + '%',
        avgPressureKillDepth: avgPreDepth.toFixed(1) + '%',
        maxPeakAlive,
        samples: [sweep[0], sweep[2], sweep[4], sweep[9], sweep[19], sweep[49]],
      },
      null,
      2,
    ),
  );

  const powerMap = {};
  let prevPower = 0;
  for (const r of sweep) {
    // 保证推荐战力随关卡单调平滑递增，消除单关天时随机波动造成的视觉倒挂
    const smoothed = Math.max(r.recommendedPower, prevPower > 0 ? Math.round(prevPower * 1.03) : r.recommendedPower);
    r.recommendedPower = smoothed;
    prevPower = smoothed;
    powerMap[r.stageId] = smoothed;
  }

  const mdLines = [
    '# 《主公别放箭》v2 战斗曲线 50 关多阵容批测与推荐战力报告',
    '',
    `> 自动生成自 \`tools/sim_battle_v2_calibrate.mjs\`（${workerCount} 核并行，耗时 ${costSec}s）`,
    `> 核心参数：\`hpBase=${BALANCE.hpBase}\`, \`d0=${BALANCE.d0}\`, \`bossC=${BALANCE.bossC}\`, \`aliveCap=${BALANCE.aliveCap}\``,
    '',
    '## 1. 靶场 30s 稳态实测 5 人队 P(Lv) 曲线',
    `- 开局 5 人 Lv.5 对多目标稳态输出（1-3 基准）：\`${range.baseDpsPerSecInHp0} HP0/s\``,
    `- 随局内词条升级的真实增幅：\`${range.pGrowthByLevel.join(' → ')}\``,
    '',
    '## 2. 50 关多阵容汇总（5 套推荐体系 vs 10 组随机搭配）',
    `- **全 50 关平均总通关率（在推荐战力下）**：\`${(avgWin * 100).toFixed(1)}%\``,
    `- **推荐阵容平均通关率**：\`${(avgRecWin * 100).toFixed(1)}%\` vs **随机阵容平均通关率**：\`${(avgRandWin * 100).toFixed(1)}%\``,
    `- **Boss 平均击杀耗时**：\`${avgBossSec.toFixed(1)}s\``,
    `- **释放波平均击杀深度**：\`${avgRelDepth.toFixed(1)}%\` | **压力波平均击杀深度**：\`${avgPreDepth.toFixed(1)}%\``,
    `- **全 50 关同屏最大存活峰值**：\`${maxPeakAlive}\` 只（严格受控 ≤ 70）`,
    '',
    '## 3. 1~50 关推荐战力与通关可行性明细',
    '| 关卡 | 名称 | 推荐战力 | 参考练度(Lv/★/阶/城墙) | 总胜率 | 推荐队 | 随机队 | 均值星级 | Boss(s) | 释放深度% | 压力深度% | 峰值怪 |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|',
    ...sweep.map(
      (r) =>
        `| ${r.stageId} | ${r.name} | **${r.recommendedPower}** | Lv.${r.lv} / ★${r.stars} / +${r.tier}阶 / 墙Lv.${r.wallLv} | ${(r.winRate * 100).toFixed(0)}% | ${(r.recWinRate * 100).toFixed(0)}% | ${(r.randWinRate * 100).toFixed(0)}% | ${r.avgStars} | ${r.bossSec}s | ${r.releaseDepth}% | ${r.pressureDepth}% | ${r.peakAliveMax} |`,
    ),
    '',
  ];

  fs.writeFileSync(path.resolve('docs/BALANCE_REPORT_50_STAGES.md'), mdLines.join('\n'), 'utf8');
  fs.writeFileSync(path.resolve('tools/calibrated_power_50.json'), JSON.stringify(powerMap, null, 2), 'utf8');
  console.log('\nSaved docs/BALANCE_REPORT_50_STAGES.md and tools/calibrated_power_50.json');
}
