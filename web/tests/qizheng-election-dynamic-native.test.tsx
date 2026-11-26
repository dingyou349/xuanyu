import React from "react";
import {beforeEach,describe,it,expect,vi} from "vitest";
import {fireEvent,render,screen,waitFor} from "@testing-library/react";
import {QiZhengElectionDynamicPanel} from "../src/renderers/qizheng/QiZhengElectionDynamicPanel";
import {isTauri,invokeRustBackend,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(),invokeRustBackend:vi.fn(),invokeUniversalBackendRpc:vi.fn()
}));
const scanEnvelope={
 ResultCode:0,completeQizhengElectionScanAvailable:false,
 Result:{intervals:[[2461326.5,2461326.75]],minuteRows:[{start:"2026-10-12 08:00",end:"2026-10-12 14:00",pick:"2026-10-12 08:01"}],truncated:false,
  stats:{evalPoints:44,leafCount:1},completeQizhengElectionScanAvailable:false}
};
type DesktopRpcArgs={endpoint:string;payload:Record<string,any>};
function desktopRpc():DesktopRpcArgs{
 const call=vi.mocked(invokeRustBackend).mock.calls.at(-1);
 expect(call?.[0]).toBe("universal_backend_rpc");
 return call?.[1] as DesktopRpcArgs;
}
beforeEach(()=>{
 vi.resetAllMocks();vi.mocked(isTauri).mockReturnValue(true);
 vi.mocked(invokeRustBackend).mockResolvedValue(scanEnvelope as any);
 vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(scanEnvelope as any);
});
function configured(){
 const view=render(<QiZhengElectionDynamicPanel/>);
 fireEvent.change(screen.getByLabelText("择日开始时间"),{target:{value:"2026-10-12T08:00"}});
 fireEvent.change(screen.getByLabelText("择日结束时间"),{target:{value:"2026-10-13T08:00"}});
 fireEvent.change(screen.getByLabelText("择日纬度"),{target:{value:"39.90"}});
 fireEvent.change(screen.getByLabelText("择日经度"),{target:{value:"116.40"}});
 return view;
}
describe("七政原生时段扫描 - 功能与失败关闭",()=>{
 it("输入所在地日期、坐标与原版树送入真实 Swiss RPC",async()=>{
  configured();
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(invokeRustBackend).toHaveBeenCalled());
  const {endpoint,payload}=desktopRpc();
  expect(endpoint).toBe("qizheng/election/scan-partial");
  expect(payload).toMatchObject({
   gpsLat:39.9,gpsLon:116.4,
   startJd:expect.any(Number),endJd:expect.any(Number),
   conditions:{type:"body_in_gong",params:{body:"日",values:["戌"]}}
  });
  expect(screen.getByLabelText("择日动态结果").textContent).toContain("1 个时间窗");
  expect(screen.getByLabelText("择日逐分钟对齐结果").textContent).toContain("候选时刻 2026-10-12 08:01");
 });
 it("网页通道经 invokeUniversalBackendRpc 取真实区间并渲染字段",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  configured();
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalledWith(
   "qizheng/election/scan-partial",expect.objectContaining({
    gpsLat:39.9,gpsLon:116.4,
    startJd:expect.any(Number),endJd:expect.any(Number),
    conditions:{type:"body_in_gong",params:{body:"日",values:["戌"]}}
   })));
  expect(invokeRustBackend).not.toHaveBeenCalled();
  expect(screen.getByLabelText("择日动态结果").textContent).toContain("1 个时间窗");
  expect(screen.getByLabelText("择日动态结果").textContent).toContain("实算时刻 44 个");
  expect(screen.getByLabelText("择日逐分钟对齐结果").textContent).toContain("候选时刻 2026-10-12 08:01");
 });
 it("网页与桌面使用完全相同的 endpoint 与请求参数",async()=>{
  const desktop=configured();
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(invokeRustBackend).toHaveBeenCalled());
  const desktopPayload=desktopRpc().payload;
  desktop.unmount();
  vi.mocked(invokeRustBackend).mockClear();
  vi.mocked(invokeUniversalBackendRpc).mockClear();
  vi.mocked(isTauri).mockReturnValue(false);
  configured();
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(invokeUniversalBackendRpc).toHaveBeenCalled());
  expect(vi.mocked(invokeUniversalBackendRpc).mock.calls.at(-1)?.[1]).toEqual(desktopPayload);
 });
 it("网页返回真实错误时显式取数失败并带真实原因，且不回退假区间",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ResultCode:-1,Result:{err:"scan-partial failed: no ephemeris"},
   completeQizhengElectionScanAvailable:false
  } as any);
  configured();
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("取数失败"));
  expect(screen.getByRole("alert").textContent).toContain("scan-partial failed: no ephemeris");
  expect(screen.queryByLabelText("择日动态结果")).toBeNull();
 });
 it("网页信封缺少 Result 时 fail-closed",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ResultCode:0,completeQizhengElectionScanAvailable:false
  } as any);
  configured();
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(screen.getByRole("alert").textContent).toContain("缺少 Result"));
  expect(screen.queryByLabelText("择日动态结果")).toBeNull();
 });
 it("无坐标不发起任何伪天文请求",()=>{
  render(<QiZhengElectionDynamicPanel/>);
  fireEvent.change(screen.getByLabelText("择日开始时间"),{target:{value:"2026-10-12T08:00"}});
  fireEvent.change(screen.getByLabelText("择日结束时间"),{target:{value:"2026-10-13T08:00"}});
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  expect(screen.getByRole("alert").textContent).toContain("实测地理");
  expect(invokeRustBackend).not.toHaveBeenCalled();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("超过 93 天拒绝",()=>{
  configured();
  fireEvent.change(screen.getByLabelText("择日结束时间"),{target:{value:"2027-02-01T08:00"}});
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  expect(screen.getByRole("alert").textContent).toContain("最长 93 天");
  expect(invokeRustBackend).not.toHaveBeenCalled();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("实时28宿两套源制选择与度主传到真实 Rust",async()=>{
  configured();
  fireEvent.change(screen.getByLabelText("择日动态宿制"),{target:{value:"3"}});
  fireEvent.change(screen.getByLabelText("择日动态判据"),{target:{value:"deg_lord"}});
  fireEvent.change(screen.getByLabelText("择日动态目标"),{target:{value:"木,金,土"}});
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(invokeRustBackend).toHaveBeenCalled());
  const {endpoint,payload}=desktopRpc();
  expect(endpoint).toBe("qizheng/election/scan-partial");
  expect(payload).toMatchObject({
   zone:"+08:00",su28Mode:3,
   conditions:{type:"deg_lord",params:{body:"日",values:["木","金","土"]}}
  });
 });
 it("立春真实年干化禄从落宫切换落宿，不依赖任意生日",async()=>{
  configured();
  fireEvent.change(screen.getByLabelText("择日动态判据"),{target:{value:"hua_lu"}});
  fireEvent.change(screen.getByLabelText("择日动态化禄位置"),{target:{value:"xiu"}});
  fireEvent.change(screen.getByLabelText("择日动态目标"),{target:{value:"角,房,危"}});
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  await waitFor(()=>expect(invokeRustBackend).toHaveBeenCalled());
  const {endpoint,payload}=desktopRpc();
  expect(endpoint).toBe("qizheng/election/scan-partial");
  expect(payload).toMatchObject({
   conditions:{type:"hua_lu",params:{where:"xiu",values:["角","房","危"]}}
  });
 });
 it("原版扫描上限93天，不能接受越界窗口",()=>{
  configured();
  fireEvent.change(screen.getByLabelText("择日结束时间"),{target:{value:"2027-02-12T08:00"}});
  fireEvent.click(screen.getByText("开始原生区间扫描"));
  expect(screen.getByRole("alert").textContent).toContain("最长 93 天");
  expect(invokeRustBackend).not.toHaveBeenCalled();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
});
