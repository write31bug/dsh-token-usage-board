// dsh-token-usage-board 宿主插件：
// 读取本机 DSH 会话日志，通过两个只读 loopback 路由提供给侧栏页面。
//   GET /api/dsh-token-usage/data  -> 聚合 JSON
//   GET /api/dsh-token-usage/page  -> 自包含 HTML 看板（数据已内嵌）
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { buildUsageData, renderUsageHtml, updateCredentialHistory } from './aggregate.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = fs.readFileSync(path.join(HERE, 'page-template.html'), 'utf8');
const CACHE_TTL_MS = 30 * 1000;
const DATA_PATH = '/api/dsh-token-usage/data';
const PAGE_PATH = '/api/dsh-token-usage/page';

let cache = { at: 0, data: null, html: null };

function dshHome() {
  return process.env.DSH_HOME || path.join(os.homedir(), '.dsh');
}
function payload() {
  const now = Date.now();
  if (cache.data && now - cache.at < CACHE_TTL_MS) return cache;
  const data = buildUsageData({ dshHome: dshHome(), nowMs: now });
  const credentialState = data.credentials || null;
  if (credentialState) {
    data.credentials = Object.assign({}, credentialState, {
      history: updateCredentialHistory(dshHome(), credentialState, now),
    });
  }
  cache = { at: now, data: data, html: renderUsageHtml(TEMPLATE, data) };
  return cache;
}
function isLoopback(req) {
  const peer = req && req.socket ? req.socket.remoteAddress : null;
  if (peer !== '127.0.0.1' && peer !== '::1' && peer !== '::ffff:127.0.0.1') return false;
  const host = String((req.headers && req.headers.host) || '').toLowerCase();
  return host.startsWith('127.0.0.1') || host.startsWith('localhost');
}
function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}
function sendHtml(res, status, body) {
  res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
  res.end(body);
}
function handle(ctx, kind, req, res) {
  if (req.method !== 'GET') { res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' }); res.end('method-not-allowed'); return; }
  if (!isLoopback(req)) { sendJson(res, 403, { ok: false, error: 'forbidden' }); return; }
  try {
    const current = payload();
    if (kind === 'data') sendJson(res, 200, current.data);
    else sendHtml(res, 200, current.html);
  } catch (error) {
    try { ctx.logger.warn('token-usage-board: ' + String(error && error.stack ? error.stack : error)); } catch {}
    if (kind === 'data') sendJson(res, 500, { ok: false, error: 'internal', message: String(error && error.message ? error.message : error) });
    else sendHtml(res, 500, '<!doctype html><meta charset="utf-8"><h1>Token 用量看板加载失败</h1><pre>' + String(error && error.message ? error.message : error) + '</pre>');
  }
}

export const name = 'dsh-token-usage-board';
export const inject = ['webServer'];

export function apply(ctx) {
  ctx.effect(function () {
    return ctx.webServer.register({ kind: 'exact', path: DATA_PATH, handler: function (req, res) { handle(ctx, 'data', req, res); } });
  }, 'token-usage-board: data route');
  ctx.effect(function () {
    return ctx.webServer.register({ kind: 'exact', path: PAGE_PATH, handler: function (req, res) { handle(ctx, 'page', req, res); } });
  }, 'token-usage-board: page route');
  ctx.logger.info('token-usage-board: routes mounted at ' + DATA_PATH + ' and ' + PAGE_PATH);
}
