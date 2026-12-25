// Full daily npm history for Datadog's packages. Resumable: each response is cached in data/npm_cache.
// Usage: node scripts/fetch_npm.mjs registry|core|all [seconds]   (run again to resume if it reports anything pending)
//   registry = total downloads of every npm package, used as the control;
//   core = packages customers install directly; all = every Datadog-maintained package.
// npm's download data starts 2015-01-10; its API returns at most 18 months per request and rate-limits bursts.
import fs from 'node:fs';
const [mode = 'core', secs = '55'] = process.argv.slice(2);
const END = process.env.END_DATE ?? '2026-12-23', FLOOR = '2015-01-10', CACHE = 'data/npm_cache/';
const CORE = ['dd-trace', '@datadog/browser-rum', '@datadog/browser-logs', '@datadog/datadog-ci', '@datadog/datadog-api-client', 'datadog-lambda-js', '@datadog/mobile-react-native'];
fs.mkdirSync(CACHE, { recursive: true });
const stop = Date.now() + secs * 1000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const add = (d, n) => new Date(Date.parse(d) + n * 864e5).toISOString().slice(0, 10);
let gap = 700, limited = 0, fetched = 0;
async function get(url) {
  while (Date.now() < stop) {
    const r = await fetch(url).catch(() => null);
    if (r?.ok) { fetched++; await sleep(gap); return r.json(); }
    if (r?.status === 404) return { downloads: [] };
    if (r?.status === 429) { limited++; gap = Math.min(4000, gap * 1.3); await sleep((+r.headers.get('retry-after') || 8) * 1000); }
    else await sleep(3000);
  }
  return null;
}
let names = mode === 'registry' ? [''] : CORE;
if (mode === 'all') {
  const f = CACHE + '_packages.json';
  if (!fs.existsSync(f)) {
    const out = [];
    for (let from = 0; from < 1000; from += 250) {
      const j = await get(`https://registry.npmjs.org/-/v1/search?text=maintainer:datadog&size=250&from=${from}`);
      if (!j?.objects.length) break;
      out.push(...j.objects.map(o => ({ name: o.package.name, monthly: o.downloads.monthly })));
    }
    fs.writeFileSync(f, JSON.stringify(out));
  }
  names = [...new Set([...CORE, ...JSON.parse(fs.readFileSync(f)).sort((a, b) => b.monthly - a.monthly).map(x => x.name)])];
}
const lines = ['package,date,downloads'], pending = [];
for (const n of names) {
  const rows = [];
  let end = END, ok = true;
  while (end >= FLOOR) {
    const start = add(end, -539) < FLOOR ? FLOOR : add(end, -539);
    const f = `${CACHE}${n.replace('/', '__') || '_registry'}_${start}${start === FLOOR ? '_' + end : ''}.json`;
    let d;
    if (fs.existsSync(f)) d = JSON.parse(fs.readFileSync(f));
    else {
      const j = await get(`https://api.npmjs.org/downloads/range/${start}:${end}${n && '/' + n}`);
      if (!j) { ok = false; break; }
      d = j.downloads.map(x => [x.day, x.downloads]);
      fs.writeFileSync(f, JSON.stringify(d));
    }
    rows.push(...d);
    if (!d.some(x => x[1] > 0)) break; // reached the time before the package existed
    end = add(start, -1);
  }
  if (!ok) { pending.push(n); continue; }
  rows.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const first = rows.findIndex(r => r[1] > 0);
  if (first >= 0) for (const r of rows.slice(first)) lines.push([n, ...r].join());
}
if (mode === 'registry') { if (!pending.length) fs.writeFileSync('data/npm_registry_total_daily.csv', lines.map(l => l.replace(/^(package)?,/, '')).join('\n') + '\n'); }
else fs.writeFileSync(`data/npm_${mode}_daily.csv`, lines.join('\n') + '\n');
console.log({ mode, packages: names.length, pending: pending.length, fetched, limited, rows: lines.length - 1 });
