#!/usr/bin/env node
/**
 * 队列认领（多 Agent / 多浏览器并行）
 *
 * node queue_claim.mjs next --worker smoke-0 [--queue path]
 * node queue_claim.mjs complete --id hero_taiyin_idle --status done
 * node queue_claim.mjs release-stale --minutes 30
 * node queue_claim.mjs list
 */
import fs from 'node:fs';
import path from 'node:path';
import { skillDir } from './repo_root.mjs';

function defaultQueuePath(custom) {
  if (custom) return path.isAbsolute(custom) ? custom : path.resolve(process.cwd(), custom);
  return path.join(skillDir(), 'ige_queue.json');
}

function withLock(queuePath, fn) {
  const lockPath = `${queuePath}.lock`;
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    try {
      fs.writeFileSync(lockPath, String(process.pid), { flag: 'wx' });
      break;
    } catch {
      // wait
      const start = Date.now();
      while (Date.now() - start < 80) {}
    }
  }
  if (!fs.existsSync(lockPath)) throw new Error(`无法获取锁: ${lockPath}`);
  try {
    return fn();
  } finally {
    try {
      fs.unlinkSync(lockPath);
    } catch {
      /* ignore */
    }
  }
}

function loadQueue(queuePath) {
  return JSON.parse(fs.readFileSync(queuePath, 'utf8'));
}

function saveQueue(queuePath, doc) {
  fs.writeFileSync(queuePath, JSON.stringify(doc, null, 2), 'utf8');
}

function parseArgs(argv) {
  const cmd = argv[2];
  const opts = { queue: null, worker: null, id: null, status: 'done', minutes: 30 };
  for (let i = 3; i < argv.length; i++) {
    if (argv[i] === '--queue' && argv[i + 1]) opts.queue = argv[++i];
    else if (argv[i] === '--worker' && argv[i + 1]) opts.worker = argv[++i];
    else if (argv[i] === '--id' && argv[i + 1]) opts.id = argv[++i];
    else if (argv[i] === '--status' && argv[i + 1]) opts.status = argv[++i];
    else if (argv[i] === '--minutes' && argv[i + 1]) opts.minutes = Number(argv[++i]);
  }
  return { cmd, opts };
}

function main() {
  const { cmd, opts } = parseArgs(process.argv);
  const queuePath = defaultQueuePath(opts.queue);
  if (!fs.existsSync(queuePath)) {
    console.error(`队列不存在: ${queuePath}`);
    process.exit(1);
  }

  if (cmd === 'list') {
    const doc = loadQueue(queuePath);
    for (const it of doc.items) {
      console.log(`${it.status.padEnd(12)} ${it.id} -> ${it.destFile}`);
    }
    return;
  }

  if (cmd === 'release-stale') {
    withLock(queuePath, () => {
      const doc = loadQueue(queuePath);
      const cutoff = Date.now() - opts.minutes * 60_000;
      let n = 0;
      for (const it of doc.items) {
        if (it.status === 'in_progress' && it.claimedAt && new Date(it.claimedAt).getTime() < cutoff) {
          it.status = 'pending';
          it.workerId = null;
          it.claimedAt = null;
          n++;
        }
      }
      saveQueue(queuePath, doc);
      console.log(`released ${n} stale items`);
    });
    return;
  }

  if (cmd === 'next') {
    if (!opts.worker) {
      console.error('--worker 必填');
      process.exit(1);
    }
    const item = withLock(queuePath, () => {
      const doc = loadQueue(queuePath);
      const it = doc.items.find((x) => x.status === 'pending');
      if (!it) return null;
      it.status = 'in_progress';
      it.workerId = opts.worker;
      it.claimedAt = new Date().toISOString();
      saveQueue(queuePath, doc);
      return it;
    });
    if (!item) {
      console.log('NO_PENDING');
      process.exit(0);
    }
    console.log(JSON.stringify(item, null, 2));
    return;
  }

  if (cmd === 'complete') {
    if (!opts.id) {
      console.error('--id 必填');
      process.exit(1);
    }
    withLock(queuePath, () => {
      const doc = loadQueue(queuePath);
      const it = doc.items.find((x) => x.id === opts.id);
      if (!it) {
        console.error('未找到 id');
        process.exit(1);
      }
      it.status = opts.status === 'failed' ? 'failed' : 'done';
      if (opts.status === 'failed') it.error = it.error ?? 'failed';
      it.workerId = null;
      it.claimedAt = null;
      saveQueue(queuePath, doc);
      console.log(`ok ${it.id} -> ${it.status}`);
    });
    return;
  }

  console.error('用法: next | complete | release-stale | list');
  process.exit(1);
}

main();