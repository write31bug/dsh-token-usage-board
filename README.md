# DSH 用量看板

从 DeepSeek Harness 的本地会话日志统计 Token 用量：热力图 + 统计卡 + **缓存/非缓存拆分** + A/B 路由拆分 + 凭据变更提示。纯本地运行，不联网、不上传任何数据。

两种形态：

1. **DSH 插件**（推荐）：左侧栏「用量」入口，主面板内嵌看板。
2. **standalone 本地 HTML**：跑脚本生成 `index.html`，浏览器打开。

两者共用 `plugin/lib/aggregate.js` 的聚合口径。

## 缓存 vs 非缓存（2026-12-01 更新）

| 指标 | 含义 |
|---|---|
| 非缓存输入 | `inputTokens`（未命中缓存的提示词） |
| 输出 | `outputTokens` |
| 缓存读 | `cacheReadTokens`（命中前缀缓存的部分） |
| 缓存写 | `cacheWriteTokens`（一般 0） |
| 合计 | 以上四项之和 |
| 缓存命中率 | 缓存读 ÷（缓存读 + 非缓存输入） |

页面上的体现：

- 统计卡「累计 Token 数」下方直接给出 **缓存 X · 非缓存 Y**，并新增「缓存命中率」卡；
- 新增「Token 结构」卡：非缓存输入 / 输出 / 缓存读（有缓存写时也会显示）的数值、占比与条形；
- 热力图右上角多一组口径开关：**总 token / 非缓存**（只改变热力图着色口径，卡片合计始终是总 token）；
- 「最近 14 天」表格拆成 非缓存输入 / 输出 / 缓存读 / 命中率 / 合计；
- 悬停热力图单日会显示当天四项明细。

注意：缓存读单价低于非缓存输入，**不要用总 token × 单一单价**估算费用。

## 换 Key / 换登录账号会怎样（重要）

结论先说：**不会自动另起一套账，历史与新增会继续累加在同一个桶里。**

原因：DSH 会话日志只记录 **provider id**（`deepseek-official` = API Key 路由，`deepseek-account` = 登录账号路由），**不记录具体是哪把 Key、哪个账号**。所以：

- 换同一账号下的另一把 Key：仍记在 **B**，旧 Key 与新 Key 的用量混在一起；
- 换成另一个 DeepSeek 账号登录：仍记在 **A**，同样混在一起；
- 官网 / App 的用量本来就不在本地日志里。

插件现在能做的补偿：

- 读取 `~/.dsh/.credentials.yaml`，计算当前 API Key 的 SHA-256 指纹（只保留 12 位，不读明文、不外传），显示在页面凭据条；
- 每次生成数据时对比指纹，变化就记录一条到 `~/.dsh/token-usage-board/credential-history.json`，页面出现「检测到 N 次 Key 变更 · 历史用量未拆分」；
- 登录账号的 token 每次登录都会轮换，不能当稳定身份，所以只记录「已登录/未登录」变化，**无法判断是否换了账号**。

这意味着：从记录开始的时间点以后，可以知道「什么时候换过 Key」；但**换 Key 之前的用量无法回溯拆分**——日志里根本没有这个信息。

### 如果确实需要分账，三个可选方案

1. **归档重置**：换 Key / 换账号前，把当前 `usage.json` 和 `index.html` 归档为旧账截止，然后清空历史数据重新记（可以加一个「归档并重置」脚本或按钮）。
2. **用不同 provider 隔离**：在 DSH 设置 → 模型里，给不同 Key 配置不同的自定义 provider（pi-ai 路由），这样日志 provider 不同，插件可以按 provider 分桶。当前所有未知 provider 会先归到「其他路由」，需要我扩展成按 provider 名分开统计。
3. **只按时间线记录**：保留现在的行为，用凭据变更时间戳作为分界参考，手动对账。

## DSH 插件

### 安装状态（desktop profile）

已写入 `%USERPROFILE%\.dsh\profiles\desktop\package.json`：

- `dependencies`: `"dsh-token-usage-board": "link:D:\\work\\project\\dsh-token-usage-board\\plugin"`
- `dsh.profile.bundles` 末尾追加 `"dsh-token-usage-board"`
- 已执行 `pnpm install`；原配置备份 `package.json.bak-token-usage`、`cordis.patch.yml.bak-token-usage`

加载后左侧栏出现「用量」入口。

### 结构

```text
plugin/
├── package.json          # dsh.bundle.patch + dsh.client 声明
├── cordis.patch.yml      # 把插件插入 profile
└── lib/
    ├── index.js          # Host：GET /api/dsh-token-usage/data 与 /page（仅 loopback）
    ├── client.js         # 浏览器侧：侧栏图标 + main 面板 iframe
    ├── aggregate.js      # 日志解析、聚合、凭据指纹与历史
    └── page-template.html# 看板模板
```

### 更新与卸载

- 改 Host 代码：需要重载插件（DSH HMR 或重启应用；profile 里把该 bundle 关闭再开启也可以）。浏览器侧刷新窗口即可。
- 卸载：从 profile 的 bundles 与 dependencies 移除，重跑 `pnpm install`，或恢复备份文件。

## standalone 本地版

```powershell
cd D:\work\project\dsh-token-usage-board
node .\build_usage_dashboard.mjs
```

生成 `index.html` 和 `usage.json`。默认读 `%USERPROFILE%\.dsh\sessions`，可用 `--dsh-home`、`--out` 覆盖；要求 Node >= 22.15。

## 数据口径与限制

1. 只统计 DSH 内发出的请求，来自 `~/.dsh/sessions`；官网 / App / 其他客户端不在内。
2. A 账号（`deepseek-account`）只有在 DSH 中选择「DeepSeek 账号」路由时才有数据；默认走 API Key 路由，因此 A 为 0 属正常。
3. Token 数取自提供方返回的 usage；标题生成等辅助请求没有 usage 记录，未计入。
4. 自然日按 Asia/Shanghai（UTC+8）；统计窗口最近 365 天（对齐到周起始）。
5. 日志是 zstd 分帧追加格式，脚本逐帧解压；凭据指纹写在本机 `~/.dsh/token-usage-board/`，不进入仓库。

## 验证记录（2026-12-01）

- 插件路由（带浏览器 session cookie）：`/api/dsh-token-usage/data`、`/page` 200。
- 客户端 bundle：`/plugins/??dsh-token-usage-board/client.js&rev=…` 200。
- 界面：headless Edge + CDP 打开 GUI，点击侧栏「用量」，主面板 iframe 渲染新版看板；切换「总 token / 非缓存」生效。截图 `plugin-inapp.png`。

## 文件

| 文件 | 说明 |
|---|---|
| `plugin/` | DSH 插件（Host 路由 + 浏览器侧栏 + 聚合 + 模板） |
| `build_usage_dashboard.mjs` | standalone 生成器 |
| `index.html` / `usage.json` | standalone 生成物 |
| `preview.png` | standalone 看板截图 |
| `plugin-inapp.png` | 插件在 DSH 内的截图 |

## 后续可扩展

- 「归档并重置」：换 Key/账号前导出旧账并清空历史。
- 按 provider 分桶：把未知 provider 单独列出，支持多 Key 隔离。
- 费用估算：加价格表，区分缓存读与非缓存输入单价。
- 纯 React 页面替换 iframe。
