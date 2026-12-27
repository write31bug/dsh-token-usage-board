# DSH Token Usage Board

A local-first token usage dashboard for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH). It reads DSH session logs on your machine, splits **cached vs uncached tokens**, draws a daily/weekly activity heatmap, attributes usage to DSH routes (signed-in account vs API-key) and shows credential-fingerprint hints. No network calls, no telemetry.

## Features

- Cached vs uncached token breakdown (cache read / uncached input / output / cache write) with cache hit rate;
- Estimated CNY cost from DeepSeek's official price list (cache hit / cache miss / output, peak and off-peak);
- Heatmap by day / week / cumulative, colored by total tokens or uncached tokens;
- Per-account (A = signed-in DeepSeek account route, B = API-key route) and per-model breakdown;
- API-key fingerprint (SHA-256, 12 chars) and change hints;
- Daily table (10 days by default; 7/14/30/90 presets or a custom date range) with requests, uncached input, output, cache read, hit rate, estimated cost and total; click any day for the flash/pro split.

Screenshots: see the Chinese README (`README.md`) or the repository root.

## Install

### Via DSH plugin index (recommended)

1. Enable the experimental **Custom plugin indexes** bundle in Plugins;
2. Open **Discover → Manage index sources** and add `https://write31bug.github.io/dsh-token-usage-board/market/index.json`;
3. Search for `Token Usage Board`, install and restart DSH.

### Via npm

```sh
dsh plugin --profile desktop add dsh-token-usage-board
```

Restart DSH; a **Usage** entry appears in the left sidebar.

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
- Credential change history stays on your machine (`~/.dsh/token-usage-board/`);
- Data/page routes are loopback-only and accept GET only;
- Data/page routes use DSH WebServer's default `auth: required` admission (Host/Origin checks + browser login credentials; unauthenticated requests receive 401), with the plugin's loopback, `Sec-Fetch-Site`, and `Origin` checks as a fallback (older DSH versions also use `connection.requestRejection`);
- No outbound network requests, no data collection.

## Standalone HTML version

```powershell
cd <仓库目录>
node .\build_usage_dashboard.mjs
```

Writes `index.html` and `usage.json`; requires Node >= 22.15.

## Compatibility

- DSH `>=0.2.0-rc.1 <0.5.0-0` (verified on 0.4.0-rc.1);
- Uses the Node runtime bundled with DSH (>= 22.15) for zstd session logs.

## License

MIT © 2026 haohao
