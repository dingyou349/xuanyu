import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {resolve} from 'node:path';
import {prepareSingleTechniqueResults} from '../src/ai/pairComputation';
import * as api from '../src/api';
import * as bridge from '../src/platform/tauriBridge';
import {clearBabylonSkyCache} from '../src/platform/babylon/babylonSkyStore';
import {__resetClassicalGlobalsCacheForTest} from '../src/renderers/astroClassical/classicalChartGlobals';

const oracle:any=JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(),'tests/fixtures/ai-babylon-live-v3132-oracle.json.gz'))).toString('utf8'));
type BabylonCase = { id:string; settings:any; localNatal:any; localRequests:any[]; referenceRequests:any[]; expected:string };
const cases:BabylonCase[]=oracle.cases;
// Synthetic protocol dependency only: the v3.14 sky numbers have their own
// independent reference fixture. The old full ephemeris body stays exact.
const SKY_DEPENDENCY = { paths: ["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn"]
  .map(id=>({id,decl:0,path:"Anu",margin:17})), ziqpu:null, goalYear:null, phenomena:null };
beforeEach(()=>{clearBabylonSkyCache();localStorage.clear();__resetClassicalGlobalsCacheForTest();});
afterEach(()=>{vi.restoreAllMocks();localStorage.clear();__resetClassicalGlobalsCacheForTest();});
function source(item:any){
  return {id:`synthetic-babylon-${item.id}`,kind:'astrology',params:{date:'1990-05-18',time:'16:30:00',zone:'+08:00',
    latitude:39.9,longitude:116.4,gender:'male',hsys:1,zodiacal:0},settings:{babylon:item.settings}};
}
function planets(chart:any){
  return Object.fromEntries(chart.chart.objects.filter((row:any)=>['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn'].includes(row.id))
    .map((row:any)=>[row.id,{lon:row.lon,lat:row.lat}]));
}
function recorded(item:any,input:any){
  const match=item.localRequests.find((row:any)=>row.input.date===input.date && row.input.endDate===input.endDate);
  if(!match)throw Error(`unexpected Babylon ephemeris date: ${input.date}`);
  return match.result;
}

describe('同一合成命盘的巴比伦自动挂载与参考正文',()=>{
  it.each(cases)('$id：真实回包生成完整参考正文',async item=>{
    const calculate=vi.fn(async(kind:string,params:any)=>({kind,params,result:item.localNatal}));
    const invoke=vi.spyOn(bridge,'invokeUniversalBackendRpc').mockImplementation(async(endpoint,input:any)=>{
      if(endpoint==='astroextra/babylontables') return {ResultCode:0,Result:structuredClone(SKY_DEPENDENCY)} as any;
      expect(endpoint).toBe('astroextra/ephemeris');
      return {ResultCode:0,Result:structuredClone(recorded(item,input))} as any;
    });
    const result=await prepareSingleTechniqueResults(source(item),['babylon'],{calculate});
    expect(result.self.babylon?.status,result.self.babylon?.content).toBe('ready');
    expect(result.self.babylon?.content.split('\n[天象实算]')[0]).toBe(item.expected);
    expect(result.self.babylon?.content).toContain('[天象实算]');
    expect(calculate.mock.calls[0][1]).toMatchObject({zodiacal:1,siderealAyanamsa:'aldebaran_15tau'});
    expect(invoke.mock.calls.filter(([endpoint])=>endpoint==='astroextra/ephemeris')).toHaveLength(3);
    expect(invoke.mock.calls.filter(([endpoint])=>endpoint==='astroextra/babylontables')).toHaveLength(1);
  });

  it.runIf(process.env.HOROSA_VERIFY_LIVE_BABYLON==='1').each(cases)(
    '$id：真实本命和历象回包生成完整参考正文',async item=>{
      const post=async(endpoint:string,body:unknown)=>{
        const response=await fetch(`http://127.0.0.1:8090${endpoint}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
        expect(response.status).toBe(200);
        return response.json();
      };
      const calculate=vi.spyOn(api,'pcOperation').mockImplementation(async request=>{
        expect(request).toMatchObject({version:1,operation:'astro.chart',params:{date:'1990/05/18',time:'16:30:00',zone:'+08:00',
          lat:'39.9',lon:'116.4',zodiacal:1,siderealAyanamsa:'aldebaran_15tau'}});
        const data=await post('/api/v1/pc/operations',request);
        expect(data.response?.ResultCode).toBe(0);
        expect(planets(data.response.Result)).toEqual(planets(item.referenceRequests[0].result));
        return data;
      });
      const invoke=vi.spyOn(bridge,'invokeUniversalBackendRpc').mockImplementation(async(endpoint,input:any)=>{
        expect(['astroextra/ephemeris','astroextra/babylontables']).toContain(endpoint);
        const data=await post('/api/v1/predict/native',{endpoint,params:input});
        if(endpoint==='astroextra/babylontables'){ expect(data.Result?.paths).toHaveLength(7); return data; }
        expect(data.ResultCode).toBe(0);
        const reference=item.referenceRequests.slice(1).find((row:any)=>row.input.date===input.date && row.input.endDate===input.endDate);
        expect(reference).toBeDefined();
        expect(data.Result).toEqual(reference.result);
        return data;
      });
      const result=await prepareSingleTechniqueResults(source(item),['babylon']);
      expect(result.self.babylon?.status,result.self.babylon?.content).toBe('ready');
      expect(result.self.babylon?.content.split('\n[天象实算]')[0]).toBe(item.expected);
    expect(result.self.babylon?.content).toContain('[天象实算]');
      expect(calculate).toHaveBeenCalledTimes(1);
      expect(invoke.mock.calls.filter(([endpoint])=>endpoint==='astroextra/ephemeris')).toHaveLength(3);
    expect(invoke.mock.calls.filter(([endpoint])=>endpoint==='astroextra/babylontables')).toHaveLength(1);
    },120_000,
  );
});
