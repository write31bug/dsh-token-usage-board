# DeepSeek Harness（DSH）Token 用量看板

这是一个 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 插件：在左侧栏新增「用量」面板，统计本机会话日志里的 token 消耗——缓存/非缓存拆分、缓存命中率、按官方价目估算的人民币费用、贡献热力图，以及按账号与模型统计。

- **插件名**：`dsh-token-usage-board`
- **兼容性**：DSH `>=0.2.0-rc.1 <0.5.0-0`（已在 0.4.0-rc.1 验证）
- **隐私**：纯本地，不联网、不上报。

![Token 用量看板截图](preview.png)

## 功能

- **缓存 / 非缓存拆分**：缓存读、非缓存输入、输出、缓存写分列展示，附缓存命中率（缓存读 ÷（缓存读 + 非缓存输入））；
- **预估费用**：按 DeepSeek 官方价目（人民币 / 百万 tokens）逐条请求估算，缓存命中/未命中/输出分别计价，并根据请求时间区分高峰/空闲时段；
- **热力图**：每天 / 每周 / 累计总量三种口径，可切换「总 token / 非缓存」；
- **按账号与按模型**：A = DeepSeek 登录账号路由，B = API Key 路由；`deepseek-flash` 与 `deepseek-v4-pro` 分别计价；
- **单日明细**：点击表格行或热力图格子，弹出当天 flash/pro 拆分（token、命中率、峰/闲请求数、费用）；
- **凭据提示**：显示 API Key 的 SHA-256 指纹（12 位），Key 变更后提示「历史用量未拆分」；
- **日期范围**：按日明细默认最近 10 天，支持 7/14/30/90 天快捷切换与自定义起止日期。

## 安装

### 通过 DSH 插件市场

1. DSH →「插件」→ 开启实验性「自定义插件索引」；
2. 「发现」→「管理索引源…」→ 添加：
   `https://write31bug.github.io/dsh-token-usage-board/market/index.json`
3. 搜索 `Token Usage Board` 或 `dsh-token-usage-board` 安装，重启 DSH。

### 通过 npm

```sh
dsh plugin --profile desktop add dsh-token-usage-board
```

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

- 只读本机会话日志，以及 `~/.dsh/.credentials.yaml` 中凭据的 **SHA-256 指纹**（前 12 位），不读取明文、不外传；
- 凭据变更记录保存在本机 `~/.dsh/token-usage-board/credential-history.json`；
- 页面与数据只通过 loopback 路由提供，且仅接受 loopback GET；
- 不采集、不上传任何数据，不发起外部网络请求。

## 兼容性

- DSH `>=0.2.0-rc.1 <0.5.0-0`（已在 0.4.0-rc.1 验证）；
- 依赖 DSH 运行时内置 Node >= 22.15（用于 zstd 解压）；
- 桌面版与 `dsh web` 均可使用。

## 开发

- 源码：https://github.com/write31bug/dsh-token-usage-board
- 测试：`node --test tests/pricing.test.mjs tests/aggregate.test.mjs`（14 例）
- 另附 standalone HTML 版本，可在没有 DSH 时直接生成本地看板。

## License

MIT
