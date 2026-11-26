import React from "react";
import {afterEach,describe,it,expect,vi} from "vitest";
import {act,cleanup,fireEvent,render,screen} from "@testing-library/react";
import {
 clampZoom,fitPxPerYear,niceTickStep,packLanes,chipModeOf,
 rowGlyphSegs,estSegsWidth,layoutPrimaryTimeline,
 TL_ZOOM_MIN,TL_ZOOM_MAX
} from "../src/direction/astroPrimaryTimelineLayout";
import {
 AstroPrimaryEventTimeline,originalPrimaryRowAge,originalPrimaryBirthMs
} from "../src/direction/AstroPrimaryEventTimeline";
import type {PdEventRow,PdQueryParams}
 from "../src/direction/primaryDirectionEngine";
afterEach(()=>{cleanup();localStorage.clear();});
const params:PdQueryParams={date:"2000/01/01",time:"00:00:00",
 birth:"2000/01/01 00:00:00",lat:31.2,lon:121.48,zone:"+08:00"};
const row=(seq:number,age:number,conv=false):PdEventRow=>({
 seq,degree:conv?-age:age,date:"bad",
 isConverse:conv,promittorId:seq%2?"D_Mars_120":"N_Sun_0",
 significatorId:seq%3?"N_Moon_0":"N_MC_0"
} as PdEventRow);
describe("Windows pdTimelineMath.js独立真实执行金标+G4轨道",()=>{
 it("缩放限制和自适应宽度逐数匹配Windows真实源码输出",()=>{
  expect(TL_ZOOM_MIN).toBe(2);expect(TL_ZOOM_MAX).toBe(4000);
  expect([0,2,4000,4001,Number.NaN,35.5].map(clampZoom))
   .toEqual([2,2,4000,4000,2,35.5]);
  const values=[[1000,100],[0,100],[120,360],[280,0]];
  expect(values.map(v=>fitPxPerYear(v[0],v[1])))
   .toEqual([10,.8,.8,280]);
 });
 it("刻度1/2/5/10/20/50/100同样随像素密度调整",()=>{
  expect([1,2,5,7,10,25,50,100].map(v=>niceTickStep(v)))
   .toEqual([50,50,10,10,5,2,1,1]);
 });
 it("LOD以较拥挤的一个泳道事件密度决定，而非仅看放大倍率",()=>{
  expect([[6.9,100,100],[7,100,1],[17,100,681],[400,100,681],
   [120,100,681],[25,100,200]].map(v=>chipModeOf(
    v[0],v[1],v[2]))).toEqual([false,true,false,true,true,false]);
 });
 it("三车道packLanes：四事件撞车第四降小点、不堵住后来事件",()=>{
  expect(packLanes([
   {id:"a",x:10,w:18},{id:"b",x:10,w:18},
   {id:"c",x:10,w:18},{id:"over",x:10,w:18},
   {id:"after",x:40,w:10}
  ],3,3).map(e=>[e.id,e.lane,e.overflow]))
   .toEqual([["a",0,false],["b",1,false],["c",2,false],
    ["over",0,true],["after",0,false]]);
  expect(packLanes([{id:"right",x:40,w:10},
   {id:"left",x:0,w:10}],3,3).map(e=>e.id))
   .toEqual(["left","right"]);
 });
 it("ywastrochartASCII槽位而非Unicode符号：行星相位、映点和宫头",()=>{
  const rows=[{promittorId:"D_Mars_120",significatorId:"N_Sun_0"},
   {promittorId:"A_Moon_0",significatorId:"N_MC_0"},
   {promittorId:"FS_Aldebaran_0",significatorId:"HC_Cusp3_0"}];
  expect(rows.map(rowGlyphSegs)).toEqual([
   [{t:"E",astro:true},{t:"S",astro:true},{t:"→",astro:false},
    {t:"A",astro:true}],
   [{t:"B",astro:true},{t:"映",astro:false},{t:"→",astro:false},
    {t:"1",astro:true}],
   [{t:"★Aldebaran",astro:false},{t:"→",astro:false},
    {t:"3宫头",astro:false}]
  ]);
  expect(estSegsWidth(rows[0]&&rowGlyphSegs(rows[0]),12.5,14)).toBe(54);
  expect(estSegsWidth([{t:"A",astro:true},{t:"→",astro:false},
   {t:"G",astro:true}],12.5,14)).toBe(45);
 });
 it("全局布局分顺逆两条独立泳道，每条三车道，拥挤局部小点兜底",()=>{
  const dense=[row(1,10),row(2,10),row(3,10),row(4,10),
   row(5,10,true),row(6,10,true),row(7,10,true),row(8,10,true),
   row(9,20)];
  const layout=layoutPrimaryTimeline(dense,NaN,100,1000,
   originalPrimaryRowAge);
  expect(layout.chipMode).toBe(true);
  const d=layout.events.filter(e=>!e.conv);
  const c=layout.events.filter(e=>e.conv);
  expect(d.length).toBe(5);expect(c.length).toBe(4);
  expect(d.some(e=>e.overflow)).toBe(true);
  expect(c.some(e=>e.overflow)).toBe(true);
  expect(new Set(d.map(e=>e.lane)).size).toBe(3);
  expect(new Set(c.map(e=>e.lane)).size).toBe(3);
  expect(Math.max(...d.map(e=>e.y))).toBeLessThan(Math.min(...c.map(e=>e.y)));
 });
 it("缩至点档时星体重要度分级、拥挤行也保留可点选数据",()=>{
  const many=[row(1,10),row(2,10),row(3,10,true),
   row(4,10,true),row(5,13)];
  const layout=layoutPrimaryTimeline(many,NaN,100,3,originalPrimaryRowAge);
  expect(layout.chipMode).toBe(false);
  expect(layout.events).toHaveLength(many.length);
  expect(layout.events.filter(e=>e.conv).length).toBe(2);
  expect(layout.events.every(e=>e.r>0&&e.lane>=0&&e.lane<3)).toBe(true);
 });
 it("完整时间轴有双泳道G4和缩放适配控件，点事件仍回传真实row",()=>{
  const select=vi.fn();
  const rows=[row(1,10),row(2,20,true),row(3,30)];
  render(<AstroPrimaryEventTimeline rows={rows} params={params}
   axisYears={100} selectedSeq={2} onSelect={select}/>);
  expect(screen.getByLabelText("主限G4双泳道生命时间轴")).toBeTruthy();
  expect(screen.getByRole("img",{
   name:"主限顺逆双泳道三车道"})).toBeTruthy();
  expect(screen.getByLabelText("主限时间轴缩放每年像素")).toBeTruthy();
  expect(screen.getByRole("button",{name:"适配"})).toBeTruthy();
  const svg=screen.getByRole("img",{name:"主限顺逆双泳道三车道"});
  expect(svg.querySelectorAll("[data-event-lane=direct]")).toHaveLength(2);
  expect(svg.querySelectorAll("[data-event-lane=converse]")).toHaveLength(1);
  const selectedNode=svg.querySelector('[data-seq="2"]');
  expect(selectedNode?.getAttribute("aria-pressed")).toBe("true");
  fireEvent.click(svg.querySelector('[data-seq="3"]')!);
  expect(select).toHaveBeenCalledTimes(1);
  expect(select.mock.calls[0][0]).toBe(rows[2]);
 });
 it("密集真实章触发LOD切换且保存缩放，空表不制造点位",()=>{
  const select=vi.fn();
  const rows=[row(1,10),row(2,20,true),row(3,30)];
  const view=render(<AstroPrimaryEventTimeline rows={rows} params={params}
   axisYears={100} onSelect={select}/>);
  const slider=screen.getByLabelText("主限时间轴缩放每年像素");
  fireEvent.change(slider,{target:{value:"200"}});
  expect(localStorage.getItem("horosa.pdsphere.tlZoom")).toBe("200");
  expect(Number.isFinite(screen.getByLabelText("主限时间轴横向滚动视口").scrollLeft)).toBe(true);
  expect(screen.getByText("事件章")).toBeTruthy();
  fireEvent.change(slider,{target:{value:"2"}});
  expect(screen.getByText("密度色点")).toBeTruthy();
  fireEvent.click(screen.getByRole("button",{name:"适配"}));
  expect(localStorage.getItem("horosa.pdsphere.tlZoom")).toBe("");
  view.rerender(<AstroPrimaryEventTimeline rows={[]} params={params}
   axisYears={100} onSelect={select}/>);
  expect(screen.getByRole("img",{name:"主限顺逆双泳道三车道"})
   .querySelectorAll("[data-seq]")).toHaveLength(0);
  expect(select).not.toHaveBeenCalled();
 });
 it("轴拖动期间只高亮预览，松开300ms后才定案，不会拉盘反复计算",()=>{
  vi.useFakeTimers();
  const select=vi.fn();
  const rows=[row(1,10),row(2,20,true),row(3,30)];
  render(<AstroPrimaryEventTimeline rows={rows} params={params}
   axisYears={100} onSelect={select}/>);
  const svg=screen.getByRole("img",{
   name:"主限顺逆双泳道三车道"});
  fireEvent.pointerDown(svg,{pointerId:1,clientX:84});
  fireEvent.pointerMove(svg,{pointerId:1,clientX:148});
  act(()=>vi.advanceTimersByTime(500));
  expect(select).not.toHaveBeenCalled();
  fireEvent.pointerUp(svg,{pointerId:1,clientX:148});
  act(()=>vi.advanceTimersByTime(299));
  expect(select).not.toHaveBeenCalled();
  act(()=>vi.advanceTimersByTime(1));
  expect(select).toHaveBeenCalledTimes(1);
  expect(rows).toContain(select.mock.calls[0][0]);
  vi.useRealTimers();
 });
 it("缩放仅改变显示密度，普通滚轮横移及Ctrl滚轮缩放不重排年表源",()=>{
  const rows=[row(1,10),row(2,20,true),row(3,30)];
  const select=vi.fn();
  render(<AstroPrimaryEventTimeline rows={rows} params={params}
   axisYears={100} onSelect={select}/>);
  const scroll=screen.getByLabelText("主限时间轴横向滚动视口");
  fireEvent.wheel(scroll,{deltaY:50});
  expect(scroll.scrollLeft).toBe(50);
  const ppy=screen.getByLabelText("主限时间轴缩放密度").textContent;
  fireEvent.wheel(scroll,{ctrlKey:true,deltaY:-100,clientX:110});
  expect(screen.getByLabelText("主限时间轴缩放密度").textContent)
   .not.toBe(ppy);
  expect(localStorage.getItem("horosa.pdsphere.tlZoom")).not.toBeNull();
  expect(select).not.toHaveBeenCalled();
 });
});
