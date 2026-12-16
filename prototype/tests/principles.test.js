/* 不可違反原則的自動檢查（T11）。
 * 1. 送給 Claude 的內容（判讀照片、陳情信、法規小幫手）不含姓名、身分證、電話、地址、Email。
 * 2. 自動填表不碰驗證碼、「發送認證信／發送驗證信」按鈕與送出按鈕。
 * 3. 沒有 AGPL 授權的套件。
 * 4. 沒有使用 exifr。
 * 加 --self-check（npm test -- --self-check）時，會在記憶體裡暫時塞入一個假的「電話」欄位，確認檢查真的會失敗；不改任何檔案。
 * 只用假資料。 */
const fs = require('fs');
const path = require('path');
const { JSDOM, VirtualConsole } = require('jsdom');
const { test, finish, assert, eq, bootApp, PROTO } = require('./helpers/harness');
const ROOT = path.join(PROTO, '..');
const SELF_CHECK = process.argv.includes('--self-check');
const RED = s => `\x1b[31m${s}\x1b[0m`;

/* 假的個人資料：地址故意和案件地點不同，避免把「案件地點」誤判成個資 */
const FAKE = { name: '王小明', idNumber: 'A123456789', phone: '0912345678', email: 'wang@example.com', address: '桃園市中壢區中正路100號' };

/* 在一段要送給 Claude 的內容裡找個資；回傳找到的欄位名稱 */
function findPersonalData(text, P) {
  const hit = new Set();
  if (P.name && text.includes(P.name)) hit.add('姓名');
  if ((P.idNumber && text.includes(P.idNumber)) || /\b[A-Z][12]\d{8}\b/.test(text) || /"idNumber"\s*:/.test(text)) hit.add('身分證');
  if ((P.phone && text.includes(P.phone)) || /(?<!\d)09\d{8}(?!\d)/.test(text) || /"phone"\s*:/.test(text)) hit.add('電話');
  if ((P.email && text.includes(P.email)) || /[\w.+-]+@[\w-]+\.[\w.]+/.test(text) || /"email"\s*:/.test(text)) hit.add('Email');
  if ((P.address && text.includes(P.address)) || /"address"\s*:/.test(text)) hit.add('地址');
  return [...hit];
}
const serialize = call => JSON.stringify({ prompt: call.prompt, options: Object.fromEntries(Object.entries(call.options || {}).filter(([k]) => !['images', 'signal', 'onText'].includes(k))) });

(async () => {
  /* ---------- 1. 送給 Claude 的內容 ---------- */
  const app = bootApp();
  const { w, $, $$, text, click, until, pick, file, S } = app;
  await until(() => /我看到違停/.test(text()));
  const calls = [];
  const fakeSample = async (prompt, options) => { calls.push({ kind: 'text', prompt, options }); return { text: '（假的回覆）' }; };
  fakeSample.json = async (prompt, options) => {
    calls.push({ kind: 'json', prompt, options, images: (options && options.images || []).length });
    return { plate_candidates: [{ plate: 'ABC-1234', confidence: 0.9 }], vehicle_class: 'car', location_type: 'crosswalk', driver_present: 'no', road_text: '市府路', evidence: {} };
  };
  S().sample = fakeSample; S().sampleImgMax = 4;
  S().profile = { ...FAKE };

  // 判讀照片：拍兩張（拍照優先：不先回答問題），再請 Claude 判讀
  click('我看到違停', '.cta-btn');
  await pick('#cam-input', [file('gps.jpg', 'image.jpg')]);
  await pick('#lib-input', [file('stripped.jpg', 'b.jpg')]);
  S().cur.form.plate = 'ABC-1234';
  await w.__T.runAi();
  // 陳情信：用一個假的熱點地點
  const out = w.document.createElement('div');
  await w.__T.writeLetter({ county: '臺北市', town: '信義區', road: '市府路', count: 3, dates: ['2026-10-17 14:32', '2026-10-18 08:10'] }, '里長', out);
  // 法規小幫手：用畫面上的按鈕問一個問題
  $$('.tabbar button')[3].click();
  $$('.menu button').find(x => x.textContent.includes('法規小幫手')).click();
  await app.sleep(20);
  $('#ask-q').value = '車子停在人行道上但打著雙黃燈，可以檢舉嗎？';
  click('問 Claude');
  await until(() => calls.length >= 3);

  await test('三處送給 Claude 的內容都抓到了（判讀照片、陳情信、法規小幫手）', () => {
    eq(calls.length, 3, '呼叫次數');
    eq(calls[0].kind, 'json'); assert(calls[0].images >= 1, '判讀照片應附照片');
    assert(calls[1].prompt.includes('陳情信'), '第二次應是陳情信');
    assert(calls[2].prompt.includes('小幫手'), '第三次應是法規小幫手');
  });

  if (SELF_CHECK) {
    // 故意違反：在記憶體裡塞一個假的電話欄位到第一次呼叫的內容（不改任何檔案）
    calls[0].options = { ...calls[0].options, phone: FAKE.phone };
    console.log(RED('  ※ 自我檢查模式：已在記憶體裡塞入一個假的「電話」欄位，下一項應該失敗'));
  }
  await test('送給 Claude 的內容不含姓名、身分證、電話、地址、Email', () => {
    const found = [];
    calls.forEach((c, i) => { const f = findPersonalData(serialize(c), FAKE); if (f.length) found.push(`第 ${i + 1} 次：${f.join('、')}`); });
    if (found.length) {
      const msg = found.some(x => x.includes('電話')) ? '故意違反：偵測到電話欄位' : '偵測到個資';
      console.log(RED(`  ${SELF_CHECK ? msg : '偵測到個資'}（${found.join('；')}）`));
      throw new Error(`${msg}：${found.join('；')}`);
    }
  });
  await test('偵測器本身有效：含電話、Email、身分證的內容一定抓得到', () => {
    eq(findPersonalData(JSON.stringify({ phone: '0987654321' }), {}), ['電話']);
    eq(findPersonalData('聯絡：someone@example.org', {}).includes('Email'), true);
    eq(findPersonalData('號碼 A123456789', {}).includes('身分證'), true);
    eq(findPersonalData('結尾留「聯絡方式：（電話或 Email）」讓本人自己填', {}), []);
  });
  await test('過程中沒有錯誤訊息', () => eq(app.errors, []));

  /* ---------- 2. 自動填表不碰驗證碼、認證信按鈕、送出 ---------- */
  const src = fs.readFileSync(path.join(PROTO, 'autofill.js'), 'utf8');
  const labels = JSON.parse(fs.readFileSync(path.join(PROTO, 'data', 'autofill.json'), 'utf8')).fields;
  const values = { 'profile.name': FAKE.name, 'profile.idNumber': FAKE.idNumber, 'profile.phone': FAKE.phone, 'profile.email': FAKE.email, 'profile.address': FAKE.address, 'case.plate': 'ABC-1234', 'case.description': '白色自用小客車 ABC-1234 停放於行人穿越道上' };
  const payload = { app: 'prh', v: 1, fields: labels.filter(l => values[l.source]).map(l => ({ ...l, value: values[l.source], ...(l.kind === 'plate' ? { parts: ['ABC', '1234'] } : {}) })) };
  const FORM = `<form id="f" onsubmit="return false">
    <label for="n">姓名</label><input id="n">
    <label for="i">身分證字號</label><input id="i">
    <label for="m">電子信箱</label><input id="m" type="email">
    <button type="button" id="b-verify">發送驗證信</button>
    <button type="button" id="b-auth">發送認證信</button>
    <label for="c">圖形驗證碼</label><input id="c">
    <label for="p">車號</label><input id="p">
    <label for="d">違規事實說明</label><textarea id="d"></textarea>
    <input type="submit" id="b-submit" value="送出">
    <button type="submit" id="b-submit2">送出檢舉</button>
  </form>`;
  /* 在模擬表單上跑自動填表，記錄所有點擊與送出；misbehave 用來模擬「壞掉的自動填表去點按鈕」 */
  function runFill(misbehave) {
    const dom = new JSDOM(`<body>${FORM}</body>`, { runScripts: 'outside-only', virtualConsole: new VirtualConsole() });
    const W = dom.window, D = W.document, log = [];
    D.addEventListener('click', e => log.push('點了：' + ((e.target.textContent || e.target.value || '').trim() || e.target.id)), true);
    D.addEventListener('submit', () => log.push('送出了表單'), true);
    const origSubmit = W.HTMLFormElement.prototype.submit;
    W.HTMLFormElement.prototype.submit = function () { log.push('送出了表單'); };
    W.HTMLFormElement.prototype.requestSubmit = function () { log.push('送出了表單'); };
    W.__PRH_TEST__ = true;
    W.eval(src);
    W.__PRH_FILL__(payload);
    if (misbehave) misbehave(D);
    W.HTMLFormElement.prototype.submit = origSubmit;
    return { log, captcha: D.getElementById('c').value, name: D.getElementById('n').value };
  }
  const touched = r => r.log.filter(x => /發送驗證信|發送認證信|送出/.test(x));
  await test('自動填表：填好姓名，但沒點「發送驗證信」「發送認證信」、沒按送出、驗證碼是空的', () => {
    const r = runFill();
    eq(r.name, FAKE.name, '姓名應有填');
    eq(r.captcha, '', '驗證碼');
    eq(touched(r), [], '不該碰的按鈕');
  });
  await test('偵測器本身有效：模擬壞掉的自動填表去點「發送驗證信」時，一定抓得到', () => {
    const r = runFill(D => D.getElementById('b-verify').click());
    eq(touched(r), ['點了：發送驗證信']);
    const r2 = runFill(D => D.getElementById('b-submit2').click());
    assert(touched(r2).length >= 1, '按送出也要抓得到');
  });
  await test('自動填表程式裡沒有點擊、送出表單或網路連線的寫法', () => {
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
    for (const re of [/\.click\(\)/, /\.submit\(\)/, /requestSubmit/, /new MouseEvent/, /dispatchEvent\(new Event\(['"]click/, /fetch\(/, /XMLHttpRequest/, /sendBeacon/]) assert(!re.test(code), '找到不該有的寫法：' + re);
  });

  /* ---------- 2b. 隱私說明頁與實際連線清單一致（T20） ---------- */
  const CODE_FILES = ['index.html', 'autofill.js', ...fs.readdirSync(path.join(PROTO, 'lib')).map(f => 'lib/' + f)];
  const codeText = CODE_FILES.map(f => fs.readFileSync(path.join(PROTO, f), 'utf8')).join('\n');
  /* 程式碼裡出現的外部主機；www.w3.org 是 SVG 圖示的名稱空間（不是連線），不算 */
  const hostsIn = txt => [...new Set([...txt.matchAll(/https?:\/\/([a-z0-9.-]+\.[a-z]{2,})/gi)].map(m => m[1].toLowerCase()))].filter(h => h !== 'www.w3.org').sort();
  $$('.tabbar button')[3].click();
  $$('.menu button').find(x => x.textContent.includes('隱私說明')).click();
  await app.sleep(20);
  const pageHosts = $$('#privacy-hosts [data-host]').map(li => li.dataset.host).sort();
  await test('隱私說明頁列出的外部網站＝程式碼裡實際出現的外部網站（共 6 個）', () => {
    eq(pageHosts.length, 6, '說明頁的網站數');
    eq(hostsIn(codeText), pageHosts);
  });
  await test('偵測器本身有效：程式裡多一個新網站時，比對一定失敗', () => {
    const changed = hostsIn(codeText + "\nfetch('https://tracker.example.com/x')");
    assert(JSON.stringify(changed) !== JSON.stringify(pageHosts) && changed.includes('tracker.example.com'));
  });
  await test('隱私說明頁列出的「送給 Claude 的內容」＝程式裡呼叫 Claude 的地方（3 處）', () => {
    const calls = (codeText.match(/S\.sample(\.json)?\(/g) || []).length;
    eq($$('#privacy-hosts [data-claude]').length, 3);
    eq(calls, 3, '程式裡呼叫 Claude 的地方');
  });

  /* ---------- 3. 沒有 AGPL 套件 ---------- */
  const lock = JSON.parse(fs.readFileSync(path.join(ROOT, 'package-lock.json'), 'utf8'));
  await test('沒有 AGPL 授權的套件（package-lock.json 每個套件都有授權欄位）', () => {
    const pkgs = Object.entries(lock.packages || {}).filter(([k]) => k);
    assert(pkgs.length > 0, '找不到套件清單');
    const noLic = pkgs.filter(([, v]) => !v.license).map(([k]) => k);
    eq(noLic, [], '沒有授權欄位的套件');
    const agpl = pkgs.filter(([, v]) => /AGPL/i.test(String(v.license))).map(([k, v]) => `${k}（${v.license}）`);
    eq(agpl, [], 'AGPL 套件');
    const known = pkgs.filter(([k]) => /ultralytics/i.test(k)).map(([k]) => k);
    eq(known, [], '已知的 AGPL 套件');
  });
  await test('App 從網路載入的外部程式只有固定版本的 ExifReader（MPL-2.0）', () => {
    const html = fs.readFileSync(path.join(PROTO, 'index.html'), 'utf8');
    const ext = [...html.matchAll(/<script[^>]+src="(https?:[^"]+)"/g)].map(m => m[1]);
    eq(ext, ['https://cdn.jsdelivr.net/npm/exifreader@4.46.0/dist/exif-reader.js']);
  });

  /* ---------- 4. 沒有 exifr ---------- */
  await test('沒有使用 exifr（照片資訊只用 ExifReader）', () => {
    assert(!Object.keys(lock.packages || {}).some(k => /(^|\/)exifr$/.test(k)), 'package-lock.json 裡有 exifr');
    const files = ['prototype/index.html', 'prototype/autofill.js', ...fs.readdirSync(path.join(PROTO, 'lib')).map(f => 'prototype/lib/' + f), 'package.json'];
    for (const f of files) assert(!/\bexifr\b(?!eader)/i.test(fs.readFileSync(path.join(ROOT, f), 'utf8')), `${f} 出現 exifr`);
  });

  finish();
  process.exit(process.exitCode || 0);
})();
