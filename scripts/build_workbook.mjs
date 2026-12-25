// Builds DDOG_downloads_vs_revenue.xlsx from data/. Run npm install first, then: node scripts/build_workbook.mjs
import fs from 'node:fs';
import { createRequire } from 'node:module';
const Excel = createRequire((process.argv[2] ?? process.cwd()) + '/x.js')('exceljs');
const csv = f => { const [h, ...r] = fs.readFileSync(f, 'utf8').trim().replace(/"/g, '').split(/\r?\n/).map(l => l.split(',')); return r.map(x => Object.fromEntries(h.map((k, i) => [k, x[i]]))); };
const NPM = ['dd-trace', '@datadog/browser-rum', '@datadog/browser-logs', '@datadog/datadog-ci', '@datadog/datadog-api-client', 'datadog-lambda-js', '@datadog/mobile-react-native'];
const PYPI = ['datadog', 'ddtrace', 'datadog-api-client'];
const { res, outage } = JSON.parse(fs.readFileSync('data/analysis.json'));
const out = new Set(outage);
const wb = new Excel.Workbook();
const BLUE = { name: 'Arial', size: 10, color: { argb: 'FF0000FF' } }, BLK = { name: 'Arial', size: 10 }, GRN = { name: 'Arial', size: 10, color: { argb: 'FF008000' } }, B = { ...BLK, bold: true };
const head = (ws, row, vals) => { const r = ws.getRow(row); vals.forEach((v, i) => { const c = r.getCell(i + 1); c.value = v; c.font = B; c.alignment = { wrapText: true, vertical: 'bottom', horizontal: i ? 'right' : 'left' }; c.border = { bottom: { style: 'thin' } }; }); };
const L = n => { let s = ''; while (n) { s = String.fromCharCode(65 + (n - 1) % 26) + s; n = Math.floor((n - 1) / 26); } return s; };
const day = s => new Date(s + 'T00:00:00Z');
const wsC = wb.addWorksheet('Correlation'), wsQ = wb.addWorksheet('Quarterly', { views: [{ state: 'frozen', xSplit: 1, ySplit: 4 }] }), wsM = wb.addWorksheet('Monthly', { views: [{ state: 'frozen', xSplit: 1, ySplit: 4 }] }), wsD = wb.addWorksheet('Daily', { views: [{ state: 'frozen', xSplit: 1, ySplit: 4 }] });
const wsP = wb.addWorksheet('All packages', { views: [{ state: 'frozen', xSplit: 2, ySplit: 4 }] }), wsN = wb.addWorksheet('Notes');
for (const w of [wsC, wsQ, wsM, wsD, wsP, wsN]) w.views = [{ ...(w.views[0] ?? {}), showGridLines: false }];
const title = (ws, t, s) => { ws.getCell('A1').value = t; ws.getCell('A1').font = { ...B, size: 13 }; ws.getCell('A2').value = s; ws.getCell('A2').font = { ...BLK, color: { argb: 'FF666666' } }; };

// Daily: raw downloads for the core packages. Columns B-H npm, I npm total, J npm registry, K-M PyPI, N PyPI total, O PyPI registry.
title(wsD, 'Daily downloads, core Datadog packages', 'Blank npm cells are registry-wide outage days that npm reports as zero. PyPI before August 2018 is under-counted and is not used in the growth rates.');
head(wsD, 4, ['Date', ...NPM, 'npm total', 'npm registry (all packages)', ...PYPI.map(p => 'PyPI ' + p), 'PyPI total', 'PyPI registry (all packages)']);
const m = {}; const put = (d, k, v) => ((m[d] ??= {})[k] = +v);
for (const r of csv('data/npm_core_daily.csv')) if (!out.has(r.date)) put(r.date, r.package, r.downloads);
for (const r of csv('data/pypi_daily.csv')) if (PYPI.includes(r.package)) put(r.date, 'py:' + r.package, r.downloads);
for (const r of csv('data/npm_registry_total_daily.csv')) if (!out.has(r.date)) put(r.date, 'nreg', r.downloads);
for (const r of csv('data/pypi_registry_total_daily.csv')) put(r.date, 'preg', r.downloads);
const days = Object.keys(m).sort(); let r = 5;
for (const d of days) {
  const x = m[d], row = wsD.getRow(r);
  row.getCell(1).value = day(d); row.getCell(1).numFmt = 'yyyy-mm-dd';
  NPM.forEach((p, i) => { row.getCell(2 + i).value = x[p] ?? null; });
  if (NPM.some(p => x[p] !== undefined)) row.getCell(9).value = { formula: `SUM(B${r}:H${r})` };
  row.getCell(10).value = x.nreg ?? null;
  PYPI.forEach((p, i) => { row.getCell(11 + i).value = x['py:' + p] ?? null; });
  if (PYPI.some(p => x['py:' + p] !== undefined)) row.getCell(14).value = { formula: `SUM(K${r}:M${r})` };
  row.getCell(15).value = x.preg ?? null;
  for (let c = 1; c <= 15; c++) { const k = row.getCell(c); k.font = c === 9 || c === 14 ? BLK : BLUE; if (c > 1) k.numFmt = '#,##0'; }
  r++;
}
const last = r - 1;
wsD.getColumn(1).width = 12; for (let c = 2; c <= 15; c++) wsD.getColumn(c).width = 15;

// Quarterly: revenue, average downloads per day, growth rates. All formulas except revenue.
title(wsQ, 'Quarterly revenue and average downloads per day', 'Revenue in $ thousands. Blue = reported input, black = formula, green = pulled from Daily. 2026Q4 downloads run through Dec 23, 2026; revenue is not yet reported.');
const cols = ['Quarter', 'Start', 'End', 'Revenue ($k)', 'Revenue YoY', 'Revenue QoQ', 'Change in log YoY, revenue', 'npm / day', 'npm YoY', 'npm QoQ', 'Change in log YoY, npm', 'PyPI / day', 'PyPI YoY', 'PyPI QoQ', 'Change in log YoY, PyPI', 'Combined / day', 'Combined YoY', 'Combined QoQ', 'Change in log YoY, combined', 'npm registry / day', 'npm registry YoY', 'npm share YoY', 'PyPI registry / day', 'PyPI registry YoY', 'PyPI share YoY', ...['revenue', 'npm', 'PyPI', 'combined', 'npm share', 'PyPI share', 'npm registry', 'PyPI registry'].map(x => 'Log YoY, ' + x), ...['revenue', 'npm', 'PyPI', 'combined'].map(x => 'Log QoQ, ' + x)];
head(wsQ, 4, cols); wsQ.getRow(4).height = 42;
const rev = csv('data/ddog_revenue_quarterly.csv'), revBy = Object.fromEntries(rev.map(x => [x.quarter, x]));
const Q = []; for (let y = 2017; y <= 2026; y++) for (let q = 1; q <= 4; q++) Q.push(`${y}Q${q}`);
const rowOf = Object.fromEntries(Q.map((q, i) => [q, 5 + i]));
const D = c => `Daily!$${c}$5:$${c}$${last}`;
const start = { npm: '2018Q2', pypi: '2018Q3', comb: '2018Q3', nreg: '2017Q1', preg: '2018Q3' };
for (const q of Q) {
  const n = rowOf[q], y = +q.slice(0, 4), k = +q[5], set = (c, v, f, fmt) => { const x = wsQ.getCell(`${c}${n}`); x.value = v; x.font = f; x.numFmt = fmt; };
  set('A', q, B, '@');
  set('B', q === '2018Q3' ? { formula: 'DATE(2018,7,1)' } : { formula: `DATE(${y},${k * 3 - 2},1)` }, BLK, 'yyyy-mm-dd'); set('C', { formula: `EOMONTH(B${n},2)` }, BLK, 'yyyy-mm-dd');
  if (revBy[q]) { set('D', +revBy[q].revenue_usd_k, BLUE, '#,##0'); wsQ.getCell(`D${n}`).note = 'Source: ' + revBy[q].source; }
  const lvl = (c, src, from) => { if (q >= from) { const lo = src >= 'K' && q === '2018Q3' ? '">="&DATE(2018,8,1)' : `">="&$B${n}`; set(c, { formula: `AVERAGEIFS(${D(src)},${D('A')},${lo},${D('A')},"<="&$C${n})` }, GRN, '#,##0'); } };
  lvl('H', 'I', start.npm); lvl('L', 'N', start.pypi); lvl('T', 'J', start.nreg); lvl('W', 'O', start.preg);
  if (q >= start.comb) set('P', { formula: `H${n}+L${n}` }, BLK, '#,##0');
  const grow = (lv, yo, qo, ch, from, have) => {
    if (!have) return; const i = Q.indexOf(q), f = Q.indexOf(from);
    if (i - 4 >= f) set(yo, { formula: `${lv}${n}/${lv}${n - 4}-1` }, BLK, '0.0%');
    if (qo && i - 1 >= f) set(qo, { formula: `${lv}${n}/${lv}${n - 1}-1` }, BLK, '0.0%');
    if (ch && i - 5 >= f) set(ch, { formula: `LN(1+${yo}${n})-LN(1+${yo}${n - 1})` }, BLK, '0.0%;(0.0%)');
  };
  grow('D', 'E', 'F', 'G', '2017Q1', !!revBy[q]); grow('H', 'I', 'J', 'K', start.npm, q >= start.npm); grow('L', 'M', 'N', 'O', start.pypi, q >= start.pypi); grow('P', 'Q', 'R', 'S', start.comb, q >= start.comb);
  grow('T', 'U', null, null, start.nreg, true); grow('W', 'X', null, null, start.preg, q >= start.preg);
  if (q >= '2019Q2') set('V', { formula: `(1+I${n})/(1+U${n})-1` }, BLK, '0.0%;(0.0%)');
  const ln = (c, src, from, to = '2026Q4') => { if (q >= from && q <= to) set(c, { formula: `LN(1+${src}${n})` }, BLK, '0.000;(0.000)'); };
  ln('Z', 'E', '2018Q1', '2026Q3'); ln('AA', 'I', '2019Q2'); ln('AB', 'M', '2019Q3'); ln('AC', 'Q', '2019Q3'); ln('AD', 'V', '2019Q2'); ln('AE', 'Y', '2019Q3'); ln('AF', 'U', '2018Q1'); ln('AG', 'X', '2019Q3');
  ln('AH', 'F', '2017Q2', '2026Q3'); ln('AI', 'J', '2018Q3'); ln('AJ', 'N', '2018Q4'); ln('AK', 'R', '2018Q4');
  if (q >= '2019Q3') set('Y', { formula: `(1+M${n})/(1+X${n})-1` }, BLK, '0.0%;(0.0%)');
}
wsQ.getColumn(1).width = 10; for (let c = 2; c <= 37; c++) wsQ.getColumn(c).width = 12.5;

// Monthly: average downloads per day for the two APM tracing packages. Feeds the dd-trace vs ddtrace chart.
title(wsM, 'dd-trace (npm) and ddtrace (PyPI), average downloads per day by month', 'Formulas on the Daily sheet. Starts August 2018 because PyPI under-counted before then. December 2026 runs through the 23rd.');
head(wsM, 4, ['Month', 'dd-trace (npm)', 'ddtrace (PyPI)', 'dd-trace YoY', 'ddtrace YoY']);
const months = [...new Set(days.filter(d => d >= '2018-08-01').map(d => d.slice(0, 7)))];
months.forEach((mo, i) => {
  const n = 5 + i, set = (c, v, f, fmt) => { const x = wsM.getCell(`${c}${n}`); x.value = v; x.font = f; x.numFmt = fmt; };
  set('A', day(mo + '-01'), B, 'mmm yyyy'); wsM.getCell(`A${n}`).alignment = { horizontal: 'left' };
  for (const [c, src] of [['B', 'B'], ['C', 'L']]) set(c, { formula: `AVERAGEIFS(${D(src)},${D('A')},">="&$A${n},${D('A')},"<="&EOMONTH($A${n},0))` }, GRN, '#,##0');
  if (i >= 12) for (const [c, src] of [['D', 'B'], ['E', 'C']]) set(c, { formula: `${src}${n}/${src}${n - 12}-1` }, BLK, '0.0%;(0.0%)');
});
for (let i = 1; i <= 5; i++) wsM.getColumn(i).width = i === 1 ? 12 : 16;
// Correlation: live CORREL formulas over the Quarterly sheet.
title(wsC, 'Do Datadog package downloads track revenue?', 'Correlations are live formulas on the Quarterly sheet: +1 = move together, 0 = no relationship. Growth uses logs so launch-era spikes do not dominate.');
const LAGS = [-2, -1, 0, 1, 2, 3, 4], END = '2026Q3', LASTX = '2026Q4';
const yoy = { npm: 'AA', PyPI: 'AB', Combined: 'AC' }, first = { AA: '2019Q2', AB: '2019Q3', AC: '2019Q3', AD: '2019Q2', AE: '2019Q3', AF: '2018Q1', AG: '2019Q3', K: '2019Q3', O: '2019Q4', S: '2019Q4', AI: '2018Q3', AJ: '2018Q4', AK: '2018Q4', H: '2018Q3', L: '2018Q3', P: '2018Q3' };
const yFirst = { Z: '2018Q1', G: '2018Q2', AH: '2017Q2', D: '2018Q3' };
const ctl = { 'Datadog npm': 'AA', 'All npm packages': 'AF', 'Datadog share of npm': 'AD', 'Datadog PyPI': 'AB', 'All PyPI packages': 'AG', 'Datadog share of PyPI': 'AE' };
const K = { npm: 'npm', PyPI: 'pypi', Combined: 'combined', 'Datadog npm': 'npm', 'All npm packages': 'npm_reg', 'Datadog share of npm': 'npm_share', 'Datadog PyPI': 'pypi', 'All PyPI packages': 'pypi_reg', 'Datadog share of PyPI': 'pypi_share' };
const blocks = [
  ['YoY growth vs YoY revenue growth, all history', 'Z', yoy, 'full|yoy|', null],
  ['YoY growth vs YoY revenue growth, 2021Q3 on (after the launch ramp)', 'Z', yoy, 'late|yoy|', '2021Q3'],
  ['Control, 2023Q1 on: is it Datadog, or all software downloads?', 'Z', ctl, 'post22|yoy|', '2023Q1'],
  ['Change in YoY growth, 2021Q3 on: do accelerations line up?', 'G', { npm: 'K', PyPI: 'O', Combined: 'S' }, 'late|chg|', '2021Q3'],
  ['QoQ growth vs QoQ revenue growth, all history', 'AH', { npm: 'AI', PyPI: 'AJ', Combined: 'AK' }, 'full|qoq|', null],
  ['Downloads per day vs revenue dollars (both only go up, so a high number here means little)', 'D', { npm: 'H', PyPI: 'L', Combined: 'P' }, 'full|level|', '2018Q3'],
];
let c = 4; const checks = [];
for (const [t, ycol, series, key, from] of blocks) {
  wsC.getCell(`A${c}`).value = t; wsC.getCell(`A${c}`).font = B; c++;
  head(wsC, c, ['', ...LAGS.map(l => l < 0 ? `Revenue leads by ${-l}Q` : l ? `Downloads lead by ${l}Q` : 'Same quarter')]); wsC.getRow(c).height = 40; c++;
  for (const [n, xc] of Object.entries(series)) {
    const f = from && from > first[xc] ? from : first[xc], yf = from && from > yFirst[ycol] ? from : yFirst[ycol];
    ['', 'p-value', 'quarters'].forEach((lab, j) => { const k = wsC.getCell(c + j, 1); k.value = j ? lab : n; k.font = j ? { ...BLK, color: { argb: 'FF666666' } } : BLK; if (j) k.alignment = { indent: 2 }; });
    LAGS.forEach((l, i) => {
      let x1 = rowOf[f], y1 = x1 + l; if (y1 < rowOf[yf]) { x1 += rowOf[yf] - y1; y1 = rowOf[yf]; }
      let y2 = rowOf[END], x2 = y2 - l; if (x2 > rowOf[LASTX]) { y2 -= x2 - rowOf[LASTX]; x2 = rowOf[LASTX]; }
      const rx = `Quarterly!${xc}${x1}:${xc}${x2}`, ry = `Quarterly!${ycol}${y1}:${ycol}${y2}`, hit = res.find(z => z.name === key + K[n] && z.lead === l);
      const a = wsC.getCell(c, 2 + i), p = wsC.getCell(c + 1, 2 + i), m = wsC.getCell(c + 2, 2 + i);
      a.value = { formula: `CORREL(${rx},${ry})` }; a.font = { ...GRN, bold: true }; a.numFmt = '0.00;-0.00';
      p.value = hit.p; p.font = BLUE; p.numFmt = '0.000'; m.value = { formula: `COUNT(${rx})` }; m.font = GRN; m.numFmt = '0';
      checks.push({ cell: a.address, r: hit.r, ncell: m.address, n: hit.n });
    });
    c += 3;
  }
  c++;
}
fs.writeFileSync('data/checks.json', JSON.stringify(checks));wsC.getCell(`A${c}`).value = 'P-values (blue) come from scripts/analyze.mjs: the chance of a correlation this strong if the two series were unrelated, from 4,000 reshuffles in 4-quarter blocks. They are not adjusted for the number of lags and series tested, so treat a lone low value with caution.'; wsC.getCell(`A${c}`).font = BLK;
wsC.getColumn(1).width = 30; for (let i = 2; i <= 10; i++) wsC.getColumn(i).width = 12;

// All packages: quarterly totals.
title(wsP, 'Quarterly downloads, every Datadog-published package', 'Totals per quarter. Many of these are dependencies of one another, so do not add them up. 2026Q4 runs through Dec 23, 2026.');
const agg = {}; const add = (reg, f, skip) => { for (const x of csv(f)) { const q = x.date.slice(0, 4) + 'Q' + Math.ceil(+x.date.slice(5, 7) / 3), k = reg + '|' + x.package; (agg[k] ??= {})[q] = (agg[k][q] ?? 0) + +x.downloads; } };
add('npm', fs.existsSync('data/npm_all_daily.csv') ? 'data/npm_all_daily.csv' : 'data/npm_core_daily.csv'); add('PyPI', 'data/pypi_daily.csv');
const aq = [...new Set(Object.values(agg).flatMap(o => Object.keys(o)))].sort();
head(wsP, 4, ['Registry', 'Package', ...aq]);
const sum = o => Object.values(o).reduce((a, b) => a + b, 0);
Object.entries(agg).sort((a, b) => a[0].slice(0, 3).localeCompare(b[0].slice(0, 3)) || sum(b[1]) - sum(a[1])).forEach(([k, o], i) => { const row = wsP.getRow(5 + i); k.split('|').forEach((v, j) => { row.getCell(j + 1).value = v; row.getCell(j + 1).font = BLK; }); aq.forEach((q, j) => { const x = row.getCell(3 + j); x.value = o[q] ?? null; x.font = BLUE; x.numFmt = '#,##0'; }); });
wsP.getColumn(1).width = 9; wsP.getColumn(2).width = 46; for (let i = 3; i < 3 + aq.length; i++) wsP.getColumn(i).width = 14;

title(wsN, 'Sources and method', '');
['npm: api.npmjs.org daily downloads. Core series is the sum of ' + NPM.join(', ') + '.',
 'PyPI: ClickHouse\'s public copy of the PyPI download log. Core series is the sum of ' + PYPI.join(', ') + '.',
 'Packages that mostly arrive as dependencies of these (for example @datadog/pprof, ddsketch, ddtrace-internal, datadog-lambda on PyPI) are left out of the core series to limit double counting. They are in All packages.',
 'Some overlap remains: the npm and PyPI core series can count one customer several times, and browser-rum and browser-logs are often installed together.',
 'PyPI growth starts in 2019Q3. PyPI\'s log jumped about threefold for every package between July and August 2018, so earlier counts are not comparable. 2018Q3 uses August and September only.',
 'npm outage days, reported as zero for the whole registry, are excluded: ' + outage.join(', ') + '.',
 'Downloads are averaged per day so quarters with different numbers of days, and the partial 2026Q4, compare fairly.',
 'Downloads include automated builds, caches and mirrors. They are not customers or usage.',
 'Revenue: SEC XBRL data for CIK 1561550. Q4 is the 10-K full year less nine months. 2017Q1 to 2018Q2 are from the August 2019 S-1; they sum to the reported annual and six-month totals.',
].forEach((t, i) => { const x = wsN.getCell(`A${3 + i}`); x.value = t; x.font = BLK; x.alignment = { wrapText: true, vertical: 'top' }; });
wsN.getColumn(1).width = 120;
await wb.xlsx.writeFile('DDOG_downloads_vs_revenue.xlsx');
console.log('daily rows', days.length, 'packages', Object.keys(agg).length);
