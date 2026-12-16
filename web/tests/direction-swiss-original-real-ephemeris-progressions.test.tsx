import {beforeEach,describe,expect,it,vi} from "vitest";
import React from "react";
import {fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import {EphemerisPanel,ReturnTimelinePanel} from "../src/direction/panels/ephemerisReturnPanels";
import {SecondaryProgressionPanel} from "../src/direction/panels/progressionPanels";
import { TestDirectionBoard as AstroDirectBoard } from './support/directionRadixFixture';
import {setProgressionTime} from './helpers/progressionTime';
import {chooseSelectOption} from './helpers/select';
const native=vi.hoisted(()=>({active:true,invoke:vi.fn(),chart:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:()=>native.active,
 invokeRustBackend:native.invoke,
 invokeUniversalBackendRpc:native.invoke,
 calculateChartNative:native.chart,
}));
const planets=["Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus","Neptune","Pluto"];
const p=(id:string,lon:number,speed:number)=>({
 id,lon,sign:"Aries",signlon:lon%30,speed,retrograde:speed<0,lat:0
});
const chart={
 kind:"astrology",params:{date:"2000/01/01",time:"12:00:00",zone:"+08:00",lat:"39n54",lon:"116e24"},
 result:{chart:{objects:[p("Sun",280,.99),p("Moon",160,13)]}},
};
const chartParams={date:"2000/01/01",time:"12:00:00",zone:"+08:00"};
const monthRows=[1,5,10,15,20,25,30].map(day=>({
 date:`2024-04-${String(day).padStart(2,"0")}`,
 positions:planets.map((id,i)=>p(id,15+i*3, id==="Mercury"?-.6:1.2)),
}));
const monthly={year:2024,month:4,rows:monthRows};
const natal=planets.map((id,i)=>p(id,40+i,1));
const methods=["secondary","tertiary","minor"].map((method,i)=>({
 method,progressedDate:{date:`2000-01-${String(i+2).padStart(2,"0")}`,time:"12:00"},
 positions:[...planets.map((id,n)=>p(id,45+n,1)),p("Asc",90,0),p("MC",270,0)],
 aspectsToNatal:[{a:"Moon",b:"Sun",aspect:0,orb:.22}],
}));
const progress={ageDays:9496.305,birthJD:2451544,natal,methods};
beforeEach(()=>{
 native.active=true;native.invoke.mockReset();native.chart.mockReset().mockResolvedValue(chart);
 native.invoke.mockImplementation(async (_name,args)=>{
  if(_name==="astroextra/ephemeris")return {ResultCode:0,Result:{
   params:{limits:{}},ingresses:[],stations:[],lunarPhases:[],eclipses:[],transitAspects:[],
   dailyPositions:[],riseSet:[],phenomena:[],heliacal:[]}};
  if(args.method==="ephemeris")return {...monthly,year:args.params.year,month:args.params.month,
   rows:args.params.sampling==="daily"?Array.from({length:30},(_,i)=>({
    date:`2024-04-${String(i+1).padStart(2,"0")}`,positions:monthRows[0].positions
   })):monthRows};
  if(args.method==="progressions")return progress;
  if(args.method==="planetreturn")return {body:args.params.body,natalLon:42,
   returns:[{which:1,date:"2029-02-01",time:"12:00:00",jd:2461234,
    passes:[{pass:1,date:"2029-02-01",time:"12:00:00",retrograde:false}]}]};
  throw Error("Unexpected native method "+args.method);
 });
});
describe("星运Swiss 精密星历替换原静态模拟",()=>{
 it("手机星历同时提供参考四视图与原月表，切换时保留两侧状态",async()=>{
  const width=window.innerWidth;
  Object.defineProperty(window,'innerWidth',{configurable:true,writable:true,value:390});
  const view=render(<AstroDirectBoard chart={chart}/>);
  try{
   fireEvent.click(screen.getAllByTitle('长周期高精度天文星历')[0]);
   expect(await screen.findByLabelText('星历开始日期')).toBeTruthy();
   expect(screen.getByRole('tab',{name:'事件星历'})).toHaveAttribute('aria-selected','true');
   fireEvent.click(screen.getByRole('button',{name:'每日位置'}));
   expect(await screen.findByRole('table',{name:'每日位置'})).toBeTruthy();
   const eventCalls=native.invoke.mock.calls.filter(([name])=>name==='astroextra/ephemeris').length;
   fireEvent.click(screen.getByRole('tab',{name:'月表与扩展'}));
   expect(await screen.findByRole('table',{name:'瑞士星历抽样日期表'})).toBeTruthy();
   fireEvent.change(screen.getByLabelText('星历年份'),{target:{value:'2023'}});
   await waitFor(()=>expect(screen.getByLabelText('星历年份')).toHaveValue(2023));
   fireEvent.click(screen.getByRole('tab',{name:'事件星历'}));
   expect(screen.getByRole('table',{name:'每日位置'})).toBeTruthy();
   expect(native.invoke.mock.calls.filter(([name])=>name==='astroextra/ephemeris')).toHaveLength(eventCalls);
   fireEvent.click(screen.getByRole('tab',{name:'月表与扩展'}));
   expect(screen.getByLabelText('星历年份')).toHaveValue(2023);
  }finally{view.unmount();Object.defineProperty(window,'innerWidth',{configurable:true,writable:true,value:width});}
 });
 it("真实速度来自Swiss，水星逆行R随真实速度呈现且每次切换年月重新请求",async()=>{
  render(<EphemerisPanel chartParams={chartParams} chart={chart}/>);
  const table=await screen.findByRole("table",{name:"瑞士星历抽样日期表"});
  expect(within(table).getAllByRole("row")).toHaveLength(31);
  expect(within(table).getAllByText(/R/).length).toBe(30);
  expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"ephemeris",params:expect.objectContaining({year:expect.any(Number),month:expect.any(Number),zone:"+08:00",
    sampling:"daily",startTime:"00:00:00"})
  });
  fireEvent.change(screen.getByLabelText("星历年份"),{target:{value:"2024"}});
  chooseSelectOption("星历月份", "4月");
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"ephemeris",params:{year:2024,month:4,zone:"+08:00",sampling:"daily",startTime:"00:00:00"}
  }));
 });
 it("全月逐日30行，切换7日抽样和当地精确时间后重新计算并校验年份",async()=>{
  render(<EphemerisPanel chartParams={chartParams} chart={chart}/>);
  const table=await screen.findByRole("table",{name:"瑞士星历抽样日期表"});
  expect(within(table).getAllByRole("row")).toHaveLength(31);
  expect(screen.getByText(/逐日 30 天/)).toBeTruthy();
  chooseSelectOption("星历月表计算模式", "七日期抽样");
  await waitFor(()=>expect(within(screen.getByRole("table",
   {name:"瑞士星历抽样日期表"})).getAllByRole("row")).toHaveLength(8));
  expect(screen.getByText(/7个抽样日/)).toBeTruthy();
  fireEvent.change(screen.getByLabelText("星历每日计算时刻"),{target:{value:"12:30:00"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"ephemeris",
    params:expect.objectContaining({sampling:"sampled",startTime:"12:30:00"})}));
  const before=native.invoke.mock.calls.length;
  fireEvent.change(screen.getByLabelText("星历年份"),{target:{value:"1599"}});
  expect(await screen.findByRole("alert")).toHaveTextContent(/1600–2399/);
  expect(native.invoke).toHaveBeenCalledTimes(before);
 });
 it("网页环境同样请求真实瑞士星历，不伪造平均速度月表",async()=>{
  native.active=false;
  render(<EphemerisPanel chartParams={chartParams}/>);
  expect(await screen.findByRole("table",{name:"瑞士星历抽样日期表"})).toBeTruthy();
  expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",
   expect.objectContaining({method:"ephemeris"}));
 });
});
describe("星运3类推进与行星返照",()=>{
 it("星运入口默认按当天中午的实际目标日期计算",async()=>{
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,"0")}-${String(now.getDate()).padStart(2,"0")}`;
  render(<SecondaryProgressionPanel chart={chart} chartParams={chartParams} initialTargetMode="date"/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"progressions",params:expect.objectContaining({targetDate:today,targetTime:"12:00:00"})
  }));
  expect(screen.getByRole("combobox",{name:"推运目标定位方式"})).toHaveTextContent("按目标日期时间");
 });
 it("次限、三限、次要三种方法使用真实星历位置，切换算法/年龄和容许度",async()=>{
  render(<SecondaryProgressionPanel chart={chart} chartParams={chartParams}/>);
  expect(await screen.findByRole("table",{name:"瑞士星历推进行星表"})).toBeTruthy();
  expect(screen.getByText(/次限月亮/)).toBeTruthy();
  expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"progressions",params:expect.objectContaining({
    date:"2000/01/01",targetAge:expect.any(Number),minorVariant:"synodic",orb:1.5
   })
  });
  chooseSelectOption("推运方法", "三限：27.321661天一年");
  expect(screen.getByText(/2000-01-03/)).toBeTruthy();
  chooseSelectOption("次要月长算法", "恒星月27.321661天");
  fireEvent.change(screen.getByLabelText("次限目标年龄"),{target:{value:"33"}});
  fireEvent.change(screen.getByLabelText("次限相位容许度"),{target:{value:"2.5"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"progressions",params:expect.objectContaining({targetAge:33,minorVariant:"sidereal",orb:2.5})
  }));
  // Windows original allows an exact target date/time in addition to a whole age.
  chooseSelectOption("推运目标定位方式", "按目标日期时间");
  setProgressionTime("推运", "2026-10-13", "18:33:00");
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"progressions",params:expect.objectContaining({targetDate:"2026-10-13",targetTime:"18:33:00",minorVariant:"sidereal"})
  }));
 });
 it("热带次限五相可单独关闭、容许度实时原生下发、完整多项不被截断",async()=>{
  const all=Array.from({length:7},(_,i)=>({
   a:"Moon",b:planets[i],aspect:[0,60,90,120,180][i%5],orb:i*.05
  }));
  native.invoke.mockImplementation(async (_name,args)=>{
   if(args.method==="progressions")return{
    ...progress,methods:methods.map(m=>({...m,aspectsToNatal:all}))
   };
   return monthly;
  });
  render(<SecondaryProgressionPanel chart={chart} chartParams={chartParams}/>);
  expect(await screen.findByRole("table",{name:"瑞士星历推进行星表"})).toBeTruthy();
  expect(native.invoke).toHaveBeenCalledWith("astro_predictive_native",{
   method:"progressions",params:expect.objectContaining({
    aspects:[0,60,90,120,180],orb:1.5})
  });
  const moonRow=within(screen.getByRole("table",{name:"瑞士星历推进行星表"}))
   .getByRole("row",{name:/月亮/});
  expect(within(moonRow).getAllByText(/容许度/)).toHaveLength(7);
  fireEvent.click(screen.getByLabelText("次限相位60度"));
  fireEvent.click(screen.getByLabelText("次限相位120度"));
  fireEvent.change(screen.getByLabelText("次限相位容许度"),{
   target:{value:"2.5"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"progressions",
    params:expect.objectContaining({aspects:[0,90,180],orb:2.5})}));
  fireEvent.change(screen.getByLabelText("次限自定义相位角"),
   {target:{value:"30,45,150"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"progressions",params:expect.objectContaining({
    aspects:[0,30,45,90,150,180],orb:2.5})}));
  const countBefore=native.invoke.mock.calls.length;
  fireEvent.change(screen.getByLabelText("次限相位容许度"),{
   target:{value:"11"}});
  expect(await screen.findByRole("alert")).toHaveTextContent(/0–10°/);
  expect(native.invoke).toHaveBeenCalledTimes(countBefore);
 });
 it("完整28项推运点中的交点、福点、下降和天底不再被12项筛选吞掉",async()=>{
  const fullIds=[
   "Sun","Moon","Mercury","Venus","Mars","Jupiter","Saturn","Uranus",
   "Neptune","Pluto","Chiron","North Node","South Node","Syzygy",
   "Pars Fortuna","Dark Moon","Purple Clouds","Pholus","Ceres","Pallas",
   "Juno","Vesta","Intp_Apog","Intp_Perg","Asc","Desc","MC","IC"
  ];
  const full=fullIds.map((id,i)=>p(id,i*11+0.5,i%3===0?-0.1:0.4));
  native.invoke.mockImplementationOnce(async()=>({
   ...progress,methods:methods.map(m=>({...m,positions:full}))
  }));
  render(<SecondaryProgressionPanel chart={chart} chartParams={chartParams}/>);
  const table=await screen.findByRole("table",{name:"瑞士星历推进行星表"});
  expect(within(table).getAllByRole("row")).toHaveLength(29);
  expect(within(table).getByText("北交点")).toBeTruthy();
  expect(within(table).getByText("福点")).toBeTruthy();
  expect(within(table).getByText("下降点")).toBeTruthy();
  expect(within(table).getByText("天底")).toBeTruthy();
  expect(screen.getByText(/共有 28 项推运点/)).toBeTruthy();
 });
 it("本命缺失必须拒绝，不能返回预设太阳月亮度数",()=>{
  render(<SecondaryProgressionPanel chartParams={chartParams}/>);
  expect(screen.getByText(/缺少真实本命星盘/)).toBeTruthy();
  expect(native.invoke).not.toHaveBeenCalled();
  expect(screen.queryByRole("table")).toBeNull();
 });
 it("回归轴不再给固定年龄故事卡，三星请求返回真实精确日期",async()=>{
  render(<ReturnTimelinePanel chart={chart} chartParams={chartParams}/>);
  expect(await screen.findByRole("table")).toBeTruthy();
  expect(screen.getAllByText(/2029-02-01/).length).toBe(3);
  expect(screen.queryByText(/中年觉醒期/)).toBeNull();
  expect(native.invoke).toHaveBeenCalledTimes(3);
  const bodies=native.invoke.mock.calls.map((x:any[])=>x[1].params.body);
  expect(bodies).toEqual(["Saturn","Jupiter","Node"]);
 });
 it("回归轴三个真实星体支持1–12次、星体筛选和输入门禁",async()=>{
  render(<ReturnTimelinePanel chart={chart} chartParams={chartParams}/>);
  expect(await screen.findByRole("table")).toBeTruthy();
  expect(native.invoke).toHaveBeenCalledTimes(3);
  for(const call of native.invoke.mock.calls)expect(call[1].params.count).toBe(5);
  fireEvent.change(screen.getByLabelText("回归轴次数"),{target:{value:"12"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"planetreturn",
    params:expect.objectContaining({count:12,body:"Node"})}));
  fireEvent.click(screen.getByRole("checkbox",{name:"回归轴北交点"}));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"planetreturn",
    params:expect.objectContaining({count:12,body:"Jupiter"})}));
  const last2=native.invoke.mock.calls.slice(-2).map(x=>x[1].params.body);
  expect(last2).toEqual(["Saturn","Jupiter"]);
  const before=native.invoke.mock.calls.length;
  fireEvent.change(screen.getByLabelText("回归轴次数"),{target:{value:"0"}});
  expect(await screen.findByRole("alert")).toHaveTextContent(/1–12/);
  expect(native.invoke).toHaveBeenCalledTimes(before);
  fireEvent.change(screen.getByLabelText("回归轴次数"),{target:{value:"13"}});
  expect(native.invoke).toHaveBeenCalledTimes(before);
  fireEvent.change(screen.getByLabelText("回归轴次数"),{target:{value:"1.5"}});
  expect(native.invoke).toHaveBeenCalledTimes(before);
  fireEvent.change(screen.getByLabelText("回归轴次数"),{target:{value:"1"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"planetreturn",
    params:expect.objectContaining({count:1,body:"Jupiter"})}));
  fireEvent.click(screen.getByRole("checkbox",{name:"回归轴土星"}));
  fireEvent.click(screen.getByRole("checkbox",{name:"回归轴木星"}));
  expect(await screen.findByRole("status")).toHaveTextContent(/至少选择一个/);
  const n=native.invoke.mock.calls.length;
  fireEvent.change(screen.getByLabelText("回归轴次数"),{target:{value:"2"}});
  expect(native.invoke.mock.calls.length).toBe(n);
 });
 it("星运一级工作台的三个真实替换页都从导航可到达",async()=>{
  vi.stubGlobal("matchMedia",(query:string)=>({media:query,matches:query.includes("min-width: 1024px"),addEventListener:vi.fn(),removeEventListener:vi.fn(),addListener:vi.fn(),removeListener:vi.fn(),dispatchEvent:vi.fn()}));
  try{
   render(<AstroDirectBoard chart={chart}/>);
   for(const key of ["ephemeris","progressions","returntimeline"]){
    const mapping:{[x:string]:string}={
     ephemeris:"长周期高精度天文星历",progressions:"一日代一年的次限推进",
     returntimeline:"各大行星回归周期时间轴"
    };
    fireEvent.click(screen.getAllByTitle(mapping[key])[0]);
    const label={ephemeris:"星历",progressions:"次限推运面板",
     returntimeline:"回归轴太阳月亮返照时间轴"}[key]!;
    await waitFor(()=>expect(screen.getAllByLabelText(label).find(element=>!element.closest('[hidden]'))).toBeVisible());
   }
  }finally{vi.unstubAllGlobals();}
 });
});
