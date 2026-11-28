#!/usr/bin/env node
/**
 * 本机 worker：claim → ego 出图(canvas) → ingest（无浏览器「下载」）
 *
 * node .agents/skills/ige/scripts/run_ige_worker.mjs --worker smoke-0 --task-space ige-taiyin-smoke
 * node ... --once   # 只跑一条
 * node ... --dismiss-hint   # 仅打印如何关掉卡住的另存为
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { findRepoRoot, skillDir } from './repo_root.mjs';

const EGO_IMPORT = `await import('file:///H:/sanguo_tafang/.agents/skills/ige/scripts/ego_generate_one.mjs')`;

function parseArgs(argv) {
  const paths = JSON.parse(fs.readFileSync(path.join(skillDir(), 'paths.json'), 'utf8'));
  const opts = {
    worker: 'w1',
    queue: null,
    once: false,
    max: 999,
    taskSpace: null,
    explicitTaskSpace: false,
    setupImageMode: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--worker' && argv[i + 1]) opts.worker = argv[++i];
    else if (a === '--task-space' && argv[i + 1]) {
      opts.taskSpace = argv[++i];
      opts.explicitTaskSpace = true;
    }
    else if (a === '--setup-image-mode') opts.setupImageMode = true;
    else if (a === '--queue' && argv[i + 1]) opts.queue = argv[++i];
    else if (a === '--once') opts.once = true;
    else if (a === '--max' && argv[i + 1]) opts.max = Number(argv[++i]);
    else if (a === '--dismiss-hint') {
      console.log(
        '若「另存为」卡住：点【取消】或按 Esc，勿保存到 vfx。批量脚本已禁用「下载」按钮，仅用 canvas 导出。',
      );
      process.exit(0);
    }
  }
  if (!opts.explicitTaskSpace) {
    opts.taskSpace =
      opts.worker === 'w1' || opts.worker === 'smoke-0'
        ? 'ige-taiyin-smoke'
        : `ige-batch-${opts.worker}`;
  }
  return opts;
}

function claim(opts) {
  const q = opts.queue || path.join(skillDir(), 'ige_queue.json');
  const r = spawnSync(
    'node',
    [path.join(skillDir(), 'scripts', 'queue_claim.mjs'), 'next', '--worker', opts.worker, '--queue', q],
    { encoding: 'utf8' },
  );
  if (r.stdout.includes('NO_PENDING')) return null;
  const start = r.stdout.indexOf('{');
  if (start < 0) throw new Error(r.stderr || r.stdout);
  return { item: JSON.parse(r.stdout.slice(start)), queuePath: q };
}

function main() {
  const opts = parseArgs(process.argv);
  const repo = findRepoRoot();
  const paths = JSON.parse(fs.readFileSync(path.join(skillDir(), 'paths.json'), 'utf8'));
  const inbox = path.join(repo, paths.inboxBase, opts.worker);
  fs.mkdirSync(inbox, { recursive: true });

  let n = 0;
  while (n < opts.max) {
    const claimed = claim(opts);
    if (!claimed) {
      console.log('queue empty');
      break;
    }
    const { item, queuePath } = claimed;
    const outPath = path.join(inbox, `${item.id}.png`);
    const jobFile = path.join(inbox, 'current_job.json');
    fs.writeFileSync(
      jobFile,
      JSON.stringify({
        id: item.id,
        prompt: item.prompt,
        aspectRatio: item.aspectRatio,
        outPath,
        taskSpace: opts.taskSpace,
        useExistingWindow: true,
        setupImageMode: opts.setupImageMode && n === 0,
      }),
      'utf8',
    );
    console.log('taskSpace', opts.taskSpace, '(ego lite 里应看到该窗口在操作)');

    console.log('=== generate', item.id, '===');
    const ego = spawnSync('ego-browser', ['nodejs', '-e', EGO_IMPORT], {
      encoding: 'utf8',
      timeout: 300_000,
      env: { ...process.env, IGE_JOB_PATH: jobFile },
    });
    if (ego.status !== 0) {
      console.error(ego.stdout, ego.stderr);
      spawnSync('node', [
        path.join(skillDir(), 'scripts', 'queue_claim.mjs'),
        'complete',
        '--id',
        item.id,
        '--status',
        'failed',
        '--queue',
        queuePath,
      ]);
      break;
    }

    spawnSync(
      'node',
      [
        path.join(skillDir(), 'scripts', 'ingest_ige_download.mjs'),
        '--id',
        item.id,
        '--src',
        outPath,
        '--queue',
        queuePath,
        '--no-post',
      ],
      { stdio: 'inherit' },
    );

    n++;
    if (opts.once) break;
    console.log('pause 15s…');
    spawnSync('powershell', ['-Command', 'Start-Sleep -Seconds 15'], { stdio: 'ignore' });
  }
}

main();