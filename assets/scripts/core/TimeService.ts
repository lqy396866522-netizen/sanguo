// ============================================================
// 统一时间校准、北京时间 UTC+8 跨天与防时间回退服务（纯 TS，零引擎依赖）
// ============================================================

const BEIJING_OFFSET_MS = 8 * 3600_000;
const DAY_MS = 86_400_000;
const ROLLBACK_TOLERANCE_MS = 60_000; // 容忍 60 秒以内系统 NTP 自动校时误差

export class TimeService {
  private static serverOffsetMs = 0;
  private static mockNowMs: number | null = null;

  /** 获取当前校准后的毫秒时间戳 */
  static now(): number {
    if (this.mockNowMs !== null) return this.mockNowMs;
    return Date.now() + this.serverOffsetMs;
  }

  /** 注入服务端校时偏移（P1 接入云函数后调用） */
  static setServerTime(serverNowMs: number): void {
    this.serverOffsetMs = serverNowMs - Date.now();
  }

  /** 仅供单元测试注入可控时间，传 null 恢复系统时钟 */
  static setMockNow(mockMs: number | null): void {
    this.mockNowMs = mockMs;
  }

  /** 获取北京时间（UTC+8）自然日序号，跨过 00:00:00 递增 1 */
  static getBeijingDayKey(tsMs: number = this.now()): number {
    return Math.floor((tsMs + BEIJING_OFFSET_MS) / DAY_MS);
  }

  /** 判断两个时间戳是否处于同一个北京时间自然日 */
  static isSameBeijingDay(tsA: number, tsB: number): boolean {
    return this.getBeijingDayKey(tsA) === this.getBeijingDayKey(tsB);
  }

  /** 检测是否发生异常时间回退（本地时钟早于上次活跃时间超过 60 秒） */
  static isTimeRollback(nowMs: number, lastActiveAt: number): boolean {
    if (!lastActiveAt || lastActiveAt <= 0) return false;
    return nowMs < lastActiveAt - ROLLBACK_TOLERANCE_MS;
  }

  /**
   * 计算安全的离线挂机时长（毫秒）：
   * 1) 若发生时间回退，直接熔断返回 0；
   * 2) 单次离线硬封顶默认 12 小时（可按爵位/研究上限传入 capHours）。
   */
  static getSafeOfflineMs(
    lastClaimAt: number,
    lastActiveAt: number,
    nowMs: number = this.now(),
    capHours: number = 12,
  ): number {
    if (this.isTimeRollback(nowMs, lastActiveAt)) return 0;
    const elapsed = Math.max(0, nowMs - lastClaimAt);
    const capMs = Math.max(0, capHours) * 3600_000;
    return Math.min(elapsed, capMs);
  }

  /**
   * 全局统一倒计时格式（V1 GEN-08）：
   * - ≥ 1 天：`x天x时`
   * - < 1 天：`HH:MM:SS`
   */
  static formatCountdown(remainMs: number): string {
    const totalSec = Math.max(0, Math.floor(remainMs / 1000));
    if (totalSec >= 86400) {
      const days = Math.floor(totalSec / 86400);
      const hours = Math.floor((totalSec % 86400) / 3600);
      return `${days}天${hours}时`;
    }
    const h = Math.floor(totalSec / 3600);
    const m = Math.floor((totalSec % 3600) / 60);
    const s = totalSec % 60;
    const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
    return `${pad(h)}:${pad(m)}:${pad(s)}`;
  }
}
