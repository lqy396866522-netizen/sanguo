import { ENABLE_GM_DEBUG_PANEL } from '../core/meta/DebugHelper.ts';
import { getRankWeekKey } from '../core/meta/RankSystem.ts';
import type { ICloudSaveProvider, IRankProvider, RankBoardId } from '../core/types.ts';
import { MockCloudProvider } from './MockCloudProvider.ts';
import { WxCloudProvider } from './WxCloudProvider.ts';

export type CloudProvider = ICloudSaveProvider & IRankProvider;

let cached: CloudProvider | null | undefined;

const DEMO_NAMES = ['卧龙先生', '江东小霸王', '赤壁老将', '蜀道行者', '许都谋士', '长坂坡七进七出', '洛神赋', '凤雏', '五虎上将', '锦马超'];

/** 调试期 Mock 云端：灌入示例玩家，便于在预览中查看榜单界面 */
function seedDemoRank(mock: MockCloudProvider): void {
  const week = getRankWeekKey();
  const now = Date.now();
  for (let i = 0; i < 30; i++) {
    const name = `${DEMO_NAMES[i % DEMO_NAMES.length]}${i >= DEMO_NAMES.length ? i : ''}`;
    const power = 400_000 - i * 11_000;
    const stage = Math.max(1, 50 - Math.floor(i * 1.3));
    void mock.submitScore('power' as RankBoardId, { uid: `demo_${i}`, name, score: power, weekKey: week, at: now - i * 1000 });
    void mock.submitScore('stage' as RankBoardId, { uid: `demo_${i}`, name, score: stage, weekKey: week, at: now - i * 1000 });
  }
}

/**
 * 云提供者单例：
 * - 微信小游戏且已配置云环境 → WxCloudProvider
 * - 否则调试期（ENABLE_GM_DEBUG_PANEL）使用内存 Mock（含示例榜单）
 * - 否则返回 null，界面展示「云服务暂未开放」
 */
export function getCloudProvider(): CloudProvider | null {
  if (cached !== undefined) return cached;
  const wx = new WxCloudProvider();
  if (wx.isAvailable()) {
    cached = wx;
  } else if (ENABLE_GM_DEBUG_PANEL) {
    const mock = new MockCloudProvider();
    seedDemoRank(mock);
    cached = mock;
  } else {
    cached = null;
  }
  return cached;
}

/** 测试/特殊场景注入自定义提供者 */
export function setCloudProviderForTest(p: CloudProvider | null): void {
  cached = p;
}
