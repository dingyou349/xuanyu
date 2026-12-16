import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {calculateChartNative} from "../src/platform/tauriBridge";
import {
  CALCULATE_PARAM_KEYS,
  sanitizeCalculateBody,
} from "../src/platform/calculateContractParams";
import { buildBaZiNativeRecalculateParams } from "../src/renderers/bazi/settings/baziCalculationInput";
import { DEFAULT_BAZI_OPT } from "../src/renderers/bazi/settings/baziSettingsConstants";
import { manticCastOptions } from "../src/platform/manticCastOptions";

/**
 * `/api/v1/calculate` 与 `/charts/calculate` 是**同一份严格契约**：
 * params 只接受 date/time/zone/latitude/longitude/gender/hsys/zodiacal + 该 kind 声明过的 options，
 * 多一个键后端就整体 400「请求参数不正确」（rust/xuanyu-contract/src/lib.rs:364 only_fields）。
 *
 * 回归背景：星运各面板把 `buildVerifiedAstroRadix()` 的富参数（lat/lon/birth/siderealAyanamsa/
 * userAyan*…）原样交给 calculateChartNative，网页模式下这些键没被裁剪 → 恒星推运页签直接报
 * 「本地计算服务不可用（calculate_chart：请求参数不正确）」，星运基准盘加载也被静默吞掉。
 */
const fetchMock=vi.fn();
const reply=(body:unknown,status=200)=>Promise.resolve({
  ok:status>=200&&status<300,status,json:async()=>body,
} as Response);

/** 星运面板实际会传进来的富参数（buildVerifiedAstroRadix 的输出形状）。 */
const richAstroParams={
  date:"2005/08/14",
  time:"18:35:00",
  zone:"+08:00",
  lat:"28.4676",
  lon:"119.9228",
  latitude:28.4676,
  longitude:119.9228,
  gender:"female",
  cityName:"杭州",
  place:"杭州",
  hsys:1,
  zodiacal:0,
  siderealAyanamsa:"lahiri",
  userAyanT0:0,
  userAyanDeg:0,
  birth:"2005/08/14 18:35:00",
};

beforeEach(()=>{
  vi.stubGlobal("fetch",fetchMock);
  if(typeof window!=="undefined"){
    delete (window as any).__TAURI_INTERNALS__;
    delete (window as any).__TAURI__;
  }
});
afterEach(()=>{
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("计算契约参数收敛 · 单一真值源",()=>{
  it.each(["synastry", "composite"])("%s 保留双方名称、接纳口径和精确坐标选择", kind => {
    const options = { innerName: "甲", secondName: "乙", innerStrongRecption: false, relativeExactCoordinates: true };
    const body = sanitizeCalculateBody({ kind, params: { ...richAstroParams, options: { ...options, unused: 1 } } }) as { params: { options: unknown } };
    expect(body.params.options).toEqual(options);
  });

  it("占星分析、推运和黄道释放保留设置和明确指定的计算精度", () => {
    for (const kind of ["analysis", "profection", "solararc", "planetaryarc", "solarreturn", "lunarreturn", "zodiacalrelease"]) {
      const raw = { ...richAstroParams, siderealAyanamsa: "raman", options: {
        termsVariant: 3, aspectIncludeCusps: true, starOrb: 1.5, unrelated: 123,
      }};
      const body = sanitizeCalculateBody({ kind, params: raw }) as {params: {options: Record<string, unknown>}};
      expect(body.params.options).toMatchObject({
        termsVariant: 3, aspectIncludeCusps: 1, starOrb: 1.5, siderealAyanamsa: "raman",
      });
      expect(body.params.options).not.toHaveProperty("unrelated");
    }
    const zr = sanitizeCalculateBody({ kind: "zodiacalrelease", params: {
      ...richAstroParams, lat: 39.9013, lon: -160.65445,
      latitude: 39.9013, longitude: -160.65445,
      options: { startSign: "Pars Fortuna", stopLevelIdx: 0 },
    } }) as {params: {options: Record<string, unknown>}};
    expect(zr.params.options).toMatchObject({ startSign: "Pars Fortuna", stopLevelIdx: 0, exactCoordinates: true });
  });
  it.each(["taixuan", "jingjue"])("%s 新盘生成种子并保留显式的零种子", kind => {
    let nextByte = 0;
    const random = vi.spyOn(globalThis.crypto, "getRandomValues").mockImplementation((target: any) => target.fill(nextByte++));
    try {
      const first = manticCastOptions(kind, {});
      const second = manticCastOptions(kind, {});
      expect(first.seed).toBe(`tr1-${"00".repeat(32)}`);
      expect(second.seed).toBe(`tr1-${"01".repeat(32)}`);
      expect(first.seed).not.toBe(second.seed);
      expect(manticCastOptions(kind, { seed: 0 }).seed).toBe(0);
      expect(random).toHaveBeenCalledTimes(2);
    } finally { random.mockRestore(); }
  });

  it("易卜全局日界只填补未指定的口径，已存盘的开关优先", () => {
    localStorage.setItem("globalSetup", JSON.stringify({ dayBoundary: "after24", lateZiHourMode: "today" }));
    try {
      expect(manticCastOptions("wangji", {})).toEqual({ after23NewDay: false, lateZiHourUseNextDay: false });
      expect(manticCastOptions("wuzhao", { after23NewDay: 1, lateZiHourUseNextDay: "0" })).toEqual({
        after23NewDay: true, lateZiHourUseNextDay: false,
      });
    } finally { localStorage.removeItem("globalSetup"); }
  });
  it.each(["jinkou", "wangji", "wuzhao", "taixuan", "shenyishu"])("%s 保留明确关闭的日界与晚子时选项", kind => {
    const body = sanitizeCalculateBody({ kind, params: { ...richAstroParams, options: {
      after23NewDay: false, lateZiHourUseNextDay: false, unrelated: 1,
    } } }) as { params: { options?: unknown } };
    expect(body.params.options).toEqual({ after23NewDay: false, lateZiHourUseNextDay: false });
  });
  it("三维星盘使用可保存的旧版盘面信封并保留计算选项",async()=>{
    const params={...richAstroParams,options:{center:'mars',includeMoon:true}};
    const result={jd:2450000,center:'mars',bodies:[{id:'Sun',lon:1,lat:0,dist:1}],orbits:{}};
    fetchMock.mockImplementation(async(url: string)=>reply(url.endsWith('/charts/calculate')
      ? {kind:'chart3d',name:'三维样本',params:{...params},coreVersion:'rust-engine',calculatedAt:'2026-01-01T00:00:00Z',result}
      : {kind:'chart3d',name:'三维样本',params:{...params},engineVersion:'0.1',calculatedAt:'2026-01-01T00:00:00Z',result}));
    const chart=await calculateChartNative<any>({kind:'chart3d',name:'三维样本',params,contractChart3d:true});
    const [url,init]=fetchMock.mock.calls[0] as [string,RequestInit];
    expect(url).toBe('/api/v1/charts/calculate');
    expect(JSON.parse(String(init.body)).params.options).toEqual({center:'mars',includeMoon:true});
    expect(chart).toMatchObject({coreVersion:'rust-engine',result});
  });
  it("戴维森伙伴坐标经相同的度分规则归一化，缺少所请求的盘时拒绝成功",async()=>{
    const input={...richAstroParams,davison:{date:'2000-01-01',time:'00:00:00',zone:'-04:00',latitude:35.308,longitude:-158.799}};
    fetchMock.mockImplementation(async()=>reply({response:{ResultCode:0,Result:{midpoints:[],davison:{points:[{id:'Sun',lon:1}],angles:{}}}}}));
    await calculateChartNative({kind:'germany',name:'戴维森',params:input,fullGermany:true});
    const sent=JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
    expect(sent.params.davison).toMatchObject({lat:'35n18',lon:'158w48'});
    expect(sent.params.davison).not.toHaveProperty('latitude');
    expect(input.davison).toHaveProperty('latitude',35.308);
    fetchMock.mockImplementation(async()=>reply({response:{ResultCode:0,Result:{midpoints:[],davisonError:'缺少伙伴'}}}));
    await expect(calculateChartNative({kind:'germany',name:'戴维森',params:input,fullGermany:true})).rejects.toThrow('缺少伙伴');
  });
  it("完整量化盘通过 PC 通道保留中点坐标选项，并拒绝缺失的坐标结果",async()=>{
    const input={...richAstroParams,mpCoord:'ra',hsys:13,zodiacal:1,siderealAyanamsa:'raman'};
    const result={midpoints:[],coordMidpoints:{coord:'ra',midpoints:[{idA:'Sun',idB:'Moon',value:45}],contacts:[]}};
    fetchMock.mockImplementation(async()=>reply({response:{ResultCode:0,Result:result}}));
    const chart=await calculateChartNative<{result:unknown;params:unknown}>({kind:'germany',name:'量化盘',params:input,fullGermany:true} as any);
    const [url,init]=fetchMock.mock.calls[0] as [string,RequestInit];
    expect(url).toBe('/api/v1/pc/operations');
    expect(JSON.parse(String(init.body))).toMatchObject({version:1,operation:'astro.germany',params:{
      mpCoord:'ra',hsys:13,zodiacal:1,siderealAyanamsa:'raman',lat:'28n28',lon:'119e55'}});
    expect(chart.result).toEqual(result);
    expect(chart.params).toEqual(input);
    fetchMock.mockImplementation(async()=>reply({response:{ResultCode:0,Result:{midpoints:[]}}}));
    await expect(calculateChartNative({kind:'germany',name:'量化盘',params:input,fullGermany:true} as any))
      .rejects.toThrow('没有返回请求的中点坐标');
  });
  it("星运完整本命排盘经 PC 通道保留岁差及出生坐标，并向调用方保留原输入",async()=>{
    const input={...richAstroParams,zodiacal:1,siderealAyanamsa:'raman',
      lat:'30n00',lon:'120e00',latitude:'30n00',longitude:'120e00',
      options:{date:'1990/01/01',siderealAyanamsa:'lahiri'}};
    const result={params:{zodiacal:'Sidereal',siderealAyanamsa:'raman'},
      chart:{objects:[{id:'Sun',lon:258.2}]}};
    fetchMock.mockImplementation(async()=>reply({response:{ResultCode:0,Result:result}}));
    const chart=await calculateChartNative<{result:unknown;params:unknown;sourceCoordinates:unknown}>({kind:'astrology',name:'基准盘',params:input,fullAstrology:true} as any);
    const [url,init]=fetchMock.mock.calls[0] as [string,RequestInit];
    const request=JSON.parse(String(init.body));
    expect(url).toBe('/api/v1/pc/operations');
    expect(request).toMatchObject({version:1,operation:'astro.chart',params:{
      date:'2005/08/14',lat:'30n00',lon:'120e00',zodiacal:1,siderealAyanamsa:'raman'}});
    expect(request.params).not.toHaveProperty('options');
    expect(chart.params).toEqual({...input,latitude:30,longitude:120,
      options:{...input.options,lat:'30n00',lon:'120e00',latitude:30,longitude:120}});
    expect(chart.sourceCoordinates).toEqual({lat:'30n00',lon:'120e00'});
    expect(chart.result).toEqual(result);
  });
  it('完整盘传递自定义岁差参数及十进制坐标，缺失或不匹配结果时拒绝成功',async()=>{
    const input={...richAstroParams,lat:'-33.87',lon:'151.21',latitude:'-33.87',longitude:'151.21',
      zodiacal:1,siderealAyanamsa:'user',userAyanT0:2451545,userAyanDeg:23.75};
    fetchMock.mockImplementation(async()=>reply({response:{ResultCode:0,Result:{
      params:{zodiacal:'Sidereal',siderealAyanamsa:'user'},chart:{objects:[{id:'Sun',lon:1}]}}}}));
    await calculateChartNative({kind:'astrology',name:'自定义',params:input,fullAstrology:true} as any);
    const request=JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
    expect(request.params).toMatchObject({lat:'33s52',lon:'151e13',siderealAyanamsa:'user',
      userAyanT0:2451545,userAyanDeg:23.75});
    fetchMock.mockImplementation(async()=>reply({response:{ResultCode:0,Result:{
      params:{zodiacal:'Sidereal',siderealAyanamsa:'lahiri'},chart:{objects:[{id:'Sun',lon:1}]}}}}));
    await expect(calculateChartNative({kind:'astrology',name:'自定义',params:input,fullAstrology:true} as any)).rejects.toThrow();
  });
  it('星运完整基准盘默认采用上升安命，并保留明确选择的命度法',async()=>{
    fetchMock.mockImplementation(async()=>reply({response:{ResultCode:0,Result:{
      params:{zodiacal:'Tropical'},chart:{objects:[{id:'Sun',lon:1}]}}}}));
    await calculateChartNative({kind:'astrology',name:'默认',params:richAstroParams,fullAstrology:true});
    let request=JSON.parse(String((fetchMock.mock.calls.at(-1)![1] as RequestInit).body));
    expect(request.params.guolaoLifeMode).toBe('asc');
    await calculateChartNative({kind:'astrology',name:'赤黄转换',params:{...richAstroParams,guolaoLifeMode:'cotrans'},fullAstrology:true});
    request=JSON.parse(String((fetchMock.mock.calls.at(-1)![1] as RequestInit).body));
    expect(request.params.guolaoLifeMode).toBe('cotrans');
  });
  it("星运本命编辑器的十进制经纬度字符串转为契约数字，保留零和负数",async()=>{
    fetchMock.mockImplementation(async()=>reply({result:{chart:{objects:[{id:'Sun',lon:1}]}}}));
    await calculateChartNative({kind:'astrology',name:'t',params:{...richAstroParams,latitude:'0',longitude:'-119.3166666667'}});
    const body=JSON.parse(String((fetchMock.mock.calls[0][1] as RequestInit).body));
    expect(body.params.latitude).toBe(0);
    expect(body.params.longitude).toBe(-119.3166666667);
    const invalid=sanitizeCalculateBody({kind:'astrology',params:{...richAstroParams,latitude:'not-a-coordinate'}}) as any;
    expect(invalid.params.latitude).toBe('not-a-coordinate');
  });
  it("印占面板的分盘、大运与流派补丁经 HTTP 保留，字典以 JSON 传入真实引擎",()=>{
    const body=sanitizeCalculateBody({kind:"india",params:{...richAstroParams,
      chartnum:9,dashaSystem:"yogini",vargaVariant:{5:"parashara"},dashaVariants:{deeptadiKhala:"debilitation"},
      unrelated:"discard",options:{dashaYearLength:360}}}) as any;
    expect(body.params.options).toEqual({chartnum:9,dashaSystem:"yogini",dashaYearLength:360,
      vargaVariant:'{"5":"parashara"}',dashaVariants:'{"deeptadiKhala":"debilitation"}'});
    expect(body.params).not.toHaveProperty("unrelated");
  });
  it.each([
    ["zichu", true, true],
    ["zichuToday", true, false],
    ["yezi", false, true],
    ["zizheng", false, false],
  ] as const)("八字重排 %s 按 HTTP 契约发送布尔日界，并保留原生参数", (ziHourMode, after23NewDay, lateZiHourUseNextDay) => {
    const fields = { date: "1990-05-18", time: "16:30:25", zone: "+08:00", cityName: "北京", latitude: 39.9, longitude: 116.4 };
    const params = buildBaZiNativeRecalculateParams({}, fields, { ...DEFAULT_BAZI_OPT, ziHourMode });
    const body = sanitizeCalculateBody({ kind: "bazi", name: "重排样例", params }) as any;
    expect(body.params.options).toEqual({ timeAlg: DEFAULT_BAZI_OPT.timeAlg, after23NewDay, lateZiHourUseNextDay });
    expect(params.options.after23NewDay).toBe(Number(after23NewDay));
    expect(params.options.lateZiHourUseNextDay).toBe(Number(lateZiHourUseNextDay));
  });
  it("网页路径只上送白名单八键：lat/lon/birth/ayanamsa 等一律裁掉",async()=>{
    fetchMock.mockImplementation(async()=>reply({result:{chart:{objects:[{id:"Sun",lon:1}]}}}));
    await calculateChartNative({kind:"astrology",name:"星运本命基准盘",params:{...richAstroParams}});

    const [url,init]=fetchMock.mock.calls[0] as [string,RequestInit];
    expect(url).toBe("/api/v1/calculate");
    const body=JSON.parse(String(init.body));
    expect(Object.keys(body.params).sort()).toEqual([...CALCULATE_PARAM_KEYS].sort());
    for(const dropped of ["lat","lon","birth","cityName","place","siderealAyanamsa","userAyanT0","userAyanDeg"]){
      expect(body.params,`${dropped} 不该出现在契约请求里`).not.toHaveProperty(dropped);
    }
    expect(body.params.gender).toBe("female");
    expect(body.kind).toBe("astrology");
    expect(body.name).toBe("星运本命基准盘");
  });

  it("astrology 未声明 optionFields → options 整包丢弃（否则后端也判 400）",()=>{
    const body=sanitizeCalculateBody({
      kind:"astrology",
      name:"t",
      params:{...richAstroParams,options:{date:"2005/08/14",siderealAyanamsa:"lahiri"}},
    }) as any;
    expect(body.params.options).toBeUndefined();
  });

  it("声明过 optionFields 的 kind → 只保留声明过的键，其余仍在 params 白名单内",()=>{
    const body=sanitizeCalculateBody({
      kind:"secondary",
      name:"t",
      params:{date:"2005/08/14",time:"18:35:00",zone:"+08:00",latitude:28.4676,longitude:119.9228,
        gender:"male",hsys:1,zodiacal:0,lat:"28.4676",
        options:{targetDate:"2026/10/29",targetTime:"12:00:00",bogusKey:1}},
    }) as any;
    expect(body.params.lat).toBeUndefined();
    expect(body.params.options).toEqual({targetDate:"2026/10/29",targetTime:"12:00:00"});
  });

  it("gender 归一化与空值裁剪沿用既有口径",()=>{
    const body=sanitizeCalculateBody({
      kind:"astrology",name:"t",
      params:{date:"2005/08/14",time:"18:35:00",zone:"+08:00",latitude:28.4676,longitude:119.9228,
        gender:"坤造",hsys:1,zodiacal:0,cityName:""},
    }) as any;
    expect(body.params.gender).toBe("female");
    expect(body.params).not.toHaveProperty("cityName");
  });

  it("date 归一成 ISO、time 补足到秒：契约 check_date 要求第 5/8 位是 '-'",()=>{
    const body=sanitizeCalculateBody({
      kind:"astrology",name:"t",
      params:{...richAstroParams,date:"2005/08/14",time:"18:35"},
    }) as any;
    expect(body.params.date).toBe("2005-08-14");
    expect(body.params.time).toBe("18:35:00");
    // 已是 ISO 的原样保留，不重复改写
    const already=sanitizeCalculateBody({
      kind:"astrology",name:"t",
      params:{...richAstroParams,date:"2005-08-14",time:"18:35:00"},
    }) as any;
    expect(already.params.date).toBe("2005-08-14");
    expect(already.params.time).toBe("18:35:00");
  });

  it("裁剪是纯函数：不改动调用方传入的 params（面板之间共享同一份 radix 对象）",()=>{
    const params={...richAstroParams};
    const before=JSON.stringify(params);
    sanitizeCalculateBody({kind:"astrology",name:"t",params});
    expect(JSON.stringify(params)).toBe(before);
  });
});
