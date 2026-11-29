/**
 * 运行时白屏诊断日志工具（纯 TS，零引擎依赖）
 * - 追踪最近 15 条玩家操作轨迹（Tab 切换、弹窗、战斗入口等）
 * - 捕获异常堆栈、WebGL 上下文丢失与 JS 堆内存快照（若环境支持）
 * - 持久化至 localStorage['sg_last_crash_log']，白屏刷新后仍可回溯原因
 */

export const CRASH_LOG_STORAGE_KEY = 'sg_last_crash_log';
const MAX_TRAIL_LEN = 15;
const MAX_ERRORS_LEN = 10;

export interface DiagnosticErrorEntry {
  ts: string;
  kind: 'error' | 'rejection' | 'webgl_lost' | 'view_catch';
  message: string;
  stack?: string;
  memoryMb?: string;
  trail: string[];
}

interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, val: string) => void;
  removeItem: (key: string) => void;
}

function getStorage(): StorageLike | null {
  try {
    const g = globalThis as unknown as { localStorage?: StorageLike };
    return g.localStorage ?? null;
  } catch {
    return null;
  }
}

function getMemoryUsageMb(): string | undefined {
  try {
    const g = globalThis as unknown as {
      performance?: { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } };
    };
    const mem = g.performance?.memory;
    if (!mem) return undefined;
    const used = (mem.usedJSHeapSize / (1024 * 1024)).toFixed(1);
    const limit = (mem.jsHeapSizeLimit / (1024 * 1024)).toFixed(0);
    return `${used}MB / ${limit}MB`;
  } catch {
    return undefined;
  }
}

export class RuntimeDiagnostics {
  private static trail: string[] = [];
  private static errors: DiagnosticErrorEntry[] = [];

  static recordTrail(action: string): void {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const ss = String(now.getSeconds()).padStart(2, '0');
    this.trail.push(`[${hh}:${mm}:${ss}] ${action}`);
    if (this.trail.length > MAX_TRAIL_LEN) {
      this.trail.shift();
    }
  }

  static getTrail(): string[] {
    return [...this.trail];
  }

  static recordError(
    kind: DiagnosticErrorEntry['kind'],
    message: string,
    stack?: string,
  ): DiagnosticErrorEntry {
    const entry: DiagnosticErrorEntry = {
      ts: new Date().toISOString(),
      kind,
      message: String(message || '未知错误'),
      stack: stack ? String(stack).slice(0, 800) : undefined,
      memoryMb: getMemoryUsageMb(),
      trail: [...this.trail],
    };
    this.errors.push(entry);
    if (this.errors.length > MAX_ERRORS_LEN) {
      this.errors.shift();
    }
    try {
      getStorage()?.setItem(CRASH_LOG_STORAGE_KEY, JSON.stringify(this.errors));
    } catch {
      /* 存储满时忽略 */
    }
    return entry;
  }

  static readSavedErrors(): DiagnosticErrorEntry[] {
    try {
      const raw = getStorage()?.getItem(CRASH_LOG_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  static clearSavedErrors(): void {
    this.errors = [];
    try {
      getStorage()?.removeItem(CRASH_LOG_STORAGE_KEY);
    } catch {
      /* ignore */
    }
  }
}
