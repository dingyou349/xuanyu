import {beforeEach,describe,it,expect,vi} from "vitest";
import {invokeQizhengElectionRpc} from "../src/renderers/qizheng/qizhengElectionRpc";
import {isTauri,invokeRustBackend,invokeUniversalBackendRpc} from "../src/platform/tauriBridge";
vi.mock("../src/platform/tauriBridge",()=>({
 isTauri:vi.fn(),invokeRustBackend:vi.fn(),invokeUniversalBackendRpc:vi.fn()
}));
const payload={method:"body_in_gong",params:{body:"日",values:["戌"]},snapshot:{objects:{}}};
beforeEach(()=>{
 vi.resetAllMocks();
});
describe("七政选举双通道 RPC 信封解包",()=>{
 it("桌面经 invokeRustBackend universal_backend_rpc 取数并解包 Result",async()=>{
  vi.mocked(isTauri).mockReturnValue(true);
  vi.mocked(invokeRustBackend).mockResolvedValue({
   ResultCode:0,Result:{ok:true},completeQizhengElectionScanAvailable:false
  } as any);
  await expect(invokeQizhengElectionRpc("qizheng/election/snapshot",payload,
   {incompleteFlag:"completeQizhengElectionScanAvailable"})).resolves.toEqual({ok:true});
  expect(invokeRustBackend).toHaveBeenCalledWith("universal_backend_rpc",{
   endpoint:"qizheng/election/snapshot",payload
  });
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
 });
 it("网页经 invokeUniversalBackendRpc 使用完全相同的 endpoint 与参数",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ResultCode:0,Result:true,completeQizhengElectionScanAvailable:false
  } as any);
  await expect(invokeQizhengElectionRpc("qizheng/election/snapshot",payload,
   {incompleteFlag:"completeQizhengElectionScanAvailable"})).resolves.toBe(true);
  expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizheng/election/snapshot",payload);
  expect(invokeRustBackend).not.toHaveBeenCalled();
 });
 it("ResultCode 非 0 时抛出后端真实错误，不返回默认值",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ResultCode:-1,Result:{err:"original kernel failed",detail:"epoch out of range"},
   completeQizhengElectionScanAvailable:false
  } as any);
  await expect(invokeQizhengElectionRpc("qizheng/election/scan-partial",payload,
   {incompleteFlag:"completeQizhengElectionScanAvailable"}))
   .rejects.toThrow("original kernel failed");
 });
 it("缺少 Result 或 ResultCode 时 fail-closed",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ResultCode:0,completeQizhengElectionScanAvailable:false
  } as any);
  await expect(invokeQizhengElectionRpc("qizheng/election/snapshot",payload))
   .rejects.toThrow("缺少 Result");
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   Result:true,completeQizhengElectionScanAvailable:false
  } as any);
  await expect(invokeQizhengElectionRpc("qizheng/election/snapshot",payload))
   .rejects.toThrow("缺少 ResultCode");
 });
 it("网页传输失败时显式取数失败并保留真实原因",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error("本地预测服务不可达（qizheng/guolao/compute）"));
  await expect(invokeQizhengElectionRpc("qizheng/guolao/compute",{method:"jiyuanTable"}))
   .rejects.toThrow("取数失败：七政原生接口 qizheng/guolao/compute 调用失败：本地预测服务不可达");
 });
 it("完整度标志缺失或不为 false 时拒绝把结果当完整真值",async()=>{
  vi.mocked(isTauri).mockReturnValue(false);
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ResultCode:0,Result:true,completeQizhengElectionScanAvailable:true
  } as any);
  await expect(invokeQizhengElectionRpc("qizheng/election/snapshot",payload,
   {incompleteFlag:"completeQizhengElectionScanAvailable"}))
   .rejects.toThrow("completeQizhengElectionScanAvailable=false");
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
   ResultCode:0,Result:true
  } as any);
  await expect(invokeQizhengElectionRpc("qizheng/election/snapshot",payload,
   {incompleteFlag:"completeQizhengElectionScanAvailable"}))
   .rejects.toThrow("completeQizhengElectionScanAvailable=false");
 });
});
