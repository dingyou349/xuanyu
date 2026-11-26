import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { resolve } from 'node:path';
import { prepareSingleDirectedFigureResults, prepareSingleTechniqueResults } from '../src/ai/pairComputation';
import * as native from '../src/direction/astroPredictiveNativeRpc';
import * as api from '../src/api';

const oracle:any=JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(),
  'tests/fixtures/ai-directed-figures-live-v3132-oracle.json.gz'))).toString('utf8'));
type FigureCase={key:string;opts:Record<string,number>;local:any;reference:any;expected:string};
const cases:FigureCase[]=oracle.cases;
const previousTz=process.env.TZ;
beforeEach(()=>{process.env.TZ='Asia/Shanghai';vi.useFakeTimers();vi.setSystemTime(new Date(oracle.frozenNow));localStorage.clear();});
afterEach(()=>{vi.useRealTimers();vi.restoreAllMocks();if(previousTz===undefined)delete process.env.TZ;else process.env.TZ=previousTz;});

function input(item:any){
  const o=item.opts;
  const settings={targetDate:'2010-06-01',targetTime:'12:00:00',
    ...(item.key==='michon'?{orb:o.orb,swap:o.mzSwap,equal:o.mzEqual}:o)};
  return {...oracle.source,result:oracle.localNatal,settings:{[item.key]:settings}};
}

function checkRequest(item:any, payload:any){
  expect(payload.method).toBe(item.key);
  expect(payload.params).toMatchObject({date:'1990/01/01',time:'02:11:00',zone:'-05:00',lat:40+43/60,
    lon:-73.75,hsys:1,zodiacal:0,targetDate:'2010/06/01',targetTime:'12:00:00',withChart:0,...item.opts});
}

describe('四种推运图：相同合成资料的参考端与真实自动挂载全文',()=>{
  it.each(cases)('$key $opts：实际原生回包生成参考端全文',async item=>{
    const invoke=vi.spyOn(native,'invokeAstroPredictiveNative').mockResolvedValue(item.local);
    const source=input(item);
    const direct=await prepareSingleDirectedFigureResults(source,[item.key]);
    expect(direct[item.key]?.status,direct[item.key]?.content).toBe('ready');
    expect(direct[item.key]?.content).toBe(item.expected);
    checkRequest(item,invoke.mock.calls[0][1]);
    const pair=await prepareSingleTechniqueResults(source,[item.key]);
    expect(pair.self[item.key]?.status,pair.self[item.key]?.content).toBe('ready');
    expect(pair.self[item.key]?.content).toBe(item.expected);
    checkRequest(item,invoke.mock.calls[1][1]);
  });

  it('无本命结果的存档先实算本命盘，再输出包含盘型、真太阳时与当前年龄的完整正文',async()=>{
    const item=oracle.cases[0];
    vi.spyOn(native,'invokeAstroPredictiveNative').mockResolvedValue(item.local);
    const calculate=vi.spyOn(api,'pcOperation').mockResolvedValue({response:{ResultCode:0,Result:oracle.localNatal}} as any);
    const source=input(item);delete source.result;
    const result=await prepareSingleDirectedFigureResults(source,[item.key]);
    expect(calculate).toHaveBeenCalledTimes(1);
    expect(result[item.key]?.status,result[item.key]?.content).toBe('ready');
    expect(result[item.key]?.content).toBe(item.expected);
  });

  it.runIf(process.env.HOROSA_VERIFY_LIVE_DIRECTED==='1').each(cases)(
    '$key $opts：挂载实际请求本地服务，结果与参考端全文一致',async item=>{
      const invoke=vi.spyOn(native,'invokeAstroPredictiveNative').mockImplementation(async (_endpoint,payload)=>{
        checkRequest(item,payload);
        const response=await fetch('http://127.0.0.1:8090/api/v1/predict/native',{
          method:'POST',headers:{'content-type':'application/json'},
          body:JSON.stringify({endpoint:'astro_predictive_native',method:payload.method,params:payload.params}),
        });
        expect(response.status).toBe(200);
        const data=await response.json();
        expect(data.ResultCode).toBe(0);
        expect(data.Result).toEqual(item.reference);
        return data.Result;
      });
      const result=await prepareSingleDirectedFigureResults(input(item),[item.key]);
      expect(invoke).toHaveBeenCalledTimes(1);
      expect(result[item.key]?.status,result[item.key]?.content).toBe('ready');
      expect(result[item.key]?.content).toBe(item.expected);
    },30000,
  );

  it.runIf(process.env.HOROSA_VERIFY_LIVE_DIRECTED==='1')('纯存档由本机实算本命盘和推运，输出参考全文',async()=>{
    const item=oracle.cases[0], source=input(item);
    delete source.result;
    const post=async (endpoint:string,body:unknown)=>{
      const response=await fetch(`http://127.0.0.1:8090${endpoint}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      expect(response.status).toBe(200);
      return response.json();
    };
    const natal=vi.spyOn(api,'pcOperation').mockImplementation(async request=>post('/api/v1/pc/operations',request));
    const invoke=vi.spyOn(native,'invokeAstroPredictiveNative').mockImplementation(async (_endpoint,payload)=>{
      checkRequest(item,payload);
      const data=await post('/api/v1/predict/native',{endpoint:'astro_predictive_native',method:payload.method,params:payload.params});
      expect(data.ResultCode).toBe(0);
      return data.Result;
    });
    const result=await prepareSingleDirectedFigureResults(source,[item.key]);
    expect(natal).toHaveBeenCalledTimes(1);
    expect(invoke).toHaveBeenCalledTimes(1);
    expect(result[item.key]?.status,result[item.key]?.content).toBe('ready');
    expect(result[item.key]?.content).toBe(item.expected);
  },30000);
});
