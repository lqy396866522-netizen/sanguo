// ============================================================
// 事件驱动树状红点系统（纯 TS，零引擎依赖，零每帧轮询）
// ============================================================

export type RedDotEvaluator = () => number;
export type RedDotListener = (count: number, path: string) => void;

interface LeafNode {
  path: string;
  evaluator: RedDotEvaluator;
  events: string[];
}

interface ParentNode {
  path: string;
  children: string[];
  unlockGuard?: () => boolean;
}

export class RedDotSystem {
  private leaves = new Map<string, LeafNode>();
  private parents = new Map<string, ParentNode>();
  private childToParents = new Map<string, Set<string>>();
  private eventToLeaves = new Map<string, Set<string>>();
  private counts = new Map<string, number>();
  private listeners = new Map<string, Set<RedDotListener>>();
  private seenKeys = new Set<string>();

  /** 注册叶子红点节点及其监听的业务事件列表 */
  registerLeaf(path: string, evaluator: RedDotEvaluator, listenEvents: string[] = []): void {
    this.leaves.set(path, { path, evaluator, events: listenEvents });
    for (const evt of listenEvents) {
      let set = this.eventToLeaves.get(evt);
      if (!set) {
        set = new Set<string>();
        this.eventToLeaves.set(evt, set);
      }
      set.add(path);
    }
    this.recalcLeaf(path);
  }

  /** 注册父红点节点（值 = 所有子节点之和；若 unlockGuard 返回 false 则强返 0） */
  registerParent(path: string, childPaths: string[], unlockGuard?: () => boolean): void {
    this.parents.set(path, { path, children: [...childPaths], unlockGuard });
    for (const c of childPaths) {
      let pSet = this.childToParents.get(c);
      if (!pSet) {
        pSet = new Set<string>();
        this.childToParents.set(c, pSet);
      }
      pSet.add(path);
    }
    this.recalcParent(path, 0);
  }

  /** 获取节点当前红点权重（0 = 无红点，>0 = 亮起） */
  getCount(path: string): number {
    return this.counts.get(path) ?? 0;
  }

  isActive(path: string): boolean {
    return this.getCount(path) > 0;
  }

  /** 订阅指定路径红点变化，订阅时立即回调一次当前值 */
  subscribe(path: string, cb: RedDotListener): () => void {
    let set = this.listeners.get(path);
    if (!set) {
      set = new Set<RedDotListener>();
      this.listeners.set(path, set);
    }
    set.add(cb);
    cb(this.getCount(path), path);
    return () => {
      set?.delete(cb);
    };
  }

  /** 标记查看类红点已查看并重算关联事件 */
  markSeen(key: string, triggerEvent?: string): void {
    this.seenKeys.add(key);
    if (triggerEvent) this.recalcByEvent(triggerEvent);
  }

  isSeen(key: string): boolean {
    return this.seenKeys.has(key);
  }

  /** 仅重算关心该事件的叶子节点，若值变更则沿父链精准冒泡 */
  recalcByEvent(eventName: string): void {
    const leafPaths = this.eventToLeaves.get(eventName);
    if (leafPaths) {
      for (const path of leafPaths) {
        this.recalcLeaf(path);
      }
    }
    // 关卡进度等事件可能影响父节点 unlockGuard，同步刷新所有带守卫的父节点
    if (eventName === 'stage' || eventName === 'all') {
      for (const [pPath, pNode] of this.parents.entries()) {
        if (pNode.unlockGuard) this.recalcParent(pPath, 0);
      }
    }
  }

  /** 全量重算（用于冷启动、切回前台、跨天重置） */
  recalcAll(): void {
    for (const path of this.leaves.keys()) {
      this.recalcLeaf(path);
    }
    for (const path of this.parents.keys()) {
      this.recalcParent(path, 0);
    }
  }

  private recalcLeaf(path: string): void {
    const leaf = this.leaves.get(path);
    if (!leaf) return;
    let nextVal = 0;
    try {
      nextVal = Math.max(0, Math.floor(leaf.evaluator()));
    } catch {
      nextVal = 0;
    }
    const prevVal = this.counts.get(path) ?? 0;
    if (nextVal !== prevVal) {
      this.counts.set(path, nextVal);
      this.notify(path, nextVal);
      this.bubbleParents(path, 0);
    }
  }

  private recalcParent(path: string, depth: number): void {
    if (depth > 16) return; // 防意外环路死循环
    const p = this.parents.get(path);
    if (!p) return;

    let nextVal = 0;
    if (!p.unlockGuard || p.unlockGuard()) {
      for (const c of p.children) {
        nextVal += this.counts.get(c) ?? 0;
      }
    }

    const prevVal = this.counts.get(path) ?? 0;
    if (nextVal !== prevVal) {
      this.counts.set(path, nextVal);
      this.notify(path, nextVal);
      this.bubbleParents(path, depth + 1);
    }
  }

  private bubbleParents(childPath: string, depth: number): void {
    const parentPaths = this.childToParents.get(childPath);
    if (!parentPaths) return;
    for (const pPath of parentPaths) {
      this.recalcParent(pPath, depth + 1);
    }
  }

  private notify(path: string, count: number): void {
    const set = this.listeners.get(path);
    if (!set) return;
    set.forEach((cb) => cb(count, path));
  }
}
