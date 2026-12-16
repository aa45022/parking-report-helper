/* 全部縣市試用（2026-12-16，使用者要求「全部縣市一次做」）：18 個網頁表單縣市的試用規格。只用假資料。 */
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { JSDOM } = require('jsdom');
const { test, finish, assert, eq, bootApp, PROTO } = require('./helpers/harness');
const data = f => JSON.parse(fs.readFileSync(path.join(PROTO, 'data', f), 'utf8'));
const trial = data('counties-trial.json').jurisdictions, main = data('jurisdictions.json').jurisdictions, ch = data('channels.json').counties;
const fill = data('autofill.json');
const ALL = ['臺北市', '新北市', '基隆市', '桃園市', '新竹市', '新竹縣', '宜蘭縣', '苗栗縣', '臺中市', '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '臺南市', '高雄市', '屏東縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣'];
const RULES = ['sidewalk_parking', 'crosswalk_parking', 'sidewalk_temp_stop', 'crosswalk_temp_stop'];
const autofillSrc = fs.readFileSync(path.join(PROTO, 'autofill.js'), 'utf8');

(async () => {
  await test('22 縣市每一個都有管道：網頁表單（臺北、桃園＋18 個試用）或 Email（金門、連江）', () => {
    eq(Object.keys(trial).length, 18);
    for (const k of ALL) assert(main[k] || trial[k] || (ch[k] && ch[k].email_channel), `${k} 沒有任何管道`);
    for (const k of Object.keys(trial)) assert(!main[k], `${k} 同時在兩個檔案`);
  });
  await test('資料檔和產生腳本的結果一致（不可以手改 counties-trial.json）', () => {
    const r = spawnSync(process.execPath, [path.join(PROTO, '..', 'scripts', 'build-counties.mjs'), '--check'], { encoding: 'utf8' });
    assert(r.status === 0, (r.stdout || '') + (r.stderr || ''));
  });
  await test('每個試用縣市：網址、未實測標記、來源、提醒、說明字數上限都有', () => {
    for (const [k, J] of Object.entries(trial)) {
      assert(/^https:\/\//.test(J.url) || (J.insecure_http && /^http:\/\//.test(J.url)), `${k} 網址：${J.url}`);
      eq(J.status, 'trial', k);
      eq(J.site_test.date, null, `${k} 還沒實測`);
      assert(J.sources[0].includes('iroowu') && J.last_verified, `${k} 來源`);
      assert(J.tips.length >= 1 && J.description_max_length > 0, `${k} 提醒與字數`);
    }
    eq(Object.entries(trial).filter(([, J]) => J.insecure_http).map(([k]) => k), ['花蓮縣']);
  });
  await test('每個試用縣市的欄位都有分類：自動填或本人步驟（驗證碼、Email 認證、上傳照片），沒有「沒分類」', () => {
    const R = require(path.join(PROTO, 'lib', 'report.js'));
    for (const [k, J] of Object.entries(trial)) {
      const c = R.classifyFields(J, fill, [], k);
      eq(c.errors, [], k);
      assert(c.auto.length >= 10, `${k} 自動填 ${c.auto.length} 欄`);
      assert(c.owner.some(x => x.label.includes('附件')), `${k} 上傳照片是本人步驟`);
    }
  });
  await test('違規事實：有寫原文的縣市，4 種違規都有原文；沒寫原文的縣市靠關鍵字（data/autofill.json）', () => {
    for (const [k, J] of Object.entries(trial)) if (J.violation_labels) for (const r of RULES) assert(J.violation_labels[r], `${k} ${r}`);
    for (const r of RULES) assert(fill.violation_match[r].all.length && fill.violation_match[r].codes.length, r);
  });

  /* 從 App 產生每個縣市的假資料試填內容，再在照縣市欄位做的模擬表單上跑書籤：每一個要自動填的欄位都要填到，驗證碼不填 */
  const a = bootApp({ now: Date.parse('2026-12-16T12:00:00+08:00') });
  await a.until(() => /我看到違停/.test(a.text()) && a.S().data.jur && a.S().data.jur.jurisdictions['臺中市']);
  a.click('我的', '.tabbar button'); await a.sleep(10);
  a.$$('.menu button').find(x => x.textContent.includes('自動填表設定')).click(); await a.sleep(30);
  await test('自動填表設定的「官方網站實測」可以選全部 18 個試用縣市', () => {
    eq(a.$$('#tf-county option').length, 18);
  });
  await test('自動填表設定頁沒有多出「null」字樣（書籤是新版時，原本會多一行 null）', () => {
    assert(!/(^|\s)null(\s|$)/.test(a.text()), a.text().slice(0, 300));
  });
  const payloadOf = async k => { a.$('#tf-county').value = k; a.$('#tf-copy').click(); await a.until(() => a.clip.text.includes(`"site":"${k}"`)); return a.clip.text; };
  await test('18 個縣市：App 給的試填資料都是假資料，日期時間照各縣市格式', async () => {
    for (const k of Object.keys(trial)) {
      const p = JSON.parse(await payloadOf(k));
      const get = n => (p.fields.find(f => f.name === n) || {}).value;
      eq(get('姓名'), '王小明', k); eq(get('身分證字號'), 'A123456789', k);
      if (trial[k].datetime_format) assert(/^2026-12-16 14:32/.test(get('違規日期時間')), `${k}：${get('違規日期時間')}`);
      else if (trial[k].date_format === 'roc7') eq([get('違規日期'), get('違規時間')], ['1151216', '1432'], k);
      assert(get('違規事實'), `${k} 違規事實`);
    }
  });
  await test('18 個縣市：在模擬表單上，每一個要自動填的欄位都填到，驗證碼欄位不填', async () => {
    for (const k of Object.keys(trial)) {
      const p = JSON.parse(await payloadOf(k));
      const rows = trial[k].steps.flatMap(s => s.fields).filter(f => f.source !== 'static' && !(f.source === 'case.date' && trial[k].datetime_format));
      const html = rows.map((f, i) => {
        const id = 'f' + i;
        if (f.source === 'case.violationLabel') return `<label for=${id}>${f.label}</label><select id=${id} data-k=${id}><option>請選擇</option><option>${(trial[k].violation_labels || {}).crosswalk_parking || '於人行道、行人穿越道停車'}</option><option>駕車行駛人行道</option></select>`;
        if (f.source === 'case.county') return `<label for=${id}>${f.label}</label><select id=${id} data-k=${id}><option>請選擇</option><option>${k}</option></select>`;
        if (['case.vehicleTypeLabel', 'case.plateTypeLabel'].includes(f.source)) return `<label for=${id}>${f.label}</label><select id=${id} data-k=${id}><option>請選擇</option><option>${f.source === 'case.vehicleTypeLabel' ? trial[k].vehicle_type_label : '一般車牌'}</option></select>`;
        return `<label for=${id}>${f.label}</label><input id=${id} data-k=${id}>`;
      }).join('') + '<label for=cap>驗證碼</label><input id=cap data-k=cap>';
      const dom = new JSDOM(`<body>${html}</body>`, { runScripts: 'outside-only' });
      dom.window.__PRH_TEST__ = true; dom.window.eval(autofillSrc);
      const rep = dom.window.__PRH_FILL__(p);
      const missed = [...rep].filter(r => !r.ok).map(r => r.name);
      eq(missed, [], `${k} 沒填到`);
      eq(dom.window.document.getElementById('cap').value, '', `${k} 驗證碼不可以填`);
    }
  });
  eq(a.errors, []);
  finish();
  process.exit(process.exitCode || 0);
})();
