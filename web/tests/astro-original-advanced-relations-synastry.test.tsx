import React from "react";
import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {AstroOriginalRelationsPanel} from "../src/components/result/AstroOriginalRelationsPanel";
import {AstroOriginalSynastryNative} from "../src/components/result/AstroOriginalSynastryNative";
import {SynastryBoard} from "../src/renderers/SynastryBoard";
import {calculateChartNative,invokeUniversalBackendRpc,invokeRustBackend,isTauri} from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge",()=>({
 calculateChartNative:vi.fn(),invokeUniversalBackendRpc:vi.fn(),invokeRustBackend:vi.fn(),isTauri:vi.fn(()=>true)
}));
const a={id:"a",name:"真实档案甲",gender:"male" as const,
 date:"1991-08-21",time:"14:30:00",zone:"+08:00",
 latitude:31.23,longitude:121.48,createdAt:1,updatedAt:1};
const b={id:"b",name:"真实档案乙",gender:"female" as const,
 date:"1993-12-04",time:"09:03:00",zone:"+05:30",
 latitude:0,longitude:0,createdAt:2,updatedAt:2};
const planets=(lon:number)=>({result:{chart:{objects:[
 {id:"Sun",lon,sign:"Aries"},{id:"Moon",lon:(lon+77)%360,sign:"Cancer"},
 {id:"Mars",lon:(lon+37)%360,sign:"Taurus"}
]}}});
beforeEach(()=>{
 vi.mocked(isTauri).mockReturnValue(true);
 const body=(lon:number)=>({chart:{objects:[{id:"Sun",lon},{id:"Moon",lon:lon+20}],houses:[{id:"House1",lon:30}]}});
 vi.mocked(invokeRustBackend).mockResolvedValue({inner:body(10),outer:body(91),inToOutAsp:[],outToInAsp:[],
  inToOutAnti:[],outToInAnti:[],inToOutCAnti:[],outToInCAnti:[],inToOutMidpoint:{},outToInMidpoint:{}});
 vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({score:75.1,
  aspects:[{a:"Sun",b:"Moon",aspect:0,orb:0.5,impact:5.625}],
  highlights:[],challenges:[],raw:{outToInAsp:[],inToOutAsp:[]}});
 vi.mocked(calculateChartNative).mockImplementation(async(args:any)=>planets(
  args.params.date==="1991-08-21"?10:91));
});
afterEach(()=>{cleanup();vi.clearAllMocks();});
describe("占星接纳互容赤纬平行与真实双本命合盘",()=>{
 it("原生实际接纳互容与赤纬分组按数据逐项显示",()=>{
  const chart={result:{receptions:{normal:[{beneficiary:"Moon",supplier:"Sun",
   beneficiaryDignity:["exalt"],supplierRulerShip:["ruler","dayTrip"]}],abnormal:[]},
   mutuals:{normal:[{planetA:{id:"Moon",rulerShip:["ruler"]},
    planetB:{id:"Venus",rulerShip:["exalt"]}}],abnormal:[]},
   declParallel:{parallel:[["Moon","Sun"]],contraParallel:{Moon:["Mars"]}}}};
  render(<AstroOriginalRelationsPanel chart={chart}/>);
  fireEvent.click(screen.getByText(/古典接纳、互容与赤纬平行/));
  const r=screen.getByRole("table",{name:"接纳表"});
  expect(r.textContent).toContain("ruler、dayTrip");
  expect(screen.getByRole("table",{name:"互容表"}).textContent).toContain("Venus");
  expect(screen.getByRole("table",{name:"赤纬平行反平行表"}).textContent).toContain("Mars");
 });
 it("未返回关系结构时不制造虚假空盘或误报已计算",()=>{
  render(<AstroOriginalRelationsPanel chart={{result:{chart:{objects:[]}}}}/>);
  fireEvent.click(screen.getByText(/古典接纳、互容与赤纬平行/));
  expect(screen.getAllByRole("status")).toHaveLength(4);
  expect(screen.queryByRole("table",{name:"接纳表"})).toBeNull();
 });
 it("27宿数据按月亮命宿顺序展示，缺数据不替换成二十八宿均分",()=>{
  const houses=Array.from({length:27},(_,i)=>({
   id:i===0?"娄":i===1?"胃":i===3?"毕":`宿${i}`,
   relation:i===0?"命":"荣",
   category:"急速",planets:i===0?["Moon"]:i===1?["Sun"]:[],
   sixhouse:i===3?"意":null
  }));
  render(<AstroOriginalRelationsPanel chart={{result:{
   receptions:{normal:[],abnormal:[]},mutuals:{normal:[],abnormal:[]},
   declParallel:{parallel:[],contraParallel:{}},
   guoStarSect:{houses}
  }}}/>);
  fireEvent.click(screen.getByText(/古典接纳、互容与赤纬平行/));
  const table=screen.getByRole("table",{name:"郭氏二十七宿命宿关系表"});
  expect(table.querySelectorAll("tbody tr")).toHaveLength(27);
  expect(table.textContent).toContain("娄");
  expect(table.textContent).toContain("Moon");
  expect(table.textContent).toContain("毕");
 });
 it("两个独立出生档案分别原生排盘，零经纬、原时区和高级设置不能被覆盖",async()=>{
  render(<AstroOriginalSynastryNative partnerA={a} partnerB={b}
   baseParams={{hsys:24,zodiacal:1,siderealAyanamsa:"true_citra"}}/>);
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledTimes(2));
  expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   name:a.name,params:expect.objectContaining({
    date:a.date,time:a.time,lat:a.latitude,lon:a.longitude,
    hsys:24,zodiacal:1,siderealAyanamsa:"true_citra"})}));
  expect(calculateChartNative).toHaveBeenCalledWith(expect.objectContaining({
   name:b.name,params:expect.objectContaining({
    date:b.date,time:b.time,zone:"+05:30",latitude:0,longitude:0})}));
  await waitFor(()=>expect(screen.getByRole("img",{name:/比较盘/})).toBeTruthy());
  expect(screen.getByText(/双方星体分别由原生瑞士星历计算/)).toBeTruthy();
 });
 it("真实双人本命盘完成后自动从Rust ChartComp生成关系评分",async()=>{
  render(<AstroOriginalSynastryNative partnerA={a} partnerB={b}
   baseParams={{hsys:3,zodiacal:0}}/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
    "astro_predictive_native",{method:"relative_score_auto",params:{
     hsys:3,zodiacal:0,inner:expect.objectContaining({
      date:"1991/08/21",time:"14:30:00",zone:"+08:00",lat:31.23,lon:121.48}),
     outer:expect.objectContaining({
      date:"1993/12/04",time:"09:03:00",zone:"+05:30",lat:0,lon:0})
    }}));
  expect(await screen.findByText(/75.1 \/ 100/)).toBeTruthy();
  expect(screen.getByText(/真实对象权重/)).toBeTruthy();
 });
 it("相同档案拒绝；网页环境同样真实重排双本命而非使用示例行星",async()=>{
  const view=render(<AstroOriginalSynastryNative partnerA={a} partnerB={a}/>);
  expect(screen.getByText(/请选择两个不同/)).toBeTruthy();
  expect(calculateChartNative).not.toHaveBeenCalled();
  vi.mocked(isTauri).mockReturnValue(false);
  view.rerender(<AstroOriginalSynastryNative partnerA={a} partnerB={b}/>);
  await waitFor(()=>expect(calculateChartNative).toHaveBeenCalledTimes(2));
 });
 it("原生未返回真实日月时显示错误，不能静默显示固定太阳或45°外盘",async()=>{
  vi.mocked(calculateChartNative).mockResolvedValue({
   result:{chart:{objects:[{id:"Mars",lon:12}]}}
  });
  render(<AstroOriginalSynastryNative partnerA={a} partnerB={b}/>);
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("缺少日月"));
  expect(screen.queryByRole("img",{name:"合盘星图轮盘"})).toBeNull();
 });
 it("旧合盘板缺失两张真实星盘时不退回内置示例，未核准模式不可交互",()=>{
  const view=render(<SynastryBoard chart={{result:{inner:{positions:[]},outer:{positions:[]}}}}/>);
  expect(screen.getByRole("status").textContent).toContain("不能用固定行星");
  view.rerender(<SynastryBoard chart={{result:{inner:{positions:[
   {id:"Sun",lon:10},{id:"Moon",lon:87}]},outer:{positions:[
   {id:"Sun",lon:91},{id:"Moon",lon:168}]}}}}/>);
  expect(screen.getByRole("img",{name:"合盘星图轮盘"})).toBeTruthy();
  // 四法已接算法（四法逐字随包 + 574 组金标）：按钮可用，缺数据由面板显式未取数
  expect((screen.getByRole("tab",{name:"影响盘"}) as HTMLButtonElement).disabled).toBe(false);
  expect((screen.getByRole("tab",{name:"关系量化"}) as HTMLButtonElement).disabled).toBe(false);
 });
});
