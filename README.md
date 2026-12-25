# DDOG: package downloads vs revenue growth

**Private research. Do not make this repo public.**

Question: do downloads of Datadog's npm and PyPI packages track, or lead, DDOG's reported revenue growth?

Data through December 23, 2026. Last reported quarter: 2026Q3. Revenue is GAAP, calendar quarters, as reported.

## Findings

- **npm tracks revenue growth closely.** From 2021Q3 on, YoY download growth correlates 0.87 with YoY revenue growth in the same quarter and 0.92 when downloads lead by one quarter (20 to 21 quarters).
- **PyPI is weak.** 0.41 in the same quarter over the same period, and lower when downloads lead.
- **The npm link may be the whole market, not Datadog.** From 2023Q1 on, downloads of all npm packages correlate 0.85 with DDOG revenue growth, against 0.77 for Datadog's packages. Datadog's share of npm downloads shows no reliable link (-0.18).
- **It is weak on turning points.** Quarterly changes in YoY growth correlate only 0.45 for npm in the same quarter (p = 0.09).

Correlation of YoY growth rates, 2021Q3 on:

| | Revenue leads 2Q | Revenue leads 1Q | Same quarter | Downloads lead 1Q | Lead 2Q | Lead 3Q | Lead 4Q |
|---|---|---|---|---|---|---|---|
| npm | 0.53 | 0.69 | 0.87 | 0.92 | 0.86 | 0.73 | 0.53 |
| PyPI | 0.45 | 0.46 | 0.41 | 0.29 | 0.17 | 0.06 | -0.01 |
| Combined | 0.59 | 0.72 | 0.78 | 0.72 | 0.61 | 0.47 | 0.31 |

## Not yet shown

This is a correlation study, not a tested forecast.

- No test on quarters held out of the fit.
- No comparison with guidance plus the typical beat, or with consensus.
- Against last quarter's revenue growth alone, adding last quarter's npm growth cuts the typical in-sample miss only from about 4.2 to 3.9 points of log growth (21 quarters, t = 2.0).
- 311 correlations were run across series, periods and lags. P-values are not adjusted for that, so some low ones are luck.
- There are about 20 usable quarters, dominated by the 2022 slowdown and the 2026 pickup.

## Method

- **npm series:** sum of `dd-trace`, `@datadog/browser-rum`, `@datadog/browser-logs`, `@datadog/datadog-ci`, `@datadog/datadog-api-client`, `datadog-lambda-js` and `@datadog/mobile-react-native`.
- **PyPI series:** sum of `datadog`, `ddtrace` and `datadog-api-client`.
- Packages that mostly arrive as dependencies of these are left out to limit double counting. They are in the "All packages" tab.
- Downloads are averaged per day within each quarter. Growth is in logs so launch-era spikes do not dominate.
- P-values come from 4,000 reshuffles in 4-quarter blocks.

## Data issues

- Downloads include automated builds, caches and mirrors. They are not a customer count.
- PyPI under-counted every package about threefold before August 2018, so PyPI growth starts in 2019Q3.
- npm reports zero for every package on 13 outage days. Those days are excluded.
- Most of the npm packages launched between 2018 and 2021, which inflates early growth.
- 2017Q1 to 2018Q2 revenue was extracted from the August 2019 S-1. It adds up to the reported totals, but each figure was not checked against the original page.
- Whether earlier download counts have been revised since they were first published has not been checked.

## Sources

| Data | Source |
|---|---|
| npm downloads | `api.npmjs.org` |
| PyPI downloads | ClickHouse's public copy of the PyPI download log |
| Revenue | SEC XBRL data, CIK 1561550, plus the August 2019 S-1. The source of each quarter is in `data/ddog_revenue_quarterly.csv` |

Check each source's terms before republishing the raw data.

## Files

- `DDOG_downloads_vs_revenue.xlsx`: the results. Tabs: Correlation, Charts, Quarterly, Monthly (`dd-trace` and `ddtrace`), Daily, All packages, Notes.
- `data/`: raw daily downloads and quarterly revenue.
- `scripts/`: the code that downloads the data and builds the workbook.

## GitHub star tracker

`scripts/track_stars.mjs` records star counts for 18 repos in `data/github_stars.csv`: open-source Datadog alternatives, AI monitoring tools, larger benchmarks, and Datadog's own repos. History starts December 25, 2026. A weekly GitHub Actions job adds a new set of rows every Monday; start one by hand from the Actions tab. Compare tools on `new_since_last`, not the total.

Stars measure developer interest, not usage or revenue, and can be inflated by news or fake accounts. No link to DDOG's results has been tested.

## Rerunning it

Needs Node.js 22 or later. The last step also needs Windows with Excel. Run these from the main folder:

```
npm install
node scripts/fetch_npm.mjs registry 300
node scripts/fetch_npm.mjs core 600
node scripts/fetch_npm.mjs all 3000
node scripts/fetch_pypi.mjs
node scripts/analyze.mjs
node scripts/build_workbook.mjs
powershell -File scripts/finish_workbook.ps1
```

The downloads are already in `data/`, so the four `fetch` steps are only needed to refresh it. npm limits request speed, so if a step reports anything pending, run it again to resume. The PyPI server allows 60,000 rows an hour, enough for one full run.

To move the npm end date, set `END_DATE` (for example `2027-02-10`). Add new revenue quarters to `data/ddog_revenue_quarterly.csv` by hand. The quarter ranges and date labels in `analyze.mjs`, `build_workbook.mjs` and `finish_workbook.ps1` stop at 2026Q4 and need editing after that.
