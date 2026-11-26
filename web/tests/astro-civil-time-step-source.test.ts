import {describe,expect,it} from "vitest";
import {shiftAstroCivilTime} from "../src/renderers/astroSettings/astroCivilStep";
describe("占星输入时间 微调不丢失0点、不误入1900年代或宿主时区",()=>{
 it("公元1-99年准确推进，1年不是1901年",()=>{
  expect(shiftAstroCivilTime("0009-01-01","00:00:00","1d",-1))
   .toEqual({date:"0008-12-31",time:"00:00:00"});
  expect(shiftAstroCivilTime("0099-12-31","23:59:59","1m",1))
   .toEqual({date:"0100-01-01",time:"00:00:59"});
  expect(shiftAstroCivilTime("0001-12-31","00:00:00","1y",1))
   .toEqual({date:"0002-12-31",time:"00:00:00"});
 });
 it("午夜无静默替换为18:35:25，分钟零、秒零准确",()=>{
  expect(shiftAstroCivilTime("2024-10-14","00:00:00","10m",-1))
   .toEqual({date:"2024-10-13",time:"23:50:00"});
  expect(shiftAstroCivilTime("2024-10-14","00:00:00","5m",1))
   .toEqual({date:"2024-10-14",time:"00:05:00"});
 });
 it("公历闰年/月底切换自然截断，年月不会溢入3月",()=>{
  expect(shiftAstroCivilTime("2024-01-31","12:00:00","1mo",1))
   .toEqual({date:"2024-02-29",time:"12:00:00"});
  expect(shiftAstroCivilTime("2023-01-31","12:00:00","1mo",1))
   .toEqual({date:"2023-02-28",time:"12:00:00"});
  expect(shiftAstroCivilTime("2000-02-29","11:10:20","1y",1))
   .toEqual({date:"2001-02-28",time:"11:10:20"});
  expect(shiftAstroCivilTime("1700-02-28","00:00:00","1d",1))
   .toEqual({date:"1700-03-01",time:"00:00:00"});
 });
 it("输入非法日期拒绝而不是让JS静默归一化",()=>{
  for(const [d,t] of [
   ["2025-02-29","00:00:00"],["2024-01-01","24:00:00"],
   ["2024-13-01","08:00:00"],["0000-01-01","00:00:00"],
   ["2024-01-01","08:60:00"]]){
   expect(()=>shiftAstroCivilTime(d,t,"1m",1)).toThrow();
  }
 });
 it("公历时间变化不会由宿主 DST 跳变改写民用时刻",()=>{
  expect(shiftAstroCivilTime("2026-03-08","01:59:59","1m",1))
   .toEqual({date:"2026-03-08",time:"02:00:59"});
  expect(shiftAstroCivilTime("2026-11-01","01:30:00","1h",1))
   .toEqual({date:"2026-11-01",time:"02:30:00"});
 });
});
