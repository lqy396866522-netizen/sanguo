const task = await taskSpace('ige-taiyin-smoke');
const page = task.page('p1');
await page.click('css:button[aria-label="上传和工具"]', { label: 'open tools menu' });
await page.waitForTimeout(1500);
const text = String(await page.snapshot());
console.log(text.slice(-6000));