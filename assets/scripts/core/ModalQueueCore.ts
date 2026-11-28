// ============================================================
// 纯 TS 模态弹窗 FIFO 队列调度内核（同时仅显示 1 个，队列上限 5）
// ============================================================

export interface ModalTask<T = unknown> {
  id: string;
  payload: T;
  mandatory?: boolean; // 强制弹窗（如新手引导/支付确认/存档损坏）不可被轻易丢弃
}

export class ModalQueueCore<T = unknown> {
  private maxQueueSize: number;
  private active: ModalTask<T> | null = null;
  private queue: ModalTask<T>[] = [];
  private onShow: (task: ModalTask<T>) => void;
  private onEmpty?: () => void;

  constructor(
    onShow: (task: ModalTask<T>) => void,
    maxQueueSize: number = 5,
    onEmpty?: () => void,
  ) {
    this.onShow = onShow;
    this.maxQueueSize = maxQueueSize;
    this.onEmpty = onEmpty;
  }

  get current(): ModalTask<T> | null {
    return this.active;
  }

  get pendingCount(): number {
    return this.queue.length;
  }

  /** 入队：若当前空闲则立即展示；若超出队列上限（5）则丢弃新入队的非强制项 */
  enqueue(task: ModalTask<T>): boolean {
    if (!this.active) {
      this.active = task;
      this.onShow(task);
      return true;
    }
    if (this.queue.length >= this.maxQueueSize) {
      if (task.mandatory) {
        // 强制弹窗挤掉队尾最后一个非强制弹窗
        const idx = [...this.queue].reverse().findIndex((x) => !x.mandatory);
        if (idx >= 0) {
          this.queue.splice(this.queue.length - 1 - idx, 1);
          this.queue.push(task);
          return true;
        }
      }
      return false;
    }
    this.queue.push(task);
    return true;
  }

  /** 关闭当前弹窗，并依次出队下一个 */
  dismissCurrent(): ModalTask<T> | null {
    const finished = this.active;
    this.active = null;
    if (this.queue.length > 0) {
      const next = this.queue.shift()!;
      this.active = next;
      this.onShow(next);
    } else {
      this.onEmpty?.();
    }
    return finished;
  }

  /** 清空队列（如强制切场景） */
  clear(): void {
    this.active = null;
    this.queue = [];
    this.onEmpty?.();
  }
}
