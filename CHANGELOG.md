# Changelog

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
