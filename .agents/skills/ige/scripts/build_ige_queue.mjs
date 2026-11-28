#!/usr/bin/env node
/**
 * 生成 Gemini 批图队列 ige_queue.json
 *
 * node .agents/skills/ige/scripts/build_ige_queue.mjs
 * node ... --heroes taiyin,nezha --only idle
 * node ... --shard 0/4
 */
import fs from 'node:fs';
import path from 'node:path';
import { findRepoRoot, skillDir } from './repo_root.mjs';
import {
  promptEnemyZh,
  promptHeroAttackZh,
  promptHeroAvatarZh,
  promptHeroIdleZh,
  promptStatusSheetEn,
  promptVfxUltZh,
} from './prompts.mjs';

function parseArgs(argv) {
  const opts = {
    heroes: null,
    enemies: null,
    only: null,
    includeAvatar: true,
    includeVfx: true,
    includeEnemies: true,
    includeStatus: true,
    shard: null,
    out: null,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--heroes' && argv[i + 1]) opts.heroes = argv[++i].split(',').map((s) => s.trim());
    else if (a === '--enemies' && argv[i + 1]) opts.enemies = argv[++i].split(',').map((s) => s.trim());
    else if (a === '--only' && argv[i + 1]) opts.only = argv[++i];
    else if (a === '--shard' && argv[i + 1]) opts.shard = argv[++i];
    else if (a === '--out' && argv[i + 1]) opts.out = argv[++i];
    else if (a === '--no-avatar') opts.includeAvatar = false;
    else if (a === '--no-vfx') opts.includeVfx = false;
    else if (a === '--no-enemies') opts.includeEnemies = false;
    else if (a === '--no-status') opts.includeStatus = false;
  }
  return opts;
}

function baseItem(fields) {
  return {
    workerId: null,
    claimedAt: null,
    error: null,
    status: 'pending',
    geminiFormat: '图片',
    ...fields,
  };
}

function fileExists(repoRoot, relDir, destFile) {
  const p = path.join(repoRoot, relDir, destFile);
  try {
    return fs.statSync(p).size > 0;
  } catch {
    return false;
  }
}

function shouldSkipItem(repoRoot, destDir, destFile, skipNames) {
  if (skipNames?.includes(destFile)) return true;
  return fileExists(repoRoot, destDir, destFile);
}

function main() {
  const opts = parseArgs(process.argv);
  const repoRoot = findRepoRoot();
  const paths = JSON.parse(fs.readFileSync(path.join(skillDir(), 'paths.json'), 'utf8'));
  const units = JSON.parse(fs.readFileSync(path.join(skillDir(), 'data', 'art_units.json'), 'utf8'));
  const ar = paths.aspectRatioByKind;

  let heroes = units.heroes;
  if (opts.heroes) heroes = heroes.filter((h) => opts.heroes.includes(h.id));

  const items = [];

  const want = (kind) => !opts.only || opts.only === kind;

  for (const h of heroes) {
    const skip = h.skipIfExists ?? [];
    if (want('avatar') && opts.includeAvatar) {
      const destFile = `hero_${h.id}_avatar.png`;
      if (!shouldSkipItem(repoRoot, paths.destDirs.heroes, destFile, skip)) {
        items.push(
          baseItem({
            id: `hero_${h.id}_avatar`,
            assetKind: 'hero_avatar',
            aspectRatio: ar.hero_avatar,
            destDir: paths.destDirs.heroes,
            destFile,
            prompt: promptHeroAvatarZh(h.appearanceZh, h.name),
          }),
        );
      }
    }
    if (want('idle')) {
      const destFile = `hero_${h.id}_idle_4x2_8f.png`;
      if (!shouldSkipItem(repoRoot, paths.destDirs.heroes, destFile, skip)) {
        items.push(
          baseItem({
            id: `hero_${h.id}_idle`,
            assetKind: 'hero_idle',
            aspectRatio: ar.hero_idle,
            destDir: paths.destDirs.heroes,
            destFile,
            prompt: promptHeroIdleZh(h.appearanceZh, h.idleZh),
          }),
        );
      }
    }
    if (want('attack')) {
      const destFile = `hero_${h.id}_attack_4x2_8f.png`;
      if (!shouldSkipItem(repoRoot, paths.destDirs.heroes, destFile, skip)) {
        items.push(
          baseItem({
            id: `hero_${h.id}_attack`,
            assetKind: 'hero_attack',
            aspectRatio: ar.hero_attack,
            destDir: paths.destDirs.heroes,
            destFile,
            prompt: promptHeroAttackZh(h.appearanceZh, h.attackWindupZh, h.attackStrikeZh),
          }),
        );
      }
    }
  }

  if (opts.includeVfx && want('ult')) {
    {
      for (const v of units.vfx) {
        if (opts.heroes && !opts.heroes.includes(v.id)) continue;
        const destFile = `vfx_${v.id}_ult_4x3_12f.png`;
        const skip = v.skipIfExists ?? [];
        if (!shouldSkipItem(repoRoot, paths.destDirs.vfx, destFile, skip)) {
          items.push(
            baseItem({
              id: `vfx_${v.id}_ult`,
              assetKind: 'vfx_ult',
              aspectRatio: ar.vfx_ult,
              destDir: paths.destDirs.vfx,
              destFile,
              prompt: promptVfxUltZh(v.storyboardZh),
            }),
          );
        }
      }
    }
  }

  if (opts.includeEnemies && !opts.only) {
    let enemies = units.enemies;
    if (opts.enemies) enemies = enemies.filter((e) => opts.enemies.includes(e.id));
    for (const e of enemies) {
      const moveFile = `${e.id}_move_4x2_8f.png`;
      if (!fileExists(repoRoot, paths.destDirs.enemies, moveFile)) {
        items.push(
          baseItem({
            id: `enemy_${e.id}_move`,
            assetKind: 'enemy_move',
            aspectRatio: ar.enemy_move,
            destDir: paths.destDirs.enemies,
            destFile: moveFile,
            prompt: promptEnemyZh(e.visualZh, e.moveAnim, false),
          }),
        );
      }
      const atkFile = units.enemyAttackFilenames[e.id] ?? `${e.id}_attack_4x2_8f.png`;
      if (!fileExists(repoRoot, paths.destDirs.enemies, atkFile)) {
        items.push(
          baseItem({
            id: `enemy_${e.id}_attack`,
            assetKind: 'enemy_attack',
            aspectRatio: ar.enemy_attack,
            destDir: paths.destDirs.enemies,
            destFile: atkFile,
            prompt: promptEnemyZh(e.visualZh, e.attackAnim, true),
          }),
        );
      }
    }
  }

  if (opts.includeStatus && !opts.only) {
    const destFile = units.statusSheetDest;
    if (!fileExists(repoRoot, paths.destDirs.status, destFile)) {
      items.push(
        baseItem({
          id: 'status_sheet_3x3',
          assetKind: 'status_sheet',
          aspectRatio: ar.status_sheet,
          destDir: paths.destDirs.status,
          destFile,
          prompt: promptStatusSheetEn(),
        }),
      );
    }
  }

  let finalItems = items;
  if (opts.shard) {
    const [idxStr, nStr] = opts.shard.split('/');
    const idx = Number(idxStr);
    const n = Number(nStr);
    if (!Number.isFinite(idx) || !Number.isFinite(n) || n < 1) {
      console.error('无效 --shard i/n');
      process.exit(1);
    }
    finalItems = items.filter((_, i) => i % n === idx);
  }

  const outRel =
    opts.out ??
    (opts.shard ? `ige_queue_shard_${opts.shard.replace('/', '_')}.json` : 'ige_queue.json');
  const outPath = path.isAbsolute(outRel) ? outRel : path.join(skillDir(), outRel);

  const doc = {
    version: 1,
    createdAt: new Date().toISOString(),
    geminiUrl: paths.geminiUrl,
    repoRoot,
    items: finalItems,
  };

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, JSON.stringify(doc, null, 2), 'utf8');
  console.log(`wrote ${outPath} (${finalItems.length} items)`);
}

main();