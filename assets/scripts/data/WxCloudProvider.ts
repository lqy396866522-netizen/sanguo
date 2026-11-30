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
 * 微信云开发配置（⚠️ 上线前待办：在云开发控制台创建环境与两个云函数后填写）。
 * envId 为空时 isAvailable() 恒为 false，游戏自动降级为「云服务暂未开放」。
 *
 * ⚠️ 安全要求：云函数 `rank` 必须以云端存档重算战力/主线进度后写榜，
 * 不得信任客户端上报的 score；`cloudSave` 必须校验 openid 与 expectedRevision 乐观锁。
 */
export const WX_CLOUD_CONFIG = {
  envId: '',
  saveFunction: 'cloudSave',
  rankFunction: 'rank',
};

interface WxCloudApi {
  callFunction(opts: { name: string; data: unknown }): Promise<{ result?: unknown }>;
}

function getWxCloud(): WxCloudApi | null {
  const g = globalThis as unknown as { wx?: { cloud?: WxCloudApi } };
  return g.wx?.cloud && typeof g.wx.cloud.callFunction === 'function' ? g.wx.cloud : null;
}

/** wx.cloud 适配器骨架：把云存档/排行榜接口映射为云函数调用 */
export class WxCloudProvider implements ICloudSaveProvider, IRankProvider {
  isAvailable(): boolean {
    return Boolean(WX_CLOUD_CONFIG.envId) && getWxCloud() !== null;
  }

  private async call<T>(name: string, data: unknown): Promise<T> {
    const cloud = getWxCloud();
    if (!cloud || !WX_CLOUD_CONFIG.envId) throw new Error('wx_cloud_unavailable');
    const res = await cloud.callFunction({ name, data });
    return res.result as T;
  }

  async pull(uid: string): Promise<CloudSaveEnvelope | null> {
    const r = await this.call<{ envelope: CloudSaveEnvelope | null }>(WX_CLOUD_CONFIG.saveFunction, {
      action: 'pull',
      uid,
    });
    return r?.envelope ?? null;
  }

  async push(
    uid: string,
    envelope: Omit<CloudSaveEnvelope, 'revision'>,
    expectedRevision: number,
  ): Promise<CloudPushResult> {
    if (!this.isAvailable()) return { ok: false, reason: 'unavailable' };
    return this.call<CloudPushResult>(WX_CLOUD_CONFIG.saveFunction, {
      action: 'push',
      uid,
      envelope,
      expectedRevision,
    });
  }

  async submitScore(board: RankBoardId, input: RankSubmitInput): Promise<boolean> {
    const r = await this.call<{ ok: boolean }>(WX_CLOUD_CONFIG.rankFunction, { action: 'submit', board, input });
    return Boolean(r?.ok);
  }

  async fetchTop(board: RankBoardId, weekKey: number, limit: number): Promise<RankEntry[]> {
    const r = await this.call<{ entries: RankEntry[] }>(WX_CLOUD_CONFIG.rankFunction, {
      action: 'top',
      board,
      weekKey,
      limit,
    });
    return r?.entries ?? [];
  }

  async fetchMy(board: RankBoardId, uid: string, weekKey: number): Promise<{ rank: number; score: number } | null> {
    const r = await this.call<{ my: { rank: number; score: number } | null }>(WX_CLOUD_CONFIG.rankFunction, {
      action: 'my',
      board,
      uid,
      weekKey,
    });
    return r?.my ?? null;
  }
}
