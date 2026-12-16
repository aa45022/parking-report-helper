/* 計時、點擊次數、地點來源與手動輸入項數，以及和 P1 情境目標（SC1～SC5）的比較。
 * 只記數字（毫秒時間、次數），不記點了什麼、輸入了什麼；存在手機裡的案件資料，不上傳、不送 Claude。
 * 這個檔案不做任何網路連線。 */
(function (root) {
  'use strict';
  /* 目標：SC1 App 內 90 秒、SC4 地點確認 30 秒、SC2 送出流程 5 分鐘、SC5 手動輸入 3 項 */
  const TARGETS = { appSec: 90, locSec: 30, submitMin: 5, manual: 3 };
  const sec = ms => Math.max(0, Math.round(ms / 1000));

  /* m = { start, step3At, aiEnd, confirm, waitMs, locBase, locConfirm, submitStart, submitted, verifyMin, taps, manual }
   * start＝按「我看到違停」；step3At＝按「開始判讀」或「下一步」到第 3 步；aiEnd＝Claude 判讀完成；confirm＝按「下一步：送出」；
   * waitMs＝臨時停車等 3 分鐘補拍的空檔（不算 App 內操作）；locBase＝判讀完成或貼上捷徑位置；locConfirm＝按「確認地點」；
   * submitStart＝按「打開官方網站」（複製官方網址或自動填表資料）；submitted＝按「我已經送出了」；verifyMin＝使用者選填的驗證碼與認證信分鐘數 */
  function evaluate(m) {
    m = m || {};
    const out = { targets: TARGETS, taps: m.taps || 0, manual: m.manual || 0 };
    out.manualOk = out.manual <= TARGETS.manual;
    if (m.start && m.confirm) {
      const s3 = m.step3At || m.confirm, ae = m.aiEnd && m.aiEnd >= s3 && m.aiEnd <= m.confirm ? m.aiEnd : s3;
      out.photoSec = sec(s3 - m.start - (m.waitMs || 0));
      out.aiSec = sec(ae - s3);
      out.confirmSec = sec(m.confirm - ae);
      out.appSec = out.photoSec + out.aiSec + out.confirmSec;
      out.appOk = out.appSec <= TARGETS.appSec;
    }
    if (m.locBase && m.locConfirm && m.locConfirm >= m.locBase) { out.locSec = sec(m.locConfirm - m.locBase); out.locOk = out.locSec <= TARGETS.locSec; }
    if (m.submitStart && m.submitted && m.submitted >= m.submitStart) {
      const v = Math.max(0, Number(m.verifyMin) || 0);
      out.verifyMin = v;
      out.submitMin = Math.max(0, Math.round(((m.submitted - m.submitStart) / 60000 - v) * 10) / 10);
      out.submitOk = out.submitMin <= TARGETS.submitMin;
    }
    return out;
  }

  /* 臨時停車的等待：補拍那張（role＝interval）和前一張照片之間的空檔（毫秒）；沒有補拍就是 0 */
  function waitMsOf(photos) {
    const ps = (photos || []).filter(p => p.addedAt).slice().sort((a, b) => a.addedAt - b.addedAt);
    const i = ps.findIndex(p => p.role === 'interval');
    return i > 0 ? ps[i].addedAt - ps[i - 1].addedAt : 0;
  }

  /* 地點來源：每件案件恰好一種。gps＝照片定位；ai＝門牌（Claude 讀的）；paste＝捷徑；其他（手動、常用地點、附近舊案件、沿用上一件）＝手動 */
  const LOC_SOURCES = { photo: '照片定位', landmark: '門牌', shortcut: '捷徑', manual: '手動' };
  function locSourceOf(locSource) {
    const k = locSource === 'gps' ? 'photo' : locSource === 'ai' ? 'landmark' : locSource === 'paste' ? 'shortcut' : 'manual';
    return { key: k, label: LOC_SOURCES[k] };
  }

  const api = { METRIC_TARGETS: TARGETS, evaluateMetrics: evaluate, waitMsOf, LOC_SOURCES, locSourceOf };
  root.PRH = Object.assign(root.PRH || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
