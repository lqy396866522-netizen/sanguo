import { _decorator, Color, Component, Rect, Size, Sprite, SpriteFrame, Texture2D, Vec2 } from 'cc';
import { setSpriteAdditive } from '../fx';
import { ArtAssetManager, type ArtScope } from './ArtAssetManager';

const { ccclass } = _decorator;

export interface SheetSpec {
  cols: number;
  rows: number;
  frames: number;
}

/**
 * 根据文件名自动解析雪碧图行列与帧数：
 * - 'hero_wukong_attack_4x3_10f' -> { cols: 4, rows: 3, frames: 10 }
 * - 'vfx_heal_aura_4x2'          -> { cols: 4, rows: 2, frames: 8 }
 * - 'hero_wukong_idle_8f'        -> { cols: 8, rows: 1, frames: 8 }
 * - 'static_sprite'              -> { cols: 1, rows: 1, frames: 1 }
 */
export function parseSheetSpec(pathOrName: string): SheetSpec {
  const base = pathOrName.split('/').pop() ?? pathOrName;
  const gridWithFrames = base.match(/_(\d+)x(\d+)_(\d+)f$/i);
  if (gridWithFrames) {
    const cols = Math.max(1, parseInt(gridWithFrames[1], 10));
    const rows = Math.max(1, parseInt(gridWithFrames[2], 10));
    const frames = Math.max(1, Math.min(cols * rows, parseInt(gridWithFrames[3], 10)));
    return { cols, rows, frames };
  }
  const gridOnly = base.match(/_(\d+)x(\d+)$/i);
  if (gridOnly) {
    const cols = Math.max(1, parseInt(gridOnly[1], 10));
    const rows = Math.max(1, parseInt(gridOnly[2], 10));
    return { cols, rows, frames: cols * rows };
  }
  const rowOnly = base.match(/_(\d+)f$/i);
  if (rowOnly) {
    const frames = Math.max(1, parseInt(rowOnly[1], 10));
    return { cols: frames, rows: 1, frames };
  }
  return { cols: 1, rows: 1, frames: 1 };
}

const slicedFramesCache = new Map<string, SpriteFrame[]>();

export function sliceTextureFrames(cacheKey: string, tex: Texture2D, spec: SheetSpec): SpriteFrame[] {
  const cached = slicedFramesCache.get(cacheKey);
  if (cached) return cached;

  const fw = Math.floor(tex.width / spec.cols);
  const fh = Math.floor(tex.height / spec.rows);
  const frames: SpriteFrame[] = [];
  for (let i = 0; i < spec.frames; i++) {
    const col = i % spec.cols;
    const row = Math.floor(i / spec.cols);
    const sf = new SpriteFrame();
    sf.texture = tex;
    sf.rect = new Rect(col * fw, row * fh, fw, fh);
    sf.originalSize = new Size(fw, fh);
    sf.offset = new Vec2(0, 0);
    frames.push(sf);
  }
  slicedFramesCache.set(cacheKey, frames);
  return frames;
}

export interface SheetPlayOpts {
  fps?: number;
  loop?: boolean;
  additive?: boolean;
  tintHex?: string;
  destroyOnComplete?: boolean;
  onComplete?: () => void;
}

/**
 * 通用透明抽帧 PNG（雪碧图）播放器：
 * 支持英雄待机/攻击抽帧、敌怪行军/攻墙抽帧、大招爆发抽帧 + Additive 叠加发光
 */
@ccclass('SpriteSheetPlayer')
export class SpriteSheetPlayer extends Component {
  private sprite: Sprite | null = null;
  private frames: SpriteFrame[] = [];
  private fps = 12;
  private loop = true;
  private timer = 0;
  private frameIdx = 0;
  private playing = false;
  private destroyOnComplete = false;
  private onComplete?: () => void;

  /** 从资源目录异步加载并自动播放 */
  async loadAndPlay(scope: ArtScope, path: string, opts: SheetPlayOpts = {}): Promise<boolean> {
    const tex = await ArtAssetManager.inst.loadTexture(scope, path);
    if (!tex || !this.isValid || !this.node.isValid) return false;

    const spec = parseSheetSpec(path);
    const frames = sliceTextureFrames(`${scope}:${path}`, tex, spec);
    this.playFrames(frames, opts);
    return true;
  }

  playFrames(frames: SpriteFrame[], opts: SheetPlayOpts = {}): void {
    if (frames.length === 0) return;
    this.sprite = this.node.getComponent(Sprite) ?? this.node.addComponent(Sprite);
    this.sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    if (opts.additive) {
      setSpriteAdditive(this.sprite);
    }
    if (opts.tintHex) {
      const c = new Color();
      Color.fromHEX(c, opts.tintHex);
      this.sprite.color = c;
    }

    this.frames = frames;
    this.fps = Math.max(1, opts.fps ?? 12);
    this.loop = opts.loop ?? true;
    this.destroyOnComplete = opts.destroyOnComplete ?? false;
    this.onComplete = opts.onComplete;
    this.timer = 0;
    this.frameIdx = 0;
    this.playing = frames.length > 1;
    this.sprite.spriteFrame = frames[0];
  }

  update(dt: number): void {
    if (!this.playing || !this.sprite || this.frames.length <= 1) return;
    this.timer += dt;
    const step = 1 / this.fps;
    while (this.timer >= step) {
      this.timer -= step;
      this.frameIdx += 1;
      if (this.frameIdx >= this.frames.length) {
        if (this.loop) {
          this.frameIdx = 0;
        } else {
          this.playing = false;
          this.frameIdx = this.frames.length - 1;
          this.sprite.spriteFrame = this.frames[this.frameIdx];
          this.onComplete?.();
          if (this.destroyOnComplete && this.node.isValid) {
            this.node.destroy();
          }
          return;
        }
      }
      this.sprite.spriteFrame = this.frames[this.frameIdx];
    }
  }
}
