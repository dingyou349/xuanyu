import {chooseSelectValue} from './helpers/select';
import React from "react";
import {beforeEach,afterEach,describe,it,expect,vi} from "vitest";
import {cleanup,fireEvent,render,screen,waitFor} from "@testing-library/react";
import {
 TL_YEAR_OPTIONS,originalPrimaryAxisYears,readOriginalPrimaryAxisOverride
} from "../src/direction/astroPrimaryTimelineLayout";
import {AstroPrimaryEventTimeline} from
 "../src/direction/AstroPrimaryEventTimeline";
import {AstroPrimaryDirectionTable} from
 "../src/direction/AstroPrimaryDirectionTable";
import {readPrimaryEvent} from "../src/direction/primaryEventSelection";
import type {PdEventRow,PdQueryParams} from
 "../src/direction/primaryDirectionEngine";
const native=vi.hoisted(()=>({enabled:true,invoke:vi.fn()}));
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:()=>native.enabled,invokeUniversalBackendRpc:native.invoke
}));
vi.mock("../src/direction/AstroPrimaryDirectedEventPanel",()=>({
 AstroPrimaryDirectedEventPanel:({autoPlayToken=0}:{
  autoPlayToken?:number
 })=><span aria-label="主限事件自动播放同步" data-play-token={autoPlayToken}/>
}));
const params:PdQueryParams={
 date:"2024/04/05",time:"05:06:00",zone:"-08:00",
 lat:"57S52",lon:"124W46",pdYears:100
};
const chart={params:{...params},result:{chart:{
 objects:[{id:"Sun",lon:15}]
}}};
const golden={
 pdlist:[
  [8.423594058688536,"N_Sun_0","N_Mercury_0","Z","2032-09-07 03:47:02"],
  [-9.611153258212141,"N_Mercury_0","N_Sun_0","Z","2033-11-14 14:48:09"],
  [35.2,"N_Moon_0","N_Mars_0","Z","2059-06-05 01:05:00"]
 ],count:3,projection:"ptolemy",limitations:[]
};
beforeEach(()=>{
 localStorage.clear();sessionStorage.clear();native.enabled=true;
 native.invoke.mockReset().mockResolvedValue(golden);
});
afterEach(()=>cleanup());
describe("Windows AstroPDSphere E1真实年限与选章联动金标",()=>{
 it("直接运行WindowsgetAxisYears的10种独立golden及8档上限",()=>{
  expect([[null,100],[null,120.7],[null,0],[50,100],[80,100],
   [100,150],[120,50],[200,100],[300,50],[360,80]]
   .map(([override,base])=>originalPrimaryAxisYears(
    override as number|null,base as number)))
   .toEqual([100,121,100,50,80,100,120,200,300,360]);
  expect([...TL_YEAR_OPTIONS]).toEqual([50,80,100,120,150,200,300,360]);
 });
 it("构造器对存储年限按20至360钳制，坏值不抢pdYears默认值",()=>{
  expect(readOriginalPrimaryAxisOverride()).toBeNull();
  for(const [text,want] of [
   ["10",20],["20",20],["50",50],["360",360],["400",360]
  ] as const){
   localStorage.setItem("horosa.pdsphere.axisYears",text);
   expect(readOriginalPrimaryAxisOverride()).toBe(want);
  }
  for(const text of ["","bad","0","-1"]){
   localStorage.setItem("horosa.pdsphere.axisYears",text);
   expect(readOriginalPrimaryAxisOverride()).toBeNull();
  }
 });
 it("年龄轴选项只要求上层重算，不扩轴伪造未来应期",()=>{
  const change=vi.fn();
  const {rerender}=render(<AstroPrimaryEventTimeline rows={[]} params={params}
   baseYears={100} axisYears={100} onSelect={vi.fn()}
   onAxisYearsChange={change}/>);
  expect(screen.getByRole('combobox',{name:'主限年龄轴真实计算上限'})).toHaveAttribute('data-slot','select-trigger');
  chooseSelectValue('主限年龄轴真实计算上限','150');
  expect(change).toHaveBeenCalledWith(150);
  rerender(<AstroPrimaryEventTimeline rows={[]} params={params} baseYears={100} axisYears={150} axisYearsOverride={150} onSelect={vi.fn()} onAxisYearsChange={change}/>);
  chooseSelectValue('主限年龄轴真实计算上限','follow');
  expect(change).toHaveBeenLastCalledWith(null);
  expect(screen.getByText(/更改年限重新运行主限原生计算/)).toBeTruthy();
 });
 it("修改主限时间轴50/150/360岁会以真实pdYears重新请求原生算法",async()=>{
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await waitFor(()=>expect(screen.getByLabelText(
   "主限年龄轴真实计算上限")).toBeTruthy());
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({
    method:"primary_direction",params:expect.objectContaining({pdYears:100})
   })));
  const picker=screen.getByLabelText("主限年龄轴真实计算上限");
  for(const years of [50,150,360]){
   chooseSelectValue('主限年龄轴真实计算上限',String(years));
   await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
    "astro_predictive_native",expect.objectContaining({
     method:"primary_direction",
     params:expect.objectContaining({pdYears:years})
    })));
   expect(localStorage.getItem("horosa.pdsphere.axisYears"))
    .toBe(String(years));
  }
  chooseSelectValue('主限年龄轴真实计算上限','follow');
  await waitFor(()=>expect(localStorage.getItem(
   "horosa.pdsphere.axisYears")).toBeNull());
  expect(picker).toHaveAttribute('data-value','follow');
 });
 it("存储轴年限用于时间轴请求，表格仍使用主限年数",async()=>{
  localStorage.setItem("horosa.pdsphere.axisYears","200");
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await waitFor(()=>expect(native.invoke).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({
    method:"primary_direction",
    params:expect.objectContaining({pdYears:200})
   })));
  expect(native.invoke).toHaveBeenCalledWith(
   "astro_predictive_native",expect.objectContaining({
    method:"primary_direction",params:expect.objectContaining({pdYears:100})
   }));
  expect(screen.getByRole('combobox',{name:'主限年龄轴真实计算上限'})).toHaveAttribute('data-value','200');
 });
 it("完整未筛选真实事件轨道：点被搜索过滤的章，恢复列表并同步选盘/播放",async()=>{
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await waitFor(()=>expect(screen.getByRole("img",{
   name:"主限顺逆双泳道三车道"
  }).querySelectorAll("[data-seq]").length).toBe(3));
  const search=screen.getByPlaceholderText("搜索迫星/应星/日期…");
  fireEvent.change(search,{target:{value:"NO_SUCH_PROMITTOR"}});
  expect((search as HTMLInputElement).value).toBe("NO_SUCH_PROMITTOR");
  expect(screen.getByRole("img",{
   name:"主限顺逆双泳道三车道"
  }).querySelectorAll("[data-seq]")).toHaveLength(3);
  const event=screen.getByRole("img",{
   name:"主限顺逆双泳道三车道"
  }).querySelector('[data-seq="2"]');
  expect(event).toBeTruthy();
  fireEvent.click(event!);
  await waitFor(()=>expect((search as HTMLInputElement).value).toBe(""));
  expect(screen.getByLabelText(
   "主限事件自动播放同步").getAttribute("data-play-token")).toBe("1");
  expect(screen.getByRole("img",{
   name:"主限顺逆双泳道三车道"
  }).querySelector('[data-seq="2"]')?.getAttribute("aria-pressed")).toBe("true");
 });
 it("事件表写入的本命身份可被事件法盘读取",async()=>{
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  const event=await screen.findByRole("button",{name:/主限事件 1 .*日/});
  fireEvent.click(event);
  expect(readPrimaryEvent(params)).toMatchObject({
   degree:8.423594058688536,promittorId:"N_Sun_0",significatorId:"N_Mercury_0"
  });
 });
 it("年龄上下事件仅选行不自动播放，重复点击真实章可请求再播放",async()=>{
  render(<AstroPrimaryDirectionTable chart={chart} chartParams={params}/>);
  await waitFor(()=>expect(screen.getByRole("img",{
   name:"主限顺逆双泳道三车道"
  }).querySelectorAll("[data-seq]").length).toBe(3));
  fireEvent.click(screen.getByRole("button",{name:"下一实际事件"}));
  expect(screen.getByLabelText(
   "主限事件自动播放同步").getAttribute("data-play-token")).toBe("0");
  const event=screen.getByRole("img",{
   name:"主限顺逆双泳道三车道"
  }).querySelector('[data-seq="1"]')!;
  fireEvent.click(event);
  expect(screen.getByLabelText(
   "主限事件自动播放同步").getAttribute("data-play-token")).toBe("1");
  fireEvent.click(event);
  expect(screen.getByLabelText(
   "主限事件自动播放同步").getAttribute("data-play-token")).toBe("2");
 });
});
