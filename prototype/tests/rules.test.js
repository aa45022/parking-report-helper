/* 可檢舉判斷（prototype/lib/rules.js）：三個回答決定能不能檢舉、適用哪一條規則 */
const fs = require('fs');
const path = require('path');
const { test, finish, assert, eq, loadLib, PROTO } = require('./helpers/harness');
const { verdictFor } = loadLib('rules.js');
const vio = JSON.parse(fs.readFileSync(path.join(PROTO, 'data', 'violations.json'), 'utf8'));
const ask = (vehicle, place, driver) => verdictFor({ vehicle, place, driver }, vio);

(async () => {
  await test('機車：不能檢舉，理由取自資料檔', () => { eq(ask('motorcycle', null, null), { state: 'no', text: vio.not_reportable.motorcycle }); });
  await test('騎樓、紅黃線路邊：不能檢舉', () => {
    eq(ask('car', 'arcade', null).state, 'no');
    eq(ask('car', 'roadside', null), { state: 'no', text: vio.not_reportable.roadside });
  });
  await test('還沒答完：待判斷', () => {
    eq(ask(null, null, null).state, 'pending');
    eq(ask('car', 'sidewalk', null).state, 'pending');
  });
  await test('汽車停人行道、駕駛不在：可以檢舉（停車）', () => { eq(ask('car', 'sidewalk', 'absent'), { state: 'yes', ruleId: 'sidewalk_parking' }); });
  await test('汽車停斑馬線、看不出駕駛在不在：可以檢舉（停車）', () => { eq(ask('car', 'crosswalk', 'unknown'), { state: 'yes', ruleId: 'crosswalk_parking' }); });
  await test('駕駛在車上：可以檢舉但屬於臨時停車', () => {
    eq(ask('car', 'sidewalk', 'present'), { state: 'warn', ruleId: 'sidewalk_temp_stop' });
    eq(ask('car', 'crosswalk', 'present'), { state: 'warn', ruleId: 'crosswalk_temp_stop' });
  });
  await test('資料檔還沒載入：待判斷', () => { eq(verdictFor({ vehicle: 'car', place: 'sidewalk', driver: 'absent' }, null).state, 'pending'); });
  await test('判斷出的每一條規則都存在於資料檔，且附法條與罰鍰', () => {
    for (const place of ['sidewalk', 'crosswalk']) for (const driver of ['absent', 'present', 'unknown']) {
      const r = vio.rules[ask('car', place, driver).ruleId];
      assert(r && r.law && r.fine, `${place}/${driver} 對應的規則不完整`);
    }
  });
  finish();
})();
