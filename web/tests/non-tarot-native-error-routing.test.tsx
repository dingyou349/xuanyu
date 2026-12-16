import {afterEach, beforeEach, describe, expect, it, vi} from "vitest";
import {act, renderHook, waitFor} from "@testing-library/react";
import {syntheticIndia} from "./fixtures/syntheticNatalResponses";
import {COMPLETE_MODULE_DIRECTORY} from "../src/components/module-form/completeModuleDirectory";
const mocks=vi.hoisted(()=>({publicApi:vi.fn(),nativeInvoke:vi.fn()}));
vi.mock("../src/api",()=>({publicApi:mocks.publicApi}));
vi.mock("@tauri-apps/api/core",()=>({invoke:mocks.nativeInvoke}));
import {useTechniqueCalculation} from "../src/hooks/useTechniqueCalculation";
import {invokeRustBackend,normalizeNativeInvocationError} from "../src/platform/tauriBridge";
import {techniqueCalculationErrorMessage} from "../src/utils/techniqueCalculationError";
const baziChart={
  kind:"bazi",name:"四柱八字",params:{date:"2003-11-28",time:"16:30:00",
    zone:"+08:00",latitude:28.66,longitude:121.42,gender:"female"},
  coreVersion:"xuanyu-rust-core-0.3",calculatedAt:"2026-10-11T12:00:00Z",
  result:{fourColumns:[]},
};
function setup(previous:unknown=null) {
  const setNotice=vi.fn();
  const openResult=vi.fn();
  const setKind=vi.fn();
  const props={
    modules:COMPLETE_MODULE_DIRECTORY,
    chart:previous as any,
    activeProfile:{
      date:"2003-11-28",time:"16:30:00",zone:"+08:00",
      latitude:28.66,longitude:121.42,gender:"female",name:"甲",
      cityName:"台州",
    } as any,
    setKind,setMobileView:vi.fn(),setShowTimeEdit:vi.fn(),
    setCoordinatesCollapsed:vi.fn(),setWorkspaceWide:vi.fn(),
    setNotice,openResult,
  };
  const hook=renderHook(()=>useTechniqueCalculation(props));
  return {hook,setNotice,openResult,setKind};
}
beforeEach(()=>{
  mocks.publicApi.mockReset();
  mocks.nativeInvoke.mockReset();
});
afterEach(()=>{
  delete (window as any).__TAURI_INTERNALS__;
  vi.restoreAllMocks();
});
describe("non-Tarot switch does not mask native failures as network",()=>{
  it("retains a Rust Tauri bare String rejection as an Error with its real cause",async()=>{
    (window as any).__TAURI_INTERNALS__={};
    const reason="Native Rust technique 'qimen' is not yet implemented; original algorithm and parameter parity are required.";
    mocks.nativeInvoke.mockRejectedValueOnce(reason);
    await expect(invokeRustBackend("calculate_chart",{kind:"qimen"}))
      .rejects.toThrow(reason);
    expect(normalizeNativeInvocationError({message:"bad date"},"calculate_chart").message)
      .toBe("bad date");
    expect(normalizeNativeInvocationError({error:"invalid hsys"},"calculate_chart").message)
      .toBe("invalid hsys");
  });
  it("explains an unsupported qimen RPC from an older native runtime and preserves the local fallback",async()=>{
    (window as any).__TAURI_INTERNALS__={};
    const context=setup({kind:"tarot",params:baziChart.params,result:{tarot:{}}});
    mocks.nativeInvoke.mockImplementation(async (_command, args:{ endpoint: string }) => {
      if (args?.endpoint === "nongli/time") return { ResultCode: "0", Result: { birth: "2003-11-28 16:30:00" } };
      if (args?.endpoint === "qimen/pan") throw "Native Rust technique 'qimen' is not yet implemented; original algorithm and parameter parity are required.";
      throw new Error("Unexpected native command in qimen fixture");
    });
    act(()=>context.hook.result.current.triggerTechnique("qimen"));
    await waitFor(()=>expect(context.setNotice).toHaveBeenCalledWith(
      expect.stringContaining("当前版本暂不支持计算")));
    expect(context.setNotice.mock.lastCall?.[0]).toContain("奇门遁甲");
    expect(context.setNotice.mock.lastCall?.[0]).toContain("并非网络故障");
    // 原生失败原因保留在通知里；随后明确说明已改用本地引擎并标注来源。
    expect(context.openResult).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "qimen" }),
      { origin: "anonymous" },
    );
    expect(mocks.nativeInvoke).toHaveBeenCalledWith("universal_backend_rpc",
      expect.objectContaining({ endpoint: "qimen/pan" }));
    expect(mocks.publicApi).not.toHaveBeenCalled();
  });
  it.each(["astrology","bazi","ziwei","india"])(
    "switching from Tarot to supported native %s propagates actual chart results",
    async kind=>{
      const context=setup({kind:"tarot",params:baziChart.params,result:{tarot:{}}});
      const result={...baziChart,kind};
      mocks.publicApi.mockImplementationOnce(async (_path, _method, body) => kind === "india"
        ? {...result, params: body.params, result: syntheticIndia(body.params)} : result);
      act(()=>context.hook.result.current.triggerTechnique(kind));
      await waitFor(()=>expect(context.openResult).toHaveBeenCalledTimes(1));
      expect(context.openResult.mock.lastCall?.[0]).toEqual(expect.objectContaining({
        kind,params:expect.objectContaining({date:"2003-11-28",
          time:"16:30:00",zone:"+08:00"}),
      }));
      expect(context.setNotice).toHaveBeenCalledWith("");
      expect(context.setKind).toHaveBeenCalledWith(kind);
    });
  it.each(["fengshui","guazhan","fenzhi","lingqijing","planetarium"])(
    "selecting client standalone %s leaves Tarot and opens its own workbench without chart RPC",
    kind=>{
      const context=setup({kind:"tarot",params:baziChart.params,result:{tarot:{}}});
      act(()=>context.hook.result.current.triggerTechnique(kind));
      expect(context.openResult).toHaveBeenCalledWith(
        expect.objectContaining({kind,result:{},coreVersion:"client-interactive-1.0"}),
        {origin:"anonymous"});
      expect(context.setKind).toHaveBeenCalledWith(kind);
      expect(mocks.publicApi).not.toHaveBeenCalled();
      expect(context.setNotice).toHaveBeenCalledWith("");
    });  it("preserves meaningful native validation failure and distinguishes real connectivity failures",()=>{
    expect(techniqueCalculationErrorMessage("missing required date","bazi","四柱八字"))
      .toBe("missing required date");
    expect(techniqueCalculationErrorMessage(new Error("无法连接服务，请检查网络后重试"),"bazi"))
      .toContain("无法连接服务");
    expect(techniqueCalculationErrorMessage(null,"bazi")).toContain("服务未返回错误详情");
  });
});
