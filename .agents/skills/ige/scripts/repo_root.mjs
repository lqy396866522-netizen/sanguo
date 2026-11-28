import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** 从 .agents/skills/ige/scripts 上溯到仓库根 */
export function findRepoRoot() {
  let d = __dirname;
  for (let i = 0; i < 6; i++) {
    if (fs.existsSync(path.join(d, 'assets', 'scripts', 'GameApp.ts'))) return d;
    d = path.dirname(d);
  }
  throw new Error('找不到 sanguo_tafang 仓库根（需含 assets/scripts/GameApp.ts）');
}

export function skillDir() {
  return path.join(findRepoRoot(), '.agents', 'skills', 'ige');
}