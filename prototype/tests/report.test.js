/* 檢舉單欄位（prototype/lib/report.js）：身分證與車牌檢查、違規事實說明、官方網站欄位與自動填表資料。只用假資料。 */
const fs = require('fs');
const path = require('path');
const { test, finish, assert, eq, loadLib, PROTO } = require('./helpers/harness');
const R = loadLib('dates.js', 'report.js');
const data = f => JSON.parse(fs.readFileSync(path.join(PROTO, 'data', f), 'utf8'));
const jur = data('jurisdictions.json').jurisdictions['臺北市'];
const fill = data('autofill.json').fields;
const FAKE = { name: '王小明', idNumber: 'A123456789', phone: '0912345678', email: 'wang@example.com', address: '臺北市信義區市府路1號' };
const FORM = { date: '2026-10-17', time: '14:32', county: '臺北市', town: '信義區', districtLabel: '信義區', road: '市府路', detail: '1號前', plate: 'ABC-1234', desc: '（說明）' };

(async () => {
  await test('身分證字號：格式與檢核碼', () => {
    eq(R.checkId('A123456789').ok, true);
    eq(R.checkId('a123456789').ok, true);
    eq(R.checkId('A123456788').ok, false);
    eq(R.checkId('A12345').ok, false);
    eq(R.checkId('').ok, null);
  });
  await test('錯誤訊息說出是哪一欄、怎麼改（T50）', () => {
    for (const [r, field, fix] of [[R.checkId('A12345'), '身分證字號', '1 個英文字母加 9 個數字'], [R.checkId('A123456788'), '身分證字號', '逐字再核對'], [R.checkPlate('AIO-1234'), '車牌號碼', '逐字核對']]) {
      assert(r.msg.includes(field), `訊息要說出欄位「${field}」：${r.msg}`);
      assert(r.msg.includes(fix), `訊息要說怎麼改：${r.msg}`);
    }
  });
  await test('車牌：自動加連字號與大寫', () => {
    eq(R.normPlate('abc1234'), 'ABC-1234');
    eq(R.normPlate('1234ab'), '1234-AB');
    eq(R.normPlate('ab 1234'), 'AB-1234');
    eq(R.splitPlate('ABC-1234'), ['ABC', '1234']);
    eq(R.plateKey('abc-1234'), 'ABC1234');
  });
  await test('車牌：新式、舊式與少見格式', () => {
    eq(R.checkPlate('ABC-1234').msg, '新式車牌格式');
    eq(R.checkPlate('AB-1234').msg, '舊式車牌格式');
    eq(R.checkPlate('AIO-1234').ok, false, '新式車牌不會有 I 和 O');
  });
  const base = { vdesc: '白色自用小客車', plate: 'ABC-1234', temp: false, location: '臺北市信義區市府路1號前', placeWord: '人行道', driver: 'absent', photoRoles: ['overview', 'plate', 'driver_seat', 'interval'], intervalMin: 4, maxLength: jur.description_max_length };
  await test('違規事實說明：停車、四張照片、補拍間隔', () => {
    eq(R.buildDescription(base), '白色自用小客車 ABC-1234 停放於臺北市信義區市府路1號前之人行道上，駕駛座無人，占用人行道妨礙行人通行。照片1為全景、照片2為車牌、照片3為駕駛座、照片4為4分鐘後同一位置。');
  });
  await test('違規事實說明：臨時停車、駕駛在車上、沒有照片', () => {
    eq(R.buildDescription({ ...base, temp: true, driver: 'present', photoRoles: [], placeWord: '行人穿越道' }), '白色自用小客車 ABC-1234 臨時停車於臺北市信義區市府路1號前之行人穿越道上，駕駛人在車上，占用行人穿越道妨礙行人通行。');
  });
  await test('違規事實說明：超過臺北的字數上限（資料檔 200 字）會截斷', () => {
    eq(jur.description_max_length, 200);
    const s = R.buildDescription({ ...base, location: '很長的地點'.repeat(60) });
    eq(s.length, 200);
  });
  const ctx = { form: FORM, profile: FAKE, storeId: true, jur, ruleId: 'sidewalk_parking', ruleName: '汽車在人行道上停車', location: '臺北市信義區市府路1號前' };
  await test('官方網站欄位：個資、日期、車牌兩段、違規事實用官方選單文字', () => {
    eq(R.fieldValueFrom('profile.name', ctx), '王小明');
    eq(R.fieldValueFrom('case.date', ctx), '2026/10/17');
    eq([R.fieldValueFrom('case.plateFront', ctx), R.fieldValueFrom('case.plateBack', ctx)], ['ABC', '1234']);
    eq(R.fieldValueFrom('case.violationLabel', ctx), jur.violation_labels.sidewalk_parking);
    eq(R.fieldValueFrom('case.violationLabel', { ...ctx, jur: null }), '汽車在人行道上停車', '沒有縣市規格時用規則名稱');
  });
  await test('選擇不儲存身分證字號時，自動填表不帶身分證', () => {
    eq(R.fieldValueFrom('profile.idNumber', { ...ctx, storeId: false }), '');
  });
  await test('自動填表資料：車牌合成一欄、日期與時間拆開、空欄不送', () => {
    const sources = jur.steps.flatMap(s => s.fields.map(f => f.source));
    const p = JSON.parse(R.autofillPayloadFrom(FORM, sources, fill, src => R.fieldValueFrom(src, ctx)));
    eq([p.app, p.v, p.site], ['prh', 2, '臺北市']);
    const byName = Object.fromEntries(p.fields.map(f => [f.name, f]));
    eq(byName['車號'].parts, ['ABC', '1234']);
    eq([byName['違規日期'].iso, byName['違規日期'].m, byName['違規日期'].d], ['2026-10-17', 10, 17]);
    eq([byName['違規時間'].h, byName['違規時間'].min], [14, 32]);
    assert(p.fields.every(f => f.value), '有空白欄位被送出');
  });
  /* ---------- 全部縣市試用（2026-12-16）：各縣市的日期、時間格式與新欄位 ---------- */
  const trial = data('counties-trial.json').jurisdictions;
  const tf = { ...FORM, date: '2026-12-16', time: '14:32' };
  const val = (J, src, extra = {}) => R.fieldValueFrom(src, { form: { ...tf, ...extra }, profile: FAKE, storeId: true, jur: J, ruleId: 'sidewalk_parking', ruleName: '汽車在人行道上停車', location: '新北市板橋區文化路一段100號前' });
  await test('臺中：民國年 7 碼日期、4 碼時間', () => {
    eq(val(trial['臺中市'], 'case.date'), '1151216');
    eq(val(trial['臺中市'], 'case.time'), '1432');
    eq(val(trial['臺中市'], 'case.date', { date: '2027-01-05' }), '1160105');
  });
  await test('苗栗、高雄：日期時間同一格（苗栗到秒）；日期欄不另外送', () => {
    eq(val(trial['苗栗縣'], 'case.time'), '2026-12-16 14:32:00');
    eq(val(trial['高雄市'], 'case.time'), '2026-12-16 14:32');
    eq(val(trial['高雄市'], 'case.date'), '');
    const p = JSON.parse(R.autofillPayloadFrom(tf, ['case.date', 'case.time'], fill, s => val(trial['高雄市'], s), { datetime: true }));
    eq(p.fields.map(x => x.name), ['違規日期時間']);
    assert(p.fields[0].labels.includes('違規日期'), '日期時間一格的欄位標籤也可能只寫「違規日期」');
  });
  await test('花蓮：日期用 2026-12-16；其他縣市預設 2026/12/16', () => {
    eq(val(trial['花蓮縣'], 'case.date'), '2026-12-16');
    eq(val(trial['南投縣'], 'case.date'), '2026/12/16');
  });
  await test('新北：縣市、車牌種類、主旨；說明 20 字內不切成半句', () => {
    const J = trial['新北市'];
    eq(val(J, 'case.county', { county: '新北市' }), '新北市');
    eq(val(J, 'case.plateTypeLabel'), '一般');
    eq(val(J, 'case.subject'), '汽車在人行道上停車 ABC-1234');
    const d = R.buildDescription({ ...base, maxLength: J.description_max_length });
    eq(d, 'ABC-1234停於人行道，妨礙行人通行');
    eq(R.buildDescription({ ...base, maxLength: 50 }), 'ABC-1234停於人行道，妨礙行人通行。');
    assert(d.length <= 20, d.length);
  });
  await test('違規事實：有原文用原文；沒有原文（新北）送法規名稱＋比對關鍵字', () => {
    eq(val(trial['臺南市'], 'case.violationLabel'), '道交56-1-1汽車在騎樓以外之人行道、行人穿越道停車(不含騎樓與機車)');
    eq(val(trial['新北市'], 'case.violationLabel'), '汽車在人行道上停車');
    const m = data('autofill.json').violation_match.sidewalk_parking;
    const p = JSON.parse(R.autofillPayloadFrom(tf, ['case.violationLabel'], fill, s => val(trial['新北市'], s), { match: m, extraLabels: trial['新北市'].extra_labels }));
    eq(p.fields[0].kind, 'choice');
    eq(p.fields[0].match.codes[0], '56-1-1');
  });
  await test('縣市資料的額外標籤排在前面（例如新北的「補充地點」）', () => {
    const p = JSON.parse(R.autofillPayloadFrom(tf, ['case.locationDetail'], fill, () => '100號前', { extraLabels: trial['新北市'].extra_labels }));
    eq(p.fields[0].labels[0], '補充地點');
  });
  await test('測試檔只用假資料：找到的身分證字號都在假資料清單裡', () => {
    const ALLOWED = new Set(['A123456789', 'A123456788']);
    const dir = path.join(PROTO, 'tests');
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.js')).concat(fs.readdirSync(path.join(dir, 'helpers')).map(f => 'helpers/' + f));
    for (const f of files) for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/\b[A-Z][12]\d{8}\b/g)) assert(ALLOWED.has(m[0]), `${f} 出現不在清單裡的身分證字號 ${m[0]}`);
  });
  finish();
})();
