/* 個人資料加密存取：隱私密碼經 PBKDF2-SHA256（60 萬次）產生金鑰，再用 AES-GCM 加密。
 * 密碼和金鑰都不會儲存；存起來的只有加密後的內容。這個檔案不做任何網路連線。 */
(function (root) {
  'use strict';
  const ITERATIONS = 600000;
  const subtle = () => root.crypto.subtle;
  const b64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)));
  const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  async function deriveKey(pin, salt) {
    const base = await subtle().importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveKey']);
    return subtle().deriveKey({ name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  /* 加密個人資料；filled 由 App 判斷「資料是否填完整」後傳進來，存在外層方便上鎖時也知道 */
  async function sealProfileData(profile, key, salt, filled) {
    const iv = root.crypto.getRandomValues(new Uint8Array(12));
    const data = await subtle().encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(profile)));
    return { enc: 1, kdf: 'PBKDF2-SHA256-600000', salt: b64(salt), iv: b64(iv), data: b64(data), filled };
  }
  /* 用密碼解開；密碼錯誤時會丟出錯誤 */
  async function openProfile(blob, pin) {
    const salt = unb64(blob.salt), key = await deriveKey(pin, salt);
    const plain = await subtle().decrypt({ name: 'AES-GCM', iv: unb64(blob.iv) }, key, unb64(blob.data));
    return { profile: JSON.parse(new TextDecoder().decode(plain)), key, salt };
  }

  const api = { ITERATIONS, b64, unb64, deriveKey, sealProfileData, openProfile };
  root.PRH = Object.assign(root.PRH || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
