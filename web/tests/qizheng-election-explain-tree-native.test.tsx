import React from "react";
import {beforeEach,describe,it,expect,vi} from "vitest";
import {render,screen,fireEvent,waitFor} from "@testing-library/react";
import {QiZhengElectionDynamicPanel} from "../src/renderers/qizheng/QiZhengElectionDynamicPanel";
import {validateElectionTree} from "../src/renderers/qizheng/QiZhengElectionTreeEditor";
import {isTauri,invokeRustBackend,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(),invokeRustBackend:vi.fn(),invokeUniversalBackendRpc:vi.fn()
}));
const detail={kind:"group",op:"all",pass:true,children:[
 {kind:"leaf",type:"body_in_gong",pass:true,actual:"日:戌宫·角宿·速+0.986"},
 {kind:"group",op:"not",pass:true,children:[{kind:"leaf",type:"day_night",pass:false,actual:""}]}
]};
const explainEnvelope={ResultCode:0,completeQizhengElectionScanAvailable:false,
 Result:{tree:detail,completeQizhengElectionScanAvailable:false}};
const scanEnvelope={ResultCode:0,completeQizhengElectionScanAvailable:false,
 Result:{intervals:[[2461326.5,2461326.75]],minuteRows:[{
  start:"2026-10-12 08:00",end:"2026-10-12 14:00",pick:"2026-10-12 08:01"
 }],truncated:false,stats:{evalPoints:18,leafCount:2},
 completeQizhengElectionScanAvailable:false}};
function desktopPayload(endpoint:string):Record<string,any>{
 const hit=vi.mocked(invokeRustBackend).mock.calls.find(
  ([,args])=>(args as {endpoint?:string})?.endpoint===endpoint);
 expect(hit).toBeTruthy();
 return (hit?.[1] as {payload:Record<string,any>}).payload;
}
beforeEach(()=>{
 vi.resetAllMocks();
 vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeRustBackend).mockImplementation(async(_cmd,args)=>{
  const endpoint=(args as {endpoint?:string})?.endpoint;
  return (endpoint==="qizheng/election/explain-at"?explainEnvelope:scanEnvelope) as any;
 });
 vi.mocked(invokeUniversalBackendRpc).mockImplementation(async(endpoint)=>{
  return (endpoint==="qizheng/election/explain-at"?explainEnvelope:scanEnvelope) as any;
 });
});
function configured(){
 render(<QiZhengElectionDynamicPanel/>);
 for(const [name,value] of [
  ["择日开始时间","2026-10-12T08:00"],["择日结束时间","2026-10-13T08:00"],
  ["择日纬度","39.9"],["择日经度","116.4"]
 ])fireEvent.change(screen.getByLabelText(name),{target:{value}});
}
describe("原版十一叶动态扫描的完整树编辑与逐叶 Swiss 解释通道",()=>{
 it("多条件树全部/任一逻辑与插入叶条件映射原生 Rust",async()=>{
  configured();
  fireEvent.click(screen.getByLabelText("启用多条件择日树"));
  fireEvent.change(screen.getByLabelText("择日动态判据"),{target:{value:"day_night"}});
  fireEvent.click(screen.getByText("添加子判据"));
  fireEvent.change(screen.getByLabelText("择日根组逻辑"),{target:{value:"any"}});
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(desktopPayload("qizheng/election/scan-partial")).toBeTruthy());
  expect(desktopPayload("qizheng/election/scan-partial")).toMatchObject({conditions:{type:"any",conditions:[
   {type:"body_in_gong",params:{body:"日",values:["戌"]}},
   {type:"day_night",params:{value:"day"}}
  ]}});
 });
 it("导入任意多层 NOT XOR AND/OR 并保留原版11叶参数",async()=>{
  configured();
  fireEvent.click(screen.getByLabelText("启用多条件择日树"));
  fireEvent.click(screen.getByText("高级：导入或编辑完整条件树 JSON"));
  const complex={type:"all",conditions:[
   {type:"not",conditions:[{type:"day_night",params:{value:"night"}}]},
   {type:"xor",conditions:[
    {type:"body_in_xiu",params:{body:"月",values:["角","亢"]}},
    {type:"hua_lu",params:{where:"xiu",values:["心"]}}
   ]},
   {type:"any",conditions:[{type:"deg_lord",params:{body:"火",values:["水"]}}]}
  ]};
  fireEvent.change(screen.getByLabelText("条件树 JSON"),{target:{value:JSON.stringify(complex)}});
  fireEvent.click(screen.getByText("应用条件树 JSON"));
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(desktopPayload("qizheng/election/scan-partial")).toBeTruthy());
  expect(desktopPayload("qizheng/election/scan-partial")).toMatchObject({conditions:complex});
 });
 it("扫描结果候选分钟触发真实 Swiss 逐叶查询并展示原版递归说明",async()=>{
  configured();
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(screen.getByText("查看此候选时刻解释")).toBeTruthy());
  fireEvent.click(screen.getByText("查看此候选时刻解释"));
  await waitFor(()=>expect(desktopPayload("qizheng/election/explain-at")).toBeTruthy());
  expect(desktopPayload("qizheng/election/explain-at")).toMatchObject({
   jd:expect.any(Number),zone:"+08:00",gpsLat:39.9,gpsLon:116.4,
   conditions:{type:"body_in_gong",params:{body:"日",values:["戌"]}}
  });
  expect(screen.getByLabelText("择日逐叶解释结果").textContent).toContain("日:戌宫·角宿·速+0.986");
  expect(screen.getByLabelText("择日逐叶解释结果").textContent).toContain("not");
 });
 it("网页通道逐叶解释经 invokeUniversalBackendRpc 渲染真实树",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  configured();
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(screen.getByText("查看此候选时刻解释")).toBeTruthy());
  fireEvent.click(screen.getByText("查看此候选时刻解释"));
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   "qizheng/election/explain-at",expect.objectContaining({
    jd:expect.any(Number),zone:"+08:00",gpsLat:39.9,gpsLon:116.4,
    conditions:{type:"body_in_gong",params:{body:"日",values:["戌"]}}
   })));
  expect(invokeRustBackend).not.toHaveBeenCalled();
  expect(screen.getByLabelText("择日逐叶解释结果").textContent).toContain("日:戌宫·角宿·速+0.986");
  expect(screen.getByLabelText("择日逐叶解释结果").textContent).toContain("not");
 });
 it("网页解释返回错误时显式取数失败并带真实原因，不渲染假树",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async(endpoint)=>{
   if(endpoint==="qizheng/election/explain-at")return {
    ResultCode:-1,Result:{err:"explain-at failed: missing snapshot"},
    completeQizhengElectionScanAvailable:false
   } as any;
   return scanEnvelope as any;
  });
  configured();
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(screen.getByText("查看此候选时刻解释")).toBeTruthy());
  fireEvent.click(screen.getByText("查看此候选时刻解释"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("取数失败"));
  expect(screen.getByRole("alert").textContent).toContain("explain-at failed: missing snapshot");
  expect(screen.queryByLabelText("择日逐叶解释结果")).toBeNull();
 });
 it("缺失时间或失去原生引擎必须禁止模拟解释",()=>{
  configured();
  fireEvent.click(screen.getByText("真实 Swiss 逐叶解释"));
  expect(screen.getByRole("alert").textContent).toContain("解释时刻需要真实日期");
  expect(invokeRustBackend).not.toHaveBeenCalled();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("择日解释时刻"),{target:{value:"2026-10-12T09:01"}});
  fireEvent.change(screen.getByLabelText("择日纬度"),{target:{value:""}});
  vi.mocked(invokeRustBackend).mockClear();
  vi.mocked(invokeUniversalBackendRpc).mockClear();
  fireEvent.click(screen.getByText("真实 Swiss 逐叶解释"));
  expect(screen.getByRole("alert").textContent).toContain("解释时刻需要真实日期、固定时区和实测经纬度");
  expect(invokeRustBackend).not.toHaveBeenCalled();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("拒绝伪造预计算区间、未实现叶、超深树及多子节点 NOT",()=>{
  expect(()=>validateElectionTree({type:"body_in_gong",params:{
   body:"日",values:["戌"],intervals:[[1,2]]
  }})).toThrow("禁止导入");
  expect(()=>validateElectionTree({type:"fake-mansion",params:{}})).toThrow("未支持");
  expect(()=>validateElectionTree({type:"not",conditions:[
   {type:"day_night",params:{}},{type:"day_night",params:{}}
  ]})).toThrow("NOT");
  let tooDeep:any={type:"day_night",params:{}};
  for(let i=0;i<17;i++)tooDeep={type:"all",conditions:[tooDeep]};
  expect(()=>validateElectionTree(tooDeep)).toThrow("15层");
 });
 it("单叶状态更改不会悄悄覆盖已独立编辑的多条件组合",async()=>{
  configured();
  fireEvent.click(screen.getByLabelText("启用多条件择日树"));
  fireEvent.change(screen.getByLabelText("择日动态判据"),{target:{value:"body_in_xiu"}});
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(desktopPayload("qizheng/election/scan-partial")).toBeTruthy());
  expect(desktopPayload("qizheng/election/scan-partial")).toMatchObject({conditions:{
   type:"all",conditions:[{type:"body_in_gong",params:{body:"日",values:["戌"]}}]
  }});
 });
});
