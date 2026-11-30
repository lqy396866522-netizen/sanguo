import {
  Color,
  Graphics,
  Label,
  LabelOutline,
  Layers,
  Mask,
  Node,
  tween,
  UIOpacity,
  UITransform,
  Vec3,
  view,
} from 'cc';
import type { Rarity, TraitColor } from '../core/types.ts';
import { formatNum as coreFormatNum } from '../core/ResourceManager.ts';
import { BreathMode, ButtonFX, GlowPulse, IdleBreath, ShineSweep } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';

export const DESIGN_W = 750;
export const DESIGN_H = 1334;

export const RARITY_COLORS: Record<Rarity, string> = {
  R: '#38BDF8',
  SR: '#C084FC',
  SSR: '#F59E0B',
};

export const TRAIT_COLORS: Record<TraitColor, { bg: string; border: string; badge: string; label: string }> = {
  green: { bg: '#132A23', border: '#22C55E', badge: '#16A34A', label: '普攻强化' },
  blue: { bg: '#132238', border: '#38BDF8', badge: '#0284C7', label: '技能天赋' },
  red: { bg: '#33141B', border: '#EF4444', badge: '#DC2626', label: '必杀蜕变' },
  yellow: { bg: '#332810', border: '#FACC15', badge: '#CA8A04', label: '全队增幅' },
  purple: { bg: '#2B163B', border: '#C084FC', badge: '#9333EA', label: '羁绊共鸣' },
  white: { bg: '#1F2937', border: '#E2E8F0', badge: '#64748B', label: '城墙铁壁' },
};

export function hexColor(hex: string, alpha = 255): Color {
  const c = new Color();
  Color.fromHEX(c, hex);
  c.a = alpha;
  return c;
}

export function formatNum(n: number): string {
  return coreFormatNum(n);
}

/**
 * 通用 300ms 防连点点击绑定（V1 GEN-01）
 * 所有会扣资源/领奖的按钮统一使用，300ms 内重复点击静默忽略
 */
export function bindThrottleClick(
  node: Node,
  onClick: () => void,
  cooldownMs = 300,
  playClickSfx = true,
): void {
  let lockedUntil = 0;
  node.on(Node.EventType.TOUCH_END, () => {
    const now = Date.now();
    if (now < lockedUntil) return;
    lockedUntil = now + cooldownMs;
    if (playClickSfx) AudioManager.inst.playSfx('sfx_click', 0.65);
    onClick();
  });
}

/**
 * 通用长按加速连击绑定（V1 GEN-02）：
 * - 短按（<0.4s 松手）触发 1 次 onTick，走 300ms 防连点
 * - 长按 ≥0.4s 进入连击态：每 0.12s 触发 1 次，持续 1.5s 后加速至每 0.06s 触发 1 次
 * - 松手、移出或 onTick 返回 false（资源耗尽/达上限）时立即停止
 */
export function bindLongPressRepeat(
  node: Node,
  onTick: () => boolean,
  onShortClick?: () => void,
): void {
  let startTimer: ReturnType<typeof setTimeout> | null = null;
  let repeatTimer: ReturnType<typeof setTimeout> | null = null;
  let pressedAt = 0;
  let repeating = false;
  let lastShortClickAt = 0;

  const stop = () => {
    if (startTimer !== null) {
      clearTimeout(startTimer);
      startTimer = null;
    }
    if (repeatTimer !== null) {
      clearTimeout(repeatTimer);
      repeatTimer = null;
    }
    repeating = false;
  };

  const scheduleNext = () => {
    if (!node.isValid) {
      stop();
      return;
    }
    const elapsed = Date.now() - pressedAt;
    const interval = elapsed >= 1500 ? 60 : 120;
    repeatTimer = setTimeout(() => {
      repeatTimer = null;
      if (!node.isValid || !repeating) return;
      const keepGoing = onTick();
      if (keepGoing) scheduleNext();
      else stop();
    }, interval);
  };

  node.on(Node.EventType.TOUCH_START, () => {
    stop();
    pressedAt = Date.now();
    startTimer = setTimeout(() => {
      startTimer = null;
      if (!node.isValid) return;
      repeating = true;
      const keepGoing = onTick();
      if (keepGoing) scheduleNext();
      else stop();
    }, 400);
  });

  node.on(Node.EventType.TOUCH_END, () => {
    const wasRepeating = repeating;
    stop();
    if (!wasRepeating) {
      const now = Date.now();
      if (now - lastShortClickAt < 300) return;
      lastShortClickAt = now;
      AudioManager.inst.playSfx('sfx_click', 0.65);
      if (onShortClick) onShortClick();
      else onTick();
    }
  });

  node.on(Node.EventType.TOUCH_CANCEL, stop);
  node.on(Node.EventType.NODE_DESTROYED, stop);
}

export function getViewportSize(): { width: number; height: number } {
  const s = view.getVisibleSize();
  return {
    width: Math.max(DESIGN_W, s.width || DESIGN_W),
    height: Math.max(DESIGN_H, s.height || DESIGN_H),
  };
}

export function createNode(name: string, w: number, h: number, parent?: Node, x = 0, y = 0): Node {
  const n = new Node(name);
  n.layer = Layers.Enum.UI_2D;
  const ut = n.addComponent(UITransform);
  ut.setContentSize(w, h);
  n.setPosition(x, y, 0);
  if (parent) parent.addChild(n);
  return n;
}

/**
 * 彻底销毁并移除所有子节点（避免仅调用 removeAllChildren() 导致游离节点与 GPU 纹理/Graphics 缓冲泄漏）
 */
export function destroyChildren(parent: Node | null | undefined): void {
  if (!parent || !parent.isValid) return;
  const children = parent.children.slice();
  for (const child of children) {
    if (child && child.isValid) {
      child.destroy();
    }
  }
  parent.removeAllChildren();
}

export function drawBox(
  node: Node,
  w: number,
  h: number,
  fillHex: string,
  radius = 14,
  borderHex?: string,
  borderWidth = 2,
  alpha = 255,
): Graphics {
  const g = node.getComponent(Graphics) ?? node.addComponent(Graphics);
  g.clear();
  g.fillColor = hexColor(fillHex, alpha);
  g.roundRect(-w / 2, -h / 2, w, h, radius);
  g.fill();
  if (borderHex && borderWidth > 0) {
    g.strokeColor = hexColor(borderHex, 255);
    g.lineWidth = borderWidth;
    g.roundRect(-w / 2, -h / 2, w, h, radius);
    g.stroke();
  }
  return g;
}

export function createLabel(
  text: string,
  fontSize: number,
  colorHex: string,
  parent: Node,
  x = 0,
  y = 0,
  maxWidth = 0,
  hAlign: number = Label.HorizontalAlign.CENTER,
  outlineHex?: string,
  outlineWidth = 3,
  bold = false,
): Label {
  const n = new Node('Lbl');
  n.layer = Layers.Enum.UI_2D;
  const ut = n.addComponent(UITransform);
  ut.setContentSize(maxWidth > 0 ? maxWidth : 600, fontSize + 14);
  n.setPosition(x, y, 0);
  parent.addChild(n);

  const lbl = n.addComponent(Label);
  lbl.string = text;
  lbl.fontSize = fontSize;
  lbl.lineHeight = fontSize + 8;
  lbl.color = hexColor(colorHex);
  lbl.horizontalAlign = hAlign;
  lbl.verticalAlign = Label.VerticalAlign.CENTER;
  lbl.isBold = bold;
  // 优先使用幼圆 / 圆润无衬线字体，贴合 Q 版休闲国风视觉
  lbl.fontFamily = 'YouYuan, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", sans-serif';
  if (maxWidth > 0) {
    lbl.overflow = Label.Overflow.RESIZE_HEIGHT;
    lbl.enableWrapText = true;
  }
  if (outlineHex) {
    const ol = n.addComponent(LabelOutline);
    ol.color = hexColor(outlineHex, 255);
    ol.width = outlineWidth;
  }
  return lbl;
}

export function createButton(
  text: string,
  w: number,
  h: number,
  fillHex: string,
  borderHex: string,
  parent: Node,
  x: number,
  y: number,
  onClick: () => void,
  fontSize = 24,
  textColor = '#FFFFFF',
): Node {
  const btn = createNode(`Btn_${text}`, w, h, parent, x, y);
  drawBox(btn, w, h, fillHex, Math.min(18, h / 2), borderHex, 2.5);
  createLabel(text, fontSize, textColor, btn, 0, 0, w - 16);
  btn.addComponent(ButtonFX);
  btn.on(Node.EventType.TOUCH_END, () => {
    AudioManager.inst.playSfx('sfx_click', 0.65);
    onClick();
  });
  return btn;
}

let activeToastNode: Node | null = null;
let activeToastMsg = '';
let activeToastExpireAt = 0;

/** 全局单行 Toast（V1 GEN-09）：1.5 秒消失，同类提示自动合并防叠罗汉 */
export function showToast(root: Node, message: string, colorHex = '#FEF08A'): void {
  const now = Date.now();
  if (activeToastNode && activeToastNode.isValid && activeToastMsg === message && now < activeToastExpireAt) {
    // 同类提示合并：重置停留时间，不重复堆叠
    activeToastNode.destroy();
    activeToastNode = null;
  }

  const toast = createNode('Toast', 520, 62, root, 0, 260);
  drawBox(toast, 520, 62, '#0F172A', 16, colorHex, 2, 235);
  createLabel(message, 24, colorHex, toast, 0, 0, 490);
  const op = toast.addComponent(UIOpacity);
  op.opacity = 0;

  activeToastNode = toast;
  activeToastMsg = message;
  activeToastExpireAt = now + 1500;

  tween(op)
    .to(0.15, { opacity: 255 })
    .delay(1.15)
    .to(0.2, { opacity: 0 })
    .call(() => {
      if (activeToastNode === toast) activeToastNode = null;
      if (toast.isValid) toast.destroy();
    })
    .start();
  tween(toast).to(0.2, { position: new Vec3(0, 290, 0) }).start();
}

/** 为按钮或卡片添加带 Mask 裁切的定时斜向扫光动效 */
export function attachShineSweep(parent: Node, w: number, h: number, interval = 2.8): void {
  const maskNode = createNode('ShineMask', w, h, parent, 0, 0);
  const mask = maskNode.addComponent(Mask);
  mask.type = Mask.Type.GRAPHICS_RECT;

  const bar = createNode('ShineBar', 38, h * 1.4, maskNode, -w * 0.7, 0);
  const g = bar.addComponent(Graphics);
  g.fillColor = hexColor('#FFFFFF', 95);
  g.moveTo(-14, -h * 0.7);
  g.lineTo(14, -h * 0.7);
  g.lineTo(34, h * 0.7);
  g.lineTo(6, h * 0.7);
  g.close();
  g.fill();

  const sweep = bar.addComponent(ShineSweep);
  sweep.fromX = -w * 0.7;
  sweep.toX = w * 0.7;
  sweep.duration = 0.65;
  sweep.interval = interval;
  sweep.randomDelay = 1.6;
  sweep.loop = true;
}

export interface ActivityBtnOpts {
  label: string;
  shortTag: string;
  iconKey: string;
  accentHex: string;
  badgeText?: string;
  hasRedDot?: boolean;
  shine?: boolean;
  floatAnim?: boolean;
  size?: number;
  onClick: () => void;
}

/**
 * 商业化首页活动/功能入口按钮：
 * - 自动尝试加载 assets/resources/art/icons/{iconKey}.png，缺图自动显示精致古风徽章
 * - 组合复用 ButtonFX / IdleBreath / GlowPulse / ShineSweep 与摆动红点
 */
export function createActivityButton(parent: Node, x: number, y: number, opts: ActivityBtnOpts): Node {
  const size = opts.size ?? 84;
  const wrap = createNode(`Act_${opts.iconKey}`, size + 16, size + 24, parent, x, y);
  wrap.addComponent(ButtonFX);

  if (opts.shine) {
    const glow = createNode('Glow', size + 6, size + 6, wrap, 0, 6);
    drawBox(glow, size + 6, size + 6, opts.accentHex, size / 2, undefined, 0, 42);
    const gp = glow.addComponent(GlowPulse);
    gp.minOpacity = 22;
    gp.maxOpacity = 85;
    gp.scaleAmp = 0.06;
    gp.period = 2.2;
  }

  // 独立高清透明图标节点（放大尺寸，通透无硬框）
  const iconBox = createNode('IconBox', size, size, wrap, 0, 6);
  const fallback = createNode('Fallback', size - 6, size - 6, iconBox, 0, 0);
  drawBox(fallback, size - 6, size - 6, '#172033', 18, opts.accentHex, 2, 200);
  createLabel(opts.shortTag, 24, opts.accentHex, fallback, 0, 2, 0, Label.HorizontalAlign.CENTER, '#2B160C', 3, true);

  void ArtAssetManager.inst.applyToNode(iconBox, 'resources', `art/icons/${opts.iconKey}`, () => {
    if (fallback.isValid) fallback.active = false;
  });

  if (opts.floatAnim) {
    const breath = iconBox.addComponent(IdleBreath);
    breath.mode = BreathMode.Float;
    breath.amp = 3.5;
    breath.period = 2.2;
  }

  if (opts.shine) {
    attachShineSweep(iconBox, size, size, 3.2);
  }

  // 无背景白色幼圆粗体 + 深棕外描边，自然遮盖图标底部约 1/4（复刻《城主别慌张》清爽感）
  createLabel(
    opts.label,
    19,
    '#FFFFFF',
    wrap,
    0,
    -size * 0.34,
    size + 26,
    Label.HorizontalAlign.CENTER,
    '#2E170B',
    3.5,
    true,
  );

  // 倒计时小字（深色半透明圆角胶囊底 + 亮绿文字，还原设计图「5天11时」胶囊）
  if (opts.badgeText) {
    const badgeBg = createNode('BadgeBg', size + 6, 22, wrap, 0, -size * 0.56);
    drawBox(badgeBg, size + 6, 22, '#0B3B2E', 11, undefined, 0, 215);
    createLabel(
      opts.badgeText,
      13,
      '#86EFAC',
      badgeBg,
      0,
      0,
      size + 2,
      Label.HorizontalAlign.CENTER,
      '#052E16',
      2.5,
      true,
    );
  }

  // 右上角高清红点
  if (opts.hasRedDot) {
    const dot = createNode('RedDot', 26, 26, wrap, size / 2 - 4, size / 2);
    void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
    const swing = dot.addComponent(IdleBreath);
    swing.mode = BreathMode.Swing;
    swing.amp = 10;
    swing.interval = 2.6;
  }

  wrap.on(Node.EventType.TOUCH_END, () => {
    AudioManager.inst.playSfx('sfx_click', 0.65);
    opts.onClick();
  });

  return wrap;
}
