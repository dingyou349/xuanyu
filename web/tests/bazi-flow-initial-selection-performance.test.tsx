import React from "react";
import {afterEach, describe, expect, it, vi} from "vitest";
import {fireEvent, render, screen, waitFor} from "@testing-library/react";
import {BaZiLuckFlowPanel} from "../src/renderers/BaZiLuckFlowPanel";
import {fetchBaziNativeFlow} from "../src/renderers/baziNativeFlowBridge";

vi.mock("../src/renderers/baziNativeFlowBridge", async importOriginal => ({
 ...(await importOriginal<typeof import("../src/renderers/baziNativeFlowBridge")>()),
 fetchBaziNativeFlow:vi.fn(async (kind:string,params:any)=>{
  if(kind==="hours")return [];
  if(kind==="days")return [5,15,25].map(day=>({
   year:params.year,month:params.month,day,ganzi:day===15?"乙丑":"甲子"
  }));
  throw Error("fixture includes original monthly data");
 })
}));

afterEach(()=>{vi.useRealTimers();vi.clearAllMocks();});

const baziResult={
 fourColumns:{day:{stem:{cell:"乙"}}},
 nongli:{clockTime:"1990-01-01 12:00:00"},
 direction:[{startYear:2026,age:36,mainDirect:{ganzi:"壬午"},subDirect:[{
  ganzi:"丙午",flowMonths:[
   {year:2026,month:2,day:4,term:"立春",ganzi:"庚寅"},
   {year:2026,month:6,day:5,term:"芒种",ganzi:"甲午"},
   {year:2026,month:7,day:7,term:"小暑",ganzi:"乙未"},
  ]
 }]}]
};

describe("八字流盘首次定位",()=>{
 it("直接加载今日对应的流月和流日，不先计算第一项",async()=>{
  vi.useFakeTimers({toFake:["Date"]});
  vi.setSystemTime(new Date(2026,5,15,12));
  const selection=vi.fn();
  render(<BaZiLuckFlowPanel baziResult={baziResult} onSelectionChange={selection}/>);
  await waitFor(()=>expect(screen.getByText("6/15 乙丑")).toBeTruthy());
  await waitFor(()=>expect(vi.mocked(fetchBaziNativeFlow)).toHaveBeenCalledWith("hours",
   expect.objectContaining({year:2026,month:6,day:15})));
  const calls=vi.mocked(fetchBaziNativeFlow).mock.calls;
  expect(calls.filter(([kind])=>kind==="days").map(([,params])=>params.month)).toEqual([6,7]);
  expect(calls.filter(([kind])=>kind==="hours").map(([,params])=>params.day)).toEqual([15]);
  const months=selection.mock.calls.map(([value])=>value.monthPillar?.ganzi).filter(Boolean);
  const days=selection.mock.calls.map(([value])=>value.dayPillar?.ganzi).filter(Boolean);
  expect(months).toEqual(expect.arrayContaining(["甲午"]));
  expect(months).not.toContain("庚寅");
  expect(days).toEqual(expect.arrayContaining(["乙丑"]));
  expect(days).not.toContain("甲子");
 });
 it("受控流月和流日仍以调用方选择为准",async()=>{
  vi.useFakeTimers({toFake:["Date"]});
  vi.setSystemTime(new Date(2026,5,15,12));
  render(<BaZiLuckFlowPanel baziResult={baziResult} selectedMonthIdx={0} selectedDayIdx={0}/>);
  await waitFor(()=>expect(screen.getByText("2/5 甲子")).toBeTruthy());
  await waitFor(()=>expect(vi.mocked(fetchBaziNativeFlow)).toHaveBeenCalledWith("hours",
   expect.objectContaining({year:2026,month:2,day:5})));
  expect(vi.mocked(fetchBaziNativeFlow).mock.calls.filter(([kind])=>kind==="days")
   .map(([,params])=>params.month)).toEqual([2,3]);
 });
 it("用户切换流月后仍回到该月第一天",async()=>{
  vi.useFakeTimers({toFake:["Date"]});
  vi.setSystemTime(new Date(2026,5,15,12));
  render(<BaZiLuckFlowPanel baziResult={baziResult}/>);
  await waitFor(()=>expect(screen.getByText("6/15 乙丑")).toBeTruthy());
  fireEvent.click(screen.getByRole("radio",{name:/^立春 2\/4/}));
  await waitFor(()=>expect(screen.getByText("2/5 甲子")).toBeTruthy());
 });
 it("换盘后重新定位今天，不沿用上一张盘的手动流月",async()=>{
  vi.useFakeTimers({toFake:["Date"]});
  vi.setSystemTime(new Date(2026,5,15,12));
  const view=render(<BaZiLuckFlowPanel baziResult={baziResult}/>);
  await waitFor(()=>expect(screen.getByText("6/15 乙丑")).toBeTruthy());
  fireEvent.click(screen.getByRole("radio",{name:/^立春 2\/4/}));
  await waitFor(()=>expect(screen.getByText("2/5 甲子")).toBeTruthy());
  view.rerender(<BaZiLuckFlowPanel baziResult={{...baziResult}}/>);
  await waitFor(()=>expect(screen.getByText("6/15 乙丑")).toBeTruthy());
 });
});
