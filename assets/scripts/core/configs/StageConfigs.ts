import type { EnemyKind, EnemyTemplate, StageConfig, WaveSpawnGroup } from '../types.ts';

export const ENEMY_TEMPLATES: Record<EnemyKind, EnemyTemplate> = {
  grunt: {
    kind: 'grunt',
    name: '妖兵',
    hpMult: 1.0,
    atkMult: 1.0,
    def: 8,
    speed: 62,
    attackRange: 18,
    attackInterval: 1.4,
    exp: 8,
    radius: 20,
    colorHex: '#94A3B8',
  },
  runner: {
    kind: 'runner',
    name: '疾风狼妖',
    hpMult: 0.7,
    atkMult: 0.9,
    def: 4,
    speed: 105,
    attackRange: 18,
    attackInterval: 1.1,
    exp: 9,
    radius: 18,
    colorHex: '#34D399',
  },
  tank: {
    kind: 'tank',
    name: '玄甲巨魔',
    hpMult: 2.6,
    atkMult: 1.4,
    def: 26,
    speed: 42,
    attackRange: 20,
    attackInterval: 1.8,
    exp: 16,
    radius: 28,
    colorHex: '#64748B',
  },
  ranged: {
    kind: 'ranged',
    name: '幽冥弓手',
    hpMult: 0.85,
    atkMult: 1.15,
    def: 6,
    speed: 58,
    attackRange: 195,
    attackInterval: 1.7,
    exp: 11,
    radius: 19,
    colorHex: '#A78BFA',
  },
  elite: {
    kind: 'elite',
    name: '妖将统领',
    hpMult: 5.8,
    atkMult: 2.1,
    def: 32,
    speed: 48,
    attackRange: 24,
    attackInterval: 1.5,
    exp: 42,
    radius: 34,
    colorHex: '#F59E0B',
  },
  boss: {
    kind: 'boss',
    name: '灭世妖王',
    hpMult: 22.0,
    atkMult: 3.8,
    def: 46,
    speed: 38,
    attackRange: 30,
    attackInterval: 1.5,
    exp: 120,
    radius: 48,
    colorHex: '#EF4444',
  },
};

const STAGE_NAMES: string[] = [
  '1-1 荒村初阵',
  '1-2 幽林伏魔',
  '1-3 古道烽烟',
  '1-4 断桥血战',
  '1-5 妖王临城',
  '2-1 寒江夜袭',
  '2-2 霜原铁骑',
  '2-3 冰封古关',
  '2-4 雪域魔潮',
  '2-5 玄冥冰主',
  '3-1 炙炎峡谷',
  '3-2 熔岩鬼兵',
  '3-3 赤壁残火',
  '3-4 业火焚城',
  '3-5 祝融魔尊',
  '4-1 幽冥渡口',
  '4-2 白骨荒原',
  '4-3 黄泉古道',
  '4-4 九幽魔殿',
  '4-5 混沌天魔',
];

function buildStageWaves(stageId: number): WaveSpawnGroup[][] {
  const waveCount = stageId <= 3 ? 6 : stageId <= 10 ? 8 : 10;
  const waves: WaveSpawnGroup[][] = [];
  for (let w = 0; w < waveCount; w++) {
    const waveNo = w + 1;
    const groups: WaveSpawnGroup[] = [];
    const baseCount = 5 + Math.floor(stageId * 0.45) + Math.floor(waveNo * 1.15);

    groups.push({
      kind: 'grunt',
      count: baseCount,
      interval: Math.max(0.28, 0.72 - waveNo * 0.04),
      delay: 0,
    });

    if (waveNo >= 2) {
      groups.push({
        kind: 'runner',
        count: 2 + Math.floor(waveNo * 0.65),
        interval: 0.42,
        delay: 1.2,
      });
    }

    if (waveNo >= 3 && (waveNo % 2 === 1 || stageId >= 4)) {
      groups.push({
        kind: 'tank',
        count: 1 + Math.floor(waveNo / 3),
        interval: 1.1,
        delay: 0.8,
      });
    }

    if (waveNo >= 4) {
      groups.push({
        kind: 'ranged',
        count: 2 + Math.floor(waveNo / 3),
        interval: 0.65,
        delay: 2.0,
      });
    }

    if (waveNo === Math.ceil(waveCount / 2) || (waveNo === waveCount - 1 && stageId >= 6)) {
      groups.push({
        kind: 'elite',
        count: stageId >= 12 ? 2 : 1,
        interval: 1.5,
        delay: 1.6,
      });
    }

    if (waveNo === waveCount) {
      groups.push({
        kind: 'boss',
        count: 1,
        interval: 1.0,
        delay: 1.5,
      });
    }

    waves.push(groups);
  }
  return waves;
}

export const STAGE_CONFIGS: StageConfig[] = STAGE_NAMES.map((name, idx) => {
  const id = idx + 1;
  const baseEnemyHp = Math.round(165 * Math.pow(1.62, id - 1));
  const baseEnemyAtk = Math.round(24 * Math.pow(1.42, id - 1));
  return {
    id,
    name,
    chapter: Math.floor(idx / 5) + 1,
    recommendedPower: Math.round(800 * Math.pow(1.26, id - 1)),
    baseEnemyHp,
    baseEnemyAtk,
    waves: buildStageWaves(id),
    rewardGold: Math.round(280 * Math.pow(1.18, id - 1)),
    rewardExpPill: Math.round(35 * Math.pow(1.14, id - 1)),
    rewardStone: Math.round(6 + id * 1.5),
    rewardGem: id % 5 === 0 ? 500 : 200,
  };
});

export function getStageConfig(stageId: number): StageConfig {
  const clamped = Math.max(1, Math.min(STAGE_CONFIGS.length, stageId));
  return STAGE_CONFIGS[clamped - 1];
}
