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
  blue: { bg: '#132238', border: '#38BDF8', badge: '#0284C7', label: '天赋协同' },
  red: { bg: '#33141B', border: '#EF4444', badge: '#DC2626', label: '大招蜕变' },
};

export function hexColor(hex: string, alpha = 255): Color {
  const c = new Color();
  Color.fromHEX(c, hex);
  c.a = alpha;
  return c;
}

export function formatNum(n: number): string {
  if (n >= 100000000) return `${(n / 100000000).toFixed(2)}亿`;
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`;
  return `${Math.round(n)}`;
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

export function showToast(root: Node, message: string, colorHex = '#FEF08A'): void {
  const toast = createNode('Toast', 520, 62, root, 0, 260);
  drawBox(toast, 520, 62, '#0F172A', 16, colorHex, 2, 235);
  createLabel(message, 24, colorHex, toast, 0, 0, 490);
  const op = toast.addComponent(UIOpacity);
  op.opacity = 0;
  tween(op)
    .to(0.16, { opacity: 255 })
    .delay(1.1)
    .to(0.35, { opacity: 0 })
    .call(() => toast.destroy())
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

  // 倒计时小字（紧凑贴在名称正下方，不额外加笨重方框）
  if (opts.badgeText) {
    createLabel(
      opts.badgeText,
      14,
      '#86EFAC',
      wrap,
      0,
      -size * 0.56,
      size + 20,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      3,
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
