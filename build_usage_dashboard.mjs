#!/usr/bin/env node
// DSH 本地 Token 用量看板生成器（standalone 版本）
// 与 DSH 插件共用同一份聚合口径（plugin/lib/aggregate.js）。
//
// 用法:
//   node build_usage_dashboard.mjs
//   node build_usage_dashboard.mjs --dsh-home "C:\Users\me\.dsh" --out .
//
// 需要 Node >= 22.15（zlib.zstdDecompressSync）。时区固定 Asia/Shanghai（UTC+8）。

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildUsageData, renderUsageHtml, updateCredentialHistory } from './plugin/lib/aggregate.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
function argOf(name, fallback) {
  const i = argv.indexOf('--' + name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
}
const DSH_HOME = path.resolve(argOf('dsh-home', process.env.DSH_HOME || path.join(os.homedir(), '.dsh')));
const OUT_DIR = path.resolve(argOf('out', HERE));

const template = fs.readFileSync(path.join(HERE, 'plugin', 'lib', 'page-template.html'), 'utf8');
const data = buildUsageData({ dshHome: DSH_HOME, nowMs: Date.now() });
if (data.credentials) {
  data.credentials = Object.assign({}, data.credentials, {
    history: updateCredentialHistory(DSH_HOME, data.credentials, Date.now()),
  });
}
const html = renderUsageHtml(template, data);

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.writeFileSync(path.join(OUT_DIR, 'usage.json'), JSON.stringify(data, null, 2), 'utf8');
fs.writeFileSync(path.join(OUT_DIR, 'index.html'), html, 'utf8');

console.log('DSH Token 用量看板已生成');
console.log('  会话目录 : ' + path.join(DSH_HOME, 'sessions'));
console.log('  会话数量 : ' + data.totals.sessions + ' 个');
console.log('  请求次数 : ' + data.totals.requests);
console.log('  统计窗口 : ' + data.range.start + ' 至 ' + data.range.end + '（' + data.range.weeks + ' 周）');
console.log('  A 账号   : ' + (data.totals.accounts.A || 0).toLocaleString('zh-CN') + ' tokens');
console.log('  B Key    : ' + (data.totals.accounts.B || 0).toLocaleString('zh-CN') + ' tokens');
if (data.totals.accounts.unknown) console.log('  未识别   : ' + data.totals.accounts.unknown.toLocaleString('zh-CN') + ' tokens');
console.log('  输出     : ' + path.join(OUT_DIR, 'index.html'));
