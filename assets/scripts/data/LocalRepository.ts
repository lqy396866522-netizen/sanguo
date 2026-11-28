import { TimeService } from '../core/TimeService.ts';
import type { PlayerSaveData } from '../core/types.ts';
import type { IRepository, LoadSaveResult } from './IRepository.ts';
import { migrateSave } from './SaveMigrator.ts';

export const SAVE_KEY_V2 = 'huaxia_myth_td_save_v2';
export const SAVE_BACKUP_KEY_V2 = 'huaxia_myth_td_save_backup_v2';
export const SAVE_KEY_V1 = 'huaxia_myth_td_save_v1';
export const SAVE_BACKUP_KEY_V1 = 'huaxia_myth_td_save_backup_v1';

export interface IKeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

interface WxMiniGameStorage {
  getStorageSync(key: string): string;
  setStorageSync(key: string, value: string): void;
  removeStorageSync(key: string): void;
}

function getWx(): WxMiniGameStorage | null {
  const g = globalThis as unknown as { wx?: WxMiniGameStorage };
  if (g.wx && typeof g.wx.getStorageSync === 'function') return g.wx;
  return null;
}

function createDefaultStorage(): IKeyValueStorage {
  const mem = new Map<string, string>();
  return {
    getItem(key: string): string | null {
      const wx = getWx();
      if (wx) return wx.getStorageSync(key) || null;
      if (typeof localStorage !== 'undefined') return localStorage.getItem(key);
      return mem.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      const wx = getWx();
      if (wx) {
        wx.setStorageSync(key, value);
      } else if (typeof localStorage !== 'undefined') {
        localStorage.setItem(key, value);
      } else {
        mem.set(key, value);
      }
    },
    removeItem(key: string): void {
      const wx = getWx();
      if (wx) {
        wx.removeStorageSync(key);
      } else if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(key);
      } else {
        mem.delete(key);
      }
    },
  };
}

export class LocalRepository implements IRepository {
  private storage: IKeyValueStorage;
  private memFallback: string | null = null;
  private debounceMs: number;
  private pendingTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingData: PlayerSaveData | null = null;
  private writeCountSinceBackup = 0;
  public lastWriteFailed = false;

  constructor(storage?: IKeyValueStorage, debounceMs: number = 500) {
    this.storage = storage ?? createDefaultStorage();
    this.debounceMs = debounceMs;
  }

  private safeGet(key: string): string | null {
    try {
      return this.storage.getItem(key);
    } catch {
      return null;
    }
  }

  private safeSet(key: string, value: string): boolean {
    try {
      this.storage.setItem(key, value);
      this.lastWriteFailed = false;
      return true;
    } catch {
      this.memFallback = value;
      this.lastWriteFailed = true;
      return false;
    }
  }

  private tryParseAndMigrate(raw: string, nowMs: number): { save: PlayerSaveData; migratedFrom: number | null } | null {
    try {
      const parsed: unknown = JSON.parse(raw);
      const { save, migratedFromVersion } = migrateSave(parsed, nowMs);
      return { save, migratedFrom: migratedFromVersion };
    } catch {
      return null;
    }
  }

  loadWithMeta(nowMs: number = TimeService.now()): LoadSaveResult {
    const rawV2 = this.safeGet(SAVE_KEY_V2);
    const rawBackupV2 = this.safeGet(SAVE_BACKUP_KEY_V2);

    // 1. 优先读取 v2 主档
    if (rawV2) {
      const ok = this.tryParseAndMigrate(rawV2, nowMs);
      if (ok) {
        return { data: ok.save, status: 'ok' };
      }
      // 主档损坏 -> 尝试从 v2 备份档恢复
      if (rawBackupV2) {
        const bakOk = this.tryParseAndMigrate(rawBackupV2, nowMs);
        if (bakOk) {
          this.flushNow(bakOk.save);
          return { data: bakOk.save, status: 'recovered_from_backup' };
        }
      }
      return { data: null, status: 'corrupted' };
    }

    // 2. 主档不存在但存在 v2 备份档
    if (rawBackupV2) {
      const bakOk = this.tryParseAndMigrate(rawBackupV2, nowMs);
      if (bakOk) {
        this.flushNow(bakOk.save);
        return { data: bakOk.save, status: 'recovered_from_backup' };
      }
    }

    // 3. 探测旧版 v1 存档并自动备份迁移
    const rawV1 = this.safeGet(SAVE_KEY_V1);
    if (rawV1) {
      const v1Ok = this.tryParseAndMigrate(rawV1, nowMs);
      if (v1Ok) {
        // 保留旧版只读备份，防止迁移回溯丢失
        this.safeSet(SAVE_BACKUP_KEY_V1, rawV1);
        this.flushNow(v1Ok.save);
        return {
          data: v1Ok.save,
          status: 'migrated_v1',
          migratedFromVersion: v1Ok.migratedFrom ?? 1,
        };
      }
      return { data: null, status: 'corrupted' };
    }

    // 4. 内存降级兜底
    if (this.memFallback) {
      const memOk = this.tryParseAndMigrate(this.memFallback, nowMs);
      if (memOk) return { data: memOk.save, status: 'ok' };
    }

    return { data: null, status: 'empty' };
  }

  load(): PlayerSaveData | null {
    return this.loadWithMeta().data;
  }

  /** 普通写盘：500ms 防抖合批写入，减少高频 IO */
  scheduleSave(data: PlayerSaveData): void {
    this.pendingData = data;
    if (this.pendingTimer !== null) {
      clearTimeout(this.pendingTimer);
    }
    this.pendingTimer = setTimeout(() => {
      this.pendingTimer = null;
      if (this.pendingData) {
        const target = this.pendingData;
        this.pendingData = null;
        this.writeInternal(target, false);
      }
    }, this.debounceMs);
  }

  /** 关键操作同步立即落盘并更新备份档 */
  flushNow(data?: PlayerSaveData): boolean {
    if (this.pendingTimer !== null) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    const target = data ?? this.pendingData;
    this.pendingData = null;
    if (!target) return true;
    return this.writeInternal(target, true);
  }

  /** 兼容 IRepository.save：直接同步写盘 */
  save(data: PlayerSaveData): void {
    this.flushNow(data);
  }

  private writeInternal(data: PlayerSaveData, forceBackup: boolean): boolean {
    const raw = JSON.stringify(data);
    const ok = this.safeSet(SAVE_KEY_V2, raw);
    this.writeCountSinceBackup += 1;
    if (ok && (forceBackup || this.writeCountSinceBackup >= 5)) {
      this.safeSet(SAVE_BACKUP_KEY_V2, raw);
      this.writeCountSinceBackup = 0;
    }
    return ok;
  }

  clear(): void {
    if (this.pendingTimer !== null) {
      clearTimeout(this.pendingTimer);
      this.pendingTimer = null;
    }
    this.pendingData = null;
    this.memFallback = null;
    try {
      this.storage.removeItem(SAVE_KEY_V2);
      this.storage.removeItem(SAVE_BACKUP_KEY_V2);
      this.storage.removeItem(SAVE_KEY_V1);
    } catch {
      // ignore
    }
  }
}
