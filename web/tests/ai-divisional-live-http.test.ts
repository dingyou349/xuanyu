import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';

const base = process.env.HOROSA_MOUNT_TEST_URL;
const cases: any[] = JSON.parse(gunzipSync(readFileSync('tests/fixtures/ai-divisional-mount-v314-oracle.json.gz')).toString('utf8')).cases;
let prepareSingleTechniqueResults: typeof import('../src/ai/pairComputation').prepareSingleTechniqueResults;

describe.runIf(Boolean(base))('3.14 分盘实际网页网关挂载', () => {
  beforeAll(async () => {
    window.HOROSA_API_BASE_URL = base;
    ({ prepareSingleTechniqueResults } = await import('../src/ai/pairComputation'));
  });
  afterEach(() => localStorage.clear());
  afterAll(() => { delete window.HOROSA_API_BASE_URL; });

  it.each(cases.map(row => row.id))(
    '%s 从所选命盘经真实网关重算并与参考全文一致', async id => {
      const item = cases.find(row => row.id === id);
      const key = item.method === 'chart13' ? 'hellenastro' : 'dwadasamsa';
      const source = { id: `synthetic-${id}`, params: { ...item.params } };
      const result = await prepareSingleTechniqueResults(source, [key]);
      expect(result.self[key]?.status, result.self[key]?.content).toBe('ready');
      expect(result.self[key]?.content).toBe(item.expected);
    }, 60_000,
  );
});
