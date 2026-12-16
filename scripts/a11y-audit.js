/* 三種外觀的可讀性量測（T49、T50）：只在開發電腦上跑，不屬於 App。
 * 用法：node scripts/a11y-audit.js            → 量測並寫出 docs/A11Y-AUDIT.md 與 docs/a11y-audit.json
 *       node scripts/a11y-audit.js --self-check → 故意把「夜巡」的文字改淡，確認量測會標「未通過」（不寫檔）
 * 需要 Playwright（開發環境已安裝；Apache-2.0）。只載入範例案件與假資料。 */
const http = require('http');
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) { ({ chromium } = require('/opt/node-tools/node_modules/playwright')); }

const ROOT = path.join(__dirname, '..'), PROTO = path.join(ROOT, 'prototype');
const SELF = process.argv.includes('--self-check');
const SKINS = [['road', '路標'], ['night', '夜巡'], ['green', '小綠人']];
const PASS = { text: 4.5, ui: 3, size: 44 };

function serve() {
  const html = fs.readFileSync(path.join(PROTO, 'index.html'), 'utf8');
  const wrapped = '<!doctype html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}</style></head><body>' + html + '</body></html>';
  const types = { '.js': 'text/javascript', '.json': 'application/json', '.geojson': 'application/json' };
  const server = http.createServer((req, res) => {
    const u = decodeURIComponent(req.url.split('?')[0]);
    if (u === '/' || u === '/app.html') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); return res.end(wrapped); }
    const f = path.join(PROTO, u);
    if (!f.startsWith(PROTO) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r(server)));
}

/* 在頁面裡量測（瀏覽器端程式） */
function measure() {
  const parse = c => { const m = /rgba?\(([^)]+)\)/.exec(c || ''); if (!m) return null; const p = m[1].split(',').map(parseFloat); return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 }; };
  const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mix = (top, base) => ({ r: top.r * top.a + base.r * (1 - top.a), g: top.g * top.a + base.g * (1 - top.a), b: top.b * top.a + base.b * (1 - top.a) });
  const bgOf = el => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a >= 1) break; } }
    let base = { r: 255, g: 255, b: 255 };
    for (let i = layers.length - 1; i >= 0; i--) base = mix(layers[i], base);
    return base;
  };
  const visible = el => { const r = el.getBoundingClientRect(), st = getComputedStyle(el); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none' && Number(st.opacity) > 0.05 && !el.closest('[aria-hidden="true"]') && !el.closest('[hidden]') && !(el.closest('details:not([open])') && !el.closest('summary')); };
  const desc = el => (el.id ? '#' + el.id : el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).join('.') : '')) + ` 「${(el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 14)}」`;
  const out = { textMin: 99, textBad: [], uiMin: 99, uiBad: [], minW: 999, minH: 999, small: [], colorOnly: [], unlabeled: [], noName: [] };
  // ① 文字對比（大字 3:1，其他 4.5:1；停用的按鈕不算）
  for (const el of document.querySelectorAll('#view *, header *, nav *')) {
    if (!visible(el) || el.closest('button:disabled')) continue;
    const own = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
    if (!own) continue;
    const st = getComputedStyle(el), fg = parse(st.color); if (!fg) continue;
    const bg = bgOf(el), r = ratio(mix(fg, bg), bg), size = parseFloat(st.fontSize), bold = Number(st.fontWeight) >= 700;
    const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
    if (need === 4.5) out.textMin = Math.min(out.textMin, r);
    if (r < need) out.textBad.push(`${desc(el)} ${r.toFixed(2)}`);
  }
  // ① 邊框與圖示對比（輸入框邊框、有邊框的按鈕、圖示 ≥ 3:1）
  for (const el of document.querySelectorAll('#view input, #view select, #view textarea, #view .btn, #view svg, header svg, nav svg')) {
    if (!visible(el) || el.closest('button:disabled') || el.type === 'hidden' || el.type === 'file') continue;
    const st = getComputedStyle(el), bg = bgOf(el.parentElement || el);
    let c = null;
    if (el.tagName.toLowerCase() === 'svg') c = parse(st.color);
    else if (parseFloat(st.borderTopWidth) > 0 && st.borderTopStyle !== 'none') {
      const own = parse(st.backgroundColor);
      if (own && own.a >= 1 && ratio(own, bg) >= 3) continue;  // 有實心底色、和背景分得清楚的按鈕，看外框之外的整塊
      c = parse(st.borderTopColor);
    }
    if (!c || c.a === 0) continue;
    const r = ratio(mix(c, bg), bg);
    out.uiMin = Math.min(out.uiMin, r);
    if (r < 3) out.uiBad.push(`${desc(el)} ${r.toFixed(2)}`);
  }
  // ② 可按元件的大小（勾選框算外面那一整行 label）
  const tappable = [...document.querySelectorAll('#view button, #view a[href], #view select, #view input:not([type=hidden]):not([type=file]):not([type=checkbox]), #view textarea, #view summary, #view label.check, nav button, header button')].filter(el => visible(el));
  for (const el of tappable) {
    const r = el.getBoundingClientRect();
    out.minW = Math.min(out.minW, Math.round(r.width)); out.minH = Math.min(out.minH, Math.round(r.height));
    if (r.width < 44 - 0.5 || r.height < 44 - 0.5) out.small.push(`${desc(el)} ${Math.round(r.width)}×${Math.round(r.height)}`);
  }
  // ③ 只靠顏色表示狀態：狀態標籤沒有文字、圖示，也沒有形狀差異
  const state = [...document.querySelectorAll('#view .pill, #view .chip[aria-pressed="true"], #view .segs button, #view .setup .dot.on, nav button[aria-selected="true"]')].filter(visible);
  const segs = [...document.querySelectorAll('#view .segs button')];
  const pending = segs.find(b => !b.classList.contains('now') && !b.classList.contains('done'));
  for (const el of state) {
    const hasText = (el.innerText || '').trim().length > 0, hasIcon = !!el.querySelector('svg');
    if (el.matches('.segs button')) {
      if (!pending || el === pending) continue;
      const a = getComputedStyle(el, '::before'), b = getComputedStyle(pending, '::before');
      if (a.height !== b.height || a.borderTopStyle !== b.borderTopStyle || a.outlineStyle !== b.outlineStyle) continue;
      out.colorOnly.push(desc(el)); continue;
    }
    if (el.matches('nav button')) { const u = getComputedStyle(el, '::after'); if (hasText && (u.content !== 'none' || parseFloat(getComputedStyle(el).borderBottomWidth) > 0 || el.querySelector('svg'))) continue; }
    if (!hasText && !hasIcon) out.colorOnly.push(desc(el));
  }
  // ④ 沒有看得見標籤的輸入框
  for (const el of document.querySelectorAll('#view input:not([type=hidden]):not([type=file]):not([type=checkbox]), #view select, #view textarea')) {
    if (!visible(el)) continue;
    const lab = (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el.closest('label');
    if (!lab || !visible(lab) || !(lab.innerText || '').trim()) out.unlabeled.push(desc(el));
  }
  // ⑤ 缺螢幕閱讀器名稱
  for (const el of tappable.concat([...document.querySelectorAll('#view input[type=checkbox]')])) {
    const name = (el.getAttribute('aria-label') || '').trim() || (el.innerText || '').trim() || (el.getAttribute('title') || '').trim() || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`) ? 'label' : '') || (el.closest('label') ? 'label' : '') || (el.querySelector('img[alt]:not([alt=""])') ? 'img' : '') || (el.value && el.tagName === 'INPUT' && el.type === 'button' ? el.value : '');
    if (!name) out.noName.push(desc(el));
  }
  out.hscroll = document.documentElement.scrollWidth > window.innerWidth + 1;
  return out;
}

const PAGES = [
  ['首頁', async p => {}],
  ['檢舉單（範例）', async p => { await p.click('text=先看範例怎麼用'); }],
  ['送出（範例）', async p => { await p.click('text=先看範例怎麼用'); await p.click('button:has-text("下一步：送出")'); }],
  ['紀錄', async p => { await p.click('nav button[data-view="records"]'); }],
  ['記錄結果', async p => { await p.click('nav button[data-view="records"]'); await p.click('button:has-text("記錄結果")'); }],
  ['我的', async p => { await p.click('nav button[data-view="me"]'); }],
  ['個人資料', async p => { await p.click('nav button[data-view="me"]'); await p.click('.menu button:has-text("個人資料")'); }],
  ['隱私說明與保護', async p => { await p.click('nav button[data-view="me"]'); await p.click('.menu button:has-text("隱私說明與保護")'); }],
  ['自動填表設定', async p => { await p.click('nav button[data-view="me"]'); await p.click('.menu button:has-text("自動填表設定")'); }],
  ['法規小幫手', async p => { await p.click('nav button[data-view="me"]'); await p.click('.menu button:has-text("法規小幫手")'); }],
  ['回報表單不一樣', async p => { await p.click('nav button[data-view="me"]'); await p.click('.menu button:has-text("回報表單不一樣")'); }],
  ['名詞表', async p => { await p.click('nav button[data-view="me"]'); await p.click('.menu button:has-text("名詞表")'); await p.waitForSelector('.gl-term'); }],
  ['備份與清除', async p => { await p.click('nav button[data-view="me"]'); await p.click('.menu button:has-text("備份與清除")'); }],
];
const SEED_CASES = [{ id: 'c1', status: 'submitted', result: 'cited', resultTaps: 3, createdAt: '2026-12-10T02:00:00Z', answers: { vehicle: 'car', place: 'crosswalk', driver: 'absent' }, form: { date: '2026-12-10', time: '10:00', county: '臺北市', town: '信義區', road: '市府路', plate: 'AAA-0001' }, submission: { submittedAt: '2026-12-10T04:00:00Z', caseNumber: '', queryPassword: '' }, photos: [] },
  { id: 'c2', status: 'submitted', result: '', createdAt: '2026-12-15T02:00:00Z', answers: { vehicle: 'car', place: 'sidewalk', driver: 'absent' }, form: { date: '2026-12-15', time: '09:00', county: '臺北市', town: '大安區', road: '忠孝東路四段', plate: 'AAA-0002' }, submission: { submittedAt: '2026-12-15T03:00:00Z', caseNumber: '', queryPassword: '' }, photos: [] }];

(async () => {
  const server = await serve(), base = `http://127.0.0.1:${server.address().port}/app.html`;
  let b;
  try { b = await chromium.launch({ executablePath: fs.existsSync('/opt/pw-browsers/chromium-1243/chrome-linux64/chrome') ? '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome' : undefined }); }
  catch (e) { console.log('無頭瀏覽器開不起來：' + e.message + '\n請改用靜態量測（見 docs/A11Y-AUDIT.md 的說明）。'); process.exit(2); }
  const rows = [];
  for (const [skin, name] of SKINS) {
    const agg = { textMin: 99, uiMin: 99, minW: 999, minH: 999, textBad: [], uiBad: [], small: [], colorOnly: [], unlabeled: [], noName: [], zoomPages: [] };
    for (const [pname, go] of PAGES) {
      for (const zoom of [false, true]) {
        const ctx = await b.newContext({ viewport: zoom ? { width: 195, height: 422 } : { width: 390, height: 844 } });
        const p = await ctx.newPage();
        await p.addInitScript(([s, cs, self]) => {
          localStorage.setItem('prh.settings.v1', JSON.stringify({ skin: s, autofillReady: true, autofillVer: 99, backupMonth: '2099-01' }));
          localStorage.setItem('prh.cases.v1', JSON.stringify(cs));
          if (self && s === 'night') document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = ':root[data-skin="night"] body, :root[data-skin="night"] #view * { color: #3a3a3a !important; }'; document.head.appendChild(st); });
        }, [skin, SEED_CASES, SELF]);
        await p.goto(base); await p.waitForSelector('.cta-btn'); await p.waitForTimeout(300);
        try { await go(p); } catch (e) { agg.textBad.push(`（${pname}：無法開啟 ${e.message.slice(0, 40)}）`); }
        await p.waitForTimeout(250);
        const r = await p.evaluate(measure);
        if (zoom) { if (r.hscroll) agg.zoomPages.push(pname); }
        else {
          agg.textMin = Math.min(agg.textMin, r.textMin); agg.uiMin = Math.min(agg.uiMin, r.uiMin); agg.minW = Math.min(agg.minW, r.minW); agg.minH = Math.min(agg.minH, r.minH);
          for (const k of ['textBad', 'uiBad', 'small', 'colorOnly', 'unlabeled', 'noName']) agg[k].push(...r[k].map(x => `${pname}：${x}`));
        }
        await ctx.close();
      }
    }
    const uniq = a => [...new Set(a)];
    for (const k of ['textBad', 'uiBad', 'small', 'colorOnly', 'unlabeled', 'noName']) agg[k] = uniq(agg[k]);
    const ok = agg.textBad.length === 0 && agg.uiBad.length === 0 && agg.minW >= PASS.size && agg.minH >= PASS.size && !agg.colorOnly.length && !agg.unlabeled.length && !agg.noName.length && !agg.zoomPages.length;
    rows.push({ skin, name, ...agg, pass: ok });
  }
  await b.close(); server.close();
  const f2 = n => n >= 99 ? '—' : n.toFixed(2);
  const table = ['| 外觀 | 文字對比最低值（≥ 4.5） | 邊框與圖示對比最低值（≥ 3） | 最小按鈕寬×高（≥ 44×44） | 只靠顏色的元件數（0） | 沒有標籤的輸入框數（0） | 缺名稱元件數（0） | 200% 放大要左右捲動的頁數（0） | 結果 | 實機目視日期 |', '|---|---|---|---|---|---|---|---|---|---|',
    ...rows.map(r => `| ${r.name} | ${f2(r.textMin)}${r.textBad.length ? `（${r.textBad.length} 處未達）` : ''} | ${f2(r.uiMin)}${r.uiBad.length ? `（${r.uiBad.length} 處未達）` : ''} | ${r.minW}×${r.minH} | ${r.colorOnly.length} | ${r.unlabeled.length} | ${r.noName.length} | ${r.zoomPages.length} | ${r.pass ? '通過' : '未通過'} | （T64 填） |`)].join('\n');
  console.log(table);
  for (const r of rows) for (const k of ['textBad', 'uiBad', 'small', 'colorOnly', 'unlabeled', 'noName', 'zoomPages']) if (r[k].length) console.log(`  ${r.name} ${k}：`, r[k].slice(0, 6).join('；'));
  if (SELF) {
    const night = rows.find(r => r.skin === 'night');
    if (night.pass || night.textMin >= 4.5) { console.log('自我檢查失敗：把夜巡的文字改淡後，量測沒有標「未通過」'); process.exit(1); }
    console.log('自我檢查通過：故意把夜巡的文字改淡，量測標「未通過」（文字對比最低值 ' + night.textMin.toFixed(2) + '）');
    return;
  }
  fs.writeFileSync(path.join(ROOT, 'docs', 'a11y-audit.json'), JSON.stringify({ measured: new Date().toISOString().slice(0, 10), viewport: '390×844（200% 放大用 195×422）', pages: PAGES.map(x => x[0]), rows }, null, 2) + '\n');
  const md = `# 三種外觀可讀性量測紀錄（T49、T50）

- 量測方式：\`node scripts/a11y-audit.js\`（開發電腦上用無頭瀏覽器，iPhone 寬度 390×844；只載入範例案件與假資料，不屬於 App）。
- 量測頁面：${PAGES.map(x => x[0]).join('、')}。
- 門檻：一般文字 ≥ 4.5:1（大字 ≥ 3:1）、按鈕與輸入框邊框及圖示 ≥ 3:1、可按元件 ≥ 44×44、只靠顏色的狀態 0、沒有看得見標籤的輸入框 0、缺螢幕閱讀器名稱 0、文字放大 200%（等於 195 寬）不需要左右捲動。
- 自我檢查：\`node scripts/a11y-audit.js --self-check\` 會故意把「夜巡」的文字改淡，量測必須標「未通過」。
- 「實機目視日期」由每週實測 W10 回報後填（T64）。

${table}

## 為了通過做過的調整（v0.9.0）

- 新增「較深的線條色」變數 \`--line-strong\`（路標 #7B8796、夜巡 #6E7A86、小綠人 #6F887E），只用在按鈕、輸入框、選單的邊框，背景與主色系不變。
- 小綠人：主色與強調文字改 #127A49、說明文字改 #4E625B、成功色改 #0F6E44（原本對比不到 4.5）。
- 小按鈕、標籤按鈕、編輯按鈕最小 44×44；進度條每段加上形狀差別（未做虛線框、已做實心、目前這段較高），不只靠顏色；已選的標籤前面加「✓」。
- 逐欄複製按鈕、問答輸入框、書籤程式碼、備份文字貼上框都補上螢幕閱讀器念得出的名稱或看得見的標籤。
- 手機寬度小於 320（等於放大 200%）時，首頁大按鈕縮小圖示與字級、表格改單欄，不需左右捲動。
- 收起來（沒有打開）的「看程式碼」區塊不算在畫面上，打開後才量。

## 錯誤訊息（T50）

錯誤訊息都要說出「哪一欄」和「怎麼改」，由 \`npm test\` 的「錯誤訊息說出是哪一欄、怎麼改」檢查：

| 輸入 | 顯示的訊息 |
|---|---|
| 身分證字號只打 A12345 | 身分證字號格式不對：要 1 個英文字母加 9 個數字（例如 A123456789），請檢查有沒有多打、少打或打到空白 |
| 身分證字號 A123456788（最後一碼錯） | 身分證字號的最後一碼（檢核碼）對不起來：請對照身分證逐字再核對，常見是 0 和 O、1 和 I 打錯 |
| 車牌 AIO-1234 | 車牌號碼格式少見：請放大車牌照片逐字核對（例如 ABC-1234；新式車牌沒有 I 和 O） |
| 手機 091234 | 手機號碼格式不對：要 09 開頭、共 10 個數字（例如 0912345678），請檢查有沒有少打 |

## 要在 iPhone 上自己看的部分（W10，沒做也不擋版本）

1. 設定 → 輔助使用 → 旁白（VoiceOver）打開，逐頁滑過去，每個按鈕都要念出意思（不是只念「按鈕」）。
2. 設定 → 輔助使用 → 顯示與文字大小 → 較大的文字，拉到最大，逐頁看有沒有字被切掉、要左右滑。
3. 三種外觀各走一次範例案件，回報哪個外觀、哪一頁看不清楚。回報後由 T64 填上表的「實機目視日期」。
`;
  fs.writeFileSync(path.join(ROOT, 'docs', 'A11Y-AUDIT.md'), md);
  process.exit(rows.every(r => r.pass) ? 0 : 1);
})();
