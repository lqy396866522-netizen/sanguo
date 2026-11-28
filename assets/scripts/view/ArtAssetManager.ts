import {
  AssetManager,
  assetManager,
  Graphics,
  ImageAsset,
  Layers,
  Node,
  resources,
  Sprite,
  SpriteFrame,
  Texture2D,
  UITransform,
} from 'cc';

export type ArtScope = 'resources' | 'art_battle';

/**
 * 统一美术资产加载器：
 * - 首包图片放 assets/resources/art/（scope = 'resources'）
 * - 战斗/英雄/怪物/VFX 放 assets/bundles/art_battle/（scope = 'art_battle'，支持 OSS 远程分包）
 * - 缺图时静默返回 null，上层自动回退程序化绘制，永不报错崩溃
 */
export class ArtAssetManager {
  private static _inst: ArtAssetManager | null = null;
  static get inst(): ArtAssetManager {
    if (!this._inst) this._inst = new ArtAssetManager();
    return this._inst;
  }

  private bundleCache = new Map<string, AssetManager.Bundle>();
  private bundlePending = new Map<string, Promise<AssetManager.Bundle | null>>();
  private frameCache = new Map<string, SpriteFrame | null>();
  private textureCache = new Map<string, Texture2D | null>();

  private getBundle(name: string): Promise<AssetManager.Bundle | null> {
    const cached = this.bundleCache.get(name);
    if (cached) return Promise.resolve(cached);
    const pend = this.bundlePending.get(name);
    if (pend) return pend;

    const p = new Promise<AssetManager.Bundle | null>((resolve) => {
      assetManager.loadBundle(name, (err, bundle) => {
        this.bundlePending.delete(name);
        if (err || !bundle) {
          resolve(null);
          return;
        }
        this.bundleCache.set(name, bundle);
        resolve(bundle);
      });
    });
    this.bundlePending.set(name, p);
    return p;
  }

  /** 加载单张 SpriteFrame（path 不带扩展名，如 'art/hall/bg_hall_main' 或 'env/bg_battle_ch1'） */
  async loadSpriteFrame(scope: ArtScope, path: string): Promise<SpriteFrame | null> {
    const key = `${scope}:${path}`;
    if (this.frameCache.has(key)) return this.frameCache.get(key) ?? null;

    const loader = scope === 'resources' ? resources : await this.getBundle(scope);
    if (!loader) {
      this.frameCache.set(key, null);
      return null;
    }

    // 1. 优先尝试 /spriteFrame 子资产（Cocos 编辑器标准导入）
    const sf = await new Promise<SpriteFrame | null>((resolve) => {
      loader.load(`${path}/spriteFrame`, SpriteFrame, (err, asset) => {
        if (!err && asset) {
          resolve(asset);
          return;
        }
        // 2. 回退直接加载 ImageAsset 动态封装为 SpriteFrame
        loader.load(path, ImageAsset, (err2, img) => {
          if (!err2 && img) {
            resolve(SpriteFrame.createWithImage(img));
            return;
          }
          resolve(null);
        });
      });
    });

    this.frameCache.set(key, sf);
    return sf;
  }

  /** 加载 Texture2D（用于雪碧图抽帧切割） */
  async loadTexture(scope: ArtScope, path: string): Promise<Texture2D | null> {
    const key = `${scope}:${path}`;
    if (this.textureCache.has(key)) return this.textureCache.get(key) ?? null;

    const loader = scope === 'resources' ? resources : await this.getBundle(scope);
    if (!loader) {
      this.textureCache.set(key, null);
      return null;
    }

    const tex = await new Promise<Texture2D | null>((resolve) => {
      loader.load(`${path}/texture`, Texture2D, (err, asset) => {
        if (!err && asset) {
          resolve(asset);
          return;
        }
        loader.load(path, ImageAsset, (err2, img) => {
          if (!err2 && img) {
            const t = new Texture2D();
            t.image = img;
            resolve(t);
            return;
          }
          resolve(null);
        });
      });
    });

    this.textureCache.set(key, tex);
    return tex;
  }

  /**
   * 将图片挂载到目标节点的 Sprite 上（自动防节点已销毁）
   * 关键防护：Cocos 3.8 同节点不能共存 Graphics 与 Sprite，若目标已有 Graphics 则自动在子节点挂 Sprite
   */
  async applyToNode(
    node: Node,
    scope: ArtScope,
    path: string,
    onLoaded?: (sprite: Sprite) => void,
  ): Promise<boolean> {
    const sf = await this.loadSpriteFrame(scope, path);
    if (!sf || !node || !node.isValid) return false;

    let target = node;
    if (node.getComponent(Graphics)) {
      let child = node.getChildByName('_ArtImg');
      if (!child) {
        child = new Node('_ArtImg');
        child.layer = Layers.Enum.UI_2D;
        const srcUt = node.getComponent(UITransform);
        const ut = child.addComponent(UITransform);
        ut.setContentSize(srcUt ? srcUt.width : 100, srcUt ? srcUt.height : 100);
        node.insertChild(child, 0);
      }
      target = child;
    }

    const sp = target.getComponent(Sprite) ?? target.addComponent(Sprite);
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    sp.spriteFrame = sf;
    onLoaded?.(sp);
    return true;
  }

  /** 预加载首页关键底图 */
  preloadHall(): void {
    void this.loadSpriteFrame('resources', 'art/hall/bg_hall_main');
    void this.loadSpriteFrame('resources', 'art/hall/hall_stage_frame');
    for (let i = 1; i <= 4; i++) {
      void this.loadSpriteFrame('resources', `art/hall/hall_chapter_${i}`);
    }
  }

  /** 预加载战斗环境图与城墙 */
  preloadBattleEnv(chapter: number): void {
    const ch = Math.max(1, Math.min(4, chapter));
    void this.loadSpriteFrame('art_battle', `env/bg_battle_ch${ch}`);
    void this.loadSpriteFrame('art_battle', 'env/wall_main');
    void this.loadSpriteFrame('art_battle', 'env/wall_damaged');
  }
}
