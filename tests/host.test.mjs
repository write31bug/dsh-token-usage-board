import test from 'node:test';
import assert from 'node:assert/strict';
import { isTrustedLoopbackRequest as trust } from '../lib/index.js';

const LOCAL = '127.0.0.1';

test('loopback 信任：本机正常访问', () => {
  assert.equal(trust({ host: '127.0.0.1:60202' }, LOCAL), true);
  assert.equal(trust({ host: 'localhost:60202' }, '::1'), true);
  assert.equal(trust({ host: '[::1]:60202' }, '::1'), true);
  assert.equal(trust({ host: '127.0.0.1:60202', 'sec-fetch-site': 'same-origin' }, LOCAL), true);
  assert.equal(trust({ host: '127.0.0.1:60202', 'sec-fetch-site': 'none' }, LOCAL), true);
  assert.equal(trust({ host: '127.0.0.1:60202', origin: 'http://127.0.0.1:60202' }, LOCAL), true);
});

test('loopback 信任：跨站网页 / 非本机 / 域名重绑定被拒绝', () => {
  assert.equal(trust({ host: '127.0.0.1:60202', 'sec-fetch-site': 'cross-site' }, LOCAL), false);
  assert.equal(trust({ host: '127.0.0.1:60202', 'sec-fetch-site': 'same-site' }, LOCAL), false);
  assert.equal(trust({ host: '127.0.0.1:60202', origin: 'https://evil.example' }, LOCAL), false);
  assert.equal(trust({ host: 'evil.example:60202' }, LOCAL), false);
  assert.equal(trust({ host: '127.0.0.1:60202' }, '192.168.1.10'), false);
  assert.equal(trust({}, LOCAL), false);
});
