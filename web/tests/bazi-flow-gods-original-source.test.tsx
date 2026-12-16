import React from "react";
import {describe,it,expect,beforeEach,vi} from "vitest";
import {act,render,screen,waitFor,within} from "@testing-library/react";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {BaZiFlowGodsSection} from "../src/renderers/bazi/BaZiFlowGodsSection";
import {filterBaziShenShaByGroups} from "../src/renderers/bazi/baziShenShaGroupsSource";
import {invokeChartRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({
 invokeChartRpc:vi.fn()
}));
const source=JSON.parse(readFileSync(resolve(process.cwd(),
 "src-tauri/test-data/bazi-ui-oracle.json"),"utf8"));
function decode(i:number,memo=new Map<number,any>()):any{
 if(memo.has(i))return memo.get(i);
 const n=source.nodes[i];
 if("atom"in n)return n.atom;
 const x:any=n.array?[]:{};memo.set(i,x);
 if(n.array)n.array.forEach((j:number)=>x.push(decode(j,memo)));
 else n.object.forEach(([k,j]:[string,number])=>x[k]=decode(j,memo));
 return x;
}
const baseline=decode(source.cases.find((c:any)=>c.id==="baseline").expectedRef).bazi;
const flowGoldens:Record<string,string[]>={
 "甲子":["词馆","禄神","大耗","桃花","天马","灾煞"],
 "乙酉":["红鸾","德秀贵人","灾煞","月德合"],
 "丁亥":["太极贵人","文昌贵人","福星贵人","劫煞","小耗","月破"],
 "癸未":["天乙贵人","华盖","地医","月厌"]
}; // Derived by ACTUALLY executing unchanged Windows calcFlowShenSha.
const selection:any={
 luckPillar:{ganzi:"甲子"},yearPillar:{ganzi:"乙酉"},
 monthPillar:{ganzi:"丁亥"},dayPillar:{ganzi:"癸未"}
};
beforeEach(()=>{
 vi.resetAllMocks();
});
describe("原版流运神煞与四种神煞分组",()=>{
 it("PC两维过滤正确：关吉神时月令系不能让吉神复活",()=>{
  const names=["禄神","红鸾","灾煞","月德合","月破","羊刃","未归类"];
  expect(filterBaziShenShaByGroups(names,{ji:false}))
    .toEqual(["灾煞","月破","羊刃","未归类"]);
  expect(filterBaziShenShaByGroups(names,{xiong:false}))
    .toEqual(["禄神","红鸾","月德合","未归类"]);
  expect(filterBaziShenShaByGroups(names,{yue:false}))
    .toEqual(["禄神","红鸾","灾煞","羊刃","未归类"]);
  expect(filterBaziShenShaByGroups(names,{ri:false}))
    .toEqual(["红鸾","灾煞","月德合","月破","未归类"]);
  expect(filterBaziShenShaByGroups(names,{ji:false,yue:false}))
    .toEqual(["灾煞","羊刃","未归类"]);
 });
 it("网页环境不设 Tauri 硬门，同样经生产 chart_rpc 通道取流运神煞",async()=>{
  vi.mocked(invokeChartRpc).mockImplementation(async(_action:any,body:any)=>{
   const {gan,zhi}=body.params;
   return {ResultCode:0,Result:flowGoldens[gan+zhi],engine:"rust-bazi-original-ui"};
  });
  render(<BaZiFlowGodsSection four={baseline.fourColumns} flowSelection={selection}/>);
  await waitFor(()=>expect(invokeChartRpc).toHaveBeenCalledTimes(4));
  await waitFor(()=>expect(screen.getByLabelText("八字流运神煞").textContent)
    .toContain("词馆、禄神、大耗、桃花、天马、灾煞"));
 });
 it("流运请求只发送计算所需的四柱干支和天医口径",async()=>{
  vi.mocked(invokeChartRpc).mockImplementation(async(_action:any,body:any)=>({
   ResultCode:0,Result:flowGoldens[body.params.gan+body.params.zhi],engine:"rust-bazi-original-ui"
  }));
  render(<BaZiFlowGodsSection four={baseline.fourColumns} flowSelection={selection}/>);
  await waitFor(()=>expect(invokeChartRpc).toHaveBeenCalledTimes(4));
  const compact:any={};
  for(const key of ["year","month","day","time"]){
   compact[key]={stem:{cell:baseline.fourColumns[key].stem.cell},
    branch:{cell:baseline.fourColumns[key].branch.cell}};
  }
  compact.tianyiSchool="xieji";
  for(const [,body] of vi.mocked(invokeChartRpc).mock.calls){
   expect((body as any).params.fourColumns).toEqual(compact);
   expect(JSON.stringify(body).length).toBeLessThan(500);
  }
 });
 it("逐级初始化流盘时复用已计算的柱，四柱或口径变化时重新计算",async()=>{
  vi.mocked(invokeChartRpc).mockImplementation(async(_action:any,body:any)=>({
   ResultCode:0,Result:flowGoldens[body.params.gan+body.params.zhi],engine:"rust-bazi-original-ui"
  }));
  const first:any={luckPillar:selection.luckPillar,yearPillar:selection.yearPillar};
  const second:any={...first,monthPillar:selection.monthPillar};
  const view=render(<BaZiFlowGodsSection four={baseline.fourColumns} flowSelection={first}/>);
  await waitFor(()=>expect(screen.getByLabelText("八字流运神煞").textContent).toContain("词馆"));
  view.rerender(<BaZiFlowGodsSection four={{...baseline.fourColumns}} flowSelection={second}/>);
  await waitFor(()=>expect(screen.getByLabelText("八字流运神煞").textContent).toContain("文昌贵人"));
  expect(invokeChartRpc).toHaveBeenCalledTimes(3);
  view.rerender(<BaZiFlowGodsSection four={baseline.fourColumns} flowSelection={selection}/>);
  await waitFor(()=>expect(screen.getByLabelText("八字流运神煞").textContent).toContain("华盖"));
  expect(invokeChartRpc).toHaveBeenCalledTimes(4);
  view.rerender(<BaZiFlowGodsSection four={baseline.fourColumns} flowSelection={selection} tianyiSchool="ziping"/>);
  await waitFor(()=>expect(invokeChartRpc).toHaveBeenCalledTimes(8));
  const changedFour={...baseline.fourColumns,year:{...baseline.fourColumns.year,
   stem:{...baseline.fourColumns.year.stem,cell:"甲"}}};
  view.rerender(<BaZiFlowGodsSection four={changedFour} flowSelection={selection} tianyiSchool="ziping"/>);
  await waitFor(()=>expect(invokeChartRpc).toHaveBeenCalledTimes(12));
 });
 it("流运请求失败后再次选择可重试，失败结果不会被缓存",async()=>{
  vi.mocked(invokeChartRpc)
   .mockRejectedValueOnce(new Error("临时网络错误"))
   .mockResolvedValue({ResultCode:0,Result:flowGoldens["甲子"],engine:"rust-bazi-original-ui"});
  const onlyLuck:any={luckPillar:selection.luckPillar};
  const view=render(<BaZiFlowGodsSection four={baseline.fourColumns} flowSelection={onlyLuck}/>);
  await waitFor(()=>expect(screen.getByText("流运神煞计算暂未完成，请重新选盘")).toBeTruthy());
  view.rerender(<BaZiFlowGodsSection four={baseline.fourColumns} flowSelection={null}/>);
  view.rerender(<BaZiFlowGodsSection four={baseline.fourColumns} flowSelection={onlyLuck}/>);
  await waitFor(()=>expect(screen.getByLabelText("八字流运神煞").textContent).toContain("词馆"));
  expect(invokeChartRpc).toHaveBeenCalledTimes(2);
 });
 it("切换流盘时复用进行中的请求，过期结果不能覆盖新选择",async()=>{
  const pending:Record<string,(value:any)=>void>={};
  vi.mocked(invokeChartRpc).mockImplementation((_action:any,body:any)=>new Promise(resolve=>{
   pending[body.params.gan+body.params.zhi]=resolve;
  }));
  const first:any={luckPillar:selection.luckPillar};
  const next:any={...first,yearPillar:selection.yearPillar};
  const final:any={dayPillar:selection.dayPillar};
  const view=render(<BaZiFlowGodsSection four={baseline.fourColumns} flowSelection={first}/>);
  view.rerender(<BaZiFlowGodsSection four={baseline.fourColumns} flowSelection={next}/>);
  expect(invokeChartRpc).toHaveBeenCalledTimes(2);
  view.rerender(<BaZiFlowGodsSection four={baseline.fourColumns} flowSelection={final}/>);
  await act(async()=>pending["癸未"]({ResultCode:0,Result:flowGoldens["癸未"],engine:"rust-bazi-original-ui"}));
  expect(screen.getByLabelText("八字流运神煞").textContent).toContain("华盖");
  await act(async()=>{
   for(const pair of ["甲子","乙酉"])pending[pair]({ResultCode:0,Result:flowGoldens[pair],engine:"rust-bazi-original-ui"});
  });
  expect(screen.getByLabelText("八字流运神煞").textContent).toContain("华盖");
  expect(screen.getByLabelText("八字流运神煞").textContent).not.toContain("词馆");
 });
 it("四级真实流运选择逐柱向Rust请求并显示原版24样本中四组结果",async()=>{
  vi.mocked(invokeChartRpc).mockImplementation(async(_action:any,body:any)=>{
   const {gan,zhi}=body.params;
   return {ResultCode:0,Result:flowGoldens[gan+zhi],engine:"rust-bazi-original-ui"};
  });
  render(<BaZiFlowGodsSection four={baseline.fourColumns} flowSelection={selection}/>);
  await waitFor(()=>expect(screen.getByText("词馆、禄神、大耗、桃花、天马、灾煞")).toBeTruthy());
  expect(invokeChartRpc).toHaveBeenCalledTimes(4);
  for(const [label,ganzi] of [["大运","甲子"],["流年","乙酉"],["流月","丁亥"],["流日","癸未"]]){
   const row=within(screen.getByLabelText("八字流运神煞")).getByText(label)
     .closest("p");
   expect(row?.textContent).toContain(ganzi);
   expect(row?.textContent).toContain(flowGoldens[ganzi].join("、"));
  }
 });
 it("来源与吉凶开关按原版双维过滤后展示，不改变原生返回的数组",async()=>{
  vi.mocked(invokeChartRpc).mockImplementation(async(_action:any,body:any)=>{
   const {gan,zhi}=body.params;
   return {ResultCode:0,Result:flowGoldens[gan+zhi],engine:"rust-bazi-original-ui"};
  });
  render(<BaZiFlowGodsSection four={baseline.fourColumns}
    flowSelection={selection} groups={{ji:false,yue:false}}/>);
  await waitFor(()=>expect(screen.getByLabelText("八字流运神煞").textContent)
    .toContain("大耗、桃花、灾煞"));
  const panel=screen.getByLabelText("八字流运神煞");
  expect(panel.textContent).not.toContain("词馆");
  expect(panel.textContent).not.toContain("月德合");
  expect(flowGoldens["甲子"][0]).toBe("词馆");
 });
 it("异常Rust结果拒绝渲染，不以静态神煞补全",async()=>{
  vi.mocked(invokeChartRpc).mockResolvedValue({ResultCode:0,
    Result:["伪造"],engine:"different-engine"});
  render(<BaZiFlowGodsSection four={baseline.fourColumns} flowSelection={selection}/>);
  await waitFor(()=>expect(screen.getByText("流运神煞计算暂未完成，请重新选盘")).toBeTruthy());
  expect(screen.queryByText("伪造")).toBeNull();
 });
});
