import assert from 'node:assert/strict';
import test from 'node:test';
import { ENEMY_WEAKNESS_TABLE, HERO_CODEX_FIRST_GEM, HERO_CODEX_MILESTONES } from '../assets/scripts/core/configs/CodexConfigs.ts';
import { HERO_CONFIGS } from '../assets/scripts/core/configs/HeroConfigs.ts';
import { MONSTER_TEMPLATES } from '../assets/scripts/core/configs/MonsterConfigs.ts';
import { BattleWorld } from '../assets/scripts/core/battle/BattleWorld.ts';
import { calcHeroAtk } from '../assets/scripts/core/meta/GrowthSystem.ts';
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

test('M3-3.2 T-01: 英雄图鉴首次获得领奖、防重复领取与 4/8/12/16 里程碑', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);

  // 初始 5 人：达标 4 名里程碑
  const s1 = store.getCodexSummary();
  assert.equal(s1.ownedHeroCount, 5);
  assert.equal(s1.totalHeroCount, HERO_CONFIGS.length);
  assert.ok(s1.claimableMilestones.includes(4));

  const gem0 = store.resources.get('gem');
  const heroRes = store.claimHeroCodexReward('wukong');
  assert.equal(heroRes.ok, true);
  assert.equal(heroRes.rewardGem, HERO_CODEX_FIRST_GEM.SSR);
  assert.equal(store.resources.get('gem'), gem0 + HERO_CODEX_FIRST_GEM.SSR);

  // 防重复
  assert.equal(store.claimHeroCodexReward('wukong').ok, false);
  // 未拥有拦截
  assert.equal(store.claimHeroCodexReward('daji').ok, false);

  // 领取 4 名里程碑（元宝+100，招贤令+1）
  const tok0 = store.resources.get('recruit_token');
  const mRes = store.claimCodexMilestone(4);
  assert.equal(mRes.ok, true);
  assert.equal(store.resources.get('recruit_token'), tok0 + 1);
  assert.equal(store.claimCodexMilestone(4).ok, false);
  assert.equal(HERO_CODEX_MILESTONES.length, 4);
});

test('M3-3.2 T-02: 阵营收集 2/3/4 加成自动生效至战力、城墙与 BattleWorld', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const powerBefore = store.getTeamPower();
  const wallBefore = store.getWallStats().maxHp;

  // 集齐仙神全部 4 人（wukong, nezha, taiyin, erlangshen）
  store.data.heroes.nezha = { id: 'nezha', level: 1, tier: 0, stars: 1, shards: 0, skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 }, skillPointTarget: 'ult', isNew: false };
  store.data.heroes.taiyin = { id: 'taiyin', level: 1, tier: 0, stars: 1, shards: 0, skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 }, skillPointTarget: 'ult', isNew: false };
  store.data.heroes.erlangshen = { id: 'erlangshen', level: 1, tier: 0, stars: 1, shards: 0, skillLv: { basic: 1, skill: 1, ult: 1, passive: 1 }, skillPointTarget: 'ult', isNew: false };

  const summary = store.getCodexSummary();
  const immortal = summary.factionBonus.find((f) => f.faction === 'immortal');
  assert.equal(immortal?.ownedCount, 4);
  assert.ok(summary.factionAtkPct >= 0.08);
  assert.ok(summary.factionWallHpPct >= 0.05);
  assert.ok(store.getTeamPower() > powerBefore);
  assert.ok(store.getWallStats().maxHp > wallBefore);

  const wBase = new BattleWorld({
    stageId: 1,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
  });
  const wCodex = new BattleWorld({
    stageId: 1,
    teamSaves: store.getTeamHeroSaves(),
    bonds: store.getTeamBonds(),
    codexAtkPct: summary.factionAtkPct,
    wallMaxHp: 2000,
    wallDamageReduce: 0,
    heroAtkCalculator: calcHeroAtk,
  });
  assert.ok(wCodex.heroes[0].baseAtk > wBase.heroes[0].baseAtk);
});

test('M3-3.2 T-03: 敌人弱点图鉴 20 怪覆盖完整、章节解锁与首遇领奖', () => {
  const allIds = Object.keys(MONSTER_TEMPLATES);
  assert.equal(allIds.length, 20);
  for (const id of allIds) {
    assert.ok(ENEMY_WEAKNESS_TABLE[id], `缺少怪物 ${id} 弱点配置`);
    assert.ok(ENEMY_WEAKNESS_TABLE[id].counterHeroes.length >= 2);
  }

  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  // 初始最高可达第 1 章：M02（第 3 章）未解锁
  assert.equal(store.claimEnemyCodexReward('M02').ok, false);
  // M20（第 1 章）已解锁可领
  const res20 = store.claimEnemyCodexReward('M20');
  assert.equal(res20.ok, true);
  assert.equal(res20.rewardGem, 20);
  assert.equal(res20.rewardCoin, 500);
  assert.equal(store.claimEnemyCodexReward('M20').ok, false);
});

test('M3-3.2 T-04: tab.hero.codex 红点与一键领取联动', () => {
  const repo = new MemoryRepo();
  const store = new PlayerStore(repo);
  const { system, dispose } = createP0RedDotSystem(store);

  system.recalcAll();
  assert.equal(system.getCount('tab.hero.codex'), 1);

  const allRes = store.claimAllCodexRewards();
  assert.equal(allRes.ok, true);
  assert.ok(allRes.totalGem > 0);
  system.recalcAll();
  assert.equal(system.getCount('tab.hero.codex'), 0);

  dispose();
});
