/* 7 天期限（prototype/lib/dates.js）：違規當天算第 1 天，第 7 天 24:00 前要送出 */
const { test, finish, eq, loadLib } = require('./helpers/harness');
const { addDays, dayDiff, fmtDate, shortDate, minutesBetween, deadlineOf, daysLeftOn } = loadLib('dates.js');

(async () => {
  await test('6/29 違規，最晚 7/5 送出（RESEARCH.md 的例子）', () => { eq(deadlineOf('2026-06-29'), '2026-07-05'); });
  await test('違規當天還剩 6 天，最後一天剩 0 天，隔天是 -1（已逾期）', () => {
    eq(daysLeftOn('2026-06-29', '2026-06-29'), 6);
    eq(daysLeftOn('2026-07-05', '2026-06-29'), 0);
    eq(daysLeftOn('2026-07-06', '2026-06-29'), -1);
  });
  await test('跨月、跨年、閏年都算對', () => {
    eq(deadlineOf('2026-01-28'), '2026-02-03');
    eq(deadlineOf('2026-12-28'), '2027-01-03');
    eq(deadlineOf('2028-02-25'), '2028-03-02');
    eq(deadlineOf('2027-02-25'), '2027-03-03');
  });
  await test('沒有違規日期：不顯示剩幾天', () => { eq(daysLeftOn('2026-12-16', ''), null); });
  await test('日期加減與相差天數', () => {
    eq(addDays('2026-12-31', 1), '2027-01-01');
    eq(dayDiff('2026-12-16', '2026-12-23'), 7);
    eq(dayDiff('2026-12-23', '2026-12-16'), -7);
  });
  await test('日期顯示格式', () => {
    eq(fmtDate('2026-10-17'), '2026/10/17');
    eq(shortDate('2026-01-05'), '1/5');
    eq(fmtDate(''), '');
  });
  await test('兩張照片相隔幾分鐘（判斷 3 分鐘補拍）', () => { eq(minutesBetween('2026-10-17T14:32:05', '2026-10-17T14:36:10'), 4); });
  finish();
})();
