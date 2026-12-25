// Daily PyPI history from ClickHouse's public mirror of the PyPI BigQuery download log.
import fs from 'node:fs';
fs.mkdirSync('data', { recursive: true });
const q = async sql => {
  const r = await fetch('https://sql-clickhouse.clickhouse.com/?user=demo', { method: 'POST', body: sql });
  const t = await r.text();
  if (!r.ok || t.includes('DB::Exception')) throw new Error(t.slice(0, 400));
  return t;
};
// Packages whose PyPI metadata names Datadog as the publisher.
const official = ['datadog', 'ddtrace', 'datadog-api-client', 'ddsketch', 'ddtrace-internal', 'ddtrace-native', 'datadog-lambda',
  'ddapm-test-agent', 'datadog-checks-base', 'datadog-checks-dev', 'datadog-cdk-constructs-v2', 'datadog-cdk-constructs', 'ddtrace-api',
  'ddev', 'datadog-serverless-compat', 'datadog-a7', 'hatch-datadog-build-metadata'];
const list = official.map(p => `'${p}'`).join();
const tools = `installer IN ('pip','uv','poetry','pex','setuptools','Bazel','pdm','conda')`;

// Server limits: 10,000 rows per query and 60,000 result rows per hour. One query per package keeps
// the whole pull (~40k rows) inside both.
const rows = [];
let head;
for (const p of official) {
  const a = (await q(`SELECT project AS package, date, sum(count) AS downloads, sumIf(count, ${tools}) AS install_tool_downloads
    FROM pypi.pypi_downloads_per_day_by_version_by_installer_by_type WHERE project = '${p}' GROUP BY 1,2 ORDER BY 1,2 FORMAT CSVWithNames`)).trim().split('\n');
  head = a.shift(); rows.push(...a);
  fs.writeFileSync('data/pypi_daily.csv', [head, ...rows].join('\n') + '\n');
}
fs.writeFileSync('data/pypi_registry_total_daily.csv', await q(`SELECT date, sum(count) AS downloads
  FROM pypi.pypi_downloads_per_day GROUP BY date ORDER BY date FORMAT CSVWithNames`));
// Independent cross-check table: quarterly sums from the separate per-day table.
fs.writeFileSync('data/pypi_crosscheck_quarterly.csv', await q(`SELECT project AS package, toStartOfQuarter(date) AS quarter, sum(count) AS downloads
  FROM pypi.pypi_downloads_per_day WHERE project IN (${list}) GROUP BY 1,2 ORDER BY 1,2 FORMAT CSVWithNames`));
for (const f of ['pypi_daily', 'pypi_registry_total_daily', 'pypi_crosscheck_quarterly'])
  console.log(f, fs.readFileSync(`data/${f}.csv`, 'utf8').trim().split('\n').length - 1);
