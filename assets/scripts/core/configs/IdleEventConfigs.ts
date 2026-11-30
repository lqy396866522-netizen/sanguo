/**
 * 10 条华夏神话典故与历史人物轶事巡城事件配置表
 * 规则：
 * - 累积挂机 ≥ 4 小时领取时，有 20% 概率触发随机不连重事件
 * - 所有选项均保证正向期望收益；消耗型选项（optionA）资源不足时自动置灰，optionB 永远免费保底
 */

export interface PatrolChoiceConfig {
  label: string;
  cost?: Record<string, number>;
  costText?: string;
  rewards: Record<string, number>;
  rewardText: string;
  outcomeText: string;
}

export interface PatrolEventConfig {
  id: string;
  title: string;
  story: string;
  choices: [PatrolChoiceConfig, PatrolChoiceConfig];
}

export const PATROL_EVENT_CONFIGS: PatrolEventConfig[] = [
  {
    id: 'patrol_01',
    title: '饥荒施粥',
    story: '巡城至南门，见数十流民因荒年饥寒交迫，若开仓施粥可获百姓拥戴，或派兵指引其前往官驿安置。',
    choices: [
      {
        label: '开仓施粥济民',
        cost: { food: 400 },
        costText: '消耗 400 粮草',
        rewards: { gem: 80, recruit_seal: 2 },
        rewardText: '元宝×80 招贤印×2',
        outcomeText: '百姓感念主公仁德，纷纷献上祖传玉璧与举荐信！',
      },
      {
        label: '指引官驿安置',
        rewards: { coin: 800, food: 200 },
        rewardText: '铜钱×800 粮草×200',
        outcomeText: '官驿有序收容流民，城内治安稳固，商户赠礼致谢。',
      },
    ],
  },
  {
    id: 'patrol_02',
    title: '卧龙借箭',
    story: '江面大雾弥漫，军师建议趁夜派出草船借箭，需先备齐军资犒赏水手，亦可原地固守拾取流矢。',
    choices: [
      {
        label: '犒赏水手夜出借箭',
        cost: { coin: 600 },
        costText: '消耗 600 铜钱',
        rewards: { tier_token: 6, sweep_token: 2 },
        rewardText: '将符×6 扫荡令×2',
        outcomeText: '满载十万利箭凯旋而归，军威大振！',
      },
      {
        label: '固守城头拾取流矢',
        rewards: { tier_token: 3, coin: 400 },
        rewardText: '将符×3 铜钱×400',
        outcomeText: '守军谨慎行事，虽无大获却也充实了箭库。',
      },
    ],
  },
  {
    id: 'patrol_03',
    title: '云长刮骨',
    story: '营中猛将箭伤复发，华佗愿施刮骨疗毒之术，需以佳酿灵草佐药；若保守敷药亦可慢慢调养。',
    choices: [
      {
        label: '重金购置灵草佐药',
        cost: { coin: 500 },
        costText: '消耗 500 铜钱',
        rewards: { any_soul: 3, food: 500 },
        rewardText: '万能魂×3 粮草×500',
        outcomeText: '将士对弈谈笑间毒尽伤愈，众门客战意倍增！',
      },
      {
        label: '常规汤药悉心调养',
        rewards: { food: 450, coin: 300 },
        rewardText: '粮草×450 铜钱×300',
        outcomeText: '伤势稳步好转，军医还顺手整理了多余药材入库。',
      },
    ],
  },
  {
    id: 'patrol_04',
    title: '天降灵桃',
    story: '巡视城郊仙林，偶遇一株千年蟠桃树硕果累累，树下灵猴似乎极爱人间干粮。',
    choices: [
      {
        label: '以粮草换取仙桃',
        cost: { food: 350 },
        costText: '消耗 350 粮草',
        rewards: { faction_soul_immortal: 3, gem: 60 },
        rewardText: '仙神阵营魂×3 元宝×60',
        outcomeText: '灵猴喜笑颜开，捧出三枚仙气缭绕的灵桃相赠！',
      },
      {
        label: '静观奇景拾取落果',
        rewards: { food: 300, tier_token: 2 },
        rewardText: '粮草×300 将符×2',
        outcomeText: '拾得几枚落果分与守城将士，精神顿觉清明。',
      },
    ],
  },
  {
    id: 'patrol_05',
    title: '商队借道',
    story: '西域胡商押送奇珍异宝途径城下，愿出重金聘请城防军护送一程，或仅按例缴纳过路关税。',
    choices: [
      {
        label: '派精锐护送三十里',
        cost: { food: 300 },
        costText: '消耗 300 粮草',
        rewards: { coin: 2200, recruit_token: 1 },
        rewardText: '铜钱×2200 招贤令×1',
        outcomeText: '商队平安抵达，胡商大喜过望，奉上重金与招贤玉牌！',
      },
      {
        label: '按例征收过路关税',
        rewards: { coin: 1100 },
        rewardText: '铜钱×1100',
        outcomeText: '国库安稳入账一笔关税，兵卒得以休整。',
      },
    ],
  },
  {
    id: 'patrol_06',
    title: '妖雾袭营',
    story: '巡夜时见城外妖雾翻涌，一队小妖正在搜刮废弃祭坛，趁其不备突袭或可缴获妖魂秘宝。',
    choices: [
      {
        label: '点起火把突袭驱妖',
        cost: { coin: 400 },
        costText: '消耗 400 铜钱',
        rewards: { faction_soul_demon: 3, sweep_token: 2 },
        rewardText: '妖灵阵营魂×3 扫荡令×2',
        outcomeText: '小妖抱头鼠窜，留下祭坛中熠熠生辉的妖灵结晶！',
      },
      {
        label: '鸣金示警严防死守',
        rewards: { coin: 600, tier_token: 3 },
        rewardText: '铜钱×600 将符×3',
        outcomeText: '妖雾见城防严密自行退散，巡夜兵卒获颁嘉奖。',
      },
    ],
  },
  {
    id: 'patrol_07',
    title: '古碑铭文',
    story: '城墙修缮时挖出一块上古兵法石碑，字迹斑驳，若请大儒拓印解读，或能领悟奇谋精髓。',
    choices: [
      {
        label: '重礼延请大儒拓印',
        cost: { coin: 500 },
        costText: '消耗 500 铜钱',
        rewards: { faction_soul_strategist: 3, gem: 60 },
        rewardText: '奇谋阵营魂×3 元宝×60',
        outcomeText: '碑文竟藏失传阵图，众谋士拍案叫绝！',
      },
      {
        label: '自行抄录残篇归档',
        rewards: { coin: 500, food: 350 },
        rewardText: '铜钱×500 粮草×350',
        outcomeText: '虽只识得半数古字，也足以启发军中斥候。',
      },
    ],
  },
  {
    id: 'patrol_08',
    title: '铁匠铸兵',
    story: '城中老铁匠偶得一块玄铁，想借官府炉火锻造名将佩刀，问主公愿否赞助炭火粮饷。',
    choices: [
      {
        label: '赞助炭火粮饷助锻',
        cost: { food: 350 },
        costText: '消耗 350 粮草',
        rewards: { faction_soul_general: 3, tier_token: 5 },
        rewardText: '名将阵营魂×3 将符×5',
        outcomeText: '宝刀出炉寒光凛冽，老铁匠将余料铸成将符奉上！',
      },
      {
        label: '勉励几句赠予官印',
        rewards: { tier_token: 3, coin: 450 },
        rewardText: '将符×3 铜钱×450',
        outcomeText: '铁匠铺生意兴隆，主动为守城士卒免费修补兵器。',
      },
    ],
  },
  {
    id: 'patrol_09',
    title: '仙鹤衔丹',
    story: '晨曦微露，两只丹顶仙鹤盘旋城楼久久不散，口中衔着一枚散发清香的锦囊。',
    choices: [
      {
        label: '焚香礼拜接取锦囊',
        rewards: { gem: 60, sweep_token: 2 },
        rewardText: '元宝×60 扫荡令×2',
        outcomeText: '仙鹤长鸣而去，锦囊中竟藏着熠熠生辉的元宝与军令！',
      },
      {
        label: '撒粮喂鹤共赏瑞兆',
        rewards: { food: 500, coin: 700 },
        rewardText: '粮草×500 铜钱×700',
        outcomeText: '百官见仙鹤栖城皆称大吉，士气大振！',
      },
    ],
  },
  {
    id: 'patrol_10',
    title: '流民投城',
    story: '听闻主公守城有方、屡破妖魔，一批精壮乡勇慕名而来愿效力城防。',
    choices: [
      {
        label: '设宴款待编入精锐',
        cost: { food: 400 },
        costText: '消耗 400 粮草',
        rewards: { recruit_token: 1, tier_token: 4 },
        rewardText: '招贤令×1 将符×4',
        outcomeText: '乡勇感激涕零，引荐城中隐士前来投奔！',
      },
      {
        label: '编入屯田充实粮库',
        rewards: { food: 600, coin: 600 },
        rewardText: '粮草×600 铜钱×600',
        outcomeText: '城郊荒地尽数开垦，粮草与赋税源源不断。',
      },
    ],
  },
];

export const PATROL_EVENT_MAP: Record<string, PatrolEventConfig> = Object.fromEntries(
  PATROL_EVENT_CONFIGS.map((e) => [e.id, e]),
);
