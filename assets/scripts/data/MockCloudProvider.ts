import { compareRankEntries, RANK_TOP_LIMIT } from '../core/meta/RankSystem.ts';
import type {
  CloudPushResult,
  CloudSaveEnvelope,
  ICloudSaveProvider,
  IRankProvider,
  RankBoardId,
  RankEntry,
  RankSubmitInput,
} from '../core/types.ts';

/**
 * 内存版云提供者：用于 Node 单测与本地调试（GM 面板）。
 * 同时实现云存档与排行榜接口，可模拟「不可用」「下次请求失败」等弱网场景。
 */
export class MockCloudProvider implements ICloudSaveProvider, IRankProvider {
  available = true;
  /** 为 true 时下一次任意请求抛出网络错误（随后自动恢复） */
  failNext = false;

  private saves = new Map<string, CloudSaveEnvelope>();
  /** board → weekKey → uid → entry */
  private boards = new Map<string, Map<string, RankEntry>>();

  isAvailable(): boolean {
    return this.available;
  }

  private maybeFail(): void {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('mock_network_error');
    }
  }

  async pull(uid: string): Promise<CloudSaveEnvelope | null> {
    this.maybeFail();
    const e = this.saves.get(uid);
    return e ? (JSON.parse(JSON.stringify(e)) as CloudSaveEnvelope) : null;
  }

  async push(
    uid: string,
    envelope: Omit<CloudSaveEnvelope, 'revision'>,
    expectedRevision: number,
  ): Promise<CloudPushResult> {
    this.maybeFail();
    if (!this.available) return { ok: false, reason: 'unavailable' };
    const cur = this.saves.get(uid);
    const curRev = cur?.revision ?? 0;
    if (curRev !== expectedRevision) {
      return { ok: false, reason: 'conflict', remote: JSON.parse(JSON.stringify(cur)) as CloudSaveEnvelope };
    }
    const next: CloudSaveEnvelope = JSON.parse(JSON.stringify({ ...envelope, revision: curRev + 1 }));
    this.saves.set(uid, next);
    return { ok: true, revision: next.revision };
  }

  /** 测试辅助：直接写入云端存档（模拟另一台设备上传） */
  seedCloudSave(uid: string, envelope: CloudSaveEnvelope): void {
    this.saves.set(uid, JSON.parse(JSON.stringify(envelope)));
  }

  private boardMap(board: RankBoardId, weekKey: number): Map<string, RankEntry> {
    const key = `${board}:${weekKey}`;
    let m = this.boards.get(key);
    if (!m) {
      m = new Map();
      this.boards.set(key, m);
    }
    return m;
  }

  async submitScore(board: RankBoardId, input: RankSubmitInput): Promise<boolean> {
    this.maybeFail();
    if (!this.available) return false;
    const m = this.boardMap(board, input.weekKey);
    const prev = m.get(input.uid);
    // 同分保留首次达成时间，保证「先达成者靠前」
    const at = prev && prev.score === input.score ? prev.at : input.at;
    m.set(input.uid, { uid: input.uid, name: input.name, score: input.score, at });
    return true;
  }

  async fetchTop(board: RankBoardId, weekKey: number, limit: number): Promise<RankEntry[]> {
    this.maybeFail();
    return [...this.boardMap(board, weekKey).values()]
      .sort(compareRankEntries)
      .slice(0, Math.min(limit, RANK_TOP_LIMIT))
      .map((e) => ({ ...e }));
  }

  async fetchMy(board: RankBoardId, uid: string, weekKey: number): Promise<{ rank: number; score: number } | null> {
    this.maybeFail();
    const sorted = [...this.boardMap(board, weekKey).values()].sort(compareRankEntries);
    const idx = sorted.findIndex((e) => e.uid === uid);
    return idx < 0 ? null : { rank: idx + 1, score: sorted[idx].score };
  }
}
