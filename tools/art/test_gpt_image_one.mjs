#!/usr/bin/env node
/**
 * POST https://api.gpt.ge/v1/images/generations（Apifox 文生图 gpt-image）
 * 用法：IGE_GPT_GE_KEY=sk-... node tools/art/test_gpt_image_one.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

import { loadGptGeConfig } from './gpt_ge_config.mjs';

const cfg = loadGptGeConfig();

const prompt =
  '2D手机游戏Q版角色头像立绘，单张图无网格，Q版2.5D东方古风神话厚涂，精致深色描边，色彩明快；半身像居中，脚底大致对齐画面下缘；角色：Q版项羽，黑金重甲、血红大披风、双翅头盔、天龙破城戟（西楚霸王）。\n纯白底色（#FFFFFF），无文字无水印，适合裁成160x160圆形头像。';

const out = path.resolve(
  'H:/sanguo_tafang/assets/bundles/art_battle/heroes/hero_xiangyu_avatar.png',
);

const body = {
  ...cfg.defaults,
  model: cfg.defaults.model,
  prompt,
  size: cfg.sizeByAspect['1:1'] || '1024x1024',
};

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
  console.error('HTTP', res.status, text.slice(0, 2000));
  process.exit(1);
}

const json = JSON.parse(text);
const b64 = json.data?.[0]?.b64_json;
const url = json.data?.[0]?.url;
if (!b64 && !url) {
  console.error('无图像数据', text.slice(0, 500));
  process.exit(1);
}

fs.mkdirSync(path.dirname(out), { recursive: true });
if (b64) {
  fs.writeFileSync(out, Buffer.from(b64, 'base64'));
} else {
  const img = await fetch(url);
  fs.writeFileSync(out, Buffer.from(await img.arrayBuffer()));
}

const st = fs.statSync(out);
console.log('OK', out, st.size, 'bytes', 'usage', json.usage ?? '');