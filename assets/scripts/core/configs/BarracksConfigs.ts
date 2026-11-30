import type { TroopId } from '../types.ts';

export interface TroopConfig {
  id: TroopId;
  name: string;
  /** 解锁所需兵营建筑等级 */
  unlockLv: number;
  /** 每个守城兵的造兵消耗 */
  cost: { coin: number; food: number; iron: number };
  /** 每个守城兵转化的护盾占城墙最大血量比例 */
  shieldPct: number;
  colorHex: string;
}

export const TROOP_CONFIGS: TroopConfig[] = [
  { id: 'shield', name: '刀盾兵', unlockLv: 1, cost: { coin: 200, food: 100, iron: 0 }, shieldPct: 0.008, colorHex: '#94A3B8' },
  { id: 'archer', name: '弓弩兵', unlockLv: 3, cost: { coin: 400, food: 0, iron: 20 }, shieldPct: 0.015, colorHex: '#34D399' },
  { id: 'heavy', name: '重甲兵', unlockLv: 6, cost: { coin: 800, food: 0, iron: 60 }, shieldPct: 0.03, colorHex: '#F59E0B' },
];

export const TROOP_MAP: Record<TroopId, TroopConfig> = Object.fromEntries(
  TROOP_CONFIGS.map((t) => [t.id, t]),
) as Record<TroopId, TroopConfig>;

/** 开局护盾总量封顶（占城墙最大血量） */
export const TROOP_SHIELD_CAP_PCT = 0.3;
/** 胜利返还比例（向下取整） */
export const TROOP_RETURN_RATIO = 0.5;

/** 每种守城兵的库存上限 */
export function getTroopStockCap(barracksLv: number): number {
  return 20 + 5 * Math.max(1, Math.floor(barracksLv));
}

/** 单局可携带的守城兵总数上限 */
export function getCarryCap(barracksLv: number): number {
  return 10 + 2 * Math.max(1, Math.floor(barracksLv));
}
