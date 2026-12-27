# DSH Token Usage Board · DSH 用量看板

[![DeepSeek Harness](https://img.shields.io/badge/DeepSeek%20Harness-plugin-4D6BFE)](https://github.com/deepseek-ai/deepseek-harness) [![npm](https://img.shields.io/npm/v/dsh-token-usage-board)](https://www.npmjs.com/package/dsh-token-usage-board) [![MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE) [![CI](https://github.com/write31bug/dsh-token-usage-board/actions/workflows/ci.yml/badge.svg)](https://github.com/write31bug/dsh-token-usage-board/actions/workflows/ci.yml) [![DSH Market 收录](https://raw.githubusercontent.com/2BingLing/dsh-market/master/assets/readme/badge-listed-zh.svg)](https://dsh.market/)

Token usage dashboard plugin for **DeepSeek Harness (DSH)**: cached vs uncached tokens, cache hit rate, estimated CNY cost, contribution heatmap, and per-account / per-model breakdown — computed locally from DSH session logs. No network calls, no telemetry.

DeepSeek Harness 的 Token 用量看板插件：缓存/非缓存拆分、缓存命中率、按官方价目估算人民币费用、热力图，以及按账号与模型统计。只读本机会话日志，不联网、不上传数据。

![standalone 看板](preview.png)

> 截图使用合成演示数据，不含真实用量。

## English

### Features

- **Cached vs uncached split** — cache read, uncached input, output and cache write shown separately, plus cache hit rate.
- **Estimated cost in CNY** — priced per request from DeepSeek's official price list (cache hit / miss / output, peak vs off-peak).
- **Heatmap** — daily / weekly / cumulative views, total tokens or uncached tokens.
- **Per-account and per-model** — A = DeepSeek login route, B = API key route; Flash and Pro priced separately.
- **Day detail** — click a day (table row or heatmap cell) for the Flash/Pro split; default range 10 days with custom picker.
- **Credential awareness** — shows the API key's SHA-256 fingerprint (12 hex chars) and warns when the key changes.
- **Fork-safe** — forked sessions copy history; copied events are excluded so usage is never double counted.

### Install

DSH → **Plugins** → enable **Custom plugin indexes** (experimental) → **Discover** → add index source
`https://write31bug.github.io/dsh-token-usage-board/market/index.json` → install `dsh-token-usage-board` → restart DSH.

Or:

```sh
dsh plugin --profile desktop add dsh-token-usage-board
dsh plugin --profile web add dsh-token-usage-board   # dsh web
```

Standalone HTML: `node build_usage_dashboard.mjs` → open `index.html`.

### Compatibility

DSH `>=0.2.0-rc.1 <0.5.0-0` (verified on 0.4.0-rc.1); Node >= 22.15 inside the DSH runtime.

## 功能

- **缓存 / 非缓存拆分**：缓存读、非缓存输入、输出、缓存写分列展示，附缓存命中率；
- **预估费用**：按 DeepSeek 官方价目（人民币 / 百万 tokens）估算，缓存命中/未命中、输出分别计价，并区分高峰/空闲时段；
- **热力图**：每天 / 每周 / 累计总量三种口径，可切换「总 token / 非缓存」着色；
- **按账号**：A = DeepSeek 登录账号路由（`deepseek-account`），B = API Key 路由（`deepseek-official`），各自显示预估费用；
- **按模型**：provider + 模型维度统计，并给出该模型的预估费用（Flash / Pro 分别计价）；
- **按日明细**：默认最近 10 天，可切 7/14/30/90 天或自选起止日期；点击任意一天弹出 flash / pro 分开的 token 与费用明细；
- **分叉去重**：DSH 分叉会话会复制父会话历史，复制部分不计入统计，避免用量翻倍；
- **凭据提示**：显示 API Key 的 SHA-256 指纹，Key 变化后提示「历史用量未拆分」。

## 安装

### 方式一：DSH 插件市场（推荐）

1. 插件页开启实验性「自定义插件索引」；
2. 「发现」→「管理索引源…」→ 添加索引地址 `https://write31bug.github.io/dsh-token-usage-board/market/index.json`；
3. 搜索 `Token Usage Board` 或 `dsh-token-usage-board`，安装后重启 DSH。

### 方式二：npm

已发布到 npm：[dsh-token-usage-board](https://www.npmjs.com/package/dsh-token-usage-board)。

```sh
# 桌面版
dsh plugin --profile desktop add dsh-token-usage-board
# Web 版（dsh web）
dsh plugin --profile web add dsh-token-usage-board
```

### 方式三：本地开发

在 DSH profile 里把依赖指到本仓库根目录：

```json
{ "dependencies": { "dsh-token-usage-board": "link:D:\\path\\to\\dsh-token-usage-board" } }
```

并把它加入 `dsh.profile.bundles`，然后 `pnpm install`。

## 缓存与非缓存口径

| 指标 | 含义 |
|---|---|
| 非缓存输入 | `inputTokens`（未命中缓存的提示词） |
| 输出 | `outputTokens` |
| 缓存读 | `cacheReadTokens`（命中前缀缓存的部分） |
| 缓存写 | `cacheWriteTokens`（一般 0） |
| 合计 | 以上四项之和 |
| 缓存命中率 | 缓存读 ÷（缓存读 + 非缓存输入） |

缓存读单价低于非缓存输入，**不要用总 token × 单一单价估算费用**。

## 费用估算

按 DeepSeek 官方价目估算，币种人民币，单位 **元 / 百万 tokens**：

| 模型 | 时段 | 输入（缓存命中） | 输入（缓存未命中） | 输出 |
|---|---|---|---|---|
| DeepSeek V4.1 Flash（`deepseek-flash`） | 高峰 | ¥0.04 | ¥2 | ¥8 |
| 同上 | 空闲 | ¥0.02 | ¥1 | ¥4 |
| DeepSeek V4 Pro（`deepseek-v4-pro`） | 高峰 | ¥0.30 | ¥9 | ¥27 |
| 同上 | 空闲 | ¥0.15 | ¥4.5 | ¥13.5 |

- **高峰时段**：北京时间周一至周五（不含中国法定节假日）9:00–12:00、14:00–18:00；其余时段为空闲时段，价格约为高峰的一半；
- 价目抓取日期 2026-12-02，来源：[DeepSeek API 模型与价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)；官方调价时更新 `lib/pricing.js`；
- 计算口径：`缓存读 × 命中价 + (非缓存输入 + 缓存写) × 未命中价 + 输出 × 输出价`；
- **这是估算，不代表实际账单**：未内置中国法定节假日表（节假日按工作日算会略高），且未包含搜索、文件解析、语音等按次计费项；实际金额以 DeepSeek 平台账单为准。

## 换 Key / 换登录账号会怎样

DSH 会话日志只记录 provider（`deepseek-official` / `deepseek-account`），**不记录具体 Key 或账号身份**。所以换同一账号的另一把 Key 仍算在 B、换另一个账号登录仍算在 A，新旧账会混在一起；官网 / App 的用量不在本地日志里。

插件会读取 `~/.dsh/.credentials.yaml` 计算当前 API Key 的 SHA-256 指纹（仅 12 位）并记录变化时间（`~/.dsh/token-usage-board/credential-history.json`），页面上给出「检测到 N 次 Key 变更 · 历史用量未拆分」。

## 隐私与安全

- 只读 `~/.dsh/sessions` 与本机 `.credentials.yaml` 中的指纹；
- 数据/页面路由由 DSH WebServer 默认的 `auth: required` 准入（Host/Origin 栅栏 + 浏览器登录凭据），未通过由宿主返回 401；插件再叠加 loopback + `Sec-Fetch-Site`/`Origin` 兜底校验（旧版 DSH 同时保留 `connection.requestRejection` 兼容），浏览器里其他网页（跨站）无法调用看板接口；
- 不发起外部网络请求，不上传任何数据；
- 凭据历史只在本地 `~/.dsh/token-usage-board/`，不进入仓库。

## standalone 本地版

```powershell
node .\build_usage_dashboard.mjs
```

生成 `index.html` 与 `usage.json`；默认读 `%USERPROFILE%\.dsh\sessions`，可用 `--dsh-home`、`--out` 覆盖；要求 Node >= 22.15。

## 项目结构

```text
lib/                      # 插件运行时代码（= npm 包内容根）
├── index.js              # Host：loopback 数据与页面路由
├── client.js             # 浏览器侧：侧栏入口 + main 面板
├── aggregate.js          # 日志解析、聚合、分叉去重、凭据指纹
├── pricing.js            # 官方价目表与费用估算（2026-12-02）
└── page-template.html    # 看板页面模板
cordis.patch.yml          # dsh.bundle patch：把插件挂进 profile
locale/                   # 发现页本地化（en/zh 详情入口）
docs/                     # 本地化详情文档与截图
market/                   # 插件市场索引（format 1）与图标
assets/icon-180.png       # 目录用位图图标
build_usage_dashboard.mjs # standalone 生成器
tests/                    # 单元测试（12 例）
```

## 开发与验证

- `npm test`（14 例单元测试：定价、聚合、分叉去重、解析缓存、容错）；
- `node --check lib/index.js lib/aggregate.js lib/pricing.js lib/client.js`；
- `npm run check:market` 校验市场索引（CI 中会安装 DSH 官方校验器做完整 format-1 校验）；
- `npm run check:pack` 验证 npm 包内容（应只有 lib/、locale/、docs/、cordis.patch.yml、README、LICENSE、package.json）；
- CI：GitHub Actions `.github/workflows/ci.yml`（语法、测试、索引、打包检查）。
- 本地验证插件：更新 profile 依赖后重启 DSH，检查 `/api/dsh-token-usage/data` 与 `/page` 返回 200。

英文说明见 [README.en.md](README.en.md)；发布步骤见 [PUBLISHING.md](PUBLISHING.md)。

## 收录声明

本项目授权 DSH Plugin（[https://dsh-plugin.org/](https://dsh-plugin.org/)）收录本仓库，并在该站展示插件信息。

仓库根目录即插件包（`package.json` 含 `dsh.bundle`、版本与 npm 发布一致），插件市场目录可按根目录直接绑定 npm 包。

## License

MIT（Copyright © 2026 haohao）
