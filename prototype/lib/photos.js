/* 照片：依「照片存放」設定判斷什麼時候要刪除、匯出時的檔名，以及把多張照片包成一個 ZIP。
 * 照片本身存在 App 的 IndexedDB（prh-photos），讀寫由 index.html 負責；這裡只做判斷與計算。 */
(function (root) {
  'use strict';
  const plateKey = (root.PRH && root.PRH.plateKey) || require('./report.js').plateKey;
  const DAY_MS = 864e5;

  /* retention：'result'（記下處理結果後刪除）、'60d'（建立 60 天後刪除）、'keep'（一直保留） */
  function photosExpiredAt(c, retention, nowMs) {
    return (retention === 'result' && !!c.result) || (retention === '60d' && nowMs - Date.parse(c.createdAt) > 60 * DAY_MS);
  }
  /* 檔名只用英文、數字與連字號：車牌_日期_時間_第幾張.副檔名；沒有車牌用 PRH，沒有拍攝時間用 today */
  function photoFilenameFor(plate, takenAt, index, ext, today) {
    const stamp = (takenAt || '').slice(0, 16).replace(/[-:]/g, '').replace('T', '_') || today.replace(/-/g, '');
    // 只留英文、數字和連字號：中文、空格、特殊符號一律拿掉；拿掉後沒有東西就用 PRH
    const safe = String(plate || '').toUpperCase().replace(/[^A-Z0-9-]/g, '').replace(/^-+|-+$/g, '');
    const e = String(ext || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
    return `${plateKey(safe) ? safe : 'PRH'}_${stamp.replace(/[^0-9_]/g, '')}_${index + 1}.${e}`;
  }

  /* 最簡單的 ZIP（不壓縮，照片本來就壓縮過）。entries = [{ name, blob }] */
  const CRC_T = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC_T[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  async function makeZip(entries, now = new Date()) {
    const enc = new TextEncoder(), parts = [], central = [];
    const d = now, time = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1), date = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    let offset = 0;
    for (const e of entries) {
      const data = new Uint8Array(await e.blob.arrayBuffer()), name = enc.encode(e.name), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(10, time, true); h.setUint16(12, date, true);
      h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
      parts.push(h, name, data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(12, time, true); ch.setUint16(14, date, true);
      ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, offset, true);
      central.push(ch, name);
      offset += 30 + name.length + data.length;
    }
    const size = central.reduce((a, x) => a + x.byteLength, 0), end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, size, true); end.setUint32(16, offset, true);
    return new Blob([...parts, ...central, end], { type: 'application/zip' });
  }

  const api = { photosExpiredAt, photoFilenameFor, crc32, makeZip };
  root.PRH = Object.assign(root.PRH || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
