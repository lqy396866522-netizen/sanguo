import { assetManager, AudioClip, AudioSource, Node } from 'cc';

/**
 * 轻量音效与 BGM 管理器，直接复用保留的 assets/bundles/audio 分包
 */
export class AudioManager {
  private static _inst: AudioManager | null = null;
  static get inst(): AudioManager {
    if (!this._inst) this._inst = new AudioManager();
    return this._inst;
  }

  private bgmSource: AudioSource | null = null;
  private sfxSource: AudioSource | null = null;
  private clips = new Map<string, AudioClip>();
  private loading = false;
  private currentBgm = '';
  muted = false;
  bgmEnabled = true;
  sfxEnabled = true;

  setMuted(muted: boolean): void {
    this.muted = muted;
    this.applySettings(!muted, !muted);
  }

  applySettings(musicEnabled: boolean, sfxEnabled: boolean): void {
    this.bgmEnabled = musicEnabled;
    this.sfxEnabled = sfxEnabled;
    this.muted = !musicEnabled && !sfxEnabled;
    if (!this.bgmSource) return;
    if (!musicEnabled) {
      if (this.bgmSource.playing) {
        this.bgmSource.stop();
      }
    } else if (this.currentBgm) {
      this.playBgm(this.currentBgm);
    }
  }

  init(hostNode: Node): void {
    if (this.bgmSource) return;
    const bgmNode = new Node('BgmSource');
    hostNode.addChild(bgmNode);
    this.bgmSource = bgmNode.addComponent(AudioSource);
    this.bgmSource.loop = true;
    this.bgmSource.volume = 0.45;

    const sfxNode = new Node('SfxSource');
    hostNode.addChild(sfxNode);
    this.sfxSource = sfxNode.addComponent(AudioSource);
    this.sfxSource.loop = false;
    this.sfxSource.volume = 0.7;

    this.preloadBundle();
  }

  private preloadBundle(): void {
    if (this.loading) return;
    this.loading = true;
    assetManager.loadBundle('audio', (err, bundle) => {
      if (err || !bundle) return;
      bundle.loadDir('./', AudioClip, (_e, assets) => {
        if (!assets) return;
        for (const clip of assets) {
          this.clips.set(clip.name, clip);
        }
        if (this.currentBgm) {
          this.playBgm(this.currentBgm);
        }
      });
    });
  }

  playBgm(name: string): void {
    this.currentBgm = name;
    if (this.muted || !this.bgmEnabled || !this.bgmSource) return;
    const clip = this.clips.get(name);
    if (!clip) return;
    if (this.bgmSource.clip === clip && this.bgmSource.playing) return;
    this.bgmSource.stop();
    this.bgmSource.clip = clip;
    this.bgmSource.play();
  }

  playSfx(name?: string, volume = 0.7): void {
    if (this.muted || !this.sfxEnabled || !name || !this.sfxSource) return;
    const clip = this.clips.get(name);
    if (!clip) return;
    this.sfxSource.playOneShot(clip, volume);
  }
}
