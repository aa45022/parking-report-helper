/* 資料治理與縣市擴充（T40～T43）：例外路段、壓印副本、照片上限、資料過期與確認程度。只用假資料。 */
const fs = require('fs');
const path = require('path');
const { test, finish, assert, eq, bootApp, PROTO } = require('./helpers/harness');
const data = f => JSON.parse(fs.readFileSync(path.join(PROTO, 'data', f), 'utf8'));
const jurs = data('jurisdictions.json').jurisdictions, ch = data('channels.json').counties;
const D = s => Date.parse(s + 'T12:00:00+08:00');

/* 用範例案件到送出頁（範例不檢查照片張數）；county、town、road 可指定 */
async function submitPage(form, now = D('2026-12-16'), mutate) {
  const a = bootApp({ now });
  await a.until(() => /我看到違停/.test(a.text()) && a.S().data.channels);
  if (mutate) mutate(a.S());
  a.w.__T.loadSample();
  Object.assign(a.S().cur.form, form, { districtLabel: form.town });
  a.w.__T.render();
  return a;
}
/* 真的拍照的案件（有存進照片資料庫），縣市改成 county */
async function photoCase(county, town, n = 2) {
  const a = bootApp({ now: D('2026-10-18') });
  await a.until(() => /我看到違停/.test(a.text()) && a.S().data.channels);
  a.click('我看到違停', '.cta-btn');
  await a.pick('#cam-input', [a.file('gps.jpg', 'image.jpg')]);
  a.click('汽車', '.tile'); a.click('斑馬線', '.tile'); a.click('沒人', '.tile');
  a.click('下一步：拍照');
  for (let i = 1; i < n; i++) await a.pick('#lib-input', [a.file('stripped.jpg', `b${i}.jpg`)]);
  Object.assign(a.S().cur.form, { county, town, districtLabel: town, road: '中山路', plate: 'ABC-1234' });
  a.click('下一步', '.actionbar button.dark'); a.click('下一步：送出');
  return a;
}

(async () => {
  await test('例外路段：大園 5 條路歸航空警察局、龍潭 6 條路歸保二總隊，每筆有來源、日期、確認程度', () => {
    const ex = jurs['桃園市'].jurisdiction_exceptions;
    eq(ex.map(x => [x.town, x.roads.length]), [['大園區', 5], ['龍潭區', 6]]);
    for (const x of ex) { assert(x.source && x.checked === '2026-12-16'); eq(x.confidence, '來源整理、未實機確認'); }
  });
  await test('縣市資料：22 縣市都有照片上限與「是否要求畫面上的時間」；官方明文要求的只有雲林、金門', () => {
    for (const [k, c] of Object.entries(ch)) assert(c.upload && c.burned_time && c.burned_time.confidence, k);
    eq(Object.keys(ch).filter(k => ch[k].burned_time.required), ['雲林縣', '金門縣']);
    eq([ch['臺北市'].upload.max_files, ch['臺北市'].upload.max_total_mb, ch['雲林縣'].upload.max_file_mb], [5, 80, 20]);
  });
  await test('桃園大園區航站南路：提示「這條路歸航空警察局管」', async () => {
    const a = await submitPage({ county: '桃園市', town: '大園區', road: '航站南路' });
    assert(a.text().includes('這條路歸「內政部警政署航空警察局」管'), a.text().slice(0, 300));
    a.click('下一步：送出');
    assert(a.text().includes('這條路歸「內政部警政署航空警察局」管'), '送出頁也要提示');
  });
  await test('臺北中正區：提示要自己選一區或二區，只提示、不自動判定', async () => {
    const a = await submitPage({ county: '臺北市', town: '中正區', road: '重慶南路一段' });
    assert(a.text().includes('中正區要自己選「一區」或「二區」') && a.text().includes('不自動判定'));
    eq(a.S().cur.form.districtLabel, '中正區', '不自動改成一區或二區');
  });
  await test('壓印副本：雲林（官方要求）產生副本，副本和原檔都在照片資料庫；刪除案件後兩張都不見', async () => {
    const a = await photoCase('雲林縣', '斗六市');
    assert(!!a.$('#stamp-card'), '應出現壓印副本卡');
    a.click('產生壓印副本');
    await a.until(() => a.S().cur.photos.some(p => p.stampId));
    const keys = await a.w.__T.PhotoDB.keys();
    assert(keys.some(k => k.endsWith('-t')) && keys.length >= 3, String(keys));
    a.click('我已經送出了');
    a.$$('.tabbar button')[2].click(); await a.sleep(20);
    a.click('刪除', '.list button'); a.click('確定刪除？', '.list button');
    await a.until(() => a.S().cases.length === 0);
    eq((await a.w.__T.PhotoDB.keys()).length, 0, '原檔與副本都刪除');
  });
  await test('臺北（不要求畫面時間）：沒有壓印副本卡', async () => {
    const a = await photoCase('臺北市', '信義區');
    assert(!a.$('#stamp-card'));
  });
  await test('照片上限：雲林最多 2 張，3 張時說明；單張超過 20 MB 說「第 1 張…超過單張上限」', async () => {
    const a = await photoCase('雲林縣', '斗六市', 3);
    assert(a.$('#upload-issues').textContent.includes('最多只能上傳 2 張'), a.text().slice(0, 200));
    a.S().cur.photos[0].size = 25 * 1048576; a.w.__T.render();
    assert(a.$('#upload-issues').textContent.includes('第 1 張（全景）有 25 MB，超過單張上限 20 MB'));
  });
  await test('資料過期：上次查證 100 天前 → 提示以官方網站為準；80 天前 → 不提示', async () => {
    const old = await submitPage({ county: '臺北市', town: '信義區', road: '市府路' }, D('2027-03-26'));
    old.click('下一步：送出');
    assert(old.$('#data-status').textContent.includes('這份資料可能過期，請以官方網站為準'));
    const ok = await submitPage({ county: '臺北市', town: '信義區', road: '市府路' }, D('2027-03-06'));
    ok.click('下一步：送出');
    assert(!ok.$('#data-status').textContent.includes('可能過期'));
  });
  await test('確認程度：官方網站親自確認／第三方來源／推論', async () => {
    const t = await submitPage({ county: '臺北市', town: '信義區', road: '市府路' });
    t.click('下一步：送出'); eq(t.$('#ds-level').textContent, '第三方來源');
    const o = await submitPage({ county: '臺北市', town: '信義區', road: '市府路' }, D('2026-12-16'), S => { S.data.jur.jurisdictions['臺北市'].site_test.date = '2026-12-20'; });
    o.click('下一步：送出'); eq(o.$('#ds-level').textContent, '官方網站親自確認');
    const g = await submitPage({ county: '臺東縣', town: '臺東市', road: '中華路' }, D('2026-12-16'), S => { delete S.data.channels.counties['臺東縣']; delete S.data.jur.jurisdictions['臺東縣']; });
    g.click('下一步：送出'); eq(g.$('#ds-level').textContent, '推論');
  });
  await test('隱私說明頁寫明原檔含拍攝時間與位置、由你自己上傳；壓印副本只存在 App', async () => {
    const a = await submitPage({ county: '臺北市', town: '信義區', road: '市府路' });
    a.$$('.tabbar button')[3].click();
    a.$$('.menu button').find(x => x.textContent.includes('隱私說明')).click();
    assert(a.text().includes('原檔含拍攝時間與位置，由你自己上傳到官方網站') && a.text().includes('壓印副本'));
    eq(a.errors, []);
  });
  await test('可讀性紀錄（T49、T50）：三種外觀各一列，每列都通過', () => {
    const rec = JSON.parse(fs.readFileSync(path.join(PROTO, '..', 'docs', 'a11y-audit.json'), 'utf8'));
    eq(rec.rows.map(r => r.name), ['路標', '夜巡', '小綠人']);
    for (const r of rec.rows) {
      assert(r.pass, `${r.name} 未通過`);
      assert(r.textMin >= 4.5 && r.uiMin >= 3 && r.minW >= 44 && r.minH >= 44, `${r.name} 數值未達標`);
      eq([r.colorOnly.length, r.unlabeled.length, r.noName.length, r.zoomPages.length], [0, 0, 0, 0], r.name);
    }
  });
  /* ---------- M8 公開前準備（T55～T57）：文件內容檢查 ---------- */
  const DOCS = path.join(PROTO, '..', 'docs');
  const doc = f => fs.readFileSync(path.join(DOCS, f), 'utf8');
  /* 表格裡以數字編號開頭的列，拆成各欄 */
  const rows = md => md.split('\n').filter(l => /^\| \d+ \|/.test(l)).map(l => l.slice(1, -1).split('|').map(x => x.trim()));
  await test('五份清單（不做、假設、未解問題、風險、名詞表）各至少 5 條，每條都有理由', () => {
    for (const f of ['NOT-DOING.md', 'ASSUMPTIONS.md', 'OPEN-QUESTIONS.md', 'RISKS.md', 'GLOSSARY.md']) {
      const r = rows(doc('lists/' + f));
      assert(r.length >= 5, `${f} 只有 ${r.length} 條`);
      for (const cells of r) assert(cells.length >= 3 && cells[1] && cells[2], `${f} 第 ${cells[0]} 條缺理由`);
    }
  });
  await test('公開前檢查清單：5 類各有項目，每項寫通過或未通過與證據位置', () => {
    const md = doc('PUBLIC-READINESS.md');
    for (let k = 1; k <= 5; k++) {
      const items = md.split('\n').filter(l => new RegExp(`^\\| ${k}-\\d `).test(l));
      assert(items.length >= 2, `第 ${k} 類項目太少`);
      for (const l of items) { const c = l.slice(1, -1).split('|').map(x => x.trim()); assert(/^(通過|未通過)/.test(c[1]) && c[2], `缺結果或證據：${c[0]}`); }
    }
    assert(doc('THIRD-PARTY-NOTICES.md').includes('Copyright (c) 2026 iroowu'), 'iroowu 的 MIT 授權全文要跟著程式庫');
  });
  await test('分享說明：條件是成案率 ≥ 80% 且至少 10 件，並寫明每人自己的帳號、資料各在自己手機', () => {
    const md = doc('SHARING.md');
    assert(md.includes('≥ 80%') && md.includes('≥ 10 件'), '分享條件');
    assert(md.includes('自己的 Claude 帳號') && md.includes('資料各自在自己手機'), '分享限制');
    assert(!md.includes('A123456789') || md.includes('假'), '說明裡不放個資');
  });
  finish();
  process.exit(process.exitCode || 0);
})();
