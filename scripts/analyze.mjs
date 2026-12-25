// Quarterly downloads vs DDOG revenue growth. Writes data/analysis.json and prints the results.
import fs from 'node:fs';
const csv = f => { const [h, ...r] = fs.readFileSync(f, 'utf8').trim().replace(/"/g, '').split(/\r?\n/).map(l => l.split(',')); return r.map(x => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };
const qOf = d => d.slice(0, 4) + 'Q' + Math.ceil(+d.slice(5, 7) / 3);
const quarters = []; for (let y = 2015; y <= 2026; y++) for (let q = 1; q <= 4; q++) quarters.push(`${y}Q${q}`);
const shift = (q, n) => quarters[quarters.indexOf(q) + n];

// npm logs zero for every package on a few outage days; leave those days out of the averages.
const reg = csv('data/npm_registry_total_daily.csv'), outage = new Set(reg.filter(r => +r.downloads === 0).map(r => r.date));
const NPM = ['dd-trace', '@datadog/browser-rum', '@datadog/browser-logs', '@datadog/datadog-ci', '@datadog/datadog-api-client', 'datadog-lambda-js', '@datadog/mobile-react-native'];
const PYPI = ['datadog', 'ddtrace', 'datadog-api-client'];
const PYPI_CLEAN = '2018-08-01'; // PyPI's log under-counted all packages about 3x before this date

function avg(rows, from = '0', skip = new Set(), val = r => +r.downloads) { // average per day, by quarter
  const s = {}, days = {};
  for (const r of rows) { if (r.date < from || skip.has(r.date)) continue; const q = qOf(r.date); s[q] = (s[q] ?? 0) + val(r); (days[q] ??= new Set()).add(r.date); }
  // A quarter needs 60+ days of data to count
  return Object.fromEntries(Object.keys(s).filter(q => days[q].size >= 60).map(q => [q, s[q] / days[q].size]));
}
const nd = csv('data/npm_core_daily.csv').filter(r => NPM.includes(r.package));
const pd = csv('data/pypi_daily.csv');
const ratio = (a, b) => Object.fromEntries(Object.keys(a).filter(q => b[q]).map(q => [q, a[q] / b[q]]));
const S = {};
S.npm = avg(nd, '0', outage); S.pypi = avg(pd.filter(r => PYPI.includes(r.package)), PYPI_CLEAN);
S.combined = Object.fromEntries(Object.keys(S.npm).filter(q => S.pypi[q]).map(q => [q, S.npm[q] + S.pypi[q]]));
S.pypi_tools = avg(pd.filter(r => PYPI.includes(r.package)), PYPI_CLEAN, new Set(), r => +r.install_tool_downloads);
S.npm_reg = avg(reg, '0', outage); S.pypi_reg = avg(csv('data/pypi_registry_total_daily.csv'), PYPI_CLEAN);
S.npm_share = ratio(S.npm, S.npm_reg); S.pypi_share = ratio(S.pypi, S.pypi_reg);
for (const p of NPM) S[p] = avg(nd.filter(r => r.package === p), '0', outage);
for (const p of PYPI) S['py:' + p] = avg(pd.filter(r => r.package === p), PYPI_CLEAN);
const R = Object.fromEntries(csv('data/ddog_revenue_quarterly.csv').map(r => [r.quarter, +r.revenue_usd_k]));

const g = (s, n) => Object.fromEntries(Object.keys(s).filter(q => s[shift(q, -n)] > 0).map(q => [q, s[q] / s[shift(q, -n)] - 1]));
const lg = (s, n) => Object.fromEntries(Object.entries(g(s, n)).map(([q, v]) => [q, Math.log(1 + v)])); // log growth: keeps launch-era spikes from dominating
const diff = s => Object.fromEntries(Object.keys(s).filter(q => s[shift(q, -1)] !== undefined).map(q => [q, s[q] - s[shift(q, -1)]]));
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const corr = (x, y) => { const a = mean(x), b = mean(y); let u = 0, v = 0, w = 0; x.forEach((k, i) => { u += (k - a) * (y[i] - b); v += (k - a) ** 2; w += (y[i] - b) ** 2; }); return u / Math.sqrt(v * w); };
const rank = a => { const s = [...a].sort((x, y) => x - y); return a.map(v => s.indexOf(v) + 1); };
function pair(x, y, lead = 0, from = '2015Q1', to = '2026Q4') { // x at q-lead against y at q
  const k = Object.keys(y).filter(q => q >= from && q <= to && shift(q, -lead) >= from && x[shift(q, -lead)] !== undefined).sort();
  return [k.map(q => x[shift(q, -lead)]), k.map(q => y[q]), k];
}
// p-value by circular block shuffling (blocks of 4 quarters keep the overlap that YoY growth creates)
let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
function pval(x, y, r) {
  const n = x.length, B = 4, N = 4000; let hit = 0;
  for (let t = 0; t < N; t++) { const z = []; while (z.length < n) { const s = Math.floor(rnd() * n); for (let i = 0; i < B && z.length < n; i++) z.push(x[(s + i) % n]); } if (Math.abs(corr(z, y)) >= Math.abs(r)) hit++; }
  return (hit + 1) / (N + 1);
}
const res = [];
function test(name, x, y, lead = 0, from, to) {
  const [a, b, k] = pair(x, y, lead, from, to); if (k.length < 8) return;
  const r = corr(a, b); res.push({ name, lead, n: k.length, span: k[0] + '-' + k.at(-1), r, spearman: corr(rank(a), rank(b)), p: pval(a, b, r) });
}
const RY = lg(R, 4), RQ = lg(R, 1), LEADS = [-2, -1, 0, 1, 2, 3, 4];
for (const [w, from] of [['full', '2015Q1'], ['late', '2021Q3'], ['post22', '2023Q1']]) for (const s of ['npm', 'pypi', 'combined', 'pypi_tools', 'npm_share', 'pypi_share', 'npm_reg', 'pypi_reg']) for (const l of LEADS) {
  test(`${w}|yoy|${s}`, lg(S[s], 4), RY, l, from);
  if (w === 'post22' || s.endsWith('reg') || s.endsWith('share')) continue;
  test(`${w}|chg|${s}`, diff(lg(S[s], 4)), diff(RY), l, from);
  test(`${w}|qoq|${s}`, lg(S[s], 1), RQ, l, from);
}
for (const s of ['npm', 'pypi', 'combined']) for (const l of LEADS) test(`full|level|${s}`, S[s], R, l, '2018Q3');
for (const s of [...NPM, ...PYPI.map(p => 'py:' + p)]) test(`late|yoy|${s}`, lg(S[s], 4), RY, 0, '2021Q3');
const tbl = {}; for (const x of res) (tbl[x.name] ??= {})['L' + x.lead] = `${x.r.toFixed(2)} p${x.p.toFixed(2)} n${x.n}`;
console.table(tbl, LEADS.map(l => 'L' + l));
// Does last quarter's download growth add anything once last quarter's revenue growth is known?
function ols(X, y) { const k = X[0].length, A = Array.from({ length: k }, (_, i) => [...Array.from({ length: k }, (_, j) => X.reduce((t, r) => t + r[i] * r[j], 0)), ...Array.from({ length: k }, (_, j) => +(i === j))]);
  for (let i = 0; i < k; i++) { const d = A[i][i]; A[i] = A[i].map(v => v / d); for (let j = 0; j < k; j++) if (j !== i) { const f = A[j][i]; A[j] = A[j].map((v, c) => v - f * A[i][c]); } }
  const inv = A.map(r => r.slice(k)), xty = Array.from({ length: k }, (_, i) => X.reduce((t, r, n) => t + r[i] * y[n], 0)), b = inv.map(r => r.reduce((t, v, i) => t + v * xty[i], 0));
  const e = y.map((v, n) => v - X[n].reduce((t, x, i) => t + x * b[i], 0)), s2 = e.reduce((t, v) => t + v * v, 0) / (y.length - k); return { b, t: b.map((v, i) => v / Math.sqrt(s2 * inv[i][i])), rmse: Math.sqrt(s2) }; }
const inc = {};
for (const from of ['2019Q3', '2021Q3']) for (const s of ['npm', 'pypi', 'combined']) { const x = lg(S[s], 4), k = Object.keys(RY).filter(q => q >= from && x[shift(q, -1)] !== undefined && x[q] !== undefined && RY[shift(q, -1)] !== undefined);
  const y = k.map(q => RY[q]), base = ols(k.map(q => [1, RY[shift(q, -1)]]), y), a = ols(k.map(q => [1, RY[shift(q, -1)], x[shift(q, -1)]]), y);
  inc[`${s} from ${from}`] = { n: k.length, coef: +a.b[2].toFixed(3), t: +a.t[2].toFixed(2), rmse_base: +base.rmse.toFixed(4), rmse_with: +a.rmse.toFixed(4) }; }
console.table(inc);
const pc = v => v === undefined ? '' : (100 * v).toFixed(1) + '%';
console.table(quarters.filter(q => q >= '2018Q4').map(q => ({ q, rev: R[q], revY: pc(g(R, 4)[q]), npm: Math.round(S.npm[q]), npmY: pc(g(S.npm, 4)[q]), pypi: Math.round(S.pypi[q]), pypiY: pc(g(S.pypi, 4)[q]), combY: pc(g(S.combined, 4)[q]), npmShY: pc(g(S.npm_share, 4)[q]), pyShY: pc(g(S.pypi_share, 4)[q]) })));
fs.writeFileSync('data/analysis.json', JSON.stringify({ S, R, res, inc, outage: [...outage] }));
