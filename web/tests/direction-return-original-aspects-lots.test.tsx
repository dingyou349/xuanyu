import {waitForReturnView,changeReturnView,returnViewOptionsCount} from './helpers/returnV3132';
import React from "react";
import {afterEach,beforeEach,describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent,waitFor,cleanup} from "@testing-library/react";
import {originalReturnCrossAspects,originalChartPoints,originalChartLots} from
 "../src/direction/astroReturnOriginalData";
import {AstroSolarLunarReturnOriginalPanel} from
 "../src/direction/AstroSolarLunarReturnOriginalPanel";
import {invokeUniversalBackendRpc,isTauri} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(()=>true),invokeUniversalBackendRpc:vi.fn(),calculateChartNative:vi.fn()
}));
vi.mock("../src/renderers/AstroWheel",()=>({
 AstroWheel:()=>React.createElement("div",{"data-testid":"genuine-astro-wheel"})
}));
const natal={params:{date:"1990/02/28",time:"23:31:00",zone:"+08:00",lat:0,lon:0},
 result:{chart:{objects:[{id:"Sun",lon:359.8},{id:"Moon",lon:89.9},
  {id:"Asc",lon:1}],houses:[]},
 lots:[{id:"Pars Spirit",lon:13.005,house:"House1"},
  {id:"Pars Victory",lon:126.002,house:"House5"}]}};
// 契约层回包：返照盘与阿拉伯点都在 dirChart 里，没有 jd/residual/returnParams。
const sideOf=(sunLon:number,lots:any[],date:string)=>({
 date,pos:{lat:0,lon:0},
 chart:{objects:[{id:"Sun",lon:sunLon}],aspects:sunLon===0.2?[{directId:"Sun",objects:[{natalId:"Moon",aspect:90,delta:0.3}]}]:[]},
 dirParams:{date:date.slice(0,10),time:date.slice(11),zone:"+08:00"},
 lots,
 dirChart:{params:{},chart:{objects:[{id:"Sun",lon:sunLon}],houses:[]},lots,aspects:{}}
});
const result={
 ...sideOf(0.2,[{id:"Pars Spirit",lon:78.123456,house:"House3"},
  {id:"Pars Victory",lon:142.246813,house:"House6"}],"2026-10-14 13:00:00")
};
beforeEach(()=>{
 vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(result);
});
afterEach(()=>{cleanup();vi.clearAllMocks();});
describe("Windows PerPredict.getAspects / getPars 原版返照数据",()=>{
 it("0°/360° 跨界合相按最短分离角判定；容许度严格小于而非小于等于",()=>{
  expect(originalReturnCrossAspects([{id:"Sun",lon:359.8}],
   [{id:"Sun",lon:0.2}],0.5)).toEqual([{
    a:"Sun",b:"Sun",degree:0,label:"☌ 合",error:expect.closeTo(0.4,7)
   }]);
  expect(originalReturnCrossAspects([{id:"Sun",lon:359.5}],
   [{id:"Sun",lon:0.5}],1)).toHaveLength(0);
 });
 it("五大相位采用原版 0、60、90、120、180 顺序；同对星体只输出首个成立相位",()=>{
  const angles=[0,60,90,120,180];
  for(const degree of angles){
   const r=originalReturnCrossAspects([{id:"Sun",lon:0}],
    [{id:"Moon",lon:degree+0.125}],1);
   expect(r).toHaveLength(1);
   expect(r[0].degree).toBe(degree);
   expect(r[0].error).toBeCloseTo(0.125,8);
  }
  expect(originalReturnCrossAspects([{id:"Sun",lon:0}],
   [{id:"Moon",lon:61}],1)).toHaveLength(0);
 });
 it("0 容许度切换原版各星平均ORB，角度点自身 ORB=0，不凭空放宽",()=>{
  expect(originalReturnCrossAspects([{id:"Mars",lon:10}],
   [{id:"Sun",lon:0}],0)[0]?.degree).toBe(0); // (8+15)/2=11.5
  expect(originalReturnCrossAspects([{id:"Mars",lon:11.5}],
   [{id:"Sun",lon:0}],0)).toHaveLength(0);
  expect(originalReturnCrossAspects([{id:"MC",lon:10}],
   [{id:"Asc",lon:10}],0)).toHaveLength(0);
 });
 it("原版不截断前80条，保留通过验证的全部独立交角",()=>{
  const bodies=Array.from({length:10},()=>({id:"Sun",lon:0}));
  expect(originalReturnCrossAspects(bodies,bodies,1)).toHaveLength(100);
 });
 it("星体与额外阿拉伯点分开：漏经度、NaN、字符串零不制造错误星体",()=>{
  const x={result:{chart:{objects:[
   {id:"Sun",lon:0},{id:"Moon",lon:"0"},{id:"Mars",lon:null},
   {id:"Venus",lon:NaN},{id:"Asc",lon:45},{id:"Pars Spirit",lon:90}]},
   lots:[{id:"Pars Spirit",lon:25.501,house:"House2"},
    {id:"Pars Life",lon:101.25,house:"House4"},
    {id:"Pars Death",lon:null},{id:"Mars",lon:20}]}};
  expect(originalChartPoints(x).map(x=>x.id)).toEqual(["Sun","Asc"]);
  expect(originalChartLots(x).map(x=>x.id)).toEqual(["Pars Spirit","Pars Life"]);
 });
 it("真实返回盘的阿拉伯点黄经、落宫和来源能按本命与返照分开显示",async()=>{
  render(<AstroSolarLunarReturnOriginalPanel type="solar" chart={natal}/>);
  await waitForReturnView("返照盘");
  expect(screen.queryByRole("table",{name:"返照本命真实阿拉伯点经度表"})).toBeNull();
  fireEvent.click(screen.getByRole("checkbox",{name:"显示返照阿拉伯点"}));
  const rows=screen.getByRole("table",{name:"返照本命真实阿拉伯点经度表"});
  expect(rows.querySelectorAll("tbody tr")).toHaveLength(4);
  expect(rows.textContent).toContain("78.123456°");
  expect(rows.textContent).toContain("13.005000°");
  expect(rows.textContent).toContain("House3");
  expect(rows.textContent).toContain("原命盘");
  expect(rows.textContent).toContain("返照盘");
  expect(screen.getByRole("table",{name:"真实返照本命相位"})).toBeTruthy();
 });
 it("月返照有第二次原生结果时展示三份独立阿拉伯点，不能拷贝第一盘替代",async()=>{
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,lots:[
   {id:"Pars Spirit",lon:78.123456,house:"House9"}],
   secLuneReturn:sideOf(0,[{id:"Pars Spirit",lon:333.333333,house:"House9"}],
    "2026-10-28 10:10:00")});
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>);
  await waitFor(()=>expect(returnViewOptionsCount()).toBe(5));
  fireEvent.click(screen.getByRole("checkbox",{name:"显示返照阿拉伯点"}));
  const text=screen.getByRole("table",{name:"返照本命真实阿拉伯点经度表"}).textContent;
  expect(text).toContain("333.333333°");
  expect(text).toContain("78.123456°");
  expect(text).toContain("第二返照盘");
 });
 it("切换第二返照页签时星体表使用第二盘，相位列表保留参考端的首次月返照",async()=>{
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({...result,
   secLuneReturn:sideOf(195,[],"2026-10-28 10:10:00")});
  render(<AstroSolarLunarReturnOriginalPanel type="lunar" chart={natal}/>);
  await waitFor(()=>expect(returnViewOptionsCount()).toBe(5));
  const table=screen.getByRole("table",{name:"原生返照星体黄经表"});
  expect(table.textContent).toContain("0.20000°");
  expect(screen.getByRole("table",{name:"真实返照本命相位"}).querySelectorAll("tbody tr")).toHaveLength(1);
  changeReturnView("第二返照对比盘");
  expect(table.textContent).toContain("195.00000°");
  expect(screen.getByRole("table",{name:"真实返照本命相位"}).querySelectorAll("tbody tr")).toHaveLength(1);
  changeReturnView("返照盘");
  expect(table.textContent).toContain("0.20000°");
 });
});
