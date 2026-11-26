/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { indiaTableSettingsStore, readIndiaTableSettings, resolveIndiaTransitSelection } from "../src/platform/india/indiaTableSettings";
import { buildIndiaTransitRequest, indiaTransitRequestKey, validateIndiaTransitResult } from "../src/platform/india/indiaTransit";
import fs from "node:fs";
import { readFileSync } from "node:fs";
import path from "node:path";
import { resolve } from "node:path";
import { createHash } from "node:crypto";
import oracle from "./fixtures/india-varga-grid-v314-source.json";
import { INDIA_VARGA_GRID_OPTIONS, INDIA_VARGA_GRID_DEFAULT, INDIA_VARGA_GRID_MAX, indiaVargaSetStore, normalizeIndiaVargaSet, saveIndiaVargaSet } from "../src/platform/india/indiaVargaSet";
import { classifyStorageKey as projectKey } from "../src/platform/storage/storageKeyRegistry.js";
import { classifyStorageKey as classicalKey } from "../src/renderers/astroClassical/storageKeyRegistry.js";

describe("india-table-settings-v314", () => {
beforeEach(()=>{localStorage.clear();indiaTableSettingsStore.reset();});
afterEach(()=>vi.restoreAllMocks());
const params={date:'1990/01/01',time:'12:00:00',zone:'+08:00',lat:'30n00',lon:'120e00',indiaAyanamsa:'raman',indiaHsys:5};
const now=Date.UTC(2026,10,14,23,30);

describe('3.14 India shared display preferences and transit contract',()=>{
  it('keeps nine strictly typed preferences across reload without birth or temporary target dates',()=>{
    expect(readIndiaTableSettings()).toEqual({yogaTableVariant:'improved',yogaTableScope:'hit',dirahVariant:'improved',indiaNakshatraCount:27,indiaStageMode:'single',indiaOverlayBB:false,transitPlanet:'all',transitKind:'sign',transitDays:90});
    indiaTableSettingsStore.save({yogaTableVariant:'classic',transitPlanet:'Moon',transitKind:'pada',transitDays:366,indiaOverlayBB:true,date:'2000/01/01',transitDate:'2027/01/01'} as any);
    const saved=JSON.parse(localStorage.getItem('horosa.india.tables.settings.v1')!).values;
    expect(saved).not.toHaveProperty('date');expect(saved).not.toHaveProperty('transitDate');
    expect(readIndiaTableSettings()).toMatchObject({yogaTableVariant:'classic',transitPlanet:'Moon',transitKind:'pada',transitDays:366,indiaOverlayBB:true});
    indiaTableSettingsStore.save({transitDays:'30',indiaOverlayBB:0,indiaStageMode:'other',dirahVariant:'bad'} as any);
    expect(readIndiaTableSettings()).toMatchObject({transitDays:366,indiaOverlayBB:true,indiaStageMode:'single',dirahVariant:'improved'});
    localStorage.setItem('horosa.india.tables.settings.v1',JSON.stringify({v:1,values:{...saved,transitDays:'180',indiaNakshatraCount:28}}));
    expect(readIndiaTableSettings()).toMatchObject({transitDays:90,indiaNakshatraCount:28});
  });
  it('shares valid saved selections with explicit mount overrides, including blocked local storage',()=>{
    vi.spyOn(Storage.prototype,'setItem').mockImplementation(()=>{throw Error('blocked');});
    indiaTableSettingsStore.save({transitPlanet:'Saturn',transitKind:'kakshya',transitDays:30});
    expect(resolveIndiaTransitSelection({})).toEqual({transitPlanet:'Saturn',transitKind:'kakshya',transitDays:30});
    expect(resolveIndiaTransitSelection({indiaTransitPlanet:'Moon',indiaTransitKind:'pada',indiaTransitDays:180})).toEqual({transitPlanet:'Moon',transitKind:'pada',transitDays:180});
    expect(resolveIndiaTransitSelection({indiaTransitPlanet:'Pluto',indiaTransitDays:'180'})).toEqual({transitPlanet:'Saturn',transitKind:'kakshya',transitDays:30});
  });
  it('uses the source zone date and ayanamsa without leaking unrelated natal or display settings into scans',()=>{
    const input={...params,options:{transitKind:'nakshatra',transitDays:30,transitPlanet:'Sun',yogaTableVariant:'classic'},gender:0,chartnum:9,tripataki:1};
    const before=structuredClone(input);
    const request=buildIndiaTransitRequest(input,undefined,now);
    expect(request).toEqual({date:params.date,time:params.time,zone:'+08:00',lat:'30n00',lon:'120e00',hsys:5,zodiacal:1,siderealAyanamsa:'raman',transitStart:'2026/11/15',transitPlanet:'Sun',transitKind:'nakshatra',transitDays:30});
    expect(input).toEqual(before);
    expect(buildIndiaTransitRequest({...input,transitDate:'2024-04-01'},undefined,now).transitStart).toBe('2024/04/01');
    expect(indiaTransitRequestKey(request)).toBe(indiaTransitRequestKey({...request}));
    expect(indiaTransitRequestKey(request)).not.toBe(indiaTransitRequestKey({...request,siderealAyanamsa:'lahiri'}));
    expect(()=>buildIndiaTransitRequest({...params,date:''},undefined,now)).toThrow();
    expect(()=>buildIndiaTransitRequest({...params,latitude:100,lat:100},undefined,now)).toThrow();
    expect(()=>buildIndiaTransitRequest({...params,transitDate:'1582/10/10'},undefined,now)).toThrow();
  });
  it('accepts complete real reference rows and rejects incomplete, out-of-order or contradictory scan results',()=>{
    const fixture=JSON.parse(readFileSync(resolve(process.cwd(),'../rust/horosa-india/test-data/india-tables-v314.json'),'utf8'));
    for(const sample of fixture.transits)expect(validateIndiaTransitResult(sample.result),sample.name).toEqual(sample.result);
    const result=structuredClone(fixture.transits[0].result);
    delete result.rows[0].relation;
    expect(()=>validateIndiaTransitResult(result)).toThrow();
    const reordered=structuredClone(fixture.transits[0].result);reordered.rows.reverse();
    expect(()=>validateIndiaTransitResult(reordered)).toThrow();
    expect(()=>validateIndiaTransitResult({rows:[],days:30,total:2,truncated:false})).toThrow();
    expect(()=>validateIndiaTransitResult({rows:[{jd:1}],days:30,total:1,truncated:false})).toThrow();
  });
});
});

describe("india-varga-set-settings-v314", () => {
beforeEach(()=>{localStorage.clear();indiaVargaSetStore.reset();});
describe('reference varga set selection',()=>{
 it('retains all twenty reference labels and the four-chart default',()=>{
  expect(INDIA_VARGA_GRID_OPTIONS).toEqual(oracle.options);expect(INDIA_VARGA_GRID_DEFAULT).toEqual(oracle.defaults);expect(INDIA_VARGA_GRID_MAX).toBe(oracle.maximum);
 });
 it('preserves first-selection order, removes invalid or repeated values and bounds the set',()=>{
  expect(normalizeIndiaVargaSet([9,1,9,60,2,20])).toEqual([9,1,60,2]);
  for(const value of [null,{},'9,1',[],[0,15,Number.NaN,'9']])expect(normalizeIndiaVargaSet(value)).toEqual([1,9,10,12]);
 });
 it('persists only the validated selection and registers it for settings backup',()=>{
  saveIndiaVargaSet([12,9,20]);expect(indiaVargaSetStore.read().fractals).toEqual([12,9,20]);
  for(const classify of [projectKey,classicalKey])expect(classify(indiaVargaSetStore.key)).toMatchObject({kind:'settings',backup:true});
  expect(Object.keys(JSON.parse(localStorage.getItem(indiaVargaSetStore.key)!).values)).toEqual(['fractals']);
 });
 it('reverses only this batch of registry additions without changing an older source checksum',()=>{
  const sha=(v:string)=>createHash('sha256').update(v).digest('hex');
  for(const [path,edit] of Object.entries(oracle.storageEdits)){
   let text=readFileSync('../'+path,'utf8');
   if(path.endsWith('/platform/storage/storageKeyRegistry.js')){
    // Undo the later device-local provider registration from 12adcf67.
    const providerRow="\t{ key: 'horosa.techniques.provider.v1', kind: 'device-local', backup: false, label: '本机技法服务来源与地址' },\r\n";
    expect(text.split(providerRow)).toHaveLength(2);
    text=text.replace(providerRow,'');
   } else if(path.endsWith('/astroClassical/storageKeyRegistry.js')){
    // c4066fdd recorded this single LF row in an otherwise CRLF registry.
    // Later generated registrations are undone exactly before both frozen hashes.
    const laterRows=[
     "\t{ key: 'horosa-gua-sym-v1', kind: 'settings', backup: true, format: 'json', label: '卦象辅助盘选择(上卦 / 下卦 / 卦变)' },\r\n",
     "\t{ key: 'horosa.planetarium.seven-layers.v1', kind: 'settings', backup: true, format: 'json', label: '天文馆七图层显示偏好' },\r\n",
    ];
    for(const row of laterRows){expect(text.split(row)).toHaveLength(2);text=text.replace(row,'');}
    const generatedRow=edit.inserted.replace(/\n/g,'\r\n');
    expect(text.split(generatedRow)).toHaveLength(2);text=text.replace(generatedRow,'');
    const anchor="\t{ key: 'horosa.india.tables.settings.v1', kind: 'settings', backup: true, format: 'json', label: '印占显示口径(Yoga 判定表 / 补充表 / 宿数 / 中栏盘面 / 盘面叠加)' },\r\n";
    expect(text.split(anchor)).toHaveLength(2);text=text.replace(anchor,anchor+edit.inserted);
   }
   expect(sha(text)).toBe(edit.afterSha256);
   expect(text.split(edit.inserted)).toHaveLength(2);expect(sha(text.replace(edit.inserted,''))).toBe(edit.beforeSha256);
  }
 });
});
});

describe("vedic-kundali-legacy-removed", () => {
/**
 * 严禁造假：renderers/VedicKundali.tsx 曾写死 Vimshottari 大运日期（2016→2136）、
 * "7. Punarvasu / 5年8月 / 木星"、4 张卡冒充"十六分盘"、五支/八分/KP 三页签共用占位文字。
 * 该文件不可达（仅被导出），必须整文件删除，防止日后被误接线。
 */
describe("伪造印占盘 legacy 文件必须删除", () => {
  it("renderers/VedicKundali.tsx 不再存在", () => {
    const legacy = path.resolve(process.cwd(), "src/renderers/VedicKundali.tsx");
    expect(fs.existsSync(legacy)).toBe(false);
  });
});
});
