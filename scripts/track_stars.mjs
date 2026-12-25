// Records today's GitHub star count for each tool in data/github_stars.csv.
// Run weekly by GitHub Actions (.github/workflows/track-stars.yml). Running twice in a day replaces that day's rows.
// To change the list, edit TOOLS below. Needs a GitHub token in GITHUB_TOKEN.
import fs from 'node:fs';
const FILE = 'data/github_stars.csv', HEADER = 'date,group,tool,repo,stars,new_since_last';
const TOOLS = [
  ['Core alternative', 'SigNoz', 'SigNoz/signoz'],
  ['Core alternative', 'OpenObserve', 'openobserve/openobserve'],
  ['Core alternative', 'Coroot', 'coroot/coroot'],
  ['Core alternative', 'VictoriaMetrics', 'VictoriaMetrics/VictoriaMetrics'],
  ['Core alternative', 'ClickStack', 'ClickHouse/ClickStack'],
  ['AI monitoring', 'Langfuse', 'langfuse/langfuse'],
  ['AI monitoring', 'Opik', 'comet-ml/opik'],
  ['AI monitoring', 'Phoenix', 'Arize-ai/phoenix'],
  ['Benchmark', 'Netdata', 'netdata/netdata'],
  ['Benchmark', 'Grafana', 'grafana/grafana'],
  ['Benchmark', 'Prometheus', 'prometheus/prometheus'],
  ['Benchmark', 'Sentry', 'getsentry/sentry'],
  ['Benchmark', 'PostHog', 'PostHog/posthog'],
  ['Benchmark', 'Elasticsearch', 'elastic/elasticsearch'],
  ['Benchmark', 'OpenTelemetry Collector', 'open-telemetry/opentelemetry-collector'],
  ['Datadog', 'Datadog Agent', 'DataDog/datadog-agent'],
  ['Datadog', 'dd-trace-js', 'DataDog/dd-trace-js'],
  ['Datadog', 'dd-trace-py', 'DataDog/dd-trace-py'],
];
const query = '{' + TOOLS.map(([, , r], i) => { const [o, n] = r.split('/'); return `r${i}: repository(owner: "${o}", name: "${n}") { stargazerCount }`; }).join(' ') + '}';
let data, errors;
for (let attempt = 1; ; attempt++) {
  try {
    const r = await fetch('https://api.github.com/graphql', { method: 'POST', body: JSON.stringify({ query }),
      headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'user-agent': 'star-tracker', 'content-type': 'application/json' } });
    if (!r.ok) throw new Error(`GitHub returned ${r.status}`);
    ({ data, errors } = await r.json());
    if (!data) throw new Error(JSON.stringify(errors));
    break;
  } catch (e) { if (attempt === 3) throw e; await new Promise(f => setTimeout(f, 5000 * attempt)); }
}
const today = new Date().toISOString().slice(0, 10);
const old = fs.existsSync(FILE) ? fs.readFileSync(FILE, 'utf8').trim().split(/\r?\n/).slice(1).filter(l => !l.startsWith(today + ',')) : [];
const previous = {}; for (const l of old) { const [, , tool, , stars] = l.split(','); previous[tool] = +stars; } // rows are in date order, so the last one wins
const rows = [], missing = [];
TOOLS.forEach(([group, tool, repo], i) => {
  const stars = data['r' + i]?.stargazerCount;
  if (stars === undefined) return missing.push(repo);
  rows.push([today, group, tool, repo, stars, tool in previous ? stars - previous[tool] : ''].join());
});
fs.writeFileSync(FILE, [HEADER, ...old, ...rows].join('\n') + '\n');
console.log(`${today}: recorded ${rows.length} of ${TOOLS.length} tools`);
if (missing.length) { console.error('Not found (renamed, deleted or private?): ' + missing.join(', ')); process.exitCode = 1; } // marks the run as failed so it gets noticed
