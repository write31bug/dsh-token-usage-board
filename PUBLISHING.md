# 发布指南（npm + 插件市场）

本文记录把 `dsh-token-usage-board` 发布到 npm、并接入 DSH 插件市场的步骤。当前项目已按发布形态整理好，剩下的步骤需要你的账号。

## 0. 先确认托管地址

当前状态：仓库已托管到 GitHub（`https://github.com/write31bug/dsh-token-usage-board`），索引已通过 GitHub Pages 发布，npm 包已发布 0.2.4（[npmjs.com/package/dsh-token-usage-board](https://www.npmjs.com/package/dsh-token-usage-board)）。以下记录已完成的步骤，URL 已切换到 GitHub：

- `plugin/package.json`：`repository` / `homepage` / `bugs`
- `market/index.json`：插件条目的 `homepage` / `repository`
- `README.md` / `README.en.md` / `plugin/README.md` 中的仓库链接

> 为什么推荐 GitHub：DSH 市场读取 `github.com` 仓库文件走官方 raw 主机，`gitlab.com` 走 API；其他主机（含 Gitee）回退到 git 部分克隆。安装源优先用 npm 时不受影响，但仓库放 GitHub 的详情页与生态曝光更好。

## 1. 本地验证

```powershell
cd D:\work\project\dsh-token-usage-board

# 语法检查
node --check plugin/lib/index.js
node --check plugin/lib/aggregate.js
node --check plugin/lib/client.js
node --test tests/pricing.test.mjs tests/aggregate.test.mjs

# 查看 npm 包内容（不会真的发布）
cd plugin
npm pack --dry-run
cd ..

# 确认索引 JSON 合法
node -e "JSON.parse(require('fs').readFileSync('market/index.json','utf8')); console.log('index ok')"
```

预期 `npm pack` 的包内包含：`package.json`、`README.md`、`LICENSE`、`cordis.patch.yml`、`lib/*.js`、`lib/page-template.html`。

## 2. 发布 npm 包（已完成，0.2.4）

```powershell
cd D:\work\project\dsh-token-usage-board\plugin
npm login          # 首次需要，浏览器/2FA 登录
npm publish        # 非 scope 包默认公开
```

> 如果账号启用了 **staged publishing**：`npm publish` 会先把版本放进 Staged Packages（新包会生成占位版本 `0.0.0-stage`），需要维护者在 npmjs.com 的「Staged Packages」页或用 `npm stage approve <stage-id>`（npm CLI ≥ 11.15）完成 2FA 批准后才会正式上线。0.2.4 已验证上线（`npm view dsh-token-usage-board version` → `0.2.4`）。

验证：

```powershell
npm view dsh-token-usage-board version dist.tarball
npm pack --dry-run
```

如果临时想用镜像验证，可配置 `npm config set registry https://registry.npmmirror.com`（发布仍需官方 registry）。

## 3. 推送代码仓库（已完成）

仓库：https://github.com/write31bug/dsh-token-usage-board（`master` 已推送，tag `v0.1.0` 已推送）。重复推送命令：

```powershell
cd D:\work\project\dsh-token-usage-board
git remote add origin https://github.com/<你的用户名>/dsh-token-usage-board.git
git push -u origin master
git tag v0.1.0
git push origin v0.1.0
```

## 4. 托管插件索引（已完成）

索引文件是 `market/index.json`，图标是 `market/icon.svg`。DSH 要求：HTTPS、**不跟随重定向**、2xx、最终地址；图标可以相对索引地址解析。

当前稳定地址：

```text
https://write31bug.github.io/dsh-token-usage-board/market/index.json
https://write31bug.github.io/dsh-token-usage-board/market/icon.svg
```

### 方案 A：GitHub Pages（推荐）

1. 仓库 Settings → Pages → Deploy from a branch：`master` / `/ (root)`；
2. 等待部署后，索引地址为：

```text
https://<用户名>.github.io/dsh-token-usage-board/market/index.json
```

3. 用浏览器或 `Invoke-WebRequest` 确认返回 200、内容为 JSON、无跳转；
4. 图标地址应为：`https://<用户名>.github.io/dsh-token-usage-board/market/icon.svg`。

### 方案 B：其他静态托管

- Cloudflare Pages / Netlify：把仓库根目录作为站点根发布，索引地址就是 `/market/index.json`；
- 对象存储（OSS/COS 等）：上传 `market/` 目录，确认公网 HTTPS 直链、无重定向；
- Gitee Pages：需要实名与审核，且请先确认返回 200 直出 JSON（Gitee 页面可能跳转，DSH 会拒绝）。

### 方案 C：先用 jsDelivr 做临时验证（版本号会变）

```text
https://cdn.jsdelivr.net/npm/dsh-token-usage-board@0.1.0/market/index.json
```

这个方式每发一个版本要换地址，只适合自测，不建议作为对外长期索引。

## 4.5 索引校验（已完成）

DSH 没有官方插件索引（DSH 0.2.2-rc.5 内置说明：「目前没有官方插件索引；发现标签页只列出用户添加的索引源」）。所以「上架」= 把索引 JSON 放到静态主机，由用户自行添加索引源。

已用 DSH 自带的校验器 `@deepseek-ai/dsh-plugin-market-index`（`parseMarketIndex`，从 DSH 安装包内提取同版本代码）校验 `market/index.json`：

```text
VALID: format=1 plugins=1
plugin: dsh-token-usage-board | title: {"en":"Token Usage Board","zh":"Token 用量看板"}
icon: https://write31bug.github.io/dsh-token-usage-board/market/icon.svg
versions: 0.2.4
install target: {"spec":"dsh-token-usage-board@0.2.4"}
declarations: categories=[observability] labels=[local-only] sortKeys=[added]
```

线上检查：索引 URL 返回 200、无重定向、`application/json`；图标 URL 返回 200 SVG；npm 包 0.2.4 可安装（unpkg 可读 README 作详情页来源，GitHub 仓库 README 兜底）。

## 5. 在 DSH 里验证索引

1. 插件页开启「自定义插件索引」→「发现」→「管理索引源…」→ 添加索引地址；
2. 确认没有错误提示，能看到 `Token Usage Board`；
3. 安装 → 重启 DSH → 左侧栏出现「用量」，页面能打开；
4. 若详情页/图标加载失败，多半是索引地址有重定向或图标路径不对。

## 6. 可选：提交到社区插件目录

以下站点可尝试提交（按其页面说明操作，通常需要 npm 包名 + 仓库/索引地址）：

- dsh.so
- dshopen.org
- dshhub（dshhub.org / dshhub.dev 等，注意辨别仿站）

提交前确认 README 里写清楚隐私边界与安装方式。

## 7. 后续版本发布流程

1. 改 `plugin/package.json` 的 `version`（如 0.1.1），更新 `CHANGELOG.md`；
2. 在 `market/index.json` 的 `versions` 数组**追加**新版本条目（保留旧版本，方便回滚），并更新 `publishTimestamp`；
3. `cd plugin && npm publish`（启用了 staged publishing 的账号需在 npmjs.com 批准）；
4. 提交并推送代码（Pages 会自动更新索引）；
5. 用户侧在「发现」里刷新即可看到新版本。

## 8. 安全与隐私检查

- 仓库不要提交：`.npmrc`、`*.tgz`、`~/.dsh/token-usage-board/` 下的凭据历史（本来就在用户目录，不在仓库里）；
- 发布前全局搜一次 `sk-`、`Bearer`、`token:`，确认无凭据残留；
- 插件本身只做 loopback 路由，不要在任何版本里加外部上报。
