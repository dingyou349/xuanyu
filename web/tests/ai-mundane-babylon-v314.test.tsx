import {beforeEach,describe,expect,it,vi} from 'vitest';
import {act,renderHook} from '@testing-library/react';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
const mocks=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('../src/platform/tauriBridge',()=>({invokeUniversalBackendRpc:mocks.rpc,calculateChartNative:vi.fn(),isTauri:vi.fn(),invokeRustBackend:vi.fn()}));
import {buildMundaneCaseContext,buildMundaneBaseText,mundaneCycleFingerprint} from '../src/ai/mundaneMountComputation';
import {mundaneCycleSettingsStore} from '../src/platform/mundane/mundaneCycleSettings';
import {babylonPageSettingsStore,resolveBabylonOptions} from '../src/platform/babylon/babylonPageSettings';
import {babylonSettingsFingerprint,buildBabylonMountSnapshot} from '../src/platform/babylon/mountSnapshot';
import {clearMundaneCycleCache} from '../src/platform/mundane/mundaneCycleStore';
import {clearBabylonSkyCache} from '../src/platform/babylon/babylonSkyStore';
import {pairComputationSignature} from '../src/ai/pairContext';
import {useProgressionDateRevision} from '../src/ai/useProgressionDateRevision';
import {prepareCaseTechniqueResults,createCaseTechniqueCache} from '../src/ai/caseTechniqueComputation';
import {__resetTechniqueSnapshots,saveTechniqueSnapshot,resolveTechniqueSnapshotForChart} from '../src/ai/techniqueSnapshots';
import {sourceSignature} from '../src/ai/sourceIdentity';
import * as exportApi from '../src/platform/aiExport';
import {filterTechniqueContent,techniqueContentStore} from '../src/ai/techniqueContentSettings';
const read=(path:string)=>JSON.parse(readFileSync(resolve(process.cwd(),path),'utf8'));
const mundane=read('../rust/horosa-western/test-data/mundane-cycles-v314.json'),sky=read('../rust/horosa-western/test-data/babylon-tables-v314.json'),oracle=read('tests/fixtures/ai-babylon-mount-v313-oracle.json');
const item=oracle.cases[0];
const source={kind:'germany',recordType:'case',params:mundane.cases[0].params,result:{},settings:{schema:'divination-mundane-v1',module:'mundane',extra:{type:'cycles',rulesetKey:'modern'}}};
beforeEach(()=>{localStorage.clear();__resetTechniqueSnapshots();mundaneCycleSettingsStore.reset();babylonPageSettingsStore.reset();clearMundaneCycleCache();clearBabylonSkyCache();mocks.rpc.mockReset();
  mocks.rpc.mockImplementation(async(endpoint,input)=>({ResultCode:0,Result:endpoint==='astroextra/babylontables'?sky.cases[0].result:endpoint==='astroextra/mundanecycles'?mundane.cases.find((c:any)=>c.result.table===input.table&&c.result.variant===(input.variant||'improved')).result:item.requests.slice(1).find((c:any)=>c.input.date===input.date&&c.input.endDate===input.endDate)?.result}));
});
describe('mundane cycle AI, source and settings',()=>{
  it('dates a cycle context from the displayed event, independent of the annual ingress control',()=>{
    const text=buildMundaneBaseText({params:{date:'1990/01/01'}},{type:'cycles',eventYear:2026});
    expect(text).toContain('年份：1990');expect(text).not.toContain('2026');
  });
  it('exports the selected auxiliary page and its actual event source rather than the host quantitative chart',()=>{
    const build=(exportApi as any).buildAuxiliaryExportDocument;expect(typeof build).toBe('function');
    const live={kind:'germany',params:{...source.params,date:'1991/01/01',time:'09:37:12'}};
    saveTechniqueSnapshot('mundane','[世俗占星 · 行星周期]\n[世运周期表]\n1991 actual table',{sourceSignature:sourceSignature(live),mundaneSource:live,mundaneParams:live.params,mundaneCycleFingerprint:mundaneCycleFingerprint(live.params)});
    const doc=build({subtab:{id:'mundane',label:'世俗盘'},chart:{kind:'germany',params:{date:'2000/01/01'}},profileName:'合成档案'});
    expect(doc.hasSnapshot).toBe(true);expect(doc.title).toContain('世俗盘');expect(doc.text).toContain('1991/01/01 09:37:12');expect(doc.text).toContain('1991 actual table');expect(doc.text).not.toContain('2000/01/01');
    mundaneCycleSettingsStore.save({cycleTable:'weather'});
    expect(build({subtab:{id:'mundane',label:'世俗盘'},chart:live}).hasSnapshot).toBe(false);
  });
  it('rebuilds the selected source clock and choice without a mounted page, and invalidates its case cache on a choice change',async()=>{
    const cache=createCaseTechniqueCache();
    const first=await prepareCaseTechniqueResults(source,['mundane'],{cache});expect(first.self.mundane?.status).toBe('ready');expect(first.self.mundane?.content).toContain('[世运周期表]');
    expect(mocks.rpc).toHaveBeenLastCalledWith('astroextra/mundanecycles',expect.objectContaining({targetDate:source.params.date,targetTime:source.params.time,table:'conjunctions'}));
    const signature=pairComputationSignature(source,null,['mundane']);
    act(()=>mundaneCycleSettingsStore.save({cycleTable:'worldYears'}));expect(pairComputationSignature(source,null,['mundane'])).not.toBe(signature);
    const next=await prepareCaseTechniqueResults(source,['mundane'],{cache});expect(next.self.mundane?.content).toContain('表：世界年表');expect(next.self.mundane?.content).not.toContain('表：大中小合');
  });
  it('rejects cancellation, stale settings and source mismatches instead of returning old text',async()=>{
    const abort=new AbortController();abort.abort();expect((await buildMundaneCaseContext(source,abort.signal)).status).toBe('missing');expect(mocks.rpc).not.toHaveBeenCalled();
    let finish!:(v:any)=>void;mocks.rpc.mockImplementationOnce(()=>new Promise(r=>{finish=r;}));const pending=buildMundaneCaseContext(source);await Promise.resolve();
    mundaneCycleSettingsStore.save({cycleTable:'worldYears'});finish({Result:mundane.cases[0].result});expect((await pending).status).toBe('missing');
    expect((await buildMundaneCaseContext({...source,params:{...source.params,time:''}})).status).toBe('missing');
  });
  it('blocks anonymous legacy snapshots, checks the current choice and projects selected sections at read time',()=>{
    saveTechniqueSnapshot('mundane','old');expect(resolveTechniqueSnapshotForChart('mundane',source)).toBeNull();
    saveTechniqueSnapshot('mundane','base\n[世运周期表]\ncycles',{sourceSignature:sourceSignature(source),mundaneParams:source.params,mundaneCycleFingerprint:mundaneCycleFingerprint(source.params)});
    expect(resolveTechniqueSnapshotForChart('mundane',source)?.content).toContain('cycles');
    techniqueContentStore.save({'mundane:世运周期表':false});expect(resolveTechniqueSnapshotForChart('mundane',source)?.content).toBe('base');
    mundaneCycleSettingsStore.save({cycleTable:'weather'});expect(resolveTechniqueSnapshotForChart('mundane',source)).toBeNull();
  });
});
describe('Babylon complete 3.14 headless context',()=>{
  it('uses the page scheme and appends real sky data to the complete previous body',async()=>{
    const params=item.birth;const text=await buildBabylonMountSnapshot(item.requests[0].result,params);
    expect(text.startsWith(item.expected)).toBe(true);expect(text).toContain('[天象实算]');expect(mocks.rpc).toHaveBeenCalledWith('astroextra/babylontables',expect.objectContaining({date:'1989/12/31',time:'12:00:00'}));
    expect(resolveBabylonOptions()).toMatchObject({solstice:'A10'});
    const fingerprint=babylonSettingsFingerprint(params);babylonPageSettingsStore.save({schemeId:'systemB',overrides:{era:'arsacid'}});
    expect(resolveBabylonOptions()).toMatchObject({solstice:'B8',era:'arsacid'});expect(babylonSettingsFingerprint(params)).not.toBe(fingerprint);
    expect(resolveBabylonOptions({babylonScheme:'swissA10',babylonEra:'seleucid'})).toMatchObject({solstice:'A10',era:'seleucid'});
  });
  it('notifies AI for shared choices and does not mark an unavailable sky result as complete',async()=>{
    const hook=renderHook(()=>useProgressionDateRevision(source,null,['babylon','mundane']));
    act(()=>babylonPageSettingsStore.save({schemeId:'systemB'}));const first=hook.result.current;expect(first).toBeGreaterThan(0);
    act(()=>mundaneCycleSettingsStore.save({cycleTable:'weather'}));expect(hook.result.current).toBeGreaterThan(first);hook.unmount();
    mocks.rpc.mockImplementation(async endpoint=>{if(endpoint==='astroextra/babylontables')throw Error('offline');return {Result:item.requests[1].result};});
    await expect(buildBabylonMountSnapshot(item.requests[0].result,item.birth)).rejects.toThrow();
    techniqueContentStore.save({'babylon:天象实算':false});expect(filterTechniqueContent('babylon','base\n[天象实算]\nreal')).toBe('base');
  });
});
