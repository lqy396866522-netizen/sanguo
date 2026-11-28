import fs from 'node:fs/promises';

const task = await taskSpace('ige-taiyin-smoke');
const page = task.page('p1');

await page.goto('https://gemini.google.com/app?pli=1');
await page.waitForTimeout(3000);

await page.click('css:button[aria-label="上传和工具"]', { label: 'tools menu' });
await page.waitForTimeout(1000);

const picked = await page.evaluate(() => {
  const items = [
    ...document.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"]'),
  ];
  const el = items.find((n) => n.textContent?.includes('制作图片'));
  if (!el) return false;
  el.click();
  return true;
});
console.log('picked_image_mode', picked);
await page.waitForTimeout(2000);

// 宽高比 / 格式：点击含「宽高比」或「格式」的按钮后再点 16:9、图片
await page.evaluate(() => {
  const buttons = [...document.querySelectorAll('button')];
  const ar = buttons.find((b) => /宽高比|Aspect/i.test(b.textContent || b.getAttribute('aria-label') || ''));
  if (ar) ar.click();
});
await page.waitForTimeout(800);
await page.evaluate(() => {
  const opts = [...document.querySelectorAll('[role="menuitem"], [role="option"], button, li')];
  const o = opts.find((n) => n.textContent?.trim() === '16:9' || n.textContent?.includes('16:9'));
  if (o) o.click();
});
await page.waitForTimeout(800);
await page.evaluate(() => {
  const buttons = [...document.querySelectorAll('button')];
  const fmt = buttons.find((b) => /格式|Format/i.test(b.textContent || b.getAttribute('aria-label') || ''));
  if (fmt) fmt.click();
});
await page.waitForTimeout(800);
await page.evaluate(() => {
  const opts = [...document.querySelectorAll('[role="menuitem"], [role="option"], button, li')];
  const o = opts.find((n) => n.textContent?.trim() === '图片' || n.textContent === 'Image');
  if (o) o.click();
});
await page.waitForTimeout(1000);

const promptPath = 'H:/sanguo_tafang/tools/art/ige_inbox/smoke-0/hero_taiyin_idle_prompt.txt';
const raw = await fs.readFile(promptPath, 'utf8');
const prompt = raw.split('\n\n').slice(1).join('\n\n').trim();

await page.fill('css:[aria-label="为 Gemini 输入提示"]', prompt, { clearFirst: true, timeout: 8000 });
await page.press('css:[aria-label="为 Gemini 输入提示"]', 'Enter');
console.log('SUBMITTED');

for (let i = 0; i < 40; i++) {
  await page.waitForTimeout(5000);
  const text = String(await page.snapshot());
  // 勿点「下载」——会弹出 Windows 另存为（易卡在 vfx 目录）
  if (
    /复制图片|content_copy/i.test(text) &&
    (text.includes('image') || text.includes('图片') || text.includes('生成'))
  ) {
    console.log('READY-ish', i * 5, 's');
    console.log(text.slice(-6000));
    break;
  }
  if (i % 4 === 3) console.log('waiting', (i + 1) * 5, 's');
}