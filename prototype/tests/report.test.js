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
    eq([p.app, p.v, p.site], ['prh', 1, '臺北市']);
    const byName = Object.fromEntries(p.fields.map(f => [f.name, f]));
    eq(byName['車號'].parts, ['ABC', '1234']);
    eq([byName['違規日期'].iso, byName['違規日期'].m, byName['違規日期'].d], ['2026-10-17', 10, 17]);
    eq([byName['違規時間'].h, byName['違規時間'].min], [14, 32]);
    assert(p.fields.every(f => f.value), '有空白欄位被送出');
  });
  await test('測試檔只用假資料：找到的身分證字號都在假資料清單裡', () => {
    const ALLOWED = new Set(['A123456789', 'A123456788']);
    const dir = path.join(PROTO, 'tests');
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.js')).concat(fs.readdirSync(path.join(dir, 'helpers')).map(f => 'helpers/' + f));
    for (const f of files) for (const m of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/\b[A-Z][12]\d{8}\b/g)) assert(ALLOWED.has(m[0]), `${f} 出現不在清單裡的身分證字號 ${m[0]}`);
  });
  finish();
})();
