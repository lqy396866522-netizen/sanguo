import test from 'node:test';
import assert from 'node:assert/strict';

import { BattleWorld } from '../assets/scripts/core/battle/BattleWorld.ts';
import { evaluateTeamBonds } from '../assets/scripts/core/meta/BondSystem.ts';
import { calcHeroAtk, calcWallStats } from '../assets/scripts/core/meta/GrowthSystem.ts';
import { STARTER_HERO_IDS } from '../assets/scripts/core/configs/HeroConfigs.ts';

function runHeadless(stageId, heroIds, lv = 1, tier = 0, wallLv = 1, autoUlt = true, seed = 2026) {
  const saves = heroIds.map((id) => ({ id, level: lv, tier, stars: 1, shards: 0 }));
  const bonds = evaluateTeamBonds(heroIds);
  const wall = calcWallStats(wallLv);
  const world = new BattleWorld({
    stageId,
    teamSaves: saves,
    bonds,
    wallMaxHp: wall.maxHp,
    wallDamageReduce: wall.damageReduce,
    heroAtkCalculator: calcHeroAtk,
    autoUlt,
    seed,
  });

  let traitPicks = 0;
  let manualUltCasts = 0;

  for (let tick = 0; tick < 9000; tick++) {
    world.step(0.05);
    world.drainEvents();

    // 手动模式下测试手动点放就绪大招
    if (!autoUlt && world.status === 'running') {
      world.heroes.forEach((h, i) => {
        if (h.ultReady && world.triggerManualUlt(i)) {
          manualUltCasts++;
        }
      });
    }

    if (world.status === 'choosing_trait') {
      assert.equal(world.pendingOffers.length, 3);
      const rec = world.pendingOffers.find((o) => o.recommended) ?? world.pendingOffers[0];
      assert.equal(world.chooseTrait(rec.trait.id), true);
      traitPicks++;
    }
    if (world.status === 'victory' || world.status === 'defeat') break;
  }

  return { world, traitPicks, manualUltCasts };
}

test('第 1 关新手初始 5 人小队（齐天大圣C位）全自动守城通关，48+5 词条与 DPS 正常', () => {
  const { world, traitPicks } = runHeadless(1, STARTER_HERO_IDS, 1, 0, 1, true, 2026);
  assert.equal(world.status, 'victory', `第1关应通关，实际=${world.status}`);
  assert.ok(traitPicks >= 3);
  const dps = world.getDpsLeaderboard();
  assert.equal(dps.length, 5);
  assert.ok(Math.abs(dps.reduce((s, d) => s + d.share, 0) - 1) < 0.01);
});

test('V2 四大元素反应触发验证：毒爆流 + 冰火碎冰流 + 暴击天威流', () => {
  // 1. 毒爆流（白骨 + 判官 + 哪吒）
  const poisonRes = runHeadless(2, ['baigu', 'panguan', 'nezha', 'huatuo', 'daji'], 4, 0, 2, true, 101);
  assert.ok(poisonRes.world.reactionCounts.poison_burst >= 3, `毒爆反应应多次触发，实际=${poisonRes.world.reactionCounts.poison_burst}`);

  // 2. 冰火/碎冰流（太阴 + 哪吒 + 牛魔 + 大圣 + 诸葛，第 3 关怪物血量足够触发多次冰火与碎冰）
  const iceFireRes = runHeadless(3, ['taiyin', 'nezha', 'niumowang', 'wukong', 'zhuge'], 5, 0, 3, true, 202);
  const iceTotal = iceFireRes.world.reactionCounts.melt_shatter + iceFireRes.world.reactionCounts.shatter_ice;
  assert.ok(iceTotal >= 2, `冰火碎裂/碎冰反应应触发，实际=${iceTotal}`);

  // 3. 暴击天威流（妲己 + 关羽 + 项羽 + 木兰 + 女帝）
  const critRes = runHeadless(2, ['daji', 'guanyu', 'xiangyu', 'mulan', 'wuzetian'], 4, 0, 2, true, 303);
  assert.ok(critRes.world.reactionCounts.vuln_crit >= 5, `天威易伤反应应多次触发，实际=${critRes.world.reactionCounts.vuln_crit}`);
});

test('V2 手动大招模式 + 暴击率 75% 硬上限校验', () => {
  const { world, manualUltCasts } = runHeadless(1, ['guanyu', 'xiangyu', 'baiqi', 'mulan', 'daji'], 2, 0, 1, false, 404);
  assert.equal(world.status, 'victory');
  assert.ok(manualUltCasts >= 2, `手动模式下应成功手动触发大招，实际=${manualUltCasts}`);
  for (const h of world.heroes) {
    assert.ok(h.critRate <= 0.75 + 1e-6, `暴击率不得超过75%硬上限，实际=${h.critRate}`);
  }
});
