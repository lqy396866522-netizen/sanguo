import { Component, EventTouch, Graphics, Label, Node, Sprite, SpriteFrame, UITransform, Vec3, _decorator } from 'cc';
import { showRewardedVideo } from '../core/AdService.ts';
import {
  calcBattleStars,
  canOfferBattleRevive,
  diagnoseBattleDefeat,
  type DiagnosisRoute,
} from '../core/battle/BattleDiagnosis.ts';
import {
  BATTLE_HEIGHT,
  BATTLE_WIDTH,
  BattleWorld,
  HERO_Y,
  WALL_Y,
} from '../core/battle/BattleWorld.ts';
import { FACTION_META, HERO_MAP, ROLE_LABELS } from '../core/configs/HeroConfigs.ts';
import { LEGACY_KIND_TO_MONSTER_ID, resolveChapterSlotMonsters } from '../core/configs/MonsterConfigs.ts';
import { getChapterThemeIndex } from '../core/configs/StageConfigs.ts';
import { calcHeroAtk } from '../core/meta/GrowthSystem.ts';
import type { BattleEvent, CastVisualType, EnemyKind, StatusKind, TraitOffer } from '../core/types.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import {
  BreathMode,
  ButtonFX,
  ConfettiLayer,
  ExpOrbLayer,
  FloatStyle,
  FloatText,
  formatDamageNum,
  IdleBreath,
  ScreenShake,
} from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import { GuideTargetRegistry } from './GuideOverlay';
import {
  showBattlePauseMenuPopup,
  showDetailedBattleStatsPopup,
  showIrreversibleBattleConfirm,
  showSelectedTraitDetailPopup,
} from './BattleHudPopups';
import {
  showDefeatDiagnosisPopup,
  showReviveInterceptPopup,
  showVictoryResultPopup,
} from './BattleResultPopup';
import { parseSheetSpec, sliceTextureFrames, SpriteSheetPlayer } from './SpriteSheetPlayer';
import {
  attachShineSweep,
  bindThrottleClick,
  createButton,
  createLabel,
  createNode,
  destroyChildren,
  drawBox,
  formatNum,
  hexColor,
  RARITY_COLORS,
  showToast,
  TRAIT_COLORS,
} from './UIKit';

const { ccclass } = _decorator;

interface HeroAnimCtrl {
  player: SpriteSheetPlayer;
  idleFrames: SpriteFrame[] | null;
  attackFrames: SpriteFrame[] | null;
  attacking: boolean;
}

interface VisualFxItem {
  kind: string;
  castVisual: CastVisualType;
  x: number;
  y: number;
  tx: number;
  ty: number;
  radius: number;
  colorHex: string;
  isUlt: boolean;
  age: number;
  life: number;
}

const ENEMY_ATK_PATH: Record<EnemyKind, string> = {
  grunt: 'enemies/grunt_attack_4x2_6f',
  runner: 'enemies/runner_attack_4x2_6f',
  tank: 'enemies/tank_attack_4x2_6f',
  ranged: 'enemies/ranged_attack_4x2_8f',
  elite: 'enemies/elite_attack_4x2_8f',
  boss: 'enemies/boss_attack_4x2_8f',
};

interface EnemyNodeCtrl {
  node: Node;
  player: SpriteSheetPlayer;
  kind: EnemyKind;
  attacking: boolean;
  statusRow: Node;
  lastStatusKey: string;
}

const STATUS_DOT_COLOR: Partial<Record<StatusKind, string>> = {
  burn: '#F97316',
  poison: '#22C55E',
  vuln: '#F472B6',
  armor_break: '#38BDF8',
  slow: '#93C5FD',
  freeze: '#E0F2FE',
  stun: '#FDE047',
};

/**
 * V2 竖屏守城战斗表现层：
 * - 手自动大招双模式（默认自动；关闭自动时大招就绪脚底亮金环，短按英雄释放）
 * - 长按英雄（≥0.22s）实时绘制半透明攻击射程圆弧
 * - 三段式施法归属感演出（英雄身前聚气球 + 从人物身上射出的激光/流星轨迹 + 目标点 12 帧专属爆发）
 * - 4 大反应醒目飘字 + 敌怪血条旁 9 状态徽章 + 48+5 分级词条弹窗
 */
export interface BattleNavigationCallbacks {
  onExit: () => void;
  onReplay?: (stageId: number) => void;
  onNextStage?: (nextStageId: number) => void;
  onRoute?: (route: DiagnosisRoute) => void;
}

@ccclass('BattleView')
export class BattleView extends Component {
  private store!: PlayerStore;
  private world!: BattleWorld;
  private onExit!: () => void;
  private navCb?: BattleNavigationCallbacks;

  private speedMult = 1;
  private paused = false;
  private showDpsPanel = true;
  private autoPerk = false;
  private autoBtnNode!: Node;
  private perkAutoTimer: ReturnType<typeof setInterval> | null = null;
  /** M4-4.3：开局守城兵提示，布局完成后展示 */
  private pendingStartToast = '';

  // 长按查射程状态
  private holdingSlot = -1;
  private holdTimer = 0;
  private showingRangeSlot = -1;

  private fieldNode!: Node;
  private fieldGfx!: Graphics;
  private wallSpriteNode!: Node;
  private wallIsDamaged = false;
  private enemyNodeLayer!: Node;
  private vfxNodeLayer!: Node;
  private floatLayer!: Node;
  private modalLayer!: Node;
  private expOrbLayer!: ExpOrbLayer;

  private enemyMoveFrames = new Map<EnemyKind, SpriteFrame[]>();
  private monsterMoveFrames = new Map<string, SpriteFrame[]>();
  private enemyAtkFrames = new Map<EnemyKind, SpriteFrame[]>();
  private statusFrames = new Map<StatusKind, SpriteFrame>();
  private enemyCtrls = new Map<number, EnemyNodeCtrl>();

  private lblStage!: Label;
  private lblWave!: Label;
  private lblLevel!: Label;
  private lblWallHp!: Label;
  private lblSpeed!: Label;
  private lblAuto!: Label;
  private lblFocusStatus!: Label;
  private lblCommand!: Label;
  private lordSkillBtns: Array<{ btn: Node; lbl: Label }> = [];
  private lblDpsBody!: Label;
  private lblTraits!: Label;
  private traitPanelNode!: Node;
  private traitListWrap!: Node;
  private lblTraitToggle!: Label;
  private lastTraitsSig = '';
  private bossBarNode!: Node;
  private bossBarGfx!: Graphics;
  private lblBossName!: Label;
  private expBarGfx!: Graphics;
  private wallBarGfx!: Graphics;
  private heroCdLabels: Label[] = [];
  private heroUltLabels: Label[] = [];
  private heroAnims: HeroAnimCtrl[] = [];

  private fxList: VisualFxItem[] = [];
  private hudRefreshTimer = 0;
  private settled = false;

  /** 普攻弹道双模式对比：sprite=2x2抽帧贴图序列动画，vector=纯代码矢量刀气/箭矢/拖尾 */
  private projectileMode: 'sprite' | 'vector' = 'sprite';
  private projLayer!: Node;
  private projPool: Array<{ node: Node; player: SpriteSheetPlayer; kind: string }> = [];
  private projFrameSheets: Record<string, SpriteFrame[]> = {};
  private lblProjMode!: Label;

  init(
    store: PlayerStore,
    stageId: number,
    onExitOrNav: (() => void) | BattleNavigationCallbacks,
  ): void {
    this.store = store;
    if (typeof onExitOrNav === 'function') {
      this.onExit = onExitOrNav;
      this.navCb = { onExit: onExitOrNav };
    } else {
      this.onExit = onExitOrNav.onExit;
      this.navCb = onExitOrNav;
    }
    const wall = store.getWallStats();
    this.speedMult = store.setBattleSpeed(store.data.settings?.speed ?? 1);
    this.autoPerk = Boolean(store.data.settings?.autoPerk);
    const autoUltInit = store.data.settings?.autoUlt ?? store.data.settings?.autoBattle ?? true;
    const master = store.getHeroMasterSummary();
    // M4-4.3 守城兵：开局扣兵并转城墙护盾
    const troops = store.consumeTroopsForBattle();
    this.world = new BattleWorld({
      stageId,
      teamSaves: store.getTeamHeroSaves(),
      bonds: store.getTeamBonds(),
      loreBonds: store.getLoreBondSummary(),
      codexAtkPct: store.getCodexSummary().factionAtkPct,
      masterBonus: { atkPct: master.totalAtkPct, critRate: master.totalCritRate, critDmg: master.totalCritDmg },
      lordSkills: store.getLordSkills(),
      wallMaxHp: wall.maxHp,
      wallDamageReduce: wall.damageReduce,
      heroAtkCalculator: calcHeroAtk,
      autoUlt: autoUltInit,
      research: store.getResearchBattleBonus(),
      startWallShieldPct: troops.shieldPct,
    });
    if (troops.troopCount > 0) {
      this.pendingStartToast = `携带守城兵 ${troops.troopCount}，开局护盾 +${(troops.shieldPct * 100).toFixed(1)}%`;
    }

    FloatText.warmup(24);
    ArtAssetManager.inst.preloadBattleEnv(this.world.stage.chapter);
    this.preloadEnemyAndStatusArt();
    AudioManager.inst.playBgm('bgm_battle');
    this.buildLayout();
    if (this.pendingStartToast) {
      showToast(this.modalLayer, this.pendingStartToast);
      this.pendingStartToast = '';
    }
    this.refreshHud();
  }

  private preloadEnemyAndStatusArt(): void {
    // 按当前关卡波次实际会出现的敌怪按需预加载，避免一次拉取全部 26 张怪图堵死浏览器连接池
    const neededKinds = new Set<EnemyKind>(['grunt']);
    const neededMonsters = new Set<string>();
    const ch = this.world.stage.chapter;

    for (const w of this.world.stage.waves) {
      if (w.groups) {
        for (const g of w.groups) {
          neededKinds.add(g.kind);
          if (g.monsterId) {
            neededMonsters.add(g.monsterId);
          } else if (g.slot) {
            for (const mid of resolveChapterSlotMonsters(ch, g.slot)) neededMonsters.add(mid);
          } else {
            neededMonsters.add(LEGACY_KIND_TO_MONSTER_ID[g.kind]);
          }
        }
      }
      if (w.hasElite) neededKinds.add('elite');
      if (w.hasBoss) neededKinds.add('boss');
    }

    for (const k of neededKinds) {
      const mPath = `enemies/${k}_move_4x2_8f`;
      void ArtAssetManager.inst.loadTexture('art_battle', mPath).then((tex) => {
        if (tex) this.enemyMoveFrames.set(k, sliceTextureFrames(`art_battle:${mPath}`, tex, parseSheetSpec(mPath)));
      });
      const aPath = ENEMY_ATK_PATH[k];
      void ArtAssetManager.inst.loadTexture('art_battle', aPath).then((tex) => {
        if (tex) this.enemyAtkFrames.set(k, sliceTextureFrames(`art_battle:${aPath}`, tex, parseSheetSpec(aPath)));
      });
    }

    const legacySprites = new Set(['M03', 'M06', 'M09', 'M14', 'M19', 'M20']);
    for (const mid of neededMonsters) {
      if (legacySprites.has(mid)) continue;
      const mPath = `enemies/enemy_${mid}_2x2_4f`;
      void ArtAssetManager.inst.loadTexture('art_battle', mPath).then((tex) => {
        if (tex) this.monsterMoveFrames.set(mid, sliceTextureFrames(`art_battle:${mPath}`, tex, parseSheetSpec(mPath)));
      });
    }
    const statuses: StatusKind[] = ['burn', 'poison', 'vuln', 'armor_break', 'slow', 'freeze', 'stun'];
    for (const s of statuses) {
      void ArtAssetManager.inst.loadSpriteFrame('art_battle', `status/status_${s}`).then((sf) => {
        if (sf) this.statusFrames.set(s, sf);
      });
    }
  }

  private toFieldLocal(bx: number, by: number): { x: number; y: number } {
    return { x: bx - BATTLE_WIDTH / 2, y: by - BATTLE_HEIGHT / 2 };
  }

  private buildLayout(): void {
    destroyChildren(this.node);

    // 1. 全屏章节俯视角背景
    const bg = createNode('BattleBg', 750, 1334, this.node, 0, 0);
    drawBox(bg, 750, 1334, '#0B1020', 0);
    void ArtAssetManager.inst.applyToNode(
      bg,
      'art_battle',
      `env/bg_battle_ch${getChapterThemeIndex(this.world.stage.chapter)}`,
    );

    // 2. 战斗容器 + ScreenShake + 点击敌怪集火号令
    this.fieldNode = createNode('BattleField', BATTLE_WIDTH, BATTLE_HEIGHT, this.node, 0, -40);
    this.fieldNode.addComponent(ScreenShake);
    this.fieldNode.on(Node.EventType.TOUCH_END, (e: EventTouch) => this.handleFieldTapFocus(e));

    const wallYLocal = this.toFieldLocal(0, WALL_Y).y;
    this.wallSpriteNode = createNode('WallSprite', 750, 210, this.fieldNode, 0, wallYLocal - 12);
    void ArtAssetManager.inst.applyToNode(this.wallSpriteNode, 'art_battle', 'env/wall_main');

    this.enemyNodeLayer = createNode('EnemyNodeLayer', BATTLE_WIDTH, BATTLE_HEIGHT, this.fieldNode, 0, 0);
    this.enemyCtrls.clear();

    const gfxNode = createNode('EntityGfx', BATTLE_WIDTH, BATTLE_HEIGHT, this.fieldNode, 0, 0);
    this.fieldGfx = gfxNode.addComponent(Graphics);

    this.projLayer = createNode('ProjectileLayer', BATTLE_WIDTH, BATTLE_HEIGHT, this.fieldNode, 0, 0);
    this.projPool = [];
    for (const kind of ['slash', 'axe', 'arrow', 'fire', 'ghost', 'charm'] as const) {
      const sheetPath = `projectiles/proj_${kind}_2x2_4f`;
      void ArtAssetManager.inst.loadTexture('art_battle', sheetPath).then((tex) => {
        if (!tex || !this.node.isValid) return;
        this.projFrameSheets[kind] = sliceTextureFrames(`art_battle:${sheetPath}`, tex, parseSheetSpec(sheetPath));
      });
    }

    this.vfxNodeLayer = createNode('VfxNodeLayer', BATTLE_WIDTH, BATTLE_HEIGHT, this.fieldNode, 0, 0);
    const orbNode = createNode('ExpOrbRoot', 750, 1334, this.node, 0, 0);
    this.expOrbLayer = new ExpOrbLayer(orbNode, new Vec3(0, 570, 0), () => {});

    this.floatLayer = createNode('FloatLayer', 750, 1334, this.node, 0, 0);

    // 3. 底部 5 名英雄交错双排站位（槽位 0/2/4 靠城墙前沿，1/3 错落靠后，拉开纵深避免拥挤）
    this.heroCdLabels = [];
    this.heroUltLabels = [];
    this.heroAnims = [];
    for (const h of this.world.heroes) {
      const spreadX = BATTLE_WIDTH / 2 + (h.x - BATTLE_WIDTH / 2) * 1.08;
      const staggerY = h.slotIndex % 2 === 0 ? HERO_Y + 38 : HERO_Y - 22;
      const p = this.toFieldLocal(spreadX, staggerY);
      const badge = createNode(`HeroBadge_${h.slotIndex}`, 112, 124, this.fieldNode, p.x, p.y);
      drawBox(badge, 100, 102, '#111827', 16, RARITY_COLORS[h.config.rarity], 2.5, 220);

      const actorNode = createNode('Actor', 152, 152, badge, 0, 22);
      const sheet = actorNode.addComponent(SpriteSheetPlayer);
      const ctrl: HeroAnimCtrl = { player: sheet, idleFrames: null, attackFrames: null, attacking: false };
      this.heroAnims.push(ctrl);

      const factionLbl = createLabel(
        `${FACTION_META[h.config.faction].name}·${ROLE_LABELS[h.config.role]}`,
        12,
        FACTION_META[h.config.faction].colorHex,
        badge,
        0,
        40,
      );
      const nameLbl = createLabel(h.config.name, 18, '#FFFFFF', badge, 0, 12);
      const skLbl = createLabel('技 0.0s', 13, '#7DD3FC', badge, 0, -24);
      const ultLbl = createLabel('大 0.0s', 13, '#FDE047', badge, 0, -44);
      this.heroCdLabels.push(skLbl);
      this.heroUltLabels.push(ultLbl);

      // 触摸交互：长按 ≥0.22s 显示射程圈；短按在手动模式下触发大招
      const slot = h.slotIndex;
      badge.on(Node.EventType.TOUCH_START, () => {
        this.holdingSlot = slot;
        this.holdTimer = 0;
      });
      badge.on(Node.EventType.TOUCH_END, () => {
        const wasLongPress = this.showingRangeSlot === slot;
        this.holdingSlot = -1;
        this.showingRangeSlot = -1;
        if (!wasLongPress && !this.world.autoUlt) {
          if (this.world.triggerManualUlt(slot)) {
            AudioManager.inst.playSfx('sfx_click', 0.7);
          }
        }
      });
      badge.on(Node.EventType.TOUCH_CANCEL, () => {
        this.holdingSlot = -1;
        this.showingRangeSlot = -1;
      });

      const idlePath = `heroes/hero_${h.config.id}_idle_4x2_8f`;
      const atkPath = `heroes/hero_${h.config.id}_attack_4x2_8f`;
      void ArtAssetManager.inst.loadTexture('art_battle', idlePath).then((tex) => {
        if (!tex || !badge.isValid) return;
        ctrl.idleFrames = sliceTextureFrames(`art_battle:${idlePath}`, tex, parseSheetSpec(idlePath));
        sheet.playFrames(ctrl.idleFrames, { fps: 9, loop: true });
        const g = badge.getComponent(Graphics);
        if (g) g.clear();
        factionLbl.node.active = false;
        nameLbl.node.setPosition(0, -46, 0);
        nameLbl.fontSize = 16;
        skLbl.node.setPosition(-30, -64, 0);
        ultLbl.node.setPosition(30, -64, 0);
        const ut = actorNode.getComponent(UITransform);
        if (ut) ut.setContentSize(156, 156);
      });
      void ArtAssetManager.inst.loadTexture('art_battle', atkPath).then((tex) => {
        if (!tex || !badge.isValid) return;
        ctrl.attackFrames = sliceTextureFrames(`art_battle:${atkPath}`, tex, parseSheetSpec(atkPath));
      });

      const breath = actorNode.addComponent(IdleBreath);
      breath.mode = BreathMode.Scale;
      breath.amp = 0.025;
      breath.period = 2.2;
    }

    // 4. 城墙血条
    const wallBarNode = createNode('WallBar', 560, 26, this.fieldNode, 0, wallYLocal + 16);
    this.wallBarGfx = wallBarNode.addComponent(Graphics);
    this.lblWallHp = createLabel('', 18, '#FFFFFF', wallBarNode, 0, 0);

    // 5. 顶部 HUD（含可点击【天时】胶囊）
    const topHud = createNode('TopHud', 710, 140, this.node, 0, 565);
    drawBox(topHud, 710, 140, '#0F172A', 18, '#D97706', 2, 210);
    this.lblStage = createLabel(this.world.stage.name, 26, '#FDE047', topHud, -40, 42);

    const weatherBtn = createNode('BtnWeather', 136, 36, topHud, 268, 42);
    drawBox(weatherBtn, 136, 36, '#1E293B', 18, this.world.weather.colorHex, 2, 230);
    createLabel(`天时·${this.world.weather.name}`, 17, this.world.weather.colorHex, weatherBtn, 0, 0, 128);
    bindThrottleClick(weatherBtn, () => this.showWeatherDetailOverlay());

    const expBg = createNode('ExpBar', 520, 22, topHud, 0, 5);
    this.expBarGfx = expBg.addComponent(Graphics);
    this.lblLevel = createLabel('Lv.1', 18, '#FFFFFF', topHud, 0, 5);
    this.lblWave = createLabel(`第 1/${this.world.totalWaves} 波`, 20, '#E2E8F0', topHud, 0, -34);

    // 右下角集火号令状态胶囊
    const focusChip = createNode('FocusStatusChip', 152, 36, this.node, 268, -280);
    drawBox(focusChip, 152, 36, '#2B1408', 18, '#F59E0B', 1.8, 215);
    this.lblFocusStatus = createLabel('集火:就绪', 16, '#FEF08A', focusChip, 0, 0, 144);

    // M3-3.5 左下角军令条与 3 主公技快捷栏
    const cmdChip = createNode('CommandChip', 124, 36, this.node, -282, -280);
    drawBox(cmdChip, 124, 36, '#1E1B4B', 18, '#818CF8', 1.8, 215);
    this.lblCommand = createLabel('军令 30', 16, '#C7D2FE', cmdChip, 0, 0, 116);

    this.lordSkillBtns = [];
    this.world.lordSkillSlots.forEach((slot, idx) => {
      const bx = -146 + idx * 106;
      const btn = createNode(`LordSkillBtn_${slot.id}`, 98, 42, this.node, bx, -280);
      btn.addComponent(ButtonFX);
      drawBox(btn, 98, 42, '#2B1408', 12, slot.colorHex, 1.8, 220);
      const lbl = createLabel(`${slot.shortName}(${slot.costCommand})`, 14, '#FEF08A', btn, 0, 0, 92);
      bindThrottleClick(btn, () => {
        if (!this.world || this.paused) return;
        const res = this.world.castLordSkill(slot.id);
        if (res.ok) {
          AudioManager.inst.playSfx('sfx_ult', 0.8);
          showToast(this.modalLayer, res.message);
          this.refreshHud();
        } else {
          showToast(this.modalLayer, res.message);
        }
      });
      this.lordSkillBtns.push({ btn, lbl });
    });

    // 5.5 顶部 Boss 专属狂暴大血条（Boss 入场自动显示，≤30% 血亮红狂暴，死亡隐藏）
    this.bossBarNode = createNode('BossHpBarRoot', 560, 52, this.node, 0, 466);
    drawBox(this.bossBarNode, 560, 52, '#2B0D0D', 14, '#EF4444', 2.2, 230);
    const bossGfxNode = createNode('BossFill', 524, 18, this.bossBarNode, 0, -10);
    this.bossBarGfx = bossGfxNode.addComponent(Graphics);
    this.lblBossName = createLabel('', 18, '#FEF08A', this.bossBarNode, 0, 12, 530);
    this.bossBarNode.active = false;

    // 6. 左侧悬浮栏（退出确认 / 倍速x3解锁 / 详细战报 / 自动分项 / 完整暂停菜单）
    const leftBar = createNode('LeftBar', 84, 390, this.node, -318, 280);
    createButton('退出', 76, 46, '#7F1D1D', '#FCA5A5', leftBar, 0, 156, () => {
      const prevPaused = this.paused;
      this.paused = true;
      showIrreversibleBattleConfirm(
        this.modalLayer,
        '确认退出战斗？',
        '退出将视为放弃，本局无任何奖励（不扣资源），确定退出？',
        '确认退出',
        () => this.onExit(),
        () => {
          this.paused = prevPaused;
        },
      );
    }, 18);

    const speedBtn = createButton(`x${this.speedMult}`, 76, 46, '#1E3A8A', '#93C5FD', leftBar, 0, 96, () => {
      const unlockedHigh = this.store.isSpeed3Unlocked();
      let next: 1 | 2 | 3 | 6 =
        this.speedMult === 1 ? 2 : this.speedMult === 2 ? 3 : this.speedMult === 3 ? 6 : 1;
      if (next > 2 && !unlockedHigh) {
        showToast(this.modalLayer, '通关 1-5 或达到 VIP1 解锁 3/6 倍速');
        next = 1;
      }
      this.speedMult = this.store.setBattleSpeed(next);
      this.lblSpeed.string = `x${this.speedMult}`;
    }, 20);
    this.lblSpeed = speedBtn.getComponentInChildren(Label)!;

    createButton('战报', 76, 46, '#312E81', '#A5B4FC', leftBar, 0, 36, () => {
      const prevPaused = this.paused;
      this.paused = true;
      showDetailedBattleStatsPopup(this.modalLayer, this.world, () => {
        this.paused = prevPaused;
      });
    }, 18);

    this.autoBtnNode = createNode('AutoBtn', 76, 46, leftBar, 0, -24);
    this.lblAuto = createLabel('自动:开', 15, '#FFFFFF', this.autoBtnNode, 0, 0, 72);
    this.refreshAutoBtnVisual();

    let autoLongTimer: ReturnType<typeof setTimeout> | null = null;
    let autoLongTriggered = false;
    const clearAutoLong = () => {
      if (autoLongTimer) {
        clearTimeout(autoLongTimer);
        autoLongTimer = null;
      }
    };
    this.autoBtnNode.on(Node.EventType.TOUCH_START, () => {
      autoLongTriggered = false;
      clearAutoLong();
      autoLongTimer = setTimeout(() => {
        autoLongTriggered = true;
        AudioManager.inst.playSfx('sfx_click', 0.7);
        this.showAutoConfigOverlay();
      }, 500);
    });
    this.autoBtnNode.on(Node.EventType.TOUCH_END, () => {
      clearAutoLong();
      if (autoLongTriggered) return;
      AudioManager.inst.playSfx('sfx_click', 0.7);
      const anyOn = this.autoPerk || this.world.autoUlt;
      const next = !anyOn;
      this.autoPerk = next;
      this.world.setAutoUlt(next);
      this.store.setBattleAutoConfig(this.autoPerk, this.world.autoUlt);
      this.refreshAutoBtnVisual();
      showToast(this.modalLayer, next ? '已开启：自动选词条 + 自动大招（长按可分项配置）' : '已切换为全手动模式（长按可分项配置）');
    });
    this.autoBtnNode.on(Node.EventType.TOUCH_CANCEL, clearAutoLong);

    createButton('暂停', 76, 46, '#334155', '#94A3B8', leftBar, 0, -84, () => {
      this.paused = true;
      showBattlePauseMenuPopup(this.modalLayer, this.store, {
        onResume: () => {
          this.paused = false;
        },
        onReplay: () => {
          if (this.navCb?.onReplay) this.navCb.onReplay(this.world.stage.id);
          else this.onExit();
        },
        onExit: () => this.onExit(),
      });
    }, 18);

    const projBtn = createNode('BtnProjMode', 84, 42, leftBar, 0, -138);
    drawBox(projBtn, 84, 42, '#1E293B', 10, '#38BDF8', 1.8, 225);
    this.lblProjMode = createLabel('弹道:贴图', 14, '#7DD3FC', projBtn, 0, 0, 80);
    bindThrottleClick(projBtn, () => {
      this.projectileMode = this.projectileMode === 'sprite' ? 'vector' : 'sprite';
      this.lblProjMode.string = this.projectileMode === 'sprite' ? '弹道:贴图' : '弹道:矢量';
      showToast(
        this.modalLayer,
        this.projectileMode === 'sprite' ? '已切换：抽帧贴图弹道动画（2×2序列帧）' : '已切换：矢量弹道动画（刀气/羽箭/拖尾）',
      );
    });

    // 7. 实时 DPS 排行榜
    const dpsPanel = createNode('DpsPanel', 250, 206, this.node, -142, 310);
    drawBox(dpsPanel, 250, 206, '#0F172A', 14, '#475569', 1.5, 195);
    createLabel('实时伤害占比', 17, '#FBBF24', dpsPanel, 0, 80);
    this.lblDpsBody = createLabel('', 15, '#E2E8F0', dpsPanel, 0, -12, 232, Label.HorizontalAlign.LEFT);

    // 8. 右侧已选词条面板（支持折叠持久化 + 点击单条看详情）
    this.traitPanelNode = createNode('TraitPanel', 162, 310, this.node, 286, 236);
    const collapseBtn = createNode('TraitToggleBtn', 158, 36, this.traitPanelNode, 0, 136);
    drawBox(collapseBtn, 158, 36, '#0F172A', 10, '#4ADE80', 1.5, 220);
    this.lblTraitToggle = createLabel('已选词条 ▲', 15, '#4ADE80', collapseBtn, 0, 0, 150);
    bindThrottleClick(collapseBtn, () => {
      this.store.toggleCollapsePerkPanel();
      this.lastTraitsSig = '';
      this.refreshHud();
    });

    this.traitListWrap = createNode('TraitListWrap', 158, 266, this.traitPanelNode, 0, -18);
    drawBox(this.traitListWrap, 158, 266, '#0F172A', 12, '#334155', 1.5, 185);
    this.lblTraits = createLabel('升级解锁词条', 14, '#CBD5E1', this.traitListWrap, 0, 0, 142);

    this.modalLayer = createNode('ModalLayer', 750, 1334, this.node, 0, 0);
  }

  update(dt: number): void {
    if (!this.world) return;

    // 长按 0.22 秒触发攻击范围显示
    if (this.holdingSlot >= 0) {
      this.holdTimer += dt;
      if (this.holdTimer >= 0.22) {
        this.showingRangeSlot = this.holdingSlot;
      }
    }

    if (!this.paused && this.world.status === 'running') {
      const safeFrameDt = Math.min(dt, 0.1);
      const scaled = safeFrameDt * this.speedMult;
      const steps = Math.max(1, Math.ceil(scaled / 0.033));
      const subDt = scaled / steps;
      for (let i = 0; i < steps; i++) {
        this.world.step(subDt);
        if (this.world.status !== 'running') break;
      }
      this.consumeEvents(this.world.drainEvents());
    }

    this.expOrbLayer?.update(dt);
    this.updateVisualFx(dt);
    this.renderField();

    this.hudRefreshTimer += dt;
    if (this.hudRefreshTimer >= 0.12) {
      this.hudRefreshTimer = 0;
      this.refreshHud();
    }
  }

  private consumeEvents(events: BattleEvent[]): void {
    for (const ev of events) {
      switch (ev.type) {
        case 'damage': {
          const p = this.toFieldLocal(ev.x, ev.y);
          const worldPos = this.fieldNode.worldPosition.clone().add3f(p.x, p.y + 18, 0);
          const style = ev.isUlt ? FloatStyle.superCrit : ev.isCrit ? FloatStyle.crit : FloatStyle.normal;
          FloatText.show(this.floatLayer, worldPos, formatDamageNum(ev.amount), style);
          break;
        }
        case 'reaction': {
          const p = this.toFieldLocal(ev.x, ev.y);
          const worldPos = this.fieldNode.worldPosition.clone().add3f(p.x, p.y + 42, 0);
          const txt = ev.damage > 0 ? `${ev.label} ${formatDamageNum(ev.damage)}` : ev.label;
          FloatText.show(this.floatLayer, worldPos, txt, FloatStyle.levelUp);
          break;
        }
        case 'enemy_kill': {
          const p = this.toFieldLocal(ev.x, ev.y);
          this.expOrbLayer?.spawn(p.x, p.y - 40, ev.exp, ev.kind === 'boss' ? 6 : ev.kind === 'elite' ? 3 : 1);
          break;
        }
        case 'hero_attack': {
          this.playHeroAttackAnim(ev.slotIndex);
          break;
        }
        case 'skill_cast': {
          AudioManager.inst.playSfx(ev.sfx ?? 'sfx_slash', ev.isUlt ? 0.85 : 0.55);
          this.playHeroAttackAnim(ev.slotIndex);
          this.fxList.push({
            kind: ev.kind,
            castVisual: ev.castVisual,
            x: ev.x,
            y: ev.y,
            tx: ev.targetX,
            ty: ev.targetY,
            radius: ev.radius,
            colorHex: ev.colorHex,
            isUlt: ev.isUlt,
            age: 0,
            life: ev.isUlt ? 0.72 : 0.42,
          });
          if (ev.isUlt) {
            ScreenShake.play(10, 0.28);
            const hp = this.toFieldLocal(ev.x, HERO_Y + 135);
            const wp = this.fieldNode.worldPosition.clone().add3f(hp.x, hp.y, 0);
            FloatText.show(this.floatLayer, wp, `【${ev.skillName}】`, FloatStyle.levelUp);
            this.trySpawnHeroVfxSheet(ev.heroId, ev.targetX, ev.targetY, true);
          } else {
            this.trySpawnHeroVfxSheet(ev.heroId, ev.targetX, ev.targetY, false);
          }
          break;
        }
        case 'wall_hit': {
          AudioManager.inst.playSfx('sfx_wall_hit', 0.5);
          ScreenShake.play(4, 0.12);
          if (!this.wallIsDamaged && ev.wallHp / Math.max(1, ev.wallMaxHp) < 0.4) {
            this.wallIsDamaged = true;
            void ArtAssetManager.inst.applyToNode(this.wallSpriteNode, 'art_battle', 'env/wall_damaged');
          }
          break;
        }
        case 'wall_heal': {
          if (ev.amount > 0 || ev.shield > 0) {
            const p = this.toFieldLocal(BATTLE_WIDTH / 2, WALL_Y + 45);
            const wp = this.fieldNode.worldPosition.clone().add3f(p.x, p.y, 0);
            FloatText.show(this.floatLayer, wp, `+${formatDamageNum(ev.amount + ev.shield)}`, FloatStyle.heal);
          }
          break;
        }
        case 'wave_start': {
          if (ev.hasBoss) {
            AudioManager.inst.playBgm('bgm_boss');
          }
          if (ev.bannerText) {
            const wp = this.fieldNode.worldPosition.clone().add3f(0, 120, 0);
            const style =
              ev.waveKind === 'release'
                ? FloatStyle.crit
                : ev.waveKind === 'boss' || ev.waveKind === 'pressure'
                  ? FloatStyle.warn
                  : FloatStyle.normal;
            FloatText.show(this.floatLayer, wp, ev.bannerText, style);
          }
          break;
        }
        case 'level_up': {
          AudioManager.inst.playSfx('sfx_levelup', 0.8);
          this.showTraitModal(ev.level, ev.offers);
          break;
        }
        case 'battle_end': {
          if (!this.settled) {
            this.settled = true;
            this.showEndModal(ev.victory);
          }
          break;
        }
      }
    }
  }

  private playHeroAttackAnim(slotIndex: number): void {
    const ctrl = this.heroAnims[slotIndex];
    if (!ctrl || !ctrl.attackFrames || ctrl.attacking) return;
    ctrl.attacking = true;
    ctrl.player.playFrames(ctrl.attackFrames, {
      fps: 16,
      loop: false,
      onComplete: () => {
        ctrl.attacking = false;
        if (ctrl.idleFrames && ctrl.player.isValid) {
          ctrl.player.playFrames(ctrl.idleFrames, { fps: 9, loop: true });
        }
      },
    });
  }

  /** 播放该英雄专属独立 12 帧大招/技能特效（Additive 叠加发光，绝不复用串图） */
  private trySpawnHeroVfxSheet(heroId: string, bx: number, by: number, isUlt: boolean): void {
    const p = this.toFieldLocal(bx, by);
    const size = isUlt ? 360 : 210;
    const fxNode = createNode('HeroVfxSheet', size, size, this.vfxNodeLayer, p.x, p.y);
    const player = fxNode.addComponent(SpriteSheetPlayer);
    const path = `vfx/vfx_${heroId}_ult_4x3_12f`;

    void player.loadAndPlay('art_battle', path, {
      fps: 16, loop: false, additive: true, destroyOnComplete: true,
    }).then((ok) => {
      if (!ok && fxNode.isValid) fxNode.destroy();
    });
  }

  private updateVisualFx(dt: number): void {
    const keep: VisualFxItem[] = [];
    for (const fx of this.fxList) {
      fx.age += dt;
      if (fx.age < fx.life) keep.push(fx);
    }
    this.fxList = keep;
  }

  private renderField(): void {
    const g = this.fieldGfx;
    g.clear();

    // 0. 长按英雄时绘制攻击射程半透明圆弧
    if (this.showingRangeSlot >= 0) {
      const hero = this.world.heroes[this.showingRangeSlot];
      if (hero) {
        const hp = this.toFieldLocal(hero.x, hero.y);
        g.fillColor = hexColor('#38BDF8', 36);
        g.circle(hp.x, hp.y, hero.config.range);
        g.fill();
        g.strokeColor = hexColor('#7DD3FC', 200);
        g.lineWidth = 3;
        g.circle(hp.x, hp.y, hero.config.range);
        g.stroke();
      }
    }

    // 1. 手动大招模式下，就绪英雄脚下脉冲金色光环
    if (!this.world.autoUlt) {
      const pulse = 0.5 + 0.5 * Math.sin(this.world.elapsed * 7);
      for (const h of this.world.heroes) {
        if (!h.ultReady) continue;
        const hp = this.toFieldLocal(h.x, HERO_Y);
        g.strokeColor = hexColor('#FDE047', Math.round(140 + pulse * 115));
        g.lineWidth = 5;
        g.circle(hp.x, hp.y, 60 + pulse * 6);
        g.stroke();
      }
    }

    // 2. 持续伤害区域（三昧真火 / 蚀骨漩涡 / 黄泉渡魂）
    for (const z of this.world.dotZones) {
      const zp = this.toFieldLocal(z.x, z.y);
      g.fillColor = hexColor(z.spec.colorHex, 52);
      g.circle(zp.x, zp.y, z.radius);
      g.fill();
      g.strokeColor = hexColor(z.spec.colorHex, 155);
      g.lineWidth = 2.5;
      g.circle(zp.x, zp.y, z.radius);
      g.stroke();
    }

    // 3. 三段式「施法归属感」特效（英雄身前聚气球 + 从人物发射直连目标的激光/流星 + 目标扩散圈）
    for (const fx of this.fxList) {
      const t = fx.age / fx.life;
      const alpha = Math.round((1 - t) * 230);
      const sp = this.toFieldLocal(fx.x, fx.y + 28);
      const tp = this.toFieldLocal(fx.tx, fx.ty);

      // 第一段：英雄身前聚气光球 + 脚底法阵
      const castR = (fx.isUlt ? 48 : 30) * (1 - t * 0.5);
      g.fillColor = hexColor(fx.colorHex, Math.round(alpha * 0.55));
      g.circle(sp.x, sp.y, castR);
      g.fill();
      g.fillColor = hexColor('#FFFFFF', Math.round(alpha * 0.85));
      g.circle(sp.x, sp.y, castR * 0.45);
      g.fill();

      // 第二段：从英雄位置发射直连目标的激光束或高速流光轨迹
      if (fx.castVisual === 'beam') {
        // 复刻高能蓝白激光效果：外层彩色光束 + 内芯极亮白束
        const outerW = (fx.isUlt ? 24 : 14) * (1 - t * 0.45);
        g.strokeColor = hexColor(fx.colorHex, alpha);
        g.lineWidth = outerW;
        g.moveTo(sp.x, sp.y);
        g.lineTo(tp.x, tp.y);
        g.stroke();

        g.strokeColor = hexColor('#FFFFFF', alpha);
        g.lineWidth = outerW * 0.42;
        g.moveTo(sp.x, sp.y);
        g.lineTo(tp.x, tp.y);
        g.stroke();
      } else if (fx.castVisual === 'projectile') {
        // 发光流星飞向目标点
        const flyT = Math.min(1, t * 2.6);
        const mx = sp.x + (tp.x - sp.x) * flyT;
        const my = sp.y + (tp.y - sp.y) * flyT;
        g.strokeColor = hexColor(fx.colorHex, Math.round(alpha * 0.85));
        g.lineWidth = fx.isUlt ? 12 : 7;
        g.moveTo(sp.x + (tp.x - sp.x) * Math.max(0, flyT - 0.35), sp.y + (tp.y - sp.y) * Math.max(0, flyT - 0.35));
        g.lineTo(mx, my);
        g.stroke();
        g.fillColor = hexColor('#FFFFFF', alpha);
        g.circle(mx, my, fx.isUlt ? 14 : 9);
        g.fill();
      }

      // 第三段：目标点/城墙扩散光环
      const cx = fx.castVisual === 'aura' ? sp.x : tp.x;
      const cy = fx.castVisual === 'aura' ? sp.y + 40 : tp.y;
      const r = fx.radius * (0.35 + t * 0.68);
      g.fillColor = hexColor(fx.colorHex, Math.round(alpha * 0.28));
      g.circle(cx, cy, r);
      g.fill();
      g.strokeColor = hexColor(fx.colorHex, alpha);
      g.lineWidth = fx.isUlt ? 4.5 : 3;
      g.circle(cx, cy, r);
      g.stroke();
    }

    // 4. 敌怪透明抽帧节点同步 + 血条与高清状态图标
    const aliveUids = new Set<number>();
    for (const e of this.world.enemies) {
      aliveUids.add(e.uid);
      const p = this.toFieldLocal(e.x, e.y);

      // 脚底微阴影
      g.fillColor = hexColor('#000000', 110);
      g.ellipse(p.x, p.y - e.radius * 0.65, e.radius * 0.9, e.radius * 0.35);
      g.fill();

      const moveFrames = this.monsterMoveFrames.get(e.monsterId) ?? this.enemyMoveFrames.get(e.kind);
      if (moveFrames && moveFrames.length > 0) {
        let ctrl = this.enemyCtrls.get(e.uid);
        if (!ctrl) {
          const sz =
            e.kind === 'boss'
              ? 168
              : e.kind === 'elite'
                ? 124
                : e.isFodder
                  ? 62
                  : e.kind === 'tank'
                    ? 104
                    : 78;
          const enNode = createNode(`Enemy_${e.uid}`, sz, sz, this.enemyNodeLayer, p.x, p.y + sz * 0.14);
          const player = enNode.addComponent(SpriteSheetPlayer);
          player.playFrames(moveFrames, { fps: 10, loop: true });
          const statusRow = createNode('StatusRow', 120, 22, enNode, 0, sz * 0.5 + 16);
          ctrl = { node: enNode, player, kind: e.kind, attacking: false, statusRow, lastStatusKey: '' };
          this.enemyCtrls.set(e.uid, ctrl);
        }
        const sz = ctrl.node.getComponent(UITransform)!.height;
        ctrl.node.setPosition(p.x, p.y + sz * 0.14, 0);

        // 抵达城墙攻击距离时切换为攻墙抽帧
        const isAtWall = e.y <= WALL_Y + e.attackRange + 5;
        if (isAtWall && !ctrl.attacking) {
          const atkFrames = this.enemyAtkFrames.get(e.kind);
          if (atkFrames && atkFrames.length > 0) {
            ctrl.attacking = true;
            ctrl.player.playFrames(atkFrames, { fps: 12, loop: true });
          }
        } else if (!isAtWall && ctrl.attacking) {
          ctrl.attacking = false;
          ctrl.player.playFrames(moveFrames, { fps: 10, loop: true });
        }

        // 同步头顶 9 状态小图标
        const activeStatuses = Object.keys(e.statuses) as StatusKind[];
        const skey = activeStatuses.join(',');
        if (skey !== ctrl.lastStatusKey) {
          ctrl.lastStatusKey = skey;
          destroyChildren(ctrl.statusRow);
          const startX = -((activeStatuses.length - 1) * 20) / 2;
          activeStatuses.forEach((sk, idx) => {
            const sf = this.statusFrames.get(sk);
            if (sf) {
              const icon = createNode(`St_${sk}`, 18, 18, ctrl!.statusRow, startX + idx * 20, 0);
              const sp = icon.addComponent(Sprite);
              sp.sizeMode = Sprite.SizeMode.CUSTOM;
              sp.spriteFrame = sf;
            }
          });
        }
      } else {
        // 兜底矢量圆
        g.fillColor = hexColor(e.statuses.freeze ? '#7DD3FC' : e.colorHex, 255);
        g.circle(p.x, p.y, e.radius);
        g.fill();
        g.strokeColor = hexColor(e.kind === 'boss' ? '#FEF08A' : '#0F172A', 255);
        g.lineWidth = e.kind === 'boss' ? 4 : 2.5;
        g.circle(p.x, p.y, e.radius);
        g.stroke();
      }

      // 血条
      const bw = Math.max(42, e.radius * 2.1);
      const ratio = Math.max(0, e.hp / e.maxHp);
      const barY = p.y + e.radius + (moveFrames ? 20 : 6);
      g.fillColor = hexColor('#0F172A', 225);
      g.rect(p.x - bw / 2, barY, bw, 6);
      g.fill();
      g.fillColor = hexColor(e.kind === 'boss' ? '#F59E0B' : '#EF4444', 255);
      g.rect(p.x - bw / 2, barY, bw * ratio, 6);
      g.fill();

      // M2-13 集火旋转红金准星特效
      if (this.world.focusTargetUid === e.uid && this.world.focusRemaining > 0) {
        const ringR = e.radius + 16;
        const rot = this.world.elapsed * 3.2;
        g.strokeColor = hexColor('#EF4444', 240);
        g.lineWidth = 3.5;
        g.circle(p.x, p.y, ringR);
        g.stroke();
        g.strokeColor = hexColor('#FEF08A', 240);
        g.lineWidth = 2.5;
        for (let k = 0; k < 4; k++) {
          const ang = rot + (k * Math.PI) / 2;
          g.moveTo(p.x + Math.cos(ang) * (ringR - 8), p.y + Math.sin(ang) * (ringR - 8));
          g.lineTo(p.x + Math.cos(ang) * (ringR + 9), p.y + Math.sin(ang) * (ringR + 9));
          g.stroke();
        }
      }
    }

    // 清理已死亡敌怪节点
    for (const [uid, ctrl] of this.enemyCtrls.entries()) {
      if (!aliveUids.has(uid)) {
        if (ctrl.node.isValid) ctrl.node.destroy();
        this.enemyCtrls.delete(uid);
      }
    }

    // 5. 弹道双模式绘制（sprite=2x2抽帧贴图序列帧；vector=矢量刀气/羽箭/法球拖尾）
    const resolveProjKind = (heroId: string): 'slash' | 'axe' | 'arrow' | 'fire' | 'ghost' | 'charm' => {
      if (heroId === 'mulan' || heroId === 'baiqi' || heroId === 'erlangshen') return 'arrow';
      if (heroId === 'niumowang' || heroId === 'xiangyu') return 'axe';
      if (heroId === 'guanyu' || heroId === 'libai') return 'slash';
      if (heroId === 'wukong' || heroId === 'nezha') return 'fire';
      if (heroId === 'baigu' || heroId === 'panguan') return 'ghost';
      return 'charm';
    };

    let usedSpriteIdx = 0;
    for (const proj of this.world.projectiles) {
      const p = this.toFieldLocal(proj.x, proj.y);
      const heroId = this.world.heroes[proj.slotIndex]?.config.id ?? '';
      const kind = resolveProjKind(heroId);
      const angRad = Math.atan2(proj.vy, proj.vx);
      const frames = this.projectileMode === 'sprite' ? this.projFrameSheets[kind] : undefined;

      if (frames && frames.length > 0 && this.projLayer?.isValid) {
        let entry = this.projPool[usedSpriteIdx];
        if (!entry || !entry.node.isValid) {
          const node = createNode(`ProjSpr_${usedSpriteIdx}`, 54, 54, this.projLayer, p.x, p.y);
          const player = node.addComponent(SpriteSheetPlayer);
          entry = { node, player, kind: '' };
          this.projPool[usedSpriteIdx] = entry;
        }
        usedSpriteIdx += 1;
        entry.node.active = true;
        entry.node.setPosition(p.x, p.y, 0);
        entry.node.angle = kind === 'axe' ? 0 : (angRad * 180) / Math.PI;
        const size = Math.max(46, proj.radius * 4.8);
        const ut = entry.node.getComponent(UITransform);
        if (ut) ut.setContentSize(size, size);
        if (entry.kind !== kind) {
          entry.kind = kind;
          entry.player.playFrames(frames, { fps: 12, loop: true });
        }
        continue;
      }

      // 矢量模式：刀气弧刃 / 尖锐羽箭 / 拖尾法球
      const cos = Math.cos(angRad);
      const sin = Math.sin(angRad);
      const perpX = -sin;
      const perpY = cos;
      const r = Math.max(6, proj.radius);

      if (kind === 'slash' || kind === 'axe') {
        g.strokeColor = hexColor(proj.colorHex, 240);
        g.lineWidth = 4.5;
        g.arc(p.x - cos * r * 0.4, p.y - sin * r * 0.4, r * 1.4, angRad - 0.95, angRad + 0.95, false);
        g.stroke();
        g.strokeColor = hexColor('#FFFFFF', 235);
        g.lineWidth = 2;
        g.arc(p.x - cos * r * 0.25, p.y - sin * r * 0.25, r * 1.15, angRad - 0.7, angRad + 0.7, false);
        g.stroke();
      } else if (kind === 'arrow') {
        const tailX = p.x - cos * r * 2.2;
        const tailY = p.y - sin * r * 2.2;
        const tipX = p.x + cos * r * 1.3;
        const tipY = p.y + sin * r * 1.3;
        g.strokeColor = hexColor(proj.colorHex, 240);
        g.lineWidth = 3;
        g.moveTo(tailX, tailY);
        g.lineTo(tipX, tipY);
        g.stroke();
        g.fillColor = hexColor('#FFFFFF', 250);
        g.moveTo(tipX + cos * 4, tipY + sin * 4);
        g.lineTo(p.x + perpX * r * 0.65, p.y + perpY * r * 0.65);
        g.lineTo(p.x - perpX * r * 0.65, p.y - perpY * r * 0.65);
        g.close();
        g.fill();
      } else {
        // fire / ghost / charm：渐变尾焰锥 + 高亮核心
        const tailX = p.x - cos * r * 2.4;
        const tailY = p.y - sin * r * 2.4;
        g.fillColor = hexColor(proj.colorHex, 130);
        g.moveTo(tailX, tailY);
        g.lineTo(p.x + perpX * r * 0.85, p.y + perpY * r * 0.85);
        g.lineTo(p.x + cos * r * 0.9, p.y + sin * r * 0.9);
        g.lineTo(p.x - perpX * r * 0.85, p.y - perpY * r * 0.85);
        g.close();
        g.fill();
        g.fillColor = hexColor('#FFFFFF', 245);
        g.circle(p.x, p.y, r * 0.48);
        g.fill();
      }
    }

    // 隐藏对象池中本帧未使用的精灵节点
    for (let i = usedSpriteIdx; i < this.projPool.length; i++) {
      const entry = this.projPool[i];
      if (entry && entry.node.isValid && entry.node.active) {
        entry.node.active = false;
        entry.kind = '';
      }
    }
  }

  private refreshHud(): void {
    const w = this.world;
    const waveTagMap: Record<string, string> = {
      opening: '开局',
      build: '铺垫',
      pressure: '压力峰',
      form: '成型',
      release: '割草潮',
      boss: '首领决战',
    };
    const tag = waveTagMap[w.currentWaveKind] ?? '';
    const leftSec = Math.max(0, Math.ceil(w.currentWaveDuration - w.waveElapsed));
    const timePart = w.waveIndex < w.totalWaves - 1 ? `下波 ${leftSec}s` : leftSec > 0 ? `狂暴 ${leftSec}s` : '狂暴中!';
    this.lblWave.string = `第 ${w.waveIndex + 1}/${w.totalWaves} 波 [${tag}]  ${timePart}  敌军 ${w.enemies.length}`;
    this.lblLevel.string = `Lv.${w.battleLevel} (${w.exp.toFixed(2)}/${w.expToNext})`;

    const expRatio = Math.min(1, w.exp / Math.max(1, w.expToNext));
    this.expBarGfx.clear();
    this.expBarGfx.fillColor = hexColor('#1E293B', 255);
    this.expBarGfx.roundRect(-260, -11, 520, 22, 10);
    this.expBarGfx.fill();
    this.expBarGfx.fillColor = hexColor('#F59E0B', 255);
    this.expBarGfx.roundRect(-260, -11, Math.max(8, 520 * expRatio), 22, 10);
    this.expBarGfx.fill();

    const hpRatio = Math.max(0, w.wallHp / Math.max(1, w.wallMaxHp));
    this.wallBarGfx.clear();
    this.wallBarGfx.fillColor = hexColor('#0F172A', 235);
    this.wallBarGfx.roundRect(-280, -13, 560, 26, 8);
    this.wallBarGfx.fill();
    this.wallBarGfx.fillColor = hexColor(hpRatio < 0.35 ? '#EF4444' : '#22C55E', 255);
    this.wallBarGfx.roundRect(-280, -13, 560 * hpRatio, 26, 8);
    this.wallBarGfx.fill();
    this.lblWallHp.string = w.wallShield > 0
      ? `城墙 ${formatNum(w.wallHp)}/${formatNum(w.wallMaxHp)} (+护盾 ${formatNum(w.wallShield)})`
      : `城墙 ${formatNum(w.wallHp)} / ${formatNum(w.wallMaxHp)}`;

    w.heroes.forEach((h, i) => {
      if (this.heroCdLabels[i]) {
        this.heroCdLabels[i].string = h.skillTimer <= 0.1 ? '技 就绪' : `技 ${h.skillTimer.toFixed(1)}s`;
      }
      if (this.heroUltLabels[i]) {
        this.heroUltLabels[i].string = h.ultReady
          ? (w.autoUlt ? '大 爆发!' : '点放大招!')
          : `大 ${h.ultTimer.toFixed(1)}s`;
      }
    });

    const dps = w.getDpsLeaderboard();
    this.lblDpsBody.string = dps
      .map((d) => `${d.name}  ${(d.share * 100).toFixed(1)}%  (${formatNum(d.damage)})`)
      .join('\n');

    const list = w.getSelectedTraitList();
    const collapsed = Boolean(this.store.data.settings?.collapsePerkPanel);
    if (this.lblTraitToggle && this.lblTraitToggle.isValid) {
      this.lblTraitToggle.string = collapsed ? `词条 (${list.length}) ▼` : `词条 (${list.length}) ▲`;
    }
    if (this.traitListWrap && this.traitListWrap.isValid) {
      this.traitListWrap.active = !collapsed;
      if (!collapsed) {
        const sig = list.map((t) => `${t.trait.id}:${t.stacks}`).join(',');
        if (sig !== this.lastTraitsSig) {
          this.lastTraitsSig = sig;
          destroyChildren(this.traitListWrap);
          if (list.length === 0) {
            createLabel('升级解锁词条', 14, '#CBD5E1', this.traitListWrap, 0, 0, 142);
          } else {
            list.slice(0, 8).forEach((entry, idx) => {
              const rowY = 110 - idx * 31;
              const style = TRAIT_COLORS[entry.trait.color];
              const row = createNode(`Tr_${entry.trait.id}`, 146, 26, this.traitListWrap, 0, rowY);
              drawBox(row, 146, 26, style.bg, 6, style.border, 1, 210);
              createLabel(`${entry.trait.name} Lv.${entry.stacks}`, 13, '#F8FAFC', row, 0, 0, 140);
              bindThrottleClick(row, () => {
                const prevPaused = this.paused;
                this.paused = true;
                showSelectedTraitDetailPopup(this.modalLayer, entry.trait, entry.stacks, () => {
                  this.paused = prevPaused;
                });
              });
            });
          }
        }
      }
    }

    // 刷新顶部 Boss 专属狂暴血条
    const boss = w.getActiveBoss();
    if (this.bossBarNode && this.bossBarNode.isValid) {
      this.bossBarNode.active = Boolean(boss);
      if (boss) {
        const pct = Math.ceil(boss.ratio * 100);
        const shieldTxt = boss.shieldHp > 0 ? ` (+盾 ${formatNum(boss.shieldHp)})` : '';
        const phaseTxt = boss.enraged ? '🔥 狂暴！' : boss.phase >= 2 ? '🛡 二阶段 ' : '';
        this.lblBossName.string = `${phaseTxt}${boss.name}  ${formatNum(boss.hp)}/${formatNum(boss.maxHp)}${shieldTxt} (${pct}%)`;
        this.bossBarGfx.clear();
        this.bossBarGfx.fillColor = hexColor('#111827', 235);
        this.bossBarGfx.roundRect(-262, -9, 524, 18, 6);
        this.bossBarGfx.fill();
        this.bossBarGfx.fillColor = hexColor(boss.enraged ? '#DC2626' : '#F59E0B', 255);
        this.bossBarGfx.roundRect(-262, -9, Math.max(8, 524 * boss.ratio), 18, 6);
        this.bossBarGfx.fill();
      }
    }

    if (this.lblFocusStatus && this.lblFocusStatus.isValid) {
      if (w.focusTargetUid !== null && w.focusRemaining > 0) {
        this.lblFocusStatus.string = `集火中 ${w.focusRemaining.toFixed(1)}s`;
      } else if (w.focusCooldown > 0) {
        this.lblFocusStatus.string = `集火CD ${w.focusCooldown.toFixed(1)}s`;
      } else {
        this.lblFocusStatus.string = '集火:就绪';
      }
    }

    if (this.lblCommand && this.lblCommand.isValid) {
      this.lblCommand.string = `军令 ${Math.floor(w.command)}`;
    }
    w.lordSkillSlots.forEach((slot, idx) => {
      const item = this.lordSkillBtns[idx];
      if (!item || !item.lbl.isValid) return;
      if (slot.cdRemaining > 0) {
        item.lbl.string = `${slot.shortName} ${Math.ceil(slot.cdRemaining)}s`;
      } else {
        item.lbl.string = `${slot.shortName}(${slot.costCommand})`;
      }
    });
  }

  /** 战场点击命中检测：扩大 +24px 容差，优先命中 Boss > 精英 > 最近小怪 */
  private handleFieldTapFocus(e: EventTouch): void {
    if (!this.world || this.world.status !== 'running' || this.paused) return;
    const ut = this.fieldNode.getComponent(UITransform);
    if (!ut) return;
    const uiLoc = e.getUILocation();
    const local = ut.convertToNodeSpaceAR(new Vec3(uiLoc.x, uiLoc.y, 0));
    const bx = local.x + BATTLE_WIDTH / 2;
    const by = local.y + BATTLE_HEIGHT / 2;
    // 城墙下方为英雄操作区，不触发集火
    if (by <= WALL_Y) return;

    let bestUid: number | null = null;
    let bestRank = Infinity;
    for (const en of this.world.enemies) {
      if (en.hp <= 0) continue;
      const d = Math.hypot(en.x - bx, en.y - by);
      if (d <= en.radius + 24) {
        const pri = en.kind === 'boss' ? -2000 : en.kind === 'elite' ? -1000 : 0;
        const rank = pri + d;
        if (rank < bestRank) {
          bestRank = rank;
          bestUid = en.uid;
        }
      }
    }
    if (bestUid === null) return;

    const res = this.world.setFocusTarget(bestUid);
    if (res.ok) {
      AudioManager.inst.playSfx('sfx_click', 0.8);
      showToast(this.modalLayer, `${res.message}（易伤保底 +15%，4秒）`);
    } else {
      showToast(this.modalLayer, res.message);
    }
    this.refreshHud();
  }

  /** 顶部【天时】点击暂停并展示本关天时规则说明卡 */
  private showWeatherDetailOverlay(): void {
    const prevPaused = this.paused;
    this.paused = true;
    const wt = this.world.weather;

    const mask = createNode('WeatherModalMask', 750, 1334, this.modalLayer, 0, 0);
    drawBox(mask, 750, 1334, '#020617', 0, undefined, 0, 185);
    const close = () => {
      if (mask.isValid) mask.destroy();
      this.paused = prevPaused;
    };
    mask.on(Node.EventType.TOUCH_END, close);

    const panel = createNode('WeatherPanel', 560, 420, mask, 0, 20);
    drawBox(panel, 560, 420, '#2B1B12', 20, wt.colorHex, 3, 252);
    panel.on(Node.EventType.TOUCH_END, (ev: { propagationStopped: boolean }) => {
      ev.propagationStopped = true;
    });

    createLabel(`本关天时 · ${wt.name}`, 32, wt.colorHex, panel, 0, 154, 480, Label.HorizontalAlign.CENTER, '#1C100B', 3, true);
    createLabel(wt.desc, 22, '#F8FAFC', panel, 0, 46, 500, Label.HorizontalAlign.LEFT);
    createLabel(wt.recommendText, 20, '#86EFAC', panel, 0, -52, 500, Label.HorizontalAlign.LEFT);

    createButton('继续战斗', 240, 62, '#D97706', '#FFFFFF', panel, 0, -148, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      close();
    }, 22);
  }

  protected onDestroy(): void {
    this.clearPerkAutoTimer();
  }

  private clearPerkAutoTimer(): void {
    if (this.perkAutoTimer) {
      clearInterval(this.perkAutoTimer);
      this.perkAutoTimer = null;
    }
  }

  private refreshAutoBtnVisual(): void {
    if (!this.autoBtnNode || !this.autoBtnNode.isValid) return;
    const both = this.autoPerk && this.world.autoUlt;
    const onlyUlt = !this.autoPerk && this.world.autoUlt;
    const onlyPerk = this.autoPerk && !this.world.autoUlt;
    this.lblAuto.string = both ? '全自动' : onlyUlt ? '自动大' : onlyPerk ? '自动词' : '手动';
    const bg = both ? '#15803D' : onlyUlt || onlyPerk ? '#0284C7' : '#92400E';
    const border = both ? '#86EFAC' : onlyUlt || onlyPerk ? '#7DD3FC' : '#FDE047';
    drawBox(this.autoBtnNode, 76, 46, bg, 18, border, 2.5);
  }

  /** 长按【自动】0.5s 弹出独立分项配置浮层 */
  private showAutoConfigOverlay(): void {
    const prevPaused = this.paused;
    this.paused = true;

    const mask = createNode('AutoCfgMask', 750, 1334, this.modalLayer, 0, 0);
    drawBox(mask, 750, 1334, '#020617', 0, undefined, 0, 180);
    const close = () => {
      if (mask.isValid) mask.destroy();
      this.paused = prevPaused;
    };
    mask.on(Node.EventType.TOUCH_END, close);

    const panel = createNode('AutoCfgPanel', 540, 380, mask, 0, 20);
    drawBox(panel, 540, 380, '#2B1B12', 18, '#D4A36A', 3, 250);
    panel.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
      e.propagationStopped = true;
    });

    createLabel('自动战斗分项配置', 28, '#FEF08A', panel, 0, 136, 460, Label.HorizontalAlign.CENTER, '#2B1408', 3, true);

    const body = createNode('Body', 500, 220, panel, 0, -10);
    const renderRows = () => {
      destroyChildren(body);
      const rows = [
        {
          label: '自动选词条（2秒后选推荐）',
          val: this.autoPerk,
          onToggle: () => {
            this.autoPerk = !this.autoPerk;
            this.store.setBattleAutoConfig(this.autoPerk, this.world.autoUlt);
            this.refreshAutoBtnVisual();
            renderRows();
          },
        },
        {
          label: '自动释放英雄大招',
          val: this.world.autoUlt,
          onToggle: () => {
            this.world.setAutoUlt(!this.world.autoUlt);
            this.store.setBattleAutoConfig(this.autoPerk, this.world.autoUlt);
            this.refreshAutoBtnVisual();
            renderRows();
          },
        },
      ];
      rows.forEach((r, idx) => {
        const y = 46 - idx * 88;
        const row = createNode(`Row_${idx}`, 480, 72, body, 0, y);
        drawBox(row, 480, 72, '#3B2518', 12, '#8C6239', 1.5);
        createLabel(r.label, 20, '#F8FAFC', row, -66, 0, 320, Label.HorizontalAlign.LEFT);
        createButton(r.val ? '已开启' : '已关闭', 110, 44, r.val ? '#15803D' : '#475569', '#FFFFFF', row, 166, 0, () => {
          AudioManager.inst.playSfx('sfx_click', 0.7);
          r.onToggle();
        }, 18);
      });
    };
    renderRows();

    createButton('完成并返回战斗', 240, 56, '#D97706', '#FFFFFF', panel, 0, -142, () => {
      AudioManager.inst.playSfx('sfx_click', 0.7);
      close();
    }, 20);
  }

  private showTraitModal(level: number, initialOffers: TraitOffer[]): void {
    this.clearPerkAutoTimer();
    let currentOffers = initialOffers;
    // 书院【去芜存菁】后可同时锁定 2 张；超出上限时自动取消最早锁定的一张
    let lockedIndexes: number[] = [];
    let autoCanceled = !this.autoPerk;
    let autoRemain = 2;

    const renderModal = () => {
      this.clearPerkAutoTimer();
      destroyChildren(this.modalLayer);
      const mask = createNode('TraitMask', 750, 1334, this.modalLayer, 0, 0);
      drawBox(mask, 750, 1334, '#020617', 0, undefined, 0, 215);

      createLabel(`主公升级至 Lv.${level}！选择一项强化词条`, 30, '#FDE047', mask, 0, 470);
      const lblSub = createLabel(
        !autoCanceled
          ? `自动选词条：${autoRemain} 秒后自动选择推荐项（点击任意按钮立即取消）`
          : '🟢普攻  🔵技能  🔴必杀  🟡全队  🟣羁绊  ⚪城墙',
        18,
        !autoCanceled ? '#86EFAC' : '#CBD5E1',
        mask,
        0,
        422,
        660,
      );

      const cancelAuto = () => {
        if (!autoCanceled) {
          autoCanceled = true;
          this.clearPerkAutoTimer();
          if (lblSub.isValid) {
            lblSub.string = '已切换为手动选择（🟢普攻 🔵技能 🔴必杀 🟡全队 🟣羁绊 ⚪城墙）';
          }
        }
      };

      currentOffers.forEach((offer, idx) => {
        const style = TRAIT_COLORS[offer.trait.color];
        const y = 248 - idx * 214;
        const isLocked = lockedIndexes.includes(idx);
        const card = createNode(`Offer_${idx}`, 636, 190, mask, 0, y);
        if (idx === 0) GuideTargetRegistry.register('perk_card_0', card);
        drawBox(card, 636, 190, style.bg, 18, isLocked ? '#FACC15' : style.border, isLocked ? 4 : 3);
        if (offer.trait.color === 'red' || offer.recommended) {
          attachShineSweep(card, 636, 190, 2.2);
        }

        // 左上角单卡锁定开关
        const lockBtn = createNode(`Lock_${idx}`, 74, 34, card, -264, 62);
        drawBox(lockBtn, 74, 34, isLocked ? '#CA8A04' : '#334155', 10, isLocked ? '#FEF08A' : '#64748B', 1.5);
        createLabel(isLocked ? '已锁' : '锁定', 15, '#FFFFFF', lockBtn, 0, 0, 70);
        lockBtn.on(Node.EventType.TOUCH_END, (e: { propagationStopped: boolean }) => {
          e.propagationStopped = true;
          AudioManager.inst.playSfx('sfx_click', 0.7);
          cancelAuto();
          if (isLocked) {
            lockedIndexes = lockedIndexes.filter((i) => i !== idx);
          } else {
            lockedIndexes = [...lockedIndexes, idx].slice(-this.world.perkLockMax);
          }
          renderModal();
        });

        // 6 色分类角标
        const catTag = createNode('CatTag', 96, 30, card, -166, 62);
        drawBox(catTag, 96, 30, style.badge, 8);
        createLabel(style.label, 15, '#FFFFFF', catTag, 0, 0, 90);

        const heroTag = offer.trait.heroId
          ? (HERO_MAP[offer.trait.heroId]?.name ?? '')
          : offer.trait.requiredFaction
            ? '阵营羁绊'
            : offer.trait.color === 'white'
              ? '城墙防御'
              : '全队通用';
        const lvArrow = `Lv.${offer.currentStacks} → Lv.${offer.currentStacks + 1}`;
        createLabel(
          `[${heroTag}] ${offer.trait.name} (${lvArrow})`,
          22,
          style.border,
          card,
          -20,
          16,
          560,
          Label.HorizontalAlign.LEFT,
        );

        if (offer.recommended) {
          const rec = createNode('RecBadge', 112, 32, card, 242, 62);
          drawBox(rec, 112, 32, '#F59E0B', 10);
          createLabel(offer.recommendReason || '推荐', 16, '#0F172A', rec, 0, 0);
        }

        const nextDesc = offer.trait.levelDescs[offer.currentStacks] ?? offer.trait.desc;
        createLabel(nextDesc, 20, '#F8FAFC', card, 0, -40, 580, Label.HorizontalAlign.LEFT);

        bindThrottleClick(card, () => {
          cancelAuto();
          AudioManager.inst.playSfx('sfx_card', 0.8);
          destroyChildren(this.modalLayer);
          this.world.chooseTrait(offer.trait.id);
          this.refreshHud();
        });
      });

      // 底部操作栏：【刷新】与【全都要】
      const bottomY = -362;
      const freeLeft = this.world.perkFreeRefreshLeft;
      const adLeft = this.world.perkAdRefreshLeft;
      const canFree = freeLeft > 0;
      const canAdRefresh = !canFree && this.world.allowAdPerkActions && adLeft > 0;
      const refreshLabel = canFree
        ? `免费刷新 (${freeLeft})`
        : canAdRefresh
          ? `广告刷新 (剩${adLeft}/2)`
          : '刷新已用完';

      createButton(
        refreshLabel,
        286,
        66,
        canFree ? '#0284C7' : canAdRefresh ? '#15803D' : '#546E7A',
        '#FFFFFF',
        mask,
        -160,
        bottomY,
        () => {
          cancelAuto();
          if (canFree) {
            const res = this.world.refreshPendingOffers(lockedIndexes, 'free');
            if (res.ok) {
              currentOffers = res.offers;
              renderModal();
            }
          } else if (canAdRefresh) {
            void showRewardedVideo('perk_refresh').then((adRes) => {
              if (!mask.isValid) return;
              if (!adRes.completed) {
                showToast(this.modalLayer, adRes.reason ?? '广告未播放完成，未消耗次数');
                return;
              }
              const res = this.world.refreshPendingOffers(lockedIndexes, 'ad');
              if (res.ok) {
                currentOffers = res.offers;
                renderModal();
              }
            });
          } else {
            showToast(this.modalLayer, '本局刷新次数已用完');
          }
        },
        21,
      );

      if (this.world.allowAdPerkActions) {
        const canTakeAll = !this.world.perkTakeAllUsed;
        createButton(
          canTakeAll ? '看广告全都要 (限1次)' : '全都要已使用',
          286,
          66,
          canTakeAll ? '#D97706' : '#546E7A',
          '#FFFFFF',
          mask,
          160,
          bottomY,
          () => {
            cancelAuto();
            if (!canTakeAll) {
              showToast(this.modalLayer, '本局【全都要】已使用');
              return;
            }
            void showRewardedVideo('perk_take_all').then((adRes) => {
              if (!mask.isValid) return;
              if (!adRes.completed) {
                showToast(this.modalLayer, adRes.reason ?? '广告未播放完成，未消耗次数');
                return;
              }
              const res = this.world.takeAllPendingTraits();
              if (res.ok) {
                AudioManager.inst.playSfx('sfx_levelup', 0.9);
                destroyChildren(this.modalLayer);
                this.refreshHud();
              }
            });
          },
          21,
        );
      }

      // 若开启自动选词条，启动 2 秒倒计时
      if (!autoCanceled) {
        this.perkAutoTimer = setInterval(() => {
          if (autoCanceled || !mask.isValid) {
            this.clearPerkAutoTimer();
            return;
          }
          autoRemain -= 1;
          if (autoRemain > 0) {
            if (lblSub.isValid) {
              lblSub.string = `自动选词条：${autoRemain} 秒后自动选择推荐项（点击任意按钮立即取消）`;
            }
            return;
          }
          this.clearPerkAutoTimer();
          const picked = currentOffers.find((o) => o.recommended) ?? currentOffers[0];
          if (picked && mask.isValid) {
            AudioManager.inst.playSfx('sfx_card', 0.8);
            destroyChildren(this.modalLayer);
            this.world.chooseTrait(picked.trait.id);
            this.refreshHud();
          }
        }, 1000);
      }
    };

    renderModal();
  }

  private showEndModal(victory: boolean): void {
    // 败北时先检测是否满足广告复活条件（Boss 关或第 5 波后，每局限 1 次）
    if (
      !victory &&
      canOfferBattleRevive(this.world.stage.id, this.world.waveIndex + 1, this.world.revived)
    ) {
      showReviveInterceptPopup(
        this.modalLayer,
        this.world.stage.name,
        this.world.waveIndex + 1,
        this.world.totalWaves,
        () => {
          const revived = this.world.reviveWall();
          if (revived) {
            this.settled = false;
            this.wallIsDamaged = false;
            this.refreshHud();
          } else {
            this.finalizeBattleEnd(false);
          }
        },
        () => {
          this.finalizeBattleEnd(false);
        },
      );
      return;
    }

    this.finalizeBattleEnd(victory);
  }

  private finalizeBattleEnd(victory: boolean): void {
    const wallHpRatio = this.world.wallHp / Math.max(1, this.world.wallMaxHp);
    const stars = calcBattleStars(victory, wallHpRatio, this.world.revived);
    // 防掉单铁律：胜利瞬间立即入账 1 倍基础奖励与星级并 flushNow()
    const reward = this.store.settleBattle(
      this.world.stage.id,
      victory,
      this.world.waveIndex + 1,
      this.world.totalWaves,
      (stars === 0 ? 1 : stars) as 1 | 2 | 3,
    );
    AudioManager.inst.playSfx(victory ? 'sfx_victory' : 'sfx_defeat', 0.9);

    if (victory) {
      showVictoryResultPopup(
        this.modalLayer,
        this.store,
        this.world,
        (stars === 0 ? 1 : stars) as 1 | 2 | 3,
        reward,
        {
          onReturnHall: () => this.onExit(),
          onReplay: () => {
            if (this.navCb?.onReplay) this.navCb.onReplay(this.world.stage.id);
            else this.onExit();
          },
          onNextStage: (nextStageId) => {
            if (this.navCb?.onNextStage) this.navCb.onNextStage(nextStageId);
            else this.onExit();
          },
        },
      );
      return;
    }

    const suggestions = diagnoseBattleDefeat({
      teamPower: this.store.getTeamPower(),
      recommendedPower: this.world.stage.recommendedPower,
      waveReached: this.world.waveIndex + 1,
      totalWaves: this.world.totalWaves,
      teamCount: this.store.data.team.length,
      ownedHeroCount: Object.keys(this.store.data.heroes).length,
      activeBondCount: this.store.getTeamBonds().activations.length,
      controlAppliedCount: this.world.controlAppliedCount,
      wallLevel: this.store.data.wallLevel,
      canRecruit:
        this.store.resources.get('recruit_token') > 0 || this.store.resources.get('gem') >= 150,
    });

    showDefeatDiagnosisPopup(this.modalLayer, this.world, reward, suggestions, {
      onReturnHall: () => this.onExit(),
      onReplay: () => {
        if (this.navCb?.onReplay) this.navCb.onReplay(this.world.stage.id);
        else this.onExit();
      },
      onRoute: (route) => {
        if (this.navCb?.onRoute) this.navCb.onRoute(route);
        else this.onExit();
      },
    });
  }
}
