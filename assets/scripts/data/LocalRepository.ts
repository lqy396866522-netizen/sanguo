import type { PlayerSaveData } from '../core/types.ts';
import type { IRepository } from './IRepository.ts';

const STORAGE_KEY = 'huaxia_myth_td_save_v1';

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

export class LocalRepository implements IRepository {
  private memFallback: string | null = null;

  load(): PlayerSaveData | null {
    try {
      const wx = getWx();
      let raw: string | null = null;
      if (wx) {
        raw = wx.getStorageSync(STORAGE_KEY) || null;
      } else if (typeof localStorage !== 'undefined') {
        raw = localStorage.getItem(STORAGE_KEY);
      } else {
        raw = this.memFallback;
      }
      if (!raw) return null;
      return JSON.parse(raw) as PlayerSaveData;
    } catch {
      return null;
    }
  }

  save(data: PlayerSaveData): void {
    try {
      const raw = JSON.stringify(data);
      const wx = getWx();
      if (wx) {
        wx.setStorageSync(STORAGE_KEY, raw);
      } else if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, raw);
      } else {
        this.memFallback = raw;
      }
    } catch {
      // 忽略极端隐私模式存储异常
    }
  }

  clear(): void {
    try {
      const wx = getWx();
      if (wx) {
        wx.removeStorageSync(STORAGE_KEY);
      } else if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        this.memFallback = null;
      }
    } catch {
      // ignore
    }
  }
}
