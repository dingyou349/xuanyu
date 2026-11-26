import {describe,it,expect} from "vitest";
import {shiftBaZiCivilTime} from "../src/renderers/baziSettings/baziCalculationInput";

describe("八字最终口径覆盖: 日期五档步进与原典 display year/混合历法",()=>{
  it("1582 跳历: 10月4日后一天为15日, 四分钟跨界也跳到15日",()=>{
    expect(shiftBaZiCivilTime("1582-10-04","22:00:00","1d",1)).toEqual({
      date:"1582-10-15",time:"22:00:00"});
    expect(shiftBaZiCivilTime("1582-10-15","22:00:00","1d",-1)).toEqual({
      date:"1582-10-04",time:"22:00:00"});
    expect(shiftBaZiCivilTime("1582-10-04","23:58:15","4m",1)).toEqual({
      date:"1582-10-15",time:"00:02:15"});
    expect(()=>shiftBaZiCivilTime("1582-10-10","12:00:00","1d",1)).toThrow();
  });
  it("源日历 1500 年儒略闰日有效; 1700年公历非闰",()=>{
    expect(shiftBaZiCivilTime("1500-02-28","08:20:45","1d",1)).toEqual({
      date:"1500-02-29",time:"08:20:45"});
    expect(shiftBaZiCivilTime("1500-01-31","08:20:45","1mo",1)).toEqual({
      date:"1500-02-29",time:"08:20:45"});
    expect(shiftBaZiCivilTime("1700-01-31","08:20:45","1mo",1)).toEqual({
      date:"1700-02-28",time:"08:20:45"});
  });
  it("公元早期 1-99 年不映射到1900年代,跨无公元零年的纪元",()=>{
    expect(shiftBaZiCivilTime("0009-01-01","00:03:02","4m",-1)).toEqual({
      date:"0008-12-31",time:"23:59:02"});
    expect(shiftBaZiCivilTime("-0001-12-31","23:58:00","4m",1)).toEqual({
      date:"0001-01-01",time:"00:02:00"});
    expect(shiftBaZiCivilTime("0001-01-01","11:00:00","1y",-1)).toEqual({
      date:"-0001-01-01",time:"11:00:00"});
    expect(shiftBaZiCivilTime("-0001-12-01","11:00:00","1mo",1)).toEqual({
      date:"0001-01-01",time:"11:00:00"});
  });
  it("原版五位年份不会截断, 无效时间拒绝",()=>{
    expect(shiftBaZiCivilTime("16799-12-31","23:59:00","4m",1)).toEqual({
      date:"16800-01-01",time:"00:03:00"});
    expect(()=>shiftBaZiCivilTime("2025-02-29","11:00:00","4m",1)).toThrow();
    expect(()=>shiftBaZiCivilTime("2025-12-01","24:00:00","4m",1)).toThrow();
  });
});
