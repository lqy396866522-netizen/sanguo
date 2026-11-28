#!/usr/bin/env node
/** node export_prompt.mjs --id hero_taiyin_idle [--queue path] [--out path] */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot, skillDir } from './repo_root.mjs';

const args = process.argv.slice(2);
let id = null;
let queue = path.join(skillDir(), 'ige_queue_smoke.json');
let out = null;
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--id') id = args[++i];
  else if (args[i] === '--queue') queue = args[++i];
  else if (args[i] === '--out') out = args[++i];
}
if (!id) {
  console.error('--id 必填');
  process.exit(1);
}
const doc = JSON.parse(fs.readFileSync(queue, 'utf8'));
const it = doc.items.find((x) => x.id === id);
if (!it) process.exit(1);
const repo = findRepoRoot();
const dest = out ?? path.join(repo, 'tools/art/ige_inbox', 'smoke-0', `${id}_prompt.txt`);
fs.mkdirSync(path.dirname(dest), { recursive: true });
const body = `# ${it.id}\n宽高比: ${it.aspectRatio}\n格式: 图片\n\n${it.prompt}\n`;
fs.writeFileSync(dest, body, 'utf8');
console.log(dest);