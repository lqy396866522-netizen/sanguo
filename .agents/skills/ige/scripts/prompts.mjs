/** @param {string} appearance */
export function promptHeroIdleZh(appearance, idleDesc) {
  return `2D手机游戏角色序列帧雪碧图，严格排列为4列2行共8帧，Q版2.5D东方古风神话厚涂画风，精致深色粗描边，色彩明快，统一45度俯视背侧三七视角（面向右上方敌军）。
角色：${appearance}。
动作：流畅的8帧循环待机动画（${idleDesc}）。
严格保持一致：8帧中角色的脸型、服饰、武器、体型比例、光影和脚底站位高度完全一致，严禁偏移。
纯白底色（#FFFFFF），每帧之间留足空白间距，无网格线、无边框、无文字、无水印、无地面投影。`;
}

export function promptHeroAttackZh(appearance, windup, strike) {
  return `2D手机游戏角色攻击序列帧雪碧图，严格排列为4列2行共8帧，Q版2.5D东方古风神话厚涂画风，精致深色粗描边，统一45度俯视背侧三七视角（面向右上方）。
角色：${appearance}。
8帧连贯攻击分镜：第1帧预备起手；第2-3帧后拉蓄力并泛起技能微光（${windup}）；第4-6帧高速向前挥击/施法并带炫酷残影拖尾（${strike}）；第7-8帧收招缓冲回到起手姿势。
严格保持一致：8帧中角色外形、服装、比例和脚底落点完全统一。
纯白底色（#FFFFFF），每帧间距充足，无网格线、无边框、无文字、无水印、无地面阴影。`;
}

export function promptHeroAvatarZh(appearance, name) {
  return `2D手机游戏Q版角色头像立绘，单张图无网格，Q版2.5D东方古风神话厚涂，精致深色描边，色彩明快；半身像居中，脚底大致对齐画面下缘；角色：${appearance}（${name}）。
纯白底色（#FFFFFF），无文字无水印，适合裁成160x160圆形头像。`;
}

export function promptEnemyZh(visual, animDesc, isAttack) {
  const anim = isAttack
    ? `流畅8帧猛烈近战向下攻击动画（${animDesc}）`
    : `流畅8帧向下行军行走循环（${animDesc}）`;
  return `2D手机游戏敌怪序列帧雪碧图，严格排列为4列2行共8帧，Q版2.5D东方古风奇幻厚涂，精致深色描边，统一45度俯视正面视角（面朝画面下方城墙冲锋）。
怪物：${visual}。
动画：${anim}。
8帧外形、比例、脚底居中位置完全一致。
纯白底色（#FFFFFF），帧间留白充足，无网格线、无边框、无文字、无水印、无地面阴影。`;
}

export function promptVfxUltZh(storyboard) {
  return `2D游戏技能大招特效序列帧雪碧图（用于Additive叠加发光），严格排列为4列3行共12帧，高饱和仙侠霓虹发光厚涂画风，俯视角，每帧特效绝对居中。
特效分镜：${storyboard}。
发光核心极亮、边缘柔和羽化、色彩对比强烈。
纯黑底色（#000000），无人物、无地面、无网格线、无边框、无文字、无水印，帧与帧之间留足黑色间距。`;
}

export function promptStatusSheetEn() {
  return `2D mobile game status buff/debuff icon sheet, strictly arranged in a clean 3x3 grid (9 distinct square icons total), Q-version Chinese fantasy thick-painted UI icon style, bold dark outlines, glossy high-contrast readability at small size:
Row 1: (1) orange-red burning flame, (2) toxic green poison skull droplet, (3) pink cracked heart vulnerability target;
Row 2: (4) broken blue-silver shield armor break, (5) icy blue snowflake slow arrow, (6) frozen crystal ice block;
Row 3: (7) golden spinning dizzy stars stun, (8) glowing emerald-gold protective shield, (9) blazing red-gold lightning crit spark.
Pure flat solid white background (#FFFFFF), generous spacing, NO grid lines, NO text, NO watermarks.`;
}