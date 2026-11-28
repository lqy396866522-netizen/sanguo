#!/usr/bin/env node
/**
 * 并行调用 gpt.ge 文生图（配置见 tools/art/gpt-ge.config.json）
 *
 *   node tools/art/batch_gpt_ge.mjs --queue tools/art/hall_image_manifest.json --concurrency 4
 *   node tools/art/batch_gpt_ge.mjs --queue .agents/skills/ige/ige_queue.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadGptGeConfig } from './gpt_ge_config.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function parseArgs(argv) {
  const opts = {
    concurrency: 4,
    model: null,
    queue: path.join(REPO, '.agents/skills/ige/ige_queue.json'),
    only: null,
    quality: null,
    delayMs: 500,
    force: false,
  };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--concurrency' && argv[i + 1]) opts.concurrency = Math.max(1, Number(argv[++i]));
    else if (a === '--model' && argv[i + 1]) opts.model = argv[++i];
    else if (a === '--queue' && argv[i + 1]) opts.queue = argv[++i];
    else if (a === '--only' && argv[i + 1]) opts.only = argv[++i];
    else if (a === '--quality' && argv[i + 1]) opts.quality = argv[++i];
    else if (a === '--delay-ms' && argv[i + 1]) opts.delayMs = Number(argv[++i]);
    else if (a === '--force') opts.force = true;
  }
  if (!path.isAbsolute(opts.queue)) {
    opts.queue = path.join(REPO, opts.queue);
  }
  return opts;
}

function existsNonEmpty(p) {
  try {
    return fs.statSync(p).size > 1024;
  } catch {
    return false;
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function generateOne(cfg, item, opts, logStream) {
  const out = path.join(REPO, item.destDir, item.destFile);
  if (!opts.force && existsNonEmpty(out)) {
    const line = { id: item.id, status: 'skip', out };
    logStream.write(`${JSON.stringify(line)}\n`);
    console.log('SKIP', item.id);
    return { ok: true, skipped: true };
  }

  const sizeBy = cfg.sizeByAspect;
  const size = sizeBy[item.aspectRatio] || item.size || '1024x1024';
  const defaults = cfg.defaults;
  const outputFormat = item.output_format || defaults.output_format || 'png';
  const body = {
    model: opts.model || defaults.model,
    prompt: item.prompt,
    n: defaults.n ?? 1,
    size,
    response_format: defaults.response_format || 'b64_json',
    output_format: outputFormat,
    quality: opts.quality || defaults.quality || 'high',
    background: item.background || defaults.background || 'opaque',
  };

  let lastErr;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(cfg.apiUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${cfg.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      const text = await res.text();
      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${text.slice(0, 800)}`);
      }
      const json = JSON.parse(text);
      const b64 = json.data?.[0]?.b64_json;
      const url = json.data?.[0]?.url;
      if (!b64 && !url) throw new Error(`no image: ${text.slice(0, 300)}`);

      fs.mkdirSync(path.dirname(out), { recursive: true });
      if (b64) fs.writeFileSync(out, Buffer.from(b64, 'base64'));
      else {
        const img = await fetch(url);
        if (!img.ok) throw new Error(`download ${img.status}`);
        fs.writeFileSync(out, Buffer.from(await img.arrayBuffer()));
      }
      const bytes = fs.statSync(out).size;
      const line = { id: item.id, status: 'ok', out, bytes, size, usage: json.usage };
      logStream.write(`${JSON.stringify(line)}\n`);
      console.log('OK', item.id, bytes, size);
      await sleep(opts.delayMs);
      return { ok: true };
    } catch (e) {
      lastErr = e;
      const wait = attempt * 4000;
      console.warn('RETRY', item.id, attempt, String(e).slice(0, 200), `wait ${wait}ms`);
      await sleep(wait);
    }
  }
  const line = { id: item.id, status: 'failed', error: String(lastErr) };
  logStream.write(`${JSON.stringify(line)}\n`);
  console.error('FAIL', item.id, lastErr);
  return { ok: false };
}

async function main() {
  const cfg = loadGptGeConfig();
  const opts = parseArgs(process.argv);
  const doc = JSON.parse(fs.readFileSync(opts.queue, 'utf8'));
  let items = doc.items ?? doc;
  if (opts.only === 'heroes') {
    items = items.filter((i) => i.assetKind?.startsWith('hero_'));
  }
  items = items.filter((i) => i.prompt && i.destDir && i.destFile);

  const logPath = path.join(REPO, 'tools/art/gpt_ge_batch_log.jsonl');
  const logStream = fs.createWriteStream(logPath, { flags: 'a' });
  const model = opts.model || cfg.defaults.model;
  console.log('queue', items.length, 'concurrency', opts.concurrency, 'model', model, 'force', opts.force);
  console.log('api', cfg.apiUrl);
  console.log('log', logPath);

  let next = 0;
  let ok = 0;
  let fail = 0;
  let skip = 0;

  async function worker(wid) {
    for (;;) {
      const i = next++;
      if (i >= items.length) break;
      const item = items[i];
      console.log(`[w${wid}] start`, item.id);
      const r = await generateOne(cfg, item, opts, logStream);
      if (r.skipped) skip++;
      else if (r.ok) ok++;
      else fail++;
    }
  }

  await Promise.all(
    Array.from({ length: opts.concurrency }, (_, i) => worker(i + 1)),
  );
  logStream.end();
  console.log('DONE', { ok, skip, fail, total: items.length });
  if (fail) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});