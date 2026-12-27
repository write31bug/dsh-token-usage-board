// 会话日志聚合：standalone 脚本与 DSH 插件共用同一份口径。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { estimateCost, pricingMeta, resolvePricingModel } from './pricing.js';

const TZ_MS = 8 * 3600 * 1000;
export const PROVIDER_ACCOUNT = { 'deepseek-official': 'B', 'deepseek-account': 'A' };
export const ACCOUNT_LABELS = { A: 'A · DeepSeek 登录账号', B: 'B · DeepSeek API Key', unknown: '其他路由（未识别 provider）' };

function dateKey(ms) { return new Date(ms + TZ_MS).toISOString().slice(0, 10); }
function addDays(dateStr, n) {
  const p = dateStr.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2]) + n * 86400000).toISOString().slice(0, 10);
}
function weekday(dateStr) {
  const p = dateStr.split('-').map(Number);
  return new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
}
function daysBetween(a, b) {
  const pa = a.split('-').map(Number), pb = b.split('-').map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}

function frameSize(buf, start) {
  let o = start;
  if (buf.readUInt32LE(o) !== 0xFD2FB528) return -1;
  o += 4;
  if (o >= buf.length) return -1;
  const fhd = buf[o]; o += 1;
  const fcsFlag = (fhd >> 6) & 3, singleSegment = (fhd >> 5) & 1, checksum = (fhd >> 2) & 1, dictFlag = fhd & 3;
  if (!singleSegment) o += 1;
  o += [0, 1, 2, 4][dictFlag];
  o += fcsFlag === 0 ? (singleSegment ? 1 : 0) : [2, 4, 8][fcsFlag - 1];
  if (o > buf.length) return -1;
  for (;;) {
    if (o + 3 > buf.length) return -1;
    const bh = buf.readUIntLE(o, 3); o += 3;
    const last = bh & 1, type = (bh >> 1) & 3, size = (bh >> 3) & 0x1FFFFF;
    if (type === 3) return -1;
    o += type === 1 ? 1 : size;
    if (o > buf.length) return -1;
    if (last) break;
  }
  if (checksum) o += 4;
  return o > buf.length ? -1 : o - start;
}
function isZstdMagic(magic) {
  return magic === 0xFD2FB528 || (magic >= 0x184D2A50 && magic <= 0x184D2A5F);
}
function readSessionLog(file) {
  const raw = fs.readFileSync(file);
  if (raw.length < 4 || !isZstdMagic(raw.readUInt32LE(0))) return raw.toString('utf8');
  if (typeof zlib.zstdDecompressSync !== 'function') {
    throw new Error('当前 Node 不支持 zlib.zstdDecompressSync，请升级到 Node >= 22.15（现在是 ' + process.version + '）');
  }
  const parts = [];
  let off = 0;
  while (off < raw.length) {
    if (off + 4 > raw.length) break; // 尾部不足一个帧头，按截断处理
    const magic = raw.readUInt32LE(off);
    if (magic >= 0x184D2A50 && magic <= 0x184D2A5F) {
      // zstd skippable frame：magic(4) + size(4) + payload
      if (off + 8 > raw.length) break;
      off += 8 + raw.readUInt32LE(off + 4);
      continue;
    }
    if (magic !== 0xFD2FB528) break; // 未知数据（追加中/损坏），停止解析已读部分
    const sz = frameSize(raw, off);
    if (sz <= 0) break;
    try {
      parts.push(zlib.zstdDecompressSync(raw.subarray(off, off + sz)).toString('utf8'));
    } catch {
      break; // 单个帧解压失败：保留已成功读取的部分，不拖垮整个看板
    }
    off += sz;
  }
  return parts.join('');
}
function findSessionFiles(root) {
  const out = [];
  function walk(dir, depth) {
    if (depth > 4) return;
    let ents = [];
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    let zstdFile = null;
    let jsonlFile = null;
    for (const e of ents) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) walk(full, depth + 1);
      else if (e.name === 'session.v4.jsonl.zstd') zstdFile = full;
      else if (e.name === 'session.v4.jsonl') jsonlFile = full;
    }
    // 同目录同时存在压缩与未压缩会话日志时优先读取 .zstd，避免同一会话被重复统计。
    if (zstdFile) out.push(zstdFile);
    else if (jsonlFile) out.push(jsonlFile);
  }
  walk(root, 0);
  return out.sort();
}
// 解析结果缓存（按文件 mtime + 大小失效，LRU 淘汰）：Host 每 30 秒重建看板时只重新解析变化的会话。
const PARSE_CACHE_MAX = 2000;
const parseCache = new Map();
function parseSessionCached(file) {
  let stat = null;
  try { stat = fs.statSync(file); } catch { return null; }
  const hit = parseCache.get(file);
  if (hit && hit.mtimeMs === stat.mtimeMs && hit.size === stat.size) {
    parseCache.delete(file);
    parseCache.set(file, hit);
    return hit.parsed;
  }
  const parsed = parseSession(file);
  parseCache.delete(file);
  parseCache.set(file, { mtimeMs: stat.mtimeMs, size: stat.size, parsed: parsed });
  if (parseCache.size > PARSE_CACHE_MAX) {
    const oldest = parseCache.keys().next().value;
    if (oldest !== undefined) parseCache.delete(oldest);
  }
  return parsed;
}
function parseSession(file) {
  const events = readSessionLog(file).split('\n').filter(Boolean).map(function (line) {
    try { return JSON.parse(line); } catch { return null; }
  }).filter(Boolean);
  const header = events.find(function (e) { return e.type === 'session'; }) || {};
  // 分叉/种子会话（DSH fork 会产生 isSeeded: true 的新会话）会把父会话的历史事件整段复制进来。
  // 复制事件的 time 保留父会话时间，均早于本会话 createdAt；只统计 createdAt 之后的新事件，避免重复计费。
  const seeded = header.isSeeded === true;
  const seededAt = seeded && typeof header.createdAt === 'number' ? header.createdAt : 0;
  let seededSkipped = 0;
  const routes = [];
  const turns = new Map();
  const titles = [];
  const steps = new Set();
  const messages = [];
  for (const e of events) {
    if (!e || typeof e.time !== 'number') continue;
    const copied = seededAt > 0 && e.time < seededAt;
    if (copied && (e.type === 'assistant/message' || e.type === 'turn/start' || e.type === 'turn/end' || e.type === 'step/end')) {
      if (e.type === 'assistant/message') seededSkipped += 1;
      continue;
    }
    if (e.type === 'model/selection' && e.data && e.data.provider) {
      routes.push({ seq: e.seq, provider: e.data.provider, model: e.data.model });
    } else if (e.type === 'request/header') {
      const c = e.data && e.data.header && e.data.header.config;
      if (c && c.provider) routes.push({ seq: e.seq, provider: c.provider, model: c.model });
    } else if (e.type === 'assistant/message' && e.data && e.data.usage) {
      messages.push({ seq: e.seq, time: e.time, turn: e.data.turn, usage: e.data.usage });
    } else if (e.type === 'turn/start' && e.data && typeof e.data.turn === 'number') {
      const t = turns.get(e.data.turn) || {}; t.start = e.time; turns.set(e.data.turn, t);
    } else if (e.type === 'turn/end' && e.data && typeof e.data.turn === 'number') {
      const t = turns.get(e.data.turn) || {}; t.end = e.time; turns.set(e.data.turn, t);
    } else if (e.type === 'step/end' && e.data && typeof e.data.turn === 'number' && typeof e.data.step === 'number') {
      steps.add(e.data.turn + ':' + e.data.step);
    } else if (e.type === 'session/title' && e.data && e.data.title) {
      titles.push({ time: e.time, title: e.data.title });
    }
  }
  routes.sort(function (a, b) { return (Number(a.seq) || 0) - (Number(b.seq) || 0); });
  function routeAt(seq) {
    if (!routes.length) return null;
    const target = Number(seq) || 0;
    let lo = 0, hi = routes.length - 1, idx = -1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      if ((Number(routes[mid].seq) || 0) <= target) { idx = mid; lo = mid + 1; }
      else hi = mid - 1;
    }
    return idx >= 0 ? routes[idx] : routes[0];
  }
  const turnProvider = new Map();
  const msgs = messages.map(function (m) {
    const r = routeAt(m.seq);
    const provider = r ? r.provider : 'unknown';
    const model = r && r.model ? r.model : 'unknown';
    if (m.turn != null && !turnProvider.has(m.turn)) turnProvider.set(m.turn, provider);
    return { time: m.time, turn: m.turn, provider: provider, model: model, usage: m.usage };
  });
  const completedTurns = [];
  turns.forEach(function (t, turnNo) {
    if (typeof t.start === 'number' && typeof t.end === 'number' && t.end >= t.start) {
      completedTurns.push({
        turn: turnNo, start: t.start, end: t.end, ms: t.end - t.start,
        provider: turnProvider.get(turnNo) || (routes[0] ? routes[0].provider : 'unknown'),
      });
    }
  });
  completedTurns.sort(function (a, b) { return a.start - b.start; });
  let title = '';
  if (titles.length) title = titles[titles.length - 1].title;
  else if (header.cwd) title = path.basename(header.cwd);
  else title = '未命名会话';
  return {
    file: file,
    id: header.id || path.basename(path.dirname(file)),
    cwd: header.cwd || '',
    createdAt: header.createdAt || 0,
    title: title,
    messages: msgs,
    turns: completedTurns,
    stepCount: steps.size,
    seeded: seeded,
    seededSkipped: seededSkipped,
  };
}

// ---------- 凭据指纹（只做本地区分，不读取/输出密钥明文） ----------
// DSH 的会话日志不记录 Key/账号身份，这里从 ~/.dsh/.credentials.yaml 取当前凭据，
// 只保留 SHA-256 指纹前 12 位，用于在页面上提示“Key 变没变”。
const HISTORY_MAX = 100;
function fingerprint(value) {
  if (typeof value !== 'string' || !value) return null;
  return crypto.createHash('sha256').update(value).digest('hex').slice(0, 12);
}
function credentialHistoryPath(dshHome) {
  return path.join(dshHome, 'token-usage-board', 'credential-history.json');
}
export function readCredentialState(dshHome) {
  let text = '';
  try { text = fs.readFileSync(path.join(dshHome, '.credentials.yaml'), 'utf8'); } catch { return { available: false, apiKey: { present: false, fingerprint: null }, account: { present: false, fingerprint: null } }; }
  const keyMatch = text.match(/^\s*DEEPSEEK_API_KEY:\s*["']?([^\s#"']+)["']?\s*(?:#.*)?$/m);
  const lines = text.split(/\r?\n/);
  let account = false;
  let accountFingerprint = null;
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^(\s*)deepseek-account-platform\/default:\s*(?:#.*)?$/);
    if (!m) continue;
    account = true;
    const baseIndent = m[1].length;
    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j];
      if (!line.trim() || /^\s*#/.test(line)) continue;
      const indent = line.match(/^(\s*)/)[1].length;
      if (indent <= baseIndent) break;
      const tokenMatch = line.match(/^\s*token:\s*["']?([^\s#"']+)["']?\s*(?:#.*)?$/);
      if (tokenMatch) {
        accountFingerprint = fingerprint(tokenMatch[1]);
        break;
      }
    }
    break;
  }
  return {
    available: true,
    apiKey: { present: !!keyMatch, fingerprint: keyMatch ? fingerprint(keyMatch[1]) : null, ref: 'DEEPSEEK_API_KEY' },
    account: { present: account, fingerprint: accountFingerprint },
  };
}
export function readCredentialHistory(dshHome) {
  try {
    const parsed = JSON.parse(fs.readFileSync(credentialHistoryPath(dshHome), 'utf8'));
    return Array.isArray(parsed.records) ? parsed.records : [];
  } catch { return []; }
}
export function updateCredentialHistory(dshHome, state, nowMs) {
  const records = readCredentialHistory(dshHome);
  const last = records.length ? records[records.length - 1] : null;
  const next = {
    at: new Date(nowMs || Date.now()).toISOString(),
    apiKey: state.apiKey ? state.apiKey.fingerprint : null,
    apiKeyPresent: !!(state.apiKey && state.apiKey.present),
    accountPresent: !!(state.account && state.account.present),
  };
  const changed = !last || last.apiKey !== next.apiKey || last.apiKeyPresent !== next.apiKeyPresent || last.accountPresent !== next.accountPresent;
  if (changed) {
    records.push(next);
    while (records.length > HISTORY_MAX) records.shift();
    try {
      fs.mkdirSync(path.dirname(credentialHistoryPath(dshHome)), { recursive: true });
      fs.writeFileSync(credentialHistoryPath(dshHome), JSON.stringify({ version: 1, records: records }, null, 2), 'utf8');
    } catch { /* 写历史失败不影响看板 */ }
  }
  return records;
}

export function clearParseCache() { parseCache.clear(); }
export function buildUsageData(options) {
  const opts = options || {};
  const dshHome = path.resolve(opts.dshHome || process.env.DSH_HOME || path.join(os.homedir(), '.dsh'));
  const sessionsDir = path.join(dshHome, 'sessions');
  // 全新安装或尚未产生会话时目录可能不存在：按空数据处理，页面显示空看板而不是 500。
  const files = fs.existsSync(sessionsDir) ? findSessionFiles(sessionsDir) : [];
  const fileSet = new Set(files);
  const dirPrefix = sessionsDir.endsWith(path.sep) ? sessionsDir : sessionsDir + path.sep;
  for (const cachedFile of parseCache.keys()) {
    if (cachedFile.startsWith(dirPrefix) && !fileSet.has(cachedFile)) parseCache.delete(cachedFile);
  }
  const sessions = files.map(parseSessionCached).filter(Boolean);

  const dayMap = new Map();
  const modelMap = new Map();
  const turnList = [];
  const longestTurns = { all: { ms: 0, date: '' }, A: { ms: 0, date: '' }, B: { ms: 0, date: '' }, unknown: { ms: 0, date: '' } };
  const accountTotals = { A: 0, B: 0, unknown: 0 };
  const accountCosts = { A: 0, B: 0, unknown: 0 };
  let unpricedRequests = 0;
  const sessionsOut = [];
  let requestCount = 0;
  let seededSkippedTotal = 0;

  function blankUsage() { return { requests: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0, cost: 0, costCacheRead: 0, costInput: 0, costOutput: 0, unpriced: 0 }; }
  function addInto(target, rec, cost) {
    target.requests += 1;
    target.input += rec.input; target.output += rec.output;
    target.cacheRead += rec.cacheRead; target.cacheWrite += rec.cacheWrite;
    target.total += rec.total;
    if (cost) { target.cost += cost.total; target.costCacheRead += cost.cacheRead; target.costInput += cost.input; target.costOutput += cost.output; }
    else target.unpriced = (target.unpriced || 0) + 1;
    return target;
  }
  function blankDayModel(model, pricingId) {
    return Object.assign({ model: model, pricingId: pricingId, providers: {}, peak: 0, offPeak: 0 }, blankUsage());
  }

  for (const s of sessions) {
    const sessionByProvider = { A: 0, B: 0, unknown: 0 };
    let sessionTotal = 0;
    for (const m of s.messages) {
      const u = m.usage || {};
      const rec = {
        input: Number(u.inputTokens) || 0,
        output: Number(u.outputTokens) || 0,
        cacheRead: Number(u.cacheReadTokens) || 0,
        cacheWrite: Number(u.cacheWriteTokens) || 0,
        total: Number(u.totalTokens) || 0,
      };
      if (!rec.total) rec.total = rec.input + rec.output + rec.cacheRead + rec.cacheWrite;
      const acct = PROVIDER_ACCOUNT[m.provider] || 'unknown';
      const cost = estimateCost(m.model, rec, m.time);
      const pricingId = resolvePricingModel(m.model);
      if (!cost) unpricedRequests++;
      const day = dateKey(m.time);
      if (!dayMap.has(day)) dayMap.set(day, Object.assign({ date: day, byProvider: {}, byModel: {} }, blankUsage()));
      const d = dayMap.get(day);
      addInto(d, rec, cost);
      if (!d.byProvider[acct]) d.byProvider[acct] = Object.assign({ byModel: {} }, blankUsage());
      addInto(d.byProvider[acct], rec, cost);
      const dayModel = m.model || 'unknown';
      if (!d.byModel[dayModel]) d.byModel[dayModel] = blankDayModel(dayModel, pricingId);
      addInto(d.byModel[dayModel], rec, cost);
      d.byModel[dayModel].providers[acct] = true;
      if (cost) d.byModel[dayModel][cost.peak ? 'peak' : 'offPeak'] += 1;
      if (!d.byProvider[acct].byModel[dayModel]) d.byProvider[acct].byModel[dayModel] = blankDayModel(dayModel, pricingId);
      addInto(d.byProvider[acct].byModel[dayModel], rec, cost);
      d.byProvider[acct].byModel[dayModel].providers[acct] = true;
      if (cost) d.byProvider[acct].byModel[dayModel][cost.peak ? 'peak' : 'offPeak'] += 1;
      const modelKey = acct + '|' + m.model;
      if (!modelMap.has(modelKey)) modelMap.set(modelKey, Object.assign({ model: m.model, pricingId: pricingId, provider: acct }, blankUsage()));
      addInto(modelMap.get(modelKey), rec, cost);
      accountTotals[acct] = (accountTotals[acct] || 0) + rec.total;
      if (cost) accountCosts[acct] = (accountCosts[acct] || 0) + cost.total;
      sessionByProvider[acct] = (sessionByProvider[acct] || 0) + rec.total;
      sessionTotal += rec.total;
      requestCount++;
    }
    for (const t of s.turns) {
      const prov = PROVIDER_ACCOUNT[t.provider] || 'unknown';
      const date = dateKey(t.start);
      turnList.push({ ms: t.ms, provider: prov, date: date, turn: t.turn, session: s.id });
      if (t.ms > longestTurns.all.ms) longestTurns.all = { ms: t.ms, date: date };
      if (longestTurns[prov] && t.ms > longestTurns[prov].ms) longestTurns[prov] = { ms: t.ms, date: date };
    }
    seededSkippedTotal += s.seededSkipped || 0;
    sessionsOut.push({
      id: s.id, title: s.title, cwd: s.cwd, createdAt: s.createdAt,
      total: sessionTotal, requests: s.messages.length, turns: s.turns.length, steps: s.stepCount, byProvider: sessionByProvider,
      seeded: !!s.seeded, seededSkipped: s.seededSkipped || 0,
    });
  }

  const end = dateKey(opts.nowMs || Date.now());
  let start = addDays(end, -364);
  while (weekday(start) !== 0) start = addDays(start, -1);
  const rangeDays = daysBetween(start, end) + 1;
  const weeks = Math.ceil(rangeDays / 7);

  return {
    generatedAt: new Date(opts.nowMs || Date.now()).toISOString(),
    dshHome: dshHome,
    timezone: 'Asia/Shanghai (UTC+8)',
    accountLabels: ACCOUNT_LABELS,
    range: { start: start, end: end, days: rangeDays, weeks: weeks },
    totals: { sessions: sessions.length, requests: requestCount, accounts: accountTotals, costs: accountCosts, unpricedRequests: unpricedRequests, seededSkipped: seededSkippedTotal },
    pricing: pricingMeta(),
    credentials: readCredentialState(dshHome),
    longestTurns: longestTurns,
    days: Array.from(dayMap.values()).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }),
    models: Array.from(modelMap.values()).sort(function (a, b) { return b.total - a.total; }),
    turns: turnList,
    sessions: sessionsOut.sort(function (a, b) { return b.createdAt - a.createdAt; }),
  };
}

// 精简并脱敏页面内嵌数据：去掉前端不使用的 sessions（含标题与本地路径 cwd）、dshHome、全量 turns 与账号 token 指纹。
export function projectViewData(data) {
  if (!data || typeof data !== 'object') return data;
  let longestTurns = data.longestTurns;
  if (!longestTurns) {
    longestTurns = { all: { ms: 0, date: '' }, A: { ms: 0, date: '' }, B: { ms: 0, date: '' }, unknown: { ms: 0, date: '' } };
    for (const t of (data.turns || [])) {
      if (t.ms > longestTurns.all.ms) longestTurns.all = { ms: t.ms, date: t.date || '' };
      if (longestTurns[t.provider] && t.ms > longestTurns[t.provider].ms) longestTurns[t.provider] = { ms: t.ms, date: t.date || '' };
    }
  }
  const credentials = data.credentials ? {
    available: !!data.credentials.available,
    apiKey: data.credentials.apiKey ? {
      present: !!data.credentials.apiKey.present,
      fingerprint: data.credentials.apiKey.fingerprint || null,
      ref: data.credentials.apiKey.ref,
    } : { present: false, fingerprint: null },
    account: { present: !!(data.credentials.account && data.credentials.account.present) },
    history: Array.isArray(data.credentials.history) ? data.credentials.history : [],
  } : null;
  return {
    generatedAt: data.generatedAt,
    timezone: data.timezone,
    accountLabels: data.accountLabels,
    range: data.range,
    totals: data.totals,
    pricing: data.pricing,
    credentials: credentials,
    longestTurns: longestTurns,
    days: data.days || [],
    models: data.models || [],
  };
}

export function renderUsageHtml(template, data) {
  const view = projectViewData(data);
  const json = JSON.stringify(view)
    .replace(/</g, '\\u003c')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
  return template.split('__DATA_JSON__').join(json).split('__GENERATED__').join(view.generatedAt || '');
}
