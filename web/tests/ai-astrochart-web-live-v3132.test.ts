import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const base = process.env.HOROSA_MOUNT_TEST_URL;
const oracle = JSON.parse(gunzipSync(readFileSync('tests/fixtures/ai-astrochart-web-v3132-oracle.json.gz')).toString('utf8'));
const source = { id: 'synthetic-astrochart-web', name: '合成复核盘', kind: 'astrology', params: {
  date: '1990-05-18', time: '16:30:00', zone: '+08:00', lat: '39n54', lon: '116e24',
  latitude: 39.9, longitude: 116.4, gender: 'male', hsys: 1, zodiacal: 0, after23NewDay: 1, lateZiHourUseNextDay: 1,
} };
let prepareSingleTechniqueResults: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;
let buildSingleTechniqueContext: typeof import('../src/ai/pairContext').buildSingleTechniqueContext;

// A useful failure reports line differences without echoing the entire chart.
function differences(reference: string, actual: string) {
  const a = reference.split('\n'), b = actual.split('\n');
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    lcs[i]![j] = a[i] === b[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
  const removed = [], added = [];
  let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; }
    else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) removed.push(a[i++]);
    else added.push(b[j++]);
  }
  return { removed: [...removed, ...a.slice(i)], added: [...added, ...b.slice(j)] };
}

describe.runIf(Boolean(base))('同一合成命盘的星盘自动挂载对照参考网页', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = base;
    ({ prepareSingleTechniqueResults } = await import('../src/ai/pairComputation'));
    ({ buildSingleTechniqueContext } = await import('../src/ai/pairContext'));
  });
  afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); });
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });

  it('相同坐标格式还原后，全文差异仅限已修正的气候带版本口径', async () => {
    const calls: Array<{ url: string; body: any }> = [];
    const realFetch = globalThis.fetch.bind(globalThis);
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      if (typeof init?.body === 'string') calls.push({ url: String(url), body: JSON.parse(init.body) });
      return realFetch(url, init);
    });
    const selected = ['astrochart'];
    const computed = await prepareSingleTechniqueResults(source, selected);
    const entry = computed.self.astrochart!;
    expect(entry?.status, entry?.content?.slice(0, 300)).toBe('ready');
    const chart = calls.filter(item => item.url.includes('/pc/operations') && item.body.operation === 'astro.chart');
    const analysis = calls.filter(item => item.url.includes('/predict/native') && item.body.endpoint === 'astroextra/analysis');
    expect(chart).toHaveLength(1);
    expect(analysis).toHaveLength(1);
    expect(chart[0]!.body.params).toMatchObject({ date: '1990/05/18', time: '16:30:00', zone: '+08:00',
      lat: '39.9', lon: '116.4', hsys: 1, zodiacal: 0 });
    const diff = differences(oracle.techniques.content, entry.content);
    // 8004 is daab60c/dirty and its older UI uses 226. Current d5ba46c
    // reference source corrects the climate value to 225.
    expect(oracle.build.commit).toBe('daab60ce05c8f0e78cc51b5e7974120f81aed79c');
    expect(oracle.build.dirty).toBe(true);
    expect(diff, `参考网页与本机正文差异：参考独有 ${diff.removed.length} 行，本机独有 ${diff.added.length} 行`).toEqual({
      removed: ['出生纬度 39.90°N,归入第 5 气候带（赫勒斯滂·最长昼 15h·半圆级数 226）。'],
      added: ['出生纬度 39.90°N,归入第 5 气候带（赫勒斯滂·最长昼 15h·巨蟹至射手上升时度 225）。'],
    });
    expect(entry.content.match(/经度：116e24， 纬度：39n54/g)).toHaveLength(2);
    const context = buildSingleTechniqueContext(source, selected, { computed, snapshots: [] });
    expect(context.layers.find(layer => layer.key === 'astrochart')?.content).toBe(entry.content);
  }, 60000);

  it('原始经纬度与实际坐标冲突时，请求和正文继续使用实际坐标', async () => {
    const calls: Array<{ url: string; body: any }> = [];
    const realFetch = globalThis.fetch.bind(globalThis);
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      if (typeof init?.body === 'string') calls.push({ url: String(url), body: JSON.parse(init.body) });
      return realFetch(url, init);
    });
    const conflictingSource = { ...source, id: 'synthetic-conflicting-coordinates',
      params: { ...source.params, lat: '40n00', lon: '115e00' } };
    const computed = await prepareSingleTechniqueResults(conflictingSource, ['astrochart']);
    const entry = computed.self.astrochart!;
    expect(entry?.status).toBe('ready');
    expect(entry.content.match(/经度：116\.4， 纬度：39\.9/g)).toHaveLength(2);
    expect(entry.content).not.toContain('40n00');
    expect(entry.content).not.toContain('115e00');
    const chartCalls = calls.filter(item => item.url.includes('/pc/operations') && item.body.operation === 'astro.chart');
    expect(chartCalls).toHaveLength(1);
    expect(chartCalls[0]!.body.params).toMatchObject({ lat: '39.9', lon: '116.4' });
    const analysisCalls = calls.filter(item => item.url.includes('/predict/native') && item.body.endpoint === 'astroextra/analysis');
    expect(analysisCalls).toHaveLength(1);
    expect(analysisCalls[0]!.body.params).toMatchObject({ lat: 39.9, lon: 116.4 });
  }, 60000);

  it('仅有 latitude/longitude 字符串或两组坐标均存在时，按实际来源优先级显示', async () => {
    const calls: Array<{ url: string; body: any }> = [];
    const realFetch = globalThis.fetch.bind(globalThis);
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => {
      if (typeof init?.body === 'string') calls.push({ url: String(url), body: JSON.parse(init.body) });
      return realFetch(url, init);
    });
    const { lat: _lat, lon: _lon, ...otherParams } = source.params;
    for (const [id, extra] of [['strings-only', {}], ['string-priority', { lat: '40n00', lon: '115e00' }]] as const) {
      const selectedSource = { ...source, id, params: { ...otherParams, ...extra, latitude: '39n54', longitude: '116e24' } };
      const computed = await prepareSingleTechniqueResults(selectedSource, ['astrochart']);
      const entry = computed.self.astrochart!;
      expect(entry?.status).toBe('ready');
      expect(entry.content.match(/经度：116e24， 纬度：39n54/g)).toHaveLength(2);
      expect(entry.content).not.toContain('40n00');
      expect(entry.content).not.toContain('115e00');
    }
    const charts = calls.filter(item => item.url.includes('/pc/operations') && item.body.operation === 'astro.chart');
    expect(charts).toHaveLength(2);
    for (const chart of charts) expect(chart.body.params).toMatchObject({ lat: '39.9', lon: '116.4' });
  }, 60000);
});
