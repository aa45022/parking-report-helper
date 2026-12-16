/* 日期與 7 天期限。違規當天算第 1 天，第 7 天 24:00 前要送出（最後一天 = 違規日 + 6 天）。
 * 所有日期都是 'YYYY-MM-DD' 字串，用 UTC 計算，避免時區造成差一天。
 * 瀏覽器裡掛在 window.PRH；在 Node（測試）裡用 require 取得。 */
(function (root) {
  'use strict';
  function addDays(ymd, n) { const [y, m, d] = ymd.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10); }
  function dayDiff(a, b) { const pa = a.split('-').map(Number), pb = b.split('-').map(Number); return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000); }
  function fmtDate(ymd) { if (!ymd) return ''; const [y, m, d] = ymd.split('-'); return `${y}/${m}/${d}`; }
  function shortDate(ymd) { if (!ymd) return ''; const [, m, d] = ymd.split('-'); return `${Number(m)}/${Number(d)}`; }
  function minutesBetween(a, b) { return Math.round((Date.parse(b) - Date.parse(a)) / 60000); }
  /* 最後可以送出的那一天 */
  const deadlineOf = ymd => addDays(ymd, 6);
  /* 從 today 算起還剩幾天（0 = 今天到期，負數 = 已逾期）；沒有違規日期時回傳 null */
  const daysLeftOn = (today, ymd) => ymd ? dayDiff(today, deadlineOf(ymd)) : null;

  const api = { addDays, dayDiff, fmtDate, shortDate, minutesBetween, deadlineOf, daysLeftOn };
  root.PRH = Object.assign(root.PRH || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
