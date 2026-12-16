/* 照片刪除（prototype/lib/photos.js）：依「照片存放」設定判斷要不要刪，以及匯出檔名與 ZIP */
const fs = require('fs');
const path = require('path');
const nodeCrypto = require('crypto');
const { test, finish, assert, eq, loadLib, bootApp, PROTO } = require('./helpers/harness');
const { photosExpiredAt, photoFilenameFor, crc32, makeZip } = loadLib('dates.js', 'report.js', 'photos.js');
const DAY = 864e5;
const NOW = Date.parse('2026-12-16T12:00:00Z');
const caseOf = (createdDaysAgo, result = '') => ({ createdAt: new Date(NOW - createdDaysAgo * DAY).toISOString(), result });

(async () => {
  await test('「記下處理結果後刪除」：有結果才刪', () => {
    eq(photosExpiredAt(caseOf(1, 'cited'), 'result', NOW), true);
    eq(photosExpiredAt(caseOf(1, 'not_cited'), 'result', NOW), true);
    eq(photosExpiredAt(caseOf(90), 'result', NOW), false);
  });
  await test('「60 天後刪除」：超過 60 天才刪', () => {
    eq(photosExpiredAt(caseOf(61), '60d', NOW), true);
    eq(photosExpiredAt(caseOf(59), '60d', NOW), false);
    eq(photosExpiredAt(caseOf(59, 'cited'), '60d', NOW), false);
  });
  await test('「一直保留」：永遠不自動刪', () => {
    eq(photosExpiredAt(caseOf(400, 'cited'), 'keep', NOW), false);
  });
  await test('匯出檔名：車牌_日期_時間_第幾張，只有英文、數字、連字號和底線', () => {
    eq(photoFilenameFor('ABC-1234', '2026-10-17T14:32:05', 0, 'jpg', '2026-12-16'), 'ABC-1234_20261017_1432_1.jpg');
    eq(photoFilenameFor('', '2026-10-17T14:32:05', 2, 'png', '2026-12-16'), 'PRH_20261017_1432_3.png');
    eq(photoFilenameFor('ABC-1234', '', 1, 'jpg', '2026-12-16'), 'ABC-1234_20261216_2.jpg');
    for (const n of ['ABC-1234_20261017_1432_1.jpg', 'PRH_20261017_1432_3.png']) assert(/^[A-Za-z0-9_.-]+$/.test(n), n);
  });
  await test('ZIP：檢查碼正確，裡面的檔案數與檔名正確', async () => {
    eq(crc32(new TextEncoder().encode('123456789')), 0xCBF43926);
    const zip = await makeZip([{ name: 'a.jpg', blob: new Blob(['aaa']) }, { name: 'b.jpg', blob: new Blob(['bbbb']) }]);
    const buf = new Uint8Array(await zip.arrayBuffer()), dv = new DataView(buf.buffer);
    eq(dv.getUint32(0, true), 0x04034b50, '開頭標記');
    eq(dv.getUint32(buf.length - 22, true), 0x06054b50, '結尾標記');
    eq(dv.getUint16(buf.length - 22 + 10, true), 2, '檔案數');
    const text = new TextDecoder().decode(buf);
    assert(text.includes('a.jpg') && text.includes('b.jpg'), '檔名');
  });

  /* ---------- T21 照片匯出：英數檔名、原始位元組 ---------- */
  const ASCII = /^[A-Za-z0-9_-]+\.(jpg|png)$/;
  await test('檔名只有英數：車牌裡有中文', () => {
    const n = photoFilenameFor('臺北ABC-1234', '2026-10-17T14:32:05', 0, 'jpg', '2026-12-16');
    eq(n, 'ABC-1234_20261017_1432_1.jpg'); assert(ASCII.test(n));
  });
  await test('檔名只有英數：車牌裡有空格', () => {
    const n = photoFilenameFor('abc 1234', '2026-10-17T14:32:05', 1, 'JPG', '2026-12-16');
    eq(n, 'ABC1234_20261017_1432_2.jpg'); assert(ASCII.test(n));
  });
  await test('檔名只有英數：特殊符號，以及全部被拿掉時改用 PRH', () => {
    eq(photoFilenameFor('#ABC-1234!/', '2026-10-17T14:32:05', 0, 'jpg', '2026-12-16'), 'ABC-1234_20261017_1432_1.jpg');
    eq(photoFilenameFor('車牌？', '', 0, 'p/ng', '2026-12-16'), 'PRH_20261216_1.png');
  });
  await test('App 匯出：中文、空格、特殊符號檔名的照片，存出來的檔名只剩英數，內容和原檔完全相同（雜湊值一樣）', async () => {
    const a = bootApp({ now: Date.parse('2026-10-18T09:00:00+08:00') });
    await a.until(() => /我看到違停/.test(a.text()));
    const orig = fs.readFileSync(path.join(PROTO, 'tests', 'fixtures', 'gps.jpg'));
    a.click('我看到違停', '.cta-btn');
    await a.pick('#cam-input', [a.file('gps.jpg', '違停 照片(1)!.jpg')]);
    a.click('汽車', '.tile'); a.click('斑馬線', '.tile'); a.click('沒人', '.tile');
    a.S().cur.form.plate = 'ABC-1234';
    a.click('下一步：拍照');
    await a.pick('#lib-input', [a.file('stripped.jpg', 'b.jpg')]);  // 停車至少 2 張照片
    a.click('下一步', '.actionbar button.dark'); a.click('下一步：送出');
    a.S().downloads = { saved: [], save: async ({ filename, data }) => { a.S().downloads.saved.push({ filename, data }); return { status: 'saved' }; } };
    a.$$('.bigstep .extras button')[0].click();
    await a.until(() => a.S().downloads.saved.length === 1);
    const { filename, data } = a.S().downloads.saved[0];
    assert(ASCII.test(filename), filename);
    eq(filename, 'ABC-1234_20261017_1432_1.jpg');
    const got = Buffer.from(await data.arrayBuffer());
    const h = b => nodeCrypto.createHash('sha256').update(b).digest('hex');
    eq(h(got), h(orig), '雜湊值');
    eq(a.errors, []);
  });
  finish();
  process.exit(process.exitCode || 0);
})();
