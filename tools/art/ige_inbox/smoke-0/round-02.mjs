const task = await taskSpace('ige-taiyin-smoke');
const page = task.page('p1');
await page.click('css:navigation[aria-label="主要操作菜单"] a[href="/app"]', {
  label: 'new chat',
});
await page.waitForTimeout(3000);
const text = String(await page.snapshot());
console.log(text.slice(-10000));
for (const kw of ['制作图片', '上传文件', '输入', '宽高比', '格式', '图片', 'textbox', 'contenteditable']) {
  const i = text.indexOf(kw);
  if (i >= 0) console.log('FOUND', kw);
}