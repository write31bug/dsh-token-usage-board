# Token Usage & Cost Board for DeepSeek Harness (DSH)

A local-first **token & CNY cost tracker** for [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (DSH): prompt caching split, cache hit rate, peak/off-peak official pricing, Flash vs Pro breakdown, fork-session deduplication, and activity heatmap. Zero network calls, no telemetry, **DSH 0.4 ready**.

- **Plugin name:** `dsh-token-usage-board`
- **Works with:** DSH `>=0.2.0-rc.1 <0.5.0-0` (verified on 0.4.0-rc.1)
- **Privacy:** local-only, zero runtime dependencies. No network calls, no telemetry, no account tokens sent anywhere.

![Token Usage & Cost Board screenshot](preview.png)

## Why this dashboard

- **Accurate, never inflated** — separates cache read vs uncached input, applies peak/off-peak CNY rates, and excludes copied history from forked sessions so usage never double-counts.
- **Clear cost attribution** — filter by A (DeepSeek login route) or B (API key route), price Flash vs Pro separately, and drill into any day from the table or heatmap.
- **Local-first & hardened** — never reads plaintext keys, strips session titles and local paths from embedded HTML data, and enforces DSH 0.4 admission + same-origin loopback checks.

## Features

- **Cached vs uncached split** — cache read, uncached input, output and cache write shown separately, plus cache hit rate and per-item cost.
- **Estimated cost in CNY** — priced per request with DeepSeek's official price list; peak vs off-peak rates applied per request timestamp, with a dedicated pricing modal.
- **Heatmap** — daily, weekly and cumulative views, switchable between total tokens and uncached tokens.
- **Today's traffic** — today's requests (so far), token mix, estimated cost and cache hit rate, with change versus yesterday's full day and the active account filter.
- **Per-account and per-model breakdown** — A = requests routed through the DeepSeek login account, B = requests routed through an API key; models such as `deepseek-flash` and `deepseek-v4-pro` are priced separately.
- **Day detail** — click any day (table row or heatmap cell) for the active account's flash/pro split with tokens, hit rate, peak/off-peak request counts and cost.
- **Credential awareness & desktop refresh** — shows a SHA-256 fingerprint (12 hex chars) of the configured API key with compact change warnings; manual refresh works natively on browser and DSH desktop (`dsh-app:`).

## Install

### Via npm (recommended)

```sh
dsh plugin --profile desktop add dsh-token-usage-board
```

### Via the DSH plugin market

1. Open DSH → **Plugins** → enable **Custom plugin indexes** (experimental).
2. Go to **Discover** → **Manage index sources…** → add:
   `https://write31bug.github.io/dsh-token-usage-board/market/index.json`
3. Search for `Token Usage` or `dsh-token-usage-board` and install, then restart DSH.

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

- Reads local session logs and the **fingerprint** only (SHA-256, first 12 hex chars) of `~/.dsh/.credentials.yaml` — plaintext keys are never read, stored or transmitted; embedded HTML data strips session titles and local paths.
- Credential-change history is stored locally at `~/.dsh/token-usage-board/credential-history.json`.
- Data and page routes are guarded by DSH's default `auth: required` admission plus loopback, same-host/port `Origin`, `Sec-Fetch-Site`, `CSP`, and `X-Frame-Options: SAMEORIGIN` headers, accepting GET only.
- No external network requests, no telemetry, no uploads.

## Compatibility

- DSH `>=0.2.0-rc.1 <0.5.0-0` (verified on 0.4.0-rc.1).
- Requires the DSH runtime's Node >= 22.15 (for zstd session-log decompression).
- Works in the desktop app and in `dsh web`.

## Development

- Source: https://github.com/write31bug/dsh-token-usage-board
- Tests: `npm test` (23 cases)
- A standalone HTML version is included for local use without DSH.

## License

MIT
