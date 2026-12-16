/* 檢舉單欄位：身分證與車牌的格式檢查、違規事實說明、要填到官方網站的每個欄位與自動填表資料。
 * 只做計算，不讀寫手機裡的資料，也不做網路連線。 */
(function (root) {
  'use strict';
  const fmtDate = (root.PRH && root.PRH.fmtDate) || require('./dates.js').fmtDate;

  /* ---------- 身分證、車牌 ---------- */
  const ID_LETTERS = { A: 10, B: 11, C: 12, D: 13, E: 14, F: 15, G: 16, H: 17, I: 34, J: 18, K: 19, L: 20, M: 21, N: 22, O: 35, P: 23, Q: 24, R: 25, S: 26, T: 27, U: 28, V: 29, W: 32, X: 30, Y: 31, Z: 33 };
  function checkId(raw) {
    const s = (raw || '').trim().toUpperCase();
    if (!s) return { ok: null, msg: '' };
    if (!/^[A-Z][1289]\d{8}$/.test(s)) return { ok: false, msg: '格式應為 1 個英文字母加 9 個數字' };
    const n = ID_LETTERS[s[0]], w = [1, 9, 8, 7, 6, 5, 4, 3, 2, 1, 1];
    const digits = [Math.floor(n / 10), n % 10, ...s.slice(1).split('').map(Number)];
    return digits.reduce((a, d, i) => a + d * w[i], 0) % 10 === 0 ? { ok: true, msg: '檢核碼正確' } : { ok: false, msg: '檢核碼不對，請再核對一次' };
  }
  function normPlate(raw) {
    const s = (raw || '').toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (s.includes('-')) return s;
    for (const re of [/^([A-Z]{3})(\d{4})$/, /^([A-Z]{2})(\d{4})$/, /^(\d{4})([A-Z]{2})$/, /^([A-Z]{3})(\d{3})$/, /^(\d{3})([A-Z]{3})$/, /^(\d[A-Z])(\d{4})$/, /^([A-Z]{2})(\d{2,3})$/]) {
      const m = s.match(re); if (m) return `${m[1]}-${m[2]}`;
    }
    return s;
  }
  function checkPlate(p) {
    if (!p) return { ok: null, msg: '' };
    const s = p.replace(/-/g, '');
    if (/^[A-HJ-NP-Z]{3}\d{4}$/.test(s)) return { ok: true, msg: '新式車牌格式' };
    if ([/^[A-Z]{2}\d{4}$/, /^\d{4}[A-Z]{2}$/, /^[A-Z]{3}\d{3}$/, /^\d{3}[A-Z]{3}$/, /^\d[A-Z]\d{4}$/, /^[A-Z]{2}\d{2,3}$/].some(r => r.test(s))) return { ok: true, msg: '舊式車牌格式' };
    return { ok: false, msg: '格式少見，請再核對照片' };
  }
  const plateKey = p => (p || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  function splitPlate(p) { const i = (p || '').indexOf('-'); return i < 0 ? [p || '', ''] : [p.slice(0, i), p.slice(i + 1)]; }

  /* ---------- 違規事實說明 ----------
   * x = { vdesc, plate, temp（是否臨時停車）, location, placeWord（人行道／行人穿越道）, driver（absent／present／unknown）,
   *       photoRoles（每張照片的用途）, intervalMin（全景與補拍相隔分鐘）, maxLength（字數上限） } */
  const ROLE_WORDS = { overview: '全景', plate: '車牌', driver_seat: '駕駛座', interval: '補拍', landmark: '門牌', other: '現場' };
  function buildDescription(x) {
    const driver = x.driver === 'absent' ? '駕駛座無人，' : x.driver === 'present' ? '駕駛人在車上，' : '';
    let s = `${x.vdesc || '車輛'} ${x.plate || '（車牌）'} ${x.temp ? '臨時停車' : '停放'}於${x.location || '（地點）'}之${x.placeWord}上，${driver}占用${x.placeWord}妨礙行人通行。`;
    if (x.photoRoles.length) {
      const iv = x.intervalMin;
      s += x.photoRoles.map((role, i) => role === 'interval' && iv != null ? `照片${i + 1}為${iv}分鐘後同一位置` : `照片${i + 1}為${ROLE_WORDS[role]}`).join('、') + '。';
    }
    return s.length > x.maxLength ? s.slice(0, x.maxLength) : s;
  }

  /* ---------- 官方網站欄位 ----------
   * x = { form, profile, storeId, jur（該縣市規格）, ruleId, ruleName, location } */
  function fieldValueFrom(src, x) {
    const f = x.form, P = x.profile, J = x.jur || {};
    const [front, back] = splitPlate(f.plate);
    return ({
      'profile.name': P.name, 'profile.idNumber': x.storeId === false ? '' : P.idNumber, 'profile.phone': P.phone, 'profile.email': P.email, 'profile.address': P.address,
      'case.date': fmtDate(f.date), 'case.time': f.time, 'case.districtLabel': f.districtLabel || f.town, 'case.road': f.road, 'case.locationDetail': f.detail,
      'case.vehicleTypeLabel': J.vehicle_type_label || '', 'case.plateFront': front, 'case.plateBack': back, 'case.plate': f.plate,
      'case.violationLabel': J.violation_labels && x.ruleId ? J.violation_labels[x.ruleId] : x.ruleName || '', 'case.description': f.desc, 'case.fullLocation': x.location
    })[src] || '';
  }
  /* 自動填表資料（使用者複製後，在官方網頁用書籤貼上）。
   * sources = 這個縣市要填的欄位來源；fillFields = data/autofill.json 的 fields；valueOf(source) 回傳該欄的值 */
  function autofillPayloadFrom(form, sources, fillFields, valueOf) {
    let keys = sources.filter(s => s !== 'static');
    if (keys.includes('case.plateFront')) keys = keys.filter(k => k !== 'case.plateFront' && k !== 'case.plateBack').concat('case.plate');
    const [, m, d] = (form.date || '').split('-').map(Number), [hh, mm] = (form.time || '').split(':').map(Number);
    const fields = fillFields.filter(x => keys.includes(x.source)).map(x => {
      const o = { name: x.name, labels: x.labels, value: valueOf(x.source) };
      if (x.prefer) o.prefer = x.prefer;
      if (x.kind) o.kind = x.kind;
      if (x.kind === 'date') Object.assign(o, { iso: form.date, m, d });
      if (x.kind === 'time') Object.assign(o, { h: hh, min: mm });
      if (x.kind === 'plate') o.parts = splitPlate(form.plate);
      return o;
    }).filter(o => o.value);
    return JSON.stringify({ app: 'prh', v: 1, site: form.county, fields });
  }

  const api = { ID_LETTERS, checkId, normPlate, checkPlate, plateKey, splitPlate, buildDescription, fieldValueFrom, autofillPayloadFrom };
  root.PRH = Object.assign(root.PRH || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
