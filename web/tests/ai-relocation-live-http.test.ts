import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { withRelocationReferenceClock } from './support/relocationV314';
import { historicalWesternGateway, v315DerivedSnapshotExpected } from './support/westernSnapshotReference';

const base = historicalWesternGateway;
const cases: any[] = JSON.parse(gunzipSync(readFileSync('tests/fixtures/ai-relocation-mount-v314-oracle.json.gz')).toString('utf8')).cases;
let prepareSingleTechniqueResults: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;

describe.runIf(Boolean(base))('3.14 重置盘实际网页网关完整挂载', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = base;
    ({ prepareSingleTechniqueResults } = await import('../src/ai/pairComputation'));
  }, 60_000);
  afterEach(() => { localStorage.clear(); vi.restoreAllMocks(); });
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });

  it.each(['london', 'sydney', 'zero'])('%s 从所选命盘和目标地点重算并与参考全文一致', async id => {
    const item = cases.find(row => row.id === id);
    const source = { id: `synthetic-${id}`, params: { ...item.params }, settings: { relocation: { ...item.target } } };
    const actualFetch = globalThis.fetch.bind(globalThis);
    vi.spyOn(globalThis, 'fetch').mockImplementation((url, init) => actualFetch(url, withRelocationReferenceClock(url, init)));
    const result = await prepareSingleTechniqueResults(source, ['relocation']);
    expect(result.self.relocation?.status, result.self.relocation?.content).toBe('ready');
    expect(result.self.relocation?.partial).not.toBe(true);
    const content = result.self.relocation?.content || '';
    expect(content).toBe(v315DerivedSnapshotExpected(item.expected));
  }, 60_000);
});
