import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import { buildSingleTechniqueContext } from '../src/ai/pairContext';
import * as api from '../src/api';
import * as native from '../src/direction/astroPredictiveNativeRpc';
import * as bridge from '../src/platform/tauriBridge';
import { setClassicalChartGlobal } from '../src/renderers/astroClassical/classicalChartGlobals.js';
import { v315EphemerisExpected } from './support/westernSnapshotReference';

const oracle:any = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(),'tests/fixtures/ai-natal-timelords-live-v3132-oracle.json.gz'))).toString('utf8'));
const keys = ['firdaria','planetaryages','ephemeris','returntimeline'] as const;
const originalTimezone = process.env.TZ;
beforeEach(() => {
  process.env.TZ='Asia/Shanghai'; vi.useFakeTimers(); vi.setSystemTime(new Date(oracle.frozenNow));
  localStorage.clear(); setClassicalChartGlobal('eclipseTimeMode','max');
});
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); if (originalTimezone === undefined) delete process.env.TZ; else process.env.TZ=originalTimezone; });
const source = { id:'live-natal-timelords',kind:'astrology',params:{
  date:'1990-05-18',time:'16:30:00',zone:'+08:00',latitude:39.9,longitude:116.4,gender:'male',hsys:1,zodiacal:0,
} };

const expectedContent = (key: typeof keys[number], base: string) => key === 'ephemeris' ? v315EphemerisExpected(base) : base;

function verifyRequest(key:'ephemeris'|'returntimeline',params:any) {
  const ref = oracle.capturedPlain[key].params;
  // Normalize only wire representations and omitted AD/default flags. All
  // calculation inputs and forecast ranges still have to match the reference.
  expect(params).toMatchObject({date:ref.date.replaceAll('-','/'),time:ref.time,zone:ref.zone,
    lat:Number(ref.lat),lon:Number(ref.lon),hsys:ref.hsys,zodiacal:0});
  expect(Number(params.ad ?? 1)).toBe(ref.ad);
  expect(params.siderealAyanamsa ?? '').toBe(ref.siderealAyanamsa);
  expect(Boolean(params.tradition ?? false)).toBe(ref.tradition);
  expect(Boolean(params.predictive ?? false)).toBe(ref.predictive);
  if (key==='ephemeris') expect(params).toMatchObject({startDate:ref.startDate,endDate:ref.endDate,includeTransits:ref.includeTransits});
  else expect(params).toMatchObject({startYear:ref.startYear,count:ref.count});
}

describe('同一真实服务案例的法达、行星年龄、星历和回归轴', () => {
  it.each(keys)('%s：本地真实盘及回包生成参考端完整正文', async key => {
    const calculate=vi.fn(async (kind:string,params:any)=>({kind,params,result:oracle.localNatal}));
    const invoke=vi.spyOn(native,'invokeAstroPredictiveNative').mockResolvedValue(oracle.captured.returntimeline.local);
    const universal=vi.spyOn(bridge,'invokeUniversalBackendRpc').mockResolvedValue({ResultCode:0,Result:oracle.captured.ephemeris.local});
    const result=await prepareSingleTechniqueResults(source,[key],{calculate});
    expect(result.self[key]?.status,result.self[key]?.content).toBe('ready');
    expect(result.self[key]?.content).toBe(expectedContent(key, oracle.expected[key]));
    expect(calculate).toHaveBeenCalledTimes(1);
    if(key==='ephemeris') {
      expect(universal).toHaveBeenCalledTimes(1);
      expect(universal.mock.calls[0][0]).toBe('astroextra/ephemeris');
      verifyRequest(key,universal.mock.calls[0][1]);
    } else if (key==='returntimeline') {
      expect(invoke).toHaveBeenCalledTimes(1);
      expect(invoke.mock.calls[0][1].method).toBe('returns');
      verifyRequest(key,invoke.mock.calls[0][1].params);
    } else { expect(invoke).not.toHaveBeenCalled(); expect(universal).not.toHaveBeenCalled(); }
  });

  it.each(keys)('%s：另一生辰的本命回包不能进入本盘 AI 上下文', async key => {
    const wrongNatal=structuredClone(oracle.plainNatal);
    wrongNatal.params.birth='1991-05-18 16:30:00';
    const calculate=vi.fn(async(kind:string,params:any)=>({kind,params,result:wrongNatal}));
    const invoke=vi.spyOn(native,'invokeAstroPredictiveNative');
    const universal=vi.spyOn(bridge,'invokeUniversalBackendRpc');
    const result=await prepareSingleTechniqueResults(source,[key],{calculate});
    expect(result.self[key]?.status).toBe('missing');
    expect(result.self[key]?.content).toContain('本命盘来源时间、时区或地点与当前命盘不一致');
    expect(invoke).not.toHaveBeenCalled();
    expect(universal).not.toHaveBeenCalled();
  });

  it.runIf(process.env.HOROSA_VERIFY_LIVE_TIMELORDS === '1').each(keys)(
    '%s：自动挂载使用真实本地服务，全文与参考 builder 一致', async key => {
      const post=async(endpoint:string,body:unknown)=>{
        const response=await fetch(`http://127.0.0.1:8090${endpoint}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
        expect(response.status).toBe(200);
        return response.json();
      };
      let natal:any,actual:any;
      const calculate=vi.spyOn(api,'pcOperation').mockImplementation(async request=>{
        expect(request).toMatchObject({version:1,operation:'astro.chart',params:{date:'1990/05/18',time:'16:30:00',
          zone:'+08:00',lat:'39.9',lon:'116.4',hsys:1,zodiacal:0}});
        const data=await post('/api/v1/pc/operations',request);
        expect(data.response?.ResultCode).toBe(0);
        natal=data.response.Result;
        return data;
      });
      const universal=vi.spyOn(bridge,'invokeUniversalBackendRpc').mockImplementation(async(endpoint,params)=>{
        const data=await post('/api/v1/predict/native',{endpoint,params});
        expect(data.ResultCode).toBe(0);
        actual=data.Result;
        return data;
      });
      const invoke=vi.spyOn(native,'invokeAstroPredictiveNative').mockImplementation(async(_endpoint,payload)=>{
        const data=await post('/api/v1/predict/native',{endpoint:'astro_predictive_native',method:payload.method,params:payload.params});
        expect(data.ResultCode).toBe(0);
        actual=data.Result;
        return actual;
      });
      const result=await prepareSingleTechniqueResults(source,[key]);
      expect(result.self[key]?.status,result.self[key]?.content).toBe('ready');
      expect(calculate).toHaveBeenCalledTimes(1);
      expect(natal.chart.objects).toEqual(oracle.plainNatal.chart.objects);
      expect(natal.chart.houses).toEqual(oracle.plainNatal.chart.houses);
      if(key==='firdaria') expect(natal.predictives.firdaria).toEqual(oracle.plainNatal.predictives.firdaria);
      if(key==='ephemeris') {
        expect(universal).toHaveBeenCalledTimes(1);verifyRequest(key,universal.mock.calls[0][1]);
        expect(actual).toEqual(oracle.capturedPlain[key].reference);
      }
      if(key==='returntimeline') {
        expect(invoke).toHaveBeenCalledTimes(1);verifyRequest(key,invoke.mock.calls[0][1].params);
        expect(actual).toEqual(oracle.capturedPlain[key].reference);
      }
      // The reference preserves the spelling of the input coordinates too.
      // Its DMS and decimal scenarios differ only on this source-label line.
      expect(oracle.expectedPlain[key]).toBe(oracle.expected[key].replace('经纬度：116e24 39n54','经纬度：116.4 39.9'));
      expect(result.self[key]?.content).toBe(expectedContent(key, oracle.expectedPlain[key]));
    },30000,
  );

  it.runIf(process.env.HOROSA_VERIFY_LIVE_TIMELORDS === '1')('四法同时挂载共用本命请求，各自完整正文进入 AI 上下文', async () => {
    const post=async(endpoint:string,body:unknown)=>{
      const response=await fetch(`http://127.0.0.1:8090${endpoint}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      expect(response.status).toBe(200);
      return response.json();
    };
    const calculate=vi.spyOn(api,'pcOperation').mockImplementation(async request=>post('/api/v1/pc/operations',request));
    const universal=vi.spyOn(bridge,'invokeUniversalBackendRpc').mockImplementation(async(endpoint,params)=>{
      const data=await post('/api/v1/predict/native',{endpoint,params});
      expect(data.ResultCode).toBe(0);
      expect(data.Result).toEqual(oracle.capturedPlain.ephemeris.reference);
      return data;
    });
    const invoke=vi.spyOn(native,'invokeAstroPredictiveNative').mockImplementation(async(_endpoint,payload)=>{
      const data=await post('/api/v1/predict/native',{endpoint:'astro_predictive_native',method:payload.method,params:payload.params});
      expect(data.ResultCode).toBe(0);
      expect(data.Result).toEqual(oracle.capturedPlain.returntimeline.reference);
      return data.Result;
    });
    const mounted=await prepareSingleTechniqueResults(source,[...keys]);
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(universal).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledTimes(1);
    const context=buildSingleTechniqueContext(source,[...keys],{computed:mounted,snapshots:[]});
    for(const key of keys) {
      expect(mounted.self[key]?.status,mounted.self[key]?.content).toBe('ready');
      const content = expectedContent(key, oracle.expectedPlain[key]);
      expect(mounted.self[key]?.content).toBe(content);
      expect(context.layers.find(layer=>layer.key===key)).toMatchObject({status:'ready',content});
    }
  },30000);
});
