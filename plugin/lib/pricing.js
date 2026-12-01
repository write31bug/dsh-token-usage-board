// DeepSeek 官方价目（人民币，元 / 百万 tokens）
// 来源：https://api-docs.deepseek.com/zh-cn/quick_start/pricing/
// 抓取日期：2026-12-02；官方调价时请更新本文件、CHANGELOG 与 README。
//
// 高峰时段：北京时间周一至周五（不含中国法定节假日）9:00–12:00、14:00–18:00；
// 其余时段（含周末、法定节假日全天）为空闲时段，价格约为高峰的一半。
// 说明：本文件未内置中国法定节假日表，节假日按工作日估算，费用会略高。

const MODELS = {
  'deepseek-flash': {
    label: 'DeepSeek V4.1 Flash',
    peak: { cacheHit: 0.04, cacheMiss: 2, output: 8 },
    offPeak: { cacheHit: 0.02, cacheMiss: 1, output: 4 },
  },
  'deepseek-v4-pro': {
    label: 'DeepSeek V4 Pro',
    peak: { cacheHit: 0.3, cacheMiss: 9, output: 27 },
    offPeak: { cacheHit: 0.15, cacheMiss: 4.5, output: 13.5 },
  },
};

const META = {
  asOf: '2026-12-02',
  source: 'https://api-docs.deepseek.com/zh-cn/quick_start/pricing/',
  currency: 'CNY',
  currencySymbol: '¥',
  unitLabel: '元 / 百万 tokens',
  peakRule: '高峰时段为北京时间周一至周五（不含中国法定节假日）9:00–12:00、14:00–18:00；其余时段为空闲时段（约半价）。本估算未内置法定节假日表，节假日按工作日计算会略高。',
};

/** 把日志里的模型 id 归一到价目表键；未知模型返回 null。 */
export function resolvePricingModel(model) {
  const id = String(model || '').toLowerCase();
  if (!id || id === 'unknown') return null;
  if (id.includes('flash')) return 'deepseek-flash';
  if (id.includes('pro')) return 'deepseek-v4-pro';
  return null;
}

/** 根据时间戳判断是否为高峰时段（按 UTC+8 固定偏移）。 */
export function isPeakAt(ms) {
  const d = new Date(Number(ms) + 8 * 3600 * 1000);
  const day = d.getUTCDay();
  if (day === 0 || day === 6) return false;
  const hour = d.getUTCHours();
  return (hour >= 9 && hour < 12) || (hour >= 14 && hour < 18);
}

/**
 * 估算单次请求费用。
 * @param {string} model 日志里的模型 id
 * @param {{input:number,output:number,cacheRead:number,cacheWrite:number}} usage
 * @param {number} atMs 事件时间戳
 * @returns {null | {total:number,cacheRead:number,input:number,output:number,peak:boolean,rate:object}}
 */
export function estimateCost(model, usage, atMs) {
  const key = resolvePricingModel(model);
  if (!key) return null;
  const peak = isPeakAt(atMs);
  const rate = peak ? MODELS[key].peak : MODELS[key].offPeak;
  const million = 1e6;
  // 缓存写按缓存未命中输入计价（DeepSeek 目前不单独收取缓存写费用）。
  const costCacheRead = (Number(usage.cacheRead) || 0) / million * rate.cacheHit;
  const costInput = ((Number(usage.input) || 0) + (Number(usage.cacheWrite) || 0)) / million * rate.cacheMiss;
  const costOutput = (Number(usage.output) || 0) / million * rate.output;
  return {
    total: costCacheRead + costInput + costOutput,
    cacheRead: costCacheRead,
    input: costInput,
    output: costOutput,
    peak: peak,
    rate: rate,
  };
}

/** 给页面展示用的价目元信息。 */
export function pricingMeta() {
  return {
    asOf: META.asOf,
    source: META.source,
    currency: META.currency,
    currencySymbol: META.currencySymbol,
    unitLabel: META.unitLabel,
    peakRule: META.peakRule,
    models: Object.keys(MODELS).map(function (id) {
      return { id: id, label: MODELS[id].label, peak: MODELS[id].peak, offPeak: MODELS[id].offPeak };
    }),
  };
}
