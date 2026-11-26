import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import {prepareSingleTechniqueResults} from '../src/ai/pairComputation';
import * as api from '../src/api';
import * as native from '../src/direction/astroPredictiveNativeRpc';

const readOracle=(name:string):any=>JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(),`tests/fixtures/${name}`))).toString('utf8'));
const oracle=readOracle('ai-primary-live-v3132-oracle.json.gz');
const extended=readOracle('ai-primary-live-v3132-extended-oracle.json.gz');
const cases=[...oracle.cases,...extended.cases];
const originalTimezone=process.env.TZ;
beforeEach(()=>{process.env.TZ='Asia/Shanghai';vi.useFakeTimers();vi.setSystemTime(new Date(oracle.frozenNow));localStorage.clear();sessionStorage.clear();});
afterEach(()=>{vi.restoreAllMocks();vi.useRealTimers();if(originalTimezone===undefined)delete process.env.TZ;else process.env.TZ=originalTimezone;});

function source(item:any){
  return {id:`synthetic-primary-${item.id}`,kind:'astrology',params:{date:'1990-05-18',time:'16:30:00',zone:'+08:00',
    latitude:39.9,longitude:116.4,gender:'male',hsys:1,zodiacal:0},settings:{[item.key]:item.settings}};
}

function verifyRequest(item:any,payload:any){
  expect(payload.method).toBe(item.key==='primarydirect'?'primary_direction':'primary_directed_chart');
  expect(payload.params).toMatchObject({date:'1990/05/18',time:'16:30:00',zone:'+08:00',lat:39.9,lon:116.4,
    pdMethod:item.settings.pdMethod,pdProjection:item.settings.pdProjection,pdFrame:item.settings.pdFrame,pdTimeKey:item.settings.pdTimeKey});
  if(item.key==='primarydirect') expect(payload.params).toMatchObject({pdYears:30,pdtype:item.settings.pdtype});
  else expect(payload.params).toMatchObject({datetime:'2026-11-10 12:00:00',direction:item.settings.direction});
  for(const key of ['pdFramework','pdTimeKeyCustom','pdDirect','pdConverse','pdYearDays','pdSolarArcRegressive','termsVariant'])
    if(item.settings[key]!==undefined) expect(payload.params[key],`${item.id} ${key}`).toBe(item.settings[key]);
}

function compareCalculation(expected:any,actual:any,path='result'):void{
  if(typeof expected==='number' && typeof actual==='number'){
    expect(Number.isFinite(actual),path).toBe(true);
    expect(Math.abs(expected-actual),path).toBeLessThan(1e-8);
  }else if(Array.isArray(expected)){
    expect(Array.isArray(actual),path).toBe(true);
    expect(actual.length,path).toBe(expected.length);
    expected.forEach((value,index)=>compareCalculation(value,actual[index],`${path}/${index}`));
  }else if(expected && typeof expected==='object'){
    expect(actual && typeof actual==='object' && !Array.isArray(actual),path).toBe(true);
    expect(Object.keys(actual).sort(),path).toEqual(Object.keys(expected).sort());
    Object.keys(expected).forEach(key=>compareCalculation(expected[key],actual[key],`${path}/${key}`));
  }else expect(actual,path).toBe(expected);
}

describe('同一合成命盘的主限法自动挂载与参考正文',()=>{
  it.each(cases)('$id：已录制真实本命和原生回包生成完整参考正文',async item=>{
    const calculate=vi.fn(async (kind:string,params:any)=>({kind,params,result:oracle.localNatal}));
    const invoke=vi.spyOn(native,'invokeAstroPredictiveNative').mockResolvedValue(item.local);
    const result=await prepareSingleTechniqueResults(source(item),[item.key],{calculate});
    expect(result.self[item.key]?.status,result.self[item.key]?.content).toBe('ready');
    expect(result.self[item.key]?.content).toBe(item.expected);
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledTimes(1);
    verifyRequest(item,invoke.mock.calls[0][1]);
  });

  it.runIf(process.env.HOROSA_VERIFY_LIVE_PRIMARY==='1').each(cases)(
    '$id：AI 挂载调用真实服务，完整回包和正文与参考一致',async item=>{
      const post=async(endpoint:string,body:unknown)=>{
        const response=await fetch(`http://127.0.0.1:8090${endpoint}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
        expect(response.status).toBe(200);
        return response.json();
      };
      const calculate=vi.spyOn(api,'pcOperation').mockImplementation(async request=>{
        expect(request).toMatchObject({version:1,operation:'astro.chart',params:{date:'1990/05/18',time:'16:30:00',zone:'+08:00',lat:'39.9',lon:'116.4'}});
        const data=await post('/api/v1/pc/operations',request);
        expect(data.response?.ResultCode).toBe(0);
        return data;
      });
      let actual:any;
      const invoke=vi.spyOn(native,'invokeAstroPredictiveNative').mockImplementation(async(_endpoint,payload)=>{
        verifyRequest(item,payload);
        const data=await post('/api/v1/predict/native',{endpoint:'astro_predictive_native',method:payload.method,params:payload.params});
        expect(data.ResultCode).toBe(0);
        actual=data.Result;
        return actual;
      });
      const result=await prepareSingleTechniqueResults(source(item),[item.key]);
      expect(result.self[item.key]?.status,result.self[item.key]?.content).toBe('ready');
      expect(calculate).toHaveBeenCalledTimes(1);
      expect(invoke).toHaveBeenCalledTimes(1);
      compareCalculation(item.reference,actual);
      expect(result.self[item.key]?.content).toBe(item.expected);
    },120_000,
  );
});
