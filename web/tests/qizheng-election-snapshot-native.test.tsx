import React from "react";
import {describe,it,expect,vi,beforeEach} from "vitest";
import {render,screen,fireEvent,waitFor} from "@testing-library/react";
import {QiZhengElectionSnapshotPanel} from "../src/renderers/qizheng/QiZhengElectionSnapshotPanel";
import {isTauri,invokeRustBackend,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(),invokeRustBackend:vi.fn(),invokeUniversalBackendRpc:vi.fn()
}));
const qz={qizheng:{chart:{objects:[{id:"Sun",lon:195.4,speed:.985},
 {id:"Mars",lon:34.2,speed:.52},{id:"Moon",lon:48.6,speed:12.4}]}}};
const envelope={ResultCode:0,Result:true,completeQizhengElectionScanAvailable:false};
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
describe("七政十类单时刻原生择日判据",()=>{
 it("实用本命黄经，严格检查 RPC 结果与伪完整标志",async()=>{
  render(<QiZhengElectionSnapshotPanel rootValue={qz}/>);
  fireEvent.click(screen.getByText("判断当前盘面征象"));
  await waitFor(()=>expect(invokeRustBackend).toHaveBeenCalled());
  const {endpoint,payload}=desktopRpc();
  expect(endpoint).toBe("qizheng/election/snapshot");
  expect(payload).toMatchObject({
   method:"body_in_gong",params:{body:"日",values:["戌"]},
   snapshot:expect.objectContaining({objects:expect.objectContaining({
    "日":{lon:195.4,speed:.985}
   })})
  });
  expect(screen.getByLabelText("择日原生判据结果").textContent).toBe("条件成立");
 });
 it("网页通道经 invokeUniversalBackendRpc 取真实判据",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  render(<QiZhengElectionSnapshotPanel rootValue={qz}/>);
  fireEvent.click(screen.getByText("判断当前盘面征象"));
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   "qizheng/election/snapshot",expect.objectContaining({
    method:"body_in_gong",params:{body:"日",values:["戌"]},
    snapshot:expect.objectContaining({objects:expect.objectContaining({
     "日":{lon:195.4,speed:.985}
    })})
   })));
  expect(invokeRustBackend).not.toHaveBeenCalled();
  expect(screen.getByLabelText("择日原生判据结果").textContent).toBe("条件成立");
 });
 it("网页 Result=false 渲染条件不成立，不当成缺失",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ResultCode:0,Result:false,completeQizhengElectionScanAvailable:false
  } as any);
  render(<QiZhengElectionSnapshotPanel rootValue={qz}/>);
  fireEvent.click(screen.getByText("判断当前盘面征象"));
  await waitFor(()=>expect(screen.getByLabelText("择日原生判据结果").textContent).toBe("条件不成立"));
 });
 it("网页返回真实错误时显式取数失败并带真实原因，且不出假结论",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ResultCode:-1,Result:{err:"snapshot failed: missing real longitude"},
   completeQizhengElectionScanAvailable:false
  } as any);
  render(<QiZhengElectionSnapshotPanel rootValue={qz}/>);
  fireEvent.click(screen.getByText("判断当前盘面征象"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("取数失败"));
  expect(screen.getByRole("alert").textContent).toContain("snapshot failed: missing real longitude");
  expect(screen.queryByLabelText("择日原生判据结果")).toBeNull();
 });
 it("缺真实实测宿度时失败关闭，不自动28等分",()=>{
  render(<QiZhengElectionSnapshotPanel rootValue={qz}/>);
  fireEvent.change(screen.getByLabelText("择日判据类别"),{target:{value:"deg_lord"}});
  fireEvent.click(screen.getByText("判断当前盘面征象"));
  expect(screen.getByRole("alert").textContent).toContain("实测二十八宿");
  expect(invokeRustBackend).not.toHaveBeenCalled();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("缺真实地平高度时不编造昼夜",()=>{
  render(<QiZhengElectionSnapshotPanel rootValue={qz}/>);
  fireEvent.change(screen.getByLabelText("择日判据类别"),{target:{value:"day_night"}});
  fireEvent.click(screen.getByText("判断当前盘面征象"));
  expect(screen.getByRole("alert").textContent).toContain("太阳地平高度");
  expect(invokeRustBackend).not.toHaveBeenCalled();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
});
