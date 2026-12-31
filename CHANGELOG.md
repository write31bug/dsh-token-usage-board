# Changelog

## 0.2.14 — 2026-12-31

- 新增「今日流量」模块：展示今日（北京时间自然日截至当前）请求数、Token 总量及非缓存输入/输出/缓存读/缓存写构成、预估费用和缓存命中率；
- 新增相对昨日全天的请求、Token、费用增减与百分比，以及缓存命中率百分点变化，悬停显示昨日明细数值；
- 支持跟随顶部「全部 / A 登录账号 / B API Key」筛选联动，优化命中率无可比数据时的文案展示；
- 同步更新中英文 README、详情文档与新版合成演示截图。

## 0.2.13 — 2026-12-28

- **口径与功能修复**：单日明细弹窗严格跟随当前「按账号」筛选；聚合层下发 `pricingId`，解决带版本号模型在前端误报「无价目」的问题；统计卡与自定义日期改为遍历完整 `DATA.days`（热力图保持近 53 周）；非缓存口径纳入 `cacheWrite`；
- **隐私与性能**：HTML 内嵌数据新增最小化投影（剔除 `sessions`、对话标题、`cwd`、`dshHome`、全量 `turns` 与账号 token 指纹）；路由查询由线性扫描升级为二分查找；`parseCache` 改为 LRU 并清理已删除文件；同目录同时存在 `.zstd`/`.jsonl` 时优先 `.zstd` 去重；支持 skippable frame 开头的 `.zstd` 与拒绝保留块类型；`.credentials.yaml` 改为按缩进块作用域解析并支持行尾注释；
- **安全与桌面端体验**：`isTrustedLoopbackRequest` 收紧为同主机同端口 `Origin` 并精确放行桌面端 `dsh-app://app`；响应补充 `CSP`、`X-Frame-Options: SAMEORIGIN`、`X-Content-Type-Options: nosniff`；桌面端（`dsh-app:`）显示「刷新」按钮，补充 `credentials: 'same-origin'` 与 2.5 秒失败提示；`client.js` iframe 改为高度自适应，避免双滚动条；
- **UI 美化与信息降噪**：重构视觉变量、等宽数字、状态圆点与分段切换栏；用纯 CSS `ⓘ` 气泡收纳说明与公式；Token 结构分项费用并入表格列；页脚精简为单行并新增官方价目弹窗；单日明细弹窗去除冗余长文消除横向滚动条，修复点击弹窗内部误关闭；
- **工程与文档**：单元测试扩充至 23 例；CI 扩展为 Ubuntu Node 22/24 + Windows Node 22 矩阵；同步更新中英文 SEO 介绍文案、发现页卡片摘要与新版合成演示截图。

## 0.2.12 — 2026-12-28

- 适配 DSH 0.4.0-rc.1：`engines.dsh` 从 `>=0.2.0-rc.1 <0.3.0-0` 调整为 `>=0.2.0-rc.1 <0.5.0-0`，保留旧版 DSH 兼容；
- 在 DSH 0.4.0-rc.1 桌面端验证：Host 插件加载为 active，侧栏「用量」入口和看板页面正常，未认证访问路由由宿主返回 401；
- 用当前 0.4 会话日志（`session.v4.jsonl.zstd`）独立对账：看板的请求数、输入/输出/缓存读写与总 token 均与原始 `assistant/message` 事件完全一致；
- DSH 0.4 的 WebServer 路由默认 `auth: required`，旧版 `connection.requestRejection` 已移除；插件保留旧接口兼容，并由宿主准入 + loopback/`Sec-Fetch-Site`/`Origin` 兜底保护，路由逻辑无需改动；
- 同步更新市场索引、README 与插件详情文档的兼容范围；

## 0.2.11 — 2026-12-03

- 接入 DSH 宿主准入：路由改为先调用 `ctx.connection.requestRejection(req)`（Host/Origin 栅栏 + 浏览器登录凭据），未通过返回 401/403，再叠加原有 loopback / `Sec-Fetch-Site` 兜底；
- 回应 awesome-dsh-plugin 收录时的维护者意见（原提示：HTTP 路由未接入 `connection.requestRejection`/`connection.admit` 且 `engines.dsh` 未限定 `>=0.2.3`）；接入后该提示可移除；
- 新增/调整 host 信任测试，测试总数 18 例；`inject` 增加 `connection` 服务。
## 0.2.10 — 2026-12-03

安全加固：

- loopback 数据/页面路由新增 `Sec-Fetch-Site` 与 `Origin` 校验：浏览器内其他网页（跨站）无法调用看板接口，同时保留 DNS rebinding 防护（Host 校验）；
- 新增 host 信任单元测试（本机正常访问 / 跨站、非 loopback、域名重绑定被拒），测试总数 16 例；
- 背景：awesome-dsh-plugin 收录时维护者在条目中标注「HTTP 路由没有 DSH 访问校验，浏览器网页可调用」；此版本修复该问题。
## 0.2.9 — 2026-12-03

质量与工程化补强：

- 修复全新安装（尚无 `~/.dsh/sessions` 目录）时页面 500 的问题，改为渲染空看板；
- 会话解析增加按 mtime/大小失效的缓存，Host 每 30 秒重建看板时只重新解析变化的会话（本机 13 个会话/2458 请求从约 1.2 秒降到毫秒级重建）；
- 新增 GitHub Actions CI（语法检查、单元测试、市场索引校验、npm 包内容检查）与 issue 模板；
- `package.json` 增加 `scripts`（`npm test` / `build:dashboard` / `check:market` / `check:pack`）与 `engines.node >= 22.15`；
- 新增 `scripts/check-market.mjs`：校验索引格式、版本与 `package.json` 同步，CI 中调用 DSH 官方 format-1 校验器；
- 测试增至 14 例（新增缺失目录、解析缓存失效用例）；同步更新 README / PUBLISHING / 详情文档。
## 0.2.8 — 2026-12-02

仓库结构调整：插件包迁移到仓库根目录（`package.json` 即插件清单，`lib/`、`locale/`、`docs/`、`cordis.patch.yml` 移至根）。

- 目标：满足 dsh-plugin.org 等目录「仓库根目录必须是可安装插件包」的收录要求（此前插件在 `plugin/` 子目录被拒）；
- npm 包内容布局不变（仍是 `lib/`、`locale/`、`docs/`、`cordis.patch.yml`、README、LICENSE、package.json），已发布版本不受影响；
- 同步更新构建脚本、测试、README（合并为 npm 页面与仓库共用一份）、PUBLISHING；
- 本地 DSH profile 的 link 依赖需改指仓库根目录。
## 0.2.7 — 2026-12-02

修复分叉会话导致的用量重复统计：

- DSH 分叉（fork）会产生 `isSeeded: true` 的新会话，并把父会话历史事件整段复制进来（保留原时间戳）；此前插件会把复制部分再统计一遍，导致总量翻倍；
- 现在对种子/分叉会话只统计 `createdAt` 之后的新事件，复制事件被跳过；页头显示「已排除 N 条分叉复制事件」；
- 单元测试新增分叉去重用例（12 例全部通过）。
## 0.2.6 — 2026-12-02

- 新增本地化详情页：`locale/en.json`、`locale/zh.json` 声明 `meta.detail`，详情文档为 `docs/detail.en.md` 与 `docs/detail.zh.md`（含合成演示截图），DSH 发现页按界面语言显示英文/中文介绍；
- `plugin/README.md` 改为英文优先的双语版本，npm 页面与 SEO 关键词同步；
- `package.json` 补充 npm keywords（token-usage、cost-estimation、observability 等），发布内容增加 `locale/`、`docs/`。
## 0.2.5 — 2026-12-02

- 元数据清理版本：`package.json` 作者改为 `haohao (https://github.com/write31bug)`，不再包含个人邮箱；
- 仓库截图换为合成演示数据，移除真实用量截图；git 历史已重写，提交者邮箱统一为 GitHub noreply；
- 运行时功能与 0.2.4 相同。
## 0.2.4 — 2026-12-02

全面复查与测试补充：

- 单日明细弹窗标注无价目模型的请求次数；
- README.en 更新按日明细与单日拆分说明（去掉过时的 Last-14-days 表述）；
- 新增两个容错测试（垃圾日志文件、截断的 zstd 尾部帧），并增加聚合一致性断言（按日费用总和、按模型 token 总和与总量对账）；
- 测试总数 11 例，全部通过；真实数据对账无差异。
## 0.2.3 — 2026-12-02

- 「按日明细」改为默认最近 10 天，支持 7/10/14/30/90 天快捷切换与自定义起止日期；
- 点击任意有数据的日期（明细表行或热力图格子）弹出当天明细：按 flash / pro 分别统计 token、命中率、峰/闲请求数与预估费用；
- 聚合层新增单日按模型拆分（`day.byModel`），单元测试覆盖 flash/pro 分开计价（9 例通过）。
## 0.2.2 — 2026-12-02

代码评审修复：

- 修复费用小于 ¥0.01 时「<」符号未转义导致表格/卡片渲染异常的问题；
- 宿主模板改为按 mtime 热加载：改完页面模板无需重启 DSH（约 30 秒内生效）；
- zstd 解析容错：跳过 skippable frame，截断/损坏的尾部帧不再让整个看板报错；
- 凭据解析支持带引号的 YAML 值；500 错误页对错误信息做 HTML 转义；loopback 校验收紧为精确主机格式；
- 新增单元测试 `tests/`（定价窗口与计价、聚合归属与费用、凭据指纹与历史），共 9 例。
## 0.2.1 — 2026-12-02

- 「按模型」与「按账号」卡片新增预估费用列，并区分 Flash / Pro 各自价目；
- 模型名悬停显示该模型的高峰/空闲单价（缓存命中、未命中、输出）。
## 0.2.0 — 2026-12-02

- 新增**预估费用**：按 DeepSeek 官方价目（人民币 / 百万 tokens）估算，缓存命中、缓存未命中、输出分别计价，并区分高峰 / 空闲时段；
- 新增 `lib/pricing.js` 价目表（`deepseek-flash`、`deepseek-v4-pro`），价格来源与抓取日期写入代码和页面；
- 统计卡新增「预估费用」，Token 结构卡增加费用拆分（缓存读 / 非缓存输入 / 输出）；
- 最近 14 天表格与热力图悬停增加费用估算；页面底部展示价目与高峰时段说明，并标注「估算，不代表实际账单」；
- 版本号升级到 0.2.0。
## 0.1.0 — 2026-12-02

首个发布版本。

- 新增 DSH 插件形态：左侧栏「用量」入口，主面板展示看板；
- 缓存 / 非缓存 Token 拆分（缓存读、非缓存输入、输出、缓存写）；
- 缓存命中率、Token 结构卡；
- 每天 / 每周 / 累计总量热力图，支持「总 token / 非缓存」口径切换；
- 按账号（A 登录账号 / B API Key 路由）与按模型统计；
- 凭据指纹显示与变更记录（只读 SHA-256 指纹）；
- standalone 生成器：`node build_usage_dashboard.mjs` 输出静态 `index.html` / `usage.json`；
- 仅本机 loopback 数据路由，不发起外部网络请求。
