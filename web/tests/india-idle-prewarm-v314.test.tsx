import {act,cleanup,renderHook,waitFor} from '@testing-library/react';
import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest';
import {createIndiaChartRequestCache,indiaWorkspaceDefaults} from '../src/platform/india/indiaChartRequests';
import {indiaTableSettingsStore} from '../src/platform/india/indiaTableSettings';
import {useTechniqueCalculation} from '../src/hooks/useTechniqueCalculation';
import {COMPLETE_MODULE_DIRECTORY} from '../src/components/moduleForm/completeModuleDirectory';
import {sanitizeCalculateBody} from '../src/platform/calculateContractParams';

const {calculate}=vi.hoisted(()=>({calculate:vi.fn()}));
vi.mock('../src/api',()=>({publicApi:calculate}));
const params={date:'1990-01-01',time:'12:00:00',zone:'+08:00',latitude:30,longitude:120,gender:'male',hsys:0,zodiacal:0};
const result={kind:'india',name:'合成',params,result:{chart:{objects:[{id:'Sun',lon:20}]},jyotish:{}}};
const deferred=()=>{let resolve!:(v:any)=>void;const promise=new Promise(r=>{resolve=r;});return{promise,resolve};};
beforeEach(()=>{localStorage.clear();indiaTableSettingsStore.reset();calculate.mockReset();calculate.mockResolvedValue(result);});
afterEach(()=>{cleanup();vi.useRealTimers();vi.restoreAllMocks();});

describe('India owned idle prewarm',()=>{
  it('converts reference date and numeric flags to the strict HTTP contract at the transport boundary',()=>{
    const body=sanitizeCalculateBody({kind:'india',params:{...params,transitDate:'2026/11/14',tripataki:1}}) as any;
    expect(body.params.options).toMatchObject({transitDate:'2026-11-14',tripataki:true});
    const nested=sanitizeCalculateBody({kind:'india',params:{...params,options:{transitDate:'2026/11/15',tripataki:0}}}) as any;
    expect(nested.params.options).toMatchObject({transitDate:'2026-11-15',tripataki:false});
  });
  it('uses the saved stage with the same default Dasha and explicit last varga as normal page calculation',()=>{
    indiaTableSettingsStore.save({indiaStageMode:'tripataki'});
    expect(indiaWorkspaceDefaults({...params,options:{chartnum:9}})).toMatchObject({chartnum:9,dashaSystem:'vimshottari',tripataki:1});
    expect(indiaWorkspaceDefaults({...params,dashaSystem:'chara',chartnum:60})).toMatchObject({chartnum:60,dashaSystem:'chara',tripataki:1});
  });
  it('deduplicates warm and first-page requests and retains only matching successful results',async()=>{
    const pending=deferred();calculate.mockReturnValueOnce(pending.promise);
    const cache=createIndiaChartRequestCache(),controller=new AbortController();
    const warm=cache.load(params,'合成',{prewarm:true,signal:controller.signal});
    const shown=cache.load({...params,time:'12:00'},'合成');
    controller.abort();pending.resolve(result);
    await expect(shown).resolves.toEqual(result);await warm;
    await cache.load(params,'合成');expect(calculate).toHaveBeenCalledTimes(1);
    await cache.load({...params,date:'2000-01-01'},'合成');expect(calculate).toHaveBeenCalledTimes(2);
  });
  it('cancels an unclaimed warm result when hidden and permits a later retry',async()=>{
    const pending=deferred();calculate.mockReturnValueOnce(pending.promise);
    const cache=createIndiaChartRequestCache(),controller=new AbortController();
    const warm=cache.load(params,'合成',{prewarm:true,signal:controller.signal});
    await Promise.resolve();
    controller.abort();pending.resolve(result);
    await expect(warm).rejects.toThrow(/取消/);
    await cache.load(params,'合成');expect(calculate).toHaveBeenCalledTimes(2);
  });
  it('warms only on visible idle, never publishes a chart, and shares the warmed body with the first real click',async()=>{
    vi.useFakeTimers();
    const openResult=vi.fn(),setKind=vi.fn();
    const source={kind:'astrology',params,result:{},name:'合成'} as any;
    const hook=renderHook(()=>useTechniqueCalculation({modules:COMPLETE_MODULE_DIRECTORY,chart:source,activeProfile:{...params,name:'合成'} as any,
      setKind,setMobileView:vi.fn(),setShowTimeEdit:vi.fn(),setCoordinatesCollapsed:vi.fn(),setWorkspaceWide:vi.fn(),setNotice:vi.fn(),openResult}));
    expect(calculate).not.toHaveBeenCalled();
    await act(async()=>vi.advanceTimersByTimeAsync(1600));
    expect(calculate).toHaveBeenCalledTimes(1);expect(openResult).not.toHaveBeenCalled();expect(setKind).not.toHaveBeenCalled();
    act(()=>hook.result.current.triggerTechnique('india'));
    await act(async()=>vi.advanceTimersByTimeAsync(1));
    expect(calculate).toHaveBeenCalledTimes(1);expect(openResult).toHaveBeenCalledTimes(1);
  });
  it('defers work while the document is hidden and parks a failure until the user requests a retry',async()=>{
    vi.useFakeTimers();
    const state=vi.spyOn(document,'visibilityState','get').mockReturnValue('hidden');
    calculate.mockRejectedValueOnce(Error('offline'));
    const openResult=vi.fn(),source={kind:'astrology',params,result:{},name:'合成'} as any;
    const hook=renderHook(()=>useTechniqueCalculation({modules:COMPLETE_MODULE_DIRECTORY,chart:source,activeProfile:{...params,name:'合成'} as any,
      setKind:vi.fn(),setMobileView:vi.fn(),setShowTimeEdit:vi.fn(),setCoordinatesCollapsed:vi.fn(),setWorkspaceWide:vi.fn(),setNotice:vi.fn(),openResult}));
    await act(async()=>vi.advanceTimersByTimeAsync(3000));expect(calculate).not.toHaveBeenCalled();
    state.mockReturnValue('visible');act(()=>document.dispatchEvent(new Event('visibilitychange')));
    await act(async()=>vi.advanceTimersByTimeAsync(1600));expect(calculate).toHaveBeenCalledTimes(1);expect(openResult).not.toHaveBeenCalled();
    act(()=>document.dispatchEvent(new Event('visibilitychange')));
    await act(async()=>vi.advanceTimersByTimeAsync(6000));expect(calculate).toHaveBeenCalledTimes(1);
    act(()=>hook.result.current.triggerTechnique('india',undefined,undefined,{force:true}));
    await act(async()=>vi.advanceTimersByTimeAsync(1));expect(calculate).toHaveBeenCalledTimes(2);expect(openResult).toHaveBeenCalledTimes(1);
  });
});
