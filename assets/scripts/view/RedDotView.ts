import { Node } from 'cc';
import type { RedDotSystem } from '../core/RedDotSystem.ts';
import { BreathMode, IdleBreath } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { createNode } from './UIKit';

/**
 * 为任意 UI 节点挂载事件驱动红点角标：
 * - 自动加载 assets/resources/art/icons/icon_red_dot.png
 * - 节点销毁时自动退订，杜绝内存泄漏或空节点报错
 */
export function attachRedDot(
  parent: Node,
  redDot: RedDotSystem,
  path: string,
  x: number,
  y: number,
  size = 24,
): Node {
  const dot = createNode(`RedDot_${path}`, size, size, parent, x, y);
  void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');

  const swing = dot.addComponent(IdleBreath);
  swing.mode = BreathMode.Swing;
  swing.amp = 10;
  swing.interval = 2.6;

  const unsub = redDot.subscribe(path, (count) => {
    if (!dot.isValid) {
      unsub();
      return;
    }
    dot.active = count > 0;
  });

  dot.on(Node.EventType.NODE_DESTROYED, () => {
    unsub();
  });

  return dot;
}
