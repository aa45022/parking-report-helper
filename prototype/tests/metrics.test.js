/* 計時與達標（prototype/lib/metrics.js）：App 內秒數三段、地點確認秒數、送出流程分鐘數、手動輸入項數、地點來源 */
const { test, finish, assert, eq, loadLib, bootApp } = require('./helpers/harness');
const { evaluateMetrics: ev, waitMsOf, locSourceOf, METRIC_TARGETS } = loadLib('metrics.js');
const T0 = Date.parse('2026-12-16T10:00:00+08:00'), s = n => T0 + n * 1000;

(async () => {
  await test('目標：App 內 90 秒、地點確認 30 秒、送出流程 5 分鐘、手動輸入 3 項', () => {
    eq(METRIC_TARGETS, { appSec: 90, locSec: 30, submitMin: 5, manual: 3 });
  });
  await test('App 內 100 秒 → 未達標；80 秒 → 達標', () => {
    eq([ev({ start: s(0), step3At: s(40), aiEnd: s(70), confirm: s(100) }).appSec, ev({ start: s(0), step3At: s(40), aiEnd: s(70), confirm: s(100) }).appOk], [100, false]);
    eq([ev({ start: s(0), step3At: s(30), aiEnd: s(60), confirm: s(80) }).appSec, ev({ start: s(0), step3At: s(30), aiEnd: s(60), confirm: s(80) }).appOk], [80, true]);
  });
  await test('分成拍照、判讀、確認三段', () => {
    const r = ev({ start: s(0), step3At: s(25), aiEnd: s(75), confirm: s(85) });
    eq([r.photoSec, r.aiSec, r.confirmSec, r.appSec], [25, 50, 10, 85]);
  });
  await test('判讀 50 秒、地點確認 20 秒 → 地點確認達標（判讀的 50 秒不算進地點確認）', () => {
    const r = ev({ start: s(0), step3At: s(10), aiEnd: s(60), locBase: s(60), locConfirm: s(80), confirm: s(85) });
    eq([r.aiSec, r.locSec, r.locOk], [50, 20, true]);
  });
  await test('臨時停車等 3 分鐘補拍：等待的時間不算 App 內秒數', () => {
    const photos = [{ role: 'overview', addedAt: s(0) }, { role: 'plate', addedAt: s(15) }, { role: 'interval', addedAt: s(15 + 180) }];
    eq(waitMsOf(photos), 180000);
    const r = ev({ start: s(0), step3At: s(205), aiEnd: s(235), confirm: s(250), waitMs: waitMsOf(photos) });
    eq([r.photoSec, r.appSec, r.appOk], [25, 70, true]);
    eq(waitMsOf([{ role: 'overview', addedAt: s(0) }]), 0, '沒有補拍就不扣');
  });
  await test('送出流程：10:00 開始、10:06 送出、驗證碼與認證信 2 分鐘 → 4 分鐘，達標', () => {
    const r = ev({ submitStart: T0, submitted: T0 + 6 * 60000, verifyMin: 2 });
    eq([r.submitMin, r.verifyMin, r.submitOk], [4, 2, true]);
    eq(ev({ submitStart: T0, submitted: T0 + 8 * 60000 }).submitOk, false, '8 分鐘未達標');
  });
  await test('手動輸入 3 項達標、4 項未達標', () => {
    eq(ev({ manual: 3 }).manualOk, true);
    eq(ev({ manual: 4 }).manualOk, false);
  });
  await test('地點來源只有 4 種：照片定位、門牌、捷徑、手動（每件恰好一種）', () => {
    eq(['gps', 'ai', 'paste', 'manual', 'place', 'history', 'last', ''].map(x => locSourceOf(x).label), ['照片定位', '門牌', '捷徑', '手動', '手動', '手動', '手動', '手動']);
  });
  await test('還沒走完的步驟不會算出數字', () => {
    const r = ev({ start: s(0) });
    eq([r.appSec, r.locSec, r.submitMin], [undefined, undefined, undefined]);
  });

  /* ---------- 在 App 裡（用假的時鐘與假的 Claude） ---------- */
  const AI = { photos: [{ index: 1, role: 'overview' }], plate_candidates: [{ plate: 'ABC-1234', confidence: 0.9 }], vehicle_class: 'car', location_type: 'crosswalk', driver_present: 'no',
    county_text: '臺北市', town_text: '信義區', road_text: '市府路', house_number_text: '1號', evidence: {}, retake: [] };
  /* times：開始判讀、判讀完成、確認地點、按「下一步：送出」各是第幾秒 */
  async function flow(times, photo = 'gps.jpg', ai = AI) {
    const a = bootApp({ now: Date.parse('2026-10-18T09:00:00+08:00') });
    await a.until(() => /我看到違停/.test(a.text()) && a.S().data.channels);
    let now = T0; a.w.Date.now = () => now;
    const fake = async () => ({ text: '' });
    fake.json = async () => { now = T0 + times.aiEnd * 1000; return ai; };
    a.S().sample = fake; a.S().sampleImgMax = 4;
    a.click('我看到違停', '.cta-btn');
    await a.pick('#cam-input', [a.file(photo, 'image.jpg')]);
    await a.pick('#lib-input', [a.file('stripped.jpg', 'b.jpg')]);  // 停車至少 2 張照片（從相簿加，不算點擊）
    now = T0 + times.step3 * 1000; a.click('開始判讀', '.actionbar button.dark');
    await a.until(() => a.S().cur.ai && !a.S().aiCtl);
    a.setNow = t => { now = T0 + t * 1000; };
    if (times.loc != null) { a.setNow(times.loc); a.click('確認地點'); }
    if (times.confirm != null) { a.setNow(times.confirm); a.click('下一步：送出'); }
    return a;
  }
  const metricRow = (a, k) => { const dts = a.$$('#metrics dt'); const i = dts.findIndex(d => d.textContent === k); return i < 0 ? '' : a.$$('#metrics dd')[i].textContent; };

  await test('App 裡：假時間撥到 100 秒 → 「App 內操作」顯示未達標', async () => {
    const a = await flow({ step3: 30, aiEnd: 80, loc: 90, confirm: 100 });
    const t = metricRow(a, 'App 內操作');
    assert(t.startsWith('100 秒（拍照 30、判讀 50、確認 20）') && t.includes('未達標'), t);
  });
  await test('App 裡：80 秒 → 達標；判讀 30 秒後 10 秒確認地點 → 地點確認 10 秒達標', async () => {
    const a = await flow({ step3: 30, aiEnd: 60, loc: 70, confirm: 80 });
    const t = metricRow(a, 'App 內操作');
    assert(t.startsWith('80 秒') && t.includes('達標') && !t.includes('未達標'), t);
    const l = metricRow(a, '地點確認');
    assert(l.startsWith('10 秒') && !l.includes('未達標'), l);
    eq(metricRow(a, '點擊'), '4 下', '「我看到違停」、開始判讀、確認地點、下一步：送出（相機快門不算）');
  });
  await test('App 裡：送出流程 6 分鐘、驗證碼與認證信 2 分鐘 → 送出流程 4 分鐘，達標（紀錄頁看得到）', async () => {
    const a = await flow({ step3: 30, aiEnd: 60, loc: 70, confirm: 80 });
    a.S().profile = { name: '王小明', idNumber: '', phone: '0912345678', email: 'wang@example.com', address: '臺北市信義區市府路1號' };
    a.S().tempId[a.S().cur.id] = 'A123456789'; a.w.__T.render();
    a.setNow(200); a.click('複製自動填表資料');
    a.type('#s-verify', '2');
    a.setNow(200 + 360); a.click('我已經送出了');
    a.$$('.tabbar button')[2].click(); await a.sleep(20);
    const t = a.$('.mdetails').textContent;
    assert(t.includes('送出流程4 分鐘') && t.includes('驗證碼與認證信2 分鐘'), t);
  });
  await test('地點來源標籤：照片定位、門牌、捷徑、手動，每件恰好一個', async () => {
    const g = await flow({ step3: 10, aiEnd: 20 });
    eq([g.$$('#t-locsrc').length, g.$('#t-locsrc').textContent], [1, '地點來源：照片定位']);
    const m = await flow({ step3: 10, aiEnd: 20 }, 'stripped.jpg');
    eq(m.$('#t-locsrc').textContent, '地點來源：門牌');
    // 捷徑：不用 Claude，拍照步驟貼上「違停定位」的文字
    const p = bootApp();
    await p.until(() => /我看到違停/.test(p.text()));
    p.click('我看到違停', '.cta-btn');
    await p.pick('#cam-input', [p.file('stripped.jpg', 'image.jpg')]);
    p.click('汽車', '.tile'); p.click('斑馬線', '.tile'); p.click('沒人', '.tile'); p.click('下一步：拍照');
    const ta = p.$('#paste-loc2'); ta.value = '25.0375,121.5637 市府路1號'; ta.dispatchEvent(new p.w.Event('paste'));
    await p.until(() => p.S().cur.form.locSource === 'paste');
    p.click('下一步', '.actionbar button.dark');
    eq(p.$('#t-locsrc').textContent, '地點來源：捷徑');
    // 手動：自己改路名
    p.$$('.editbtn').find(b => b.getAttribute('aria-label') === '修改地點').click();
    p.type('#f-road', '松仁路');
    await p.until(() => p.$('#t-locsrc').textContent === '地點來源：手動');
    eq(p.$$('#t-locsrc').length, 1);
  });
  await test('手動輸入項數：全部自動帶入時 0 項；自己改了 4 個欄位 → 4 項，未達標', async () => {
    const a = await flow({ step3: 30, aiEnd: 60 });
    eq((a.S().cur.manualKeys || []).length, 0);
    const edit = label => a.$$('.editbtn').find(b => b.getAttribute('aria-label') === '修改' + label).click();
    edit('車牌'); a.type('#f-plate', 'abc1235');
    edit('地點'); a.type('#f-road', '松仁路'); a.type('#f-detail', '2號前');
    edit('時間'); a.type('#f-time', '14:40');
    a.click('下一步：送出');
    const t = metricRow(a, '手動輸入');
    assert(t.startsWith('4 項') && t.includes('未達標'), t);
  });
  await test('CSV 有對應欄位；隱私說明頁寫明只記數字', async () => {
    const a = await flow({ step3: 30, aiEnd: 60, loc: 70, confirm: 80 });
    a.S().downloads = { saved: [], save: async ({ filename, data }) => { a.S().downloads.saved.push({ filename, data }); return { status: 'saved' }; } };
    a.$$('.tabbar button')[2].click(); await a.sleep(20);
    a.click('匯出 CSV 表格');
    await a.until(() => a.S().downloads.saved.length === 1);
    const head = a.S().downloads.saved[0].data.split('\r\n')[0];
    for (const k of ['App內秒數', '拍照秒數', '判讀秒數', '確認秒數', '點擊次數', '地點來源', '地點確認秒數', '送出流程分鐘數', '驗證碼與認證信分鐘數', '手動輸入項數']) assert(head.includes(k), k);
    a.$$('.tabbar button')[3].click();
    a.$$('.menu button').find(x => x.textContent.includes('隱私說明')).click();
    assert(a.text().includes('每件案件的秒數、點擊次數、手動輸入項數') && a.text().includes('只記數字'));
    eq(a.errors, []);
  });
  finish();
  process.exit(process.exitCode || 0);
})();
