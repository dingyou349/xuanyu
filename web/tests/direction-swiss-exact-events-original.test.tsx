import React from "react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {fireEvent,render,screen,waitFor,within} from "@testing-library/react";
import {SwissEphemerisEvents,SwissTransitWindow}
 from "../src/direction/AstroSwissEventTimelinePanel";
import {__resetTechniqueSnapshots,loadTechniqueSnapshot,saveTechniqueSnapshot} from "../src/ai/techniqueSnapshots";
const native=vi.hoisted(()=>({enabled:true,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:()=>native.enabled,invokeRustBackend:native.invoke,
 invokeUniversalBackendRpc:native.invoke
}));
const stamp={datetime:"2024-04-01 00:00:00"};
/**
 * 单端点 `/astroextra/ephemeris` 的完整回包（= 参考端 `AstroEphemeris.js:213` 的同一契约）：
 * 五路事件 + `params.{startDate,endDate,limits}`。
 */
const eventRows={
 params:{startDate:stamp,endDate:{datetime:"2024-05-01 00:00:00"},
  limits:{rangeTruncated:false,requestedEndDate:stamp}},
 ingresses:[{jd:2460420.08316643,datetime:"2024-04-19 21:59:46",
  body:"Sun",toSign:"Taurus",type:"ingress"}],
 stations:[{jd:2460402.4270833335,datetime:"2024-04-02 06:15:00",
  body:"Mercury",direction:"Retrograde",type:"station"}],
 lunarPhases:[{jd:2460409.26448675,datetime:"2024-04-09 02:20:52",
  phase:"New Moon",type:"lunar_phase"}],
 eclipses:[{jd:2460408.7,datetime:"2024-04-08 18:00:00",type:"eclipse",
  eclipseType:"日全食",band:"Total"}],
 transitAspects:[{jd:2460402.37056,datetime:"2024-04-02 04:53:37",
  type:"transit_aspect",transitBody:"Moon",natalPoint:"Moon",aspect:60,orb:0.00000006}],
};
const natal={date:"2000/01/01",time:"12:00:00",zone:"+08:00",
 lat:"39N54",lon:"116E24",hsys:3};
beforeEach(()=>{
 __resetTechniqueSnapshots();
 native.enabled=true;native.invoke.mockReset();
 native.invoke.mockImplementation(async(method,_args:any)=>{
  // 事件面板走单端点 `astroextra/ephemeris`（无 method 键，整包即 params）。
  if(method==="astroextra/ephemeris")return eventRows;
  if(method==="astro_predictive_native"){
   const args=_args as any;
   if(args.method==="transit_window"){
    const limit=args.params.maxHits;
    const list=Array.from({length:Math.min(limit,12)},(_,i)=>({
     jd:2460402.37056+i,datetime:`2024-04-${String(i+2).padStart(2,"0")} 04:53:37`,
     type:"transit_aspect",transitBody:"Moon",natalPoint:"Moon",
     aspect:60,orb:0.00000006
    }));
    return {startDate:stamp,endDate:stamp,transitAspects:list,
     params:{limits:{rangeTruncated:false,requestedEndDate:stamp,
       transitTotal:12,transitLimit:limit,transitTruncated:limit<12}}};
   }
   throw Error("Unexpected method "+args.method);
  }
  throw Error("Unexpected endpoint "+method);
 });
});
afterEach(()=>__resetTechniqueSnapshots());
describe("Windows astroextra 精确星历事件 UI",()=>{
 it("按月发起原版入座、留站、月相、食相根搜索并显示真实事件和时间",async()=>{
  render(<SwissEphemerisEvents year={2024} month={4} zone="+08:00" valid/>);
  expect(native.invoke).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText("计算星历事件"));
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
   "astroextra/ephemeris",{startDate:"2024-04-01",endDate:"2024-05-01",
    startTime:"00:00:00",endTime:"00:00:00",zone:"+08:00",
    planets:["Sun","Moon","Mercury"],includeTransits:true,eclipseTimeMode:"max"}));
  const ingress=await screen.findByRole("table",{name:"黄道星座入座"});
  expect(within(ingress).getByText(/2024-04-19 21:59:46/)).toBeTruthy();
  expect(within(ingress).getByText(/进入 金牛/)).toBeTruthy();
  const stations=screen.getByRole("table",{name:"行星顺逆留站"});
  expect(within(stations).getByText(/2024-04-02 06:15:00/)).toBeTruthy();
  expect(screen.getByRole("table",{name:"新月上弦满月下弦"})).toBeTruthy();
  // 食相与行运相位同一次回包给出（此前被拆成两次调用、食相还被标成后端无能力）。
  expect(screen.getByRole("table",{name:"日月食"})).toBeTruthy();
  expect(screen.getByRole("table",{name:"行运相位精确接触"})).toBeTruthy();
  fireEvent.click(screen.getByLabelText("事件星体太阳"));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astroextra/ephemeris",expect.objectContaining({planets:["Moon","Mercury"]})));
 });
 it("无可用本机星历或星体全不选，不能触发假事件",async()=>{
  const {rerender}=render(<SwissEphemerisEvents year={2024} month={4}
   zone="+08:00" valid={false}/>);
  fireEvent.click(screen.getByLabelText("计算星历事件"));
  expect(native.invoke).not.toHaveBeenCalled();
  rerender(<SwissEphemerisEvents year={2024} month={4} zone="+08:00" valid/>);
  await screen.findByRole("table",{name:"黄道星座入座"});
  for(const name of ["太阳","月亮","水星"]){
   fireEvent.click(screen.getByLabelText(`事件星体${name}`));
  }
  expect(await screen.findByRole("alert")).toHaveTextContent(/至少选择一个/);
  const n=native.invoke.mock.calls.length;
  fireEvent.click(screen.getByLabelText("事件星体土星"));
  await waitFor(()=>expect(native.invoke.mock.calls.length).toBeGreaterThan(n));
 });
 it("作为手机月表附加工具时，不覆盖参考星历当前结果的 AI 快照",async()=>{
  saveTechniqueSnapshot('ephemeris','当前事件星历的真实快照',{sourceSignature:'当前盘'});
  render(<SwissEphemerisEvents year={2024} month={4} zone="+08:00" valid/>);
  fireEvent.click(screen.getByLabelText('计算星历事件'));
  await screen.findByRole('table',{name:'日月食'});
  expect(loadTechniqueSnapshot('ephemeris')?.content).toBe('当前事件星历的真实快照');
 });
});
describe("原版跨区间行运过零和截断提示",()=>{
 it("全部12条先按日期排序，只在设上限6时显示最早6条且声明真实总数",async()=>{
  render(<SwissTransitWindow natal={natal} valid/>);
  expect(native.invoke).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText("计算区间行运触发"));
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
   "astro_predictive_native",{method:"transit_window",params:expect.objectContaining({
     date:"2000/01/01",zone:"+08:00",planets:["Moon","Mercury"],
     natalPoints:["Sun","Moon","Asc"],aspects:[0,60,90,120,180],maxHits:600
   })}));
  const first=await screen.findByRole("table",{name:"精确行运相位触发"});
  expect(first.querySelectorAll("tbody tr")).toHaveLength(12);
  fireEvent.change(screen.getByLabelText("区间行运返回上限"),{target:{value:"6"}});
  await waitFor(()=>expect(within(screen.getByRole("table",{name:"精确行运相位触发"}))
   .getAllByRole("row")).toHaveLength(7));
  expect(screen.getByText(/共 12 次/)).toBeTruthy();
  expect(screen.getByRole("alert")).toHaveTextContent(/仅显示最早事件/);
  fireEvent.click(screen.getByLabelText("区间主动水星"));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"transit_window",
    params:expect.objectContaining({planets:["Moon"],maxHits:6})}));
 });
 it("禁止空星体、日期倒置及不合法返回上限",async()=>{
  render(<SwissTransitWindow natal={natal} valid/>);
  fireEvent.click(screen.getByLabelText("计算区间行运触发"));
  await screen.findByRole("table",{name:"精确行运相位触发"});
  const count=native.invoke.mock.calls.length;
  fireEvent.change(screen.getByLabelText("区间行运返回上限"),{target:{value:"0"}});
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(native.invoke).toHaveBeenCalledTimes(count);
  fireEvent.change(screen.getByLabelText("区间行运返回上限"),{target:{value:"600"}});
  // Restoring a valid limit legitimately issues one new native request.
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledTimes(count+1));
  fireEvent.change(screen.getByLabelText("区间行运结束日期"),{target:{value:"1900-01-01"}});
  expect(native.invoke).toHaveBeenCalledTimes(count+1);
 });
});
