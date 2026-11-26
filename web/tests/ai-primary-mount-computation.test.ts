import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';
import {computePrimaryDirectMount, computePrimaryDirChartMount, primaryMountSettingsFingerprint} from '../src/ai/primaryMountComputation';
import oracle from './fixtures/ai-primary-mount-v313-oracle.json';
import chartOracle from './fixtures/ai-primary-chart-mount-v313-oracle.json';

type NativeRequest = {method:string; params:Record<string, any>};

function setup(item: any) {
  const params = {...item.chartObj.params, date:'1990-01-01', time:'12:00:00'};
  const natal = {params, result:{params, chart:item.chartObj.chart}};
  const settings = {...params, ...item.options};
  const invoke = vi.fn(async (_endpoint:string, _payload:NativeRequest) => ({pd: structuredClone(item.rows)}));
  return {natal, settings, invoke};
}

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); vi.useFakeTimers(); vi.setSystemTime(new Date(oracle.frozenNow)); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('主限法表格按命盘自动重算', () => {
  it.each(oracle.cases)('$id 输出与参考端完整正文一致', async item => {
    const {natal,settings,invoke} = setup(item);
    const result = await computePrimaryDirectMount(natal, settings, {invoke});
    expect(result).toBe(item.expected);
    expect(invoke).toHaveBeenCalledOnce();
    expect(invoke.mock.calls[0]![1]).toMatchObject({method:'primary_direction', params:{
      date:'1990/01/01',time:'12:00:00',zone:'+08:00',
      pdYears:100,pdMethod:item.options.pdMethod,pdProjection:item.options.pdProjection,
      pdFrame:item.options.pdFrame,pdtype:item.options.pdtype,pdDirect:item.options.pdDirect,
      pdConverse:item.options.pdConverse,pdTimeKey:item.options.pdTimeKey,
    }});
  });
  it('配置中的扩展项与自定义钥匙传入真实计算', async () => {
    const item = oracle.cases.find(c=>c.id==='configured')!;
    const {natal,settings,invoke} = setup(item);
    await computePrimaryDirectMount(natal, settings, {invoke});
    expect(invoke.mock.calls[0]![1].params).toMatchObject({pdAspectSide:2,pdTradConverse:0,pdIgnoreSigLat:1,
      pdIgnorePromLat:1,pdLunarParallax:1,pdTruePosition:1,pdSolarArcRegressive:1,pdYearDays:1,
      pdPromAspectLat:3,pdTimeKeyCustom:0.9,pdSignificators:['Desc','Cusps'],pdPromissorTypes:['stars']});
  });
  it('界限框架的自定义界表即使未勾界迫星也送到原生计算', async () => {
    const {natal,settings,invoke} = setup(oracle.cases[0]);
    const day = Array.from({length:12},()=>[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]]);
    await computePrimaryDirectMount(natal, {...settings,pdtype:0,pdTerms:0,pdFramework:'bounds',termsVariant:4,customTermsDay:day}, {invoke});
    expect(invoke.mock.calls[0]![1].params.customTermsDay).toEqual(day);
    expect(invoke.mock.calls[0]![1].params.customTermsNight).toBeNull();
  });
  it('坏返回与中断不会被当作成功的空表', async () => {
    const {natal,settings,invoke} = setup(oracle.cases[0]);
    invoke.mockResolvedValueOnce({} as any);
    await expect(computePrimaryDirectMount(natal,settings,{invoke})).rejects.toThrow(/主限/);
    invoke.mockResolvedValueOnce({pd:[[null,'N_Sun_0','N_MC_0','Z','2026-01-01']]} as any);
    await expect(computePrimaryDirectMount(natal,settings,{invoke})).rejects.toThrow(/主限/);
    const controller = new AbortController(); controller.abort();
    await expect(computePrimaryDirectMount(natal,settings,{invoke,signal:controller.signal})).rejects.toThrow(/取消/);
  });
  it('设置和导出分钟变化均形成新的指纹', () => {
    const {natal,settings} = setup(oracle.cases[0]);
    const source={...natal,settings:{primarydirect:settings}};
    const first=primaryMountSettingsFingerprint(source,['primarydirect']);
    source.settings.primarydirect.pdYears=50;
    expect(primaryMountSettingsFingerprint(source,['primarydirect'])).not.toBe(first);
    const changed=primaryMountSettingsFingerprint(source,['primarydirect']);
    vi.advanceTimersByTime(60_000);
    expect(primaryMountSettingsFingerprint(source,['primarydirect'])).not.toBe(changed);
    expect(primaryMountSettingsFingerprint(source,['bazi'])).toBeNull();
  });
  it('本命回包来自另一出生时间时拒绝重算', async () => {
    const {natal,settings,invoke} = setup(oracle.cases[0]);
    natal.result.params = {...natal.result.params,birth:'1989-01-01 12:00:00',date:'1989-01-01'};
    await expect(computePrimaryDirectMount(natal,settings,{invoke})).rejects.toThrow(/本命/);
    expect(invoke).not.toHaveBeenCalled();
  });
  it('本命回包缺失时间元数据不借用请求字段冒充来源', async () => {
    const {natal,settings,invoke} = setup(oracle.cases[0]);
    natal.result.params = {...natal.result.params,birth:undefined,date:undefined,time:undefined};
    await expect(computePrimaryDirectMount(natal,settings,{invoke})).rejects.toThrow(/本命/);
    expect(invoke).not.toHaveBeenCalled();
  });
  it('本命回包显示出生时刻与所选来源不同时拒绝', async () => {
    const {natal,settings,invoke}=setup(oracle.cases[0]);
    natal.result.params={...natal.result.params,birth:'1989-01-01 12:00:00'};
    await expect(computePrimaryDirectMount(natal,settings,{invoke})).rejects.toThrow(/本命/);
    expect(invoke).not.toHaveBeenCalled();
  });
  it('本命回包地点、时区、宫制或黄道模式不匹配时拒绝计算', async () => {
    const changes = [
      {zone:'+09:00'}, {lat:'32n14'}, {lon:'120e28'}, {hsys:1}, {zodiacal:'Sidereal'},
      {lat:undefined,latitude:undefined}, {lon:undefined,longitude:undefined}, {zone:undefined},
    ];
    for(const change of changes){
      const {natal,settings,invoke}=setup(oracle.cases[0]);
      natal.result.params={...natal.result.params,...change};
      await expect(computePrimaryDirectMount(natal,settings,{invoke})).rejects.toThrow(/本命/);
      expect(invoke).not.toHaveBeenCalled();
    }
  });
  it('出生日期、经纬度和时区的等价写法保留同一本命来源', async () => {
    const {natal,settings,invoke}=setup(oracle.cases[0]);
    await computePrimaryDirectMount(natal,{...settings,date:'1990/01/01',zone:'+0800',
      lat:31+14/60,lon:121+28/60},{invoke});
    expect(invoke).toHaveBeenCalledOnce();
  });
  it('公元前出生日期以负纪元存储时与带负号日期代表同一来源', async () => {
    const {natal,settings,invoke}=setup(oracle.cases[0]);
    const birth={...natal.params,birth:'0044-03-15 12:00:00',date:'0044-03-15',ad:-1};
    natal.params=birth;
    natal.result.params={...birth};
    await computePrimaryDirectMount(natal,{...settings,...birth},{invoke});
    expect(invoke.mock.calls[0]![1].params.date).toBe('-0044/03/15');
  });
  it('公元前和公元后的相同日期不会被误认为同一本命', async () => {
    const {natal,settings,invoke}=setup(oracle.cases[0]);
    const birth={...natal.params,birth:'0044-03-15 12:00:00',date:'0044-03-15',ad:-1};
    natal.params=birth;
    natal.result.params={...birth,ad:1};
    await expect(computePrimaryDirectMount(natal,{...settings,...birth},{invoke})).rejects.toThrow(/本命/);
    expect(invoke).not.toHaveBeenCalled();
  });
});

describe('主限法盘按命盘自动重算', () => {
  it.each(chartOracle.cases)('$id 输出与参考无头盘完整正文一致', async item => {
    const p=item.chartObj.params;
    const [date,time]=p.birth.split(' ');
    const natal={params:{...p,date,time},result:item.chartObj};
    const settings={...p,...item.options};
    const invoke=vi.fn(async (_endpoint:string, _payload:NativeRequest)=>structuredClone(item.dirChart));
    const text=await computePrimaryDirChartMount(natal,settings,{invoke});
    expect(text).toBe(item.expected);
    expect(invoke).toHaveBeenCalledOnce();
    expect(invoke.mock.calls[0]![1]).toMatchObject({method:'primary_directed_chart',params:{
      datetime:item.referenceRequest.datetime,dirZone:item.referenceRequest.dirZone,direction:item.referenceRequest.direction,
      pdFrame:item.referenceRequest.pdFrame,pdProjection:item.referenceRequest.pdProjection,pdTimeKey:item.referenceRequest.pdTimeKey,
    }});
  });
  it('不完整外圈盘不能伪装成完整结果', async () => {
    const item=chartOracle.cases[0],p=item.chartObj.params,[date,time]=p.birth.split(' ');
    const natal={params:{...p,date,time},result:item.chartObj};
    const invoke=vi.fn(async()=>({date:'2000-01-02 12:34:56',arc:4.25,chart:{objects:[],houses:[]}}));
    await expect(computePrimaryDirChartMount(natal,p,{invoke})).rejects.toThrow(/主限法盘/);
  });
  it('拒绝另一时间、地点、方向或缺失角度和宫头的外圈', async () => {
    const item=chartOracle.cases[1],p=item.chartObj.params,[date,time]=p.birth.split(' ');
    const natal={params:{...p,date,time},result:item.chartObj};
    const source={...p,...item.options};
    const responses=[
      {...item.dirChart,date:'2030-08-20 12:15:00'},
      {...item.dirChart,pos:{...item.dirChart.pos,lon:item.dirChart.pos.lon+1}},
      {...item.dirChart,converse:false},
      {...item.dirChart,arc:null},
      {...item.dirChart,pos:{lat:null,lon:null}},
      {...item.dirChart,chart:{...item.dirChart.chart,objects:item.dirChart.chart.objects.filter((o:any)=>o.id!=='Sun')}},
      {...item.dirChart,chart:{...item.dirChart.chart,houses:item.dirChart.chart.houses.slice(1)}},
    ];
    for(const response of responses){
      await expect(computePrimaryDirChartMount(natal,source,{invoke:vi.fn(async()=>response)})).rejects.toThrow(/主限法盘/);
    }
  });
  it('无效目标时间或不匹配的本命回包不触发外圈计算', async () => {
    const item=chartOracle.cases[0],p=item.chartObj.params,[date,time]=p.birth.split(' ');
    const natal={params:{...p,date,time},result:item.chartObj};
    const invoke=vi.fn();
    await expect(computePrimaryDirChartMount(natal,{...p,datetime:'2030-02-30 12:00:00'},{invoke})).rejects.toThrow(/时间/);
    const wrong={...natal,result:{...item.chartObj,params:{...p,birth:'1999-01-01 12:34:56'}}};
    await expect(computePrimaryDirChartMount(wrong,p,{invoke})).rejects.toThrow(/本命/);
    expect(invoke).not.toHaveBeenCalled();
  });
  it('时间、方向和宫制变更使盘的指纹失效', () => {
    const item=chartOracle.cases[0],p=item.chartObj.params,[date,time]=p.birth.split(' ');
    const source={params:{...p,date,time},settings:{primarydirchart:{}}};
    const first=primaryMountSettingsFingerprint(source,['primarydirchart']);
    source.settings.primarydirchart={datetime:'2030-08-20 10:15:00',direction:'converse',pdFrame:'koch'};
    expect(primaryMountSettingsFingerprint(source,['primarydirchart'])).not.toBe(first);
  });
  it('自定义界表和本命回包设置变化也使表格指纹失效', () => {
    const {natal} = setup(oracle.cases[0]);
    const day = Array.from({length:12},()=>[['jupiter',6],['venus',6],['mercury',6],['mars',6],['saturn',6]]);
    const source:any={...natal,settings:{primarydirect:{termsVariant:4,pdFramework:'bounds'}}};
    localStorage.setItem('horosa.astro.customTerms.v1',JSON.stringify(day));
    const first=primaryMountSettingsFingerprint(source,['primarydirect']);
    day[0]=[['jupiter',5],['venus',7],['mercury',6],['mars',6],['saturn',6]];
    localStorage.setItem('horosa.astro.customTerms.v1',JSON.stringify(day));
    const changed=primaryMountSettingsFingerprint(source,['primarydirect']);
    expect(changed).not.toBe(first);
    source.result.params={...source.result.params,pdYears:47};
    expect(primaryMountSettingsFingerprint(source,['primarydirect'])).not.toBe(changed);
  });
});
