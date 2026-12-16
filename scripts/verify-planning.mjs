#!/usr/bin/env node
/* 規劃流程驗證：重算步驟數 N、檢查每個步驟檔的格式、重算所有分數。
 * 用法：
 *   node scripts/verify-planning.mjs              檢查全部步驟
 *   node scripts/verify-planning.mjs --step S05   只檢查一個步驟
 *   node scripts/verify-planning.mjs --upto S07   檢查 S01 到 S07
 *   加上 --json 改成輸出 JSON
 * 格式規格見 docs/planning/FORMAT.md。只用 Node 內建模組，不需要安裝套件。 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const P = (...a) => path.join(ROOT, 'docs', 'planning', ...a);
const exists = f => fs.existsSync(f);
const readJSON = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const args = process.argv.slice(2);
const opt = k => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : null; };
const ONLY = opt('--step'), UPTO = opt('--upto'), AS_JSON = args.includes('--json');

const results = [];
const add = (step, check, ok, detail = '') => { results.push({ step, check, ok: !!ok, detail: String(detail || '') }); return !!ok; };
const num = id => Number(String(id).slice(1));
const near = (a, b, tol) => Math.abs(Number(a) - Number(b)) <= tol;
const round = (x, d) => Math.round(x * 10 ** d) / 10 ** d;

const ROLE_RE = /^(ORCH|ADV|IMP-R[1-3]|IMP-J|IMP-E[1-5]|IMP-F|CHK-[1-3]|OBS-[1-3])$/;
const FIELDS = ['步驟', '角色', '狀態', '日期', '輸入', '輸出', '子步驟數'];
const H2 = ['子步驟紀錄', '結果', '獨立驗證'];
const FORBIDDEN = /\b(fable|sonnet|opus|haiku)\b/i;

const manifest = readJSON(P('data', 'manifest.json'));
const N = manifest.N;
const steps = manifest.steps;
const inScope = id => (!ONLY || id === ONLY) && (!UPTO || num(id) <= num(UPTO));

/* ---------- 1. 步驟數 N ---------- */
{
  const f = manifest.N_formula;
  add('N', 'N = 迴圈前 + 迴圈 + 迴圈後', N === f.pre_loop + f.loop + f.post_loop, `${f.pre_loop} + ${f.loop} + ${f.post_loop} = ${f.pre_loop + f.loop + f.post_loop}，manifest 寫 ${N}`);
  add('N', '步驟清單數量 = N', steps.length === N, `清單 ${steps.length} 個，N = ${N}`);
  const idRe = new RegExp(manifest.id_format);
  add('N', '步驟編號格式與連號', steps.every((s, i) => idRe.test(s.id) && num(s.id) === i + 1), steps.map(s => s.id).join(' '));
  add('N', '迴圈次數 = 5', f.loop === 5, `loop = ${f.loop}`);
  const ic = manifest.implement_count;
  add('N', '實作人數 = 讀規則 + 判斷 + 執行 + 最終', manifest.roles.IMP === ic.readers + ic.judge + ic.executors + ic.final_writer, ic.expression);
  const roleCount = {};
  for (const s of steps) for (const fl of s.files) { const k = fl.role.replace(/-.*/, ''); roleCount[k] = roleCount[k] || new Set(); roleCount[k].add(fl.role); }
  for (const [k, n] of Object.entries(manifest.roles)) add('N', `角色 ${k} 人數 = ${n}`, (roleCount[k] ? roleCount[k].size : 0) === n, `步驟清單裡的 ${k}：${roleCount[k] ? [...roleCount[k]].join('、') : '無'}`);
}

/* ---------- 2. 步驟檔格式 ---------- */
function parseStepFile(rel) {
  const t = fs.readFileSync(P(rel), 'utf8').replace(/\r\n/g, '\n');
  const lines = t.split('\n');
  const out = { text: t, h1: lines[0], table: [], h2: [], substeps: [], fields: {} };
  let i = 1;
  while (i < lines.length && !lines[i].startsWith('|')) i++;
  while (i < lines.length && lines[i].startsWith('|')) { out.table.push(lines[i]); i++; }
  for (const row of out.table.slice(2)) { const c = row.split('|').slice(1, -1).map(x => x.trim()); if (c.length === 2) out.fields[c[0]] = c[1]; }
  out.fieldOrder = out.table.slice(2).map(r => r.split('|')[1].trim());
  let sec = null;
  for (const ln of lines) {
    const m = ln.match(/^## (.+)$/);
    if (m) { sec = m[1].trim(); out.h2.push(sec); continue; }
    if (sec === '子步驟紀錄') { const s = ln.match(/^(\d+)\. \S/); if (s) out.substeps.push(Number(s[1])); }
  }
  return out;
}
const formatIssues = {};
function checkStepFile(step, fl) {
  const key = `${step.id}:${fl.file}`;
  const fail = (check, ok, detail) => { if (!add(step.id, `${fl.file}：${check}`, ok, detail)) formatIssues[key] = (formatIssues[key] || 0) + 1; return ok; };
  if (!fail('檔案存在', exists(P(fl.file)), P(fl.file))) return null;
  const s = parseStepFile(fl.file);
  const h1 = s.h1.match(/^# (S\d{2})｜(.+)｜(\S+)$/);
  fail('第一行格式「# 步驟｜標題｜角色」', !!h1, s.h1);
  if (h1) { fail('第一行的步驟編號', h1[1] === step.id, h1[1]); fail('第一行的角色', h1[3] === fl.role && ROLE_RE.test(h1[3]), h1[3]); }
  fail('表格標題列', s.table[0] === '| 欄位 | 內容 |' && /^\|-+\|-+\|$/.test(s.table[1] || ''), s.table[0]);
  fail('表格欄位與順序', JSON.stringify(s.fieldOrder) === JSON.stringify(FIELDS), s.fieldOrder.join('、'));
  fail('步驟欄 = 步驟 / N', s.fields['步驟'] === `${step.id} / N=${N}`, s.fields['步驟']);
  fail('角色欄', s.fields['角色'] === fl.role, s.fields['角色']);
  fail('狀態欄 = 完成', s.fields['狀態'] === '完成', s.fields['狀態']);
  fail('日期欄格式', /^\d{4}-\d{2}-\d{2}$/.test(s.fields['日期'] || ''), s.fields['日期']);
  const k = Number(s.fields['子步驟數']);
  fail('子步驟數是正整數', Number.isInteger(k) && k > 0, s.fields['子步驟數']);
  fail('子步驟紀錄 = 1..k 連號', s.substeps.length === k && s.substeps.every((n, i) => n === i + 1), `宣告 ${k}，實際 ${s.substeps.length}（${s.substeps.join(',')}）`);
  fail('二級標題依序為子步驟紀錄、結果、獨立驗證', JSON.stringify(s.h2) === JSON.stringify(H2), s.h2.join('、'));
  fail('沒有出現模型名稱', !FORBIDDEN.test(s.text), (s.text.match(FORBIDDEN) || [''])[0]);
  return { ...s, declared: k };
}
const parsed = {};
for (const st of steps) if (inScope(st.id)) for (const fl of st.files) parsed[fl.file] = checkStepFile(st, fl);

/* ---------- 3. 資料檔 ---------- */
const D = (...a) => P('data', ...a);
const has = (step, rel) => add(step, `資料檔 ${rel} 存在`, exists(D(rel)), rel) ? readJSON(D(rel)) : null;
const isStr = x => typeof x === 'string' && x.trim().length > 0;
const contiguous = (ids, prefix, width) => ids.every((id, i) => id === `${prefix}${String(i + 1).padStart(width, '0')}`);

let criteria = null;
const weights = () => Object.fromEntries(criteria.criteria.map(c => [c.id, c.weight]));
const totalOf = scores => round(criteria.criteria.reduce((a, c) => a + c.weight * scores[c.id] * 20, 0), 2);
const weakestOf = scores => criteria.criteria.reduce((best, c) => { const gap = c.weight * (5 - scores[c.id]); return !best || gap > best.gap + 1e-12 ? { id: c.id, gap } : best; }, null).id;

const checkers = {
  S01() {
    const q = has('S01', 'questionnaire.json'); if (!q) return;
    const ids = q.questions.map(x => x.id);
    add('S01', '題號 Q01 起連號', contiguous(ids, 'Q', 2), `${ids[0]}…${ids[ids.length - 1]}`);
    add('S01', 'count = 題目數', q.count === ids.length, `count ${q.count}，題目 ${ids.length}`);
    add('S01', '每題都有回答與依據', q.questions.every(x => isStr(x.answer) && ['使用者已回答', '建議值（採用）', '本次指示'].includes(x.basis) && isStr(x.evidence)));
    add('S01', '依據分類加總 = 題目數', Object.values(q.by_basis).reduce((a, b) => a + b, 0) === ids.length, JSON.stringify(q.by_basis));
    const md = parsed['steps/S01-requirements.md'];
    if (md) add('S01', '步驟檔列出每一題', ids.every(id => md.text.includes(id)));
  },
  S02() {
    const a = has('S02', 'audit.json'); if (!a) return;
    add('S02', 'commit 是 40 碼', /^[0-9a-f]{40}$/.test(a.commit), a.commit);
    let bad = [];
    for (const f of a.files) {
      try {
        const buf = execFileSync('git', ['show', `${a.commit}:${f.path}`], { cwd: ROOT, maxBuffer: 64 * 1024 * 1024 });
        const sha = crypto.createHash('sha256').update(buf).digest('hex');
        const lines = buf.toString('utf8').split('\n').length - (buf.toString('utf8').endsWith('\n') ? 1 : 0);
        if (sha !== f.sha256 || lines !== f.lines) bad.push(f.path);
      } catch (e) { bad.push(f.path + '（讀不到）'); }
    }
    add('S02', `${a.files.length} 個檔案的雜湊值與行數和該 commit 相符`, bad.length === 0, bad.join('、'));
    const fs_ = a.features.map(x => x.status);
    add('S02', '功能狀態只用 完成／部分／未做', fs_.every(s => ['完成', '部分', '未做'].includes(s)));
    add('S02', '功能統計加總正確', ['完成', '部分', '未做'].reduce((n, s) => n + (a.feature_summary[s] || 0), 0) === a.features.length && ['完成', '部分', '未做'].every(s => (a.feature_summary[s] || 0) === fs_.filter(x => x === s).length), JSON.stringify(a.feature_summary));
    add('S02', '缺口編號 A01 起連號', contiguous(a.gaps.map(g => g.id), 'A', 2));
  },
  S03() {
    const r = has('S03', 'rules-candidates.json'); if (!r) return;
    add('S03', '來源編號連號且都有網址', contiguous(r.sources.map(s => s.id), 'SRC-', 2) && r.sources.every(s => /^https:\/\//.test(s.url)));
    const gh = r.sources.filter(s => s.kind === 'github');
    add('S03', 'GitHub 來源至少 3 個，且都附 40 碼 commit', gh.length >= 3 && gh.every(s => /^https:\/\/github\.com\/[^/]+\/[^/]+/.test(s.url) && /^[0-9a-f]{40}$/.test(s.commit || '')), `${gh.length} 個`);
    add('S03', '規則集不只一組（≥ 2）', r.rule_sets.length >= 2, `${r.rule_sets.length} 組`);
    const srcIds = new Set(r.sources.map(s => s.id));
    add('S03', '每組規則都有來源、至少 3 條、編號正確', r.rule_sets.every(rs => /^RS-[A-Z]$/.test(rs.id) && rs.source_ids.length && rs.source_ids.every(x => srcIds.has(x)) && rs.rules.length >= 3 && rs.rules.every((x, i) => x.id === `${rs.id}-${String(i + 1).padStart(2, '0')}` && isStr(x.text))));
  },
  S04() {
    const cand = exists(D('rules-candidates.json')) ? readJSON(D('rules-candidates.json')) : null;
    for (const n of [1, 2, 3]) {
      const r = has('S04', `readings/R${n}.json`); if (!r) continue;
      add('S04', `R${n} 的讀者代號`, r.reader === `IMP-R${n}`, r.reader);
      if (cand) {
        const want = cand.rule_sets.flatMap(rs => rs.rules.map(x => x.id)).sort();
        const got = r.rule_sets.flatMap(rs => rs.rules.map(x => x.id)).sort();
        add('S04', `R${n} 讀過每一條候選規則`, JSON.stringify(want) === JSON.stringify(got), `候選 ${want.length} 條，讀了 ${got.length} 條`);
      }
      add('S04', `R${n} 每條都有判斷與解讀`, r.rule_sets.every(rs => rs.rules.every(x => typeof x.applies === 'boolean' && isStr(x.interpretation))));
    }
  },
  S05() {
    const rules = has('S05', 'rules.json');
    criteria = has('S05', 'criteria.json');
    const gaps = has('S05', 'gaps.json');
    if (rules) {
      add('S05', '定案規則集不只一組（≥ 2）', rules.rule_sets.length >= 2, `${rules.rule_sets.length} 組`);
      add('S05', '規則編號格式正確且不重複', (() => { const ids = rules.rule_sets.flatMap(rs => rs.rules.map(x => x.id)); return ids.length === new Set(ids).size && rules.rule_sets.every(rs => rs.rules.every(x => x.id.startsWith(rs.id + '-'))); })());
      add('S05', '三位讀者一致度在 0–3', rules.rule_sets.every(rs => rs.rules.every(x => Number.isInteger(x.reader_agreement) && x.reader_agreement >= 0 && x.reader_agreement <= 3)));
    }
    if (criteria) {
      const c = criteria.criteria, n = c.length;
      add('S05', '門檻編號 G1 起連號', criteria.gates.every((g, i) => g.id === `G${i + 1}` && isStr(g.text)));
      add('S05', '準則編號 C1 起連號、排名 1..n 不重複', c.every((x, i) => x.id === `C${i + 1}`) && JSON.stringify(c.map(x => x.rank).sort((a, b) => a - b)) === JSON.stringify(c.map((_, i) => i + 1)));
      const expect = r => criteria.method === 'ROC' ? (1 / n) * Array.from({ length: n - r + 1 }, (_, k) => 1 / (r + k)).reduce((a, b) => a + b, 0) : criteria.method === 'RS' ? (n + 1 - r) / (n * (n + 1) / 2) : NaN;
      add('S05', `權重依 ${criteria.method} 公式重算相符`, c.every(x => near(x.weight, expect(x.rank), 5e-5)), c.map(x => `${x.id}:${x.weight}/${round(expect(x.rank), 4)}`).join(' '));
      add('S05', '權重加總 = 1', near(c.reduce((a, x) => a + x.weight, 0), 1, 1e-3));
      add('S05', '達標門檻在 0–100', criteria.threshold > 0 && criteria.threshold <= 100, criteria.threshold);
    }
    if (gaps && criteria && rules) {
      const rsIds = new Set(rules.rule_sets.map(x => x.id));
      add('S05', '落差課題編號連號', contiguous(gaps.gaps.map(g => g.id), 'GAP-', 2), `${gaps.gaps.length} 題`);
      add('S05', '每題都在兩組以上的規則之間', gaps.gaps.every(g => g.between.length >= 2 && g.between.every(x => rsIds.has(x))));
      const bad = [];
      for (const g of gaps.gaps) {
        for (const o of g.options) { if (!criteria.criteria.every(c => [1, 2, 3, 4, 5].includes(o.scores[c.id])) || !near(o.total, totalOf(o.scores), 0.011)) bad.push(`${g.id}${o.id}`); }
        const best = g.options.reduce((b, o) => !b || totalOf(o.scores) > totalOf(b.scores) + 1e-9 ? o : b, null);
        if (best.id !== g.decision) bad.push(`${g.id} 決定應為 ${best.id}`);
      }
      add('S05', '每個選項的總分重算相符，決定 = 最高分', bad.length === 0, bad.join('、'));
    }
  },
  S06() {
    const s = has('S06', 'step-suggestions.json'); if (!s) return;
    add('S06', '建議編號連號', contiguous(s.suggestions.map(x => x.id), 'X', 2), `${s.suggestions.length} 條`);
    add('S06', '採用的建議都指定落在哪一步，且步驟存在', s.suggestions.every(x => typeof x.adopted === 'boolean' && isStr(x.reason) && (!x.adopted || steps.some(st => st.id === x.where))));
  },
  checkStep(stepId, n) {
    const c = has(stepId, `checks/CHK-${n}.json`);
    if (c) {
      add(stepId, `CHK-${n} 欄位齊全`, c.check === `CHK-${n}` && c.step === stepId && isStr(c.standard) && Array.isArray(c.issues));
      // 檢查者另外獨立重評時（independent_total），兩個分數都要達到門檻才算達標
      const indep = typeof c.independent_total === 'number' ? c.independent_total : null;
      // 檢查者有逐一判定門檻（gates）時，門檻全過才算達標
      const gatesOk = c.gates ? Object.values(c.gates).every(Boolean) : true;
      add(stepId, `CHK-${n} 是否達標 = 分數 ≥ 門檻${indep != null ? '，且獨立重評 ≥ 門檻' : ''}${c.gates ? '，且門檻全過' : ''}`, c.pass === (gatesOk && c.score >= c.threshold && (indep == null || indep >= c.threshold)), `${c.score}${indep != null ? '、' + indep : ''} / ${c.threshold}`);
      if (c.scores && criteria) add(stepId, `CHK-${n} 自評分數重算相符`, near(c.score, totalOf(c.scores), 0.011), `${c.score} / ${totalOf(c.scores)}`);
      if (indep != null && criteria && c.independent_scores) add(stepId, `CHK-${n} 獨立重評的總分重算相符`, near(indep, totalOf(c.independent_scores), 0.011), `${indep} / ${totalOf(c.independent_scores)}`);
      if (criteria) add(stepId, `CHK-${n} 用的門檻 = criteria.json`, c.threshold === criteria.threshold, c.threshold);
    }
    const r = has(stepId, `reviews/ADV-${n}.json`);
    if (r) add(stepId, `ADV-${n} 審查欄位齊全`, r.review === `ADV-${n}` && r.check === `CHK-${n}` && typeof r.agree === 'boolean' && Array.isArray(r.notes));
    const o = has(stepId, `observations/OBS-${n}.json`);
    if (o) {
      add(stepId, `OBS-${n} 欄位齊全`, o.observer === `OBS-${n}` && o.step === stepId && Array.isArray(o.records));
      const covered = new Set(o.records.map(x => x.file));
      const expected = steps.filter(st => num(st.id) <= num(stepId)).flatMap(st => st.files.map(f => f.file)).filter(f => !f.includes(`observation-${n}`));
      add(stepId, `OBS-${n} 記錄到目前為止的每一個步驟檔`, expected.every(f => covered.has(f)), expected.filter(f => !covered.has(f)).join('、'));
      const wrong = [];
      for (const rec of o.records) {
        const p = exists(P(rec.file)) ? parseStepFile(rec.file) : null;
        if (!p) { wrong.push(rec.file + '（不存在）'); continue; }
        if (rec.counted_substeps !== p.substeps.length || rec.declared_substeps !== Number(p.fields['子步驟數'])) wrong.push(rec.file);
        if (rec.pass !== (rec.format_ok && rec.declared_substeps === rec.counted_substeps)) wrong.push(rec.file + '（及格判定）');
      }
      add(stepId, `OBS-${n} 數的子步驟數和實際相符`, wrong.length === 0, wrong.join('、'));
      add(stepId, `OBS-${n} 不及格人數 = 紀錄裡不及格的數量`, o.fail_count === o.records.filter(x => !x.pass).length, o.fail_count);
    }
  },
  iteration(stepId, i) {
    const p = has(stepId, `iterations/V${i}-plan.json`);
    const s = has(stepId, `iterations/V${i}-score.json`);
    if (p) {
      add(stepId, `V${i} 規劃欄位齊全`, p.id === `V${i}` && p.step === stepId && p.executor === `IMP-E${i}` && isStr(p.summary) && Array.isArray(p.decisions) && Array.isArray(p.roadmap) && p.roadmap.length > 0);
      if (i === 1) add(stepId, 'V1 不需要回應上一輪', p.addresses === null);
      else if (exists(D(`iterations/V${i - 1}-score.json`))) { const prev = readJSON(D(`iterations/V${i - 1}-score.json`)); add(stepId, `V${i} 針對 V${i - 1} 的最弱項（${prev.weakest}）改進`, p.addresses === prev.weakest, p.addresses); }
    }
    if (s && criteria) {
      add(stepId, `V${i} 每個門檻都有判定`, criteria.gates.every(g => typeof s.gates[g.id] === 'boolean'));
      add(stepId, `V${i} 每個準則都有 1–5 分與理由`, criteria.criteria.every(c => [1, 2, 3, 4, 5].includes(s.scores[c.id]) && isStr(s.justification[c.id])));
      add(stepId, `V${i} 總分重算相符`, near(s.total, totalOf(s.scores), 0.011), `${s.total} / ${totalOf(s.scores)}`);
      add(stepId, `V${i} 最弱項重算相符`, s.weakest === weakestOf(s.scores), `${s.weakest} / ${weakestOf(s.scores)}`);
    }
  },
  S13() {
    this.checkStep('S13', 2);
    if (!criteria) return;
    const vs = [1, 2, 3, 4, 5].map(i => exists(D(`iterations/V${i}-score.json`)) ? readJSON(D(`iterations/V${i}-score.json`)) : null);
    if (vs.some(v => !v)) return add('S13', '五輪評分都在', false);
    const ok = vs.filter(v => Object.values(v.gates).every(Boolean));
    const best = ok.reduce((b, v) => !b || totalOf(v.scores) > totalOf(b.scores) + 1e-9 ? v : b, null);
    const c = exists(D('checks/CHK-2.json')) ? readJSON(D('checks/CHK-2.json')) : {};
    add('S13', 'CHK-2 選出的最佳迭代 = 門檻全過且總分最高', best && c.best === best.id, `應為 ${best && best.id}，寫 ${c.best}`);
    add('S13', 'CHK-2 分數 = 最佳迭代總分', best && near(c.score, totalOf(best.scores), 0.011), `${c.score} / ${best && totalOf(best.scores)}`);
  },
  S14() {
    const f = has('S14', 'final-plan.json'); if (!f) return;
    const c2 = exists(D('checks/CHK-2.json')) ? readJSON(D('checks/CHK-2.json')) : {};
    add('S14', '最終規劃依據 = 最佳迭代', f.based_on === c2.best, `${f.based_on} / ${c2.best}`);
    const ids = f.tasks.map(t => t.id);
    add('S14', '任務編號 T01 起連號，task_count = 任務數', contiguous(ids, 'T', 2) && f.task_count === ids.length, `${f.task_count} / ${ids.length}`);
    const mIds = new Set(f.milestones.map(m => m.id));
    const rules = exists(D('rules.json')) ? new Set(readJSON(D('rules.json')).rule_sets.flatMap(rs => rs.rules.map(x => x.id))) : new Set();
    const crit = criteria ? new Set(criteria.criteria.map(x => x.id)) : new Set();
    const bad = f.tasks.filter(t => !mIds.has(t.milestone) || !t.rules.length || !t.rules.every(r => rules.has(r)) || !t.criteria.every(x => crit.has(x)) || !isStr(t.acceptance) || !isStr(t.verify) || !t.depends_on.every(d => ids.includes(d) && num(d.slice(0)) < num(t.id))).map(t => t.id);
    add('S14', '每個任務的里程碑、規則、準則、驗收、驗證、相依都正確（相依只能指向前面的任務）', bad.length === 0, bad.join('、'));
  },
  S15() { this.checkStep('S15', 3); },
  S16() {
    const f = has('S16', 'final-score.json'); if (!f) return;
    const c3 = exists(D('checks/CHK-3.json')) ? readJSON(D('checks/CHK-3.json')) : {};
    add('S16', '最終分數用的是 CHK-3 分數', near(f.chk3_score, c3.score, 0.011), `${f.chk3_score} / ${c3.score}`);
    add('S16', '最終分數 = CHK-3 − 2 × 格式問題數', near(f.final_score, f.chk3_score - 2 * f.format_issues, 0.011), `${f.final_score}`);
    const g3 = c3.gates ? Object.values(c3.gates).every(Boolean) : true;
    if (criteria) add('S16', '是否達標 = 最終分數 ≥ 門檻（且 CHK-3 門檻全過）', f.pass === (g3 && f.final_score >= criteria.threshold) && f.threshold === criteria.threshold, `${f.final_score} / ${criteria.threshold}`);
    add('S16', '格式問題數 = 驗證程式數到的 S01～S15 格式問題數', f.format_issues === fmtCount, `${f.format_issues} / ${fmtCount}`);
  },
  S17() {}
};
// criteria 會被後面的步驟用到：範圍外也先讀進來
if (exists(D('criteria.json'))) criteria = readJSON(D('criteria.json'));
// S16 要知道 S01～S15 的格式問題數：不論檢查範圍，S01～S15 的步驟檔都先檢查格式（只計數，不列入結果）
const fmtCount = (() => {
  let n = 0;
  for (const st of steps) if (num(st.id) <= 15) for (const fl of st.files) {
    if (parsed[fl.file] !== undefined) { n += formatIssues[`${st.id}:${fl.file}`] || 0; continue; }
    const before = results.length; checkStepFile(st, fl); n += results.slice(before).filter(r => !r.ok).length; results.length = before;
  }
  return n;
})();
for (const st of steps) {
  if (!inScope(st.id)) continue;
  const n = num(st.id);
  if (checkers[st.id]) checkers[st.id].call(checkers);
  else if (st.id === 'S07') checkers.checkStep('S07', 1);
  else if (n >= 8 && n <= 12) checkers.iteration(st.id, n - 7);
}

/* ---------- 輸出 ---------- */
const failed = results.filter(r => !r.ok);
const byStep = {};
for (const r of results) { byStep[r.step] = byStep[r.step] || { pass: 0, fail: 0 }; byStep[r.step][r.ok ? 'pass' : 'fail']++; }
if (AS_JSON) {
  console.log(JSON.stringify({ N, scope: ONLY || (UPTO ? `S01-${UPTO}` : 'all'), total: results.length, failed: failed.length, format_issues_S01_S15: fmtCount, by_step: byStep, results }, null, 1));
} else {
  console.log(`規劃驗證　N = ${N}　範圍：${ONLY || (UPTO ? `S01–${UPTO}` : '全部')}`);
  for (const [step, c] of Object.entries(byStep)) console.log(`${c.fail ? '✗' : '✓'} ${step}　通過 ${c.pass}　未通過 ${c.fail}`);
  for (const r of failed) console.log(`  ✗ [${r.step}] ${r.check}${r.detail ? '　→ ' + r.detail : ''}`);
  console.log(`\n共 ${results.length} 項檢查，未通過 ${failed.length} 項；S01–S15 格式問題 ${fmtCount} 個。`);
}
process.exit(failed.length ? 1 : 0);
