/* 成案率與檢舉單檢查（prototype/lib/outcomes.js）：成案率、7 天內送出率、SC7、月報、7 天期限與照片張數、9 項實名資料。只用假資料。 */
const { test, finish, assert, eq, loadLib, bootApp } = require('./helpers/harness');
const O = loadLib('dates.js', 'outcomes.js');
const sent = (date, submittedDay, result) => ({ status: 'submitted', result, form: { date }, submission: { submittedAt: `${submittedDay}T12:00:00+08:00` } });
const FAKE = { name: '王小明', idNumber: 'A123456789', phone: '0912345678', email: 'wang@example.com', address: '臺北市信義區市府路1號' };
const FORM = { county: '臺北市', road: '市府路', date: '2026-12-16', time: '14:07', plate: 'ABC-1234' };

(async () => {
  await test('成案率：3 舉發、1 勸導、1 不舉發 → 60%；另有 2 件等待中，成案率不變', () => {
    const cs = [...[1, 2, 3].map(() => ({ result: 'cited' })), { result: 'warned' }, { result: 'not_cited' }];
    eq(O.caseRate(cs), { cited: 3, total: 5, pct: 60 });
    eq(O.caseRate([...cs, { result: '' }, {}]).pct, 60);
  });
  await test('成案率：還沒有任何結果時顯示「—」（不是 0%）', () => { eq(O.caseRate([{ result: '' }]).pct, null); });
  await test('7 天內送出率：第 1、3、7 天送出算，第 8 天不算 → 75%；改成第 7 天 → 100%', () => {
    const cs = [sent('2026-12-01', '2026-12-01'), sent('2026-12-01', '2026-12-03'), sent('2026-12-01', '2026-12-07'), sent('2026-12-01', '2026-12-08')];
    eq(O.sevenDayRate(cs), { ok: 3, total: 4, pct: 75 });
    cs[3] = sent('2026-12-01', '2026-12-07');
    eq(O.sevenDayRate(cs).pct, 100);
  });
  await test('7 天內送出率：跨月（11/28 違規、12/04 送出是第 7 天）；沒有已送出案件顯示「—」', () => {
    eq(O.sevenDayRate([sent('2026-11-28', '2026-12-04')]).pct, 100);
    eq(O.sevenDayRate([sent('2026-11-28', '2026-12-05')]).pct, 0);
    eq(O.sevenDayRate([{ status: 'draft', form: { date: '2026-12-01' } }]).pct, null);
  });
  await test('SC7 記錄結果：3 次點擊達標、4 次未達標', () => { eq([O.recordTapsOk(3), O.recordTapsOk(4)], [true, false]); });

  const mk = (month, appSec) => ({ form: { date: `${month}-05` }, metrics: { start: 1 }, resultTaps: 3, _r: { appSec, appOk: appSec <= 90, manual: 1, manualOk: true, taps: 8 } });
  const metricsOf = c => c._r;
  await test('月報：5 件裡 2 件超過 90 秒 → 「達標 3／5 件」與平均秒數；只有數字', () => {
    const cs = [70, 80, 85, 100, 120].map(s => mk('2026-12', s));
    const t = O.monthlyReport(cs, '2026-12', metricsOf);
    assert(t.includes('SC1 App 內操作：平均 91 秒') && t.includes('達標 3／5 件'), t);
    assert(!/王小明|A123456789|0912345678/.test(t));
  });
  await test('月報：連續兩個月超過目標 → 最後寫「建議安排省時修正（T75）」；只有一個月就不寫', () => {
    const two = [...[100, 120].map(s => mk('2026-11', s)), ...[100, 120].map(s => mk('2026-12', s))];
    assert(O.monthlyReport(two, '2026-12', metricsOf).includes('建議安排省時修正（T75）'));
    assert(!O.monthlyReport([100, 120].map(s => mk('2026-12', s)), '2026-12', metricsOf).includes('建議安排省時修正'));
  });

  await test('7 天期限：第 8 天（剩 -1 天）不能產生檢舉單', () => {
    eq(O.caseChecks({ state: 'yes', daysLeft: -1, photos: [{}, {}] }).block.length, 1);
    eq(O.caseChecks({ state: 'yes', daysLeft: 0, photos: [{}, {}] }).block, []);
  });
  await test('停車至少 2 張照片；範例案件不檢查', () => {
    assert(O.caseChecks({ state: 'yes', daysLeft: 3, photos: [{}] }).block[0].includes('至少要 2 張照片'));
    eq(O.caseChecks({ state: 'yes', daysLeft: 3, photos: [], isSample: true }).block, []);
  });
  await test('臨時停車：兩張相隔未滿 3 分鐘 → 強烈提醒；滿 3 分鐘 → 不提醒', () => {
    const p = (t) => ({ takenAt: `2026-12-16T14:${t}:00` });
    assert(O.caseChecks({ state: 'warn', daysLeft: 3, photos: [p('00'), p('02')] }).warn.length === 1);
    eq(O.caseChecks({ state: 'warn', daysLeft: 3, photos: [p('00'), p('03')] }).warn, []);
  });

  await test('9 項實名資料：齊全時沒有缺；Email 不在 9 項裡，只另外提醒', () => {
    eq(O.missingNine(FAKE, FORM, '汽車於人行道、行人穿越道停車'), { miss: [], emailMissing: false });
    eq(O.missingNine({ ...FAKE, email: '' }, FORM, 'x'), { miss: [], emailMissing: true });
  });
  const cases = [['name', '姓名'], ['idNumber', '身分證字號'], ['address', '住址'], ['phone', '電話']];
  for (const [k, label] of cases) await test(`9 項：拿掉${label} → 缺少「${label}」`, () => { eq(O.missingNine({ ...FAKE, [k]: '' }, FORM, 'x').miss, [label]); });
  for (const [k, v, label] of [['road', '', '違規地點'], ['date', '', '違規日期'], ['time', '', '違規時間（要到分鐘）'], ['plate', '', '車牌號碼']]) await test(`9 項：拿掉${label} → 缺少「${label}」`, () => { eq(O.missingNine(FAKE, { ...FORM, [k]: v }, 'x').miss, [label]); });
  await test('9 項：拿掉違規事實 → 缺少「違規事實」', () => { eq(O.missingNine(FAKE, FORM, '').miss, ['違規事實']); });
  await test('時間要到分鐘：14:07 合格；「下午」「14 點」、帶秒數都不合格', () => {
    eq(O.missingNine(FAKE, { ...FORM, time: '14:07' }, 'x').miss, []);
    for (const t of ['下午', '14 點', '14:07:30']) eq(O.missingNine(FAKE, { ...FORM, time: t }, 'x').miss, ['違規時間（要到分鐘）'], t);
  });

  /* ---------- 在 App 裡 ---------- */
  const NOW = Date.parse('2026-12-16T12:00:00+08:00');
  const sub = (id, date, sentDay, result) => ({ id, status: 'submitted', result, createdAt: `${date}T10:00:00Z`, answers: { vehicle: 'car', place: 'crosswalk', driver: 'absent' },
    form: { date, time: '10:00', county: '臺北市', town: '信義區', road: '市府路', plate: 'AAA-000' + id.slice(-1) }, submission: { submittedAt: `${sentDay}T12:00:00+08:00`, caseNumber: '', queryPassword: '' }, photos: [] });
  const boot = async seed => { const a = bootApp({ now: NOW, seed }); await a.until(() => /我看到違停/.test(a.text())); return a; };
  const openMe = (a, label) => { a.$$('.tabbar button')[3].click(); if (label) a.$$('.menu button').find(x => x.textContent.includes(label)).click(); };

  await test('「我的」頁：5 件（3 舉發、1 勸導、1 不舉發）成案率 60%；4 件已送出其中 1 件第 8 天 → 7 天內送出率 80%（4／5）', async () => {
    const cs = [sub('c1', '2026-12-01', '2026-12-01', 'cited'), sub('c2', '2026-12-01', '2026-12-03', 'cited'), sub('c3', '2026-12-01', '2026-12-07', 'cited'), sub('c4', '2026-12-01', '2026-12-08', 'warned'), sub('c5', '2026-12-02', '2026-12-02', 'not_cited')];
    const a = await boot({ 'prh.cases.v1': cs });
    openMe(a);
    eq(a.$('#st-rate').textContent, '60%（3／5，目標 80%）');
    eq(a.$('#st-seven').textContent, '80%（4／5，目標 100%）');
    a.click('複製 2026-12 月報');
    await a.until(() => a.clip.text.startsWith('【月報 2026-12】'));
    assert(a.clip.text.includes('成案率：60%') && !a.clip.text.includes('AAA-'), '月報只有數字');
  });
  await test('記錄結果：記錄結果→已舉發→完成＝3 次，達標；中途改選一次＝4 次，未達標', async () => {
    const a = await boot({ 'prh.cases.v1': [sub('c1', '2026-12-15', '2026-12-15', ''), sub('c2', '2026-12-15', '2026-12-15', '')], 'prh.settings.v1': { photoRetention: 'keep' } });
    a.$$('.tabbar button')[2].click(); await a.sleep(20);
    a.click('記錄結果'); a.click('已舉發', '.chip'); a.click('完成');
    await a.until(() => a.text().includes('記錄結果點擊 3 次，達標'));
    a.click('記錄結果'); a.click('勸導', '.chip'); a.click('已舉發', '.chip'); a.click('完成');
    await a.until(() => a.text().includes('記錄結果點擊 4 次，未達標'));
    eq(a.S().cases.map(c => c.result), ['cited', 'cited']);
  });
  await test('同一違規已送出過：同車牌、同路段、同日期 → 提醒「這件看起來已送出過」，可以選「仍要建立」', async () => {
    const a = await boot({ 'prh.cases.v1': [sub('c1', '2026-12-16', '2026-12-16', '')] });
    a.w.__T.loadSample(); a.S().isSample = false;
    Object.assign(a.S().cur.form, { date: '2026-12-16', time: '11:30', county: '臺北市', town: '信義區', road: '市府路', plate: 'AAA-0001' });
    a.w.__T.render();
    assert(!!a.$('#dup-submitted') && a.text().includes('這件看起來已送出過'), a.text().slice(0, 200));
    a.click('不是同一次，仍要建立');
    assert(!a.$('#dup-submitted'), '選了之後不再提醒');
  });
  await test('第 4 步：拿掉電話 →「缺少：電話」，不能複製自動填表資料；時間寫「下午」→ 缺違規時間；沒有 Email 只提醒', async () => {
    const a = await boot({});
    a.w.__T.loadSample();
    a.S().profile = { ...FAKE, idNumber: '', phone: '', email: '' }; a.S().tempId[a.S().cur.id] = 'A123456789';
    a.S().cur.form.time = '下午';
    a.w.__T.render(); a.click('下一步：送出');
    eq(a.$('#nine-missing b').textContent, '缺少：電話、違規時間（要到分鐘）');
    assert(a.text().includes('官方網站需要 Email'), 'Email 只提醒');
    assert(a.$$('button').find(b => b.textContent.includes('複製自動填表資料')).disabled, '不能產生');
  });
  await test('超過 7 天的案件：第 3 步說明不能產生檢舉單，「下一步：送出」不能按', async () => {
    const a = await boot({});
    a.w.__T.loadSample(); a.S().isSample = false;
    a.S().cur.photos = [{ id: 'p1', role: 'overview' }, { id: 'p2', role: 'plate' }];
    a.S().cur.form.date = '2026-12-08';
    a.w.__T.render();
    assert(a.text().includes('已超過 7 天期限'), a.text().slice(0, 200));
    assert(a.$$('.actionbar button').find(b => b.textContent.includes('下一步：送出')).disabled);
  });
  await test('機車：說明為什麼不能檢舉', async () => {
    const a = await boot({});
    a.click('我看到違停', '.cta-btn');
    await a.pick('#cam-input', [a.file('stripped.jpg', 'image.jpg')]);
    a.click('機車', '.tile');
    assert(a.text().includes('這種情況不能由民眾檢舉') && a.text().includes('機車'));
  });
  await test('回報表單不一樣：文字只有縣市、欄位名稱、描述；描述裡的身分證、手機、Email 會被遮掉；不帶入個人資料', async () => {
    const a = await boot({});
    a.S().profile = { ...FAKE };
    openMe(a, '回報表單不一樣');
    a.$('#fd-county').value = '臺北市'; a.type('#fd-field', '違規事實');
    a.type('#fd-desc', '選單沒有人行道，我的 A123456789、0912345678、wang@example.com');
    a.click('複製回報文字');
    await a.until(() => a.clip.text.startsWith('【官方表單和 App 不一樣】'));
    const t = a.clip.text;
    assert(t.includes('縣市：臺北市') && t.includes('欄位名稱：違規事實'), t);
    for (const v of Object.values(FAKE)) assert(!t.includes(v), '出現個資：' + v);
  });
  finish();
  process.exit(process.exitCode || 0);
})();
