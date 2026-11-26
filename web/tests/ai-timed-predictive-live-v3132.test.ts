import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import * as api from '../src/api';
import * as native from '../src/direction/astroPredictiveNativeRpc';

const oracle:any = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(),'tests/fixtures/ai-timed-predictive-live-v3132-oracle.json.gz'))).toString('utf8'));
const keys = ['profection','solarreturn','lunarreturn','givenyear'] as const;
const originalTimezone = process.env.TZ;
beforeEach(() => { process.env.TZ='Asia/Shanghai'; vi.useFakeTimers(); vi.setSystemTime(new Date(oracle.frozenNow)); localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); if (originalTimezone === undefined) delete process.env.TZ; else process.env.TZ=originalTimezone; });

function source(key:typeof keys[number]) {
  return { id:`live-timed-${key}`,kind:'astrology',params:{
    date:'1990-05-18',time:'16:30:00',zone:'+08:00',latitude:39.9,longitude:116.4,gender:'male',hsys:1,zodiacal:0,
  },settings:{ [key]:{ datetime:oracle.opts.datetime,asporb:oracle.opts.asporb,nodeRetrograde:oracle.opts.nodeRetrograde,
    ...(key === 'profection' ? { profGrain:oracle.opts.profGrain,profStart:oracle.opts.profStart } : {}) } } };
}

function verifyRequest(key:typeof keys[number], payload:any, plain = false) {
  const ref = (plain ? oracle.capturedPlain : oracle.captured)[key].params;
  const isReturn = key === 'solarreturn' || key === 'lunarreturn';
  expect(payload.method).toBe(isReturn ? 'solar_lunar_return' : key === 'givenyear' ? 'transits' : 'profection');
  // Return coordinates are strings so native code preserves their precision;
  // they describe the same point as the reference's decimal or DMS fields.
  expect(payload.params).toMatchObject({ date:ref.date.replaceAll('-','/'),time:ref.time,zone:ref.zone,
    lat:isReturn ? '39.9' : 39.9,lon:isReturn ? '116.4' : 116.4,
    datetime:ref.datetime,dirZone:ref.dirZone,asporb:ref.asporb,nodeRetrograde:ref.nodeRetrograde });
  if (isReturn) expect(payload.params).toMatchObject({ targetDate:'2026-11-10',targetTime:'12:00:00',
    returnType:key === 'solarreturn' ? 'solar' : 'lunar',returnZone:ref.dirZone,returnLat:'39.9',returnLon:'116.4' });
  if (key === 'givenyear') expect(payload.params).toMatchObject({ dirLat:ref.dirLat,dirLon:ref.dirLon });
  if (key === 'profection') {
    expect(payload.params).not.toHaveProperty('profGrain');
    expect(payload.params).not.toHaveProperty('profStart');
  }
}

describe('同一真实服务案例的小限、返照和流年自动挂载', () => {
  it.each(keys)('%s：记录的本地真实盘和回包生成参考端完整正文', async key => {
    const calculate = vi.fn(async (kind:string,params:any) => ({ kind,params,result:oracle.localNatal }));
    const invoke = vi.spyOn(native,'invokeAstroPredictiveNative').mockResolvedValue(oracle.captured[key].local);
    const result = await prepareSingleTechniqueResults(source(key),[key],{ calculate });
    expect(result.self[key]?.status,result.self[key]?.content).toBe('ready');
    expect(result.self[key]?.content).toBe(oracle.expected[key]);
    expect(invoke).toHaveBeenCalledTimes(1);
    verifyRequest(key,invoke.mock.calls[0][1]);
  });

  it.runIf(process.env.HOROSA_VERIFY_LIVE_TIMED === '1').each(keys)(
    '%s：实际挂载请求到本地服务，实算结果和正文与参考端一致', async key => {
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
      const result = await prepareSingleTechniqueResults(source(key),[key]);
      expect(result.self[key]?.status,result.self[key]?.content).toBe('ready');
      expect(calculate).toHaveBeenCalledTimes(1);
      expect(invoke).toHaveBeenCalledTimes(1);
      verifyRequest(key,invoke.mock.calls[0][1],true);
      // Native chart input uses zodiacal: 0 for tropical. The reference's
      // natal echo uses 'Tropical'; the returned dirParams preserves that
      // spelling. Compare the entire remaining result after making the
      // equivalent representation explicit, then compare the complete text.
      const comparable = structuredClone(actual);
      if (key !== 'profection') {
        expect(comparable.dirParams.zodiacal).toBe(0);
        expect(oracle.capturedPlain[key].reference.dirParams.zodiacal).toBe('Tropical');
        comparable.dirParams.zodiacal = 'Tropical';
      }
      if (key === 'solarreturn' || key === 'lunarreturn') {
        // Both endpoints echo the precision-preserving location strings.
        for (const field of ['dirParams','dirChart'] as const) {
          const actualLocation = field === 'dirParams' ? comparable.dirParams : comparable.dirChart.params;
          const referenceLocation = field === 'dirParams' ? oracle.capturedPlain[key].reference.dirParams : oracle.capturedPlain[key].reference.dirChart.params;
          expect([actualLocation.lat,actualLocation.lon]).toEqual(['39.9','116.4']);
          expect([referenceLocation.lat,referenceLocation.lon]).toEqual(['39.9','116.4']);
        }
      }
      expect(comparable).toEqual(oracle.capturedPlain[key].reference);
      expect(result.self[key]?.content).toBe(oracle.expectedPlain[key]);
    },30000,
  );
});
