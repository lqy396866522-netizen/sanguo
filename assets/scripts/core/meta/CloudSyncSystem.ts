import type {
  CloudMetaSaveData,
  CloudSaveEnvelope,
  CloudSaveSummary,
  PlayerSaveData,
} from '../types.ts';

export type SyncDecision = 'noop' | 'push' | 'pull' | 'conflict';

/** 参与变更哈希时需要忽略的易变/元信息字段 */
const HASH_IGNORED_KEYS = new Set(['cloud', 'lastActiveAt', 'lastLoginAt', 'updatedAt']);

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((v) => stableStringify(v)).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

/** 存档稳定哈希（djb2，排除 cloud / lastActiveAt / lastLoginAt / updatedAt），用于判断本地是否有未同步改动 */
export function calcSaveHash(save: PlayerSaveData): string {
  const top = save as unknown as Record<string, unknown>;
  const filtered: Record<string, unknown> = {};
  for (const k of Object.keys(top)) {
    if (!HASH_IGNORED_KEYS.has(k)) filtered[k] = top[k];
  }
  const str = stableStringify(filtered);
  let h = 5381;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) + h + str.charCodeAt(i)) | 0;
  }
  return `${(h >>> 0).toString(16)}_${str.length}`;
}

export function createDeviceId(nowMs: number, rnd: number = Math.random()): string {
  return `dev_${nowMs.toString(36)}_${Math.floor(rnd * 0xffffff).toString(36)}`;
}

export function createInitialCloudMeta(nowMs: number): CloudMetaSaveData {
  return {
    deviceId: createDeviceId(nowMs),
    syncedRevision: 0,
    syncedHash: '',
    lastSyncAt: 0,
    pendingPush: false,
    lastSubmit: {},
    settledWeek: {},
  };
}

export function ensureCloudMeta(save: PlayerSaveData, nowMs: number): CloudMetaSaveData {
  if (!save.cloud) save.cloud = createInitialCloudMeta(nowMs);
  const c = save.cloud;
  if (!c.deviceId) c.deviceId = createDeviceId(nowMs);
  if (!c.lastSubmit) c.lastSubmit = {};
  if (!c.settledWeek) c.settledWeek = {};
  return c;
}

/** 「未推进的新档」：无通关且无抽卡记录，换设备/重装后可安全采用云档 */
export function isFreshSave(save: PlayerSaveData): boolean {
  const noStage = (save.maxClearedStage ?? 0) <= 0 && (save.stage?.highestCleared ?? 0) <= 0;
  const gachaPulls = Object.values(save.gacha?.pools ?? {}).reduce((acc, p) => acc + (p.pulls ?? 0), 0);
  return noStage && gachaPulls <= 0;
}

export function buildSaveSummary(save: PlayerSaveData, power: number, savedAt: number): CloudSaveSummary {
  return {
    power: Math.max(0, Math.floor(power)),
    maxClearedStage: Math.max(0, Math.floor(save.maxClearedStage ?? 0)),
    name: save.profile?.name ?? '无名主公',
    savedAt,
  };
}

/** 去掉 cloud 元信息的深拷贝，作为云端存档正文 */
export function cloneSaveForCloud(save: PlayerSaveData): PlayerSaveData {
  const copy = JSON.parse(JSON.stringify(save)) as PlayerSaveData;
  delete copy.cloud;
  return copy;
}

/**
 * 同步决议（只用云端 revision 与本地变更哈希，不依赖设备时间）：
 * - 云端无档 → 上传
 * - 从未同步过：本地为新档 → 采用云档；否则冲突交由玩家决议
 * - 云端版本未变：本地有改动或有待重试 → 上传；否则无需操作
 * - 云端版本更新：本地无改动 → 拉取；有改动 → 冲突
 * - 云端版本回退（云端被重置）→ 冲突
 */
export function decideSync(
  save: PlayerSaveData,
  remote: CloudSaveEnvelope | null,
  localHash: string,
): SyncDecision {
  const meta = save.cloud;
  const syncedRev = meta?.syncedRevision ?? 0;
  if (!remote) return 'push';
  if (syncedRev <= 0) return isFreshSave(save) ? 'pull' : 'conflict';

  const dirty = localHash !== (meta?.syncedHash ?? '');
  if (remote.revision === syncedRev) return dirty || meta?.pendingPush ? 'push' : 'noop';
  if (remote.revision > syncedRev) return dirty ? 'conflict' : 'pull';
  return 'conflict';
}
