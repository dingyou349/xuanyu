import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { sourceSignature } from '../src/ai/sourceIdentity';
import { withRelocationReferenceClock } from './support/relocationV314';
import { historicalWesternGateway, v315DerivedSnapshotExpected } from './support/westernSnapshotReference';

const base = historicalWesternGateway;
const fixture = (name: string) => {
  const bytes = readFileSync(`tests/fixtures/${name}`);
  return JSON.parse((name.endsWith('.gz') ? gunzipSync(bytes) : bytes).toString('utf8')).cases as any[];
};
const division = fixture('ai-divisional-mount-v314-oracle.json.gz');
const transformed = fixture('ai-transformed-mount-v314-oracle.json.gz');
const relocation = fixture('ai-relocation-mount-v314-oracle.json.gz');
const caseFor = (cases: any[], id: string) => {
  const item = cases.find(candidate => candidate.id === id);
  if (!item) throw Error(`Reference case not found: ${id}`);
  return item;
};
const reference = [
  ['hellenastro', '十三分盘', caseFor(division, 'default-chart13')],
  ['dwadasamsa', '十二分盘', caseFor(division, 'default-chart12')],
  ['harmonic', '调波盘', caseFor(transformed, 'default-h9')],
  ['draconic', '龙盘', caseFor(transformed, 'dragon-whole-mean')],
  ['relocation', '重置盘', caseFor(relocation, 'zero')],
] as const;
const natal = reference[0][2].params;
const source = { id: 'synthetic-derived-shared', kind: 'astrology', params: { ...natal }, settings: {
  harmonic: { harmonic: 9 }, draconic: { draconicHouses: 'whole' }, relocation: { ...reference[4][2].target },
} };
const added = [['transformchart', '变换盘'], ['zodiacsystems', '黄道制']] as const;
const selected = ['astrochart_like', ...reference.map(([key]) => key), ...added.map(([key]) => key)];
let prepareSingleTechniqueResults: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;
let buildSingleTechniqueContext: typeof import('../src/ai/pairContext').buildSingleTechniqueContext;
let orchestrationCandidates: typeof import('../src/ai/orchestrationContext').orchestrationCandidates;

function aggregate(parts: Array<{ label: string; text: string }>) {
  return parts.map(({ label, text }) => `（以下为${label}）\n${text.trim()}`).join('\n\n');
}

function expectSnapshot(actual: string | undefined, expected: string, key: string) {
  const actualLines = actual?.split('\n') || [];
  const expectedLines = expected.split('\n');
  const index = Array.from({ length: Math.max(actualLines.length, expectedLines.length) }, (_, i) => i)
    .find(i => actualLines[i] !== expectedLines[i]);
  expect(index, `${key} 第 ${(index ?? -1) + 1} 行：${JSON.stringify(actualLines[index!])} / ${JSON.stringify(expectedLines[index!])}`).toBeUndefined();
}

function coord(value: any): number {
  const text = String(value).toLowerCase();
  const match = /^(\d+)([nsew])(\d+)(?::(\d+(?:\.\d+)?))?$/.exec(text);
  return match ? (Number(match[1]) + Number(match[3]) / 60 + Number(match[4] || 0) / 3600) *
    (/[sw]/.test(match[2]!) ? -1 : 1) : Number(text);
}

// Reference fixture charts have been passed through the reference formatter,
// which adds `__name` properties. The native formatter adds them afterward.
// Division responses obtain nongli through a separate natal request. GPS zero
// defaults need not be echoed; relocation echoes natal coordinates as decimals.
// pdSyncRev identifies the primary-direction cache revision. Other reference
// fields are compared with the existing 0.0003 tolerance.
function referenceDifferences(expected: any, actual: any, path = 'result', out: string[] = [], division = false): string[] {
  if (division && path === 'result.params.pdSyncRev') return out;
  if (division && path === 'result.chart.nongli') return out;
  if (/^(result\.chart\.params|result)\.natal(?:Lat|Lon)$/.test(path) &&
      Number.isFinite(coord(expected)) && Number.isFinite(coord(actual))) {
    if (Math.abs(coord(expected) - coord(actual)) > 1e-8) out.push(`${path}: ${expected} != ${actual}`);
    return out;
  }
  if (typeof expected === 'number' && typeof actual === 'number') {
    if (!Number.isFinite(actual) || Math.abs(expected - actual) > 0.0003) out.push(`${path}: ${expected} != ${actual}`);
  } else if (Array.isArray(expected) && Array.isArray(actual)) {
    if (expected.length !== actual.length) out.push(`${path}.length: ${expected.length} != ${actual.length}`);
    for (let i = 0; i < Math.min(expected.length, actual.length); i++) referenceDifferences(expected[i], actual[i], `${path}[${i}]`, out, division);
  } else if (expected && actual && typeof expected === 'object' && typeof actual === 'object' &&
      !Array.isArray(expected) && !Array.isArray(actual)) {
    for (const [key, value] of Object.entries(expected)) {
      if (!(key in actual)) {
        const optionalName = key === '__name' && (/\.objects\[\d+\]$/.test(path) || /\.lots\[\d+\]$/.test(path));
        const optionalZeroGps = division && path === 'result.params' && ['gpsLat', 'gpsLon'].includes(key) && value === 0;
        const separatelyCalculatedNongli = division && path === 'result.chart' && key === 'nongli';
        if (!optionalName && !optionalZeroGps && !separatelyCalculatedNongli) out.push(`${path}.${key}: missing`);
      } else referenceDifferences(value, actual[key], `${path}.${key}`, out, division);
    }
  } else if (JSON.stringify(expected) !== JSON.stringify(actual)) out.push(`${path}: ${JSON.stringify(expected)} != ${JSON.stringify(actual)}`);
  return out;
}

describe.runIf(Boolean(base))('同一合成本命的七项派生盘汇总实际网关挂载', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = base;
    ({ prepareSingleTechniqueResults } = await import('../src/ai/pairComputation'));
    ({ buildSingleTechniqueContext } = await import('../src/ai/pairContext'));
    ({ orchestrationCandidates } = await import('../src/ai/orchestrationContext'));
  }, 60_000);
  afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); });
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });

  it('五项通过 3.14 参考全文对照，七项按参考格式合并完整正文', async () => {
    for (const [, , item] of reference) {
      expect(item.params).toMatchObject({ date: natal.date, time: natal.time, zone: natal.zone,
        lat: natal.lat, lon: natal.lon, hsys: natal.hsys, zodiacal: natal.zodiacal });
    }
    const responses = new Map<string, any>();
    const minuteCharts: any[] = [];
    const actualFetch = globalThis.fetch.bind(globalThis);
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (url, init) => {
      const response = await actualFetch(url, withRelocationReferenceClock(url, init));
      if (String(url).includes('/api/v1/predict/native') && typeof init?.body === 'string') {
        const method = JSON.parse(init.body).method;
        responses.set(method, await response.clone().json());
      } else if (String(url).includes('/api/v1/pc/operations') && typeof init?.body === 'string') {
        const request = JSON.parse(init.body);
        if (request.operation === 'astro.chart' && request.params.time === '12:34:00') {
          minuteCharts.push(await response.clone().json());
        }
      }
      return response;
    });
    const result = await prepareSingleTechniqueResults(source, selected);
    const parts: Array<{ label: string; text: string }> = reference.map(([key, label, item]) => {
      const entry = result.self[key];
      expect(entry?.status, `${key}: ${entry?.content?.slice(0, 300)}`).toBe('ready');
      expectSnapshot(entry!.content, v315DerivedSnapshotExpected(item.expected), key);
      expect(result.self.astrochart_like?.parts?.[key]).toEqual(entry);
      return { label, text: entry!.content };
    });
    for (const [key, label] of added) {
      const entry = result.self[key];
      expect(entry?.status, key).toBe('ready');
      expect(entry!.content.trim().length, key).toBeGreaterThan(80);
      expect(result.self.astrochart_like?.parts?.[key]).toEqual(entry);
      parts.push({ label, text: entry!.content });
    }
    const methods = fetchSpy.mock.calls.flatMap(([url, init]) => {
      if (!String(url).includes('/api/v1/predict/native') || typeof init?.body !== 'string') return [];
      return [JSON.parse(init.body).method];
    });
    const expectedMethods = ['chart12', 'chart13', 'draconic', 'harmonic', 'relocation', ...added.map(([key]) => key)].sort();
    expect(methods.filter(method => expectedMethods.includes(method)).sort()).toEqual(expectedMethods);
    const rawDiffs: Array<{ method: string; count: number; groups: Record<string, number>; examples: string[] }> = [];
    for (const [key, , item] of reference) {
      const method = key === 'hellenastro' ? 'chart13' : key === 'dwadasamsa' ? 'chart12' : key;
      const native = responses.get(method);
      expect(native?.ResultCode, method).toBe(0);
      const wanted = key === 'hellenastro' || key === 'dwadasamsa' ? item.chart : item.result;
      const actual = key === 'hellenastro' || key === 'dwadasamsa' ? native.Result.chart : native.Result;
      const isDivision = key === 'hellenastro' || key === 'dwadasamsa';
      const differences = referenceDifferences(wanted, actual, 'result', [], isDivision);
      const groups: Record<string, number> = {};
      for (const difference of differences) {
        const path = difference.split(':')[0]!.replace(/\[\d+\]/g, '[*]');
        groups[path] = (groups[path] || 0) + 1;
      }
      rawDiffs.push({ method, count: differences.length, groups, examples: differences.slice(0, 10) });
    }
    expect(rawDiffs.filter(item => item.count), JSON.stringify(rawDiffs)).toEqual([]);
    expect(minuteCharts).toHaveLength(2);
    for (let i = 0; i < minuteCharts.length; i++) {
      const nongli = minuteCharts[i]?.response?.Result?.chart?.nongli;
      const differences = referenceDifferences(reference[i]![2].chart.chart.nongli, nongli, 'nongli');
      expect(differences.slice(0, 10), `独立农历回包与参考差异 ${differences.length} 处`).toEqual([]);
    }
    const computed = result.self.astrochart_like!;
    expect(computed.status).toBe('ready');
    expect(computed.content === aggregate(parts)).toBe(true);

    const normal = buildSingleTechniqueContext(source, selected, { computed: result, snapshots: [] });
    const normalAggregate = normal.layers.find(layer => layer.key === 'astrochart_like')!;
    expect(normalAggregate.status).toBe('ready');
    expect(normalAggregate.content === aggregate(parts)).toBe(true);
    for (const [key, , item] of reference) {
      expectSnapshot(normal.layers.find(layer => layer.key === key)?.content, v315DerivedSnapshotExpected(item.expected), key);
    }
    // The optional orchestration path has a separate documented budget; it
    // must announce truncation instead of implying all seven bodies were sent.
    const orchestrated = orchestrationCandidates({ chart: source, partner: null, keys: ['astrochart_like'],
      computed: null, snapshots: [], singleComputed: result, singleKeys: selected });
    expect(orchestrated.candidates).toHaveLength(1);
    expect(orchestrated.candidates[0]!.context).toHaveLength(24000);
    expect(orchestrated.candidates[0]!.context).toContain('本技法数据超过预算，后续内容已截断');
    expect(orchestrated.candidates[0]!.context).not.toContain('（以下为龙盘）');

    const matching = { module: 'hellenastro', version: 1 as const, content: '同源页面十三分结果',
      createdAt: '2026-11-10T00:00:00Z', meta: { sourceSignature: sourceSignature(source) } };
    const other = { ...matching, module: 'draconic', content: '其他命盘龙盘结果', meta: { sourceSignature: 'different' } };
    const merged = buildSingleTechniqueContext(source, selected, { computed: result, snapshots: [matching, other] });
    const mergedParts = [{ ...parts[0]!, text: matching.content }, ...parts.slice(1)];
    expect(merged.layers.find(layer => layer.key === 'astrochart_like')?.content ===
      aggregate(mergedParts)).toBe(true);
  }, 60_000);

  it('没有重置目标时汇总保留其余六项的真实正文并明确缺项', async () => {
    const withoutTarget = { ...source, settings: { harmonic: source.settings.harmonic, draconic: source.settings.draconic } };
    const result = await prepareSingleTechniqueResults(withoutTarget, ['astrochart_like']);
    const entry = result.self.astrochart_like!;
    expect(entry.status).toBe('missing');
    expect(entry.partial).toBe(true);
    expect(entry.detail).toContain('已取得 6/7 项');
    expect(entry.detail).toContain('重置盘未提供完整有效目标地点经纬度');
    expect(entry.content).not.toContain('重置盘未提供完整有效目标地点经纬度');
    for (const [key, label, item] of reference.slice(0, 4)) {
      expect(entry.parts?.[key]?.status).toBe('ready');
      const expected = v315DerivedSnapshotExpected(item.expected);
      expectSnapshot(entry.parts?.[key]?.content, expected, key);
      expect(entry.content).toContain(`（以下为${label}）\n${expected}`);
    }
    const context = buildSingleTechniqueContext(withoutTarget, ['astrochart_like'], { computed: result, snapshots: [] });
    expect(context.layers[0]?.partial).toBe(true);
    expect(context.layers[0]?.detail).toContain('已取得 6/7 项');
    expect(context.layers[0]?.detail).toContain('重置盘未提供完整有效目标地点经纬度');
  }, 60_000);
});
