#!/usr/bin/env node
/**
 * 从当前 ego-browser 任务页的 Gemini 生成图导出 PNG（blob 图用 canvas）。
 * ego-browser nodejs -e "await import('file:///H:/sanguo_tafang/.agents/skills/ige/scripts/save_gemini_image.mjs')"
 *
 * 环境：需已存在 taskSpace ige-taiyin-smoke 且对话中已有大图。
 */
import fs from 'node:fs/promises';

const out =
  process.argv[2] || 'H:/sanguo_tafang/tools/art/ige_inbox/smoke-0/gemini_export.png';

const task = await taskSpace('ige-taiyin-smoke');
const page = task.page('p1');

const b64 = await page.evaluate(async () => {
  const imgs = [...document.querySelectorAll('img')];
  const ranked = imgs
    .map((im) => ({ el: im, w: im.naturalWidth || 0, h: im.naturalHeight || 0 }))
    .filter((x) => x.w > 300)
    .sort((a, b) => b.w * b.h - a.w * a.h);
  const im = ranked[0]?.el;
  if (!im) return null;
  const canvas = document.createElement('canvas');
  canvas.width = im.naturalWidth;
  canvas.height = im.naturalHeight;
  canvas.getContext('2d').drawImage(im, 0, 0);
  return { dataUrl: canvas.toDataURL('image/png'), w: im.naturalWidth, h: im.naturalHeight };
});

if (!b64?.dataUrl) {
  console.error('页面上未找到足够大的生成图');
  process.exit(1);
}

const raw = b64.dataUrl.replace(/^data:image\/\w+;base64,/, '');
await fs.writeFile(out, Buffer.from(raw, 'base64'));
console.log('SAVED', out, b64.w, b64.h);