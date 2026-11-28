import fs from 'node:fs';
import path from 'node:path';
import {
  promptHeroAttackZh,
  promptHeroAvatarZh,
  promptHeroIdleZh,
} from '../../.agents/skills/ige/scripts/prompts.mjs';

const repo = 'H:/sanguo_tafang';
const heroesDir = path.join(repo, 'assets/bundles/art_battle/heroes');
const units = JSON.parse(
  fs.readFileSync(path.join(repo, '.agents/skills/ige/data/art_units.json'), 'utf8'),
);
const exists = new Set(fs.readdirSync(heroesDir).filter((f) => f.endsWith('.png')));

let n = 0;
for (const h of units.heroes) {
  const triple = [
    {
      kind: '头像',
      aspect: '1:1',
      file: `hero_${h.id}_avatar.png`,
      prompt: promptHeroAvatarZh(h.appearanceZh, h.name),
    },
    {
      kind: '待机',
      aspect: '16:9',
      file: `hero_${h.id}_idle_4x2_8f.png`,
      prompt: promptHeroIdleZh(h.appearanceZh, h.idleZh),
    },
    {
      kind: '攻击',
      aspect: '16:9',
      file: `hero_${h.id}_attack_4x2_8f.png`,
      prompt: promptHeroAttackZh(h.appearanceZh, h.attackWindupZh, h.attackStrikeZh),
    },
  ];
  for (const t of triple) {
    if (exists.has(t.file)) continue;
    n++;
    const dest = path.join(heroesDir, t.file).replace(/\\/g, '/');
    console.log(`\n## ${n}. ${h.name} · ${t.kind}`);
    console.log(`- 文件名：\`${t.file}\``);
    console.log(`- 保存路径：\`${dest}\``);
    console.log(`- Gemini：制作图片 → 格式「图片」→ 宽高比 **${t.aspect}**`);
    console.log(`\n\`\`\`text\n${t.prompt}\n\`\`\``);
  }
}
console.log(`\n---\n共 ${n} 张待生成（ heroes 目录已存在则已跳过）`);