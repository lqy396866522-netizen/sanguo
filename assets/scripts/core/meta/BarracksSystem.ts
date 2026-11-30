import {
  getCarryCap,
  getTroopStockCap,
  TROOP_CONFIGS,
  TROOP_MAP,
  TROOP_RETURN_RATIO,
  TROOP_SHIELD_CAP_PCT,
  type TroopConfig,
} from '../configs/BarracksConfigs.ts';
import type { ResourceManager } from '../ResourceManager.ts';
import type { BarracksSaveData, PlayerSaveData, TroopId } from '../types.ts';

export interface TroopView {
  config: TroopConfig;
  unlocked: boolean;
  stock: number;
  stockCap: number;
  carry: number;
}

export interface BarracksSummary {
  barracksLv: number;
  stockCap: number;
  carryCap: number;
  carryTotal: number;
  /** 预估开局护盾（已应用 30% 封顶） */
  shieldPct: number;
  shieldCapped: boolean;
  troops: TroopView[];
}

export interface BarracksActionResult {
  ok: boolean;
  message: string;
  count?: number;
  shortage?: { resourceId: string; currentAmount: number; requiredAmount: number };
}

export function ensureBarracksSave(save: PlayerSaveData): BarracksSaveData {
  if (!save.barracks) save.barracks = { stock: {}, carry: {}, inBattle: {} };
  const b = save.barracks;
  if (!b.stock) b.stock = {};
  if (!b.carry) b.carry = {};
  if (!b.inBattle) b.inBattle = {};
  return b;
}

export function getBarracksLevel(save: PlayerSaveData): number {
  return Math.max(1, Math.floor(save.town?.levels?.barracks ?? 1));
}

function n(v: number | undefined): number {
  return Math.max(0, Math.floor(Number.isFinite(v as number) ? (v as number) : 0));
}

function isUnlocked(cfg: TroopConfig, lv: number): boolean {
  return lv >= cfg.unlockLv;
}

/** 计算一组兵的开局护盾比例（已封顶） */
export function calcShieldPct(troops: Partial<Record<TroopId, number>>): { pct: number; capped: boolean } {
  let raw = 0;
  for (const cfg of TROOP_CONFIGS) raw += n(troops[cfg.id]) * cfg.shieldPct;
  const pct = Math.min(TROOP_SHIELD_CAP_PCT, raw);
  return { pct: Number(pct.toFixed(4)), capped: raw > TROOP_SHIELD_CAP_PCT };
}

/** 把携带方案规整到「已解锁、不超库存、不超携带上限」的范围内（不修改存档） */
function normalizedCarry(save: PlayerSaveData): Partial<Record<TroopId, number>> {
  const b = ensureBarracksSave(save);
  const lv = getBarracksLevel(save);
  let left = getCarryCap(lv);
  const out: Partial<Record<TroopId, number>> = {};
  for (const cfg of TROOP_CONFIGS) {
    if (!isUnlocked(cfg, lv)) continue;
    const take = Math.min(n(b.carry[cfg.id]), n(b.stock[cfg.id]), left);
    if (take > 0) {
      out[cfg.id] = take;
      left -= take;
    }
  }
  return out;
}

export function buildBarracksSummary(save: PlayerSaveData): BarracksSummary {
  const b = ensureBarracksSave(save);
  const lv = getBarracksLevel(save);
  const carry = normalizedCarry(save);
  const shield = calcShieldPct(carry);
  const troops: TroopView[] = TROOP_CONFIGS.map((cfg) => ({
    config: cfg,
    unlocked: isUnlocked(cfg, lv),
    stock: n(b.stock[cfg.id]),
    stockCap: getTroopStockCap(lv),
    carry: n(carry[cfg.id]),
  }));
  return {
    barracksLv: lv,
    stockCap: getTroopStockCap(lv),
    carryCap: getCarryCap(lv),
    carryTotal: troops.reduce((s, t) => s + t.carry, 0),
    shieldPct: shield.pct,
    shieldCapped: shield.capped,
    troops,
  };
}

/** 造兵：原子扣费，库存封顶；quantity 超出库存余量时自动只造余量 */
export function trainTroops(
  save: PlayerSaveData,
  resources: ResourceManager,
  id: TroopId,
  quantity: number,
): BarracksActionResult {
  const cfg = TROOP_MAP[id];
  if (!cfg) return { ok: false, message: '兵种不存在' };
  const lv = getBarracksLevel(save);
  if (!isUnlocked(cfg, lv)) return { ok: false, message: `兵营 Lv.${cfg.unlockLv} 解锁` };

  const b = ensureBarracksSave(save);
  const room = getTroopStockCap(lv) - n(b.stock[id]);
  if (room <= 0) return { ok: false, message: '库存已满' };
  const count = Math.min(Math.max(1, Math.floor(quantity)), room);

  const costs: Record<string, number> = {};
  if (cfg.cost.coin > 0) costs.coin = cfg.cost.coin * count;
  if (cfg.cost.food > 0) costs.food = cfg.cost.food * count;
  if (cfg.cost.iron > 0) costs.iron = cfg.cost.iron * count;
  const res = resources.spend(costs, `barracks_train_${id}`);
  if (!res.ok) {
    return {
      ok: false,
      message: '资源不足',
      shortage: {
        resourceId: res.missingId ?? 'coin',
        currentAmount: res.currentAmount ?? 0,
        requiredAmount: res.requiredAmount ?? 0,
      },
    };
  }
  b.stock[id] = n(b.stock[id]) + count;
  return { ok: true, message: `造兵成功：${cfg.name} ×${count}`, count };
}

/** 设置某兵种携带数（受解锁、库存、总携带上限约束，超出时报错不修改） */
export function setCarry(save: PlayerSaveData, id: TroopId, qty: number): BarracksActionResult {
  const cfg = TROOP_MAP[id];
  if (!cfg) return { ok: false, message: '兵种不存在' };
  const lv = getBarracksLevel(save);
  if (!isUnlocked(cfg, lv)) return { ok: false, message: `兵营 Lv.${cfg.unlockLv} 解锁` };
  const b = ensureBarracksSave(save);
  const want = Math.max(0, Math.floor(qty));
  if (want > n(b.stock[id])) return { ok: false, message: '库存不足' };

  let others = 0;
  for (const c of TROOP_CONFIGS) if (c.id !== id) others += n(normalizedCarry(save)[c.id]);
  if (others + want > getCarryCap(lv)) return { ok: false, message: '已达携带上限' };
  b.carry[id] = want;
  return { ok: true, message: '已设置携带' };
}

/** 一键携带最优：按护盾值从高到低依次填满携带上限 */
export function autoCarryBest(save: PlayerSaveData): BarracksActionResult {
  const b = ensureBarracksSave(save);
  const lv = getBarracksLevel(save);
  let left = getCarryCap(lv);
  const next: Partial<Record<TroopId, number>> = {};
  const ordered = [...TROOP_CONFIGS].sort((a, c) => c.shieldPct - a.shieldPct);
  for (const cfg of ordered) {
    if (!isUnlocked(cfg, lv)) continue;
    const take = Math.min(n(b.stock[cfg.id]), left);
    if (take > 0) {
      next[cfg.id] = take;
      left -= take;
    }
  }
  b.carry = next;
  return { ok: true, message: '已按最优方案携带' };
}

export function clearCarry(save: PlayerSaveData): BarracksActionResult {
  ensureBarracksSave(save).carry = {};
  return { ok: true, message: '已清空携带' };
}

/** 战斗开局：清理残留（视为损失）→ 扣除携带的兵并写入 inBattle → 返回护盾比例 */
export function consumeForBattle(save: PlayerSaveData): {
  shieldPct: number;
  troopCount: number;
  consumed: Partial<Record<TroopId, number>>;
} {
  const b = ensureBarracksSave(save);
  b.inBattle = {};
  const carry = normalizedCarry(save);
  let total = 0;
  for (const cfg of TROOP_CONFIGS) {
    const q = n(carry[cfg.id]);
    if (q <= 0) continue;
    b.stock[cfg.id] = Math.max(0, n(b.stock[cfg.id]) - q);
    total += q;
  }
  b.inBattle = total > 0 ? { ...carry } : {};
  const shield = calcShieldPct(carry);
  return { shieldPct: shield.pct, troopCount: total, consumed: total > 0 ? { ...carry } : {} };
}

/** 战斗结算：胜利返还 floor(50%)（不超库存上限），失败全损；两种情况都清空 inBattle，杜绝重复返还 */
export function settleTroopsAfterBattle(save: PlayerSaveData, victory: boolean): number {
  const b = ensureBarracksSave(save);
  let returned = 0;
  if (victory) {
    const cap = getTroopStockCap(getBarracksLevel(save));
    for (const cfg of TROOP_CONFIGS) {
      const back = Math.floor(n(b.inBattle[cfg.id]) * TROOP_RETURN_RATIO);
      if (back <= 0) continue;
      const room = Math.max(0, cap - n(b.stock[cfg.id]));
      const add = Math.min(back, room);
      b.stock[cfg.id] = n(b.stock[cfg.id]) + add;
      returned += add;
    }
  }
  b.inBattle = {};
  return returned;
}

/** 启动时清理上次中途退出/杀进程留下的 inBattle（视为已损失） */
export function clearStaleInBattle(save: PlayerSaveData): boolean {
  if (!save.barracks) return false;
  const had = Object.values(save.barracks.inBattle ?? {}).some((v) => (v ?? 0) > 0);
  if (had) save.barracks.inBattle = {};
  return had;
}
