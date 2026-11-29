import { MONSTER_TEMPLATES, resolveChapterSlotMonsters } from '../configs/MonsterConfigs.ts';
import type { MonsterSlotKey, WaveKind, WaveMeta, WaveSpawnGroup } from '../types.ts';

/**
 * 全局节奏与压力峰核心参数（P(t) 锚点与 h(w) 底数将经 Node 靶场实测校准）
 */
export const BALANCE = {
  /** 局内血量指数底数 h(w) = hpBase^(w-1)（经靶场 5 人队实测 P(Lv) 1.0→1.35x 校准） */
  hpBase: 1.045,
  /** 常规波时长（秒）：W1~W19 */
  waveSec: 19,
  /** Boss 波窗口（秒）：W20 */
  bossWindowSec: 45,
  /** 全局接敌时间调节旋钮（>1 变慢，<1 变快） */
  ttwScale: 1.0,
  /** 同屏存活怪上限（超限暂停补怪并顺延） */
  aliveCap: 70,
  /** 速度多重叠加全局上限 */
  speedMultCap: 1.6,
  /** 开局战力 1 单位的基准清怪速率（HP0/s，经靶场与 50 关批测校准） */
  d0: 2.1,
  /** Boss 威胁成本 c（校准至 25~35s 黄金决战窗口） */
  bossC: 18,
  /** Boss 护卫精英 c */
  bossGuardEliteC: 7,
};

/** 经靶场 30s 稳态实测校准的 5 人开局局内相对战力曲线 P(t)（1.00 → 1.48x） */
const P_CURVE_POINTS: Array<[number, number]> = [
  [0, 1.0],
  [38, 1.06],
  [76, 1.12],
  [114, 1.18],
  [152, 1.24],
  [190, 1.29],
  [228, 1.34],
  [266, 1.38],
  [304, 1.41],
  [342, 1.44],
  [380, 1.47],
  [420, 1.5],
];

export function evalPowerCurve(tSec: number): number {
  if (tSec <= P_CURVE_POINTS[0][0]) return P_CURVE_POINTS[0][1];
  const last = P_CURVE_POINTS[P_CURVE_POINTS.length - 1];
  if (tSec >= last[0]) return last[1];
  for (let i = 1; i < P_CURVE_POINTS.length; i++) {
    const [t1, p1] = P_CURVE_POINTS[i];
    if (tSec <= t1) {
      const [t0, p0] = P_CURVE_POINTS[i - 1];
      const k = (tSec - t0) / Math.max(1e-6, t1 - t0);
      return p0 + (p1 - p0) * k;
    }
  }
  return last[1];
}

export function avgPowerInWindow(startSec: number, endSec: number): number {
  const mid = (startSec + endSec) * 0.5;
  return (evalPowerCurve(startSec) + 2 * evalPowerCurve(mid) + evalPowerCurve(endSec)) / 4;
}

export function calcWaveHpScale(waveNo: number, hpBase: number = BALANCE.hpBase): number {
  return Math.pow(hpBase, Math.max(0, waveNo - 1));
}

export function calcWaveBudget(
  wave: { start: number; end: number; R: number; escort: number; nFd: number },
  d0: number = BALANCE.d0,
  h: number = 1.0,
): { T: number; B: number; f: number } {
  const dur = Math.max(1, wave.end - wave.start);
  const pBar = avgPowerInWindow(wave.start, wave.end);
  const T = (d0 * pBar * dur) / Math.max(0.2, wave.R);
  const B = T / Math.max(0.1, h);
  const rawF = wave.nFd > 0 ? (B - wave.escort) / wave.nFd : 1;
  const f = wave.nFd > 0 ? Math.max(0.14, Math.min(0.55, Number(rawF.toFixed(3)))) : 1;
  return { T, B, f };
}

export interface WavePlanSpec {
  w: number;
  kind: WaveKind;
  R: number;
  slots: Partial<Record<MonsterSlotKey, number>>;
  boss?: number;
  eliteC?: number;
}

/** 常规 20 波计划（1-3 ~ 10-5，约 6 分 46 秒，含 3 次压力峰 + 3 次割草释放波 + Boss） */
export const STANDARD_20_WAVE_PLAN: WavePlanSpec[] = [
  { w: 1, kind: 'opening', R: 1.25, slots: { G: 10 } },
  { w: 2, kind: 'opening', R: 1.25, slots: { G: 12, Rn: 6 } },
  { w: 3, kind: 'opening', R: 1.2, slots: { G: 14, Rn: 6, T: 1 } },
  { w: 4, kind: 'opening', R: 1.2, slots: { G: 16, Rn: 7, T: 1, Rg: 3 } },
  { w: 5, kind: 'build', R: 1.15, slots: { G: 20, Rn: 7, T: 1, Rg: 4 } },
  { w: 6, kind: 'build', R: 1.1, slots: { G: 22, Rn: 8, T: 2, Rg: 4 } },
  { w: 7, kind: 'pressure', R: 0.85, slots: { G: 18, Rn: 4, T: 3, Rg: 6, E: 1 } },
  { w: 8, kind: 'form', R: 1.3, slots: { G: 24, Rn: 8, T: 2, Rg: 2 } },
  { w: 9, kind: 'form', R: 1.3, slots: { G: 18, Rn: 7, T: 1, Rg: 3, Sh: 3 } },
  { w: 10, kind: 'release', R: 1.9, slots: { G: 6, FD: 62 } },
  { w: 11, kind: 'release', R: 2.0, slots: { G: 6, FD: 66 } },
  { w: 12, kind: 'pressure', R: 0.9, slots: { G: 16, Rn: 5, T: 3, Rg: 5, E: 1 } },
  { w: 13, kind: 'form', R: 1.4, slots: { G: 22, Rn: 7, T: 2, Rg: 4 } },
  { w: 14, kind: 'pressure', R: 1.0, slots: { G: 18, Rn: 3, Cav: 6, T: 3, Rg: 6 } },
  { w: 15, kind: 'release', R: 1.75, slots: { G: 8, FD: 68 } },
  { w: 16, kind: 'pressure', R: 0.85, slots: { G: 18, T: 3, Rg: 5, Sh: 3, E: 1 } },
  { w: 17, kind: 'pressure', R: 0.82, slots: { G: 18, Cav: 4, T: 3, Rg: 6, E: 1 } },
  { w: 18, kind: 'pressure', R: 0.8, slots: { G: 16, T: 3, Rg: 2, Sh: 2, Md: 2, E: 1 } },
  { w: 19, kind: 'release', R: 2.5, slots: { G: 4, FD: 76 } },
  { w: 20, kind: 'boss', R: 1.3, slots: { G: 6, E: 2 }, boss: 1, eliteC: BALANCE.bossGuardEliteC },
];

/** 新手浓缩 10 波计划（1-1 ~ 1-2，约 3 分钟，保留 1 释放波 + 1 压力峰 + Boss） */
export const NEWBIE_10_WAVE_PLAN: WavePlanSpec[] = [
  { w: 1, kind: 'opening', R: 1.35, slots: { G: 8 } },
  { w: 2, kind: 'opening', R: 1.3, slots: { G: 10, Rn: 4 } },
  { w: 3, kind: 'build', R: 1.25, slots: { G: 12, Rn: 5, T: 1 } },
  { w: 4, kind: 'build', R: 1.2, slots: { G: 14, Rn: 5, T: 1, Rg: 2 } },
  { w: 5, kind: 'pressure', R: 0.92, slots: { G: 12, Rn: 4, T: 2, Rg: 3, E: 1 } },
  { w: 6, kind: 'form', R: 1.35, slots: { G: 14, Rn: 5, Sh: 2 } },
  { w: 7, kind: 'release', R: 2.1, slots: { G: 4, FD: 48 } },
  { w: 8, kind: 'pressure', R: 0.95, slots: { G: 14, Cav: 3, T: 2, Rg: 4 } },
  { w: 9, kind: 'release', R: 2.3, slots: { G: 4, FD: 56 } },
  { w: 10, kind: 'boss', R: 1.35, slots: { G: 6, E: 1 }, boss: 1, eliteC: BALANCE.bossGuardEliteC },
];

/** §9.1 槽位入场偏移与刷怪窗分布 */
function getSlotTiming(slot: MonsterSlotKey, windowSec: number): { t0: number; span: number } {
  switch (slot) {
    case 'G':
      return { t0: 0, span: windowSec };
    case 'Rn':
      return { t0: 1.5, span: Math.max(2, windowSec - 1.5) };
    case 'T':
      return { t0: 3.0, span: Math.max(2, windowSec - 3.0) };
    case 'Sh':
      return { t0: 4.0, span: 4.0 };
    case 'Rg':
      return { t0: 5.0, span: Math.max(2, windowSec - 5.0) };
    case 'Md':
      return { t0: 5.0, span: 3.0 };
    case 'Cav':
      return { t0: 6.0, span: 2.0 };
    case 'E':
      return { t0: 2.0, span: 3.0 };
    case 'FD':
      return { t0: 0, span: 12.0 };
    case 'Boss':
      return { t0: 3.0, span: 1.0 };
  }
}

export function getWaveSpawnWindow(kind: WaveKind): number {
  if (kind === 'release') return 12;
  if (kind === 'pressure') return 15;
  if (kind === 'boss') return 10;
  return 14;
}

/**
 * 为指定关卡动态生成波次组与波次元数据（含阶位替换数量折算 + 释放波溃兵血量系数反推）
 */
export function generateStageWavesV2(
  stageId: number,
  chapter: number,
): { waves: WaveSpawnGroup[][]; waveMetas: WaveMeta[] } {
  const plan = stageId <= 2 ? NEWBIE_10_WAVE_PLAN : STANDARD_20_WAVE_PLAN;
  const waves: WaveSpawnGroup[][] = [];
  const waveMetas: WaveMeta[] = [];

  for (let i = 0; i < plan.length; i++) {
    const spec = plan[i];
    const startSec = i * BALANCE.waveSec;
    const durSec = spec.kind === 'boss' ? BALANCE.bossWindowSec : BALANCE.waveSec;
    const endSec = startSec + durSec;
    const windowSec = getWaveSpawnWindow(spec.kind);
    const h = calcWaveHpScale(spec.w);

    const nFd = spec.slots.FD ?? 0;
    // 计算非溃兵槽位的基准成本总和（按 1 章基准成本）
    let escortB = 0;
    const slotOrder: MonsterSlotKey[] = ['G', 'Rn', 'Cav', 'T', 'Sh', 'Rg', 'Md', 'E'];
    for (const s of slotOrder) {
      const cnt = spec.slots[s] ?? 0;
      if (cnt <= 0) continue;
      const baseMonId = resolveChapterSlotMonsters(1, s)[0];
      const baseC = s === 'E' && spec.eliteC ? spec.eliteC : MONSTER_TEMPLATES[baseMonId].c;
      escortB += cnt * baseC;
    }

    const bud = calcWaveBudget({ start: startSec, end: endSec, R: spec.R, escort: escortB, nFd }, BALANCE.d0, h);
    const groups: WaveSpawnGroup[] = [];

    for (const s of slotOrder) {
      const baseCount = spec.slots[s] ?? 0;
      if (baseCount <= 0) continue;
      const baseMonId = resolveChapterSlotMonsters(1, s)[0];
      const baseC = s === 'E' && spec.eliteC ? spec.eliteC : MONSTER_TEMPLATES[baseMonId].c;
      const actualIds = resolveChapterSlotMonsters(chapter, s);
      const timing = getSlotTiming(s, windowSec);

      // §6.3 阶位替换时按实际 c 折算数量，保持血池守恒
      const slotShareB = baseCount * baseC;
      const perMonShareB = slotShareB / actualIds.length;

      actualIds.forEach((monId, idx) => {
        const mon = MONSTER_TEMPLATES[monId];
        const actualC = s === 'E' && spec.eliteC ? spec.eliteC : mon.c;
        const count = Math.max(1, Math.round(perMonShareB / Math.max(0.1, actualC)));
        const interval = count > 1 ? Number((timing.span / count).toFixed(3)) : 1.0;
        groups.push({
          kind: mon.legacyKind,
          monsterId: monId,
          count,
          interval: Math.max(0.12, interval),
          delay: timing.t0 + idx * 0.25,
          cOverride: s === 'E' && spec.eliteC ? spec.eliteC : undefined,
        });
      });
    }

    // 释放波溃兵（先定怪数，反推单只血量系数 f）
    if (nFd > 0) {
      const fdIds = resolveChapterSlotMonsters(chapter, 'FD');
      const fdId = fdIds[0];
      const mon = MONSTER_TEMPLATES[fdId];
      const timing = getSlotTiming('FD', windowSec);
      const interval = Math.max(0.12, Number((timing.span / nFd).toFixed(3)));
      groups.push({
        kind: mon.legacyKind,
        monsterId: fdId,
        count: nFd,
        interval,
        delay: timing.t0,
        cOverride: bud.f,
      });
    }

    // Boss 槽位
    if (spec.boss && spec.boss > 0) {
      const bossId = resolveChapterSlotMonsters(chapter, 'Boss')[0];
      const mon = MONSTER_TEMPLATES[bossId];
      const timing = getSlotTiming('Boss', windowSec);
      groups.push({
        kind: mon.legacyKind,
        monsterId: bossId,
        count: spec.boss,
        interval: 1.0,
        delay: timing.t0,
        cOverride: BALANCE.bossC,
      });
    }

    waves.push(groups);
    waveMetas.push({
      waveNo: spec.w,
      kind: spec.kind,
      durationSec: durSec,
      spawnWindowSec: windowSec,
      targetR: spec.R,
      targetB: Number(bud.B.toFixed(2)),
      fodderF: bud.f,
    });
  }

  return { waves, waveMetas };
}
