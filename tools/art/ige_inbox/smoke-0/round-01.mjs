import fs from 'node:fs/promises';

const task = await taskSpace('ige-taiyin-smoke');
const page = task.page('p1');
await page.goto('https://gemini.google.com/app?pli=1');
await page.waitForTimeout(4000);
const snap = await page.snapshot();
console.log(JSON.stringify(snap, null, 2).slice(0, 12000));
const promptPath = 'H:/sanguo_tafang/tools/art/ige_inbox/smoke-0/hero_taiyin_idle_prompt.txt';
const raw = await fs.readFile(promptPath, 'utf8');
const prompt = raw.split('\n\n').slice(1).join('\n\n').trim();
console.log('PROMPT_LEN', prompt.length);