const task = await taskSpace('ige-taiyin-smoke');
const page = task.page('p1');
await page.goto('https://gemini.google.com/app?pli=1');
await page.waitForTimeout(3500);
const text = String(await page.snapshot());
const idx = text.indexOf('rich-textarea');
console.log('rich', idx);
console.log(text.slice(Math.max(0, text.length - 12000)));