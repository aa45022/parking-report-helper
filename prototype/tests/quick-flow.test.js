/* 只拍照流程（拍照優先）：可以請 Claude 判讀時，拍完照就由 Claude 回答「能不能檢舉」的 3 個問題，看不出來的才問。
 * Claude 用假的回覆代替；只用假資料。 */
const { test, finish, assert, eq, bootApp } = require('./helpers/harness');

const AI_OK = { photos: [{ index: 1, role: 'overview' }, { index: 2, role: 'plate' }, { index: 3, role: 'driver_seat' }], plate_candidates: [{ plate: 'ABC-1234', confidence: 0.95 }],
  vehicle_class: 'car', color: '白色', vehicle_desc: '自用小客車', location_type: 'crosswalk', driver_present: 'no', county_text: '', town_text: '', road_text: '市府路', house_number_text: '1號', evidence: {}, retake: [] };

async function run(aiReply) {
  const a = bootApp({ now: Date.parse('2026-10-18T09:00:00+08:00') });
  await a.until(() => /我看到違停/.test(a.text()));
  const fake = async () => ({ text: '' });
  fake.json = async () => aiReply;
  a.S().sample = fake; a.S().sampleImgMax = 4;
  let taps = 0;
  const tap = (label, sel) => { taps++; a.click(label, sel); };
  tap('我看到違停', '.cta-btn');
  await a.pick('#cam-input', [a.file('gps.jpg', 'image.jpg')]);
  return { a, tap, taps: () => taps };
}

(async () => {
  await test('拍照優先：拍完第一張直接到「拍照」步驟，不先問 3 個問題', async () => {
    const { a } = await run(AI_OK);
    eq(a.S().step, 2, '步驟');
    assert(!a.$('.tile'), '不該出現問題的大按鈕');
    eq(a.$('#cam-main').textContent, '拍車牌', '下一張提示拍車牌');
  });

  await test('拍 3 張、按下一步：Claude 自動回答 3 個問題，檢舉單填好，可以直接送出', async () => {
    const { a, tap, taps } = await run(AI_OK);
    tap('拍車牌', '#cam-main'); await a.pick('#cam-input', [a.file('stripped.jpg', 'image.jpg')]);
    tap('拍駕駛座', '#cam-main'); await a.pick('#cam-input', [a.file('stripped.jpg', 'image.jpg')]);
    tap('開始判讀', '.actionbar button.dark');
    await a.until(() => a.S().cur.ai && !a.S().aiCtl);
    eq(a.S().cur.answers, { vehicle: 'car', place: 'crosswalk', driver: 'absent' }, 'Claude 回答的 3 個問題');
    assert(a.text().includes('「能不能檢舉」由 Claude 從照片判斷'), '要告訴使用者是 Claude 判斷的，可以改');
    eq(a.$('#tv-plate').textContent.slice(0, 8), 'ABC-1234');
    const next = a.$$('.actionbar button').find(b => b.textContent.includes('下一步：送出'));
    assert(next && !next.disabled, '可以按「下一步：送出」');
    tap('下一步：送出', '.actionbar button');
    eq(a.S().step, 4);
    eq(taps(), 5, '從「我看到違停」到送出頁，App 裡只點了 5 下（不含相機快門）');
    eq(a.errors, []);
  });

  await test('開始判讀前列出要送的照片（依全景、車牌、駕駛座排序），取消 1 張後送出張數＝勾選張數', async () => {
    let sent = null;
    const { a, tap } = await run(AI_OK);
    a.S().sample.json = async (prompt, opt) => { sent = opt.images.length; return AI_OK; };
    tap('拍車牌', '#cam-main'); await a.pick('#cam-input', [a.file('stripped.jpg', 'image.jpg')]);
    tap('拍駕駛座', '#cam-main'); await a.pick('#cam-input', [a.file('stripped.jpg', 'image.jpg')]);
    const rows = a.$$('#ai-send label').map(l => l.textContent);
    eq(rows.map(t => t.slice(0, 3)), ['全景判', '車牌讀', '駕駛座'], '順序與用途');
    eq(a.$('#ai-send-count').textContent, '送出 3 張');
    eq(a.$('#go-step3').textContent, '開始判讀（3 張）');
    const box = a.$$('#ai-send input[type=checkbox]')[2]; box.checked = false; box.dispatchEvent(new a.w.Event('change'));
    eq(a.$('#ai-send-count').textContent, '送出 2 張');
    eq(a.$('#go-step3').textContent, '開始判讀（2 張）');
    tap('開始判讀', '.actionbar button.dark');
    await a.until(() => sent !== null && !a.S().aiCtl);
    eq(sent, 2, '真的只送 2 張');
  });

  await test('全部取消勾選：不送任何照片給 Claude，按鈕變回「下一步」，改成自己回答', async () => {
    let called = false;
    const { a } = await run(AI_OK);
    a.S().sample.json = async () => { called = true; return AI_OK; };
    for (const b of a.$$('#ai-send input[type=checkbox]')) { b.checked = false; b.dispatchEvent(new a.w.Event('change')); }
    eq(a.$('#go-step3').textContent, '下一步');
    a.click('下一步', '.actionbar button.dark');
    await a.sleep(50);
    eq(called, false, '不該送出');
    assert(a.text().includes('請點一下'), '改成自己回答');
  });

  await test('Claude 看出是機車：直接顯示「不能由民眾檢舉」，不能按送出', async () => {
    const { a, tap } = await run({ ...AI_OK, vehicle_class: 'motorcycle' });
    tap('開始判讀', '.actionbar button.dark');
    await a.until(() => a.S().cur.ai && !a.S().aiCtl);
    assert(a.text().includes('這種情況不能由民眾檢舉'));
    assert(!a.$$('.actionbar button').some(b => b.textContent.includes('下一步：送出') && !b.disabled), '送出要不能按');
  });

  await test('Claude 看不出停在哪裡：只問「停在哪裡？」這一題，點一下就能繼續', async () => {
    const { a, tap } = await run({ ...AI_OK, location_type: 'unknown' });
    await a.pick('#lib-input', [a.file('stripped.jpg', 'b.jpg')]);  // 停車至少 2 張照片
    tap('開始判讀', '.actionbar button.dark');
    await a.until(() => a.S().cur.ai && !a.S().aiCtl);
    assert(a.text().includes('Claude 看不出來，請點一下：停在哪裡？'), a.text().slice(0, 300));
    eq(a.$$('.tile').length, 4, '只有位置這一題的選項');
    tap('斑馬線', '.tile');
    eq(a.S().cur.answers.place, 'crosswalk');
    assert(a.$$('.actionbar button').some(b => b.textContent.includes('下一步：送出') && !b.disabled));
  });

  await test('使用者自己回答過的，Claude 不會蓋掉', async () => {
    const { a, tap } = await run(AI_OK);
    a.S().cur.answers.driver = 'present';
    tap('開始判讀', '.actionbar button.dark');
    await a.until(() => a.S().cur.ai && !a.S().aiCtl);
    eq(a.S().cur.answers.driver, 'present');
    eq(a.S().cur.aiAnswered.driver, undefined);
  });

  await test('不能請 Claude 判讀時（例如沒有權限），照舊先問 3 個問題', async () => {
    const a = bootApp();
    await a.until(() => /我看到違停/.test(a.text()));
    a.click('我看到違停', '.cta-btn');
    await a.pick('#cam-input', [a.file('gps.jpg', 'image.jpg')]);
    eq(a.S().step, 1);
    assert(a.$$('.tile').length >= 2, '應出現問題');
  });

  await test('書籤程式更新了：之前設定過書籤的人會看到「書籤有新版本」，按「我更新好了」後就不再提醒', async () => {
    const a = bootApp({ seed: { 'prh.settings.v1': { autofillReady: true } } });
    await a.until(() => /我看到違停/.test(a.text()));
    a.$$('.tabbar button')[3].click();
    a.$$('.menu button').find(x => x.textContent.includes('自動填表設定')).click();
    await a.sleep(20);
    assert(a.text().includes('書籤有新版本'));
    a.click('我更新好了');
    assert(!a.text().includes('書籤有新版本'));
    eq(JSON.parse(a.w.localStorage.getItem('prh.settings.v1')).autofillVer >= 2, true);
  });

  finish();
  process.exit(process.exitCode || 0);
})();
