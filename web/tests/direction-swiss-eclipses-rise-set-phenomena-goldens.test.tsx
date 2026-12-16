import React from "react";
import {beforeEach,describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent,waitFor,within} from "@testing-library/react";
import {SwissObservationsPanel} from "../src/direction/AstroSwissObservationPanel";
const native=vi.hoisted(()=>({invoke:vi.fn(),hasBirth:true,active:true}));
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:()=>native.active,invokeRustBackend:native.invoke,
 invokeUniversalBackendRpc:native.invoke
}));
vi.mock("../src/renderers/astro/astroOriginalRadixParams",()=>({
 buildVerifiedAstroRadix:()=>({
  hasBirth:native.hasBirth,params:{date:"2000/01/01",time:"12:00:00",
   zone:"+08:00",lat:"39N54",lon:"116E24"}
 })
}));
const eclipse=(mode:string)=>({
 type:"solar_eclipse",eclipseType:"total",body:"Sun",digit:12.3,
 band:"全",magnitude:1.0284637080919734,lon:19.398036659,
 jd:mode==="max"?2460409.2620413844:2460409.2644867636,
 date:"2024-04-09",time:mode==="max"?"02:17:20":"02:20:52",
 datetime:mode==="max"?"2024-04-09 02:17:20":"2024-04-09 02:20:52"
});
const rise=(jd:number,time:string)=>({
 jd,datetime:"2024-04-08 "+time,date:"2024-04-08",time,retflag:0
});
const response=(params:any)=>({
 eclipseTimeMode:params.eclipseTimeMode,
 startDate:{datetime:"2024-03-01 00:00:00"},
 endDate:{datetime:"2024-05-01 00:00:00"},
 limits:{rangeTruncated:false,requestedEndDate:{datetime:"2024-05-01 00:00:00"}},
 eclipses:[eclipse(params.eclipseTimeMode)],
 phenomena:[{body:"Sun",phaseAngle:0,phase:0,elongation:0,
  apparentDiameter:0.5325007687403674,magnitude:-26.85741108336385}],
 heliacal:params.includeHeliacal?[{body:"Venus",
  rising:{...rise(2460758.404633944,"05:42:40"),
   visibilityOptimum:rise(2460758.405,"05:43:20"),
   visibilityEnd:rise(2460758.406,"05:45:11")},
  setting:{...rise(2460753.9467989192,"18:43:23"),
   visibilityOptimum:rise(2460753.947,"18:45:00"),
   visibilityEnd:rise(2460753.948,"18:46:24")}
 }]:[],
 riseSet:params.includeRiseSet?[{body:"Sun",
  rise:rise(2460408.40774062,"05:47:09"),
  set:rise(2460407.94785998,"18:44:55"),
  upperTransit:rise(2460407.6781016323,"12:16:28"),
  lowerTransit:rise(2460408.178005272,"00:16:20")}]:[]
});
const props={year:2024,month:3,zone:"+08:00",valid:true,chart:{},chartParams:{}};
beforeEach(()=>{
 native.invoke.mockReset();native.hasBirth=true;native.active=true;
 native.invoke.mockImplementation(async(_name,args:any)=>response(args.params));
});
describe("太阳月亮食甚/朔望、观测地升落及物理天象UI",()=>{
 it("食甚与朔望口径正确下发，日食食分、黄经和物理天象值可见",async()=>{
  render(<SwissObservationsPanel {...props}/>);
  expect(native.invoke).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("checkbox",{name:"计算日月食升落天象"}));
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
   "astro_predictive_native",{method:"ephemeris_observations",
    params:expect.objectContaining({eclipseTimeMode:"max",
      includeRiseSet:false,planets:["Sun","Moon","Mercury","Venus"],
      startDate:"2024-03-01",endDate:"2024-04-01"})}));
  const t=await screen.findByRole("table",{name:"日月食精确事件"});
  expect(within(t).getByText("2024-04-09 02:17:20")).toBeTruthy();
  expect(within(t).getByText("全（12.3）")).toBeTruthy();
  const physical=screen.getByRole("table",{name:"行星物理天象"});
  expect(within(physical).getByText("-26.8574")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("日月食时间口径"),{target:{value:"syzygy"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"ephemeris_observations",
    params:expect.objectContaining({eclipseTimeMode:"syzygy"})}));
  expect(await screen.findByText("2024-04-09 02:20:52")).toBeTruthy();
 });
 it("真实出生观测地、海拔参与16个升落事件计算及结果展示",async()=>{
  render(<SwissObservationsPanel {...props}/>);
  fireEvent.click(screen.getByRole("checkbox",{name:"计算日月食升落天象"}));
  await screen.findByRole("table",{name:"日月食精确事件"});
  fireEvent.change(screen.getByLabelText("观测海拔"),{target:{value:"50"}});
  fireEvent.click(screen.getByLabelText("计算真实观测地升落"));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"ephemeris_observations",
    params:expect.objectContaining({lat:"39N54",lon:"116E24",
      altitude:50,includeRiseSet:true})}));
  const table=await screen.findByRole("table",{name:"升落与上下中天"});
  expect(within(table).getByText("2024-04-08 05:47:09")).toBeTruthy();
 });
 it("偕日高精度默认大气年龄参数、六个可见性字段与星体选择",async()=>{
  render(<SwissObservationsPanel {...props}/>);
  fireEvent.click(screen.getByRole("checkbox",{name:"计算日月食升落天象"}));
  await screen.findByRole("table",{name:"日月食精确事件"});
  fireEvent.change(screen.getByLabelText("观测海拔"),{target:{value:"50"}});
  fireEvent.click(screen.getByLabelText("计算偕日可见性"));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"ephemeris_observations",
    params:expect.objectContaining({
     includeHeliacal:true,includeRiseSet:false,
     lat:"39N54",lon:"116E24",altitude:50,
     heliacalAtmosphere:{pressure:1013.25,temperature:15,humidity:40,extinction:0.25},
     heliacalObserver:{age:36,snellen:1}
    })}));
  const table=await screen.findByRole("table",{name:"偕日升落可见性"});
  expect(within(table).getByText("金星")).toBeTruthy();
  expect(within(table).getByRole("columnheader",{name:"晨见首次"})).toBeTruthy();
  expect(within(table).getByRole("columnheader",{name:"晨见最佳"})).toBeTruthy();
  expect(within(table).getAllByText(/2024-04-08/).length).toBeGreaterThan(0);
  fireEvent.click(screen.getByLabelText("天象星体木星"));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
    "astro_predictive_native",{method:"ephemeris_observations",
     params:expect.objectContaining({planets:["Sun","Moon","Mercury","Venus","Jupiter"]})}));
 });
 it("自定义大气湿度、气压、观测者视力参数直达真实算法并验证边界",async()=>{
  render(<SwissObservationsPanel {...props}/>);
  fireEvent.click(screen.getByRole("checkbox",{name:"计算日月食升落天象"}));
  await screen.findByRole("table",{name:"日月食精确事件"});
  fireEvent.click(screen.getByLabelText("计算偕日可见性"));
  fireEvent.click(screen.getByLabelText("编辑偕日观测条件"));
  fireEvent.change(screen.getByLabelText("偕日气压 hPa"),{target:{value:"950"}});
  fireEvent.change(screen.getByLabelText("偕日气温 °C"),{target:{value:"8"}});
  fireEvent.change(screen.getByLabelText("偕日相对湿度 %"),{target:{value:"60"}});
  fireEvent.change(screen.getByLabelText("偕日消光系数"),{target:{value:"0.3"}});
  fireEvent.change(screen.getByLabelText("偕日观察者年龄"),{target:{value:"50"}});
  fireEvent.change(screen.getByLabelText("偕日观察者视力 Snellen"),{target:{value:"0.8"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
    "astro_predictive_native",{method:"ephemeris_observations",
     params:expect.objectContaining({
       heliacalAtmosphere:{pressure:950,temperature:8,humidity:60,extinction:0.3},
       heliacalObserver:{age:50,snellen:0.8}
     })}));
  const n=native.invoke.mock.calls.length;
  fireEvent.change(screen.getByLabelText("偕日相对湿度 %"),{target:{value:"101"}});
  expect(await screen.findByRole("alert")).toHaveTextContent(/大气/);
  expect(native.invoke.mock.calls.length).toBe(n);
  fireEvent.change(screen.getByLabelText("偕日相对湿度 %"),{target:{value:"60"}});
  await waitFor(()=>expect(native.invoke.mock.calls.length).toBeGreaterThan(n));
 });
 it("缺真实观测坐标、空星体与无效海拔不会发出默认经纬度请求",async()=>{
  native.hasBirth=false;
  const {rerender}=render(<SwissObservationsPanel {...props}/>);
  fireEvent.click(screen.getByRole("checkbox",{name:"计算日月食升落天象"}));
  await screen.findByRole("table",{name:"日月食精确事件"});
  fireEvent.click(screen.getByLabelText("计算真实观测地升落"));
  expect(await screen.findByRole("alert")).toHaveTextContent(/真实出生盘观测地/);
  const previous=native.invoke.mock.calls.length;
  fireEvent.change(screen.getByLabelText("观测海拔"),{target:{value:"10001"}});
  expect(native.invoke).toHaveBeenCalledTimes(previous);
  native.hasBirth=true;
  // Changing the birth chart object invalidates the production memoized
  // source-location check (unlike merely mutating the test mock state).
  rerender(<SwissObservationsPanel {...props} chart={{updatedBirthChart:true}}/>);
  fireEvent.change(screen.getByLabelText("观测海拔"),{target:{value:"50"}});
  await waitFor(()=>expect(native.invoke.mock.calls.length).toBeGreaterThan(previous));
 });
});
