import { Label, Node, Vec3 } from 'cc';
import { getStageConfig, STAGE_CONFIGS } from '../core/configs/StageConfigs.ts';
import { calcIdleRewards } from '../core/meta/GrowthSystem.ts';
import type { PlayerStore } from '../data/PlayerStore.ts';
import { BreathMode, ButtonFX, ConfettiLayer, IdleBreath, playBezierFly } from '../fx';
import { ArtAssetManager } from './ArtAssetManager';
import { AudioManager } from './AudioManager';
import {
  attachShineSweep,
  createActivityButton,
  createButton,
  createLabel,
  createNode,
  drawBox,
  formatNum,
  showToast,
} from './UIKit';

export interface HallCallbacks {
  onStartBattle: (stageId: number) => void;
  onOpenTeam: () => void;
  onToast: (msg: string) => void;
}

/**
 * 极简 Q 版古风主城大厅（1:1 复刻图 2《城主别慌张》清爽呼吸感）：
 * - 极简 Q 版低饱和背景 bg_hall_main.jpg + 轻盈米白宣纸章节画卷
 * - 全部按钮放大 + 无黑底白色幼圆粗体深棕描边，自然压在图标底部 1/4
 * - 右侧功能图标统一收进半透明深色竖胶囊底条；首页释放案几呼吸空间
 */
export class HallView {
  readonly root: Node;
  private store: PlayerStore;
  private cb: HallCallbacks;

  constructor(parent: Node, store: PlayerStore, cb: HallCallbacks) {
    this.store = store;
    this.cb = cb;
    this.root = createNode('HallView', 750, 1214, parent, 0, 60);
    ArtAssetManager.inst.preloadHall();
    this.render();
  }

  render(): void {
    this.root.removeAllChildren();
    const data = this.store.data;
    const stage = getStageConfig(data.currentStage);
    const power = this.store.getTeamPower();
    const idle = calcIdleRewards(data.maxClearedStage, data.lastIdleClaimMs);

    // 0. 极简 Q 版古风书房与虚化夜景背景
    const bgImg = createNode('HallBgImg', 750, 1334, this.root, 0, -60);
    void ArtAssetManager.inst.applyToNode(bgImg, 'resources', 'art/hall/bg_hall_main');

    // 1. 顶部清爽状态栏（城主金翼头像 + 战力 + 铜钱/元宝/经验丹/进阶石）
    const topBar = createNode('TopBar', 720, 114, this.root, 0, 536);

    const lordAva = createNode('LordAva', 94, 94, topBar, -300, 0);
    void ArtAssetManager.inst.applyToNode(lordAva, 'resources', 'art/icons/hud_avatar_lord');
    const lordFrame = createNode('LordFrame', 118, 118, topBar, -300, 2);
    void ArtAssetManager.inst.applyToNode(lordFrame, 'resources', 'art/icons/hud_avatar_frame');

    // 战力（柔和半透明底 + 白色幼圆描边字）
    const powerPill = createNode('PowerPill', 210, 38, topBar, -134, 24);
    drawBox(powerPill, 210, 38, '#2C1914', 19, undefined, 0, 145);
    const powIcon = createNode('PowIcon', 38, 38, powerPill, -84, 0);
    void ArtAssetManager.inst.applyToNode(powIcon, 'resources', 'art/icons/icon_power');
    createLabel(formatNum(power), 23, '#FEF08A', powerPill, 14, 0, 140, Label.HorizontalAlign.LEFT, '#3B1A08', 3.5, true);

    createLabel(
      `主线 ${data.maxClearedStage}/${STAGE_CONFIGS.length}`,
      19,
      '#FFFFFF',
      topBar,
      250,
      24,
      160,
      Label.HorizontalAlign.RIGHT,
      '#2B160C',
      3,
      true,
    );

    const currencies = [
      { icon: 'icon_gold', val: formatNum(data.gold), x: -175 },
      { icon: 'icon_gem', val: formatNum(data.gem), x: -35 },
      { icon: 'icon_exp_pill', val: formatNum(data.expPill), x: 105 },
      { icon: 'icon_stone', val: `${data.stone}`, x: 245 },
    ];
    for (const c of currencies) {
      const pill = createNode(`Cur_${c.icon}`, 132, 34, topBar, c.x, -26);
      drawBox(pill, 132, 34, '#1B1528', 17, undefined, 0, 135);
      const ic = createNode('Ic', 34, 34, pill, -46, 0);
      void ArtAssetManager.inst.applyToNode(ic, 'resources', `art/icons/${c.icon}`);
      createLabel(c.val, 18, '#FFFFFF', pill, 14, 0, 86, Label.HorizontalAlign.LEFT, '#24120A', 3, true);
    }

    // 2. 章节标题牌（轻盈深棕半透明胶囊，贴合图 2 风格）
    const titleCap = createNode('TitleCap', 420, 56, this.root, 0, 422);
    drawBox(titleCap, 420, 56, '#2A1D2B', 28, '#B88B5A', 1.8, 175);
    createLabel(
      `第 ${stage.chapter} 章 · ${stage.name}`,
      26,
      '#FFFBEB',
      titleCap,
      0,
      0,
      390,
      Label.HorizontalAlign.CENTER,
      '#2E170B',
      3.5,
      true,
    );

    // 3. 中央轻盈米白宣纸画卷（去掉厚重雕花大木框，直接铺在案几与夜空交界处！）
    const centerFrame = createNode('StageDisplay', 430, 300, this.root, 0, 45);
    const paperMat = createNode('PaperMat', 416, 266, centerFrame, 0, 12);
    drawBox(paperMat, 416, 266, '#F5EDE0', 18, '#D6C2A3', 3, 245);
    const thumbImg = createNode('ChapterThumb', 396, 246, centerFrame, 0, 12);
    void ArtAssetManager.inst.applyToNode(thumbImg, 'resources', `art/hall/hall_chapter_${stage.chapter}`);

    // 画卷下方极简无框白字描边提示（不加黑大块，保持呼吸感）
    const isFirst = stage.id > data.maxClearedStage;
    createLabel(
      isFirst
        ? `共 ${stage.waves.length} 波 · 首通元宝 +${stage.rewardGem} · 推荐战力 ${formatNum(stage.recommendedPower)}`
        : `共 ${stage.waves.length} 波 · 奖励 铜钱${formatNum(stage.rewardGold)} 经验丹${stage.rewardExpPill}`,
      18,
      isFirst ? '#FEF08A' : '#FFFFFF',
      centerFrame,
      0,
      -148,
      440,
      Label.HorizontalAlign.CENTER,
      '#2E170B',
      3.2,
      true,
    );

    if (data.currentStage > 1) {
      createButton('◀', 56, 56, '#3B2838', '#FDE047', centerFrame, -198, 12, () => {
        this.store.selectStage(data.currentStage - 1);
        this.render();
      }, 26);
    }
    const maxUnlocked = Math.min(STAGE_CONFIGS.length, data.maxClearedStage + 1);
    if (data.currentStage < maxUnlocked) {
      createButton('▶', 56, 56, '#3B2838', '#FDE047', centerFrame, 198, 12, () => {
        this.store.selectStage(data.currentStage + 1);
        this.render();
      }, 26);
    }

    // 4. 左侧 5 个放大版高清活动图标（84px，无黑底胶囊，白字描边压图标下沿）
    const comingSoon = (name: string) => this.cb.onToast(`「${name}」功能即将开放，敬请期待！`);
    const leftActs = [
      { label: '商城', shortTag: '商', iconKey: 'act_shop', accentHex: '#F59E0B', shine: false, dot: false },
      { label: '每日首充', shortTag: '充', iconKey: 'act_first_charge', accentHex: '#EF4444', shine: true, dot: true, floatAnim: true },
      { label: '限时冲刺', shortTag: '冲', iconKey: 'act_rush', accentHex: '#F97316', badge: '5天11时', dot: true },
      { label: '赛季活动', shortTag: '季', iconKey: 'act_season', accentHex: '#10B981', shine: true, dot: true },
      { label: '观影宝藏', shortTag: '影', iconKey: 'act_ad_treasure', accentHex: '#38BDF8', dot: true },
    ];
    leftActs.forEach((a, i) => {
      createActivityButton(this.root, -304, 345 - i * 110, {
        label: a.label,
        shortTag: a.shortTag,
        iconKey: a.iconKey,
        accentHex: a.accentHex,
        badgeText: a.badge,
        hasRedDot: a.dot,
        shine: a.shine,
        floatAnim: a.floatAnim,
        size: 84,
        onClick: () => comingSoon(a.label),
      });
    });

    // 5. 右侧功能竖列：统一收进半透明深色圆角竖胶囊（1:1 复刻图 2 右侧整洁感）
    const rightStrip = createNode('RightFuncStrip', 96, 470, this.root, 306, 175);
    drawBox(rightStrip, 96, 470, '#1D182C', 48, undefined, 0, 130);

    const rightFuncs = [
      { label: '日常', shortTag: '日', iconKey: 'func_daily', accentHex: '#FBBF24', dot: true },
      { label: '签到', shortTag: '签', iconKey: 'func_signin', accentHex: '#F472B6', dot: true },
      { label: '集市', shortTag: '市', iconKey: 'func_market', accentHex: '#34D399', dot: false },
      { label: '邮件', shortTag: '邮', iconKey: 'func_mail', accentHex: '#60A5FA', dot: false },
      { label: '排行', shortTag: '榜', iconKey: 'func_rank', accentHex: '#C084FC', dot: false },
    ];
    rightFuncs.forEach((f, i) => {
      createActivityButton(this.root, 306, 355 - i * 92, {
        label: f.label,
        shortTag: f.shortTag,
        iconKey: f.iconKey,
        accentHex: f.accentHex,
        hasRedDot: f.dot,
        size: 74,
        onClick: () => comingSoon(f.label),
      });
    });

    // 6. 底部案几黄金操作区（彻底释放空间，超大图标与主按钮！）
    const actionY = -362;

    // 左下：超大红金挂机宝箱（112px）+ 无底框翠绿描边计时
    const chestWrap = createNode('IdleChestBtn', 120, 128, this.root, -282, actionY + 6);
    chestWrap.addComponent(ButtonFX);
    const chestImg = createNode('ChestImg', 112, 112, chestWrap, 0, 8);
    void ArtAssetManager.inst.applyToNode(chestImg, 'resources', 'art/hall/hall_idle_chest');
    if (idle.minutes > 0) {
      const fb = chestImg.addComponent(IdleBreath);
      fb.mode = BreathMode.Float;
      fb.amp = 4.5;
      fb.period = 1.9;
      const dot = createNode('ChestDot', 26, 26, chestWrap, 42, 46);
      void ArtAssetManager.inst.applyToNode(dot, 'resources', 'art/icons/icon_red_dot');
    }
    createLabel(
      idle.minutes > 0 ? `挂机 ${idle.minutes}分` : '巡逻中',
      18,
      '#86EFAC',
      chestWrap,
      0,
      -42,
      130,
      Label.HorizontalAlign.CENTER,
      '#1C100B',
      3.5,
      true,
    );
    chestWrap.on(Node.EventType.TOUCH_END, () => {
      const res = this.store.claimIdleRewards();
      if (res.ok) {
        AudioManager.inst.playSfx('sfx_coin', 0.85);
        playBezierFly(this.root, {
          from: new Vec3(-282, actionY, 0),
          to: new Vec3(-175, 510, 0),
          count: 8,
          color: '#FDE047',
          radius: 10,
          duration: 0.65,
        });
        ConfettiLayer.burst(this.root, new Vec3(-282, actionY + 30, 0), 30);
        this.cb.onToast(`领取挂机收益：铜钱+${formatNum(res.gold)} 经验丹+${res.expPill}`);
        this.render();
      } else {
        this.cb.onToast('挂机不足 1 分钟，稍后再领');
      }
    });

    // 正中央：超大鎏金祥云「挑 战」主按钮（420×104 + 白色幼圆粗体深棕描边 + 扫光）
    const startBtn = createNode('BtnChallenge', 420, 104, this.root, 0, actionY);
    startBtn.addComponent(ButtonFX);
    void ArtAssetManager.inst.applyToNode(startBtn, 'resources', 'art/hall/btn_challenge_main');
    createLabel('挑  战', 42, '#FFFFFF', startBtn, 0, 2, 300, Label.HorizontalAlign.CENTER, '#6B2F08', 4.5, true);
    attachShineSweep(startBtn, 420, 104, 2.5);
    startBtn.on(Node.EventType.TOUCH_END, () => {
      AudioManager.inst.playSfx('sfx_click', 0.75);
      if (this.store.getTeamHeroSaves().length === 0) {
        showToast(this.root, '请先至少上阵 1 名英雄');
        return;
      }
      this.cb.onStartBattle(data.currentStage);
    });

    // 右下：放大版「布阵」快捷入口（88px，无黑底白字描边压下沿，点击直达门客编队）
    createActivityButton(this.root, 286, actionY + 12, {
      label: '布阵',
      shortTag: '阵',
      iconKey: 'func_formation',
      accentHex: '#FBBF24',
      size: 88,
      onClick: () => this.cb.onOpenTeam(),
    });
  }

  destroy(): void {
    this.root.destroy();
  }
}
