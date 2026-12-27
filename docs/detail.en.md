# Token Usage Board for DeepSeek Harness (DSH)

A [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) plugin that adds a **Token Usage** panel to the sidebar: cached vs uncached tokens, cache hit rate, estimated CNY cost, a contribution heatmap, and per-account / per-model breakdown — all computed locally from DSH session logs.

- **Plugin name:** `dsh-token-usage-board`
- **Works with:** DSH `>=0.2.0-rc.1 <0.5.0-0` (verified on 0.4.0-rc.1)
- **Privacy:** local-only. No network calls, no telemetry, no account tokens sent anywhere.

![Token Usage Board screenshot](preview.png)

## Features

- **Cached vs uncached split** — cache read, uncached input, output and cache write shown separately, plus cache hit rate (cache read ÷ (cache read + uncached input)).
- **Estimated cost in CNY** — priced per request with DeepSeek's official price list (USD list differs); cache hit / cache miss / output each have their own rate, and peak vs off-peak hours are detected from each request timestamp.
- **Heatmap** — daily, weekly and cumulative views, switchable between total tokens and uncached tokens.
- **Per-account and per-model breakdown** — A = requests routed through the DeepSeek login account, B = requests routed through an API key; models such as `deepseek-flash` and `deepseek-v4-pro` are priced separately.
- **Day detail** — click any day (table row or heatmap cell) for a flash/pro split with tokens, hit rate, peak/off-peak request counts and cost.
- **Credential awareness** — shows a SHA-256 fingerprint (12 hex chars) of the configured API key and warns when the key changes, since historical usage is not split by key.
- **Date range picker** — daily table defaults to the last 10 days, with 7/14/30/90-day presets and a custom range.

## Install

### Via the DSH plugin market

1. Open DSH → **Plugins** → enable **Custom plugin indexes** (experimental).
2. Go to **Discover** → **Manage index sources…** → add:
   `https://write31bug.github.io/dsh-token-usage-board/market/index.json`
3. Search for `Token Usage Board` or `dsh-token-usage-board` and install, then restart DSH.

### Via npm

```sh
dsh plugin --profile desktop add dsh-token-usage-board
```

## How the numbers are computed

- Reads `~/.dsh/sessions/<workspace>/<session>/session.v4.jsonl.zstd` (append-only zstd frames, decoded in-process).
- Uses the `usage` field of every `assistant/message`: `inputTokens`, `outputTokens`, `cacheReadTokens`, `cacheWriteTokens`, `totalTokens`.
- Attributes each request to an account through its `model/selection` / `request/header` provider: `deepseek-account` → A, `deepseek-official` → B.
- Estimated cost per request: `cacheRead × cache-hit rate + (input + cacheWrite) × cache-miss rate + output × output rate`, with peak/off-peak rates by Beijing time.

Official price list used (CNY per 1M tokens, fetched 2026-12-02):

| Model | Period | Cache-hit input | Cache-miss input | Output |
|---|---|---|---|---|
| DeepSeek V4.1 Flash (`deepseek-flash`) | peak | ¥0.04 | ¥2 | ¥8 |
| same | off-peak | ¥0.02 | ¥1 | ¥4 |
| DeepSeek V4 Pro (`deepseek-v4-pro`) | peak | ¥0.30 | ¥9 | ¥27 |
| same | off-peak | ¥0.15 | ¥4.5 | ¥13.5 |

Peak hours: 09:00–12:00 and 14:00–18:00 Beijing time, Monday–Friday, excluding Chinese public holidays. The estimate ignores holidays (slightly overestimates on holidays) and other metered features such as search, file parsing or speech; the real bill is on the DeepSeek platform.

## Privacy and security

- Reads local session logs and the **fingerprint** only (SHA-256, first 12 hex chars) of `~/.dsh/.credentials.yaml` — plaintext keys are never read, stored or transmitted.
- Credential-change history is stored locally at `~/.dsh/token-usage-board/credential-history.json`.
- Data and the page are served only on loopback routes (`/api/dsh-token-usage/data`, `/api/dsh-token-usage/page`), GET-only from loopback peers.
- No external network requests, no telemetry, no uploads.

## Compatibility

- DSH `>=0.2.0-rc.1 <0.5.0-0` (verified on 0.4.0-rc.1).
- Requires the DSH runtime's Node >= 22.15 (for zstd session-log decompression).
- Works in the desktop app and in `dsh web`.

## Development

- Source: https://github.com/write31bug/dsh-token-usage-board
- Tests: `node --test tests/pricing.test.mjs tests/aggregate.test.mjs` (14 cases)
- A standalone HTML version is included for local use without DSH.

## License

MIT
