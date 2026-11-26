import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import path from "node:path";
import {buildEastAsiaModel,eastAsiaSnapshotLines as mountSnapshotLines} from "../src/platform/eastasia/model";
import {eastAsiaSnapshotLines} from "../src/platform/eastasia/eastAsiaSnapshot.js";
import {localZhufangModel,zhufangSnapshotLines} from "../src/platform/zhufang/model";
import {tibetanDateOfDayNumber,degreeHexagram} from "../src/platform/eastasia/eastAsiaArts.js";
import {pairBranchRelations} from "../src/platform/zeri/baziLunarLocal.js";
import * as zibai from "../src/platform/fengshui/zibai.js";

const fixture=JSON.parse(readFileSync(path.resolve("tests/fixtures/eastasia-zhufang-v314.json"),"utf8"));
const normalized=(value:unknown)=>JSON.parse(JSON.stringify(value));
// 星阙 v3.15.0 在参考全文的算命学三柱行加注日界。
const withSanmeiDayBoundary = (lines: string[]) => lines.map(line =>
  line.startsWith("三柱:") ? `${line};日柱按 0 点换日(不随晚子时设置)` : line);

describe("3.14 East Asian calendars and shared text",()=>{
  it("matches independent reference models and complete text for every setting and clock",()=>{
    for(const sample of fixture.eastasia){
      const actual=buildEastAsiaModel(sample.params,sample.chart,sample.settings,sample.now);
      expect(normalized(actual),sample.name).toEqual(sample.value);
      expect(eastAsiaSnapshotLines(actual),sample.name+" text").toEqual(withSanmeiDayBoundary(sample.lines));
    }
  },15000);
  it("matches reference chart longitude order in the AI text without changing the workbench model",()=>{
    const sample=fixture.eastasia[0];
    const model=buildEastAsiaModel(sample.params,sample.chart,sample.settings,sample.now)!;
    const before=normalized(model);
    const expected=withSanmeiDayBoundary(sample.lines);
    const first=expected.indexOf("[易卦星盘]")+2;
    const rows=expected.splice(first,7);
    expected.splice(first,0,...[0,2,6,4,3,5,1].map(i=>rows[i]));
    expect(mountSnapshotLines(model)).toEqual(expected);
    expect(normalized(model)).toEqual(before);
  });
  it("preserves leap months, duplicated days and skipped days through the recorded calendar interval",()=>{
    expect(fixture.tibetan.some((s:any)=>s.value.leap)).toBe(true);
    expect(fixture.tibetan.some((s:any)=>s.value.extra)).toBe(true);
    expect(fixture.tibetan.some((s:any)=>s.value.skippedDay)).toBe(true);
    for(const sample of fixture.tibetan)
      expect(tibetanDateOfDayNumber(sample.dayNumber),String(sample.dayNumber)).toEqual(sample.value);
  });
  it("uses existing branch rules for all ordered pairs including self-punishment",()=>{
    for(const sample of fixture.branches)
      expect(pairBranchRelations(sample.a,sample.b),sample.a+sample.b).toEqual(sample.value);
  });
  it("preserves the shared nine-star leap epoch and continuous day sequence",()=>{
    expect(fixture.zibaiDays.some((s:any)=>s.expected.leap)).toBe(true);
    expect(fixture.zibaiDays.some((s:any)=>s.expected.dunStart)).toBe(true);
    for(const sample of fixture.zibaiDays)
      expect(zibai.dayCenter(...sample.args),sample.args.join("/")).toEqual(sample.expected);
  },10000);
  it("keeps the shared purple-white chart and hour methods on the updated reference",()=>{
    for(const sample of fixture.zibaiReplay)
      expect((zibai as Record<string,Function>)[sample.fn](...sample.args),sample.fn+JSON.stringify(sample.args)).toEqual(sample.expected);
  });
  it("assigns all hexagram boundaries with the reference half-open interval rule",()=>{
    for(const sample of fixture.iching)
      expect(degreeHexagram(sample.lon),String(sample.lon)).toBe(sample.value);
  });
  it("uses precise canonical coordinates and rejects invalid input without a substitute date",()=>{
    const sample=fixture.eastasia[0];
    const {lon,lat,...params}=sample.params;
    expect(buildEastAsiaModel({...params,longitude:lon,latitude:lat},sample.chart,sample.settings,sample.now)).toEqual(sample.value);
    expect(buildEastAsiaModel({...sample.params,gender:"female"},sample.chart,sample.settings,sample.now)).toEqual(sample.value);
    for(const patch of [{date:"2000/02/30"},{date:"1582/10/10"},{time:"25:00:00"},{zone:"+25:00"},{longitude:181,lon:181}])
      expect(buildEastAsiaModel({...sample.params,...patch},sample.chart,sample.settings,sample.now)).toBeNull();
  });
});

describe("3.14 Mayan and thirteen-moon calendars",()=>{
  it("matches all three correlations, leap days, timeless days, and Julian/Gregorian boundaries",()=>{
    for(const sample of fixture.zhufang){
      const actual=localZhufangModel(sample.params,sample.settings);
      if(!sample.validCivil){expect(actual,sample.params.date+" invalid historical civil date").toBeNull();continue;}
      expect(actual,sample.params.date).toEqual(sample.value);
      expect(zhufangSnapshotLines(actual,null,sample.settings)).toEqual(sample.lines);
    }
  });
  it("rejects invalid civil dates and clearly separates a missing result from BCE",()=>{
    for(const date of ["", "garbage", "2001/02/29", "2026/13/01", "1582/10/10"])
      expect(localZhufangModel({date},{})).toBeNull();
    expect(zhufangSnapshotLines(null,null,{}).join("\n")).toContain("出生日期无效");
    expect(zhufangSnapshotLines(localZhufangModel({date:"0044/03/15",ad:-1},{}),null,{}).join("\n")).toContain("公元前日期不排玛雅历");
  });
});
