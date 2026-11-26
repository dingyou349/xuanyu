/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, it, expect } from "vitest";
import { buildDunJiaSnapshotText } from "../src/platform/qimen/DunJiaCalc";
import { assertJson } from "../src/archive/types";
import { computeQimenFull } from "../src/platform/qimen/qimenAdapter";
import { buildLocalQimenChart } from "../src/platform/qimen/route";
import { currentQimenReference, currentQimenReferenceCase, qimenReferenceCases, qimenReferenceDigest } from "./helpers/qimenReference";

describe("qimen-entire-original-module-parity", () => {
const fixture=qimenReferenceCases;
const panDigest=(value:unknown)=>qimenReferenceDigest(JSON.stringify(value,(_key,entry)=>entry&&typeof entry==="object"&&!Array.isArray(entry)
 ? Object.fromEntries(Object.keys(entry).sort().map(key=>[key,entry[key]]))
 : entry));
const cases=fixture.cases as Array<{
 id:number;inputs:{date:string;time:string;options:Record<string,unknown>;nongli:unknown;context:unknown};
}>;
describe("奇门遁甲完整排盘与全文快照 · 星阙 v3.15.0",()=>{
 it("覆盖全部7排盘家、5起局法、3盘式、不同定局方法与高级参数的实际星阙真值",()=>{
  expect(fixture.meta).toMatchObject({cases:1837,skips:0,differences:0,families:[0,1,2,3,4,5,6]});
  expect(currentQimenReference.cases.map(row=>row.id)).toEqual(cases.map(row=>row.id));
  expect(new Set(cases.map(x=>x.inputs.options.paiPanType))).toEqual(new Set([0,1,2,3,4,5,6]));
  expect(new Set(cases.filter(x=>Number(x.inputs.options.paiPanType)!==6).map(x=>x.inputs.options.school)))
    .toEqual(new Set(["转盘","飞盘","混合"]));
  expect(new Set(cases.filter(x=>Number(x.inputs.options.paiPanType)!==6).map(x=>x.inputs.options.qijuMethod)))
    .toEqual(new Set(["zhirun","chaibu","maoshan","wurun","shuzi"]));
  expect(cases.some(x=>x.inputs.options.keZiZhengHuanShi===true)).toBe(true);
  expect(cases.some(x=>x.inputs.options.mixTian==="fei")).toBe(true);
  expect(cases.some(x=>x.inputs.options.anGanMode==="dipan")).toBe(true);
 });
 for(let family=0;family<=6;family++){
  it("排盘类型 "+family+" 的全部字段与完整正文和源结果一致",()=>{
   const list=cases.filter(x=>Number(x.inputs.options.paiPanType)===family);
   expect(list.length).toBeGreaterThanOrEqual(family===6?22:150);
   for(const item of list){
    const {pan,expected}=currentQimenReferenceCase(item);
    expect(panDigest(pan),"source family "+family+" case "+item.id).toBe(expected.pan);
    expect(qimenReferenceDigest(buildDunJiaSnapshotText(pan)),"source snapshot "+family+" case "+item.id).toBe(expected.text);
   }
  },120000);
 }
});
});

describe("qimen-local-chart-json-v3132", () => {
function invalidJsonPaths(value: unknown, path = "result"): string[] {
  if (value === null || typeof value === "string" || typeof value === "boolean") return [];
  if (typeof value === "number" && Number.isFinite(value)) return [];
  if (Array.isArray(value)) return value.flatMap((item, index) => invalidJsonPaths(item, `${path}[${index}]`));
  if (value && Object.getPrototypeOf(value) === Object.prototype) {
    return Object.entries(value).flatMap(([key, item]) => invalidJsonPaths(item, `${path}.${key}`));
  }
  return [path];
}

describe("本地奇门盘可进入排盘结果", () => {
  it.each([0, 1, 2, 3, 4, 6])("盘家 %i 的结果符合档案 JSON 契约", (paiPanType) => {
    const chart = buildLocalQimenChart({
      date: "1990-01-01", time: "12:00:00", zone: "+08:00",
      longitude: 120, latitude: 30, gender: "male",
      options: { paiPanType, qijuMethod: "chaibu", school: "转盘", jinhanMenPai: "book" },
      paiPanType,
    }, { computeQimenFull });
    expect(invalidJsonPaths(chart.result)).toEqual([]);
    expect(() => assertJson(chart.result, "chart.result")).not.toThrow();
    expect(chart.result.pan.cells).toHaveLength(9);
  });
});
});
