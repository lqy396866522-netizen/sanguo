import type { PlayerSaveData } from '../core/types.ts';

/**
 * 玩家存档仓储接口（当前默认 LocalRepository，第三阶段可无缝切换为 HttpRepository）
 */
export interface IRepository {
  load(): PlayerSaveData | null;
  save(data: PlayerSaveData): void;
  clear(): void;
}
