import {readFileSync} from 'node:fs';
import {beforeEach,afterEach,describe,expect,it,vi} from 'vitest';
import {buildIndiaSnapshotTextGuarded} from '../src/ai/original/eastern';
import {appendIndiaTransitSnapshot,indiaTablesSnapshotMeta} from '../src/ai/indiaTablesMount';
import {loadIndiaTransit,clearIndiaTransitCache} from '../src/platform/india/indiaTransitStore';
import {indiaTableSettingsStore} from '../src/platform/india/indiaTableSettings';
import {buildIndiaTransitRequest} from '../src/platform/india/indiaTransit';
import {buildTransitEventLines} from '../src/platform/india/indiaTableText';
import {saveTechniqueSnapshot,resolveTechniqueSnapshotForChart,__resetTechniqueSnapshots} from '../src/ai/techniqueSnapshots';
import {createTechniqueComputationCache} from '../src/ai/pairComputation';
import {pairComputationSignature} from '../src/ai/pairContext';
import moduleResults from './fixtures/module-results.json';
import {buildAiExportDocument} from '../src/platform/aiExport';

const {rpc}=vi.hoisted(()=>({rpc:vi.fn()}));
vi.mock('../src/platform/tauriBridge',async original=>({...await original<any>(),invokeUniversalBackendRpc:rpc}));
const texts=JSON.parse(readFileSync('tests/fixtures/india-table-text-v314.json','utf8'));
const native=JSON.parse(readFileSync('../rust/horosa-india/test-data/india-tables-v314.json','utf8'));
const transit=native.transits[0];
const {transitPlanet:_planet,transitKind:_kind,transitDays:_days,...birthParams}=transit.params;
const params={...birthParams,transitDate:'2024/04/05'};
const source:any={kind:'india',params,result:{},name:'合成',calculatedAt:'2026-11-14'};
const deferred=()=>{let resolve!:(v:any)=>void;const promise=new Promise(r=>{resolve=r;});return {promise,resolve};};
beforeEach(()=>{vi.spyOn(Date,'now').mockReturnValue(Date.UTC(2026,10,14,10,30));localStorage.clear();indiaTableSettingsStore.reset();indiaTableSettingsStore.save({transitPlanet:'Sun'});clearIndiaTransitCache();__resetTechniqueSnapshots();rpc.mockReset();rpc.mockResolvedValue({Result:transit.result});});
afterEach(()=>vi.restoreAllMocks());
function section(text:string,title:string){return text.match(new RegExp('^\\['+title+'\\]\\n([\\s\\S]*?)(?=^\\[|$(?![\\s\\S]))','m'))?.[1]?.trim()??'';}

describe('3.14 India page and automatic snapshot additions',()=>{
  it('adds both new source-built sections in reference order without altering the old sections',()=>{
    const chart=(moduleResults as any).india;
    const before=buildIndiaSnapshotTextGuarded(chart,{});
    for(const sample of texts.cases){
      const text=buildIndiaSnapshotTextGuarded({...chart,jyotish:{...chart.jyotish,extraTables:sample.extra,yogaTable:sample.yoga}},{});
      expect(section(text,'Yoga 判定表'),sample.name).toBe(sample.yogaLines.join('\n'));
      expect(section(text,'印占补充表'),sample.name).toBe(sample.extraLines.join('\n'));
      expect(section(text,'瑜伽格局 Yogas')).toBe(section(before,'瑜伽格局 Yogas'));
      expect(text.indexOf('[Yoga 判定表]')).toBeLessThan(text.indexOf('[印占补充表]'));
    }
  });
  it('uses exactly the already calculated page scan and source text; a second mount does not request it again',async()=>{
    const request=buildIndiaTransitRequest(params);
    const entry=await loadIndiaTransit(request);
    const mounted=await appendIndiaTransitSnapshot('本命正文',params);
    expect(mounted.complete).toBe(true);
    expect(mounted.content).toBe('本命正文\n\n[穿界时刻]\n'+buildTransitEventLines(entry).join('\n'));
    await appendIndiaTransitSnapshot('本命正文',params);
    expect(rpc).toHaveBeenCalledTimes(1);
  });
  it('rejects changed settings and cancellation after a pending scan, rather than returning the earlier table',async()=>{
    const pending=deferred();rpc.mockReturnValueOnce(pending.promise);
    const result=appendIndiaTransitSnapshot('本命正文',params);
    await Promise.resolve();
    indiaTableSettingsStore.save({transitKind:'pada'});
    pending.resolve({Result:transit.result});
    await expect(result).rejects.toThrow(/设置|变化/);
    const controller=new AbortController();controller.abort();
    await expect(appendIndiaTransitSnapshot('本命正文',params,{signal:controller.signal})).rejects.toThrow(/取消/);
  });
  it('returns explicitly partial natal content when the scan fails, without a credible empty event table',async()=>{
    rpc.mockRejectedValue(Error('offline'));
    const result=await appendIndiaTransitSnapshot('本命正文',params);
    expect(result.complete).toBe(false);expect(result.content).toContain('穿界时刻未提供');
    expect(result.content).not.toContain('这段时间里没有所选');
  });
  it('requires a matching source and rejects stored scan text after saved choices or the start date change',()=>{
    saveTechniqueSnapshot('indiachart','旧匿名表');
    expect(resolveTechniqueSnapshotForChart('indiachart',source)).toBeNull();
    const meta=indiaTablesSnapshotMeta(source,params);
    saveTechniqueSnapshot('indiachart','真实表',meta);
    expect(resolveTechniqueSnapshotForChart('indiachart',source)?.content).toBe('真实表');
    indiaTableSettingsStore.save({transitDays:30});
    expect(resolveTechniqueSnapshotForChart('indiachart',source)).toBeNull();
    indiaTableSettingsStore.save({transitDays:90});
    expect(resolveTechniqueSnapshotForChart('indiachart',{...source,params:{...params,transitDate:'2025/01/01'}})).toBeNull();
  });
  it('exports the India workbench kind from its canonical source-matched snapshot',()=>{
    saveTechniqueSnapshot('indiachart','[印占补充表]\n真实补充表',indiaTablesSnapshotMeta(source,params));
    const document=buildAiExportDocument({kind:'india',chart:source});
    expect(document.hasSnapshot).toBe(true);expect(document.text).toContain('真实补充表');
    expect(buildAiExportDocument({kind:'india',chart:{...source,params:{...params,time:'13:00:00'}}}).hasSnapshot).toBe(false);
  });
  it('invalidates AI caches when scan choices change while display-only rule choices reuse calculation',()=>{
    const cache=createTechniqueComputationCache();cache.set(source,'indiachart','ready');
    const before=pairComputationSignature(source,null,['indiachart']);
    indiaTableSettingsStore.save({yogaTableScope:'all',dirahVariant:'classic'});
    expect(cache.get(source,'indiachart')).toBe('ready');
    indiaTableSettingsStore.save({transitKind:'pada'});
    expect(cache.get(source,'indiachart')).toBeUndefined();
    expect(pairComputationSignature(source,null,['indiachart'])).not.toBe(before);
  });
});
