import React from "react";
import {beforeEach,describe,expect,it,vi} from "vitest";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {TaiYiNativeBoard} from "../src/renderers/taiyi/TaiYiNativeBoard";
import {TaiYiSourceDerivedPanel} from "../src/renderers/taiyi/TaiYiSourceDerivedPanel";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";

/**
 * 太乙「来源派生」段（Rust 原版核对验）与太乙工作台的接线护栏。
 *
 * 背景：`TaiYiSourceDerivedPanel` 原先只被死代码 `renderers/TaiYiBoard.tsx` 引用，
 * 而 `kind==="taiyi"` 只走 `TaiYiNativeBoard` → 该段从未在界面上出现过。
 * 现已在 `TaiYiNativeBoard` 内真实渲染（见 taiyi-panel-wiring.test.tsx），
 * 本文件继续锁定该段的取数契约：只用原盘已有字段、缺字段不猜、无原生端不显示推测结果。
 */
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(),invokeUniversalBackendRpc:vi.fn()
}));
const pan={
 taiyiPalace:"午",taiyiNum:2,skyeyes:"午",sf:"卯",
 homeGeneral:2,awayGeneral:8,homeCal:33,awayCal:22,setCal:12,
 ganzhi:{year:"甲子",month:"丙寅",day:"甲戌",time:"丙子"},options:{style:0}
};
beforeEach(()=>{
 vi.resetAllMocks();vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeUniversalBackendRpc).mockImplementation(async(method,req)=>{
  expect(method).toBe("secondary/source-kernels");
  const input=req as {method:string;family:string;args:unknown[]};
  expect(input.args[0]).toMatchObject(pan);
  let result:unknown;
  if(input.method==="computeTaiyiShuli")result={yinYang:"阳",
    home:["重阳数(主火·亢旱)","长数","不和(阳宫得奇)"],
    away:["重阴数(主水·阴疫)","长数"],
    set:["下和数","长数"]};
  else if(input.method==="computeTaiyiNayin")result={pillar:"年",ganzhi:"甲子",nayin:"海中金",element:"金"};
  else if(input.method==="computeGeju")result=[{name:"掩(文昌掩太乙)",text:"阴盛阳衰,主将不得力、权移他手。",kind:"yan"}];
  else throw new Error("unrecognized method");
  return {ResultCode:0,Result:result,completeTechniqueAvailable:false} as any;
 });
});
describe("太乙来源派生段（Rust 原版核）取数契约",()=>{
 it("把太乙主客定算、五柱纳音和九格局传递至原生 RPC 并显示真实结果",async()=>{
  render(<TaiYiSourceDerivedPanel result={pan}/>);
  await waitFor(()=>expect(screen.getByLabelText("太乙三算数理").textContent)
   .toContain("重阳数"));
  expect(screen.getByLabelText("太乙纳音").textContent).toContain("海中金");
  expect(screen.getByLabelText("太乙古法格局").textContent).toContain("掩(文昌掩太乙)");
  expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(3);
 });
 it("没有原始五柱或落宫时不自行捏造，仅请求可用的数理",async()=>{
  render(<TaiYiSourceDerivedPanel result={{homeCal:12,awayCal:33,setCal:22}}/>);
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(1));
  expect(vi.mocked(invokeUniversalBackendRpc).mock.calls[0]?.[1]).toMatchObject({
   method:"computeTaiyiShuli"
  });
  expect(screen.queryByLabelText("太乙纳音")).toBeNull();
  expect(screen.queryByLabelText("太乙古法格局")).toBeNull();
 });
 it("网页（非 Tauri）经同一生产信封取数，不再因平台硬门被拒",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  render(<TaiYiSourceDerivedPanel result={pan}/>);
  await waitFor(()=>expect(screen.getByLabelText("太乙三算数理").textContent)
   .toContain("重阳数"));
  expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(3);
 });
 it("信封 ResultCode 非 0 时显式未取数，不显示占位结果",async()=>{
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ResultCode:-1,message:"源核参数非法"
  } as any);
  render(<TaiYiSourceDerivedPanel result={pan}/>);
  await waitFor(()=>expect(screen.getByRole("status")).toHaveTextContent("请重新起盘后再试"));
  expect(screen.getByRole("status")).not.toHaveTextContent("源核参数非法");
  expect(screen.queryByLabelText("太乙三算数理")).toBeNull();
 });
 it("返回缺少可信标记时不把伪装结果显示为源原生数据",async()=>{
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ResultCode:0,Result:{home:["伪造"]},completeTechniqueAvailable:true
  } as any);
  render(<TaiYiSourceDerivedPanel result={pan}/>);
  await waitFor(()=>expect(screen.getByRole("status")).toHaveTextContent("请重新起盘后再试"));
  expect(screen.getByRole("status")).not.toHaveTextContent("可信标识");
  expect(screen.queryByText("伪造")).toBeNull();
 });
 it("太乙工作台里真实挂载该段（不再是只被死代码引用的孤儿）",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  render(<TaiYiNativeBoard chart={{kind:"taiyi",params:{date:"2026-10-17",time:"12:00:00",style:3,tn:0}}}/>);
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("tab", { name:"断法" }));
  expect(await screen.findByLabelText("太乙纳音、数理与格局详解")).toBeTruthy();
  expect(screen.getByLabelText("太乙概览")).toBeTruthy();
 });
});
