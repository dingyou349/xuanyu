import {beforeEach,describe,expect,it,vi} from 'vitest';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const mocks=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:mocks.rpc}));
import {mundaneCycleSettingsStore,readMundaneCycleYears,setMundaneCycleYears} from '../src/platform/mundane/mundaneCycleSettings';
import {buildMundaneCycleRequest,mundaneCycleRequestKey,validateMundaneCycleResult} from '../src/platform/mundane/mundaneCycleData';
import {buildBabylonSkyRequest,babylonSkyRequestKey,validateBabylonSkyResult} from '../src/platform/babylon/babylonSkyData';
import {clearMundaneCycleCache,loadMundaneCycle} from '../src/platform/mundane/mundaneCycleStore';
import {clearBabylonSkyCache,loadBabylonSky} from '../src/platform/babylon/babylonSkyStore';
const read=(name:string)=>JSON.parse(readFileSync(resolve(process.cwd(),`../rust/horosa-western/test-data/${name}-v314.json`),'utf8'));
const mundane=read('mundane-cycles'),babylon=read('babylon-tables');
const birth={date:'1990/01/01',time:'12:04:37',zone:'+08:00',lat:'30n00',lon:'120e00',hsys:3};
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
beforeEach(()=>{localStorage.clear();mundaneCycleSettingsStore.reset();clearMundaneCycleCache();clearBabylonSkyCache();mocks.rpc.mockReset();});
describe('shared v3.14 table choices and real source requests',()=>{
  it('persists only fifteen validated choices and retains shared choices if storage is unavailable',()=>{
    const saved=mundaneCycleSettingsStore.save({cycleTable:'weather',weatherMonths:12,cycleVariant:'classic',date:'personal',startYear:2027} as any);
    expect(saved).toMatchObject({cycleTable:'weather',weatherMonths:12,cycleVariant:'classic'});
    expect(Object.keys(saved)).toHaveLength(15);
    expect(localStorage.getItem(mundaneCycleSettingsStore.key)).not.toMatch(/personal|2027|date|startYear/);
    expect(mundaneCycleSettingsStore.save({cycleTable:'fake',weatherMonths:42} as any)).toEqual(saved);
    const fail=vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw Error('quota');});
    mundaneCycleSettingsStore.save({weatherMonths:6});expect(mundaneCycleSettingsStore.read().weatherMonths).toBe(6);fail.mockRestore();
  });
  it('scopes temporary year ranges to a source, accepts BCE years and never persists birth data',()=>{
    setMundaneCycleYears('a',{startYear:-501,endYear:100});setMundaneCycleYears('b',{startYear:2026});
    expect(readMundaneCycleYears('a')).toEqual({startYear:-501,endYear:100});expect(readMundaneCycleYears('b')).toEqual({startYear:2026});
    setMundaneCycleYears('a',{startYear:0,endYear:1000001});expect(readMundaneCycleYears('a')).toEqual({});
    expect(localStorage.getItem(mundaneCycleSettingsStore.key)||'').not.toContain('startYear');
  });
  it('uses the displayed chart clock, emits only active options and keys all physical inputs',()=>{
    const s={...mundaneCycleSettingsStore.read(),cycleTable:'firdaria',firdariaLevel:'big',cycleVariant:'classic'} as any;
    const request=buildMundaneCycleRequest(birth,s,{startYear:2027,endYear:2030});
    expect(request).toMatchObject({date:'1990/01/01',time:'12:04:37',targetDate:'1990/01/01',targetTime:'12:04:37',firdariaLevel:'big'});
    expect(request).not.toHaveProperty('variant');expect(request).not.toHaveProperty('startYear');expect(request).not.toHaveProperty('weatherMonths');
    expect(mundaneCycleRequestKey(buildMundaneCycleRequest({...birth,name:'other',view:'x'},s))).toBe(mundaneCycleRequestKey(request));
    expect(mundaneCycleRequestKey(buildMundaneCycleRequest({...birth,time:'12:05:37'},s))).not.toBe(mundaneCycleRequestKey(request));
    const sky=buildBabylonSkyRequest({...birth,hsys:0,zodiacal:1});expect(sky).toEqual({date:'1990/01/01',time:'12:04:37',zone:'+08:00',lat:'30n00',lon:'120e00'});
    expect(babylonSkyRequestKey(sky)).toBe(babylonSkyRequestKey(buildBabylonSkyRequest({...birth,lat:30,lon:120})));
    expect(buildBabylonSkyRequest({...birth,date:'0501/02/28',ad:0}).date).toBe('-0501/02/28');
  });
  it('applies BCE era before validating Julian leap days',()=>{
    expect(buildBabylonSkyRequest({...birth,date:'0001/02/29',ad:0}).date).toBe('-0001/02/29');
    expect(buildBabylonSkyRequest({...birth,date:'0001/02/29',ad:-1}).date).toBe('-0001/02/29');
    expect(()=>buildBabylonSkyRequest({...birth,date:'0001/02/29',ad:1})).toThrow();
    expect(()=>buildBabylonSkyRequest({...birth,date:'0004/02/29',ad:0})).toThrow();
  });
  it('rejects missing or impossible source fields before calling native code',()=>{
    for(const patch of [{date:''},{date:'1582/10/10'},{date:'2026/02/30'},{time:''},{time:'24:00:00'},{zone:'+14:15'},{lat:'30n99'},{lat:91},{lon:''},{ad:8}]){
      expect(()=>buildBabylonSkyRequest({...birth,...patch}),JSON.stringify(patch)).toThrow();
      expect(()=>buildMundaneCycleRequest({...birth,...patch}),JSON.stringify(patch)).toThrow();
    }
    const arithmetic=buildMundaneCycleRequest({targetDate:'-0501/02/28'},{...mundaneCycleSettingsStore.read(),cycleTable:'worldYears'});
    expect(arithmetic).toEqual({targetDate:'-0501/02/28',table:'worldYears'});
    expect(()=>buildMundaneCycleRequest({targetDate:'2026/01/01'},{...mundaneCycleSettingsStore.read(),cycleTable:'weather'})).toThrow();
  });
});
describe('strict native results before rendering or mounting',()=>{
  it('accepts every independently recorded result, including empty valid ranges and polar null blocks',()=>{
    for(const c of mundane.cases)expect(validateMundaneCycleResult(c.result),c.name).toBe(c.result);
    for(const c of babylon.cases)expect(validateBabylonSkyResult(c.result),c.name).toBe(c.result);
  });
  it('rejects missing cells, nonfinite numbers, mismatched tables and broken nested astronomy',()=>{
    const get=(table:string)=>clone(mundane.cases.find((c:any)=>c.result.table===table).result);
    const invalid=[get('worldYears'),get('weather'),get('directions'),get('conjunctions'),get('lunations')];
    delete invalid[0].rows[0].firdariaMiddle;invalid[1].rows[0].lord.conditions='bad';invalid[2].rows[0].arc=Infinity;invalid[3].rows[0].shift='yes';invalid[4].rows[0].new='garbage';
    for(const r of invalid)expect(()=>validateMundaneCycleResult(r)).toThrow();
    expect(()=>validateMundaneCycleResult(get('parts'),{table:'weather'} as any)).toThrow();
    for(const change of [(r:any)=>{r.paths.pop();},(r:any)=>{r.ziqpu.rows.pop();},(r:any)=>{r.goalYear[0].dl=null;},(r:any)=>{r.phenomena[0].visible='yes';},(r:any)=>{r.phenomena[0].events[0].date='bad';}]){
      const r=clone(babylon.cases[0].result);change(r);expect(()=>validateBabylonSkyResult(r)).toThrow();
    }
  });
});
describe('bounded shared native caches',()=>{
  it('deduplicates consumers, caches only validated results and discards an older forced generation',async()=>{
    const request=buildMundaneCycleRequest(birth);const a=clone(mundane.cases[0].result),b=clone(a);b.rows=[];
    let finish!:(v:any)=>void;mocks.rpc.mockImplementationOnce(()=>new Promise(r=>{finish=r;})).mockResolvedValueOnce({Result:b});
    const old=loadMundaneCycle(request);expect(loadMundaneCycle(request)).toBe(old);await Promise.resolve();
    const fresh=await loadMundaneCycle(request,true);expect(fresh.result).toBe(b);finish({Result:a});await old;
    expect((await loadMundaneCycle(request)).result).toBe(b);expect(mocks.rpc).toHaveBeenCalledTimes(2);
    clearMundaneCycleCache();mocks.rpc.mockResolvedValueOnce({Result:{...a,rows:[{}]}}).mockResolvedValueOnce({Result:a});
    await expect(loadMundaneCycle(request)).rejects.toThrow();expect((await loadMundaneCycle(request)).result).toBe(a);
  });
  it('shares Babylon sky calculations and evicts old sources after sixteen slots',async()=>{
    const r=babylon.cases[0].result;mocks.rpc.mockResolvedValue({Result:r});
    const req=buildBabylonSkyRequest(birth);const task=loadBabylonSky(req);expect(loadBabylonSky(req)).toBe(task);await task;await loadBabylonSky(req);
    expect(mocks.rpc).toHaveBeenCalledTimes(1);expect(mocks.rpc).toHaveBeenLastCalledWith('astroextra/babylontables',req);
    for(let day=2;day<=18;day++)await loadBabylonSky(buildBabylonSkyRequest({...birth,date:`1990/01/${day}`}));
    await loadBabylonSky(req);expect(mocks.rpc).toHaveBeenCalledTimes(19);
  });
});
