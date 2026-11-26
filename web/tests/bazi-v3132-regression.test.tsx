import React from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";
import * as offline from "../src/platform/baziOfflineShenShaOriginal";
import { computeBazi } from "../src/platform/offline/offlineBazi";
import * as zeri from "../src/platform/zeri/baziShenShaLocal.js";
import { BaZiSettingsSidebar } from "../src/renderers/BaZiSettingsSidebar";
import { DEFAULT_BAZI_OPT } from "../src/renderers/baziSettings/baziSettingsConstants";
import { restoreBaZiChartOptions } from "../src/renderers/baziSettings/baziChartRestore";
import { buildBaziSnapshotText } from "../src/ai/original/eastern/baziSnapshot";

const p = (g: string, z: string) => ({stem:{cell:g},branch:{cell:z}});
const four = (mz: string, yg="甲", yz="子", dg="戊", dz="午", tg="壬", tz="丑") => ({
 year:p(yg,yz),month:p("丙",mz),day:p(dg,dz),time:p(tg,tz)
});

describe("星阙 3.13.1 八字神煞口径", () => {
 it.each([offline, zeri])("天德十二月同时查柱干或柱支；卯月月德为甲", (engine) => {
  const tiande: Record<string,string> = {寅:"丁",卯:"申",辰:"壬",巳:"辛",午:"亥",未:"甲",申:"癸",酉:"寅",戌:"丙",亥:"乙",子:"巳",丑:"庚"};
  for (const [month,hit] of Object.entries(tiande)) {
   const onStem = "甲乙丙丁戊己庚辛壬癸".includes(hit);
   const g=onStem?hit:"甲", z=onStem?"子":hit;
   const chart=four(month,"甲","子",g,z);
   expect(engine.calcFourPillarShenSha(chart,"年").day, month).toContain("天德贵人");
   expect(engine.calcFlowShenSha(chart,g,z), month).toContain("天德贵人");
   expect(engine.calcPillarShenSha({monthZhi:month},{gan:g,zhi:z},"年"),month).toContain("天德贵人");
  }
  const chart=four("卯","丙","子","甲","午");
  expect(engine.calcFourPillarShenSha(chart,"年").day).toContain("月德贵人");
  expect(engine.calcFlowShenSha(chart,"甲","午")).toContain("月德贵人");
 });
 it.each([offline, zeri])("年柱以日支查破碎", (engine) => {
  const chart=four("辰","丁","巳","甲","子");
  expect(engine.calcFourPillarShenSha(chart,"日").year).toContain("破碎");
  expect(engine.calcFourPillarShenSha(chart,"年").year).not.toContain("破碎");
 });
 it.each([offline, zeri])("寅月天医两家互斥，本命、流运和单柱一致", (engine) => {
  const base={yearGan:"甲",yearZhi:"子",monthZhi:"寅",dayGan:"戊",dayZhi:"午"};
  for(const [school,expected] of [["xieji","戌"],["ziping","丑"]]) {
   for(const branch of ["戌","丑","辰"]) {
    const opts={tianyiSchool:school};
    const chart=four("寅","甲","子","戊","午","壬",branch);
    const has=branch===expected;
    expect(engine.calcFourPillarShenSha(chart,"年",opts).time.includes("天医")).toBe(has);
    expect(engine.calcFlowShenSha(chart,"壬",branch,opts).includes("天医")).toBe(has);
    expect(engine.calcPillarShenSha(base,{gan:"壬",zhi:branch},"年",opts).includes("天医")).toBe(has);
    expect(engine.calcFlowShenSha(chart,"壬",branch,opts).includes("地医")).toBe(school==="xieji"&&branch==="辰");
   }
  }
 });
 it("选择天医口径触发计算，并随命盘恢复", () => {
  const recalc=vi.fn();
  render(<BaZiSettingsSidebar chartData={{params:{date:"2000-04-15",time:"12:00:00",zone:"+08:00"}}} baziOpt={DEFAULT_BAZI_OPT} onUpdateBaziOpt={()=>{}} onRecalculate={recalc}/>);
  fireEvent.click(screen.getByRole("tab", { name: "口径" }));
  chooseSelectOption("天医口径", /子平/);
  expect(recalc.mock.lastCall?.[0]).toMatchObject({tianyiSchool:"ziping",options:{tianyiSchool:"ziping"}});
  expect(restoreBaZiChartOptions(recalc.mock.lastCall?.[0],DEFAULT_BAZI_OPT).tianyiSchool).toBe("ziping");
 });
 it("快照说明实际天医口径", () => {
  const text=buildBaziSnapshotText({tianyiSchool:"ziping"} as any, {bazi:{fourColumns:four("寅")}} as any);
  expect(text).toContain("天医口径：子平");
 });
 it("离线排盘使用嵌套天医选项，并记录实际计算口径", () => {
  const base={date:"2026-02-08",time:"10:00:00",zone:"+08:00",timeAlg:1};
  const result=computeBazi({...base,tianyiSchool:"xieji",options:{tianyiSchool:"ziping"}}).bazi.fourColumns;
  expect(result.tianyiSchool).toBe("ziping");
  expect(restoreBaZiChartOptions({tianyiSchool:"xieji",options:{tianyiSchool:"ziping"}},DEFAULT_BAZI_OPT).tianyiSchool).toBe("ziping");
  expect(result.day.neutralGods).toContain("天医");
 });
 it("快照优先使用已计算结果的天医口径，并兼容档案嵌套选项", () => {
  const computed={...four("寅"), tianyiSchool:"ziping"};
  expect(buildBaziSnapshotText({tianyiSchool:"xieji"} as any, {bazi:{fourColumns:computed}} as any)).toContain("天医口径：子平");
  expect(buildBaziSnapshotText({options:{tianyiSchool:"ziping"}} as any, {bazi:{fourColumns:four("寅")}} as any)).toContain("天医口径：子平");
 });
});
