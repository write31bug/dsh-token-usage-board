import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { buildUsageData, projectViewData, readCredentialState, renderUsageHtml, updateCredentialHistory } from '../lib/aggregate.js';

function bjMs(y, m, d, h, min) { return Date.UTC(y, m - 1, d, h - 8, min || 0); }

const hasZstdCompress = typeof zlib.zstdCompressSync === 'function';

function writeSession(dir, events) {
  const lines = events.map(function (e) { return JSON.stringify(e); }).join('\n') + '\n';
  if (!hasZstdCompress) {
    fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), lines, 'utf8');
    return;
  }
  const chunks = [];
  for (const e of events) chunks.push(zlib.zstdCompressSync(Buffer.from(JSON.stringify(e) + '\n', 'utf8')));
  const skippable = Buffer.alloc(8 + 3);
  skippable.writeUInt32LE(0x184D2A50, 0);
  skippable.writeUInt32LE(3, 4);
  const stream = Buffer.concat([chunks[0], skippable, ...chunks.slice(1), Buffer.from([1, 2, 3])]);
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd'), stream);
}

function fixtureHome() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-usage-test-'));
  fs.mkdirSync(path.join(home, 'sessions', 'ws1', 'sess-a'), { recursive: true });
  fs.mkdirSync(path.join(home, 'sessions', 'ws2', 'sess-b'), { recursive: true });
  const t1 = bjMs(2026, 12, 7, 2, 0);  // 周一凌晨 → 空闲
  const t2 = bjMs(2026, 12, 7, 10, 0); // 周一上午 → 高峰
  const eventsA = [
    { type: 'session', version: 4, id: 'sess-a', cwd: 'D:/ws1', createdAt: t1 },
    { type: 'model/selection', seq: 1, time: t1, data: { provider: 'deepseek-official', model: 'deepseek-flash' } },
    { type: 'assistant/message', seq: 2, time: t1, data: { turn: 1, step: 1, usage: { inputTokens: 1000000, outputTokens: 200000, cacheReadTokens: 3000000, cacheWriteTokens: 0, totalTokens: 4200000 } } },
    { type: 'assistant/message', seq: 3, time: t2, data: { turn: 1, step: 2, usage: { inputTokens: 500000, outputTokens: 100000, cacheReadTokens: 1000000, cacheWriteTokens: 0, totalTokens: 1600000 } } },
    { type: 'model/selection', seq: 4, time: t2, data: { provider: 'deepseek-official', model: 'deepseek-v4-pro' } },
    { type: 'assistant/message', seq: 5, time: t2, data: { turn: 1, step: 3, usage: { inputTokens: 1000000, outputTokens: 100000, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 1100000 } } },
  ];
  const eventsB = [
    { type: 'session', version: 4, id: 'sess-b', cwd: 'D:/ws2', createdAt: t1 },
    { type: 'model/selection', seq: 1, time: t1, data: { provider: 'deepseek-account', model: 'deepseek-flash' } },
    { type: 'assistant/message', seq: 2, time: t1, data: { turn: 1, step: 1, usage: { inputTokens: 1000000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 1000000 } } },
  ];
  writeSession(path.join(home, 'sessions', 'ws1', 'sess-a'), eventsA);
  writeSession(path.join(home, 'sessions', 'ws2', 'sess-b'), eventsB);
  return home;
}

test('buildUsageData：token 聚合、A/B 归属、flash/pro 拆分与费用计算', () => {
  const home = fixtureHome();
  const now = bjMs(2026, 12, 8, 0, 0);
  const data = buildUsageData({ dshHome: home, nowMs: now });
  assert.equal(data.totals.requests, 4);
  assert.equal(data.totals.sessions, 2);
  assert.equal(data.totals.accounts.A, 1000000);
  assert.equal(data.totals.accounts.B, 6900000);
  // B：flash 3.7（空闲 1.86 + 高峰 1.84）+ pro 高峰 11.7；A：空闲输入 1.0
  assert.ok(Math.abs(data.totals.costs.B - 15.4) < 1e-9);
  assert.ok(Math.abs(data.totals.costs.A - 1.0) < 1e-9);
  assert.equal(data.totals.unpricedRequests, 0);
  assert.equal(data.days.length, 1);
  assert.equal(data.days[0].date, '2026-12-07');
  assert.equal(data.days[0].total, 7900000);
  assert.ok(Math.abs(data.days[0].cost - 16.4) < 1e-9);
  assert.ok(Math.abs(data.days[0].byProvider.B.cost - 15.4) < 1e-9);
  // 单日按模型拆分：flash 与 pro 分开计价
  const dayFlash = data.days[0].byModel['deepseek-flash'];
  const dayPro = data.days[0].byModel['deepseek-v4-pro'];
  assert.ok(dayFlash && dayPro);
  // 按模型键聚合：A 路由与 B 路由的 flash 合并到同一模型行（providers 记录来源）
  assert.equal(dayFlash.total, 6800000);
  assert.ok(Math.abs(dayFlash.cost - 4.7) < 1e-9);
  assert.equal(dayFlash.peak, 1);
  assert.equal(dayFlash.offPeak, 2);
  assert.ok(dayFlash.providers.A && dayFlash.providers.B);
  assert.equal(dayPro.total, 1100000);
  assert.ok(Math.abs(dayPro.cost - 11.7) < 1e-9);
  assert.equal(dayPro.peak, 1);
  assert.equal(dayPro.offPeak, 0);
  // 按账号拆分单日模型明细（供弹窗按账号过滤）
  assert.equal(data.days[0].byProvider.A.byModel['deepseek-flash'].total, 1000000);
  assert.equal(data.days[0].byProvider.B.byModel['deepseek-flash'].total, 5800000);
  assert.equal(data.days[0].byProvider.B.byModel['deepseek-v4-pro'].pricingId, 'deepseek-v4-pro');
  assert.equal(data.days[0].byProvider.A.byModel['deepseek-v4-pro'], undefined);
  const flashB = data.models.find(function (m) { return m.model === 'deepseek-flash' && m.provider === 'B'; });
  const proB = data.models.find(function (m) { return m.model === 'deepseek-v4-pro' && m.provider === 'B'; });
  assert.ok(flashB && proB);
  assert.ok(Math.abs(flashB.cost - 3.7) < 1e-9);
  assert.ok(Math.abs(proB.cost - 11.7) < 1e-9);
  assert.ok(data.pricing && data.pricing.models.length === 2);
  fs.rmSync(home, { recursive: true, force: true });
});

test('readCredentialState：解析带引号的 YAML 并只输出指纹', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-cred-test-'));
  fs.writeFileSync(path.join(home, '.credentials.yaml'), [
    'version: 1',
    'records:',
    '  deepseek-account-platform/default:',
    '    kind: grant',
    '    payload:',
    '      version: 1',
    '      token: abc123token',
    '      issuer: https://platform.deepseek.com',
    'refs:',
    '  DEEPSEEK_API_KEY: "sk-fixture-not-real"',
    '',
  ].join('\n'), 'utf8');
  const state = readCredentialState(home);
  assert.equal(state.available, true);
  assert.equal(state.apiKey.present, true);
  const expectedKey = crypto.createHash('sha256').update('sk-fixture-not-real').digest('hex').slice(0, 12);
  assert.equal(state.apiKey.fingerprint, expectedKey);
  assert.equal(state.account.present, true);
  const expectedAcc = crypto.createHash('sha256').update('abc123token').digest('hex').slice(0, 12);
  assert.equal(state.account.fingerprint, expectedAcc);
  fs.rmSync(home, { recursive: true, force: true });
});

test('updateCredentialHistory：变化才记录', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-hist-test-'));
  const s1 = { apiKey: { present: true, fingerprint: 'aaa' }, account: { present: true } };
  const s2 = { apiKey: { present: true, fingerprint: 'bbb' }, account: { present: true } };
  const r1 = updateCredentialHistory(home, s1, Date.now());
  assert.equal(r1.length, 1);
  const r2 = updateCredentialHistory(home, s1, Date.now() + 1000);
  assert.equal(r2.length, 1);
  const r3 = updateCredentialHistory(home, s2, Date.now() + 2000);
  assert.equal(r3.length, 2);
  assert.equal(r3[1].apiKey, 'bbb');
  fs.rmSync(home, { recursive: true, force: true });
});


test('buildUsageData：垃圾日志文件不抛错、返回零统计', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-garbage-test-'));
  fs.mkdirSync(path.join(home, 'sessions', 'ws', 'bad'), { recursive: true });
  fs.writeFileSync(path.join(home, 'sessions', 'ws', 'bad', 'session.v4.jsonl.zstd'), Buffer.from([1, 2, 3, 4, 5, 6, 7, 8]));
  const data = buildUsageData({ dshHome: home, nowMs: bjMs(2026, 12, 8, 0, 0) });
  assert.equal(data.totals.requests, 0);
  assert.equal(data.days.length, 0);
  fs.rmSync(home, { recursive: true, force: true });
});

test('buildUsageData：尾部损坏只丢损坏帧，保留已读部分', { skip: !hasZstdCompress }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-tail-test-'));
  const dir = path.join(home, 'sessions', 'ws', 'sess');
  fs.mkdirSync(dir, { recursive: true });
  const t1 = bjMs(2026, 12, 7, 2, 0);
  const events = [
    { type: 'session', version: 4, id: 'sess', cwd: 'D:/ws', createdAt: t1 },
    { type: 'model/selection', seq: 1, time: t1, data: { provider: 'deepseek-official', model: 'deepseek-flash' } },
    { type: 'assistant/message', seq: 2, time: t1, data: { turn: 1, step: 1, usage: { inputTokens: 1000000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 1000000 } } },
  ];
  const frames = events.map(function (e) { return zlib.zstdCompressSync(Buffer.from(JSON.stringify(e) + '\n', 'utf8')); });
  const tail = frames[2].subarray(0, Math.floor(frames[2].length / 2)); // 最后一帧截断
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd'), Buffer.concat([frames[0], frames[1], tail]));
  const data = buildUsageData({ dshHome: home, nowMs: bjMs(2026, 12, 8, 0, 0) });
  assert.equal(data.totals.requests, 0); // 消息帧损坏，安全丢弃
  assert.equal(data.totals.sessions, 1); // 会话头仍在
  fs.rmSync(home, { recursive: true, force: true });
});


test('buildUsageData：分叉会话（isSeeded）复制的历史事件不重复计数', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-fork-test-'));
  const parentDir = path.join(home, 'sessions', 'ws', 'parent');
  const forkDir = path.join(home, 'sessions', 'ws', 'fork');
  fs.mkdirSync(parentDir, { recursive: true });
  fs.mkdirSync(forkDir, { recursive: true });
  const t1 = bjMs(2026, 12, 7, 2, 0);   // 父会话消息时间（空闲）
  const t2 = bjMs(2026, 12, 7, 3, 0);   // 父会话第二条消息
  const t3 = bjMs(2026, 12, 7, 10, 0);  // 分叉创建时间（高峰）
  const t4 = bjMs(2026, 12, 7, 10, 5);  // 分叉后新消息（高峰）
  const parentEvents = [
    { type: 'session', version: 4, id: 'parent', cwd: 'D:/ws', createdAt: t1, isSeeded: false },
    { type: 'model/selection', seq: 1, time: t1, data: { provider: 'deepseek-official', model: 'deepseek-flash' } },
    { type: 'assistant/message', seq: 2, time: t1, data: { turn: 1, step: 1, usage: { inputTokens: 1000000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 1000000 } } },
    { type: 'assistant/message', seq: 3, time: t2, data: { turn: 1, step: 2, usage: { inputTokens: 1000000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 1000000 } } },
  ];
  // fork：复制父会话事件（seq/time 保留原值）+ 自己的会话头（isSeeded、新 createdAt）+ 新消息
  const forkEvents = [
    { type: 'session', version: 4, id: 'fork', cwd: 'D:/ws', createdAt: t3, isSeeded: true },
    { type: 'model/selection', seq: 1, time: t1, data: { provider: 'deepseek-official', model: 'deepseek-flash' } },
    { type: 'assistant/message', seq: 2, time: t1, data: { turn: 1, step: 1, usage: { inputTokens: 1000000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 1000000 } } },
    { type: 'assistant/message', seq: 3, time: t2, data: { turn: 1, step: 2, usage: { inputTokens: 1000000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 1000000 } } },
    { type: 'assistant/message', seq: 4, time: t4, data: { turn: 2, step: 1, usage: { inputTokens: 500000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 500000 } } },
  ];
  fs.writeFileSync(path.join(parentDir, 'session.v4.jsonl'), parentEvents.map(function (e) { return JSON.stringify(e); }).join('\n') + '\n', 'utf8');
  fs.writeFileSync(path.join(forkDir, 'session.v4.jsonl'), forkEvents.map(function (e) { return JSON.stringify(e); }).join('\n') + '\n', 'utf8');
  const data = buildUsageData({ dshHome: home, nowMs: bjMs(2026, 12, 8, 0, 0) });
  // 3 条真实请求：父 2 条 + 分叉后新增 1 条；分叉复制的 2 条被排除
  assert.equal(data.totals.requests, 3);
  assert.equal(data.totals.seededSkipped, 2);
  assert.equal(data.totals.accounts.B, 2500000);
  // 父 2 条：空闲 1 + 1 = 2 元；分叉新消息 0.5M @ 高峰 2 元/M = 1 元
  assert.ok(Math.abs(data.totals.costs.B - 3) < 1e-9);
  const fork = data.sessions.find(function (s) { return s.id === 'fork'; });
  assert.ok(fork && fork.seeded === true && fork.seededSkipped === 2);
  assert.equal(fork.requests, 1);
  fs.rmSync(home, { recursive: true, force: true });
});


test('buildUsageData：sessions 目录不存在时返回空看板而不是抛错', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-empty-home-'));
  const data = buildUsageData({ dshHome: home, nowMs: bjMs(2026, 12, 8, 0, 0) });
  assert.equal(data.totals.sessions, 0);
  assert.equal(data.totals.requests, 0);
  assert.equal(data.days.length, 0);
  fs.rmSync(home, { recursive: true, force: true });
});

test('buildUsageData：解析缓存按 mtime/大小失效，文件更新后会重新统计', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-cache-test-'));
  const dir = path.join(home, 'sessions', 'ws', 'sess');
  fs.mkdirSync(dir, { recursive: true });
  const t1 = bjMs(2026, 12, 7, 2, 0);
  const baseEvents = [
    { type: 'session', version: 4, id: 'sess', cwd: 'D:/ws', createdAt: t1, isSeeded: false },
    { type: 'model/selection', seq: 1, time: t1, data: { provider: 'deepseek-official', model: 'deepseek-flash' } },
    { type: 'assistant/message', seq: 2, time: t1, data: { turn: 1, step: 1, usage: { inputTokens: 1000000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 1000000 } } },
  ];
  const file = path.join(dir, 'session.v4.jsonl');
  fs.writeFileSync(file, baseEvents.map(function (e) { return JSON.stringify(e); }).join('\n') + '\n', 'utf8');
  const first = buildUsageData({ dshHome: home, nowMs: bjMs(2026, 12, 8, 0, 0) });
  assert.equal(first.totals.requests, 1);
  const again = buildUsageData({ dshHome: home, nowMs: bjMs(2026, 12, 8, 0, 0) });
  assert.equal(again.totals.requests, 1);
  // 追加一条消息（文件大小/mtime 变化）后应重新解析
  const t2 = bjMs(2026, 12, 7, 3, 0);
  const appended = baseEvents.concat([
    { type: 'assistant/message', seq: 3, time: t2, data: { turn: 1, step: 2, usage: { inputTokens: 500000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 500000 } } },
  ]);
  fs.writeFileSync(file, appended.map(function (e) { return JSON.stringify(e); }).join('\n') + '\n', 'utf8');
  const updated = buildUsageData({ dshHome: home, nowMs: bjMs(2026, 12, 8, 0, 0) });
  assert.equal(updated.totals.requests, 2);
  fs.rmSync(home, { recursive: true, force: true });
});

test('buildUsageData：带版本号的模型输出 pricingId，并保留各账号最长任务', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-ver-model-'));
  const dir = path.join(home, 'sessions', 'ws', 'sess');
  fs.mkdirSync(dir, { recursive: true });
  const t1 = bjMs(2026, 12, 7, 10, 0);
  const events = [
    { type: 'session', version: 4, id: 'sess', cwd: 'D:/secret-project', createdAt: t1 },
    { type: 'session/title', seq: 1, time: t1, data: { title: '私密会话标题' } },
    { type: 'turn/start', seq: 2, time: t1, data: { turn: 1 } },
    { type: 'model/selection', seq: 3, time: t1, data: { provider: 'deepseek-official', model: 'DeepSeek-V4.1-Flash-1017' } },
    { type: 'assistant/message', seq: 4, time: t1 + 1000, data: { turn: 1, step: 1, usage: { inputTokens: 1000000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 1000000 } } },
    { type: 'turn/end', seq: 5, time: t1 + 45000, data: { turn: 1 } },
  ];
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), events.map(function (e) { return JSON.stringify(e); }).join('\n') + '\n', 'utf8');
  const data = buildUsageData({ dshHome: home, nowMs: bjMs(2026, 12, 8, 0, 0) });
  assert.equal(data.models[0].pricingId, 'deepseek-flash');
  assert.equal(data.days[0].byProvider.B.byModel['DeepSeek-V4.1-Flash-1017'].pricingId, 'deepseek-flash');
  assert.equal(data.longestTurns.B.ms, 45000);
  assert.equal(data.longestTurns.all.ms, 45000);
  assert.equal(data.longestTurns.A.ms, 0);
  fs.rmSync(home, { recursive: true, force: true });
});

test('renderUsageHtml：内嵌数据裁剪 sessions/dshHome/全量 turns，不泄露隐私路径与标题', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-proj-test-'));
  const dir = path.join(home, 'sessions', 'ws', 'sess');
  fs.mkdirSync(dir, { recursive: true });
  const t1 = bjMs(2026, 12, 7, 10, 0);
  fs.writeFileSync(path.join(home, '.credentials.yaml'), [
    'records:',
    '  deepseek-account-platform/default:',
    '    payload:',
    '      token: secret-account-token',
    'refs:',
    '  DEEPSEEK_API_KEY: "sk-secret-key" # inline comment',
  ].join('\n'), 'utf8');
  const events = [
    { type: 'session', version: 4, id: 'sess', cwd: 'D:/private-workspace/secret', createdAt: t1 },
    { type: 'session/title', seq: 1, time: t1, data: { title: '机密对话标题' } },
    { type: 'turn/start', seq: 2, time: t1, data: { turn: 1 } },
    { type: 'model/selection', seq: 3, time: t1, data: { provider: 'deepseek-official', model: 'deepseek-flash' } },
    { type: 'assistant/message', seq: 4, time: t1, data: { turn: 1, step: 1, usage: { inputTokens: 1000, outputTokens: 500, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 1500 } } },
    { type: 'turn/end', seq: 5, time: t1 + 12000, data: { turn: 1 } },
  ];
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), events.map(function (e) { return JSON.stringify(e); }).join('\n') + '\n', 'utf8');
  const data = buildUsageData({ dshHome: home, nowMs: bjMs(2026, 12, 8, 0, 0) });
  const view = projectViewData(data);
  assert.equal('sessions' in view, false);
  assert.equal('dshHome' in view, false);
  assert.equal('turns' in view, false);
  assert.equal('fingerprint' in view.credentials.account, false);
  assert.equal(view.longestTurns.B.ms, 12000);
  const html = renderUsageHtml('<script>__DATA_JSON__</script>', data);
  assert.equal(html.includes('private-workspace'), false);
  assert.equal(html.includes('机密对话标题'), false);
  assert.equal(html.includes('secret-account-token'), false);
  assert.equal(html.includes('sk-secret-key'), false);
  fs.rmSync(home, { recursive: true, force: true });
});

test('buildUsageData：同目录同时存在 .zstd 与 .jsonl 时只统计一次', { skip: !hasZstdCompress }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-dedup-test-'));
  const dir = path.join(home, 'sessions', 'ws', 'sess');
  fs.mkdirSync(dir, { recursive: true });
  const t1 = bjMs(2026, 12, 7, 2, 0);
  const events = [
    { type: 'session', version: 4, id: 'sess', cwd: 'D:/ws', createdAt: t1 },
    { type: 'model/selection', seq: 1, time: t1, data: { provider: 'deepseek-official', model: 'deepseek-flash' } },
    { type: 'assistant/message', seq: 2, time: t1, data: { turn: 1, step: 1, usage: { inputTokens: 1000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 1000 } } },
  ];
  const raw = events.map(function (e) { return JSON.stringify(e); }).join('\n') + '\n';
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl'), raw, 'utf8');
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd'), zlib.zstdCompressSync(Buffer.from(raw, 'utf8')));
  const data = buildUsageData({ dshHome: home, nowMs: bjMs(2026, 12, 8, 0, 0) });
  assert.equal(data.totals.sessions, 1);
  assert.equal(data.totals.requests, 1);
  assert.equal(data.totals.accounts.B, 1000);
  fs.rmSync(home, { recursive: true, force: true });
});

test('buildUsageData：以 skippable frame 开头的 .zstd 也能正常解析', { skip: !hasZstdCompress }, () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-skip-first-'));
  const dir = path.join(home, 'sessions', 'ws', 'sess');
  fs.mkdirSync(dir, { recursive: true });
  const t1 = bjMs(2026, 12, 7, 2, 0);
  const events = [
    { type: 'session', version: 4, id: 'sess', cwd: 'D:/ws', createdAt: t1 },
    { type: 'model/selection', seq: 1, time: t1, data: { provider: 'deepseek-official', model: 'deepseek-flash' } },
    { type: 'assistant/message', seq: 2, time: t1, data: { turn: 1, step: 1, usage: { inputTokens: 2000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, totalTokens: 2000 } } },
  ];
  const skippable = Buffer.alloc(8 + 4);
  skippable.writeUInt32LE(0x184D2A50, 0);
  skippable.writeUInt32LE(4, 4);
  const frame = zlib.zstdCompressSync(Buffer.from(events.map(function (e) { return JSON.stringify(e); }).join('\n') + '\n', 'utf8'));
  fs.writeFileSync(path.join(dir, 'session.v4.jsonl.zstd'), Buffer.concat([skippable, frame]));
  const data = buildUsageData({ dshHome: home, nowMs: bjMs(2026, 12, 8, 0, 0) });
  assert.equal(data.totals.requests, 1);
  assert.equal(data.totals.accounts.B, 2000);
  fs.rmSync(home, { recursive: true, force: true });
});

test('readCredentialState：支持行尾注释且不跨记录串读 token', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dsh-cred-scope-'));
  fs.writeFileSync(path.join(home, '.credentials.yaml'), [
    'version: 1',
    'records:',
    '  deepseek-account-platform/default:',
    '    kind: grant',
    '  other-provider/default:',
    '    payload:',
    '      token: other-provider-token',
    'refs:',
    '  DEEPSEEK_API_KEY: "sk-comment-test" # prod key',
    '',
  ].join('\n'), 'utf8');
  const state = readCredentialState(home);
  assert.equal(state.apiKey.present, true);
  assert.equal(state.apiKey.fingerprint, crypto.createHash('sha256').update('sk-comment-test').digest('hex').slice(0, 12));
  assert.equal(state.account.present, true);
  assert.equal(state.account.fingerprint, null);
  fs.rmSync(home, { recursive: true, force: true });
});
