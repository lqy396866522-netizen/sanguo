import { Label, Node, UITransform, Vec3 } from 'cc';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { BreathMode, IdleBreath } from '../fx';
import { AudioManager } from './AudioManager';
import type { ModalQueue } from './ModalQueue';
import {
  bindThrottleClick,
  createButton,
  createLabel,
  createNode,
  DESIGN_H,
  DESIGN_W,
  destroyChildren,
  drawBox,
} from './UIKit';

/**
 * 解耦目标节点注册表：各 View 在构建关键引导按钮时调用 register(key, node)
 */
export class GuideTargetRegistry {
  private static targets = new Map<string, Node>();

  static register(key: string, node: Node): void {
    this.targets.set(key, node);
  }

  static get(key: string): Node | null {
    const n = this.targets.get(key);
    if (!n || !n.isValid || !n.activeInHierarchy) return null;
    return n;
  }

  static clear(): void {
    this.targets.clear();
  }
}

const TARGET_LOOKUP_TIMEOUT_MS = 3000; // 3 秒找不到目标节点自动释放遮罩防死锁

/** Step 9 布阵：布阵弹层内完成保存后才推进（见 FormationView.saveAndClose） */
const FORMATION_SAVE_TARGET_KEY = 'btn_formation_save';

export interface GuideOverlayDeps {
  /** 全屏遮罩类弹层（布阵/战斗）打开时不应高亮主线背面节点 */
  isBlockingOverlayOpen?: () => boolean;
  /** Step 10 引导任务条仅应在主线 Tab 展示 */
  isHallTabActive?: () => boolean;
}

/**
 * 全局最高层新手强引导高亮挖孔遮罩（M2-15）
 * - 4 块半透明矩形拼接挖孔，目标区域事件 100% 穿透给真实业务按钮
 * - 非目标区拦截点击并触发脉冲提醒
 * - step >= 4 显示右上角【跳过引导（二次确认）】
 * - 3 秒目标查找超时保护：绝不卡死黑屏
 */
export class GuideOverlay {
  readonly root: Node;
  private store: PlayerStore;
  private modalQueue: ModalQueue;
  private deps: GuideOverlayDeps;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private lookupStartedAt = 0;
  private renderedStep = -1;
  private lastTargetNode: Node | null = null;

  constructor(parent: Node, store: PlayerStore, modalQueue: ModalQueue, deps: GuideOverlayDeps = {}) {
    this.store = store;
    this.modalQueue = modalQueue;
    this.deps = deps;
    this.root = createNode('GuideOverlayRoot', DESIGN_W, DESIGN_H, parent, 0, 0);
    this.root.active = false;
    this.startWatcher();
  }

  private startWatcher(): void {
    this.pollTimer = setInterval(() => {
      if (!this.root.isValid) {
        this.destroy();
        return;
      }
      this.refresh();
    }, 250);
  }

  refresh(): void {
    if (!this.root.isValid) return;
    this.store.syncGuideAutoHeal();
    const stepCfg = this.store.getCurrentGuideStep();
    if (!stepCfg) {
      this.hide();
      return;
    }

    const target = this.resolveGuideTarget(stepCfg.step, stepCfg.targetKey);
    if (!target) {
      if (this.renderedStep !== stepCfg.step) {
        this.lookupStartedAt = Date.now();
        this.renderedStep = stepCfg.step;
      }
      // 3 秒超时兜底：自动隐藏遮罩释放控制权，绝不死锁
      if (Date.now() - this.lookupStartedAt >= TARGET_LOOKUP_TIMEOUT_MS) {
        this.hide();
      }
      return;
    }

    if (this.root.active && this.renderedStep === stepCfg.step && this.lastTargetNode === target) {
      return;
    }

    this.renderedStep = stepCfg.step;
    this.lastTargetNode = target;
    this.renderHoleMask(stepCfg.step, stepCfg.bubbleText, target);
  }

  private hide(): void {
    destroyChildren(this.root);
    this.root.active = false;
    this.lastTargetNode = null;
    this.renderedStep = -1;
  }

  private resolveGuideTarget(step: number, targetKey: string): Node | null {
    if (step === 9) {
      return (
        GuideTargetRegistry.get(FORMATION_SAVE_TARGET_KEY) ?? GuideTargetRegistry.get(targetKey)
      );
    }
    if (step === 10) {
      if (this.deps.isBlockingOverlayOpen?.()) return null;
      if (this.deps.isHallTabActive && !this.deps.isHallTabActive()) return null;
      return GuideTargetRegistry.get(targetKey);
    }
    return GuideTargetRegistry.get(targetKey);
  }

  private renderHoleMask(step: number, bubbleText: string, target: Node): void {
    destroyChildren(this.root);
    this.root.active = true;

    const rootUt = this.root.getComponent(UITransform);
    const targetUt = target.getComponent(UITransform);
    if (!rootUt || !targetUt) {
      this.hide();
      return;
    }

    const localPos = rootUt.convertToNodeSpaceAR(target.worldPosition);
    const hw = Math.max(64, targetUt.width + 16) / 2;
    const hh = Math.max(48, targetUt.height + 16) / 2;

    const left = Math.max(-DESIGN_W / 2, localPos.x - hw);
    const right = Math.min(DESIGN_W / 2, localPos.x + hw);
    const bottom = Math.max(-DESIGN_H / 2, localPos.y - hh);
    const top = Math.min(DESIGN_H / 2, localPos.y + hh);

    // 4 块矩形拼接挖孔（中间目标区完全留空，事件自然穿透给真实按钮）
    const addBlocker = (name: string, w: number, h: number, x: number, y: number) => {
      if (w <= 1 || h <= 1) return;
      const n = createNode(name, w, h, this.root, x, y);
      drawBox(n, w, h, '#000000', 0, undefined, 0, 145);
      n.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
        e.propagationStopped = true;
      });
    };

    const topH = DESIGN_H / 2 - top;
    addBlocker('MaskTop', DESIGN_W, topH, 0, top + topH / 2);

    const botH = bottom - -DESIGN_H / 2;
    addBlocker('MaskBot', DESIGN_W, botH, 0, -DESIGN_H / 2 + botH / 2);

    const midH = top - bottom;
    const leftW = left - -DESIGN_W / 2;
    addBlocker('MaskLeft', leftW, midH, -DESIGN_W / 2 + leftW / 2, (top + bottom) / 2);

    const rightW = DESIGN_W / 2 - right;
    addBlocker('MaskRight', rightW, midH, right + rightW / 2, (top + bottom) / 2);

    // 脉冲高亮金框（无遮挡，纯视觉提示）
    const ring = createNode('HighlightRing', (right - left) + 8, (top - bottom) + 8, this.root, localPos.x, localPos.y);
    drawBox(ring, (right - left) + 8, (top - bottom) + 8, '#000000', 14, '#FACC15', 3.5, 0);
    const breath = ring.addComponent(IdleBreath);
    breath.mode = BreathMode.Scale;
    breath.amp = 0.04;
    breath.period = 1.2;

    // 简洁古风对话气泡（避开目标区上下智能定位）
    const bubbleY = localPos.y > 0 ? bottom - 68 : top + 68;
    const bubble = createNode('GuideBubble', 520, 74, this.root, 0, Math.max(-520, Math.min(520, bubbleY)));
    drawBox(bubble, 520, 74, '#2B1B12', 16, '#FACC15', 2.5, 245);
    createLabel(
      `指引 (${step}/10)：${bubbleText}`,
      20,
      '#FEF08A',
      bubble,
      0,
      0,
      484,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      2.5,
      true,
    );

    // Step >= 4 显示右上角【跳过引导】按钮（二次确认）
    if (step >= 4) {
      createButton('跳过引导', 124, 42, '#475569', '#E2E8F0', this.root, 276, 560, () => {
        AudioManager.inst.playSfx('sfx_click', 0.7);
        this.modalQueue.showConfirm({
          title: '跳过新手引导？',
          content: '跳过后将直接进入自由模式，不再弹出强引导遮罩，确定跳过？',
          confirmText: '确认跳过',
          cancelText: '继续引导',
          onConfirm: () => {
            this.store.skipNewbieGuide();
            this.hide();
          },
        });
      }, 17);
    }

    // Step 9：点「布阵」只打开编队页，须在编队内「保存出战」后由业务推进（不透传推进）
    if (step !== 9) {
      const onTargetHit = () => {
        this.store.advanceGuideStep(step);
        this.hide();
      };
      target.once(Node.EventType.TOUCH_END, onTargetHit);
    }
  }

  destroy(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.root.isValid) this.root.destroy();
  }
}
