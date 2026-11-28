import { BattleWorld } from '../assets/scripts/core/battle/BattleWorld.ts';
import { evaluateTeamBonds } from '../assets/scripts/core/meta/BondSystem.ts';
import { calcHeroAtk, calcWallStats } from '../assets/scripts/core/meta/GrowthSystem.ts';
import { ROLE_LABELS } from '../assets/scripts/core/configs/HeroConfigs.ts';

const COMP_PRESETS = [
  { name: '毒爆流', team: ['baigu', 'panguan', 'nezha', 'huatuo', 'daji'] },
  { name: '冰火流', team: ['taiyin', 'nezha', 'niumowang', 'zhuge', 'wukong'] },
  { name: '暴击流', team: ['guanyu', 'libai', 'mulan', 'daji', 'wuzetian'] },
  { name: '斩杀流', team: ['xiangyu', 'baiqi', 'erlangshen', 'wukong', 'huatuo'] },
  { name: '守城流', team: ['niumowang', 'huatuo', 'wuzetian', 'taiyin', 'zhuge'] },
];

console.log('=== V2 五大推荐体系无头数值校验（第 3 关 · Lv.6 英雄 · 30 局汇总）===');

for (const preset of COMP_PRESETS) {
  let wins = 0;
  const dmgByHero = Object.fromEntries(preset.team.map((id) => [id, 0]));
  const reactions = { poison_burst: 0, melt_shatter: 0, shatter_ice: 0, vuln_crit: 0 };

  for (let r = 0; r < 6; r++) {
    const saves = preset.team.map((id) => ({ id, level: 6, tier: 0, stars: 1, shards: 0 }));
    const bonds = evaluateTeamBonds(preset.team);
    const wall = calcWallStats(3);
    const world = new BattleWorld({
      stageId: 3,
      teamSaves: saves,
      bonds,
      wallMaxHp: wall.maxHp,
      wallDamageReduce: wall.damageReduce,
      heroAtkCalculator: calcHeroAtk,
      seed: 1000 + r * 37,
    });
    for (let t = 0; t < 8000; t++) {
      world.step(0.05);
      world.drainEvents();
      if (world.status === 'choosing_trait') {
        const rec = world.pendingOffers.find((o) => o.recommended) ?? world.pendingOffers[0];
        world.chooseTrait(rec.trait.id);
      }
      if (world.status === 'victory' || world.status === 'defeat') break;
    }
    if (world.status === 'victory') wins++;
    for (const d of world.getDpsLeaderboard()) {
      dmgByHero[d.heroId] += d.damage;
    }
    for (const k of Object.keys(reactions)) {
      reactions[k] += world.reactionCounts[k];
    }
  }

  const totalDmg = Object.values(dmgByHero).reduce((a, b) => a + b, 0) || 1;
  const shares = Object.entries(dmgByHero)
    .map(([id, d]) => `${id}:${((d / totalDmg) * 100).toFixed(1)}%`)
    .join(' | ');
  console.log(
    `[${preset.name}] 胜率 ${wins}/6 | 反应(毒爆:${reactions.poison_burst} 冰火:${reactions.melt_shatter} 碎冰:${reactions.shatter_ice} 天威:${reactions.vuln_crit})`,
  );
  console.log(`   DPS占比 => ${shares}`);
}
