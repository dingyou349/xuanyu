import React from "react";
import {afterEach,describe,expect,it,vi} from "vitest";
import {act,cleanup,fireEvent,render,screen} from "@testing-library/react";
import {AstroPrimaryEventTimeline,originalPrimaryBirthMs,
 originalNearestPrimaryRowIndex,originalPrimaryRowAge,
 ORIGINAL_PRIMARY_TIMELINE_DEBOUNCE_MS}
 from "../src/direction/AstroPrimaryEventTimeline";
import type {PdEventRow,PdQueryParams}
 from "../src/direction/primaryDirectionEngine";
afterEach(()=>{cleanup();vi.useRealTimers();});
const params:PdQueryParams={
 date:"2000/01/01",time:"00:00:00",birth:"2000/01/01 00:00:00",
 zone:"+08:00",lat:31.2,lon:121.4,pdYears:100
};
const rows=[
 {seq:1,date:"2010/01/01 00:00:00",degree:12.5,isConverse:false,
  promittorId:"N_Sun_0",significatorId:"N_Moon_0"},
 {seq:2,date:"2015/07/01 00:00:00",degree:-8,isConverse:true,
  promittorId:"D_Mars_60",significatorId:"N_MC_0"},
 {seq:3,date:"unparseable",degree:28,isConverse:false,
  promittorId:"N_Venus_0",significatorId:"N_Asc_0"},
 {seq:4,date:"2023/01/01 00:00:00",degree:17,isConverse:false,
  promittorId:"N_Mercury_0",significatorId:"N_Sun_0"}
] as PdEventRow[];
const close=(a:number,b:number)=>expect(a).toBeCloseTo(b,8);
describe("Windows pdSphereMath/ AstroPDSphere主限真实生命周期时间轴",()=>{
 it(" rowAgeYears 365.2425日/年与真实日期执行金标一致",()=>{
  const birth=originalPrimaryBirthMs(params);
  expect(birth).toBe(946656000000);
  [10.001574296529018,15.496553659554953,28,23.00115676571045]
   .forEach((golden,i)=>close(originalPrimaryRowAge(rows[i],birth),golden));
  expect(originalPrimaryRowAge({
   date:"1998-01-01",degree:-9},birth)).toBe(9);
 });
 it(" nearestRowIndexByAge: 真实表行索引、非法/空数组与相等距离选择第一条",()=>{
  const birth=originalPrimaryBirthMs(params);
  [0,10,12.8,20,27.9,99,NaN].forEach((age,i)=>
   expect(originalNearestPrimaryRowIndex(rows,age,birth))
    .toBe([0,0,1,3,2,2,-1][i]));
  expect(originalNearestPrimaryRowIndex([
   {date:"bad",degree:10},{date:"bad",degree:12}
  ],11,NaN)).toBe(0);
  expect(originalNearestPrimaryRowIndex([],11,birth)).toBe(-1);
 });
 it("年龄轴仅渲染已计算事件，不插值合成新应期",()=>{
  render(<AstroPrimaryEventTimeline rows={rows} params={params}
   axisYears={100} onSelect={vi.fn()}/>);
  expect(screen.getByRole("region",{
   name:"主限真实事件生命时间轴"})).toBeTruthy();
  expect(screen.getByText(/4 条已计算事件/)).toBeTruthy();
  expect((screen.getByLabelText(
   "主限真实事件年龄定位") as HTMLInputElement).max).toBe("100");
  expect(screen.getByLabelText(
   "主限时间轴最近真实事件").textContent).toContain("N_Sun_0");
 });
 it("键盘改变年龄草稿后仍按原来的延迟提交真实事件",()=>{
  vi.useFakeTimers();
  const select=vi.fn();
  render(<AstroPrimaryEventTimeline rows={rows} params={params}
   axisYears={100} onSelect={select}/>);
  const slider=screen.getByRole("slider",{name:"主限真实事件年龄定位"});
  fireEvent.keyDown(slider,{key:"End"});
  expect(slider).toHaveValue("100");
  expect(select).not.toHaveBeenCalled();
  act(()=>vi.advanceTimersByTime(ORIGINAL_PRIMARY_TIMELINE_DEBOUNCE_MS));
  expect(select).toHaveBeenCalledTimes(1);
  expect(select.mock.calls[0][0].seq).toBe(3);
 });
 it("拖动年龄后300ms才选最近原始事件，连续拖动只触发最后一条",()=>{
  vi.useFakeTimers();
  const select=vi.fn();
  render(<AstroPrimaryEventTimeline rows={rows} params={params}
   axisYears={100} onSelect={select}/>);
  const slider=screen.getByLabelText("主限真实事件年龄定位");
  fireEvent.change(slider,{target:{value:"15"}});
  act(()=>vi.advanceTimersByTime(200));
  expect(select).not.toHaveBeenCalled();
  fireEvent.change(slider,{target:{value:"22.9"}});
  act(()=>vi.advanceTimersByTime(
   ORIGINAL_PRIMARY_TIMELINE_DEBOUNCE_MS-1));
  expect(select).not.toHaveBeenCalled();
  act(()=>vi.advanceTimersByTime(1));
  expect(select).toHaveBeenCalledTimes(1);
  expect(select.mock.calls[0][0].seq).toBe(4);
 });
 it("上下事件按真实日期年龄排序，反向弧同样显示在生命时间轴",()=>{
  const select=vi.fn();
  render(<AstroPrimaryEventTimeline rows={rows} params={params}
   axisYears={100} selectedSeq={2} onSelect={select}/>);
  expect(screen.getByLabelText("主限时间轴最近真实事件")
   .textContent).toContain("逆向");
  fireEvent.click(screen.getByRole("button",{name:"下一实际事件"}));
  expect(select.mock.calls[0][0].seq).toBe(4);
  fireEvent.click(screen.getByRole("button",{name:"上一实际事件"}));
  expect(select.mock.calls[1][0].seq).toBe(1);
 });
 it("参数脏态、计算中、无年表均禁用时间轴，不提交伪选中",()=>{
  const select=vi.fn();
  const {rerender}=render(<AstroPrimaryEventTimeline rows={rows}
   params={params} axisYears={100} disabled onSelect={select}/>);
  expect((screen.getByLabelText(
   "主限真实事件年龄定位") as HTMLInputElement).disabled).toBe(true);
  expect(screen.getByText(/参数已变化或正在计算/)).toBeTruthy();
  rerender(<AstroPrimaryEventTimeline rows={[]} params={params}
   axisYears={100} onSelect={select}/>);
  expect((screen.getByLabelText(
   "主限真实事件年龄定位") as HTMLInputElement).disabled).toBe(true);
  expect(screen.getByText(/尚无可定位的真实主限事件/)).toBeTruthy();
  expect(select).not.toHaveBeenCalled();
 });
 it("卸载和年表源参数更换时取消未提交的300ms事件选择",()=>{
  vi.useFakeTimers();
  const select=vi.fn();
  const view=render(<AstroPrimaryEventTimeline rows={rows}
   params={params} axisYears={100} onSelect={select}/>);
  fireEvent.change(screen.getByLabelText("主限真实事件年龄定位"),
   {target:{value:"17"}});
  view.rerender(<AstroPrimaryEventTimeline rows={rows.slice(1)}
   params={{...params,date:"2001/01/01"}} axisYears={100}
   onSelect={select}/>);
  act(()=>vi.advanceTimersByTime(350));
  expect(select).not.toHaveBeenCalled();
  view.unmount();
 });
});
