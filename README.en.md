# DSH Token Usage & Cost Board

A local-first **token & CNY cost tracker** for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH): prompt caching split, cache hit rate, peak/off-peak official pricing, Flash vs Pro breakdown, fork-session deduplication, and activity heatmap. Zero network calls, no telemetry, **DSH 0.4 ready**.

```sh
dsh plugin --profile desktop add dsh-token-usage-board
```

## Why this dashboard

- **Accurate, never inflated** — separates cache read vs uncached input, applies peak/off-peak CNY pricing, and excludes copied history from forked sessions so usage never double-counts.
- **Clear cost attribution** — filter by A (signed-in DeepSeek account route) or B (API key route), compare Flash vs Pro side by side, and drill into any day from the table or heatmap.
- **Local-first & hardened** — zero runtime dependencies, zero network calls, HTML output strips session titles and local paths, and routes enforce DSH 0.4 admission + same-origin loopback checks.

## Features

- Cached vs uncached token breakdown (cache read / uncached input / output / cache write) with cache hit rate and per-item cost;
- Estimated CNY cost from DeepSeek's official price list (cache hit / cache miss / output, peak and off-peak);
- Heatmap by day / week / cumulative, colored by total tokens or uncached tokens;
- Today's traffic: today's requests (so far), token mix, estimated cost and cache hit rate, with change versus yesterday's full day and the active account filter;
- Per-account (A = signed-in DeepSeek account route, B = API-key route) and per-model breakdown;
- API-key fingerprint (SHA-256, 12 chars) and change hints;
- Daily table (10 days by default; 7/14/30/90 presets or a custom date range) with requests, uncached input, output, cache read, hit rate, estimated cost and total; click any day for the per-account flash/pro split;
- Compact UI with `ⓘ` hover tooltips, dedicated pricing modal, and manual refresh on both browser and DSH desktop (`dsh-app:`).

Screenshots: see the Chinese README (`README.md`) or the repository root.

## Install

### Via npm (recommended)

```sh
dsh plugin --profile desktop add dsh-token-usage-board
```

Restart DSH; a **Usage** entry appears in the left sidebar.

### Via DSH plugin index

1. Enable the experimental **Custom plugin indexes** bundle in Plugins;
2. Open **Discover → Manage index sources** and add `https://write31bug.github.io/dsh-token-usage-board/market/index.json`;
3. Search for `Token Usage`, install and restart DSH.

## How the numbers are computed

| Metric | Meaning |
|---|---|
| Uncached input | `inputTokens` (prompt tokens without cache hits) |
| Output | `outputTokens` |
| Cache read | `cacheReadTokens` |
| Cache write | `cacheWriteTokens` (usually 0) |
| Total | sum of the four |
| Cache hit rate | cache read ÷ (cache read + uncached input) |

Cache reads are cheaper than uncached input: do not estimate cost with a single price per token.

## Cost estimation

Estimated in CNY per 1M tokens from the official price list (fetched 2026-12-02, [source](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)):

| Model | Period | Cache-hit input | Cache-miss input | Output |
|---|---|---|---|---|
| DeepSeek V4.1 Flash (`deepseek-flash`) | peak | ¥0.04 | ¥2 | ¥8 |
| same | off-peak | ¥0.02 | ¥1 | ¥4 |
| DeepSeek V4 Pro (`deepseek-v4-pro`) | peak | ¥0.30 | ¥9 | ¥27 |
| same | off-peak | ¥0.15 | ¥4.5 | ¥13.5 |

Peak hours are 09:00–12:00 and 14:00–18:00 Beijing time, Monday–Friday excluding Chinese public holidays; all other hours are off-peak at roughly half price. The estimate ignores Chinese holidays (slightly overestimates on holidays) and other metered features (search, file parsing, speech); the real bill is on the DeepSeek platform.

## Privacy & security

- Reads `~/.dsh/sessions` and only credential **fingerprints** from `~/.dsh/.credentials.yaml`;
- Embedded HTML dashboard data strips session titles, local working directories (`cwd`), and `dshHome` paths;
- Credential change history stays on your machine (`~/.dsh/token-usage-board/`);
- Data/page routes are loopback-only, accept GET only, and set `CSP`, `X-Frame-Options: SAMEORIGIN`, and `X-Content-Type-Options: nosniff`;
- Data/page routes use DSH WebServer's default `auth: required` admission (Host/Origin checks + browser login credentials; unauthenticated requests receive 401), with the plugin's loopback, `Sec-Fetch-Site`, and same-host/port `Origin` checks as a fallback (older DSH versions also use `connection.requestRejection`);
- No outbound network requests, no data collection.

## Standalone HTML version

```powershell
cd <repo-dir>
node .\build_usage_dashboard.mjs
```

Writes `index.html` and `usage.json`; requires Node >= 22.15.

## Compatibility

- DSH `>=0.2.0-rc.1 <0.5.0-0` (verified on 0.4.0-rc.1);
- Uses the Node runtime bundled with DSH (>= 22.15) for zstd session logs.

## License

MIT © 2026 haohao
