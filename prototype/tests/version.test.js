/* 版本號三處一致：App（index.html）、README、發布紀錄（CHANGELOG.md）都要寫同一個版本號。 */
const fs = require('fs');
const path = require('path');
const { test, finish, assert, eq, bootApp, PROTO } = require('./helpers/harness');
const ROOT = path.join(PROTO, '..');
const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');

(async () => {
  const html = read('prototype/index.html');
  const app = (html.match(/const APP_VERSION = '(v[\d.]+)'/) || [])[1];
  const released = (html.match(/APP_RELEASED = '(\d{4}-\d{2}-\d{2})'/) || [])[1];
  const readme = (read('README.md').match(/私人測試中（(v[\d.]+)）/) || [])[1];
  const top = read('CHANGELOG.md').match(/^## (v[\d.]+)（(\d{4}-\d{2}-\d{2})）/m) || [];

  await test('版本號三處一致', () => {
    assert(app, 'index.html 找不到 APP_VERSION');
    eq([readme, top[1]], [app, app], `App 是 ${app}；README 與發布紀錄最新一段應相同`);
    eq(top[2], released, '發布紀錄最新一段的日期');
  });
  await test('App 標題與測試版說明也寫同一個版本號', () => {
    assert(html.includes(`測試版 ${app}</span>`), 'App 標題');
    assert(read('prototype/README.md').includes(`目前版本：${app}`), 'prototype/README.md');
  });
  await test('發布紀錄最新一段有白話說明與「你要做的事」「隱私」', () => {
    const body = read('CHANGELOG.md').split(/^## /m)[1];
    assert(body.includes('你要做的事') && body.includes('隱私'), '缺少段落');
  });
  await test('「我的」頁最下面顯示版本號', async () => {
    const t = bootApp();
    await t.until(() => /我看到違停/.test(t.text()));
    t.$$('.tabbar button')[3].click();
    await t.sleep(20);
    eq(t.errors, [], '錯誤訊息');
    eq(t.$('#app-version').textContent, `違停檢舉助手 測試版 ${app}（${released} 發布）`);
  });
  finish();
  process.exit(process.exitCode || 0);
})();
