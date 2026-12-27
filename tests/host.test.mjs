import test from 'node:test';
import assert from 'node:assert/strict';
import { isTrustedLoopbackRequest as trust, routeRejection } from '../lib/index.js';

const LOCAL = '127.0.0.1';

test('loopback 信任：本机正常访问', () => {
  assert.equal(trust({ host: '127.0.0.1:60202' }, LOCAL), true);
  assert.equal(trust({ host: 'localhost:60202' }, '::1'), true);
  assert.equal(trust({ host: '[::1]:60202' }, '::1'), true);
  assert.equal(trust({ host: '127.0.0.1:60202', 'sec-fetch-site': 'same-origin' }, LOCAL), true);
  assert.equal(trust({ host: '127.0.0.1:60202', 'sec-fetch-site': 'none' }, LOCAL), true);
  assert.equal(trust({ host: '127.0.0.1:60202', origin: 'http://127.0.0.1:60202' }, LOCAL), true);
  assert.equal(trust({ host: '127.0.0.1:60202', origin: 'dsh-app://app' }, LOCAL), true);
});

test('loopback 信任：跨站网页 / 跨端口 / 非本机 / 域名重绑定被拒绝', () => {
  assert.equal(trust({ host: '127.0.0.1:60202', 'sec-fetch-site': 'cross-site' }, LOCAL), false);
  assert.equal(trust({ host: '127.0.0.1:60202', 'sec-fetch-site': 'same-site' }, LOCAL), false);
  assert.equal(trust({ host: '127.0.0.1:60202', origin: 'https://evil.example' }, LOCAL), false);
  assert.equal(trust({ host: '127.0.0.1:60202', origin: 'http://localhost:3000' }, LOCAL), false);
  assert.equal(trust({ host: '127.0.0.1:60202', origin: 'http://127.0.0.1:3000' }, LOCAL), false);
  assert.equal(trust({ host: '127.0.0.1:60202', origin: 'dsh-app://evil' }, LOCAL), false);
  assert.equal(trust({ host: 'localhost:80', origin: 'http://localhost' }, LOCAL), true);
  assert.equal(trust({ host: 'evil.example:60202' }, LOCAL), false);
  assert.equal(trust({ host: '127.0.0.1:60202' }, '192.168.1.10'), false);
  assert.equal(trust({}, LOCAL), false);
});

function fakeReq(host = '127.0.0.1:60202', peer = '127.0.0.1', extra = {}) {
  return { method: 'GET', headers: { host, ...extra }, socket: { remoteAddress: peer } };
}

test('routeRejection：优先使用 DSH connection 服务准入', () => {
  const allowed = { requestRejection: () => undefined };
  assert.equal(routeRejection(allowed, fakeReq()), null);
  const denied = { requestRejection: () => 401 };
  assert.equal(routeRejection(denied, fakeReq()), 401);
  const forbidden = { requestRejection: () => 403 };
  assert.equal(routeRejection(forbidden, fakeReq()), 403);
});

test('routeRejection：没有 connection 服务或它抛错时回退到 loopback 检查', () => {
  assert.equal(routeRejection(null, fakeReq()), null);
  assert.equal(routeRejection(null, fakeReq('evil.example', '127.0.0.1')), 403);
  const broken = { requestRejection: () => { throw new Error('boom'); } };
  assert.equal(routeRejection(broken, fakeReq()), null);
  assert.equal(routeRejection(broken, fakeReq('evil.example', '127.0.0.1')), 403);
});
