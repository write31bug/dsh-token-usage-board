# DSH Token Usage Board

A local-first token usage dashboard for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH). It reads DSH session logs on your machine, splits **cached vs uncached tokens**, draws a daily/weekly activity heatmap, attributes usage to DSH routes (signed-in account vs API-key) and shows credential-fingerprint hints. No network calls, no telemetry.

## Features

- Cached vs uncached token breakdown (cache read / uncached input / output / cache write) with cache hit rate;
- Heatmap by day / week / cumulative, colored by total tokens or uncached tokens;
- Per-account (A = signed-in DeepSeek account route, B = API-key route) and per-model breakdown;
- API-key fingerprint (SHA-256, 12 chars) and change hints;
- Last-14-days table with requests, uncached input, output, cache read, hit rate and total.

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

## Privacy & security

- Reads `~/.dsh/sessions` and only credential **fingerprints** from `~/.dsh/.credentials.yaml`;
- Credential change history stays on your machine (`~/.dsh/token-usage-board/`);
- Data/page routes are loopback-only and accept GET only;
- No outbound network requests, no data collection.

## Standalone HTML version

```powershell
cd D:\work\project\dsh-token-usage-board
node .\build_usage_dashboard.mjs
```

Writes `index.html` and `usage.json`; requires Node >= 22.15.

## Compatibility

- DSH `>=0.2.0-rc.1 <0.3.0-0` (verified on 0.2.2-rc.5);
- Uses the Node runtime bundled with DSH (>= 22.15) for zstd session logs.

## License

MIT © 2026 haohao
