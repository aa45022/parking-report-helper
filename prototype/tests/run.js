/* 一次跑完全部測試（npm test）。每一類各自執行，最後一行列出所有類別與結果。
 * npm test -- --self-check：故意在記憶體裡塞入假的電話欄位，確認「不可違反原則」檢查會失敗。 */
const { spawnSync } = require('child_process');
const path = require('path');

const CATEGORIES = [
  ['可檢舉判斷', 'rules.test.js'],
  ['7 天期限', 'dates.test.js'],
  ['加密存取', 'crypto.test.js'],
  ['照片刪除', 'photos.test.js'],
  ['位置文字解析', 'location.test.js'],
  ['檢舉單欄位', 'report.test.js'],
  ['自動填表', 'autofill.test.js'],
  ['App 完整流程', 'app-flow.test.js'],
  ['版本號三處一致', 'version.test.js'],
  ['不可違反原則', 'principles.test.js'],
  ['個資保存與清除', 'privacy-store.test.js'],
  ['只拍照流程', 'quick-flow.test.js'],
  ['縣市官方管道', 'channels.test.js'],
  ['計時與達標', 'metrics.test.js'],
  ['欄位分類與補填', 'fields.test.js'],
  ['成案率與檢舉單檢查', 'outcomes.test.js'],
  ['資料治理與縣市擴充', 'governance.test.js'],
  ['名詞表', 'glossary.test.js'],
  ['全部縣市試用', 'counties.test.js'],
];

const failed = [];
let total = 0;
for (const [name, file] of CATEGORIES) {
  console.log(`\n【${name}】${file}`);
  const r = spawnSync(process.execPath, [path.join(__dirname, file), ...process.argv.slice(2)], { encoding: 'utf8' });
  const out = (r.stdout || '') + (r.stderr || '');
  process.stdout.write(out);
  const pass = (out.match(/✓/g) || []).length, fail = (out.match(/✗/g) || []).length;
  total += pass + fail;
  if (r.status !== 0 || fail > 0 || pass === 0) failed.push(name);
}

const names = CATEGORIES.map(c => c[0]).join('、');
if (failed.length) {
  console.log(`\n未通過：${failed.join('、')}（共 ${CATEGORIES.length} 類，${failed.length} 類有問題）`);
  process.exitCode = 1;
} else {
  console.log(`\n全部通過：${names}（共 ${CATEGORIES.length} 類、${total} 項）`);
}
