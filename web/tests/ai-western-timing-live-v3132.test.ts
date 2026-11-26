import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import * as api from '../src/api';
import * as native from '../src/direction/astroPredictiveNativeRpc';

const oracle:any = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(),'tests/fixtures/ai-western-timing-live-v3132-oracle.json.gz'))).toString('utf8'));
const originalTimezone = process.env.TZ;
beforeEach(() => { process.env.TZ='Asia/Shanghai'; vi.useFakeTimers(); vi.setSystemTime(new Date(oracle.frozenNow)); localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); if (originalTimezone === undefined) delete process.env.TZ; else process.env.TZ=originalTimezone; });

describe('同一真实服务案例的西方推运自动挂载', () => {
  it.each(['prog','vedicprog','solararc','planetaryarc'] as const)(
    '%s：本地真实盘、真实推运回包与参考端完整正文一致', async key => {
      const { opts, captured, localNatal } = oracle;
      const chart = { id:'live-western-timing-case',kind:'astrology',params:{
        date:'1990-05-18',time:'16:30:00',zone:'+08:00',latitude:39.9,longitude:116.4,gender:'male',hsys:1,zodiacal:0,
      },settings:{ [key]: key === 'prog' || key === 'vedicprog'
        ? { targetDate:opts.targetDate,targetTime:opts.targetTime,minorVariant:opts.minorVariant }
        : key === 'solararc' ? { datetime:opts.datetime,asporb:opts.asporb,nodeRetrograde:opts.nodeRetrograde }
          : { targetDatetime:opts.datetime,asporb:opts.asporb,nodeRetrograde:opts.nodeRetrograde,arcSource:opts.arcSource } } };
      const calculate = vi.fn(async (kind:string, params:any) => ({ kind,params,result:localNatal }));
      const invoke = vi.spyOn(native,'invokeAstroPredictiveNative').mockResolvedValue(captured[key].local);
      const result = await prepareSingleTechniqueResults(chart,[key],{ calculate });
      expect(result.self[key]?.status,result.self[key]?.content).toBe('ready');
      expect(result.self[key]?.content).toBe(oracle.expected[key]);
      const request = invoke.mock.calls[0]?.[1];
      expect(request?.method).toBe(key === 'prog' || key === 'vedicprog' ? 'progressions' : key === 'solararc' ? 'solar_arc' : 'planetary_arc');
      expect(request?.params).toMatchObject(key === 'prog' || key === 'vedicprog'
        ? { targetDate:opts.targetDate,targetTime:opts.targetTime,minorVariant:opts.minorVariant,zodiacal:key === 'vedicprog' ? 1 : 0 }
        : { datetime:opts.datetime,asporb:opts.asporb,nodeRetrograde:opts.nodeRetrograde,
          ...(key === 'planetaryarc' ? { arcSource:opts.arcSource } : {}) });
      expect(invoke).toHaveBeenCalledTimes(1);
    },
  );

  it.runIf(process.env.HOROSA_VERIFY_LIVE_WESTERN === '1').each(['prog','vedicprog','solararc','planetaryarc'] as const)(
    '%s：实际挂载请求到 8090 服务，全文与参考端一致', async key => {
      const { opts } = oracle;
      const chart = { id:'live-western-service-case',kind:'astrology',params:{
        date:'1990-05-18',time:'16:30:00',zone:'+08:00',latitude:39.9,longitude:116.4,gender:'male',hsys:1,zodiacal:0,
      },settings:{ [key]:key === 'prog' || key === 'vedicprog'
        ? { targetDate:opts.targetDate,targetTime:opts.targetTime,minorVariant:opts.minorVariant }
        : key === 'solararc' ? { datetime:opts.datetime,asporb:opts.asporb,nodeRetrograde:opts.nodeRetrograde }
          : { targetDatetime:opts.datetime,asporb:opts.asporb,nodeRetrograde:opts.nodeRetrograde,arcSource:opts.arcSource } } };
      const post = async (endpoint:string,body:unknown) => {
        const response = await fetch(`http://127.0.0.1:8090${endpoint}`, {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
        expect(response.status).toBe(200);
        return response.json();
      };
      const calculate = vi.spyOn(api,'pcOperation').mockImplementation(async request => {
        expect(request).toMatchObject({version:1,operation:'astro.chart',params:{date:'1990/05/18',time:'16:30:00',
          zone:'+08:00',lat:'39.9',lon:'116.4',hsys:1,zodiacal:0}});
        const data = await post('/api/v1/pc/operations',request);
        expect(data.response?.ResultCode).toBe(0);
        return data;
      });
      let actual:any;
      const invoke = vi.spyOn(native,'invokeAstroPredictiveNative').mockImplementation(async (_endpoint,payload) => {
        const data = await post('/api/v1/predict/native',{endpoint:'astro_predictive_native',method:payload.method,params:payload.params});
        expect(data.ResultCode).toBe(0);
        actual=data.Result;
        return actual;
      });
      const result = await prepareSingleTechniqueResults(chart,[key]);
      expect(result.self[key]?.status,result.self[key]?.content).toBe('ready');
      expect(calculate).toHaveBeenCalledTimes(1);
      expect(invoke).toHaveBeenCalledTimes(1);
      expect(actual).toEqual(oracle.capturedPlain[key].reference);
      expect(result.self[key]?.content).toBe(oracle.expectedPlain[key]);
    }, 30000,
  );
});
