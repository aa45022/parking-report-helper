/* 測試共用工具：小型測試框架，以及在 jsdom（在電腦上模擬瀏覽器的工具）裡啟動整個 App。
 * 只用假資料（王小明、A123456789）。 */
const fs = require('fs');
const path = require('path');

const PROTO = path.join(__dirname, '..', '..');

/* ---------- 小型測試框架 ---------- */
const results = [];
async function test(name, fn) {
  try { await fn(); results.push({ name, ok: true }); console.log(`  ✓ ${name}`); }
  catch (e) { results.push({ name, ok: false }); console.log(`  ✗ ${name}\n      ${(e && e.message) || e}`); }
}
function finish() {
  const failed = results.filter(r => !r.ok).length;
  console.log(failed ? `\n${failed} 項未通過（共 ${results.length} 項）` : `\n全部通過（共 ${results.length} 項）`);
  process.exitCode = failed ? 1 : 0;
}
function assert(cond, msg) { if (!cond) throw new Error(msg || '條件不成立'); }
function eq(actual, expected, msg) {
  const a = JSON.stringify(actual), b = JSON.stringify(expected);
  if (a !== b) throw new Error(`${msg || '值不同'}：得到 ${a}，應為 ${b}`);
}

/* 在 Node 裡載入 prototype/lib/ 的程式檔，取得它們合併後的函式 */
function loadLib(...names) {
  const out = {};
  for (const n of names) Object.assign(out, require(path.join(PROTO, 'lib', n)));
  return out;
}

/* ---------- 在 jsdom 裡啟動整個 App ---------- */
/* opts.seed：啟動前先放進手機儲存空間（localStorage）的資料，用來模擬舊版留下的資料 */
function bootApp(opts = {}) {
  const { JSDOM, VirtualConsole } = require('jsdom');
  const FDB = require('fake-indexeddb');
  const html = fs.readFileSync(path.join(PROTO, 'index.html'), 'utf8');
  const inline = html.match(/<script>\n([\s\S]*?)<\/script>/)[1];
  const libs = [...html.matchAll(/<script src="(lib\/[^"]+)"><\/script>/g)].map(m => m[1]);
  const markup = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style>[\s\S]*?<\/style>/, '');
  const errors = [];
  const vc = new VirtualConsole();
  vc.on('jsdomError', e => errors.push(String((e && e.message) || e)));
  const dom = new JSDOM(`<!doctype html><html><head><meta charset="utf-8"></head><body>${markup}</body></html>`, { runScripts: 'outside-only', virtualConsole: vc, url: 'https://example.test/' });
  const w = dom.window;
  // jsdom 沒有的瀏覽器功能，用 Node 內建的功能或假的替代
  w.indexedDB = opts.indexedDB || new FDB.IDBFactory(); w.IDBKeyRange = FDB.IDBKeyRange;  // 每次啟動一個全新的照片資料庫，可用 opts.indexedDB 共用
  Object.defineProperty(w, 'crypto', { value: require('crypto').webcrypto, configurable: true });
  w.TextEncoder = TextEncoder; w.TextDecoder = TextDecoder; w.structuredClone = structuredClone;
  w.Blob.prototype.arrayBuffer = function () { return new Promise(res => { const r = new w.FileReader(); r.onload = () => res(r.result); r.readAsArrayBuffer(this); }); };
  w.fetch = async p => ({ ok: true, json: async () => JSON.parse(fs.readFileSync(path.join(PROTO, p), 'utf8')), text: async () => fs.readFileSync(path.join(PROTO, p), 'utf8') });
  w.scrollTo = () => {};
  w.matchMedia = () => ({ matches: false, addEventListener() {} });
  w.createImageBitmap = async () => ({ width: 4032, height: 3024, close() {} });
  w.HTMLCanvasElement.prototype.getContext = () => ({ drawImage() {}, fillRect() {}, fillText() {}, measureText: t => ({ width: String(t).length * 10 }) });
  w.HTMLCanvasElement.prototype.toDataURL = () => 'data:image/jpeg;base64,AAAA';
  w.HTMLCanvasElement.prototype.toBlob = function (cb) { cb(new w.Blob(['jpegdata'], { type: 'image/jpeg' })); };
  w.eval(fs.readFileSync(require.resolve('exifreader/dist/exif-reader.js'), 'utf8'));
  const clip = { text: '' };
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async t => { clip.text = t; } } });
  w.addEventListener('error', e => errors.push('window error: ' + e.message));
  // opts.now：把「現在」固定在某個時間（毫秒），讓用固定照片日期的測試不會因為真實日期而超過 7 天期限
  if (opts.now != null) {
    const Real = w.Date, T = opts.now;
    class FixedDate extends Real { constructor(...a) { if (a.length) super(...a); else super(T); } static now() { return T; } }
    w.Date = FixedDate;
  }
  for (const [k, v] of Object.entries(opts.seed || {})) w.localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
  for (const l of libs) w.eval(fs.readFileSync(path.join(PROTO, l), 'utf8'));
  w.eval(inline + '\nwindow.__T = { S, go, PhotoDB, loadSample, render, runAi, writeLetter, persistProfile, lockNow, setPin, store, K };');
  const counts = { cam: 0, lib: 0 };
  w.document.querySelector('#cam-input').click = () => { counts.cam++; };
  w.document.querySelector('#lib-input').click = () => { counts.lib++; };

  const $ = s => w.document.querySelector(s);
  const $$ = s => [...w.document.querySelectorAll(s)];
  const text = () => $('#view').textContent.replace(/\s+/g, ' ');
  const btn = (label, sel = 'button') => { const b = $$(sel).find(x => x.textContent.trim().startsWith(label)); if (!b) throw new Error(`找不到按鈕「${label}」；畫面：${text().slice(0, 120)}`); return b; };
  const click = (label, sel) => btn(label, sel).click();
  const type = (sel, v) => { const n = $(sel); if (!n) throw new Error(`找不到欄位 ${sel}`); n.value = v; n.dispatchEvent(new w.Event('input', { bubbles: true })); n.dispatchEvent(new w.Event('change', { bubbles: true })); };
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const until = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await sleep(25); } throw new Error('等待逾時'); };
  const file = (name, as) => new w.File([fs.readFileSync(path.join(__dirname, '..', 'fixtures', name))], as || name, { type: 'image/jpeg' });
  const pick = async (sel, files) => {
    const i = $(sel);
    Object.defineProperty(i, 'files', { value: files, configurable: true });
    i.dispatchEvent(new w.Event('change'));
    await until(() => !w.__T.S.ui.busy);
    await sleep(30);
  };
  return { w, dom, errors, clip, counts, $, $$, text, btn, click, type, sleep, until, file, pick, S: () => w.__T.S };
}

module.exports = { test, finish, assert, eq, loadLib, bootApp, PROTO };
