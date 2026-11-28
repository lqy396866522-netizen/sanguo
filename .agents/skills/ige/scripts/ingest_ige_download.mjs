#!/usr/bin/env node
/**
 * 将下载图落入 assets/bundles/art_battle/...
 *
 * node ingest_ige_download.mjs --id hero_taiyin_idle --src path/to/file.png
 * node ingest_ige_download.mjs --id hero_taiyin_idle --worker smoke-0
 *   （从 tools/art/ige_inbox/<worker>/ 或 inbox 根目录取最新 png）
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { findRepoRoot, skillDir } from './repo_root.mjs';

function parseArgs(argv) {
  const opts = {
    id: null,
    src: null,
    worker: null,
    queue: null,
    skipExisting: true,
    postProcess: true,
    forcePost: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--id' && argv[i + 1]) opts.id = argv[++i];
    else if (a === '--src' && argv[i + 1]) opts.src = argv[++i];
    else if (a === '--worker' && argv[i + 1]) opts.worker = argv[++i];
    else if (a === '--queue' && argv[i + 1]) opts.queue = argv[++i];
    else if (a === '--from' && argv[i + 1]) opts.from = argv[++i];
    else if (a === '--no-skip-existing') opts.skipExisting = false;
    else if (a === '--no-post') opts.postProcess = false;
    else if (a === '--post-process') opts.forcePost = true;
  }
  return opts;
}

function queuePath(opts) {
  if (opts.queue) return path.isAbsolute(opts.queue) ? opts.queue : path.resolve(process.cwd(), opts.queue);
  return path.join(skillDir(), 'ige_queue.json');
}

function newestPng(dir) {
  if (!fs.existsSync(dir)) return null;
  const files = fs
    .readdirSync(dir)
    .filter((f) => /\.(png|webp|jpeg|jpg)$/i.test(f))
    .map((f) => ({ f, mtime: fs.statSync(path.join(dir, f)).mtimeMs }))
    .sort((a, b) => b.mtime - a.mtime);
  return files[0] ? path.join(dir, files[0].f) : null;
}

function findItem(opts) {
  const qp = queuePath(opts);
  const doc = JSON.parse(fs.readFileSync(qp, 'utf8'));
  const it = doc.items.find((x) => x.id === opts.id);
  if (!it) throw new Error(`队列中无 id: ${opts.id}`);
  return { doc, it, qp };
}

function isSpriteSheet(destFile) {
  return /_4x2_\d+f\.|_4x3_\d+f\./i.test(destFile);
}

function runPost(repoRoot, item, destAbs, opts) {
  const kind = item.assetKind;
  const py = path.join(repoRoot, 'tools', 'art', 'process_art.py');
  if (!fs.existsSync(py)) return;
  // 雪碧整图勿用 sprite 模式（会压成单帧 256）；仅头像或 --post-process 强制后处理
  if (isSpriteSheet(item.destFile) && !opts.forcePost) return;
  if (kind === 'vfx_ult' && opts.forcePost) {
    spawnSync('python', [py, 'vfx', destAbs, destAbs], { cwd: repoRoot, stdio: 'inherit' });
  } else if (kind === 'hero_avatar') {
    spawnSync('python', [py, 'sprite', destAbs, destAbs, '--size', '160'], {
      cwd: repoRoot,
      stdio: 'inherit',
    });
  } else if (
    opts.forcePost &&
    (kind === 'hero_idle' ||
      kind === 'hero_attack' ||
      kind === 'enemy_move' ||
      kind === 'enemy_attack')
  ) {
    spawnSync('python', [py, 'sprite', destAbs, destAbs], { cwd: repoRoot, stdio: 'inherit' });
  }
}

function main() {
  const opts = parseArgs(process.argv);
  if (!opts.id) {
    console.error('--id 必填');
    process.exit(1);
  }
  const repoRoot = findRepoRoot();
  const paths = JSON.parse(fs.readFileSync(path.join(skillDir(), 'paths.json'), 'utf8'));
  const { it } = findItem(opts);

  let src = opts.src;
  if (!src) {
    const base = path.join(repoRoot, paths.inboxBase);
    const dirs = [];
    if (opts.from) dirs.push(path.resolve(opts.from));
    if (opts.worker) dirs.push(path.join(base, opts.worker));
    dirs.push(base);
    for (const d of dirs) {
      src = newestPng(d);
      if (src) break;
    }
  }
  if (!src || !fs.existsSync(src)) {
    console.error('找不到源图，请 --src 或放入 ige_inbox');
    process.exit(1);
  }

  const destAbs = path.join(repoRoot, it.destDir, it.destFile);
  fs.mkdirSync(path.dirname(destAbs), { recursive: true });

  if (opts.skipExisting && fs.existsSync(destAbs) && fs.statSync(destAbs).size > 0) {
    console.log(`skip existing ${destAbs}`);
    return;
  }

  fs.copyFileSync(src, destAbs);
  console.log(`ingested ${src} -> ${destAbs}`);

  if (opts.postProcess) runPost(repoRoot, it, destAbs, opts);

  if (it.destFile === 'status_icons_3x3.png') {
    const split = path.join(skillDir(), 'scripts', 'split_status_3x3.py');
    if (fs.existsSync(split)) {
      spawnSync(
        'python',
        [split, destAbs, path.join(repoRoot, paths.destDirs.status)],
        { cwd: repoRoot, stdio: 'inherit' },
      );
    }
  }

  spawnSync(
    'node',
    [
      path.join(skillDir(), 'scripts', 'queue_claim.mjs'),
      'complete',
      '--id',
      opts.id,
      '--status',
      'done',
      ...(opts.queue ? ['--queue', opts.queue] : []),
    ],
    { stdio: 'inherit' },
  );
}

main();