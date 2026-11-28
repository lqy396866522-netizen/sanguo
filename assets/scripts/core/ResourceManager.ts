import type { PlayerSaveData } from './types.ts';

export type ResourceChangeListener = (changedIds: string[], source: string) => void;

export interface AffordCheckResult {
  ok: boolean;
  missingId?: string;
  missingAmount?: number;
  currentAmount?: number;
  requiredAmount?: number;
}

/**
 * 全局统一数字格式化（V1 3.3 口径）：
 * - < 10000：原样显示整数，如 `6956`
 * - 10000 ~ 99,999,999：`x.xx万`（去尾部多余 0），如 `1万`、`23.65万`
 * - ≥ 1 亿：`x.xx亿`（去尾部多余 0），如 `1亿`、`8.84亿`
 */
export function formatNum(val: number): string {
  if (!Number.isFinite(val)) return '0';
  const sign = val < 0 ? '-' : '';
  const abs = Math.floor(Math.abs(val));
  if (abs < 10000) return `${sign}${abs}`;
  if (abs < 100_000_000) {
    // 向下截断保留最多 2 位小数，防止 99999999 进位成 10000万 或货币虚高误导
    const truncated = Math.floor(abs / 100) / 100;
    const str = truncated.toFixed(2).replace(/\.?0+$/, '');
    return `${sign}${str}万`;
  }
  const truncated = Math.floor(abs / 1_000_000) / 100;
  const str = truncated.toFixed(2).replace(/\.?0+$/, '');
  return `${sign}${str}亿`;
}

/** 判断某资源 ID 是否存放在 save.souls 字典中 */
export function isSoulResourceId(id: string): boolean {
  return id.startsWith('soul_') || id.startsWith('faction_soul_');
}

/**
 * 统一货币与养成资源原子管理器（纯 TS，零引擎依赖）
 * - 统一收口 14 种 V1 资源读写
 * - 渐进过渡期自动同步旧顶层镜像字段（gold/gem/expPill/stone/heroes[id].shards）
 * - 所有扣费严格原子性：任一项不足则全部不扣
 */
export class ResourceManager {
  private getSave: () => PlayerSaveData;
  private onMutated: (immediateSave: boolean) => void;
  private listeners = new Set<ResourceChangeListener>();

  constructor(getSave: () => PlayerSaveData, onMutated: (immediateSave: boolean) => void) {
    this.getSave = getSave;
    this.onMutated = onMutated;
  }

  onChange(cb: ResourceChangeListener): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  private emit(changedIds: string[], source: string): void {
    if (changedIds.length === 0) return;
    this.listeners.forEach((fn) => fn(changedIds, source));
  }

  get(id: string): number {
    const save = this.getSave();
    if (isSoulResourceId(id)) {
      return Math.max(0, Math.floor(save.souls?.[id] ?? 0));
    }
    if (id === 'coin') return Math.max(0, Math.floor(save.resources?.coin ?? save.gold ?? 0));
    if (id === 'gem') return Math.max(0, Math.floor(save.resources?.gem ?? save.gem ?? 0));
    if (id === 'food') return Math.max(0, Math.floor(save.resources?.food ?? save.expPill ?? 0));
    if (id === 'tier_token') return Math.max(0, Math.floor(save.resources?.tier_token ?? save.stone ?? 0));
    return Math.max(0, Math.floor(save.resources?.[id] ?? 0));
  }

  private setRaw(id: string, value: number): void {
    const save = this.getSave();
    const clamped = Math.max(0, Math.floor(value));
    if (isSoulResourceId(id)) {
      if (!save.souls) save.souls = {};
      save.souls[id] = clamped;
      if (id.startsWith('soul_')) {
        const heroId = id.slice(5);
        if (save.heroes[heroId]) save.heroes[heroId].shards = clamped;
      }
      return;
    }

    if (!save.resources) save.resources = {};
    save.resources[id] = clamped;

    // 渐进双写同步旧顶层镜像字段
    if (id === 'coin') save.gold = clamped;
    else if (id === 'gem') save.gem = clamped;
    else if (id === 'food') save.expPill = clamped;
    else if (id === 'tier_token') save.stone = clamped;
  }

  /** 校验是否足够支付一组消耗（纯只读） */
  canAfford(costs: Record<string, number>): AffordCheckResult {
    for (const [id, rawAmount] of Object.entries(costs)) {
      if (!Number.isFinite(rawAmount) || rawAmount < 0) {
        return { ok: false, missingId: id, missingAmount: 0 };
      }
      const need = Math.floor(rawAmount);
      if (need === 0) continue;
      const have = this.get(id);
      if (have < need) {
        return {
          ok: false,
          missingId: id,
          missingAmount: need - have,
          currentAmount: have,
          requiredAmount: need,
        };
      }
    }
    return { ok: true };
  }

  /** 原子发放一组资源 */
  add(deltas: Record<string, number>, source: string, immediateSave = false): boolean {
    const entries = Object.entries(deltas);
    for (const [, raw] of entries) {
      if (!Number.isFinite(raw) || raw < 0) return false;
    }

    const changed: string[] = [];
    for (const [id, raw] of entries) {
      const amt = Math.floor(raw);
      if (amt <= 0) continue;
      this.setRaw(id, this.get(id) + amt);
      changed.push(id);
    }

    if (changed.length > 0) {
      this.onMutated(immediateSave);
      this.emit(changed, source);
    }
    return true;
  }

  /** 原子扣减一组资源：任一项不足则全部不扣，返回详细缺失信息 */
  spend(costs: Record<string, number>, source: string, immediateSave = false): AffordCheckResult {
    const check = this.canAfford(costs);
    if (!check.ok) return check;

    const changed: string[] = [];
    for (const [id, raw] of Object.entries(costs)) {
      const amt = Math.floor(raw);
      if (amt <= 0) continue;
      this.setRaw(id, this.get(id) - amt);
      changed.push(id);
    }

    if (changed.length > 0) {
      this.onMutated(immediateSave);
      this.emit(changed, source);
    }
    return { ok: true };
  }
}
