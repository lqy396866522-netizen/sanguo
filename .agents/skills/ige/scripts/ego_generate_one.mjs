/**
 * ego-browser：在当前 Gemini 页出图（不刷新），canvas 保存（不点下载）。
 */
import fs from 'node:fs/promises';
import path from 'node:path';

const JOB_PATH =
  process.env.IGE_JOB_PATH?.replace(/\\/g, '/') ||
  'H:/sanguo_tafang/tools/art/ige_inbox/current_job.json';

const job = JSON.parse(await fs.readFile(JOB_PATH, 'utf8'));
const TASK_SPACE = job.taskSpace || 'ige-taiyin-smoke';
const outPath = job.outPath.replace(/\\/g, '/');
const prompt = job.prompt;
const aspect = job.aspectRatio || '16:9';
const reusePage = job.useExistingWindow !== false;
const setupImageMode = job.setupImageMode === true;

let task = await taskSpace(TASK_SPACE);
try {
  task = await takeOverTaskSpace(task.spaceId);
  console.log('takeOver ok', TASK_SPACE, task.spaceId);
} catch (e) {
  const msg = String(e);
  if (msg.includes('user') || msg.includes('Control')) {
    console.error('NEED_HANDOFF: 请在 ego 将该窗口交回 Agent 后重试');
    process.exit(2);
  }
}

const page = task.page('p1');
console.log('TASK_SPACE', TASK_SPACE);

if (!reusePage) {
  try {
    await page.goto('https://gemini.google.com/app?pli=1', {
      waitUntil: 'domcontentloaded',
      timeout: 60_000,
    });
  } catch (e) {
    const msg = String(e);
    if (!msg.includes('readyState') && !msg.includes('committed')) throw e;
  }
  await page.waitForTimeout(2500);
}

await page.press('body', 'Escape');
await page.waitForTimeout(300);

async function selectAspectRatio(ratio) {
  await page.evaluate(() => {
    const buttons = [...document.querySelectorAll('button')];
    buttons
      .find((b) => /宽高比|Aspect/i.test(b.textContent || b.getAttribute('aria-label') || ''))
      ?.click();
  });
  await page.waitForTimeout(400);
  await page.evaluate((r) => {
    const opts = [...document.querySelectorAll('[role="menuitem"], [role="option"], li, button')];
    opts.find((n) => (n.textContent || '').trim().includes(r))?.click();
  }, ratio);
  await page.waitForTimeout(400);
}

if (setupImageMode) {
  await page.evaluate(() => document.querySelector('button[aria-label="上传和工具"]')?.click());
  await page.waitForTimeout(500);
  await page.evaluate(() => {
    [...document.querySelectorAll('[role="menuitem"], [role="menuitemcheckbox"]')]
      .find((n) => n.textContent?.includes('制作图片'))
      ?.click();
  });
  await page.waitForTimeout(600);
}

await selectAspectRatio(aspect);

/** 提交前已有的大图 src（用于识别本轮新图） */
const beforeSrcs = await page.evaluate(() =>
  [...document.querySelectorAll('img')]
    .filter((i) => i.naturalWidth > 400)
    .map((i) => i.currentSrc || i.src),
);

const inputSel = 'css:[aria-label="为 Gemini 输入提示"]';
await page.waitForSelector(inputSel, { timeout: 15_000 });
await page.fill(inputSel, prompt, { clearFirst: true, timeout: 12_000 });
try {
  await page.click('css:button[aria-label="发送"]', { force: true, timeout: 4000 });
} catch {
  await page.press(inputSel, 'Enter');
}
console.log('SUBMITTED', job.id, 'aspect', aspect, 'beforeImgs', beforeSrcs.length);

await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
await page.waitForTimeout(2000);

let ready = false;
for (let i = 0; i < 50; i++) {
  await page.waitForTimeout(4000);
  const result = await page.evaluate(
    ({ known, pass, forceLast }) => {
      const all = [...document.querySelectorAll('img')]
        .filter((im) => im.naturalWidth > 400 && im.naturalHeight > 300)
        .map((im, idx) => ({
          idx,
          el: im,
          w: im.naturalWidth,
          h: im.naturalHeight,
          src: im.currentSrc || im.src,
        }));

      let pick = null;
      const fresh = all.filter((x) => !known.includes(x.src));
      if (fresh.length) {
        fresh.sort((a, b) => b.w * b.h - a.w * b.h);
        pick = fresh[0];
      } else if (forceLast && all.length) {
        pick = all[all.length - 1];
      }
      if (!pick) return null;

      try {
        const canvas = document.createElement('canvas');
        canvas.width = pick.w;
        canvas.height = pick.h;
        canvas.getContext('2d').drawImage(pick.el, 0, 0);
        return {
          dataUrl: canvas.toDataURL('image/png'),
          w: pick.w,
          h: pick.h,
          fresh: fresh.length,
          pass,
        };
      } catch (err) {
        return { error: String(err), w: pick.w, h: pick.h, pass };
      }
    },
    { known: beforeSrcs, pass: i, forceLast: i >= 18 },
  );

  if (result?.error) {
    console.error('CANVAS_ERROR', result.error, result.w, result.h, 'pass', result.pass);
  }
  if (result?.dataUrl) {
    const raw = result.dataUrl.replace(/^data:image\/\w+;base64,/, '');
    await fs.mkdir(path.dirname(outPath), { recursive: true });
    await fs.writeFile(outPath, Buffer.from(raw, 'base64'));
    console.log('SAVED', outPath, result.w, result.h, 'fresh', result.fresh, 'pass', result.pass);
    ready = true;
    break;
  }
  if (i % 4 === 3) console.log('waiting', (i + 1) * 4, 's');
}

if (!ready) {
  console.error('TIMEOUT_NO_IMAGE');
  process.exit(1);
}