import fs from 'node:fs/promises';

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
  const ctx = canvas.getContext('2d');
  ctx.drawImage(im, 0, 0);
  const dataUrl = canvas.toDataURL('image/png');
  return { dataUrl, w: im.naturalWidth, h: im.naturalHeight };
});

if (!b64?.dataUrl) {
  console.log('NO_IMG');
  process.exit(1);
}

const raw = b64.dataUrl.replace(/^data:image\/\w+;base64,/, '');
const out = 'H:/sanguo_tafang/tools/art/ige_inbox/smoke-0/hero_taiyin_idle_download.png';
await fs.writeFile(out, Buffer.from(raw, 'base64'));
console.log('SAVED', out, b64.w, b64.h);