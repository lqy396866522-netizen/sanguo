import type { IPaymentProvider, PayResult } from '../core/types.ts';

export type MockPayBehavior = 'paid' | 'cancelled' | 'failed' | 'paid_lost_reply';

/**
 * 内存版支付提供者：仅用于 Node 单测与调试期联调，**不产生任何真实扣款**。
 * - paid：支付成功
 * - cancelled / failed：不扣款
 * - paid_lost_reply：服务端已确认支付，但客户端没收到结果（模拟掉单，需靠 listPaidOrders 补发）
 */
export class MockPaymentProvider implements IPaymentProvider {
  available = true;
  /** 下一次 pay 的行为（用完后恢复为 paid） */
  nextBehavior: MockPayBehavior = 'paid';
  /** 为 true 时下一次 createOrder 返回失败 */
  failNextCreate = false;

  private seq = 0;
  private orders = new Map<string, { productId: string; priceFen: number; paid: boolean }>();

  isAvailable(): boolean {
    return this.available;
  }

  async createOrder(productId: string, priceFen: number) {
    if (this.failNextCreate) {
      this.failNextCreate = false;
      return { ok: false as const, message: '下单失败' };
    }
    this.seq += 1;
    const orderId = `mock_${Date.now().toString(36)}_${this.seq}`;
    this.orders.set(orderId, { productId, priceFen, paid: false });
    return { ok: true as const, orderId };
  }

  async pay(orderId: string): Promise<PayResult> {
    const o = this.orders.get(orderId);
    if (!o) return { status: 'failed', message: '订单不存在' };
    const b = this.nextBehavior;
    this.nextBehavior = 'paid';
    if (b === 'cancelled') return { status: 'cancelled' };
    if (b === 'failed') return { status: 'failed', message: '支付失败' };
    o.paid = true;
    if (b === 'paid_lost_reply') return { status: 'failed', message: '网络异常' };
    return { status: 'paid', transactionId: `tx_${orderId}` };
  }

  async listPaidOrders() {
    return [...this.orders.entries()]
      .filter(([, o]) => o.paid)
      .map(([orderId, o]) => ({ orderId, productId: o.productId, priceFen: o.priceFen }));
  }
}
