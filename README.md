# DSH 用量看板

DeepSeek Harness 的 Token 用量看板：热力图 + 统计卡 + **缓存/非缓存拆分** + A/B 路由归属 + 凭据变更提示。只读本机会话日志，不联网、不上传数据。

提供两种形态：

1. **DSH 插件**（推荐）：左侧栏「用量」入口，主面板内嵌看板，打开即读最新数据；
2. **standalone 本地 HTML**：运行脚本生成 `index.html`，浏览器打开（快照）。

两者共用同一份聚合代码（`plugin/lib/aggregate.js`）。

## 功能

- **缓存 / 非缓存拆分**：缓存读、非缓存输入、输出、缓存写分列展示，附缓存命中率；
- **预估费用**：按 DeepSeek 官方价目（人民币 / 百万 tokens）估算，缓存命中/未命中、输出分别计价，并区分高峰/空闲时段；
- **热力图**：每天 / 每周 / 累计总量三种口径，可切换「总 token / 非缓存」着色；
- **按账号**：A = DeepSeek 登录账号路由（`deepseek-account`），B = API Key 路由（`deepseek-official`），各自显示预估费用；
- **按模型**：provider + 模型维度统计，并给出该模型的预估费用（Flash / Pro 分别计价）；
- **凭据提示**：显示 API Key 的 SHA-256 指纹，Key 变化后提示「历史用量未拆分」；
- **按日明细**：默认最近 10 天，可切 7/14/30/90 天或自选起止日期；点击任意一天弹出 flash / pro 分开的 token 与费用明细。

## 截图

![standalone 看板](preview.png)

> 截图使用合成演示数据，不含真实用量。

## 安装

### 方式一：DSH 插件（推荐）

1. 插件页开启实验性「自定义插件索引」；
2. 「发现」→「管理索引源…」→ 添加索引地址 `https://write31bug.github.io/dsh-token-usage-board/market/index.json`；
3. 搜索 `Token Usage Board` 或 `dsh-token-usage-board`，安装后重启 DSH。

### 方式二：npm

已发布到 npm：[dsh-token-usage-board](https://www.npmjs.com/package/dsh-token-usage-board)（当前版本 0.2.6）。

```sh
# 桌面版
dsh plugin --profile desktop add dsh-token-usage-board
# Web 版（dsh web）
dsh plugin --profile web add dsh-token-usage-board
```

安装后重启 DSH，左侧栏出现「用量」。

### 方式三：本地开发

在 DSH profile 里把依赖指到本地目录：

```json
{ "dependencies": { "dsh-token-usage-board": "link:D:\\path\\to\\dsh-token-usage-board\\plugin" } }
```

并把它加入 `dsh.profile.bundles`，然后 `pnpm install`。

## 使用与刷新

- 数据来自 DSH 写入的会话日志，页面打开时由 Host 现算（30 秒缓存）；
- 热力图右上可切换统计口径与着色口径；顶部可筛选全部 / A 账号 / B Key；
- 插件代码更新后：Host 侧需重载插件（HMR 或重启 DSH），浏览器侧刷新窗口即可。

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

## 费用估算（0.2.0）

按 DeepSeek 官方价目估算，币种人民币，单位 **元 / 百万 tokens**：

| 模型 | 时段 | 输入（缓存命中） | 输入（缓存未命中） | 输出 |
|---|---|---|---|---|
| DeepSeek V4.1 Flash（`deepseek-flash`） | 高峰 | ¥0.04 | ¥2 | ¥8 |
| 同上 | 空闲 | ¥0.02 | ¥1 | ¥4 |
| DeepSeek V4 Pro（`deepseek-v4-pro`） | 高峰 | ¥0.30 | ¥9 | ¥27 |
| 同上 | 空闲 | ¥0.15 | ¥4.5 | ¥13.5 |

- **高峰时段**：北京时间周一至周五（不含中国法定节假日）9:00–12:00、14:00–18:00；其余时段为空闲时段，价格约为高峰的一半；
- 价目抓取日期 2026-12-02，来源：[DeepSeek API 模型与价格](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)；官方调价时更新 `plugin/lib/pricing.js`；
- 计算口径：`缓存读 × 命中价 + (非缓存输入 + 缓存写) × 未命中价 + 输出 × 输出价`；
- **这是估算，不代表实际账单**：未内置中国法定节假日表（节假日按工作日算会略高），且未包含搜索、文件解析、语音等按次计费项；实际金额以 DeepSeek 平台账单为准。

## 换 Key / 换登录账号会怎样

DSH 会话日志只记录 provider（`deepseek-official` / `deepseek-account`），**不记录具体 Key 或账号身份**。所以：

- 换同一账号的另一把 Key：仍算在 B，旧账新账混在一起；
- 换另一个账号登录：仍算在 A，同样混合；
- 官网 / App 的用量不在本地日志里。

插件会读取 `~/.dsh/.credentials.yaml` 计算当前 API Key 的 SHA-256 指纹（仅 12 位）并记录变化时间（`~/.dsh/token-usage-board/credential-history.json`），页面上给出「检测到 N 次 Key 变更 · 历史用量未拆分」。登录 token 每次登录会轮换，只能记录「已登录/未登录」变化。

需要真正分账时的方案：换 Key/账号前归档旧 `usage.json`/`index.html` 后重置；或给不同 Key 配不同 provider 以便按 provider 分桶（可继续扩展）。

## 隐私与安全

- 只读 `~/.dsh/sessions` 与本机 `.credentials.yaml` 中的指纹；
- 数据路由只监听 loopback，仅接受 GET；
- 不发起外部网络请求，不上传任何数据；
- 凭据历史只在本地 `~/.dsh/token-usage-board/`，不进入仓库。

## standalone 本地版

```powershell
cd <仓库目录>
node .\build_usage_dashboard.mjs
```

生成 `index.html` 与 `usage.json`；默认读 `%USERPROFILE%\.dsh\sessions`，可用 `--dsh-home`、`--out` 覆盖；要求 Node >= 22.15。

## 项目结构

```text
plugin/                  # DSH 插件（npm 包发布内容）
├── package.json         # dsh.bundle.patch + dsh.client + engines.dsh
├── cordis.patch.yml
├── README.md / LICENSE
└── lib/
    ├── index.js         # Host：loopback 数据与页面路由
    ├── client.js        # 浏览器侧：侧栏入口 + main 面板
    ├── aggregate.js     # 日志解析、聚合、凭据指纹与历史
    ├── pricing.js       # 官方价目表与费用估算（2026-12-02）
    └── page-template.html
market/                  # 插件市场索引（format 1）与图标
build_usage_dashboard.mjs# standalone 生成器
```

## 开发与验证

- `node --check` 检查入口文件，`node --test tests/pricing.test.mjs tests/aggregate.test.mjs` 跑单元测试；
- `npm pack --dry-run` 验证 npm 包内容；
- 本地验证插件：写入 profile 后重启 DSH，检查 `/api/dsh-token-usage/data` 与 `/page` 返回 200；
- 用带浏览器 session cookie 的 headless 浏览器可自动验证侧栏页面渲染。

## 收录声明

本项目授权 DSH Plugin（[https://dsh-plugin.org/](https://dsh-plugin.org/)）收录本仓库，并在该站展示插件信息。

本仓库包含可供 DSH 插件目录扫描的根目录 `package.json`（包名 `dsh-token-usage-board`、版本号与 npm 发布一致），插件本体与 npm 发布内容位于 `plugin/`。

## License

MIT（Copyright © 2026 haohao）

英文说明见 [README.en.md](README.en.md)；发布步骤见 [PUBLISHING.md](PUBLISHING.md)。
