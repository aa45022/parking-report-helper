/* 名詞表與白話檢查（T51）：data/glossary.json 至少 15 個詞、每個附來源與查證日期；畫面上的術語在名詞表找得到。只用假資料。 */
const fs = require('fs');
const path = require('path');
const { test, finish, assert, eq, bootApp, PROTO } = require('./helpers/harness');
const G = JSON.parse(fs.readFileSync(path.join(PROTO, 'data', 'glossary.json'), 'utf8'));
const D = s => Date.parse(s + 'T12:00:00+08:00');
const names = t => [t.term, ...(t.aka || [])];
const inGlossary = w => G.terms.some(t => names(t).some(n => n === w || n.includes(w) || w.includes(n)));

/* 畫面上會出現、使用者可能看不懂的術語（候選清單）；測試會先確認真的出現在畫面上，再查名詞表 */
const SCREEN_TERMS = ['臨時停車', '行人穿越道', '騎樓', '7 天', '6 分鐘', '隱私密碼', '上鎖', '加密', 'AES-GCM', 'PBKDF2', 'IV', '判讀', '自動填表', '書籤', '捷徑', '壓印副本', '逐欄複製', '補填欄位', '驗證碼', '認證信', '成案率', '7 天內送出率', '達標', '月報', 'CSV', '確認程度', '舉發', '勸導'];

(async () => {
  await test('名詞表至少 15 個詞，每個詞有白話解釋、分類、來源與查證日期', () => {
    assert(G.terms.length >= 15, `只有 ${G.terms.length} 個`);
    const seen = new Set();
    for (const t of G.terms) {
      assert(t.term && !seen.has(t.term), `重複或空白：${t.term}`); seen.add(t.term);
      assert(t.plain && t.plain.length >= 10, `${t.term} 沒有白話解釋`);
      assert(G.groups.includes(t.group), `${t.term} 的分類不在清單裡`);
      assert(t.source && t.source.name, `${t.term} 沒有來源`);
      assert(/^\d{4}-\d{2}-\d{2}$/.test(t.verified), `${t.term} 沒有查證日期`);
      if (t.group === '法規') assert(/^https:\/\/law\.moj\.gov\.tw\//.test(t.source.url || ''), `${t.term} 是法規名詞，要附全國法規資料庫網址`);
    }
  });
  await test('名詞表不含個人資料（只用假資料規則）', () => {
    const raw = JSON.stringify(G);
    assert(!/[A-Z][12]\d{8}/.test(raw), '不該有身分證格式');
    assert(!/09\d{8}/.test(raw), '不該有手機號碼');
  });

  const a = bootApp({ now: D('2026-12-16') });
  await a.until(() => /我看到違停/.test(a.text()) && a.S().data.glossary && a.S().data.channels);
  const screens = [];
  const grab = () => screens.push(a.text());
  grab();
  a.click('我的', '.tabbar button'); await a.sleep(20); grab();
  for (const item of ['隱私說明', '自動填表設定', '拍照教學', '照片存放']) {
    a.click('我的', '.tabbar button'); await a.sleep(10);
    a.$$('.menu button').find(x => x.textContent.includes(item)).click(); await a.sleep(20); grab();
  }
  a.w.__T.loadSample(); a.w.__T.render(); await a.sleep(20); grab();
  a.click('下一步：送出'); await a.sleep(20); grab();
  const screenText = screens.join('\n');

  await test('畫面上出現的術語至少 5 個，而且每一個都在名詞表找得到', () => {
    const shown = SCREEN_TERMS.filter(w => screenText.includes(w));
    assert(shown.length >= 5, `畫面上只找到 ${shown.length} 個：${shown.join('、')}`);
    const missing = shown.filter(w => !inGlossary(w));
    eq(missing, [], '名詞表缺這些詞');
  });
  await test('隨機挑 5 個畫面術語查名詞表（固定亂數，每次結果一樣）', () => {
    const shown = SCREEN_TERMS.filter(w => screenText.includes(w));
    let seed = 20261216; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    const pool = [...shown], five = [];
    while (five.length < 5 && pool.length) five.push(pool.splice(Math.floor(rnd() * pool.length), 1)[0]);
    eq(five.length, 5);
    for (const w of five) assert(inGlossary(w), `名詞表找不到「${w}」`);
  });

  await test('「我的 → 名詞表」頁：列出全部名詞，可以搜尋，找不到時有說明', async () => {
    a.click('我的', '.tabbar button'); await a.sleep(10);
    a.$$('.menu button').find(x => x.textContent.includes('名詞表')).click(); await a.sleep(20);
    eq(a.$$('.gl-term').length, G.terms.length);
    assert(a.$('label[for="gl-q"]'), '搜尋框要有看得見的標籤');
    a.type('#gl-q', '臨時'); await a.sleep(10);
    assert(a.$$('.gl-term').some(x => x.dataset.term === '臨時停車'), '搜「臨時」要找到臨時停車');
    assert(a.$$('.gl-term').length < G.terms.length, '搜尋要篩選');
    a.type('#gl-q', '斑馬線'); await a.sleep(10);
    assert(a.$$('.gl-term').some(x => x.dataset.term === '行人穿越道'), '用別名「斑馬線」也要找得到');
    a.type('#gl-q', '不存在的字詞'); await a.sleep(10);
    assert(a.text().includes('名詞表裡沒有這個字'));
    eq(a.errors, []);
  });
  await test('法規名詞的條文網址用「複製」給你，App 不會自己連過去', async () => {
    a.type('#gl-q', ''); await a.sleep(10);
    eq(a.$$('#gl-list a[href]').length, 0, '名詞表不放外部連結');
    const b = a.$$('#gl-list button').find(x => x.textContent.includes('複製條文網址'));
    b.click(); await a.until(() => a.clip.text.startsWith('https://law.moj.gov.tw/'));
  });
  await test('成案率旁的「是什麼意思？」直接帶到名詞表並找好這個詞', async () => {
    a.click('我的', '.tabbar button'); await a.sleep(10);
    a.click('「成案率」是什麼意思？'); await a.sleep(20);
    eq(a.$('#gl-q').value, '成案率');
    assert(a.$$('.gl-term').some(x => x.dataset.term === '成案率'));
    a.click('我的', '.tabbar button'); await a.sleep(10);
    a.$$('.menu button').find(x => x.textContent.includes('名詞表')).click(); await a.sleep(20);
    eq(a.$('#gl-q').value, '', '從選單進來時清空搜尋');
  });
  finish();
  process.exit(process.exitCode || 0);
})();
