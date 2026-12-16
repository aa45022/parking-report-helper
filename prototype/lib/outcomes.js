/* 處理結果與成效：成案率、7 天內送出率、記錄結果點擊次數（SC7）、月報；以及檢舉單能不能產生（7 天期限、照片張數、9 項實名資料）。
 * 只做計算，不讀寫手機裡的資料，也不做網路連線。月報只有數字，不含個人資料。 */
(function (root) {
  'use strict';
  const dayDiff = (root.PRH && root.PRH.dayDiff) || require('./dates.js').dayDiff;
  const pct = (a, b) => b ? Math.round(a / b * 100) : null;
  const taipeiDate = iso => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei' }).format(new Date(iso));
  const RESULTS = ['cited', 'warned', 'not_cited'];

  /* 成案率＝已舉發 ÷（已舉發＋勸導＋不舉發）；等待中（還沒有結果）不算；分母是 0 時 pct＝null（畫面顯示「—」） */
  function caseRate(cases) {
    const done = (cases || []).filter(c => RESULTS.includes(c.result));
    const cited = done.filter(c => c.result === 'cited').length;
    return { cited, total: done.length, pct: pct(cited, done.length) };
  }
  /* 7 天內送出率＝送出日距違規日不超過 6 天的件數 ÷ 已送出件數；違規當天算第 1 天（第 7 天算、第 8 天不算） */
  function sevenDayRate(cases) {
    const sent = (cases || []).filter(c => c.status === 'submitted' && c.submission && c.submission.submittedAt && c.form && c.form.date);
    const ok = sent.filter(c => { const d = dayDiff(c.form.date, taipeiDate(c.submission.submittedAt)); return d >= 0 && d <= 6; }).length;
    return { ok, total: sent.length, pct: pct(ok, sent.length) };
  }
  /* SC7：記錄結果（案件頁→記錄結果→點選結果→完成）3 次點擊以內 */
  const RECORD_TAPS_TARGET = 3;
  const recordTapsOk = n => n != null && n <= RECORD_TAPS_TARGET;

  /* 月報（只有數字）：month＝'2026-12'；metricsOf(c) 回傳 lib/metrics.js 的 evaluateMetrics 結果 */
  function monthStats(cases, month, metricsOf) {
    const cs = (cases || []).filter(c => c.form && (c.form.date || '').startsWith(month));
    const rs = cs.map(c => ({ c, r: metricsOf(c) }));
    const avg = (pick, okKey) => {
      const xs = rs.filter(x => pick(x) != null);
      if (!xs.length) return null;
      const v = xs.reduce((a, x) => a + pick(x), 0) / xs.length;
      return { avg: Math.round(v * 10) / 10, n: xs.length, ok: okKey ? xs.filter(x => okKey(x)).length : null };
    };
    return {
      month, count: cs.length, rate: caseRate(cs), seven: sevenDayRate(cs),
      app: avg(x => x.r.appSec, x => x.r.appOk), submit: avg(x => x.r.submitMin, x => x.r.submitOk), loc: avg(x => x.r.locSec, x => x.r.locOk),
      manual: avg(x => x.c.metrics && x.c.metrics.start ? x.r.manual : null, x => x.r.manualOk),
      taps: avg(x => x.c.metrics && x.c.metrics.start ? x.r.taps : null),
      record: avg(x => x.c.resultTaps != null ? x.c.resultTaps : null, x => recordTapsOk(x.c.resultTaps)),
    };
  }
  /* 這個月有沒有任一項平均超過目標（SC1 90 秒、SC2 5 分鐘、SC5 3 項、SC7 3 次） */
  function overTarget(st) {
    return !!((st.app && st.app.avg > 90) || (st.submit && st.submit.avg > 5) || (st.manual && st.manual.avg > 3) || (st.record && st.record.avg > RECORD_TAPS_TARGET));
  }
  function prevMonth(month) { const [y, m] = month.split('-').map(Number); return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`; }
  function monthlyReport(cases, month, metricsOf) {
    const st = monthStats(cases, month, metricsOf), pv = monthStats(cases, prevMonth(month), metricsOf);
    const r = st.rate, s7 = st.seven, L = [`【月報 ${month}】（只有數字，不含個人資料）`, `案件：${st.count} 件；有處理結果 ${r.total} 件`];
    L.push(`成案率：${r.pct == null ? '—' : r.pct + '%'}（${r.cited}／${r.total}，目標 80%）`);
    L.push(`7 天內送出率：${s7.pct == null ? '—' : s7.pct + '%'}（${s7.ok}／${s7.total}，目標 100%）`);
    const line = (name, x, unit, target, faster) => x ? `${name}：平均 ${x.avg} ${unit}（目標 ${target} ${unit}，${x.avg <= target ? (faster || '少') + ' ' + Math.round((target - x.avg) * 10) / 10 : '多 ' + Math.round((x.avg - target) * 10) / 10} ${unit}）${x.ok != null ? `；達標 ${x.ok}／${x.n} 件` : ''}` : `${name}：還沒有資料`;
    L.push(line('SC1 App 內操作', st.app, '秒', 90, '快'));
    L.push(line('SC2 送出流程', st.submit, '分鐘', 5, '快'));
    L.push(line('SC4 地點確認', st.loc, '秒', 30, '快'));
    L.push(line('SC5 手動輸入', st.manual, '項', 3));
    L.push(line('SC7 記錄結果點擊', st.record, '次', RECORD_TAPS_TARGET));
    L.push(st.taps ? `點擊次數：平均 ${st.taps.avg} 下${pv.taps ? `（上個月 ${pv.taps.avg} 下，${st.taps.avg <= pv.taps.avg ? '減少' : '增加'} ${Math.round(Math.abs(st.taps.avg - pv.taps.avg) * 10) / 10} 下）` : '（上個月沒有資料）'}` : '點擊次數：還沒有資料');
    L.push('SC6 補填欄位數：看每週實測 W01、W02、W08 的回報');
    if (overTarget(st) && overTarget(pv)) L.push('建議安排省時修正（T75）：連續兩個月有項目超過目標');
    return L.join('\n');
  }

  /* ---------- 檢舉單能不能產生 ----------
   * x = { state（yes／warn）, daysLeft, photos:[{ takenAt, addedAt }], isSample }
   * 回傳 { block：不能產生的原因, warn：強烈提醒 } */
  function caseChecks(x) {
    const block = [], warn = [];
    if (x.daysLeft != null && x.daysLeft < 0) block.push('已超過 7 天期限（違規當天算第 1 天），不能產生檢舉單');
    if (!x.isSample && x.state === 'yes' && (x.photos || []).length < 2) block.push('停車至少要 2 張照片：拍到車牌、人行道或斑馬線、駕駛座');
    if (!x.isSample && x.state === 'warn') {
      const ts = (x.photos || []).map(p => Date.parse(p.takenAt || '') || p.addedAt).filter(Boolean).sort((a, b) => a - b);
      if (ts.length < 2 || ts[ts.length - 1] - ts[0] < 180000) warn.push('臨時停車最好有相隔 3 分鐘以上的兩張照片（看得出不是短暫停靠），否則常被勸導');
    }
    return { block, warn };
  }
  /* RS-B-03 的 9 項實名資料：姓名、身分證字號、住址、電話、違規地點、日期、時間（到分）、違規事實、車牌號碼。Email 不在 9 項裡，另外提醒 */
  function missingNine(p, f, violation) {
    const miss = [];
    if (!(p.name || '').trim()) miss.push('姓名');
    if (!(p.idNumber || '').trim()) miss.push('身分證字號');
    if (!(p.address || '').trim()) miss.push('住址');
    if (!(p.phone || '').trim()) miss.push('電話');
    if (!(f.county && f.road)) miss.push('違規地點');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(f.date || '')) miss.push('違規日期');
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(f.time || '')) miss.push('違規時間（要到分鐘）');
    if (!(violation || '').trim()) miss.push('違規事實');
    if (!(f.plate || '').trim()) miss.push('車牌號碼');
    return { miss, emailMissing: !(p.email || '').trim() };
  }

  const api = { caseRate, sevenDayRate, RECORD_TAPS_TARGET, recordTapsOk, monthStats, monthlyReport, caseChecks, missingNine, taipeiDate };
  root.PRH = Object.assign(root.PRH || {}, api);
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
