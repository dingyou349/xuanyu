import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const base = process.env.HOROSA_MOUNT_TEST_URL;
const oracle = JSON.parse(gunzipSync(readFileSync('tests/fixtures/ai-four-timing-web-v3132-oracle.json.gz')).toString('utf8'));
const source = { id: 'synthetic-four-timing-web', name: '合成复核盘', kind: 'astrology', params: {
  date: '1990-05-18', time: '16:30:00', zone: '+08:00', latitude: 39.9, longitude: 116.4,
  gender: 'male', hsys: 1, zodiacal: 0, after23NewDay: 1, lateZiHourUseNextDay: 1,
} };
let prepareSingleTechniqueResults: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;
let buildSingleTechniqueContext: typeof import('../src/ai/pairContext').buildSingleTechniqueContext;
const previousTimezone = process.env.TZ;

function differences(reference: string, actual: string) {
  const a = reference.split('\n'), b = actual.split('\n');
  const lcs = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--)
    lcs[i]![j] = a[i] === b[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
  const removed = [], added = []; let i = 0, j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; }
    else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) removed.push(a[i++]);
    else added.push(b[j++]);
  }
  return { removed: [...removed, ...a.slice(i)], added: [...added, ...b.slice(j)] };
}

describe.runIf(Boolean(base))('北京合成盘的四项自动挂载对照参考网页', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = base;
    ({ prepareSingleTechniqueResults } = await import('../src/ai/pairComputation'));
    ({ buildSingleTechniqueContext } = await import('../src/ai/pairContext'));
  });
  beforeEach(() => { process.env.TZ = 'Asia/Shanghai'; vi.useFakeTimers(); vi.setSystemTime(new Date(oracle.frozenNow)); });
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); localStorage.clear(); sessionStorage.clear(); });
  afterAll(() => { delete window.HOROSA_API_BASE_URL; if (previousTimezone === undefined) delete process.env.TZ; else process.env.TZ = previousTimezone; });
  it.each(['primarydirchart', 'extrareturns', 'jaynesprog'])('%s：本地实际服务正文与网页逐行比较', async key => {
    const result = await prepareSingleTechniqueResults(source, [key]);
    const entry = result.self[key];
    expect(entry?.status, entry?.content).toBe('ready');
    const diff = differences(oracle.expected[key].content, entry!.content);
    expect(diff).toEqual({ removed: [], added: [] });
    expect(buildSingleTechniqueContext(source, [key], { computed: result, snapshots: [] }).layers.find(layer => layer.key === key)?.content).toBe(entry!.content);
  }, 120000);
  it('旧参考网页未生成 129 年正文，本项目仍须产生完整正文', async () => {
    expect(oracle.expected.yearsystem129).toMatchObject({ status: 'missing', available: false, content: '' });
    const result = await prepareSingleTechniqueResults(source, ['yearsystem129']);
    expect(result.self.yearsystem129?.status, result.self.yearsystem129?.content).toBe('ready');
    expect(result.self.yearsystem129?.content).toContain('[129年系统表格]');
  }, 120000);
});
