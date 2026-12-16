/* 加密存取（prototype/lib/crypto.js）：PBKDF2-SHA256 60 萬次產生金鑰、AES-GCM 加密。只用假資料。 */
const fs = require('fs');
const path = require('path');
const { test, finish, assert, eq, loadLib, PROTO } = require('./helpers/harness');
const { ITERATIONS, deriveKey, sealProfileData, openProfile } = loadLib('crypto.js');
const FAKE = { name: '王小明', idNumber: 'A123456789', phone: '0912345678', email: 'wang@example.com', address: '臺北市信義區市府路1號' };

(async () => {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveKey('abc123', salt);
  const blob = await sealProfileData(FAKE, key, salt, true);

  await test('金鑰用 PBKDF2-SHA256 60 萬次產生', () => {
    eq(ITERATIONS, 600000);
    eq(blob.kdf, 'PBKDF2-SHA256-600000');
  });
  await test('App 的解密真的用 60 萬次：用另外獨立算出的 60 萬次金鑰加密，App 要解得開', async () => {
    const s2 = crypto.getRandomValues(new Uint8Array(16));
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode('abc123'), 'PBKDF2', false, ['deriveKey']);
    const ref = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: s2, iterations: 600000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
    eq((await openProfile(await sealProfileData(FAKE, ref, s2, true), 'abc123')).profile, FAKE);
  });
  await test('加密後的內容裡找不到任何個資明文', () => {
    const s = JSON.stringify(blob);
    for (const v of Object.values(FAKE)) assert(!s.includes(v), `密文裡出現 ${v}`);
    eq(blob.enc, 1); eq(blob.filled, true);
  });
  await test('對的密碼解得開，資料完全相同', async () => { eq((await openProfile(blob, 'abc123')).profile, FAKE); });
  await test('錯的密碼解不開', async () => {
    let failed = false;
    try { await openProfile(blob, 'wrong1'); } catch (e) { failed = true; }
    assert(failed, '錯的密碼竟然解開了');
  });
  await test('IV 不重複：連續 100 次加密，IV（每次加密用的一次性隨機數）全部不同，而且都是 12 位元組', async () => {
    const ivs = new Set();
    for (let i = 0; i < 100; i++) {
      const b = await sealProfileData(FAKE, key, salt, true);
      eq(Buffer.from(b.iv, 'base64').length, 12, 'IV 長度');
      ivs.add(b.iv);
    }
    eq(ivs.size, 100);
  });
  await test('加密程式不做任何網路連線', () => {
    const src = fs.readFileSync(path.join(PROTO, 'lib', 'crypto.js'), 'utf8');
    assert(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(src), '發現網路連線的程式');
  });
  finish();
})();
