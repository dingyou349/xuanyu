import React from "react";
import {describe,it,expect,vi,beforeEach} from "vitest";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {QiZhengGuolaoAncientPanel} from "../src/renderers/qizheng/QiZhengGuolaoAncientPanel";
import {isTauri,invokeRustBackend,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(),invokeRustBackend:vi.fn(),invokeUniversalBackendRpc:vi.fn()
}));
const chart={qizheng:{chart:{objects:[{id:"Sun",lon:195.4},{id:"Moon",lon:48.6}]}}};
const envelope={ResultCode:0,Result:3,completeQizhengAvailable:false};
type DesktopRpcArgs={endpoint:string;payload:Record<string,any>};
function desktopRpc():DesktopRpcArgs{
 const call=vi.mocked(invokeRustBackend).mock.calls.at(-1);
 expect(call?.[0]).toBe("universal_backend_rpc");
 return call?.[1] as DesktopRpcArgs;
}
beforeEach(()=>{
 vi.resetAllMocks();
 vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeRustBackend).mockResolvedValue(envelope as any);
 vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(envelope as any);
});
describe("七政古历原生入口",()=>{
 it("调用真实本命黄经，更换星体清除旧数据",async()=>{
  render(<QiZhengGuolaoAncientPanel rootValue={chart}/>);
  fireEvent.change(screen.getByLabelText("古法计算技法"),{target:{value:"palaceIndex"}});
  fireEvent.click(screen.getByText("运行算法"));
  await waitFor(()=>expect(invokeRustBackend).toHaveBeenCalled());
  expect(desktopRpc()).toEqual({
   endpoint:"qizheng/guolao/compute",payload:{method:"palaceIndex",lon:195.4}
  });
  expect(screen.getByLabelText("古法原生计算结果").textContent).toBe("3");
  fireEvent.change(screen.getByLabelText("古法本命星体"),{target:{value:"Moon"}});
  await waitFor(()=>expect(screen.queryByLabelText("古法原生计算结果")).toBeNull());
  fireEvent.click(screen.getByText("运行算法"));
  await waitFor(()=>expect(desktopRpc().payload).toEqual({method:"palaceIndex",lon:48.6}));
 });
 it("网页通道经 invokeUniversalBackendRpc 取古法真实结果",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  render(<QiZhengGuolaoAncientPanel rootValue={chart}/>);
  fireEvent.change(screen.getByLabelText("古法计算技法"),{target:{value:"palaceIndex"}});
  fireEvent.click(screen.getByText("运行算法"));
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   "qizheng/guolao/compute",{method:"palaceIndex",lon:195.4}));
  expect(invokeRustBackend).not.toHaveBeenCalled();
  expect(screen.getByLabelText("古法原生计算结果").textContent).toBe("3");
 });
 it("网页返回真实错误时显式取数失败，不展示假古法值",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ResultCode:-1,Result:{err:"guolao compute failed: missing obliquity"},
   completeQizhengAvailable:false
  } as any);
  render(<QiZhengGuolaoAncientPanel rootValue={chart}/>);
  fireEvent.click(screen.getByText("运行算法"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("取数失败"));
  expect(screen.getByRole("alert").textContent).toContain("guolao compute failed: missing obliquity");
  expect(screen.queryByLabelText("古法原生计算结果")).toBeNull();
 });
 it("不伪造赤道积度",()=>{
  render(<QiZhengGuolaoAncientPanel rootValue={chart}/>);
  fireEvent.change(screen.getByLabelText("古法计算技法"),{target:{value:"jintuiLongitude"}});
  fireEvent.click(screen.getByText("运行算法"));
  expect(screen.getByRole("alert").textContent).toContain("赤道积度");
  expect(invokeRustBackend).not.toHaveBeenCalled();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
});
