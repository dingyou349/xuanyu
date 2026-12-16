import React from "react";
import {render,screen} from "@testing-library/react";
import {describe,it,expect,vi,beforeEach} from "vitest";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {fetchBaziNativeFlow,formatNativeFlowMonths,formatNativeFlowDays}
 from "../src/renderers/bazi/baziNativeFlowBridge";
import {getBaZiLuckList,BaZiLuckFlowPanel} from "../src/renderers/bazi/BaZiLuckFlowPanel";
import {invokeChartRpc,isTauri} from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(()=>false),invokeChartRpc:vi.fn()
}));
const source=JSON.parse(readFileSync(resolve(process.cwd(),"src-tauri/test-data/bazi-ui-current-source-oracle.json"),"utf8"));
function unroll(index:number):any{
 const n=source.nodes[index];
 if(Object.prototype.hasOwnProperty.call(n,"atom"))return n.atom;
 if(n.array)return n.array.map((x:number)=>unroll(x));
 return Object.fromEntries(n.object.map(([k,i]:[string,number])=>[k,unroll(i)]));
}
const originalHelper=(id:string)=>{
 const c=source.helperCases.find((x:any)=>x.id===id);
 expect(c).toBeDefined();
 return unroll(c.expectedRef);
};
beforeEach(()=>{vi.clearAllMocks();vi.mocked(isTauri).mockReturnValue(false);});
describe("原版八字流运真实Rust计算/无合成伪盘",()=>{
 it("非Tauri未有原生真值时流年缺失不擅自补造八步大运和八岁起运",()=>{
  const justPillars={fourColumns:{
   day:{stem:{cell:"乙"}},year:{stem:{cell:"庚"}},month:{stem:{cell:"丁"},branch:{cell:"未"}},
   time:{stem:{cell:"甲"},branch:{cell:"子"}}
  },nongli:{year:1990,birth:"1990-05-18 23:30:00"}};
  expect(getBaZiLuckList(justPillars)).toEqual([]);
 });
 it("真实流运缺失时展示显式状态，而不是生成虚构八岁运盘",()=>{
  render(<BaZiLuckFlowPanel baziResult={{fourColumns:{day:{stem:{cell:"乙"}}}}}/>);
  expect(screen.getByRole("status").textContent).toContain("暂无大运与流年数据");
  expect(screen.queryByRole("button",{name:/2010/})).toBeNull();
 });
 it("2026原版真源流月：Rust源日期与干支透传，绝不写死小寒1月5日",()=>{
  const rows=originalHelper("months-2026-null");
  expect(rows.length).toBeGreaterThan(0);
  const actual=formatNativeFlowMonths(rows);
  expect(actual).toHaveLength(rows.length);
  for(let i=0;i<rows.length;i++){
   expect(actual[i]).toMatchObject({term:rows[i].term,
    year:rows[i].year,month:rows[i].month,day:rows[i].day,
    ganzi:rows[i].ganzi,stem:rows[i].stem.cell,branch:rows[i].branch.cell});
   expect(actual[i].dateLabel).toBe(rows[i].month+"/"+rows[i].day);
  }
 });
 it("2024闰年真实29日流日全部来自Windows源函数执行金标",()=>{
  const rows=originalHelper("days-2024-2");
  expect(rows).toHaveLength(29);
  const actual=formatNativeFlowDays(rows);
  expect(actual).toHaveLength(29);
  for(let i=0;i<29;i++){
   expect(actual[i]).toMatchObject({date:rows[i].date,day:rows[i].day,
    ganzi:rows[i].ganzi,stem:rows[i].stem.cell,branch:rows[i].branch.cell});
  }
 });
 it("原生运行时不在浏览器静态兜底：调用真正Rust flow-months RPC",async()=>{
  vi.mocked(isTauri).mockReturnValue(true);
  const rows=originalHelper("months-2026-null");
  vi.mocked(invokeChartRpc).mockResolvedValue({ResultCode:0,Result:rows,engine:"rust-bazi-original-ui"});
  const got=await fetchBaziNativeFlow("months",{year:2026,dayGan:"壬"});
  expect(got).toEqual(rows);
  expect(invokeChartRpc).toHaveBeenCalledWith("bazi/flow-months",
   {params:{year:2026,dayGan:"壬"}});
 });
  it("Web 真源流日与完整 Windows 金标一致，畸形 Rust 返回仍拒绝使用",async()=>{
   expect(await fetchBaziNativeFlow("days",{year:2024,month:2,dayGan:"戊"}))
    .toEqual(originalHelper("days-2024-2"));  expect(invokeChartRpc).not.toHaveBeenCalled();
  vi.mocked(isTauri).mockReturnValue(true);
  await expect(fetchBaziNativeFlow("days",{year:2026,month:0,dayGan:"戊"})).rejects.toThrow();
  vi.mocked(invokeChartRpc).mockResolvedValue({ResultCode:0,Result:[{ganzi:"伪盘"}],engine:"rust-bazi-original-ui"});
  await expect(fetchBaziNativeFlow("days",{year:2024,month:2,dayGan:"戊"})).rejects.toThrow();
 });
});
