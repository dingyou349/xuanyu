import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {computeRelocationMount, relocationMountSettingsFingerprint} from '../src/ai/relocationMountComputation';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { v315DerivedSnapshotExpected } from './support/westernSnapshotReference';
const oracle = JSON.parse(gunzipSync(readFileSync(resolve(process.cwd(), 'tests/fixtures/ai-relocation-mount-v314-oracle.json.gz'))).toString('utf8'));

type Request = {method:string; params:Record<string, any>};
function setup(item:any) {
  const natal={params:{...item.params},result:structuredClone(item.natal)};
  const raw={...item.params,...item.target};
  const invoke=vi.fn(async (_endpoint:string,_request:Request)=>structuredClone(item.result));
  return {natal,raw,invoke};
}
beforeEach(()=>{localStorage.clear();sessionStorage.clear();});
afterEach(()=>vi.restoreAllMocks());

describe('重置盘当前命盘自动挂载',()=>{
  it.each(oracle.cases as Array<Record<string, any>>)('$id 的真实参考回包产生完整参考正文',async item=>{
    const {natal,raw,invoke}=setup(item);
    const snapshot=await computeRelocationMount(natal,raw,{invoke});
    expect(snapshot).toBe(v315DerivedSnapshotExpected(item.expectedBase));
    expect(invoke).toHaveBeenCalledOnce();
    expect(invoke.mock.calls[0]![1]).toMatchObject({method:'relocation',params:{
      date:item.params.date,time:item.params.time,zone:item.params.zone,
      lat:item.params.lat,lon:item.params.lon,relocLat:item.target.relocLat,relocLon:item.target.relocLon,
    }});
    expect(invoke.mock.calls[0]![1].params).not.toHaveProperty('relocZone');
  });
  it('原生回包的赤纬和星座解读映射顺序不影响参考正文顺序',async()=>{
    const item=oracle.cases[0],{natal,raw}=setup(item);
    const result:any=structuredClone(item.result);
    result.chart.declParallel.contraParallel=Object.fromEntries(Object.entries(result.chart.declParallel.contraParallel).reverse());
    const signs=natal.result.predict.PlanetSign;
    natal.result.predict.PlanetSign=Object.fromEntries(Object.entries(signs).reverse());
    expect(await computeRelocationMount(natal,raw,{invoke:vi.fn(async()=>result)})).toBe(v315DerivedSnapshotExpected(item.expectedBase));
  });
  it('显示坐标仅在与已验证出生地一致时采用原始方向格式',async()=>{
    const item=oracle.cases[0],{natal,raw,invoke}=setup(item);
    natal.params={...natal.params,lat:30,lon:120};
    natal.result.params={...natal.result.params,lat:30,lon:120};
    const numeric={...raw,lat:30,lon:120};
    const matched=await computeRelocationMount(natal,numeric,{invoke,displayCoordinates:{lat:'30n00',lon:'120e00'}});
    expect(matched).toBe(v315DerivedSnapshotExpected(item.expectedBase));
    expect(invoke.mock.calls[0]![1].params).toMatchObject({lat:30,lon:120});
    const wrong=await computeRelocationMount(natal,numeric,{invoke,displayCoordinates:{lat:'31n00',lon:'121e00'}});
    expect(wrong).toContain('经度：120， 纬度：30');
    expect(wrong).not.toContain('经度：121e00， 纬度：31n00');
  });
  it('非整分目标坐标同时保留输入值及真实参与计算的度分',async()=>{
    const {natal,raw,invoke}=setup(oracle.cases[0]);
    const snapshot=await computeRelocationMount(natal,{...raw,relocLat:'51.5074123',relocLon:'-0.1278456'},{invoke});
    expect(invoke.mock.calls[0]![1].params).toMatchObject({relocLat:'51n30',relocLon:'0w07'});
    expect(snapshot).toContain('运算坐标（输入 → 度分）：纬 51.5074123 → 51n30 / 经 -0.1278456 → 0w07');
  });
  it('未明确提供完整有效目标经纬度时不把出生地当成重置地点',async()=>{
    for(const change of [{relocLat:undefined},{relocLon:undefined},{relocLat:''},{relocLon:null},{relocLat:'91n00'},{relocLon:'181e00'},{relocLat:'30e00'}]){
      const {natal,raw,invoke}=setup(oracle.cases[0]);
      await expect(computeRelocationMount(natal,{...raw,...change},{invoke})).rejects.toThrow(/目标|地点|经纬/);
      expect(invoke).not.toHaveBeenCalled();
    }
  });
  it('目标时区无效时拒绝，数值零点与显式出生地均可作为目标',async()=>{
    const {natal,raw,invoke}=setup(oracle.cases[0]);
    await expect(computeRelocationMount(natal,{...raw,relocZone:'+15:00'},{invoke})).rejects.toThrow(/时区/);
    expect(invoke).not.toHaveBeenCalled();
    const zero=setup(oracle.cases[2]);
    await computeRelocationMount(zero.natal,{...zero.raw,relocLat:0,relocLon:0},{invoke:zero.invoke});
    expect(zero.invoke.mock.calls[0]![1].params).toMatchObject({relocLat:'0n00',relocLon:'0e00'});
    const same=setup(oracle.cases[0]);
    await expect(computeRelocationMount(same.natal,{...same.raw,relocLat:same.raw.lat,relocLon:same.raw.lon},{invoke:same.invoke})).rejects.toThrow(/重置|来源/);
    expect(same.invoke.mock.calls[0]![1].params).toMatchObject({relocLat:'30n00',relocLon:'120e00'});
  });
  it('本命时间、地点、时区、分宫制、黄道或本命数据缺失时拒绝计算',async()=>{
    for(const change of [{birth:'1989-01-01 12:04:00'},{lat:'31n00'},{lon:'121e00'},{zone:'+09:00'},{hsys:3},{zodiacal:'Sidereal'},{lat:undefined},{zone:undefined},{hsys:undefined},{zodiacal:undefined}]){
      const {natal,raw,invoke}=setup(oracle.cases[0]);
      natal.result.params={...natal.result.params,...change};
      await expect(computeRelocationMount(natal,raw,{invoke})).rejects.toThrow(/本命|来源/);
      expect(invoke).not.toHaveBeenCalled();
    }
  });
  it('本命界系或其他计算设置变化时要求先重排本命盘',async()=>{
    for(const change of [{termsVariant:1},{strongRecption:1},{topocentricMoon:true}]){
      const {natal,raw,invoke}=setup(oracle.cases[0]);
      if('topocentricMoon' in change) natal.params.topocentricMoon=false;
      await expect(computeRelocationMount(natal,{...raw,...change},{invoke})).rejects.toThrow(/本命|来源/);
      expect(invoke).not.toHaveBeenCalled();
    }
  });
  it('重置回包来源、目标、出生瞬间或星体宫位损坏时拒绝生成正文',async()=>{
    const item=oracle.cases[0];
    const changes=[
      {...item.result,natalLat:'31n00'},
      {...item.result,relocLon:'1w07'},
      {...item.result,chart:{...item.result.chart,params:{...item.result.chart.params,birth:'1991-01-01 12:04:00'}}},
      {...item.result,chart:{...item.result.chart,params:{...item.result.chart.params,zone:'+00:00'}}},
      {...item.result,chart:{...item.result.chart,params:{...item.result.chart.params,lat:'30n00'}}},
      {...item.result,chart:{...item.result.chart,params:{...item.result.chart.params,termsVariant:1}}},
      {...item.result,chart:{...item.result.chart,chart:{...item.result.chart.chart,objects:item.result.chart.chart.objects.filter((o:any)=>o.id!=='Sun')}}},
      {...item.result,chart:{...item.result.chart,chart:{...item.result.chart.chart,houses:item.result.chart.chart.houses.slice(1)}}},
    ];
    for(const response of changes){
      const {natal,raw}=setup(item);
      await expect(computeRelocationMount(natal,raw,{invoke:vi.fn(async()=>response)})).rejects.toThrow(/重置|来源/);
    }
  });
  it('恒星黄道重置回包的岁差制与本命来源不同时拒绝',async()=>{
    const item=oracle.cases[1],{natal,raw}=setup(item);
    const result=structuredClone(item.result);
    result.chart.chart.siderealAyanamsa='fagan';
    await expect(computeRelocationMount(natal,raw,{invoke:vi.fn(async()=>result)})).rejects.toThrow(/重置|来源/);
  });
  it('中断不返回结果，目标设置变化使指纹失效',async()=>{
    const {natal,raw,invoke}=setup(oracle.cases[0]);
    const controller=new AbortController();controller.abort();
    await expect(computeRelocationMount(natal,raw,{invoke,signal:controller.signal})).rejects.toThrow(/取消/);
    expect(invoke).not.toHaveBeenCalled();
    const source:any={...natal,settings:{relocation:{...oracle.cases[0].target}}};
    const original=relocationMountSettingsFingerprint(source,['relocation']);
    source.settings.relocation.relocLon='151e12';
    expect(relocationMountSettingsFingerprint(source,['relocation'])).not.toBe(original);
    source.settings.relocation.relocZone='+10:00';
    expect(relocationMountSettingsFingerprint(source,['relocation'])).not.toBe(original);
    expect(relocationMountSettingsFingerprint(source,['bazi'])).toBeNull();
  });
});
