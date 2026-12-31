# DeepSeek Harness（DSH）Token 用量与费用看板

这是一个 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 的纯本地 **Token 统计与费用估算看板**：区分缓存命中与峰闲分时单价、自动排除分叉（fork）重复统计，一眼看清 Flash / Pro 与账号开销。零联网、不上传数据。

- **插件名**：`dsh-token-usage-board`
- **兼容性**：DSH `>=0.2.0-rc.1 <0.5.0-0`（已在 0.4.0-rc.1 验证）
- **隐私**：纯本地，零依赖，不联网、不上报。

![Token 用量与费用看板截图](preview.png)

## 为什么选这个看板

- **算得准，不虚高**：缓存读 / 非缓存输入分开计价 + 高峰 / 空闲分时半价 + 自动排除分叉会话复制历史；
- **算得清，可拆账**：A 登录账号 / B API Key 一键筛选，Flash / Pro 独立计价，点击日期即可钻取明细；
- **纯本地，更安心**：不读明文 Key，HTML 导出自动剔除会话标题与本地路径，适配 DSH 0.4 宿主准入与同源校验。

## 功能

- **缓存 / 非缓存拆分**：缓存读、非缓存输入、输出、缓存写分列展示，附缓存命中率与分项预估费用；
- **预估费用**：按 DeepSeek 官方价目（人民币 / 百万 tokens）逐条请求估算，区分高峰 / 空闲时段，点击页脚查看完整价目弹窗；
- **热力图**：每天 / 每周 / 累计总量三种口径，可切换「总 token / 非缓存」；
- **今日流量**：展示今日（截至当前）的请求数、Token 构成、预估费用和缓存命中率，并与昨日全天对比增减，跟随账号筛选联动；
- **按账号与按模型**：A = DeepSeek 登录账号路由，B = API Key 路由；`deepseek-flash` 与 `deepseek-v4-pro` 分别计价；
- **单日明细**：点击表格行或热力图格子，弹出按当前账号筛选后的当天 flash/pro 拆分（token、命中率、峰/闲请求数、费用）；
- **凭据提示**：显示 API Key 的 SHA-256 指纹（12 位），Key 变更后给出紧凑提示；
- **桌面端刷新**：支持在浏览器与 DSH 桌面端（`dsh-app:`）直接点击手动刷新。

## 安装

### 通过 npm（推荐）

```sh
dsh plugin --profile desktop add dsh-token-usage-board
```

### 通过 DSH 插件市场

1. DSH →「插件」→ 开启实验性「自定义插件索引」；
2. 「发现」→「管理索引源…」→ 添加：
   `https://write31bug.github.io/dsh-token-usage-board/market/index.json`
3. 搜索 `Token Usage` 或 `dsh-token-usage-board` 安装，重启 DSH。

## 统计口径

- 读取 `~/.dsh/sessions/<workspace>/<session>/session.v4.jsonl.zstd`（zstd 帧流，进程内解码）；
- 使用每条 `assistant/message` 的 `usage` 字段：`inputTokens`、`outputTokens`、`cacheReadTokens`、`cacheWriteTokens`、`totalTokens`；
- 按 `model/selection` / `request/header` 的 provider 归属账号：`deepseek-account` → A，`deepseek-official` → B；
- 单条请求预估费用 = `缓存读 × 命中价 + (非缓存输入 + 缓存写) × 未命中价 + 输出 × 输出价`，高峰/空闲按北京时间判定。

官方价目（元 / 百万 tokens，抓取日期 2026-12-02）：

| 模型 | 时段 | 缓存命中 | 缓存未命中 | 输出 |
|---|---|---|---|---|
| DeepSeek V4.1 Flash（`deepseek-flash`） | 高峰 | ¥0.04 | ¥2 | ¥8 |
| 同上 | 空闲 | ¥0.02 | ¥1 | ¥4 |
| DeepSeek V4 Pro（`deepseek-v4-pro`） | 高峰 | ¥0.30 | ¥9 | ¥27 |
| 同上 | 空闲 | ¥0.15 | ¥4.5 | ¥13.5 |

高峰时段：北京时间周一至周五 9:00–12:00、14:00–18:00（不含中国法定节假日）。估算未内置节假日表，也未包含搜索、文件解析、语音等按次计费项，实际账单以 DeepSeek 平台为准。

## 隐私与安全

- 只读本机会话日志，以及 `~/.dsh/.credentials.yaml` 中凭据的 **SHA-256 指纹**（前 12 位），不读取明文、不外传；HTML 页面数据自动剔除会话标题与本地目录路径；
- 凭据变更记录保存在本机 `~/.dsh/token-usage-board/credential-history.json`；
- 页面与数据路由由 DSH 默认 `auth: required` 准入，并叠加 loopback、同源同端口 `Origin`、`Sec-Fetch-Site` 与 `CSP` / `X-Frame-Options: SAMEORIGIN` 保护，仅接受 GET；
- 不采集、不上传任何数据，不发起外部网络请求。

## 兼容性

- DSH `>=0.2.0-rc.1 <0.5.0-0`（已在 0.4.0-rc.1 验证）；
- 依赖 DSH 运行时内置 Node >= 22.15（用于 zstd 解压）；
- 桌面版与 `dsh web` 均可使用。

## 开发

- 源码：https://github.com/write31bug/dsh-token-usage-board
- 测试：`npm test`（23 例）
- 另附 standalone HTML 版本，可在没有 DSH 时直接生成本地看板。

## License

MIT
