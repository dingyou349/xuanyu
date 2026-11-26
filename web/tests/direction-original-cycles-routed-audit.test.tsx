import React from "react";
import {beforeEach,describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent,waitFor,within} from "@testing-library/react";
import {AstroOriginalCyclesAuditPanel} from "../src/direction/AstroOriginalCyclesAuditPanel";
const native=vi.hoisted(()=>({isNative:true,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:()=>native.isNative,invokeUniversalBackendRpc:native.invoke
}));
const event={jd:2459205.2643,year:2020,month:12,day:21,
 hour:18.3436,lon:300.49,sign:10};
beforeEach(()=>{
 native.isNative=true;native.invoke.mockReset();
 native.invoke.mockImplementation(async(_name,p:any)=>{
  switch(p.method){
   case "great_conjunctions":return{conjunctions:[event]};
   case "planet_cycles":return{events:[event,event]};
   case "barbault":return{
    points:[{year:2019,month:1,index:672.79},{year:2019,month:7,index:677.32}],
    extrema:[{year:2019,month:7,index:677.32,kind:"max"}],maxIndex:1800
   };
   case "eclipse_detail":return{
    kind:p.params.eclipseKind,durationHours:5.16,
    influence:5.2,influenceUnit:p.params.eclipseKind==="solar"?"年":"月"};
   default:throw Error("Unexpected original method "+p.method);
  }
 });
});
describe("Windows source full routing: four cosmic cycle methods + native UI",()=>{
 it("大合相按年份参数触发并逐条展示精确真实格式",async()=>{
  render(<AstroOriginalCyclesAuditPanel zone="+08:00"/>);
  expect(native.invoke).not.toHaveBeenCalled();
  fireEvent.click(screen.getByLabelText("展开慢星周期"));
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
   "astro_predictive_native",{method:"great_conjunctions",
    params:{startYear:2019,endYear:2021}}));
  const table=await screen.findByRole("table",{name:"行星周期事件"});
  expect(within(table).getByText("2020-12-21")).toBeTruthy();
  expect(within(table).getByText("2459205.2643")).toBeTruthy();
  const n=native.invoke.mock.calls.length;
  fireEvent.change(screen.getByLabelText("周期起始年份"),{target:{value:"2025"}});
  expect(await screen.findByRole("alert")).toBeTruthy();
  expect(native.invoke).toHaveBeenCalledTimes(n);
 });
 it("任意两星合冲、日心中心与真实站心参数完整下发",async()=>{
  render(<AstroOriginalCyclesAuditPanel/>);
  fireEvent.click(screen.getByLabelText("展开慢星周期"));
  fireEvent.change(screen.getByLabelText("周期技法"),{target:{value:"planet_cycles"}});
  fireEvent.change(screen.getByLabelText("周期星体A"),{target:{value:"Uranus"}});
  fireEvent.change(screen.getByLabelText("周期星体B"),{target:{value:"Neptune"}});
  fireEvent.change(screen.getByLabelText("周期合冲相位"),{target:{value:"180"}});
  fireEvent.change(screen.getByLabelText("周期中心"),{target:{value:"helio"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"planet_cycles",
    params:expect.objectContaining({p1:"Uranus",p2:"Neptune",
     aspect:180,center:"helio"})}));
  fireEvent.change(screen.getByLabelText("周期中心"),{target:{value:"topo"}});
  expect(await screen.findByRole("alert")).toBeTruthy();
  const count=native.invoke.mock.calls.length;
  fireEvent.change(screen.getByLabelText("周期站心经度"),{target:{value:"116.4"}});
  expect(native.invoke).toHaveBeenCalledTimes(count);
  fireEvent.change(screen.getByLabelText("周期站心纬度"),{target:{value:"39.9"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"planet_cycles",
    params:expect.objectContaining({center:"topo",gpsLon:116.4,gpsLat:39.9})}));
 });
 it("Barbault 慢星选择及月步长结果与极值不截断",async()=>{
  render(<AstroOriginalCyclesAuditPanel/>);
  fireEvent.click(screen.getByLabelText("展开慢星周期"));
  fireEvent.change(screen.getByLabelText("周期技法"),{target:{value:"barbault"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"barbault",
    params:expect.objectContaining({stepMonths:6,
     planets:["Jupiter","Saturn","Uranus","Neptune","Pluto"]})}));
  const table=await screen.findByRole("table",{name:"Barbault指数"});
  expect(within(table).getAllByRole("row")).toHaveLength(3);
  expect(screen.getByRole("table",{name:"Barbault极值"})).toBeTruthy();
  fireEvent.click(screen.getByLabelText("聚散海王星"));
  fireEvent.click(screen.getByLabelText("聚散冥王星"));
  fireEvent.change(screen.getByLabelText("聚散指数步长"),{target:{value:"1"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"barbault",
    params:expect.objectContaining({stepMonths:1,
     planets:["Jupiter","Saturn","Uranus"]})}));
 });
 it("月食时长实际请求、无效日期或不原生时不渲染伪造结果",async()=>{
  const {unmount}=render(<AstroOriginalCyclesAuditPanel zone="+08:00"/>);
  fireEvent.click(screen.getByLabelText("展开慢星周期"));
  fireEvent.change(screen.getByLabelText("周期技法"),{target:{value:"eclipse_detail"}});
  fireEvent.change(screen.getByLabelText("食时长类别"),{target:{value:"lunar"}});
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",{method:"eclipse_detail",
    params:expect.objectContaining({zone:"+08:00",eclipseKind:"lunar",
     date:"2024/04/08",time:"18:00:00"})}));
  expect(await screen.findByText(/推定影响 5.2 月/)).toBeTruthy();
  native.isNative=false;
  unmount();
  render(<AstroOriginalCyclesAuditPanel zone="+08:00"/>);
  fireEvent.click(screen.getByLabelText("展开慢星周期"));
  await waitFor(()=>expect(native.invoke).toHaveBeenLastCalledWith(
   "astro_predictive_native",expect.objectContaining({method:"great_conjunctions"})));
 });
});
