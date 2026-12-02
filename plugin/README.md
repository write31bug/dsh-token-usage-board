# dsh-token-usage-board

A **DeepSeek Harness (DSH)** plugin that adds a **Token Usage** panel to the sidebar: cached vs uncached tokens, cache hit rate, estimated CNY cost, contribution heatmap, and per-account / per-model breakdown — computed locally from DSH session logs. No network calls, no telemetry.

一个 **DeepSeek Harness（DSH）** 插件：在左侧栏新增「用量」面板，统计本机会话日志里的 token 消耗——缓存/非缓存拆分、缓存命中率、按官方价目估算的人民币费用、热力图，以及按账号与模型统计。纯本地，不联网、不上报。

![Token Usage Board](docs/preview.png)

## English

### Features

- **Cached vs uncached split** — cache read, uncached input, output and cache write; cache hit rate included.
- **Estimated cost in CNY** — priced per request from DeepSeek's official price list (cache hit / miss / output, peak vs off-peak).
- **Heatmap** — daily / weekly / cumulative views, total tokens or uncached tokens.
- **Per-account and per-model** — A = DeepSeek login route, B = API key route; `deepseek-flash` and `deepseek-v4-pro` priced separately.
- **Day detail** — click a day row or heatmap cell for a flash/pro split.
- **Privacy-first** — reads local logs only; shows an API key fingerprint (SHA-256, 12 hex chars), never plaintext keys.

### Install

DSH → **Plugins** → enable **Custom plugin indexes** → **Discover** → add index source
`https://write31bug.github.io/dsh-token-usage-board/market/index.json` → install `dsh-token-usage-board` → restart DSH.

Or:

```sh
dsh plugin --profile desktop add dsh-token-usage-board
dsh plugin --profile web add dsh-token-usage-board   # dsh web
```

### Compatibility

DSH `>=0.2.0-rc.1 <0.3.0-0` (verified on 0.2.2-rc.5); needs Node >= 22.15 inside the DSH runtime.

See the [full English guide](docs/detail.en.md) or the [repository README](https://github.com/write31bug/dsh-token-usage-board).

## 中文

### 功能

- **缓存 / 非缓存拆分**：缓存读、非缓存输入、输出、缓存写分列展示，附缓存命中率；
- **预估费用**：按 DeepSeek 官方价目（人民币 / 百万 tokens）逐条估算，区分高峰/空闲时段；
- **热力图**：每天 / 每周 / 累计总量三种口径，可切换「总 token / 非缓存」；
- **按账号与按模型**：A = DeepSeek 登录账号路由，B = API Key 路由；Flash / Pro 分别计价；
- **单日明细**：点击表格行或热力图格子查看当天 flash/pro 拆分；
- **凭据提示**：显示 API Key 的 SHA-256 指纹（12 位），不读取明文。

### 安装

方式一（推荐）：DSH →「插件」→ 开启实验性「自定义插件索引」→「发现」→ 添加索引源
`https://write31bug.github.io/dsh-token-usage-board/market/index.json` → 安装 `dsh-token-usage-board` → 重启 DSH。

方式二：`dsh plugin --profile desktop add dsh-token-usage-board`

### 兼容性

DSH `>=0.2.0-rc.1 <0.3.0-0`（已在 0.2.2-rc.5 验证）；依赖 DSH 运行时内置 Node >= 22.15。

详见[中文说明](docs/detail.zh.md)或[仓库 README](https://github.com/write31bug/dsh-token-usage-board)。

## Privacy / 隐私

Local-only: reads `~/.dsh/sessions` and only the fingerprint of `~/.dsh/.credentials.yaml`; serves data on loopback routes only; no external requests.

纯本地：只读本机会话日志与凭据指纹（SHA-256 前 12 位），数据仅通过 loopback 路由提供，不发起外部请求。

## Catalog listing / 收录声明

The plugin is listed by [DSH Plugin](https://dsh-plugin.org/) (community plugin catalog). 本项目授权 DSH Plugin（https://dsh-plugin.org/）收录并展示插件信息。

## License

MIT
