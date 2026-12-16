/* 欄位分類與補填（T29、SC6）：官方表單每個欄位剛好是「自動填」「本人步驟」「逐欄複製」之一；
 * 模擬表單（臺北、桃園第一步）自動填表後補填欄位數＝0；送出前清單。只用假資料。 */
const fs = require('fs');
const path = require('path');
const { JSDOM } = require('jsdom');
const { test, finish, assert, eq, loadLib, bootApp, PROTO } = require('./helpers/harness');
const R = loadLib('dates.js', 'report.js');
const data = f => JSON.parse(fs.readFileSync(path.join(PROTO, 'data', f), 'utf8'));
const jurs = data('jurisdictions.json').jurisdictions, fill = data('autofill.json'), copyOnly = data('copy-only-fields.json');
const FAKE = { name: '王小明', idNumber: 'A123456789', phone: '0912345678', email: 'wang@example.com', address: '臺北市信義區市府路1號' };
const FORM = { date: '2026-10-17', time: '14:32', county: '臺北市', town: '大安區', districtLabel: '大安區', road: '忠孝東路四段', detail: '100號前', plate: 'ABC-1234', desc: '白色自用小客車 ABC-1234 停放於行人穿越道上' };
const clone = o => JSON.parse(JSON.stringify(o));

/* 依縣市規格做一份模擬官方表單（可自動填的步驟），跑書籤的填表程式，回傳還空著的自動填欄位 */
function mockFill(county) {
  const J = jurs[county];
  const form = { ...FORM, county };
  const ctx = { form, profile: FAKE, storeId: true, jur: J, ruleId: 'crosswalk_parking', ruleName: '汽車在斑馬線停車', location: county + '大安區忠孝東路四段100號前' };
  const steps = J.steps.filter(s => s.autofill !== false);
  const sources = steps.flatMap(s => s.fields.map(f => f.source));
  const payload = JSON.parse(R.autofillPayloadFrom(form, sources, fill.fields, src => R.fieldValueFrom(src, ctx)));
  const item = (lbl, inner) => `<div class="el-form-item"><div class="el-form-item__label">${lbl}</div><div class="el-form-item__content">${inner}</div></div>`;
  const opts = list => list.map(t => `<option>${t}</option>`).join('');
  const html = [];
  for (const s of steps) for (const f of s.fields) {
    if (f.source === 'static' || f.source === 'case.plateBack') continue;
    const k = `data-k="${f.label}"`;
    if (f.source === 'case.plateFront') html.push(item('車號', `<input ${k}> - <input data-k="${f.label}-2">`));
    else if (f.source === 'case.districtLabel') html.push(item(f.label, `<select ${k}><option>請選擇</option>${opts(J.district_options || [])}</select>`));
    else if (f.source === 'case.vehicleTypeLabel') html.push(item(f.label, `<select ${k}>${opts([J.vehicle_type_label, '機械'])}</select>`));
    else if (f.source === 'case.violationLabel') html.push(item(f.label, `<select ${k}><option>請選擇</option>${opts([...new Set(Object.values(J.violation_labels))])}</select>`));
    else if (f.source === 'case.description') html.push(item(f.label, `<textarea ${k}></textarea>`));
    else html.push(item(f.label, `<input ${k}>`));
  }
  const dom = new JSDOM(`<body>${html.join('')}</body>`, { runScripts: 'outside-only' });
  dom.window.__PRH_TEST__ = true;
  dom.window.eval(fs.readFileSync(path.join(PROTO, 'autofill.js'), 'utf8'));
  dom.window.__PRH_FILL__(payload);
  const empty = [...dom.window.document.querySelectorAll('[data-k]')].filter(e => e.tagName === 'SELECT' ? /請選擇/.test(e.options[e.selectedIndex].text) : !e.value).map(e => e.dataset.k);
  return { empty, total: dom.window.document.querySelectorAll('[data-k]').length };
}

(async () => {
  await test('資料檔：autofill.json 每個欄位只標「自動填」，本人步驟 4 件（驗證碼、Email 認證連結、上傳照片、按送出）', () => {
    assert(fill.fields.every(f => f.category === '自動填'), '有欄位不是「自動填」');
    eq(fill.owner_steps.map(o => [o.name, o.category]), [['驗證碼', '本人步驟'], ['Email 認證連結', '本人步驟'], ['上傳照片', '本人步驟'], ['按送出', '本人步驟']]);
    assert(fill.owner_steps[1].labels.includes('發送驗證信') && fill.owner_steps[1].labels.includes('發送認證信'), '發送認證信／驗證信按鈕歸在 Email 認證');
    assert(fill.owner_steps[2].why.includes('技術限制'), '上傳照片是技術限制');
  });
  await test('臺北：每個欄位剛好一種分類（自動填 15、本人步驟 1），補填欄位 0', () => {
    const r = R.classifyFields(jurs['臺北市'], fill, copyOnly.entries, '臺北市');
    eq(r.errors, []);
    eq([r.auto.length, r.owner.length, r.copy.length, r.manualFill], [15, 1, 0, 0]);
  });
  await test('桃園第一步：自動填 5、本人步驟 2（驗證碼、附件）；第二步規格未確認不列入，補填欄位 0', () => {
    const r = R.classifyFields(jurs['桃園市'], fill, copyOnly.entries, '桃園市');
    eq(r.errors, []);
    eq([r.auto.length, r.owner.map(x => x.label), r.manualFill], [5, ['圖形驗證碼', '附件'], 0]);
  });
  await test('模擬表單：臺北第 1、2 步自動填表後，補填欄位數＝0', () => {
    const r = mockFill('臺北市');
    eq(r.empty, []); assert(r.total >= 14, String(r.total));
  });
  await test('模擬表單：桃園第一步自動填表後，補填欄位數＝0', () => {
    const r = mockFill('桃園市');
    eq(r.empty, []); eq(r.total, 5);
  });
  await test('故意放一個沒有規格的欄位：分類失敗、補填欄位 1 個', () => {
    const J = clone(jurs['臺北市']); J.steps[0].fields.push({ label: '檢舉人性別', source: 'profile.gender' });
    const r = R.classifyFields(J, fill, [], '臺北市');
    assert(r.errors.some(e => e.includes('「檢舉人性別」沒有分類')), r.errors.join());
    eq(r.manualFill, 1);
  });
  await test('故意把同一欄同時放進自動填與逐欄複製清單：分類失敗', () => {
    const r = R.classifyFields(jurs['臺北市'], fill, [{ county: '臺北市', field: '姓名', reason: '測試', checked: '2026-12-16', source: 'W01 臺北，2027-01-10 回報' }], '臺北市');
    assert(r.errors.some(e => e.includes('「姓名」同時在兩個分類')), r.errors.join());
  });
  await test('逐欄複製清單：每筆要有 5 項；故意放一筆沒有「來源」的，檢查失敗', () => {
    eq(R.copyOnlyErrors(copyOnly.entries), [], '資料檔本身');
    eq(R.copyOnlyErrors([{ county: '臺北市', field: '車種', reason: '下拉選單對不上', checked: '2027-01-10' }]), ['第 1 筆缺少「source」']);
  });

  /* ---------- App 的送出頁 ---------- */
  async function submitPage(county, town, mutate) {
    const a = bootApp();
    await a.until(() => /我看到違停/.test(a.text()) && a.S().data.copyOnly && a.S().data.channels);
    if (mutate) mutate(a.S());
    a.w.__T.loadSample();
    Object.assign(a.S().cur.form, { county, town, districtLabel: town });
    a.w.__T.render();
    a.click('下一步：送出');
    return a;
  }
  await test('臺北的送出前清單：補填 0 個、SC6 達標（依模擬表單），列出「你還要做這 4 件事」', async () => {
    const a = await submitPage('臺北市', '大安區');
    const t = a.$('#pre-submit').textContent;
    assert(t.includes('書籤會自動填 15 欄') && t.includes('補填欄位 0 個') && t.includes('官方網站還沒實測'), t);
    eq(a.$('#sc6').textContent, 'SC6 達標');
    eq(a.$$('#pre-submit ol li').length, 4);
    eq(a.errors, []);
  });
  await test('臺北多一個沒有規格的欄位：送出前清單寫「這欄無法自動填：請用逐欄複製」並標 SC6 未達標', async () => {
    const a = await submitPage('臺北市', '大安區', S => S.data.jur.jurisdictions['臺北市'].steps[0].fields.push({ label: '檢舉人性別', source: 'profile.gender' }));
    const t = a.$('#pre-submit').textContent;
    assert(t.includes('這欄無法自動填：請用逐欄複製') && t.includes('檢舉人性別'), t);
    eq(a.$('#sc6').textContent, 'SC6 未達標');
  });
  await test('試用縣市（基隆）：有自動填表，標「尚未在官方網站確認」，並列出這個縣市的小提醒', async () => {
    const a = await submitPage('基隆市', '仁愛區');
    assert(a.$$('button').some(b => b.textContent.includes('複製自動填表資料')), '要有自動填表');
    assert(a.text().includes('尚未在官方網站確認、送出前請逐欄核對') && a.text().includes('第三方資料'), '要標試用');
    assert(a.$('#county-tips').textContent.includes('4 個大寫英文字母'), '基隆的小提醒');
    assert(!!a.$('#pre-submit'), '有規格就有分類清單');
    eq(a.errors, []);
  });
  await test('花蓮：依鄉鎮給對應網址，並提醒網站沒有加密', async () => {
    const a = await submitPage('花蓮縣', '吉安鄉');
    assert(a.text().includes('violationtype_id=109'), '吉安鄉是 109');
    assert(a.text().includes('這個官方網站沒有加密'), 'http 提醒');
  });
  await test('沒有逐欄規格的縣市（把基隆的規格拿掉來測）：沒有「自動填表」按鈕，只有官方網址、期限與逐欄複製', async () => {
    const a = await submitPage('基隆市', '仁愛區', S => { delete S.data.jur.jurisdictions['基隆市']; });
    assert(!a.$$('button').some(b => b.textContent.includes('複製自動填表資料')), '不該有自動填表');
    assert(a.text().includes('基隆市還沒有逐欄規格') && a.text().includes('24:00 前送出'), '說明與期限');
    assert(a.$$('button').some(b => b.textContent.includes('開始逐欄複製')), '要有逐欄複製');
    assert(!a.$('#pre-submit'), '沒有規格就沒有分類清單');
  });
  finish();
  process.exit(process.exitCode || 0);
})();
