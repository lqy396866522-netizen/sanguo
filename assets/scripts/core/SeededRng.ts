/**
 * Mulberry32 可复现随机数生成器，便于自动化测试与战报回放
 */
export class SeededRng {
  private state: number;

  constructor(seed: number = Date.now()) {
    this.state = seed >>> 0;
    if (this.state === 0) this.state = 0x6d2b79f5;
  }

  /** 返回 [0, 1) 均匀分布浮点数 */
  next(): number {
    let t = (this.state += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** 返回 [min, max] 之间的随机浮点数 */
  range(min: number, max: number): number {
    return min + this.next() * (max - min);
  }

  /** 返回 [min, max] 闭区间随机整数 */
  int(min: number, max: number): number {
    return Math.floor(this.range(min, max + 1));
  }

  /** 按权重从数组中抽取一项 */
  pickWeighted<T>(items: T[], weightFn: (item: T) => number): T | null {
    if (items.length === 0) return null;
    let total = 0;
    for (const item of items) {
      total += Math.max(0, weightFn(item));
    }
    if (total <= 0) return items[this.int(0, items.length - 1)];
    let roll = this.next() * total;
    for (const item of items) {
      roll -= Math.max(0, weightFn(item));
      if (roll <= 0) return item;
    }
    return items[items.length - 1];
  }
}
