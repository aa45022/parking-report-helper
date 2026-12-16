// 自動填表程式的測試：用模擬的官方表單檢查每一欄都填對、驗證碼不會被填。
// 執行：npm install && npm test
const { JSDOM } = require('jsdom');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');
const src = fs.readFileSync(path.join(root, 'autofill.js'), 'utf8');
const labels = JSON.parse(fs.readFileSync(path.join(root, 'data/autofill.json'), 'utf8')).fields;
const values = {
  'profile.name': '王小明', 'profile.idNumber': 'A123456789', 'profile.phone': '0912345678', 'profile.email': 'a@b.tw', 'profile.address': '臺北市大安區某路1號',
  'case.date': '2026/10/17', 'case.time': '14:32', 'case.districtLabel': '大安區', 'case.road': '忠孝東路四段', 'case.locationDetail': '100號前',
  'case.fullLocation': '臺北市大安區忠孝東路四段100號前', 'case.vehicleTypeLabel': '一般(汽、機車)', 'case.plate': 'ABC-1234',
  'case.violationLabel': '汽車於人行道、行人穿越道停車(但機車及騎樓不在此限)', 'case.description': '白色自用小客車 ABC-1234 停放於行人穿越道上'
};
function payload(keys) {
  return { app: 'prh', v: 1, fields: labels.filter(l => keys.includes(l.source)).map(l => ({ ...l, value: values[l.source],
    ...(l.kind === 'date' ? { iso: '2026-10-17', m: 10, d: 17 } : {}), ...(l.kind === 'time' ? { h: 14, min: 32 } : {}), ...(l.kind === 'plate' ? { parts: ['ABC', '1234'] } : {}) })) };
}
function fill(html, keys) {
  const dom = new JSDOM(`<body>${html}</body>`, { runScripts: 'outside-only' });
  dom.window.__PRH_TEST__ = true;
  dom.window.eval(src);
  const report = dom.window.__PRH_FILL__(payload(keys));
  const got = {};
  for (const e of dom.window.document.querySelectorAll('[data-k]')) got[e.dataset.k] = e.tagName === 'SELECT' ? e.options[e.selectedIndex].text : e.value;
  return { report, got };
}
const item = (lbl, inner) => `<div class="el-form-item"><div class="el-form-item__label">${lbl}</div><div class="el-form-item__content">${inner}</div></div>`;
const range = (n) => [...Array(n).keys()].map(h => `<option>${String(h).padStart(2, '0')}</option>`).join('');
let failed = 0;
function test(name, fn) { try { fn(); console.log('✓', name); } catch (e) { failed++; console.log('✗', name, '\n ', e.message); } }

test('label for= 版型（類似桃園第一步），驗證碼不填', () => {
  const { got } = fill(`
    <label for="Name">姓名</label><input id="Name" data-k=name>
    <label for="Idno">身分證字號</label><input id="Idno" data-k=id>
    <label for="Email">電子信箱</label><input id="Email" type="email" data-k=email>
    <label for="Tel">聯絡電話(手機)</label><input id="Tel" data-k=tel>
    <label for="Addr">聯絡地址</label><input id="Addr" data-k=addr>
    <label for="Cap">圖形驗證碼</label><input id="Cap" data-k=captcha>`,
    ['profile.name', 'profile.idNumber', 'profile.email', 'profile.phone', 'profile.address']);
  assert.deepStrictEqual(got, { name: '王小明', id: 'A123456789', email: 'a@b.tw', tel: '0912345678', addr: '臺北市大安區某路1號', captcha: '' });
});

test('標籤在旁邊的版型（類似臺北），日期下拉、時分下拉、車號兩格', () => {
  const { got } = fill([
    item('身分證或居留證號', '<input data-k=id>'), item('姓名', '<input data-k=name>'),
    item('違規日期', '<select data-k=date><option>請選擇</option><option>115/10/16</option><option>115/10/17</option></select>'),
    item('違規時間', `<select data-k=hh>${range(24)}</select>時<select data-k=mm>${range(60)}</select>分`),
    item('行政區', '<select data-k=dist><option>請選擇</option><option>中正一區</option><option>大安區</option></select>'),
    item('路段', '<input data-k=road>'), item('巷弄號或公里數', '<input data-k=detail>'),
    item('車種', '<select data-k=vt><option>一般(汽、機車)</option><option>機械</option></select>'),
    item('車號', '<input data-k=p1> - <input data-k=p2>'),
    item('違規事實', '<select data-k=law><option>請選擇</option><option>汽車於人行道、行人穿越道臨時停車(但機車及騎樓不在此限)</option><option>汽車於人行道、行人穿越道停車(但機車及騎樓不在此限)</option></select>'),
    item('違規事實說明', '<textarea data-k=desc></textarea>'), item('驗證碼', '<input data-k=captcha>')].join(''),
    ['profile.idNumber', 'profile.name', 'case.date', 'case.time', 'case.districtLabel', 'case.road', 'case.locationDetail', 'case.vehicleTypeLabel', 'case.plate', 'case.violationLabel', 'case.description']);
  assert.deepStrictEqual(got, { id: 'A123456789', name: '王小明', date: '115/10/17', hh: '14', mm: '32', dist: '大安區', road: '忠孝東路四段', detail: '100號前', vt: '一般(汽、機車)', p1: 'ABC', p2: '1234', law: '汽車於人行道、行人穿越道停車(但機車及騎樓不在此限)', desc: '白色自用小客車 ABC-1234 停放於行人穿越道上', captcha: '' });
});

test('表格版型，日期與時間是原生欄位', () => {
  const { got } = fill(`<table>
    <tr><th>違規日期</th><td><input type="date" data-k=date></td></tr><tr><th>違規時間</th><td><input type="time" data-k=time></td></tr>
    <tr><th>違規地點</th><td><input data-k=loc></td></tr><tr><th>車牌號碼</th><td><input data-k=plate></td></tr>
    <tr><th>違規事實</th><td><input data-k=fact></td></tr><tr><th>說明</th><td><textarea data-k=desc></textarea></td></tr></table>`,
    ['case.date', 'case.time', 'case.fullLocation', 'case.plate', 'case.violationLabel', 'case.description']);
  assert.deepStrictEqual(got, { date: '2026-10-17', time: '14:32', loc: '臺北市大安區忠孝東路四段100號前', plate: 'ABC-1234', fact: '汽車於人行道、行人穿越道停車(但機車及騎樓不在此限)', desc: '白色自用小客車 ABC-1234 停放於行人穿越道上' });
});

test('實際使用的流程：貼上後立刻填好，貼上框清空，剪貼簿換成空白（個資不留在剪貼簿）', () => {
  const dom = new JSDOM(`<body><label for="n">姓名</label><input id="n"><label for="c">圖形驗證碼</label><input id="c"></body>`, { runScripts: 'outside-only' });
  const W = dom.window, writes = [];
  // 同步的假剪貼簿：寫入後立刻回報成功
  Object.defineProperty(W.navigator, 'clipboard', { value: { writeText: t => { writes.push(t); return { then: ok => ok() }; } } });
  W.Element.prototype.getClientRects = () => [{ width: 100, height: 20 }];  // jsdom 沒有版面，假裝欄位看得到
  W.eval(src);
  const ta = W.document.querySelector('[data-in]');
  assert.ok(ta, '應出現貼上框');
  ta.value = JSON.stringify(payload(['profile.name']));
  ta.dispatchEvent(new W.Event('input'));
  assert.strictEqual(W.document.getElementById('n').value, '王小明');
  assert.strictEqual(W.document.getElementById('c').value, '', '驗證碼不填');
  assert.deepStrictEqual(writes, [' '], '剪貼簿換成一個空白');
  assert.ok(!W.document.body.innerHTML.includes('A123456789') && !W.document.querySelector('[data-in]'), '網頁上的貼上框不留個資');
  assert.ok(W.document.querySelector('[data-clip]').textContent.includes('剪貼簿已清除'));
});

test('瀏覽器不允許清除剪貼簿時，提醒回 App 清除', () => {
  const dom = new JSDOM(`<body><label for="n">姓名</label><input id="n"></body>`, { runScripts: 'outside-only' });
  const W = dom.window;
  Object.defineProperty(W.navigator, 'clipboard', { value: { writeText: () => ({ then: (ok, bad) => bad(new Error('NotAllowed')) }) } });
  W.eval(src);
  const ta = W.document.querySelector('[data-in]');
  ta.value = JSON.stringify(payload(['profile.name']));
  ta.dispatchEvent(new W.Event('input'));
  assert.ok(W.document.querySelector('[data-clip]').textContent.includes('請回 App 按「清除剪貼簿」'));
});

/* ---------- 全部縣市試用（第 2 版書籤，2026-12-16） ---------- */
const match = JSON.parse(fs.readFileSync(path.join(root, 'data/autofill.json'), 'utf8')).violation_match;
/* 和 App（lib/report.js）一樣把資料檔的 select_only、small_select 轉成書籤用的寫法 */
const field = (source, value, extra = {}) => {
  const l = labels.find(x => x.source === source), o = { ...l, value, ...extra };
  if (l.select_only) o.selectOnly = true;
  if (l.small_select) o.smallSelect = true;
  return o;
};
function page(html) {
  const dom = new JSDOM(`<body>${html}</body>`, { runScripts: 'outside-only' });
  dom.window.__PRH_TEST__ = true;
  dom.window.eval(src);
  const read = () => { const g = {}; for (const e of dom.window.document.querySelectorAll('[data-k]')) g[e.dataset.k] = e.type === 'radio' || e.type === 'checkbox' ? e.checked : e.tagName === 'SELECT' ? (e.options[e.selectedIndex] || {}).text || '' : e.value; return g; };
  return { W: dom.window, read };
}
const opts = list => list.map(t => `<option>${t}</option>`).join('');

test('違規事實找不到原文時，用關鍵字選「人行道停車」，不會選到臨時停車、行駛人行道', () => {
  const { W, read } = page(item('違規事實', `<select data-k=law>${opts(['請選擇', '駕車行駛人行道', '人行道臨時停車', '在人行道違規停車', '交岔路口十公尺內停車'])}</select>`));
  const r = W.__PRH_FILL__({ fields: [field('case.violationLabel', '汽車在人行道上停車', { match: match.sidewalk_parking })] });
  assert.strictEqual(read().law, '在人行道違規停車');
  assert.ok(r[0].ok);
});
test('關鍵字對不到時用條號；56-1-1 不會選到 56-1-10（身障車位）', () => {
  const { W, read } = page(item('違規事實', `<select data-k=law>${opts(['請選擇', '56-1-10 佔用身障停車格', '56-1-1 違規停放'])}</select>`));
  W.__PRH_FILL__({ fields: [field('case.violationLabel', '汽車在斑馬線（行人穿越道）上停車', { match: match.crosswalk_parking })] });
  assert.strictEqual(read().law, '56-1-1 違規停放');
});
test('違規事實是單選框（類似花蓮）：點選斑馬線停車那一項；同意框不碰', () => {
  const v = '【限定4輪以上汽車】於行人穿越道(非騎樓) 停車(第56條第1項第1款)';
  const { W, read } = page(`<label><input type=checkbox data-k=agree> 我已閱讀並同意個資蒐集說明</label>
    <div><input type=radio name=law data-k=r1> 【限定4輪以上汽車】於人行道(非騎樓)停車 (第56條第1項第1款)</div>
    <div><input type=radio name=law data-k=r2> ${v}</div>
    <div><input type=radio name=law data-k=r3> 不依順行之方向臨時停車(第55條第1項第4款)</div>`);
  const r = W.__PRH_FILL__({ fields: [field('case.violationLabel', v, { match: match.crosswalk_parking })] });
  assert.deepStrictEqual(read(), { agree: false, r1: false, r2: true, r3: false });
  assert.ok(r[0].ok);
});
test('違規項目是勾選框（類似彰化）：只勾違規那一項，「我同意」不勾', () => {
  const { W, read } = page(`<input type=checkbox id=ok data-k=agree><label for=ok>我已詳細閱讀並同意遵守</label>
    <input type=checkbox id=a data-k=a><label for=a>人行道臨時停車（第五十五條第一項第一款）</label>
    <input type=checkbox id=b data-k=b><label for=b>人行道停車（第五十六條第一項第一款）</label>`);
  W.__PRH_FILL__({ fields: [field('case.violationLabel', '人行道停車（第五十六條第一項第一款）', { match: match.sidewalk_parking })] });
  assert.deepStrictEqual(read(), { agree: false, a: false, b: true });
});
test('縣市小選單（類似新北「新北市／非新北市」）：標籤對不上也會選；檢舉人地址的縣市選單不碰', () => {
  const { W, read } = page(item('通訊地址縣市', `<select data-k=home>${opts(['請選擇', '臺北市', '新北市', '桃園市', '臺中市', '臺南市', '高雄市', '基隆市'])}</select>`) +
    item('違規地點', `<select data-k=where>${opts(['請選擇', '新北市', '非新北市'])}</select>`));
  W.__PRH_FILL__({ fields: [field('case.county', '新北市')] });
  assert.deepStrictEqual(read(), { home: '請選擇', where: '新北市' });
});
test('驗證碼的各種寫法（認證碼、VaildCode）都不填', () => {
  const { W, read } = page(item('姓名', '<input data-k=name>') + item('認證碼(四碼大寫英文字母)', '<input data-k=c1>') + '<input name="VaildCode" data-k=c2>');
  W.__PRH_FILL__({ fields: [field('profile.name', '王小明'), field('case.plate', 'ABC-1234')] });
  const g = read();
  assert.strictEqual(g.name, '王小明'); assert.strictEqual(g.c1, ''); assert.strictEqual(g.c2, '');
});
test('民國 7 碼日期與 4 碼時間（類似臺中）原樣填入文字欄', () => {
  const { W, read } = page(item('違規日期', '<input data-k=d placeholder="YYYMMDD">') + item('違規時間', '<input data-k=t placeholder="HHMM">'));
  W.__PRH_FILL__({ fields: [field('case.date', '1151216', { iso: '2026-12-16', m: 12, d: 16 }), field('case.time', '1432', { h: 14, min: 32 })] });
  assert.deepStrictEqual(read(), { d: '1151216', t: '1432' });
});

/* 非同步：選了行政區才載入的路段選單 */
const later = [];
later.push(['路段選單選了行政區才出現：書籤自動再試，已填好的格子不會被改', async () => {
  const { W, read } = page(item('行政區', `<select data-k=dist>${opts(['請選擇', '板橋區', '中和區'])}</select>`) + item('路段', '<select data-k=road><option>請先選行政區</option></select>') + item('姓名', '<input data-k=name>'));
  const dist = W.document.querySelector('[data-k=dist]'), road = W.document.querySelector('[data-k=road]');
  dist.addEventListener('change', () => setTimeout(() => { road.innerHTML = opts(['請選擇', '文化路一段', '文化路二段']); }, 100));
  const updates = [];
  const r = await W.__PRH_FILL_RETRY__({ fields: [field('profile.name', '王小明'), field('case.districtLabel', '板橋區'), field('case.road', '文化路一段')] }, x => updates.push(x.filter(y => y.ok).length), [250, 250]);
  assert.deepStrictEqual(read(), { dist: '板橋區', road: '文化路一段', name: '王小明' });
  assert.ok(r.every(x => x.ok), JSON.stringify(r));
  assert.deepStrictEqual(updates, [2, 3], '第一次 2 欄，再試後 3 欄');
}]);
later.push(['再試兩次還是沒有的欄位，就列在「請自己填」', async () => {
  const { W } = page(item('姓名', '<input data-k=name>'));
  const r = await W.__PRH_FILL_RETRY__({ fields: [field('profile.name', '王小明'), field('case.road', '文化路一段')] }, null, [20, 20]);
  assert.deepStrictEqual([...r].map(x => x.ok), [true, false]);
}]);

(async () => {
  for (const [name, fn] of later) { try { await fn(); console.log('✓', name); } catch (e) { failed++; console.log('✗', name, '\n ', e.message); } }
  if (failed) { console.log(`\n${failed} 個測試失敗`); process.exit(1); } else console.log('\n全部通過');
})();

