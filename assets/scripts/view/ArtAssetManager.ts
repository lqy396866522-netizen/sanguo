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

const MAX_CONCURRENCY = 6;
const LOAD_TIMEOUT_MS = 12000;

/**
 * 统一美术资产加载器（性能优化版）：
 * - In-Flight 并发去重：同一资产同时被多个 UI 节点请求时复用同一 Promise
 * - 并发限流队列（max=6）+ 12s 超时保护：防止浏览器 HTTP/1.1 连接池被堵死导致图片加载失败
 * - getInfoWithPath 零请求拦截：缺失资产直接返回 null，不再发无效 HTTP 请求
 * - 瞬时网络失败不永久缓存 null，下次进入可自动重试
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
  private framePending = new Map<string, Promise<SpriteFrame | null>>();
  private textureCache = new Map<string, Texture2D | null>();
  private texturePending = new Map<string, Promise<Texture2D | null>>();

  private activeCount = 0;
  private taskQueue: Array<() => void> = [];

  constructor() {
    if (assetManager?.downloader) {
      assetManager.downloader.maxConcurrency = 8;
      assetManager.downloader.maxRequestsPerFrame = 8;
    }
  }

  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve) => {
      const run = () => {
        this.activeCount += 1;
        task()
          .then(resolve)
          .catch(() => resolve(null as T))
          .finally(() => {
            this.activeCount = Math.max(0, this.activeCount - 1);
            const next = this.taskQueue.shift();
            if (next) next();
          });
      };
      if (this.activeCount < MAX_CONCURRENCY) {
        run();
      } else {
        this.taskQueue.push(run);
      }
    });
  }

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

  private hasAssetInfo(loader: AssetManager.Bundle, path: string, type: unknown): boolean {
    if (typeof loader.getInfoWithPath !== 'function') return true;
    return Boolean(loader.getInfoWithPath(path, type as never));
  }

  /** 加载单张 SpriteFrame（path 不带扩展名） */
  async loadSpriteFrame(scope: ArtScope, path: string): Promise<SpriteFrame | null> {
    const key = `${scope}:${path}`;
    if (this.frameCache.has(key)) return this.frameCache.get(key) ?? null;
    const inflight = this.framePending.get(key);
    if (inflight) return inflight;

    const promise = (async (): Promise<SpriteFrame | null> => {
      const loader = scope === 'resources' ? resources : await this.getBundle(scope);
      if (!loader) return null;

      const hasSf = this.hasAssetInfo(loader, `${path}/spriteFrame`, SpriteFrame);
      const hasImg = hasSf ? false : this.hasAssetInfo(loader, path, ImageAsset);
      if (!hasSf && !hasImg) {
        this.frameCache.set(key, null);
        return null;
      }

      const result = await this.enqueue<SpriteFrame | null>(
        () =>
          new Promise<SpriteFrame | null>((resolve) => {
            let done = false;
            const timer = setTimeout(() => {
              if (!done) {
                done = true;
                resolve(null);
              }
            }, LOAD_TIMEOUT_MS);

            const finish = (sf: SpriteFrame | null) => {
              if (done) return;
              done = true;
              clearTimeout(timer);
              resolve(sf);
            };

            if (hasSf) {
              loader.load(`${path}/spriteFrame`, SpriteFrame, (err, asset) => {
                if (!err && asset) {
                  finish(asset);
                  return;
                }
                if (this.hasAssetInfo(loader, path, ImageAsset)) {
                  loader.load(path, ImageAsset, (err2, img) => {
                    finish(!err2 && img ? SpriteFrame.createWithImage(img) : null);
                  });
                } else {
                  finish(null);
                }
              });
            } else {
              loader.load(path, ImageAsset, (err2, img) => {
                finish(!err2 && img ? SpriteFrame.createWithImage(img) : null);
              });
            }
          }),
      );

      if (result) {
        this.frameCache.set(key, result);
      }
      return result;
    })().finally(() => {
      this.framePending.delete(key);
    });

    this.framePending.set(key, promise);
    return promise;
  }

  /** 加载 Texture2D（用于雪碧图抽帧切割） */
  async loadTexture(scope: ArtScope, path: string): Promise<Texture2D | null> {
    const key = `${scope}:${path}`;
    if (this.textureCache.has(key)) return this.textureCache.get(key) ?? null;
    const inflight = this.texturePending.get(key);
    if (inflight) return inflight;

    const promise = (async (): Promise<Texture2D | null> => {
      const loader = scope === 'resources' ? resources : await this.getBundle(scope);
      if (!loader) return null;

      const hasTex = this.hasAssetInfo(loader, `${path}/texture`, Texture2D);
      const hasImg = hasTex ? false : this.hasAssetInfo(loader, path, ImageAsset);
      if (!hasTex && !hasImg) {
        this.textureCache.set(key, null);
        return null;
      }

      const result = await this.enqueue<Texture2D | null>(
        () =>
          new Promise<Texture2D | null>((resolve) => {
            let done = false;
            const timer = setTimeout(() => {
              if (!done) {
                done = true;
                resolve(null);
              }
            }, LOAD_TIMEOUT_MS);

            const finish = (tex: Texture2D | null) => {
              if (done) return;
              done = true;
              clearTimeout(timer);
              resolve(tex);
            };

            if (hasTex) {
              loader.load(`${path}/texture`, Texture2D, (err, asset) => {
                if (!err && asset) {
                  finish(asset);
                  return;
                }
                if (this.hasAssetInfo(loader, path, ImageAsset)) {
                  loader.load(path, ImageAsset, (err2, img) => {
                    if (!err2 && img) {
                      const t = new Texture2D();
                      t.image = img;
                      finish(t);
                    } else {
                      finish(null);
                    }
                  });
                } else {
                  finish(null);
                }
              });
            } else {
              loader.load(path, ImageAsset, (err2, img) => {
                if (!err2 && img) {
                  const t = new Texture2D();
                  t.image = img;
                  finish(t);
                } else {
                  finish(null);
                }
              });
            }
          }),
      );

      if (result) {
        this.textureCache.set(key, result);
      }
      return result;
    })().finally(() => {
      this.texturePending.delete(key);
    });

    this.texturePending.set(key, promise);
    return promise;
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

  /** 预加载首页关键底图（仅预加载首屏立即可见图，避免抢占导航/功能图标并发） */
  preloadHall(): void {
    void this.loadSpriteFrame('resources', 'art/hall/bg_hall_main');
    void this.loadSpriteFrame('resources', 'art/hall/hall_stage_frame');
    void this.loadSpriteFrame('resources', 'art/hall/nav_bar_bg');
    void this.loadSpriteFrame('resources', 'art/hall/btn_challenge_main');
  }

  /** 预加载战斗环境图与城墙 */
  preloadBattleEnv(chapter: number): void {
    const ch = Math.max(1, Math.min(4, chapter));
    void this.loadSpriteFrame('art_battle', `env/bg_battle_ch${ch}`);
    void this.loadSpriteFrame('art_battle', 'env/wall_main');
    void this.loadSpriteFrame('art_battle', 'env/wall_damaged');
  }
}
