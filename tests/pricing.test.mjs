import test from 'node:test';
import assert from 'node:assert/strict';
import { resolvePricingModel, isPeakAt, estimateCost, pricingMeta } from '../plugin/lib/pricing.js';

function bjMs(y, m, d, h, min) { return Date.UTC(y, m - 1, d, h - 8, min || 0); }
// 2026-12-07 是周一
const MON = [2026, 12, 7];

test('resolvePricingModel 归一化模型 id', () => {
  assert.equal(resolvePricingModel('deepseek-flash'), 'deepseek-flash');
  assert.equal(resolvePricingModel('deepseek-v4-pro'), 'deepseek-v4-pro');
  assert.equal(resolvePricingModel('DeepSeek-V4.1-Flash-1017'), 'deepseek-flash');
  assert.equal(resolvePricingModel('unknown'), null);
  assert.equal(resolvePricingModel(''), null);
});

test('isPeakAt 高峰时段窗口', () => {
  assert.equal(isPeakAt(bjMs(...MON, 9, 0)), true);
  assert.equal(isPeakAt(bjMs(...MON, 11, 59)), true);
  assert.equal(isPeakAt(bjMs(...MON, 8, 59)), false);
  assert.equal(isPeakAt(bjMs(...MON, 12, 0)), false);
  assert.equal(isPeakAt(bjMs(...MON, 14, 0)), true);
  assert.equal(isPeakAt(bjMs(...MON, 18, 0)), false);
  assert.equal(isPeakAt(bjMs(...MON, 23, 30)), false);
  assert.equal(isPeakAt(bjMs(2026, 12, 6, 10, 0)), false); // 周日
  assert.equal(isPeakAt(bjMs(2026, 12, 5, 10, 0)), false); // 周六
});

test('estimateCost flash 空闲/高峰', () => {
  const off = estimateCost('deepseek-flash', { input: 1e6, output: 0, cacheRead: 0, cacheWrite: 0 }, bjMs(...MON, 8, 0));
  assert.ok(Math.abs(off.total - 1) < 1e-9);
  const peak = estimateCost('deepseek-flash', { input: 1e6, output: 0, cacheRead: 0, cacheWrite: 0 }, bjMs(...MON, 10, 0));
  assert.ok(Math.abs(peak.total - 2) < 1e-9);
  const hitOff = estimateCost('deepseek-flash', { input: 0, output: 0, cacheRead: 1e6, cacheWrite: 0 }, bjMs(...MON, 8, 0));
  assert.ok(Math.abs(hitOff.total - 0.02) < 1e-9);
  const outPeak = estimateCost('deepseek-flash', { input: 0, output: 1e6, cacheRead: 0, cacheWrite: 0 }, bjMs(...MON, 10, 0));
  assert.ok(Math.abs(outPeak.total - 8) < 1e-9);
});

test('estimateCost pro 价目', () => {
  const input = estimateCost('deepseek-v4-pro', { input: 1e6, output: 0, cacheRead: 0, cacheWrite: 0 }, bjMs(...MON, 8, 0));
  assert.ok(Math.abs(input.total - 4.5) < 1e-9);
  const hit = estimateCost('deepseek-v4-pro', { input: 0, output: 0, cacheRead: 1e6, cacheWrite: 0 }, bjMs(...MON, 8, 0));
  assert.ok(Math.abs(hit.total - 0.15) < 1e-9);
  const out = estimateCost('deepseek-v4-pro', { input: 0, output: 1e6, cacheRead: 0, cacheWrite: 0 }, bjMs(...MON, 10, 0));
  assert.ok(Math.abs(out.total - 27) < 1e-9);
});

test('estimateCost 混合用量与缓存写按未命中计价', () => {
  const mixed = estimateCost('deepseek-flash', { input: 5e5, output: 1e5, cacheRead: 1e6, cacheWrite: 0 }, bjMs(...MON, 10, 0));
  assert.ok(Math.abs(mixed.total - 1.84) < 1e-9);
  const write = estimateCost('deepseek-flash', { input: 0, output: 0, cacheRead: 0, cacheWrite: 1e6 }, bjMs(...MON, 8, 0));
  assert.ok(Math.abs(write.total - 1) < 1e-9);
  assert.ok(Math.abs(write.input - 1) < 1e-9);
  assert.equal(estimateCost('unknown-model', { input: 1e6, output: 0, cacheRead: 0, cacheWrite: 0 }, bjMs(...MON, 8, 0)), null);
});

test('pricingMeta 结构完整', () => {
  const meta = pricingMeta();
  assert.equal(meta.currency, 'CNY');
  assert.ok(meta.asOf);
  assert.ok(meta.source.startsWith('https://'));
  assert.equal(meta.models.length, 2);
  for (const m of meta.models) {
    for (const rate of [m.peak, m.offPeak]) {
      assert.ok(typeof rate.cacheHit === 'number');
      assert.ok(typeof rate.cacheMiss === 'number');
      assert.ok(typeof rate.output === 'number');
    }
  }
});
