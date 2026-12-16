/* App 完整流程測試：在 jsdom 裡從首頁拍照、回答問題、確認檢舉單、送出、記錄結果，一路走到「我的」各頁。
 * 拆檔（T02）前後都要通過，用來確認畫面與行為沒有改變。只用假資料。 */
const { test, finish, assert, eq, bootApp } = require('./helpers/harness');

(async () => {
  const app = bootApp({ now: Date.parse('2026-10-18T09:00:00+08:00') });  // 固定在違規隔天，照片日期 2026-10-17 還在 7 天期限內
  const { w, $, $$, text, click, type, until, pick, file, S, clip, counts, errors } = app;
  await until(() => /我看到違停/.test(text()));

  await test('首頁顯示主按鈕，外觀預設為路標', async () => {
    assert(/我看到違停/.test(text()));
    eq(w.document.documentElement.dataset.skin, 'road');
  });

  await test('按「我看到違停」打開相機；拍的照片存進 App、讀到時間與定位、開始 3 分鐘計時', async () => {
    click('我看到違停', '.cta-btn');
    eq(counts.cam, 1, '相機開啟次數');
    await pick('#cam-input', [file('gps.jpg', 'image.jpg')]);
    const p = S().cur.photos[0];
    eq([p.role, p.source, p.stored], ['overview', 'camera', true]);
    eq(p.takenAt, '2026-10-17T14:32:05');
    assert(S().timer.start, '計時沒有開始');
    eq([S().cur.form.county, S().cur.form.town], ['臺北市', '信義區'], '依定位判斷的縣市與區');
  });

  await test('三個問題答完顯示「可以檢舉」', async () => {
    click('汽車', '.tile'); click('斑馬線', '.tile'); click('沒人', '.tile');
    assert(/可以檢舉/.test(text()), text().slice(0, 200));
  });

  await test('拍照步驟：依序拍車牌、從相簿加入照片，角色自動分好', async () => {
    click('下一步：拍照');
    eq($('#cam-main').textContent, '拍車牌');
    click('拍車牌', '.slot .frame');
    await pick('#cam-input', [file('stripped.jpg', 'image.jpg')]);
    await pick('#lib-input', [file('gps.jpg', 'a.jpg')]);
    eq(S().cur.photos.map(p => p.role), ['overview', 'driver_seat', 'plate']);
    eq((await w.__T.PhotoDB.keys()).length, 3, '照片資料庫裡的張數');
  });

  await test('檢舉單：修改車牌、地點、時間後，各欄與違規事實說明正確', async () => {
    click('下一步', '.actionbar button.dark');
    const edit = label => $$('.editbtn').find(b => b.getAttribute('aria-label') === '修改' + label).click();
    edit('車牌'); type('#f-plate', 'abc1234');
    edit('地點'); type('#f-road', '市府路'); type('#f-detail', '1號前');
    edit('時間'); type('#f-date', '2026-10-17'); type('#f-time', '14:32');
    eq($('#tv-plate').textContent.slice(0, 8), 'ABC-1234');
    eq(S().cur.form.desc, EXPECTED_DESC);
    assert(/最晚 2026\/10\/23 24:00 前送出|已超過期限/.test($('#t-deadline').textContent), '期限');
  });

  await test('送出步驟：自動填表資料含個人資料與案件欄位', async () => {
    w.__T.S.profile = { name: '王小明', idNumber: 'A123456789', phone: '0912345678', email: 'wang@example.com', address: '臺北市信義區市府路1號' };
    click('下一步：送出');
    S().downloads = { saved: [], save: async ({ filename, data }) => { S().downloads.saved.push({ filename, data }); return { status: 'saved' }; } };
    // 沒有隱私密碼時身分證字號不能存：這一件問一次，只放記憶體
    assert(!!$('#case-id'), '應該出現「這一件的身分證字號」');
    type('#case-id', 'a123456789'); click('用在這一件');
    assert(text().includes('A12****789'), '輸入後只顯示遮住的號碼');
    assert(!w.localStorage.getItem('prh.cases.v1').includes('A123456789'), '這一件的身分證字號不能存進手機');
    click('複製自動填表資料');
    await until(() => clip.text.startsWith('{'));
    const payload = JSON.parse(clip.text);
    eq(payload.fields.map(f => `${f.name}=${f.value}`), EXPECTED_FIELDS);
    assert(text().includes('尚未在官方網站確認、送出前請逐欄核對'), '臺北還沒實測，應提醒逐欄核對');
  });

  await test('照片存到檔案：單張用英數檔名，全部存成一個 ZIP', async () => {
    $$('.bigstep .extras button')[0].click();
    await until(() => S().downloads.saved.length === 1);
    click('全部存成一個壓縮檔');
    await until(() => S().downloads.saved.length === 2);
    const [one, zip] = S().downloads.saved;
    eq(one.filename, 'ABC-1234_20261017_1432_1.jpg');
    eq(zip.filename, 'ABC-1234_20261017_photos.zip');
    const buf = new Uint8Array(await zip.data.arrayBuffer());
    const dv = new DataView(buf.buffer);
    eq(dv.getUint32(buf.length - 22, true), 0x06054b50, 'ZIP 結尾標記');
    eq(dv.getUint16(buf.length - 22 + 10, true), 3, 'ZIP 裡的照片數');
  });

  await test('按「我已經送出了」後，記下「已舉發」，App 裡的照片依設定刪除', async () => {
    click('我已經送出了');
    eq(S().cases[0].status, 'submitted');
    $$('.tabbar button')[2].click();
    click('記錄結果'); click('已舉發', '.chip'); click('完成');  // 3 次點擊（SC7）
    await until(() => S().cases[0].photos.every(p => !p.stored));
    await until(() => text().includes('記錄結果點擊 3 次，達標'));
    await app.sleep(50);
    eq((await w.__T.PhotoDB.keys()).length, 0, '照片資料庫應清空');
  });

  await test('「我的」每一頁都能打開', async () => {
    const pages = ['個人資料', '外觀風格', '照片存放', '常用地點', '自動填表設定', '拍照教學', '法規小幫手', '一鍵定位捷徑', '照片定位檢查', '隱私說明與保護', '備份與清除'];
    for (const t of pages) {
      $$('.tabbar button')[3].click();
      $$('.menu button').find(x => x.textContent.includes(t)).click();
      await app.sleep(20);
      assert(text().includes(t), `打不開「${t}」`);
    }
  });

  await test('隱私密碼：加密後手機裡看不到明文，錯的密碼解不開，對的密碼解得開', async () => {
    $$('.tabbar button')[3].click();
    $$('.menu button').find(x => x.textContent.includes('個人資料')).click();
    assert(!$('#p-id'), '沒有隱私密碼時不該有身分證字號欄');
    assert(text().includes('身分證字號：不儲存（每件檢舉最多問一次）'));
    type('#p-name', '王小明'); type('#p-phone', '0912345678'); type('#p-email', 'wang@example.com'); type('#p-address', '臺北市信義區市府路1號');
    click('儲存'); await app.sleep(30);
    $$('.tabbar button')[3].click();
    eq($('#st-profile').textContent, '未加密（身分證字號未儲存）');
    $$('.menu button').find(x => x.textContent.includes('隱私說明')).click();
    assert($('#no-id').disabled && $('#no-id').checked, '沒有密碼時只能「不儲存」');
    $('#pin-a').value = 'abc123'; $('#pin-b').value = 'abc123'; click('啟用隱私密碼');
    await until(() => (JSON.parse(w.localStorage.getItem('prh.profile.v1')) || {}).enc === 1, 20000);
    // 設了密碼後才能存身分證字號
    $$('.tabbar button')[3].click();
    $$('.menu button').find(x => x.textContent.includes('個人資料')).click();
    type('#p-id', 'A123456789'); click('儲存');
    await until(() => /已加密儲存/.test(($('#p-status') || {}).textContent || ''), 20000);
    $$('.tabbar button')[3].click();
    eq($('#st-profile').textContent, '已加密（含身分證字號）');
    $$('.menu button').find(x => x.textContent.includes('隱私說明')).click();
    const blob = w.localStorage.getItem('prh.profile.v1');
    assert(!blob.includes('王小明') && !blob.includes('A123456789'), '加密後仍看得到明文');
    click('立即上鎖');
    $('#unlock-pin').value = 'wrong1'; click('解鎖');
    await until(() => /密碼不對/.test(($('#unlock-msg') || {}).textContent || ''), 20000);
    $('#unlock-pin').value = 'abc123'; click('解鎖');
    await until(() => !$('#unlock-pin'), 20000);
    eq(S().profile.name, '王小明');
  });

  await test('範例案件可以打開檢舉單', async () => {
    w.__T.loadSample();
    eq($('#tv-plate').textContent.slice(0, 8), 'AAA-0001');
    // 行事曆提醒：Google 日曆連結＋複製提醒文字＋連結打不開時的說明（T22）
    assert(!!$('#t-deadline a[href^="https://calendar.google.com/"]'), '日曆連結');
    assert($$('#t-deadline button').some(b => b.textContent.includes('複製提醒文字')), '複製提醒文字');
    assert($('#t-cal-hint').textContent.includes('連結打不開'), '打不開時的說明');
  });

  await test('桃園：提醒尚未實測；自動填表只填第一頁，第二頁只給逐欄複製', async () => {
    S().cur.form.county = '桃園市'; S().cur.form.town = '中壢區';
    w.__T.render();
    click('下一步：送出');
    assert(text().includes('尚未在官方網站確認、送出前請逐欄核對'), '應提醒逐欄核對');
    assert(text().includes('第二頁的欄位還沒確認，不提供自動填表'), '桃園的小提醒');
    clip.text = '';
    click('複製自動填表資料');
    await until(() => clip.text.startsWith('{'));
    const p = JSON.parse(clip.text);
    eq(p.site, '桃園市');
    const names = p.fields.map(f => f.name);
    assert(names.includes('姓名') && names.includes('電子信箱'), '第一頁的欄位要有：' + names);
    for (const n of ['違規日期', '違規時間', '車號', '違規事實', '違規事實說明']) assert(!names.includes(n), `第二頁的「${n}」不該自動填`);
    click('開始逐欄複製');
    const total = Number(text().match(/1 \/ (\d+)/)[1]);
    eq(total, 13, '桃園兩頁共 13 欄（含驗證碼與上傳照片的提示）');
  });

  await test('官方網站實測用的試填資料：只有假資料，不用手機裡的個人資料', async () => {
    S().profile.name = '林測試';
    $$('.tabbar button')[3].click();
    $$('.menu button').find(x => x.textContent.includes('自動填表設定')).click();
    await app.sleep(20);
    for (const [county, plateField] of [['臺北市', '車號'], ['桃園市', null]]) {
      clip.text = '';
      click(`複製${county}試填資料`);
      await until(() => clip.text.startsWith('{'));
      assert(!clip.text.includes('林測試'), '不該用到手機裡的個人資料');
      const p = JSON.parse(clip.text), byName = Object.fromEntries(p.fields.map(f => [f.name, f.value]));
      eq([p.site, byName['姓名'], byName['身分證字號']], [county, '王小明', 'A123456789']);
      if (plateField) eq(byName[plateField], 'AAA-0001');
      else assert(!('違規日期' in byName), '桃園第二頁不自動填');
    }
  });

  await test('過程中沒有任何錯誤訊息', async () => { eq(errors, []); });

  finish();
  process.exit(process.exitCode || 0);
})();

// 拆檔前（v0.3.4）實際產生的結果，拆檔後必須完全相同
const EXPECTED_DESC = '車輛 ABC-1234 停放於臺北市信義區市府路1號前之行人穿越道上，駕駛座無人，占用行人穿越道妨礙行人通行。照片1為全景、照片2為駕駛座、照片3為車牌。';
const EXPECTED_FIELDS = ["姓名=王小明", "身分證字號=A123456789", "電話=0912345678", "電子信箱=wang@example.com", "地址=臺北市信義區市府路1號", "違規日期=2026/10/17", "違規時間=14:32", "行政區=信義區", "路段=市府路", "門牌或地點備註=1號前", "車種=一般(汽、機車)", "車號=ABC-1234", "違規事實=汽車於人行道、行人穿越道停車(但機車及騎樓不在此限)", "違規事實說明=車輛 ABC-1234 停放於臺北市信義區市府路1號前之行人穿越道上，駕駛座無人，占用行人穿越道妨礙行人通行。照片1為全景、照片2為駕駛座、照片3為車牌。"];
