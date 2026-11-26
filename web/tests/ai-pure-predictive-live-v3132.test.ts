import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import * as api from '../src/api';

const oracle: any = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(),
  'tests/fixtures/ai-pure-predictive-live-v3132-oracle.json.gz'))).toString('utf8'));
type PredictiveCase = { key:string; opts:any; expected:string };
const cases:PredictiveCase[] = oracle.cases;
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

describe('五种本命星运与同例参考端真实盘', () => {
  it.each(cases)('$key：本机实算盘回放的挂载全文与参考端一致', async ({ key, opts, expected }) => {
    const source = { ...oracle.source, settings: { [key]: opts } };
    const calculate = vi.fn(async (kind: string, params: unknown) => ({ kind, params, result: oracle.localNatal }));
    const result = await prepareSingleTechniqueResults(source, [key], { calculate });
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(result.self[key]?.status, result.self[key]?.content).toBe('ready');
    expect(result.self[key]?.content).toBe(expected);
  });

  it.runIf(process.env.HOROSA_VERIFY_LIVE_PURE === '1').each(cases)(
    '$key：实际自动挂载请求经本机服务重算，全文与参考端一致', async ({ key, opts, expected }) => {
      const source = { ...oracle.source, settings: { [key]: opts } };
      const calculate = vi.spyOn(api, 'pcOperation').mockImplementation(async request => {
        expect(request).toMatchObject({ version:1,operation:'astro.chart',params:{
          date:oracle.birth.date,time:oracle.birth.time,zone:oracle.birth.zone,lat:oracle.birth.lat,lon:oracle.birth.lon,
          hsys:oracle.birth.hsys,zodiacal:oracle.birth.zodiacal,
        } });
        const response = await fetch('http://127.0.0.1:8090/api/v1/pc/operations', {
          method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),
        });
        expect(response.status).toBe(200);
        const data = await response.json();
        expect(data.response?.ResultCode).toBe(0);
        return data;
      });
      const result = await prepareSingleTechniqueResults(source, [key]);
      expect(calculate).toHaveBeenCalledTimes(1);
      expect(result.self[key]?.status, result.self[key]?.content).toBe('ready');
      expect(result.self[key]?.content).toBe(expected);
    }, 30000,
  );

  it.runIf(process.env.HOROSA_VERIFY_LIVE_PURE === '1')('五项同时挂载时共享本命请求，各项正文仍一致', async () => {
    const calculate = vi.spyOn(api, 'pcOperation').mockImplementation(async request => {
      const response = await fetch('http://127.0.0.1:8090/api/v1/pc/operations', {
        method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(request),
      });
      expect(response.status).toBe(200);
      const data = await response.json();
      expect(data.response?.ResultCode).toBe(0);
      return data;
    });
    const keys = oracle.cases.map((item: {key:string}) => item.key);
    const result = await prepareSingleTechniqueResults(oracle.source, keys);
    expect(calculate).toHaveBeenCalledTimes(1);
    for (const { key, expected } of oracle.cases) {
      expect(result.self[key]?.status, result.self[key]?.content).toBe('ready');
      expect(result.self[key]?.content).toBe(expected);
    }
  }, 30000);
});
