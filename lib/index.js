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
const TEMPLATE_PATH = path.join(HERE, 'page-template.html');
const CACHE_TTL_MS = 30 * 1000;
let templateCache = { mtimeMs: 0, text: '' };

// 每次生成页面时按 mtime 重新读取模板：改完模板不用重启 DSH（最多等 30 秒缓存过期）。
function readTemplate() {
  try {
    const st = fs.statSync(TEMPLATE_PATH);
    if (!templateCache.text || st.mtimeMs !== templateCache.mtimeMs) {
      templateCache = { mtimeMs: st.mtimeMs, text: fs.readFileSync(TEMPLATE_PATH, 'utf8') };
    }
  } catch { /* 读取失败时沿用上一份可用模板 */ }
  if (!templateCache.text) throw new Error('无法读取看板模板: ' + TEMPLATE_PATH);
  return templateCache.text;
}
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
  cache = { at: now, data: data, html: renderUsageHtml(readTemplate(), data) };
  return cache;
}
// 只接受来自本机、且不是"别的网页"发起的请求：
// - peer 必须是 loopback；
// - Host 必须是 loopback 形式（阻断 DNS rebinding）；
// - 浏览器若带 Sec-Fetch-Site，只允许 same-origin / none（地址栏直开），拒绝 cross-site；
// - 若带 Origin，必须是本机 loopback 源。
export function isTrustedLoopbackRequest(headers, peer) {
  const h = headers || {};
  if (peer !== '127.0.0.1' && peer !== '::1' && peer !== '::ffff:127.0.0.1') return false;
  const host = String(h.host || '').toLowerCase();
  if (!/^(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?$/.test(host)) return false;
  const site = String(h['sec-fetch-site'] || '').toLowerCase();
  if (site && site !== 'same-origin' && site !== 'none') return false;
  const origin = String(h.origin || '');
  if (origin && !/^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d{1,5})?$/i.test(origin)) return false;
  return true;
}
function isLoopback(req) {
  const peer = req && req.socket ? req.socket.remoteAddress : null;
  return isTrustedLoopbackRequest(req && req.headers ? req.headers : {}, peer);
}
function escapeHtml(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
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
function connectionOf(ctx) {
  return Reflect.get(ctx, 'connection');
}
// 旧版 DSH 使用 connection.requestRejection 做准入（Host/Origin 栅栏 + 浏览器登录凭据）；
// DSH 0.4 起该函数已移除，由 WebServer 路由默认的 auth: required 在进入 handler 前完成准入。
// 这里保留旧接口兼容，并继续由本插件做 loopback 兜底检查。
export function routeRejection(connection, req) {
  if (connection && typeof connection.requestRejection === 'function') {
    try {
      const rejection = connection.requestRejection(req);
      return rejection === undefined || rejection === null ? null : rejection;
    } catch {
      return isLoopback(req) ? null : 403;
    }
  }
  return isLoopback(req) ? null : 403;
}
function handle(ctx, kind, req, res) {
  const rejection = routeRejection(connectionOf(ctx), req);
  if (rejection !== null) {
    res.writeHead(rejection, { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' });
    res.end(rejection === 401 ? 'unauthorized' : 'forbidden');
    return;
  }
  if (req.method !== 'GET') { res.writeHead(405, { 'content-type': 'text/plain; charset=utf-8' }); res.end('method-not-allowed'); return; }
  if (!isLoopback(req)) { sendJson(res, 403, { ok: false, error: 'forbidden' }); return; }
  try {
    const current = payload();
    if (kind === 'data') sendJson(res, 200, current.data);
    else sendHtml(res, 200, current.html);
  } catch (error) {
    try { ctx.logger.warn('token-usage-board: ' + String(error && error.stack ? error.stack : error)); } catch {}
    if (kind === 'data') sendJson(res, 500, { ok: false, error: 'internal', message: String(error && error.message ? error.message : error) });
    else sendHtml(res, 500, '<!doctype html><meta charset="utf-8"><h1>Token 用量看板加载失败</h1><pre>' + escapeHtml(String(error && error.message ? error.message : error)) + '</pre>');
  }
}

export const name = 'dsh-token-usage-board';
export const inject = ['webServer', 'connection'];

export function apply(ctx) {
  ctx.effect(function () {
    return ctx.webServer.register({ kind: 'exact', path: DATA_PATH, handler: function (req, res) { handle(ctx, 'data', req, res); } });
  }, 'token-usage-board: data route');
  ctx.effect(function () {
    return ctx.webServer.register({ kind: 'exact', path: PAGE_PATH, handler: function (req, res) { handle(ctx, 'page', req, res); } });
  }, 'token-usage-board: page route');
  ctx.logger.info('token-usage-board: routes mounted at ' + DATA_PATH + ' and ' + PAGE_PATH);
}
