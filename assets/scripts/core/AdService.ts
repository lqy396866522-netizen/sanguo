/**
 * 统一激励视频广告与分享适配器（纯 TS，零 Cocos 依赖）
 * - 微信小游戏环境自动调用 wx.createRewardedVideoAd / wx.shareAppMessage
 * - 本地浏览器预览默认模拟广告播放完成（可通过 setMockAdBehavior 切换测试失败/中途退出）
 * - 铁律：广告加载失败或中途关闭，严禁发放奖励、严禁扣除每日次数
 */

export type AdSceneKey =
  | 'battle_revive'
  | 'battle_double'
  | 'daily_share'
  | 'idle_fast'
  | 'perk_refresh'
  | 'perk_take_all'
  | 'shop_ad_gem';

export const AD_DAILY_LIMITS: Record<AdSceneKey, number> = {
  battle_revive: 999, // 复活按每局限 1 次控制，不设每日硬上限
  battle_double: 5,
  daily_share: 1,
  idle_fast: 3,
  perk_refresh: 999,  // 词条刷新按每局限 2 次广告控制
  perk_take_all: 999, // 词条全都要按每局限 1 次控制
  shop_ad_gem: 3, // M4-4.7 商城看广告领元宝
};

export interface AdResult {
  completed: boolean;
  reason?: string;
}

export type AdProvider = (scene: AdSceneKey) => Promise<AdResult>;

let customProvider: AdProvider | null = null;

/** 供单测或调试面板注入自定义广告行为（如模拟加载失败、用户中途退出） */
export function setAdProvider(provider: AdProvider | null): void {
  customProvider = provider;
}

interface WxRewardedVideoAd {
  load: () => Promise<void>;
  show: () => Promise<void>;
  onClose: (cb: (res?: { isEnded?: boolean }) => void) => void;
  offClose: (cb: (res?: { isEnded?: boolean }) => void) => void;
}

/** 展示激励视频广告，仅当完整播放完毕返回 completed: true */
export async function showRewardedVideo(scene: AdSceneKey): Promise<AdResult> {
  if (customProvider) {
    return customProvider(scene);
  }

  const g = globalThis as unknown as {
    wx?: {
      createRewardedVideoAd?: (opts: { adUnitId: string }) => WxRewardedVideoAd;
    };
  };

  if (g.wx?.createRewardedVideoAd) {
    try {
      const ad = g.wx.createRewardedVideoAd({ adUnitId: `adunit_${scene}` });
      return await new Promise<AdResult>((resolve) => {
        const onClose = (res?: { isEnded?: boolean }) => {
          ad.offClose(onClose);
          if (!res || res.isEnded) {
            resolve({ completed: true });
          } else {
            resolve({ completed: false, reason: '广告未播放完成，未消耗次数' });
          }
        };
        ad.onClose(onClose);
        ad.show().catch(() => {
          ad.load()
            .then(() => ad.show())
            .catch(() => {
              ad.offClose(onClose);
              resolve({ completed: false, reason: '广告加载失败，请稍后重试（未消耗次数）' });
            });
        });
      });
    } catch {
      return { completed: false, reason: '广告服务暂不可用（未消耗次数）' };
    }
  }

  // 非微信环境（Web 预览/单测默认）：模拟广告完整观看
  return { completed: true };
}

/** 调起微信分享（三星炫耀战绩），非微信环境直接模拟成功 */
export async function shareBattleVictory(title: string): Promise<AdResult> {
  const g = globalThis as unknown as {
    wx?: {
      shareAppMessage?: (opts: { title: string }) => void;
    };
  };
  if (g.wx?.shareAppMessage) {
    try {
      g.wx.shareAppMessage({ title });
      return { completed: true };
    } catch {
      return { completed: false, reason: '分享失败，请重试' };
    }
  }
  return { completed: true };
}
