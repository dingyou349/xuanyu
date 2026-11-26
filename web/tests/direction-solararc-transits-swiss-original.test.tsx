import {beforeEach,describe,expect,it,vi} from "vitest";
import React from "react";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {AstroTrueSolarArcTransitPanel} from "../src/direction/AstroTrueSolarArcTransitPanel";
const state=vi.hoisted(()=>({tauri:true,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({isTauri:()=>state.tauri,invokeUniversalBackendRpc:state.invoke}));

/**
 * task-109 金标形状（rust/server-rs/tests/endpoints/predict-native.json.gz，case b01-t0-solar_arc /
 * b01-t0-transits）。本文件所有样本字段名与层级都对齐金标，扁平 positions/aspectsToNatal 不再作为主样本。
 * 实测真值：太阳弧 Moon 推运 lon 6.1768149161846395、本命 328.7886292810519 ⇒ 弧角 37.38818563513274°，
 * 31 个同 id 点极差 < 1e-13（整体旋转），故面板取中位数作为弧角。
 */
const GOLDEN_IDS=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
 "Uranus","Neptune","Pluto","Chiron","North Node","South Node","Syzygy",
 "Pars Fortuna","Dark Moon","Purple Clouds","Pholus","Ceres","Pallas",
 "Juno","Vesta","Intp_Apog","Intp_Perg","MoonSun","SaturnMars",
 "JupiterVenus","Asc","Desc","MC","IC"];
const GOLDEN_ARC=37.388185635132686;
const MOON_DIR_LON=6.1768149161846395;
const MOON_NATAL_LON=328.7886292810519;
const houses=Array.from({length:12},(_,i)=>({id:`House${i+1}`,lon:i*30+10}));
const chart={params:{date:"1990/01/01",time:"12:00:00",zone:"+08:00",lat:"39n54",lon:"116e24"},
 result:{chart:{objects:[{id:"Sun",lon:280,sign:"Capricorn",signlon:10}]}}};
const params={date:"1990/01/01",time:"12:00:00",zone:"+08:00"};

/** 31 个同 id 点：本命 lon=i*10.4，推运 = 本命 + rot（整体旋转，与原生 solar_arc 一致）。 */
const goldenPoints=(rot:number)=>GOLDEN_IDS.map((id,i)=>({id,lon:((i*10.4+rot)%360+360)%360,
 sign:"Aries",signlon:((i*10.4+rot)%360+360)%30}));

/** 最小可用金标 solar_arc 回包：chart 无 houses、natalChart 有 houses、lots 无 natalLon。 */
const solarArcPayload=(over:Record<string,any>={})=>({
 date:"2026-10-02 12:00:00",
 chart:{
  objects:[
   {id:"Sun",lon:(280+GOLDEN_ARC)%360,sign:"Aquarius",signlon:(280+GOLDEN_ARC)%30},
   {id:"Moon",lon:MOON_DIR_LON,sign:"Aries",signlon:MOON_DIR_LON},
  ],
  aspects:[{directId:"Moon",objects:[{natalId:"Sun",aspect:60,delta:0.42}]}],
 },
 natalChart:{chart:{
  hsys:"Whole Sign",isDiurnal:true,houses,
  objects:[
   {id:"Sun",lon:280,sign:"Capricorn",signlon:10},
   {id:"Moon",lon:MOON_NATAL_LON,sign:"Pisces",signlon:MOON_NATAL_LON-300},
  ],
 }},
 lots:[{id:"Pars Spirit",lon:12.345678,house:"House11"}],
 ...over,
});

beforeEach(()=>{state.tauri=true;state.invoke.mockReset().mockResolvedValue(solarArcPayload());});
describe("星运真实太阳弧和流年（金标新形状）",()=>{
 it("太阳弧由 chart.objects 与本命同 id 点的黄经差中位数算出，并真实联动年龄与本命基准",async()=>{
  render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="solar_arc"/>);
  // 真值：Sun delta=(280+37.388185635132686)%360-280、Moon delta=6.1768149161846395-328.7886292810519
  // ⇒ 去环绕后两点均为 37.388185…，中位数 37.38818563513274，toFixed(5)=37.38819。
  expect(await screen.findByText(/真实次限太阳弧/)).toBeTruthy();
  expect(screen.getByText(/真实次限太阳弧/).textContent).toContain("37.38819");
  expect(screen.getAllByText(/37.38819°/).length).toBeGreaterThan(0);
  expect(screen.getByText(/由 2 个同 id 点黄经差取中位数/)).toBeTruthy();
  expect(screen.getByText(/极差 0.000000°/)).toBeTruthy();
  // 目标本地时间来自回包 date（金标 date="2026-10-02 12:00:00"），不靠前端本地时钟。
  expect(screen.getByText(/2026-10-02 12:00:00/)).toBeTruthy();
  expect(screen.getByRole("table",{name:"瑞士星历真实太阳弧或流年结果"})).toBeTruthy();
  fireEvent.change(screen.getByLabelText("太阳弧目标年龄"),{target:{value:"45"}});
  await waitFor(()=>expect(state.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"solar_arc",params:expect.objectContaining({targetAge:45,zone:"+08:00",date:"1990/01/01"})
  }));
 });
 it("31 项星体、12 宫双圈，弧角随回包黄经变化（非硬编码）",async()=>{
  state.invoke.mockResolvedValue(solarArcPayload({
   chart:{objects:goldenPoints(GOLDEN_ARC),aspects:[]},
   natalChart:{chart:{objects:goldenPoints(0),houses}},
  }));
  render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="solar_arc"/>);
  const wheel=await screen.findByRole("img",{name:/内圈太阳弧，外圈本命/});
  expect(wheel).toBeTruthy();
  expect(screen.getAllByRole("row").length).toBeGreaterThan(31);
  expect(screen.getByText("日月中点")).toBeTruthy();
  expect(screen.getByText("下降")).toBeTruthy();
  expect(screen.getByText(/真实次限太阳弧/).textContent).toContain("37.38819");
  // 内圈宫头 = 本命 houses 按同一弧角旋转（面板如实标注来源）
  expect(screen.getByText(/内圈宫头 = 本命 houses 按同一太阳弧角/)).toBeTruthy();
  // 非硬编码证明：把回包每个推运点再旋转 +10°，弧角必须跟着变成 47.38819°。
  state.invoke.mockResolvedValue(solarArcPayload({
   chart:{objects:goldenPoints(GOLDEN_ARC+10),aspects:[]},
   natalChart:{chart:{objects:goldenPoints(0),houses}},
  }));
  fireEvent.change(screen.getByLabelText("太阳弧目标定位方式"),{target:{value:"date"}});
  fireEvent.change(screen.getByLabelText("太阳弧目标日期"),{target:{value:"2026-10-15"}});
  fireEvent.change(screen.getByLabelText("太阳弧目标时间"),{target:{value:"15:20:30"}});
  fireEvent.change(screen.getByLabelText("太阳弧目标时区"),{target:{value:"+11:00"}});
  fireEvent.click(screen.getByLabelText("太阳弧交点逆向旋转"));
  await waitFor(()=>expect(screen.getByText(/真实次限太阳弧/).textContent).toContain("47.38819"));
  expect(screen.getAllByText(/47.38819°/).length).toBeGreaterThan(0);
  await waitFor(()=>expect(state.invoke).toHaveBeenCalledWith("astro_predictive_native",{
    method:"solar_arc",params:expect.objectContaining({
     targetDate:"2026-10-15",targetTime:"15:20:30",
     dirZone:"+11:00",nodeRetrograde:true,zone:"+08:00"})}));
 });
 it("33 个阿拉伯点用回包 lots 真实黄经；回包无本命黄经时不显示该列也不填 0",async()=>{
  const allLots=Array.from({length:33},(_,i)=>({id:i===0?"Pars Spirit":`Pars Lot ${i}`,
   lon:(i*9.5+25.123456)%360,house:"House1"}));
  state.invoke.mockResolvedValue(solarArcPayload({
   chart:{objects:goldenPoints(25),aspects:[]},
   natalChart:{chart:{objects:goldenPoints(0),houses}},
   lots:allLots,
  }));
  render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="solar_arc"/>);
  const svg=await screen.findByRole("img",{name:/内圈太阳弧，外圈本命/});
  expect(svg.querySelectorAll("[data-body]")).toHaveLength(62);
  expect(svg.querySelector('[data-chart="太阳弧"][data-body="MoonSun"]')
   ?.getAttribute("data-longitude")).toBe(((24*10.4+25)%360).toFixed(6));
  fireEvent.click(screen.getByRole("checkbox",{name:"太阳弧双圈显示全部中点和虚点"}));
  expect(svg.querySelectorAll("[data-body]")).toHaveLength(36);
  expect(svg.querySelector('[data-body="MoonSun"]')).toBeNull();
  fireEvent.click(screen.getByRole("checkbox",{name:"显示太阳弧全部阿拉伯点"}));
  const table=screen.getByRole("table",{name:"太阳弧阿拉伯点旋转对照表"});
  expect(table.querySelectorAll("tbody tr")).toHaveLength(33);
  expect(screen.getByText("Pars Spirit")).toBeTruthy();
  expect(screen.getByText("25.123456°")).toBeTruthy();
  expect(screen.getByText(/直接旋转本命点，不重新套公式/)).toBeTruthy();
  // 金标 lots 无 natalLon、natalChart 中也没有 Pars 系同 id 点 ⇒ 本命黄经列整列不渲染（不填 0）。
  expect(screen.queryByText("本命黄经")).toBeNull();
  expect(screen.getByText(/故「本命黄经」列不显示（不填 0）/)).toBeTruthy();
 });
 it("同 id 点对不上且无 arc 时弧角显示「—」并给出说明，不填猜测值",async()=>{
  state.invoke.mockResolvedValue(solarArcPayload({
   chart:{objects:[{id:"Sun",lon:12,sign:"Aries",signlon:12}],aspects:[]},
   natalChart:{chart:{objects:[{id:"Moon",lon:200,sign:"Libra",signlon:20}],houses}},
  }));
  render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="solar_arc"/>);
  expect(await screen.findByText(/真实次限太阳弧：/)).toBeTruthy();
  expect(screen.getByText(/太阳弧角显示「—」，不填猜测值/)).toBeTruthy();
  // 弧角未知 ⇒ 不旋转本命宫头（不画假宫位），双圈只画两侧真实黄经点。
  expect(screen.queryByText(/内圈宫头 = 本命 houses/)).toBeNull();
 });
 it("流年用 dirChart 画天象盘、缺本命盘时不伪造原命盘/对比盘，改日期即重算",async()=>{
  const ids=GOLDEN_IDS.slice(0,8);
  const objects=ids.map((id,i)=>({id,lon:(i*10+16)%360,sign:"Aries",signlon:(i*10+16)%30}));
  state.invoke.mockResolvedValue({
   date:"2026-10-14 12:00:00",
   pos:{lat:39.9,lon:116.4},
   chart:{objects,aspects:[]},
   dirParams:{date:"2026-10-14",time:"12:00:00",zone:"+08:00",lat:39.9,lon:116.4,hsys:0,siderealAyanamsa:""},
   lots:[{id:"Pars Spirit",lon:30,house:"House11"}],
   dirChart:{params:{birth:"2026-10-14 12:00:00",lat:39.9,lon:116.4,zone:"+08:00",hsys:0},
    chart:{objects,houses,date:{jdn:2461328}}},
  });
  render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="transits"/>);
  expect(await screen.findByText(/2026-10-14/)).toBeTruthy();
  // 天象盘来自 dirChart.chart（含 12 宫），不是 chart（无 houses）。
  expect(screen.getByLabelText("流年天象盘")).toBeTruthy();
  // 金标 transits 无 natalChart ⇒ 原命盘/对比盘页签不出现，也不绘制假盘。
  expect(screen.queryByRole("tab",{name:"原命盘"})).toBeNull();
  expect(screen.queryByRole("tab",{name:"对比盘"})).toBeNull();
  fireEvent.change(screen.getByLabelText("行运目标日期"),{target:{value:"2027-05-01"}});
  fireEvent.change(screen.getByLabelText("行运目标时间"),{target:{value:"18:15:00"}});
  await waitFor(()=>expect(state.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"transits",params:expect.objectContaining({targetDate:"2027-05-01",targetTime:"18:15:00"})
  }));
 });
 it("行运 28 项可浏览、嵌套 aspects 摊平后每星不截断，五相与附加交角真实下发",async()=>{
  const ids=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn",
   "Uranus","Neptune","Pluto","Chiron","North Node","South Node","Syzygy",
   "Pars Fortuna","Dark Moon","Purple Clouds","Pholus","Ceres","Pallas",
   "Juno","Vesta","Intp_Apog","Intp_Perg","Asc","Desc","MC","IC"];
  const objects=ids.map((id,i)=>({id,lon:(i*10+16)%360,sign:"Aries",signlon:(i*10+16)%30}));
  const eight=Array.from({length:9},(_,i)=>({natalId:ids[i],aspect:i%2?90:45,delta:i*.04}));
  state.invoke.mockResolvedValue({
   date:"2026-10-14 12:00:00",
   chart:{objects,aspects:[{directId:"Moon",objects:eight}]},
   dirChart:{chart:{objects,houses}},
  });
  render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="transits"/>);
  const table=await screen.findByRole("table",{name:"瑞士星历真实太阳弧或流年结果"});
  expect(table.querySelectorAll("tbody tr")).toHaveLength(28);
  expect(screen.getByText(/完整行运盘：28 项/)).toBeTruthy();
  expect(state.invoke).toHaveBeenCalledWith("astro_predictive_native",{
    method:"transits",params:expect.objectContaining({aspects:[0,60,90,120,180],orb:1.5})});
  const moon=table.querySelectorAll("tbody tr")[1];
  expect(moon?.textContent?.match(/° ·/g)?.length).toBe(9);
  fireEvent.click(screen.getByLabelText("行运相位60度"));
  fireEvent.change(screen.getByLabelText("流年行运自定义相位角"),
   {target:{value:"30,45,135,150"}});
  await waitFor(()=>expect(state.invoke).toHaveBeenLastCalledWith(
    "astro_predictive_native",{method:"transits",params:expect.objectContaining({
     aspects:[0,30,45,90,120,135,150,180]})}));
  const before=state.invoke.mock.calls.length;
  fireEvent.change(screen.getByLabelText("流年行运自定义相位角"),
   {target:{value:"181"}});
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(state.invoke).toHaveBeenCalledTimes(before);
 });
 it("网页环境同样请求真实 RPC，缺出生盘时不显示固定示例",async()=>{
  state.tauri=false;
  const {rerender}=render(<AstroTrueSolarArcTransitPanel chart={chart} chartParams={params} method="solar_arc"/>);
  expect(await screen.findByText(/真实次限太阳弧/)).toBeTruthy();
  expect(state.invoke).toHaveBeenCalledWith("astro_predictive_native",
   expect.objectContaining({method:"solar_arc"}));
  rerender(<AstroTrueSolarArcTransitPanel chart={null} chartParams={params} method="transits"/>);
  expect(screen.getByText(/缺少真实本命星盘/)).toBeTruthy();
  expect(state.invoke.mock.calls.every((call:any[])=>call[1]?.method!=="transits")).toBe(true);
  expect(screen.queryByRole("table")).toBeNull();
 });
});
