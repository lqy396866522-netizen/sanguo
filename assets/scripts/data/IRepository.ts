import type { PlayerSaveData } from '../core/types.ts';

export interface LoadSaveResult {
  data: PlayerSaveData | null;
  status: 'ok' | 'empty' | 'recovered_from_backup' | 'migrated_v1' | 'corrupted';
  migratedFromVersion?: number;
}

/**
 * 玩家存档仓储接口（当前默认 LocalRepository，P1 可无缝切换为云开发仓储）
 */
export interface IRepository {
  load(): PlayerSaveData | null;
  save(data: PlayerSaveData): void;
  clear(): void;

  /** 扩展能力：带元信息的读档（自动探测 v1 迁移、主档损坏回滚备份） */
  loadWithMeta?(nowMs?: number): LoadSaveResult;
  /** 扩展能力：500ms 防抖写盘 */
  scheduleSave?(data: PlayerSaveData): void;
  /** 扩展能力：同步立即写盘并同步备份（抽卡/升星/结算/切后台专用） */
  flushNow?(data?: PlayerSaveData): boolean;
}
