import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';

const oracle: any = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(),
  'tests/fixtures/ai-prenatal-live-v3132-oracle.json.gz'))).toString('utf8'));
type PrenatalCase = { source:any; expected:string; event:{response:any}; derived:{response:any} };
const cases:PrenatalCase[] = oracle.cases;
const originalTimezone = process.env.TZ;
beforeEach(() => {
  process.env.TZ = 'Asia/Shanghai';
  vi.useFakeTimers();
  vi.setSystemTime(new Date(oracle.frozenNow));
  localStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  if (originalTimezone === undefined) delete process.env.TZ; else process.env.TZ = originalTimezone;
});

describe('产前朔望真实计算与参考正文', () => {
  it.runIf(process.env.HOROSA_VERIFY_LIVE_PRENATAL === '1').each(cases)(
    '$name：自动挂载经过本命、朔望与派生盘三个真实请求', async ({ source, expected, event, derived }) => {
      const actualFetch = globalThis.fetch.bind(globalThis);
      const requests: Array<{url:string,body:any}> = [];
      const responses: any[] = [];
      vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
        const url = String(input);
        if (!url.startsWith('/api/v1/')) throw Error(`Unexpected request: ${url}`);
        requests.push({url,body:JSON.parse(String(init?.body || '{}'))});
        const response = await actualFetch(`http://127.0.0.1:8090${url}`, init);
        responses.push(await response.clone().json());
        return response;
      });
      const result = await prepareSingleTechniqueResults(source, ['prenatalsyzygy']);
      expect(result.self.prenatalsyzygy?.status, result.self.prenatalsyzygy?.content).toBe('ready');
      expect(requests.map(x => x.url)).toEqual(['/api/v1/pc/operations', '/api/v1/predict/native', '/api/v1/pc/operations']);
      expect(requests[1].body).toMatchObject({endpoint:'astro_predictive_native',method:'prenatal_syzygy'});
      expect(responses[1].Result).toEqual(event.response);
      const positions = (chart: any) => chart.chart.objects.map((object: any) => ({id:object.id,lon:object.lon,sign:object.sign,signlon:object.signlon}));
      expect(positions(responses[2].response.Result)).toEqual(positions(derived.response));
      expect(result.self.prenatalsyzygy?.content).toBe(expected);
    }, 30000,
  );
});
