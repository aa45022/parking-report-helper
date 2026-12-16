/* 縣市官方管道（data/channels.json）：每個縣市每一件本人還要做的事、資料格式與來源、送出步驟的畫面。只用假資料。 */
const fs = require('fs');
const path = require('path');
const { test, finish, assert, eq, bootApp, PROTO } = require('./helpers/harness');
const ROOT = path.join(PROTO, '..');
const ch = JSON.parse(fs.readFileSync(path.join(PROTO, 'data', 'channels.json'), 'utf8'));
const COUNTIES = ['臺北市', '新北市', '桃園市', '臺中市', '臺南市', '高雄市', '基隆市', '新竹市', '新竹縣', '苗栗縣', '彰化縣', '南投縣', '雲林縣', '嘉義市', '嘉義縣', '屏東縣', '宜蘭縣', '花蓮縣', '臺東縣', '澎湖縣', '金門縣', '連江縣'];
const FAKE = { name: '王小明', idNumber: '', phone: '0912345678', email: 'wang@example.com', address: '臺北市信義區市府路1號' };

async function submitPage(county, town) {
  const a = bootApp();
  await a.until(() => /我看到違停/.test(a.text()) && a.S().data.channels);
  a.S().profile = { ...FAKE };
  a.w.__T.loadSample();
  a.S().cur.form.county = county; a.S().cur.form.town = town; a.S().cur.form.districtLabel = town;
  a.w.__T.render();
  a.click('下一步：送出');
  return a;
}

(async () => {
  await test('資料檔：22 個縣市都有「本人要做的事」、Email 認證、驗證碼、可信度、查證日與來源', () => {
    eq(Object.keys(ch.counties).sort(), COUNTIES.slice().sort());
    const labels = ['官方頁面明載（部分）', '第三方資料'];
    for (const [k, c] of Object.entries(ch.counties)) {
      assert(Array.isArray(c.steps) && c.steps.length >= 2, k + ' steps');
      assert(c.email_verify && c.challenge, k + ' 驗證資訊');
      assert(labels.includes(c.confidence), k + ' 可信度');
      eq(c.checked, '2026-12-16', k + ' 查證日');
      assert(fs.existsSync(path.join(ROOT, c.source)), k + ' 來源檔不存在：' + c.source);
    }
    eq(ch._meta.next_verify, '2027-03-16');
  });
  await test('研究原始檔：每個縣市都有來源網址；不含身分證號碼', () => {
    const raw = fs.readFileSync(path.join(ROOT, ch._meta.source), 'utf8'), full = JSON.parse(raw);
    for (const k of COUNTIES) assert((full.counties[k].sources || []).length >= 1, k + ' 沒有來源');
    assert(!/\b[A-Z][12]\d{8}\b/.test(raw), '研究檔裡出現身分證格式');
  });
  await test('一定由本人做的 4 件事：送出、驗證碼、Email 認證、選照片（上傳照片寫成技術限制）', () => {
    eq(ch._meta.always_by_owner.length, 4);
    assert(ch._meta.always_by_owner[3].includes('技術限制'));
  });

  await test('臺北：送出頁列出本人要做的事（沒有驗證碼、同一信箱認證一次），並提到官方 App「北市警政」', async () => {
    const a = await submitPage('臺北市', '大安區');
    const t = a.$('#owner-steps').textContent;
    assert(t.includes('臺北市：每一件你還要自己做的事'));
    assert(t.includes('同信箱一次') && t.includes('自己按送出'), t);
    assert(t.includes('北市警政'));
    assert(t.includes('第三方資料'), '要標出可信度');
    eq(a.errors, []);
  });
  await test('基隆：只有第三方資料說要壓時間 → 提醒「可能要」，不產生壓印副本', async () => {
    const a = await submitPage('基隆市', '仁愛區');
    const t = a.$('#owner-steps').textContent;
    assert(t.includes('這個縣市可能要照片畫面上看得到時間') && t.includes('第三方資料'), t);
    assert(!a.$('#stamp-card'), '基隆不產生壓印副本');
  });
  await test('雲林：官方明文要求 → 提示指向壓印副本，不再叫你改用別的相機 App（v0.9.1 修正）', async () => {
    const a = await submitPage('雲林縣', '斗六市');
    const t = a.$('#owner-steps').textContent;
    assert(t.includes('這個縣市要照片畫面上看得到時間') && t.includes('壓印副本'), t);
    assert(!t.includes('沒有壓時間'), '不可和下面的壓印副本矛盾');
    assert(!!a.$('#stamp-card'), '雲林要有壓印副本卡');
    eq(a.errors, []);
  });
  await test('金門：Email 檢舉，可複製收件人與信件內文（含檢舉單內容，由本人寄出）', async () => {
    const a = await submitPage('金門縣', '金城鎮');
    const t = a.$('#owner-steps').textContent;
    assert(t.includes('traffic@mail.kpb.gov.tw'));
    a.clip.text = '';
    a.click('複製信件內文');
    await a.until(() => a.clip.text.length > 0);
    assert(a.clip.text.startsWith('交通違規檢舉'), a.clip.text.slice(0, 40));
    assert(a.clip.text.includes('姓名：王小明') && a.clip.text.includes('AAA-0001'), a.clip.text);
  });

  finish();
  process.exit(process.exitCode || 0);
})();
