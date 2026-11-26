import {describe,it,expect,vi} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {computeBazi} from "../src/platform/offlineCalculationEngine";

const oracle=JSON.parse(readFileSync(resolve(process.cwd(),
  "src-tauri/test-data/bazi-ui-oracle.json"),"utf8"));
function node(i:number,cache=new Map<number,any>()):any{
  if(cache.has(i))return cache.get(i);
  const n=oracle.nodes[i];
  if(Object.prototype.hasOwnProperty.call(n,"atom"))return n.atom;
  const x:any=n.array?[]:{};cache.set(i,x);
  if(n.array)for(const k of n.array)x.push(node(k,cache));
  else for(const [key,k] of n.object)x[key]=node(k,cache);
  return x;
}
function compare(c:any) {
  const expected=node(c.expectedRef).bazi;
  const actual=computeBazi(c.params).bazi;
  expect(actual.nongli,`${c.id}.nongli`).toEqual(expected.nongli);
  expect(actual.directInfo,`${c.id}.directInfo`).toEqual(expected.directInfo);
  expect(actual.directTime,`${c.id}.directTime`).toEqual(expected.directTime);
}
describe("Windows 本命完整农历/紫微晚子时/闰月/节气两时刻/起运精度",()=>{
  vi.setConfig({testTimeout:120000});
  it("本命源金标所有农历键和实际真太阳时字段字节对齐",()=>{
    compare(oracle.cases.find((c:any)=>c.id==="baseline"));
  });
  it("南纬+05:45绝对交节农历年月日和起运精度一致",()=>{
    compare(oracle.cases.find((c:any)=>c.id==="south"));
  });
  it("192组时间算法×换日×时干及命宫选项全部农历字段对齐",()=>{
    const cases=oracle.cases.filter((c:any)=>c.id.startsWith("option-")&&c.expectedRef!=null);
    expect(cases.length).toBe(192);
    for(const c of cases)compare(c);
  },120000);
  it("120组源派生设置都不能错误影响农历、节气与起运时刻",()=>{
    const cases=oracle.cases.filter((c:any)=>c.id.startsWith("derived-")&&c.expectedRef!=null);
    expect(cases.length).toBe(120);
    for(const c of cases)compare(c);
  },120000);
  it("15组公元早期/跨时区历法边界与晚子时农历数字数据",()=>{
    const cases=oracle.cases.filter((c:any)=>c.id.startsWith("historical-")&&c.expectedRef!=null);
    expect(cases.length).toBe(15);
    for(const c of cases)compare(c);
  },120000);
});
