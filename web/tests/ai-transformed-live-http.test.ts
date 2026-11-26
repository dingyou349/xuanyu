import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { historicalWesternGateway, v315DerivedSnapshotExpected } from './support/westernSnapshotReference';

const base = historicalWesternGateway;
const cases: any[] = JSON.parse(gunzipSync(readFileSync('tests/fixtures/ai-transformed-mount-v314-oracle.json.gz')).toString('utf8')).cases;
let prepareSingleTechniqueResults: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;

describe.runIf(Boolean(base))('3.14 调波盘与龙盘实际网页网关挂载', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = base;
    ({ prepareSingleTechniqueResults } = await import('../src/ai/pairComputation'));
  });
  afterEach(() => localStorage.clear());
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });

  it.each(cases)('$id 从所选命盘经真实网关重算并与参考全文一致', async item => {
    const source = { id: `synthetic-${item.id}`, params: { ...item.params } };
    const result = await prepareSingleTechniqueResults(source, [item.method]);
    expect(result.self[item.method]?.status, result.self[item.method]?.content).toBe('ready');
    expect(result.self[item.method]?.content, `${item.id} 正文与参考不同`).toBe(v315DerivedSnapshotExpected(item.expected));
  }, 60_000);
});
