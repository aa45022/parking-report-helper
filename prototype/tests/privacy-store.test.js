/* 個資保存與清除（T12、T13、T14）：身分證字號要先設隱私密碼才能存、上鎖清掉記憶體、全部清除。只用假資料。 */
const { test, finish, assert, eq, bootApp } = require('./helpers/harness');

const FAKE = { name: '王小明', idNumber: 'A123456789', phone: '0912345678', email: 'wang@example.com', address: '臺北市信義區市府路1號' };
const allStorage = w => Object.keys(w.localStorage).map(k => w.localStorage.getItem(k)).join('\n');
const boot = async seed => { const a = bootApp({ seed }); await a.until(() => /我看到違停/.test(a.text())); return a; };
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

  finish();
  process.exit(process.exitCode || 0);
})();
