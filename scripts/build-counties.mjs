/* 產生 prototype/data/counties-trial.json：臺北、桃園以外 18 個「網頁表單」縣市的試用規格。
 * 來源：docs/research/iroowu-counties-2026-09-26.json（iroowu/traffic-violation-reporter，MIT，作者查證日 2026-09-26）
 *       ＋ prototype/data/channels.json（本專案 2026-12-16 研究：本人步驟、上傳上限、可信度）。
 * 金門、連江是 Email 檢舉，不在這裡（送出頁另有「複製信件內文」）。
 * 用法：node scripts/build-counties.mjs        → 寫出資料檔
 *       node scripts/build-counties.mjs --check → 只檢查，不寫檔（資料檔和產生結果不同時失敗）
 * 2026-12-16 使用者要求「全部縣市一次做」：18 縣市一起開放「試用」自動填表，每個都標「尚未在官方網站實測」。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = 'docs/research/iroowu-counties-2026-09-26.json';
const OUT = 'prototype/data/counties-trial.json';
const iro = JSON.parse(fs.readFileSync(path.join(ROOT, SRC), 'utf8'));
const ch = JSON.parse(fs.readFileSync(path.join(ROOT, 'prototype/data/channels.json'), 'utf8')).counties;

/* 每個縣市的設定。violation：官方選單「原文」（一定要在 iroowu 的選項清單裡，否則腳本失敗）；
 * null 表示選項原文沒有完整記錄，書籤改用 autofill.json 的關鍵字與條號比對。
 * date：slash（2026/12/16，預設）、dash（2026-12-16）、roc7（民國 7 碼 1151216）；
 * datetime：日期時間同一格的格式；time：hhmm（4 碼）或預設 14:32。 */
const P = (park, temp) => ({ sidewalk_parking: park, crosswalk_parking: park, sidewalk_temp_stop: temp, crosswalk_temp_stop: temp });
const C = {
  '新北市': { id: 'newtaipei', county_select: true, plate_type: '一般', vehicle: '汽車', extra: { 'case.vehicleTypeLabel': ['違規類型'], 'case.locationDetail': ['補充地點'] }, desc_max: 20, violation: null,
    tips: ['違規地點要先選「新北市」，再選行政區和街道；街道選單要等一下才出現，書籤會自動再試兩次。', '「補充說明」只能寫 20 個字，App 會給你短版說明。', 'Email 要先按「認證信箱」收信認證；同一個信箱連續要求會鎖 10 分鐘，Yahoo 信箱可能收不到。'] },
  '基隆市': { id: 'keelung', vehicle: '汽車', extra: { 'case.description': ['備註'] }, desc_max: 150, violation: P('56-1-1 人行道行人穿越道違規停車', '55-1-1 人行道行人穿越道違規臨停'),
    tips: ['驗證碼是 4 個大寫英文字母。', '違規地點用「街道地址」：行政區 → 路名 → 巷弄號；路名選單要等一下才出現，書籤會自動再試。'] },
  '新竹市': { id: 'hsinchucity', vehicle: '汽車', desc_max: 100, violation: null,
    tips: ['入口會自動轉到新網址；日期是下拉選單，只列最近 7 天。', '路段選單可以打字搜尋，選了區域才會出現。'] },
  '新竹縣': { id: 'hsinchucounty', county_select: true, desc_max: 50, violation: P('56-1-1-人行道及行人穿越道停車(不含機車及騎樓)', '55-1-1-於人行道及行人穿越道臨時停車(不含機車及騎樓)'),
    tips: ['共 5 個步驟（注意事項 → 檢舉人 → 檢舉內容 → 檢核表 → 送出），換到下一頁時再點一次書籤。', '人機驗證是 Cloudflare 的勾選框，請自己勾。', '說明最多 50 字。'] },
  '宜蘭縣': { id: 'yilan', desc_max: 200, violation: P('人行道行人穿越道違規停車', '人行道行人穿越道臨時停車'),
    tips: ['打開表單後 10 分鐘內要送出（頁面的安全金鑰會失效），先把照片準備好再開表單；送出後 24 小時內要到信箱點認證連結。', '官方提醒這個系統是給電腦用的，用手機上傳可能出問題；不行的話改用電腦。', '日期只能選最近 7 天，時、分用下拉選單；地址一定要寫到門牌號碼（例如 283 號）。'] },
  '苗栗縣': { id: 'miaoli', vehicle: '汽車', datetime: 'YYYY-MM-DD HH:mm:ss', desc_max: 200, violation: P('人行道及行人穿越道停車', '人行道及行人穿越道臨時停車（機車及騎樓不在此限）'),
    tips: ['違規時間是一格，格式像「2026-12-16 14:32:00」，App 已經照這個格式給你。', '地點要寫路段和門牌，不能只寫座標。'] },
  '臺中市': { id: 'taichung', date: 'roc7', time: 'hhmm', vehicle: '一般', plate_type: '一般', desc_max: 200, violation: null,
    tips: ['日期是民國年 7 碼（例如 1151216）、時間是 4 碼（例如 1432），App 已經照這個格式給你。', '人機驗證是 Cloudflare 的勾選框，請自己勾；送出後 30 分鐘內要到信箱點認證連結。', '路段選單要選了行政區才會出現，書籤會自動再試兩次。'] },
  '彰化縣': { id: 'changhua', desc_max: 300, violation: P('人行道停車（第五十六條第一項第一款）', '人行道臨時停車（第五十五條第一項第一款）'),
    tips: ['進表單前要先勾「我已詳細閱讀並同意遵守」，請自己勾（書籤不勾同意）。', '違規項目是勾選框，書籤會勾違規的那一項，請確認只勾了一項。'] },
  '南投縣': { id: 'nantou', vehicle: '小客車', desc_max: 200, violation: null,
    tips: ['官方說明這個系統不支援手機和蘋果系統（建議用電腦的 Chrome）；用 iPhone 可能打不開或送不出，打不開時請改用電腦。', '表單要先按兩次「同意」才會出現，請自己按，再點書籤。', '只有 1 個檔案欄位（100 MB 內）：先在「檔案」App 把照片長按選「壓縮」變成一個 ZIP 再選檔。', '車種預設填「小客車」，不是的話請自己改。'] },
  '雲林縣': { id: 'yunlin', vehicle: '汽車', desc_max: 200, violation: P('人行道及行人穿越道停車', '人行道及行人穿越道臨時停車（機車及騎樓不在此限）'),
    tips: ['最多 2 個檔案、每個 20 MB。人機驗證是勾選式，請自己勾。'] },
  '嘉義市': { id: 'chiayicity', desc_max: 200, violation: null,
    tips: ['要先用 MyData（政府的身分驗證服務）登入才看得到表單；表單欄位還沒有人整理過，書籤會依欄位名稱盡量比對。'] },
  '嘉義縣': { id: 'chiayicounty', desc_max: 200, violation: P('在人行道、行人穿越道違規停車（不包含機車、騎樓）', '在人行道、行人穿越道臨時停車（不包含機車、騎樓）'),
    tips: ['日期是下拉選單（最近 7 天），時、分各一個下拉；說明必填。'] },
  '臺南市': { id: 'tainan', subject: true, desc_max: 200, violation: P('道交56-1-1汽車在騎樓以外之人行道、行人穿越道停車(不含騎樓與機車)', '道交55-1-1汽車在騎樓以外之人行道、行人穿越道臨時停車(不含騎樓與機車)'),
    tips: ['「主旨」必填，App 會用「違規事實＋車號」當主旨。', '違規路段要選了區域才會出現（可以打字搜尋），書籤會自動再試兩次。'] },
  '高雄市': { id: 'kaohsiung', vehicle: '汽車', datetime: 'YYYY-MM-DD HH:mm', desc_max: 200, violation: P('違規停車(特定地點)(第56條)', '違規臨時停車(第55條)'),
    tips: ['進表單前有 4 個勾選框（法令依據、應具備資料、違規事實認定、備註）要自己勾，再按「我要檢舉」。', '日期時間是一格，格式像「2026-12-16 14:32」，App 已經照這個格式給你。', '違規事實先選大類，細項選單要等一下才出現，請自己選「人行道」那一項。'] },
  '屏東縣': { id: 'pingtung', datetime: 'YYYY-MM-DD HH:mm', extra: { 'case.description': ['內容'] }, desc_max: 500, violation: P('(56-1-1)人行道、穿越道停車(不含騎樓機車)', '(55-1-1)人行道、穿越道臨時停車(不含騎樓機車)'),
    tips: ['日期時間是一格，格式像「2026-12-16 14:32」，只能選最近 7 天。', '「資料蒐集同意」請自己勾。'] },
  '花蓮縣': { id: 'hualien', date: 'dash', insecure_http: true, extra: { 'case.description': ['內容'] }, desc_max: 200,
    violation: { sidewalk_parking: '【限定4輪以上汽車】於人行道(非騎樓)停車 (第56條第1項第1款)', crosswalk_parking: '【限定4輪以上汽車】於行人穿越道(非騎樓) 停車(第56條第1項第1款)', sidewalk_temp_stop: '【限定4輪以上汽車】於人行道(非騎樓)臨時停車 (第55條第1項第1款)', crosswalk_temp_stop: '【限定4輪以上汽車】於行人穿越道(非騎樓) 臨時停車(第55條第1項第1款)' },
    towns: ['花蓮市', '吉安鄉', '壽豐鄉', '秀林鄉', '新城鄉', '光復鄉', '萬榮鄉', '瑞穗鄉', '鳳林鎮', '豐濱鄉', '玉里鎮', '卓溪鄉', '富里鄉'],
    tips: ['入口要先選鄉鎮市才會進表單；App 依你填的鄉鎮給你對應的網址（第三方資料）。', '違規項目是單選，書籤會點選違規的那一項。', '官方說明寫違停時間要到「秒」：請在「內容」最後補上秒數，或上傳畫面上有時間的照片。'] },
  '臺東縣': { id: 'taitung', extra: { 'case.description': ['內容'] }, desc_max: 200, violation: P('汽車駕駛人，於人行道及行人穿越道停車。(機車與騎樓除外)', '汽車駕駛人，在人行道及行人穿越道臨時停車。(機車與騎樓除外)'),
    tips: ['說明（內容）必填；不要用 %、& 這類符號。'] },
  '澎湖縣': { id: 'penghu', no_desc: true, desc_max: 200, violation: P('四輪以上汽車在騎樓外之人行道、行人穿越道臨時停車或停車', '四輪以上汽車在騎樓外之人行道、行人穿越道臨時停車或停車'),
    tips: ['「我同意」個資說明請自己勾。', '沒有說明欄，違規內容靠「違規項目」選單；檔案合計 30 MB 內。'] }
};

const F = (label, source, note) => (note ? { label, source, note } : { label, source });
function stepsFor(k, c, v) {
  const vf = v.violation_fields || {}, ch1 = ch[k] || {}, up = ch1.upload || {};
  const reporter = [F('姓名', 'profile.name'), F('身分證字號', 'profile.idNumber'), F('聯絡電話', 'profile.phone'), F('地址', 'profile.address'), F('電子信箱', 'profile.email')];
  const own = [];
  if (v.captcha !== false) own.push({ label: '驗證碼（人機驗證）', source: 'static', value: `請自己處理：${ch1.challenge || '依畫面'}` });
  if ((v.email_confirm || {}).required !== false && ch1.email_verify !== '無') own.push({ label: '認證信箱（Email 認證）', source: 'static', value: `請自己到信箱點連結：${ch1.email_verify || '依畫面'}` });
  const when = c.datetime ? [F('違規日期時間', 'case.time', `一格，格式 ${c.datetime}`)] : [F('違規日期', 'case.date', c.date === 'roc7' ? '民國年 7 碼' : undefined), F('違規時間', 'case.time', c.time === 'hhmm' ? '4 碼，例如 1432' : undefined)];
  const where = [];
  if (c.county_select) where.push(F('縣市', 'case.county'));
  if (vf.district_select !== false) where.push(F('行政區', 'case.districtLabel', '下拉選單'));
  if (vf.road_select) { where.push(F('路段', 'case.road', '下拉選單，選了行政區才出現')); where.push(F('巷弄號或地點備註', 'case.locationDetail')); }
  else where.push(F('違規地點', 'case.fullLocation'));
  const car = [];
  if (c.vehicle) car.push(F('車種', 'case.vehicleTypeLabel'));
  if (c.plate_type) car.push(F('車牌種類', 'case.plateTypeLabel'));
  car.push(...(vf.plate_fields === 2 ? [F('車號（前段）', 'case.plateFront'), F('車號（後段）', 'case.plateBack')] : [F('車號', 'case.plate')]));
  const what = [F('違規事實', 'case.violationLabel', c.violation ? '選單，選這一項' : '選單，書籤會找最像的一項')];
  if (c.subject) what.push(F('主旨', 'case.subject'));
  if (!c.no_desc) what.push(F('違規事實說明', 'case.description', `最多 ${c.desc_max} 字`));
  const limit = [up.max_files ? `最多 ${up.max_files} 個檔案` : '', up.max_file_mb ? `每個 ${up.max_file_mb} MB 內` : '', up.max_total_mb ? `合計 ${up.max_total_mb} MB 內` : ''].filter(Boolean).join('、');
  return [
    { title: '第 1 步：檢舉人資料', fields: reporter },
    { title: '第 2 步：違規內容', fields: [...when, ...where, ...car, ...what] },
    { title: '第 3 步：本人要做的事', fields: [...own, { label: '附件（上傳照片）', source: 'static', value: `從「檔案」選原始照片${limit ? `，${limit}` : ''}（${up.confidence || '第三方資料'}）。` }] }
  ];
}

const out = {};
for (const [k, c] of Object.entries(C)) {
  const v = iro[k];
  if (!v) throw new Error(`iroowu 資料沒有 ${k}`);
  const opts = (v.law_select || {}).options || [];
  if (c.violation) for (const [rid, label] of Object.entries(c.violation)) if (!opts.includes(label)) throw new Error(`${k} ${rid} 的選項「${label}」不在 iroowu 原文清單裡`);
  const ch1 = ch[k] || {};
  let url = v.form_url || v.url;
  if (!url) throw new Error(`${k} 沒有網址`);
  const e = {
    id: c.id, agency: v.police, status: 'trial', last_verified: v.verified_on || iro._meta.verified_on, url,
    url_check: { date: '2026-12-16', result: '不確定', note: '開發環境連不上或沒有實測這個網站，網址沿用第三方資料（iroowu 2026-09-26）。' },
    site_test: { date: null, how: '「我的 → 自動填表設定 → 官方網站實測」用假資料先試一次（每週實測 W12）', note: `${k}的欄位是第三方資料（iroowu，2026-09-26 查證）整理的，還沒在官方網站實測。書籤會盡量填，沒填到的欄位畫面會列出來；請逐欄核對再送出。` },
    auth_summary: `人機驗證：${ch1.challenge || (v.captcha ? '有' : '無')}；Email 認證：${ch1.email_verify || ((v.email_confirm || {}).required ? '有' : '無')}。驗證碼、認證連結、上傳照片、按送出都由你自己做。`,
    date_format: c.date || 'slash'
  };
  if (c.time) e.time_format = c.time;
  if (c.datetime) e.datetime_format = c.datetime;
  if (c.violation) e.violation_labels = c.violation;
  if (c.vehicle) e.vehicle_type_label = c.vehicle;
  if (c.plate_type) e.plate_type_label = c.plate_type;
  if (c.extra) e.extra_labels = c.extra;
  if (c.insecure_http || /^http:/.test(url)) e.insecure_http = true;
  if (c.towns) e.town_urls = Object.fromEntries(c.towns.map((t, i) => [t, url.replace(/violationtype_id=\d+/, `violationtype_id=${108 + i}`)]));
  e.description_max_length = c.desc_max;
  e.tips = c.tips;
  e.steps = stepsFor(k, c, v);
  e.known_gaps = v.gaps || [];
  e.sources = ['https://github.com/iroowu/traffic-violation-reporter', ...((v.sources || []).map(s => (typeof s === 'string' ? s : s.url)).filter(Boolean).slice(0, 2))];
  out[k] = e;
}
const doc = {
  _meta: {
    description: '臺北、桃園以外 18 個網頁表單縣市的「試用」自動填表規格（由 scripts/build-counties.mjs 產生，請不要手改）。每個縣市都還沒在官方網站實測；App 會顯示「尚未在官方網站確認、送出前請逐欄核對」。',
    source: `${SRC}（iroowu/traffic-violation-reporter，MIT 授權，作者查證日 2026-09-26）＋ prototype/data/channels.json（2026-12-16）`,
    generated: '2026-12-16',
    decision: '2026-12-16 使用者要求「全部縣市一次做」，原本「確認一個、開一個」（T65～T74）改成全部一起以試用開放；實測回報後再逐縣市改成「官方網站親自確認」。',
    next_verify: '2027-03-16'
  },
  jurisdictions: out
};
const text = JSON.stringify(doc, null, 2) + '\n';
const file = path.join(ROOT, OUT);
if (process.argv.includes('--check')) {
  const cur = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
  if (cur !== text) { console.error(`${OUT} 和產生結果不同，請執行 node scripts/build-counties.mjs`); process.exit(1); }
  console.log(`${OUT} 與產生結果一致（${Object.keys(out).length} 個縣市）`);
} else {
  fs.writeFileSync(file, text);
  console.log(`已寫出 ${OUT}（${Object.keys(out).length} 個縣市）`);
}
