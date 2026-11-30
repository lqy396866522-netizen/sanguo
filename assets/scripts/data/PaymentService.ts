import { ENABLE_GM_DEBUG_PANEL } from '../core/meta/DebugHelper.ts';
import type { IPaymentProvider } from '../core/types.ts';
import { MockPaymentProvider } from './MockPaymentProvider.ts';

let cached: IPaymentProvider | null | undefined;

/**
 * 支付提供者单例：
 * - 调试期（ENABLE_GM_DEBUG_PANEL）使用 Mock，不产生真实扣款；
 * - 否则返回 null，付费入口隐藏。
 * 真实上线：实现基于云函数 `pay` + 虚拟支付 2.0 的 Provider 并在此返回
 * （需企业/个体户主体、版号、实名认证等，见 docs/LAUNCH_QUALIFICATIONS.md）。
 */
export function getPaymentProvider(): IPaymentProvider | null {
  if (cached !== undefined) return cached;
  cached = ENABLE_GM_DEBUG_PANEL ? new MockPaymentProvider() : null;
  return cached;
}

/** 测试/特殊场景注入自定义提供者 */
export function setPaymentProviderForTest(p: IPaymentProvider | null): void {
  cached = p;
}
