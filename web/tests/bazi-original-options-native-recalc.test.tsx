import { chooseSelectOption } from "./helpers/select";
import React from "react";
import {describe,it,expect,vi,beforeEach} from "vitest";
import {render,screen,fireEvent} from "@testing-library/react";
import {BaZiSettingsSidebar} from "../src/renderers/BaZiSettingsSidebar";
import {DEFAULT_BAZI_OPT} from "../src/renderers/baziSettings/baziSettingsConstants";
import {baziZiHourBoundary,buildBaZiNativeRecalculateParams,
 isBaziCalculationOption,shiftBaZiCivilTime} from "../src/renderers/baziSettings/baziCalculationInput";
import {validateChart} from "../src/archive/types";
vi.mock("../src/components/ui/apple",()=>({
 AppleSelect:({label,title,value,onChange,options,disabled}:any)=><label>
  {label||title||"选择"}
  <select aria-label={label||title||"选择"} value={String(value)} disabled={disabled}
   onChange={e=>onChange(e.target.value)}>
   {(options||[]).map((v:any)=><option key={String(v.value)} value={String(v.value)}>{v.label}</option>)}
  </select>
 </label>
}));
const fields={date:"2003-11-28",time:"23:30:25",zone:"+08:00",
 cityName:"黄岩区",latitude:28.65,longitude:121.26};
beforeEach(()=>localStorage.removeItem("baziopt"));
describe("星阙Windows 八字全计算选项实时原生链（11种选项、四种晚子时）",()=>{
 it("原版晚子时四种模式逐项映射两个日界值",()=>{
  expect(baziZiHourBoundary("zichu")).toEqual([1,1]);
  expect(baziZiHourBoundary("zichuToday")).toEqual([1,0]);
  expect(baziZiHourBoundary("yezi")).toEqual([0,1]);
  expect(baziZiHourBoundary("zizheng")).toEqual([0,0]);
 });
 it("11种起盘参数是计算参数，UI样式与显示设置不必重新调用Rust",()=>{
  for(const key of ["gender","timeAlg","phaseType","godKeyPos","ziHourMode",
   "minggongMethod","fenyeVersion","southMonth","dayunPrecision",
   "cangVersion","zodiacBoundary"] as const){
    expect(isBaziCalculationOption(key)).toBe(true);
  }
  for(const key of ["school","showRelations","showShenSha","shenshaGroups",
   "showXiaoyun","ageStyle","uiMode","onlyZiGanShen"] as const){
    expect(isBaziCalculationOption(key)).toBe(false);
  }
 });
 it("原版计算口径及已有存盘参数透传至Tauri扁平选项+嵌套选项",()=>{
  const original={date:"1999-01-01",time:"00:00",customOriginalFlag:99,
   options:{legacyOtherSetting:"keep",timeAlg:3,ziHourMode:"zizheng"}};
  const opt={...DEFAULT_BAZI_OPT,gender:0,timeAlg:1,
   ziHourMode:"yezi" as const,godKeyPos:"年日" as const,
   minggongMethod:"shufa" as const,dayunPrecision:"integer" as const};
  const out=buildBaZiNativeRecalculateParams(original,fields,opt);
  expect(out).toMatchObject({date:"2003-11-28",time:"23:30:25",
   lat:28.65,lon:121.26,latitude:28.65,longitude:121.26,
   zone:"+08:00",gender:0,timeAlg:1,godKeyPos:"年日",
   minggongMethod:"shufa",dayunPrecision:"integer",
   after23NewDay:0,lateZiHourUseNextDay:1,customOriginalFlag:99,
   options:{legacyOtherSetting:"keep",timeAlg:1,ziHourMode:"yezi",
    after23NewDay:0,lateZiHourUseNextDay:1}});
 });
 it("修改晚子时选项立刻按当前输入重算，四种边界不使用过期props",()=>{
  const recalc=vi.fn(),setOpt=vi.fn();
  render(<BaZiSettingsSidebar chartData={{params:{...fields,options:{custom:"persist"}}}}
   baziOpt={DEFAULT_BAZI_OPT} onUpdateBaziOpt={setOpt} onRecalculate={recalc}/>);
  chooseSelectOption("晚子时", "夜子时（日守今·时干次日）");
  expect(setOpt).toHaveBeenCalledWith(expect.objectContaining({ziHourMode:"yezi"}));
  expect(recalc).toHaveBeenCalledTimes(1);
  expect(recalc.mock.lastCall?.[0]).toMatchObject({
   date:"2003-11-28",time:"23:30:25",
   after23NewDay:0,lateZiHourUseNextDay:1,
   options:{custom:"persist",ziHourMode:"yezi",after23NewDay:0,lateZiHourUseNextDay:1}});
 });
 it("时间算法、神煞查法等修改会重算，显示开关不重复触发",()=>{
  const recalc=vi.fn();
  render(<BaZiSettingsSidebar chartData={{params:fields}} baziOpt={DEFAULT_BAZI_OPT}
    onUpdateBaziOpt={()=>{}} onRecalculate={recalc}/>);
  chooseSelectOption("时间算法", "平太阳时");
  expect(recalc.mock.lastCall?.[0]).toMatchObject({timeAlg:3,options:{timeAlg:3}});
  fireEvent.click(screen.getByRole("tab", { name: "口径" }));
  chooseSelectOption("神煞查法", "年日都查");
  expect(recalc.mock.lastCall?.[0]).toMatchObject({godKeyPos:"年日",options:{godKeyPos:"年日"}});
  const count=recalc.mock.calls.length;
  chooseSelectOption("主用流派", /纳音/);
  expect(recalc.mock.calls.length).toBe(count);
 });
 it("性别只发出一次重算，坤造参数传给真实后端而非缓存数据",()=>{
  const recalc=vi.fn();
  render(<BaZiSettingsSidebar chartData={{params:fields}} baziOpt={DEFAULT_BAZI_OPT}
    onUpdateBaziOpt={()=>{}} onRecalculate={recalc}/>);
  chooseSelectOption("性别", "女");
  expect(recalc).toHaveBeenCalledTimes(1);
  expect(recalc.mock.lastCall?.[0]).toMatchObject({gender:0,options:{gender:0}});
 });
  it("验证 validateChart 对数字性别 (0/1) 和字符串性别均能防御性兼容并通过，不抛出异常",()=>{
   const chartWithNumericFemale: any = {
    name: "测试坤造",
    kind: "bazi",
    coreVersion: "horosa-rust-core-0.3",
    calculatedAt: new Date().toISOString(),
    params: {
     date: "2003-11-28",
     time: "23:30:25",
     zone: "+08:00",
     latitude: 28.65,
     longitude: 121.26,
     gender: 0,
    },
    result: {},
   };
   validateChart(chartWithNumericFemale);
   expect(chartWithNumericFemale.params.gender).toBe("female");

   const chartWithNumericMale: any = {
    name: "测试乾造",
    kind: "bazi",
    coreVersion: "horosa-rust-core-0.3",
    calculatedAt: new Date().toISOString(),
    params: {
     date: "2003-11-28",
     time: "23:30:25",
     zone: "+08:00",
     latitude: 28.65,
     longitude: 121.26,
     gender: 1,
    },
    result: {},
   };
   validateChart(chartWithNumericMale);
   expect(chartWithNumericMale.params.gender).toBe("male");
  });
});
describe("八字五档微调采用命盘本地民用时间而非主机时区",()=>{
 it("4分钟与1小时跨午夜、跨年度正确保留秒",()=>{
  expect(shiftBaZiCivilTime("2025-12-31","23:58:25","4m",1)).toEqual({
   date:"2026-01-01",time:"00:02:25"});
  expect(shiftBaZiCivilTime("2026-01-01","00:10:25","1h",-1)).toEqual({
   date:"2025-12-31",time:"23:10:25"});
 });
 it("31日按月微调截到目标月末；闰年2/29按年截为2/28",()=>{
  expect(shiftBaZiCivilTime("2024-01-31","16:30:25","1mo",1)).toEqual({
   date:"2024-02-29",time:"16:30:25"});
  expect(shiftBaZiCivilTime("2025-01-31","16:30:25","1mo",1)).toEqual({
   date:"2025-02-28",time:"16:30:25"});
  expect(shiftBaZiCivilTime("2024-02-29","16:30:25","1y",1)).toEqual({
   date:"2025-02-28",time:"16:30:25"});
 });
 it("跨夏令时日期仍精确跳一民用小时，不偷换主机时区",()=>{
  expect(shiftBaZiCivilTime("2026-03-08","01:45:00","1h",1)).toEqual({
   date:"2026-03-08",time:"02:45:00"});
 });
 it("无效日期和超界时间严格拒绝，不能凭空制造排盘",()=>{
  expect(()=>shiftBaZiCivilTime("2025-02-29","11:00","4m",1)).toThrow();
  expect(()=>shiftBaZiCivilTime("2025-12-01","24:00","4m",1)).toThrow();
 });
});
