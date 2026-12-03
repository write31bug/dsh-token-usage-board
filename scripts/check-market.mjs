#!/usr/bin/env node
// 校验 market/index.json（插件市场索引）：
//  - format 1、插件名/版本与根 package.json 同步、每个版本字段完整；
//  - 若安装了 DSH 官方校验器 @deepseek-ai/dsh-plugin-market-index，则再跑一遍完整 format-1 校验。
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..');
const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
const index = JSON.parse(fs.readFileSync(path.join(ROOT, 'market', 'index.json'), 'utf8'));

function fail(msg) { console.error('market/index.json 校验失败: ' + msg); process.exit(1); }
if (index.format !== 1) fail('format 必须是 1');
if (!Array.isArray(index.plugins) || index.plugins.length === 0) fail('plugins 不能为空');
const plugin = index.plugins[0];
if (plugin.name !== pkg.name) fail('plugin.name 与 package.json name 不一致');
const versions = plugin.versions || [];
if (!versions.length) fail('versions 不能为空');
for (const v of versions) {
  if (!v.version) fail('缺少 version');
  if (!Number.isFinite(v.publishTimestamp)) fail(v.version + ' 缺少 publishTimestamp');
  if (!v.source || !v.source.type) fail(v.version + ' 缺少 source');
}
versions.sort((a, b) => b.publishTimestamp - a.publishTimestamp);
if (versions[0].version !== pkg.version) fail('market 最新版本 ' + versions[0].version + ' 与 package.json 版本 ' + pkg.version + ' 不一致');

let validated = false;
try {
  const mod = await import('@deepseek-ai/dsh-plugin-market-index');
  mod.parseMarketIndex(index, 'https://example.com/market/index.json');
  validated = true;
} catch (error) {
  if (error && (error.code === 'ERR_MODULE_NOT_FOUND' || /Cannot find package/.test(String(error.message)))) {
    console.log('· 未安装 DSH 官方校验器（@deepseek-ai/dsh-plugin-market-index），已跳过完整 format-1 校验');
  } else {
    fail(error && error.path ? error.path + ': ' + error.reason : String(error && error.message ? error.message : error));
  }
}
console.log('market/index.json OK: ' + plugin.name + '@' + pkg.version + (validated ? '（已通过 DSH format-1 校验）' : ''));
