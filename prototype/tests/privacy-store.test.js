/* 個資保存與清除（T12、T13、T14）：身分證字號要先設隱私密碼才能存、上鎖清掉記憶體、全部清除。只用假資料。 */
const { test, finish, assert, eq, bootApp } = require('./helpers/harness');
const FDB = require('fake-indexeddb');

const FAKE = { name: '王小明', idNumber: 'A123456789', phone: '0912345678', email: 'wang@example.com', address: '臺北市信義區市府路1號' };
const allStorage = w => Object.keys(w.localStorage).map(k => w.localStorage.getItem(k)).join('\n');
const boot = async (seed, indexedDB) => { const a = bootApp({ seed, indexedDB }); await a.until(() => /我看到違停/.test(a.text())); return a; };
const KEYS = ['prh.profile.v1', 'prh.cases.v1', 'prh.places.v1', 'prh.settings.v1'];
/* 拍一張照片，建立一件有照片的案件 */
async function caseWithPhoto(a) {
  a.click('我看到違停', '.cta-btn');
  await a.pick('#cam-input', [a.file('gps.jpg', 'image.jpg')]);
  await a.until(() => a.S().cases.some(c => c.photos.some(p => p.stored)));
}
const openMe = (a, label) => { a.$$('.tabbar button')[3].click(); if (label) a.$$('.menu button').find(x => x.textContent.includes(label)).click(); };

(async () => {
  /* ---------- T12 身分證字號要先設隱私密碼才能存 ---------- */
  await test('舊版留下的明文身分證字號：啟動時從手機刪除，並在個人資料頁提醒', async () => {
    const a = await boot({ 'prh.profile.v1': FAKE });
    assert(!allStorage(a.w).includes('A123456789'), '手機儲存空間裡還有明文身分證字號');
    eq(JSON.parse(a.w.localStorage.getItem('prh.profile.v1')).name, '王小明', '其他個資保留');
    openMe(a, '個人資料');
    assert(a.text().includes('之前存的身分證字號已從手機刪除'), '應提醒');
    assert(!a.$('#p-id'), '沒有密碼時不該有身分證字號欄');
    eq(a.errors, []);
  });

  await test('沒設密碼：就算直接呼叫儲存，身分證字號也不會寫進手機', async () => {
    const a = await boot({});
    a.S().profile = { ...FAKE };
    await a.w.__T.persistProfile();
    assert(!allStorage(a.w).includes('A123456789'));
    eq(a.S().profile.idNumber, '', '記憶體裡也清掉');
  });

  await test('設了密碼後可以存，而且是加密的；「我的」頁顯示「已加密（含身分證字號）」', async () => {
    const a = await boot({});
    a.S().profile = { ...FAKE, idNumber: '' };
    await a.w.__T.setPin('abc123');
    a.S().profile.idNumber = 'A123456789';
    await a.w.__T.persistProfile();
    const all = allStorage(a.w);
    for (const v of Object.values(FAKE)) assert(!all.includes(v), `手機儲存空間裡找到明文：${v}`);
    eq(JSON.parse(a.w.localStorage.getItem('prh.profile.v1')).enc, 1);
    openMe(a);
    eq(a.$('#st-profile').textContent, '已加密（含身分證字號）');
  });

  await test('有密碼但勾「不要儲存」：身分證字號不會存，送出時這一件問一次', async () => {
    const a = await boot({});
    a.S().profile = { ...FAKE };
    await a.w.__T.setPin('abc123');
    openMe(a, '隱私說明');
    assert(!a.$('#no-id').disabled, '有密碼時可以選');
    const chk = a.$('#no-id'); chk.checked = true; chk.dispatchEvent(new a.w.Event('change'));
    await a.until(() => a.S().settings.storeId === false);
    await a.sleep(50);
    openMe(a);
    eq(a.$('#st-profile').textContent, '已加密（身分證字號未儲存）');
  });

  await test('移除隱私密碼時，身分證字號一併從手機刪除', async () => {
    const a = await boot({});
    a.S().profile = { ...FAKE };
    await a.w.__T.setPin('abc123');
    a.S().profile.idNumber = 'A123456789'; await a.w.__T.persistProfile();
    a.S().lock = null; await a.w.__T.persistProfile();   // 和「移除隱私密碼」按鈕做的事一樣
    assert(!allStorage(a.w).includes('A123456789'));
    eq(JSON.parse(a.w.localStorage.getItem('prh.profile.v1')).name, '王小明');
  });

  /* ---------- T13 上鎖清除 ---------- */
  await test('上鎖清除：按「立即上鎖」後，記憶體裡的金鑰、個資、這一件的身分證字號都清空，畫面回到解鎖頁', async () => {
    const a = await boot({});
    a.S().profile = { ...FAKE };
    await a.w.__T.setPin('abc123');
    a.S().tempId[a.S().cur.id] = 'A123456789';
    openMe(a, '個人資料');
    assert(!!a.$('#p-name') && a.$('#p-name').value === '王小明', '解鎖時看得到');
    a.w.__T.lockNow(); a.w.__T.render();
    eq(a.S().lock.key, null, '金鑰');
    eq(a.S().profile, { name: '', idNumber: '', phone: '', email: '', address: '' }, '個資');
    eq(a.S().tempId, {}, '這一件的身分證字號');
    assert(!a.$('#p-name') && !!a.$('#unlock-pin'), '應回到解鎖頁');
    assert(!a.w.document.body.innerHTML.includes('王小明'), '畫面上不該留著個資');
    eq(JSON.parse(a.w.localStorage.getItem('prh.profile.v1')).enc, 1, '手機裡還是加密的內容');
  });

  await test('自動上鎖：上鎖時間設最短（5 分鐘），離開 6 分鐘再回來就上鎖並清空；離開 4 分鐘不會', async () => {
    const a = await boot({});
    const W = a.w, realNow = W.Date.now;
    a.S().profile = { ...FAKE };
    await a.w.__T.setPin('abc123');
    openMe(a, '隱私說明');
    const sel = a.$('#lock-min');
    eq([...sel.options].map(o => o.value), ['5', '30', '0'], '上鎖時間可以調');
    sel.value = '5'; sel.dispatchEvent(new W.Event('change'));
    eq(a.S().settings.autoLockMin, 5);
    let hidden = false;
    Object.defineProperty(W.document, 'hidden', { configurable: true, get: () => hidden });
    const away = min => { const t0 = realNow(); hidden = true; W.document.dispatchEvent(new W.Event('visibilitychange')); W.Date.now = () => t0 + min * 60000; hidden = false; W.document.dispatchEvent(new W.Event('visibilitychange')); W.Date.now = realNow; };
    away(4);
    eq(a.S().unlocked, true, '4 分鐘還不該上鎖');
    away(6);
    eq([a.S().unlocked, a.S().lock.key, a.S().profile.name], [false, null, ''], '6 分鐘後要上鎖並清空');
    assert(!!a.$('#unlock-pin'), '回到解鎖頁');
  });

  await test('上鎖後輸入正確密碼可以解開，資料回來', async () => {
    const a = await boot({});
    a.S().profile = { ...FAKE };
    await a.w.__T.setPin('abc123');
    a.w.__T.lockNow(); openMe(a, '個人資料');
    a.$('#unlock-pin').value = 'abc123'; a.click('解鎖');
    await a.until(() => a.S().unlocked, 20000);
    eq(a.S().profile.name, '王小明');
  });

  /* ---------- T19 每月備份提醒與加密備份 ---------- */
  const month = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(d).slice(0, 7);
  const lastMonth = month(new Date(Date.now() - 32 * 864e5)), nowMonth = month(new Date());
  const twoCases = [{ id: 'c1', status: 'submitted', createdAt: '2026-12-01T00:00:00Z', form: { plate: 'AAA-0001', county: '臺北市' }, photos: [] },
    { id: 'c2', status: 'draft', createdAt: '2026-12-02T00:00:00Z', form: { plate: 'AAA-0002', county: '桃園市' }, photos: [] }];
  await test('每月備份提醒：上個月備份過、這個月還沒 → 首頁提醒；按「這個月先不要」就不再提醒', async () => {
    const a = await boot({ 'prh.cases.v1': twoCases, 'prh.settings.v1': { backupMonth: lastMonth } });
    assert(!!a.$('#backup-due') && a.text().includes('該備份了'), '應提醒');
    a.click('這個月先不要');
    assert(!a.$('#backup-due'), '按了之後不再提醒');
    const b = await boot({ 'prh.cases.v1': twoCases, 'prh.settings.v1': { backupMonth: nowMonth } });
    assert(!b.$('#backup-due'), '這個月備份過就不提醒');
  });
  await test('加密備份：有隱私密碼時，備份文字裡找不到個資明文；備份後這個月不再提醒', async () => {
    const a = await boot({ 'prh.cases.v1': twoCases, 'prh.settings.v1': { backupMonth: lastMonth } });
    a.S().profile = { ...FAKE }; await a.w.__T.setPin('abc123');
    a.S().profile.idNumber = 'A123456789'; await a.w.__T.persistProfile();
    openMe(a, '備份與清除');
    a.click('複製備份文字');
    await a.until(() => a.clip.text.startsWith('{'));
    for (const v of Object.values(FAKE)) assert(!a.clip.text.includes(v), '備份裡有明文：' + v);
    eq(JSON.parse(a.clip.text).profileEnc.enc, 1);
    await a.until(() => a.S().settings.backupMonth === nowMonth);
  });
  await test('備份 → 全部清除 → 還原：案件筆數一樣（2＝2）', async () => {
    const a = await boot({ 'prh.cases.v1': twoCases });
    openMe(a, '備份與清除');
    a.click('複製備份文字');
    await a.until(() => a.clip.text.startsWith('{'));
    const backup = a.clip.text;
    a.click('清除這支手機上的所有資料'); a.click('再按一次確定清除');
    await a.until(() => a.S().cases.length === 0 && a.w.localStorage.getItem('prh.cases.v1') === null);
    openMe(a, '備份與清除');
    a.$('#restore-text').value = backup; a.click('還原');
    eq(a.$('#restore-status').textContent, '已還原。');
    eq(a.S().cases.length, 2);
    eq(JSON.parse(a.w.localStorage.getItem('prh.cases.v1')).length, 2);
  });

  /* ---------- T17 解鎖欄可貼上 ---------- */
  await test('解鎖欄可貼上：允許 iPhone 密碼自動填入（current-password），貼上不會被擋', async () => {
    const a = await boot({});
    a.S().profile = { ...FAKE };
    await a.w.__T.setPin('abc123');
    a.w.__T.lockNow(); openMe(a, '個人資料');
    const pin = a.$('#unlock-pin');
    eq(pin.getAttribute('autocomplete'), 'current-password');
    const ev = new a.w.Event('paste', { bubbles: true, cancelable: true });
    pin.dispatchEvent(ev);
    eq(ev.defaultPrevented, false, '貼上不能被擋');
    pin.value = 'abc123'; a.click('解鎖');
    await a.until(() => a.S().unlocked, 20000);
    assert(!JSON.stringify(a.w.localStorage).includes('abc123'), 'App 不能存密碼');
  });

  /* ---------- T14 全部清除與照片到期刪除 ---------- */
  await test('全部清除：4 個儲存位置與照片資料庫都清空，「我的」頁顯示「儲存空間 0 筆」', async () => {
    const a = await boot({});
    a.S().profile = { ...FAKE }; await a.w.__T.setPin('abc123');
    await caseWithPhoto(a);
    a.S().places = [{ id: 'p1', name: '家附近', county: '臺北市', town: '信義區' }];
    a.w.localStorage.setItem('prh.places.v1', JSON.stringify(a.S().places));
    openMe(a);
    await a.until(() => /^共 \d+ 筆/.test(a.$('#st-storage').textContent));
    assert((await a.w.__T.PhotoDB.keys()).length >= 1, '清除前應有照片');
    openMe(a, '備份與清除');
    a.click('清除這支手機上的所有資料'); a.click('再按一次確定清除');
    await a.until(() => KEYS.every(k => a.w.localStorage.getItem(k) === null));
    eq((await a.w.__T.PhotoDB.keys()).length, 0, '照片資料庫');
    eq([a.S().cases.length, a.S().places.length, a.S().lock, a.S().profile.name], [0, 0, null, '']);
    openMe(a);
    await a.until(() => a.$('#st-storage').textContent !== '計算中…');
    eq(a.$('#st-storage').textContent, '0 筆（這支手機裡沒有這個 App 的資料）');
    eq(KEYS.map(k => a.w.localStorage.getItem(k)), [null, null, null, null], '看完「我的」頁後仍是空的');
  });

  await test('刪除案件時，它的照片也從照片資料庫刪除', async () => {
    const a = await boot({});
    await caseWithPhoto(a);
    assert((await a.w.__T.PhotoDB.keys()).length >= 1, '應有照片');
    a.$$('.tabbar button')[2].click(); await a.sleep(20);
    a.click('刪除', '.list button'); a.click('確定刪除？', '.list button');
    await a.until(() => a.S().cases.length === 0);
    eq((await a.w.__T.PhotoDB.keys()).length, 0);
  });

  await test('照片到期：設定「60 天後刪除」時，61 天前的案件照片在啟動時刪除，59 天前的保留', async () => {
    for (const [days, expectLeft] of [[61, 0], [59, 1]]) {
      const idb = new FDB.IDBFactory();
      const a = await boot({}, idb);
      await caseWithPhoto(a);
      a.S().cases.forEach(c => { c.createdAt = new Date(Date.now() - days * 864e5).toISOString(); });
      const seed = { 'prh.cases.v1': JSON.stringify(a.S().cases), 'prh.settings.v1': JSON.stringify({ photoRetention: '60d' }) };
      const b = await boot(seed, idb);
      await b.sleep(150);
      eq((await b.w.__T.PhotoDB.keys()).length, expectLeft, `${days} 天前的照片`);
    }
  });

  finish();
  process.exit(process.exitCode || 0);
})();
