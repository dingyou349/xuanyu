import React from "react";
import {beforeEach,describe,expect,it,vi} from "vitest";
import {render,screen,waitFor} from "@testing-library/react";
import {JieQiOriginalFourColumnsPanel} from "../src/renderers/JieQiOriginalFourColumnsPanel";
import {isTauri,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({isTauri:vi.fn(),invokeUniversalBackendRpc:vi.fn()}));
beforeEach(()=>{
 vi.resetAllMocks();vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (_cmd,args)=>{
   const r=args as {method:string;args:unknown[]};
   if(r.method==="getJieqiFourColumns")return {ResultCode:0,
     Result:{year:{ganzi:"甲子",naying:"海中金"},month:{ganzi:"丙寅",naying:"火"}},
     completeModuleAvailable:false} as any;
   if(r.method==="compactFourColumns")return {ResultCode:0,
    Result:{year:{ganzi:"甲子",naying:"海中金"},month:{ganzi:"丙寅",naying:""},
     day:{ganzi:"",naying:""},time:{ganzi:"",naying:""}},completeModuleAvailable:false} as any;
   throw Error("unexpected source operation");
 });
});
describe("节气盘原版四柱 Rust 接线",()=>{
 it("实际四柱参数传给原版两阶段 Rust 并保留未知柱",async()=>{
  render(<JieQiOriginalFourColumnsPanel sourceItem={{nongli:{yearGanZi:"甲子",monthGanZi:"丙寅"}}}/>);
  await waitFor(()=>expect(screen.getByLabelText("节气四柱Rust对验").textContent).toContain("甲子"));
  expect(screen.getByText(/海中金/)).toBeTruthy();
  expect(screen.getAllByText("未提供")).toHaveLength(2);
  expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(2);
  expect(vi.mocked(invokeUniversalBackendRpc).mock.calls[0]?.[1]).toMatchObject({
   family:"jieqi",method:"getJieqiFourColumns",
   args:[{nongli:{yearGanZi:"甲子",monthGanZi:"丙寅"}}]
  });
 });
 it("只有虚构页面结果、没有原始bazi/nongli/四柱时不调用原生",()=>{
  render(<JieQiOriginalFourColumnsPanel sourceItem={{somethingElse:true}}/>);
  expect(screen.queryByLabelText("节气四柱Rust对验")).toBeNull();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("网页宿主同样走本地真实服务，不因非 Tauri 拒绝",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  render(<JieQiOriginalFourColumnsPanel sourceItem={{fourColumns:{year:{ganzi:"甲子"}}}}/>);
  await waitFor(()=>expect(screen.getByLabelText("节气四柱Rust对验").textContent).toContain("甲子"));
  expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(2);
 });
 it("服务端不诚实标记或失败会显式失败，不显示伪造柱",async()=>{
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ResultCode:0,Result:{year:{ganzi:"伪造"}},completeModuleAvailable:true
  } as any);
  render(<JieQiOriginalFourColumnsPanel sourceItem={{nongli:{yearGanZi:"丙子"}}}/>);
  await waitFor(()=>expect(screen.getByRole("status").textContent).toContain("不可用"));
  expect(screen.queryByText("伪造")).toBeNull();
 });
});
