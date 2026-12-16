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
    if (!/^[A-Z][1289]\d{8}$/.test(s)) return { ok: false, msg: '身分證字號格式不對：要 1 個英文字母加 9 個數字（例如 A123456789），請檢查有沒有多打、少打或打到空白' };
    const n = ID_LETTERS[s[0]], w = [1, 9, 8, 7, 6, 5, 4, 3, 2, 1, 1];
    const digits = [Math.floor(n / 10), n % 10, ...s.slice(1).split('').map(Number)];
    return digits.reduce((a, d, i) => a + d * w[i], 0) % 10 === 0 ? { ok: true, msg: '檢核碼正確' } : { ok: false, msg: '身分證字號的最後一碼（檢核碼）對不起來：請對照身分證逐字再核對，常見是 0 和 O、1 和 I 打錯' };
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
    return { ok: false, msg: '車牌號碼格式少見：請放大車牌照片逐字核對（例如 ABC-1234；新式車牌沒有 I 和 O）' };
  }
  const plateKey = p => (p || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  function splitPlate(p) { const i = (p || '').indexOf('-'); return i < 0 ? [p || '', ''] : [p.slice(0, i), p.slice(i + 1)]; }

  /* ---------- 違規事實說明 ----------
   * x = { vdesc, plate, temp（是否臨時停車）, location, placeWord（人行道／行人穿越道）, driver（absent／present／unknown）,
   *       photoRoles（每張照片的用途）, intervalMin（全景與補拍相隔分鐘）, maxLength（字數上限） } */
  const ROLE_WORDS = { overview: '全景', plate: '車牌', driver_seat: '駕駛座', interval: '補拍', landmark: '門牌', other: '現場' };
  function buildDescription(x) {
    /* 字數上限很短的縣市（例如新北「補充說明」20 字）：只寫車號和停在哪裡，不會被切成半句 */
    if (x.maxLength < 60) {
      const short = `${x.plate || '（車牌）'}${x.temp ? '臨時停車' : '停'}於${x.placeWord}，妨礙行人通行`;
      return (short.length + 1 <= x.maxLength ? short + '。' : short).slice(0, x.maxLength);
    }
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
  /* 縣市要的日期、時間格式（資料檔 date_format、time_format、datetime_format） */
  function dateFor(J, ymd) {
    if (!ymd) return '';
    const [y, m, d] = ymd.split('-');
    if (J.date_format === 'roc7') return `${String(Number(y) - 1911).padStart(3, '0')}${m}${d}`;
    if (J.date_format === 'dash') return ymd;
    return fmtDate(ymd);
  }
  function timeFor(J, f) {
    if (!f.time) return '';
    if (J.datetime_format) return f.date ? `${f.date} ${f.time}${/ss$/.test(J.datetime_format) ? ':00' : ''}` : '';
    if (J.time_format === 'hhmm') return f.time.replace(':', '');
    return f.time;
  }
  function fieldValueFrom(src, x) {
    const f = x.form, P = x.profile, J = x.jur || {};
    const [front, back] = splitPlate(f.plate);
    const violation = J.violation_labels && x.ruleId ? J.violation_labels[x.ruleId] : x.ruleName || '';
    return ({
      'profile.name': P.name, 'profile.idNumber': x.storeId === false ? '' : P.idNumber, 'profile.phone': P.phone, 'profile.email': P.email, 'profile.address': P.address,
      'case.date': J.datetime_format ? '' : dateFor(J, f.date), 'case.time': timeFor(J, f), 'case.county': f.county, 'case.districtLabel': f.districtLabel || f.town, 'case.road': f.road, 'case.locationDetail': f.detail,
      'case.vehicleTypeLabel': J.vehicle_type_label || '', 'case.plateTypeLabel': J.plate_type_label || '', 'case.plateFront': front, 'case.plateBack': back, 'case.plate': f.plate,
      'case.violationLabel': violation, 'case.subject': violation && f.plate ? `${x.ruleName || violation} ${f.plate}` : '', 'case.description': f.desc, 'case.fullLocation': x.location
    })[src] || '';
  }
  /* 自動填表資料（使用者複製後，在官方網頁用書籤貼上）。
   * sources = 這個縣市要填的欄位來源；fillFields = data/autofill.json 的 fields；valueOf(source) 回傳該欄的值
   * opts = { match（違規事實找不到原文時的關鍵字與條號）, extraLabels（縣市資料檔的 extra_labels）, datetime（日期時間同一格） } */
  const DATETIME_LABELS = ['違規日期時間', '日期時間', '違規日期', '發生日期'];
  function autofillPayloadFrom(form, sources, fillFields, valueOf, opts = {}) {
    let keys = sources.filter(s => s !== 'static');
    if (keys.includes('case.plateFront')) keys = keys.filter(k => k !== 'case.plateFront' && k !== 'case.plateBack').concat('case.plate');
    const [, m, d] = (form.date || '').split('-').map(Number), [hh, mm] = (form.time || '').split(':').map(Number);
    const fields = fillFields.filter(x => keys.includes(x.source)).map(x => {
      const extra = (opts.extraLabels || {})[x.source] || [];
      const o = { name: x.name, labels: extra.concat(x.labels), value: valueOf(x.source) };
      if (x.source === 'case.time' && opts.datetime) { o.name = '違規日期時間'; o.labels = DATETIME_LABELS.concat(o.labels); }
      if (x.prefer) o.prefer = x.prefer;
      if (x.kind) o.kind = x.kind;
      if (x.select_only) o.selectOnly = true;
      if (x.small_select) o.smallSelect = true;
      if (x.kind === 'choice' && opts.match) o.match = opts.match;
      if (x.kind === 'date') Object.assign(o, { iso: form.date, m, d });
      if (x.kind === 'time') Object.assign(o, { h: hh, min: mm });
      if (x.kind === 'plate') o.parts = splitPlate(form.plate);
      return o;
    }).filter(o => o.value);
    return JSON.stringify({ app: 'prh', v: 2, site: form.county, fields });
  }

  /* ---------- 官方表單欄位分類（SC6）----------
   * 每個欄位剛好是一種：自動填（autofill.json 的 category＝自動填）、本人步驟（驗證碼、Email 認證、上傳照片、送出）、
   * 逐欄複製（data/copy-only-fields.json，每筆要有縣市、欄位、原因、查證日期、來源）。規格未確認的步驟（autofill:false）不列入。 */
  const PLATE_PARTS = ['case.plateFront', 'case.plateBack'];
  function classifyFields(jur, fill, copyOnly, county) {
    const autoSources = new Set((fill.fields || []).filter(f => f.category === '自動填').map(f => f.source));
    const owner = fill.owner_steps || [];
    const copy = (copyOnly || []).filter(x => x.county === county);
    const out = { auto: [], owner: [], copy: [], none: [], errors: [] };
    for (const st of (jur && jur.steps) || []) {
      if (st.autofill === false) continue;
      for (const fd of st.fields) {
        const src = PLATE_PARTS.includes(fd.source) ? 'case.plate' : fd.source;
        const isAuto = fd.source !== 'static' && autoSources.has(src);
        const isOwner = fd.source === 'static' && owner.some(o => o.labels.some(l => fd.label.includes(l)));
        const isCopy = copy.some(x => x.field === fd.label);
        const item = { label: fd.label, step: st.title };
        if ([isAuto, isOwner, isCopy].filter(Boolean).length > 1) out.errors.push(`「${fd.label}」同時在兩個分類`);
        if (isCopy) out.copy.push(item); else if (isAuto) out.auto.push(item); else if (isOwner) out.owner.push(item);
        else { out.none.push(item); out.errors.push(`「${fd.label}」沒有分類`); }
      }
    }
    out.manualFill = out.copy.length + out.none.length;  // SC6 補填欄位數（本人步驟不算）
    return out;
  }
  /* 逐欄複製清單每一筆要有 5 項；沒有來源（哪一次每週實測回報）不能寫入 */
  const COPY_ONLY_KEYS = ['county', 'field', 'reason', 'checked', 'source'];
  function copyOnlyErrors(list) {
    return (list || []).flatMap((x, i) => COPY_ONLY_KEYS.filter(k => !x || !String(x[k] || '').trim()).map(k => `第 ${i + 1} 筆缺少「${k}」`));
  }

  const api = { ID_LETTERS, checkId, normPlate, checkPlate, plateKey, splitPlate, buildDescription, dateFor, timeFor, fieldValueFrom, autofillPayloadFrom, classifyFields, copyOnlyErrors };
  root.PRH = Object.assign(root.PRH || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
