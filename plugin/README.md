# dsh-token-usage-board

DeepSeek Harness Token 用量看板插件：在左侧栏新增「用量」面板，统计本机会话日志里的 token 消耗。

Token usage dashboard for DeepSeek Harness: adds a Usage panel that reads local session logs. No network calls, no telemetry.

## 功能

- **缓存 / 非缓存拆分**：缓存读、非缓存输入、输出、缓存写分列展示；
- **预估费用**：按 DeepSeek 官方价目（人民币 / 百万 tokens）估算，区分高峰/空闲时段，仅供参考；
- **缓存命中率**（缓存读 ÷（缓存读 + 非缓存输入））；
- **热力图**：每天 / 每周 / 累计总量三种口径，可切换「总 token / 非缓存」；
- **按账号**（A = DeepSeek 登录账号路由，B = API Key 路由）与**按模型**统计；
- **凭据提示**：显示 API Key 的 SHA-256 指纹，并在 Key 变更后提示「历史用量未拆分」；
- 覆盖本地所有会话，自然日按 Asia/Shanghai 切分。

## 安装

方式一（推荐）：DSH 插件页 →「发现」→ 添加索引源（索引地址见项目主页 / PUBLISHING.md）→ 安装 `dsh-token-usage-board`。

方式二：DSH 自带包管理器（需要 pnpm）：

```sh
dsh plugin --profile desktop add dsh-token-usage-board
```

安装后重启 DSH，左侧栏会出现「用量」入口。

## 隐私与安全

- 只读本机会话日志 `~/.dsh/sessions`，以及 `~/.dsh/.credentials.yaml` 中的凭据**指纹**（SHA-256，仅 12 位，不读取明文、不外传）；
- 凭据变更记录写在本机 `~/.dsh/token-usage-board/credential-history.json`，不会进入仓库；
- 页面与数据只通过本机 loopback 路由提供（`/api/dsh-token-usage/data`、`/page`），仅接受 loopback GET；
- 不采集、不上传任何使用数据，也不发起外部网络请求。

## 兼容性

- DSH `>=0.2.0-rc.1 <0.3.0-0`（已在 0.2.2-rc.5 验证）；
- 依赖 DSH 运行时内置的 Node >= 22.15（用于解压 zstd 会话日志）；
- 桌面版与 Web 版（`dsh web`）均可使用。

## 更多

- 源码仓库：https://github.com/write31bug/dsh-token-usage-board
- 项目说明、截图与 standalone 版本见仓库根目录 README。

## License

MIT
