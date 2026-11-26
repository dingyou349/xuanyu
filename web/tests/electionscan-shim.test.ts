import { beforeEach, describe, expect, it, vi } from "vitest";
import { invokeUniversalBackendRpc, isTauri } from "../src/platform/tauriBridge";
import {
  fetchElectionConditionTypes,
  fetchElectionExplain,
  fetchElectionScan,
  fetchIndiaElectionExplain,
  fetchIndiaElectionScan,
} from "../src/platform/zeri/shims/electionScan.js";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
}));

beforeEach(() => {
  vi.resetAllMocks();
  (globalThis as any).__HOROSA_ZERI_SCAN_FETCH__ = undefined;
});

describe("择日扫描 shim：原生端点适配与失败闭合矩阵", () => {
  it("原生：scan → electionscan/scan，成功回 Result（信封 ResultCode=0）", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    const result = {
      intervals: [{ start: "2026-10-17 08:00", end: "2026-10-17 10:00", pick: "2026-10-17 08:01", startJd: 2461326.5, endJd: 2461326.6, durationMin: 120 }],
      truncated: false,
      stats: { evalPoints: 12, spanDays: 2 },
    };
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0,
      Result: result,
      completeElectionScanAvailable: false,
    } as any);
    const values = { startDate: "2026-10-17", conditions: { type: "all", conditions: [] } };
    await expect(fetchElectionScan(values, {})).resolves.toEqual(result);
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("electionscan/scan", values);
  });

  it("原生：span_too_large 按原版 services/electionScan.js 同款中文 humanize + scanError 挂 payload", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: -1,
      Result: { err: "span_too_large", detail: "span 94.0d exceeds 93.0d; split the request" },
      completeElectionScanAvailable: false,
    } as any);
    await expect(fetchElectionScan({ startDate: "2026/01/01" }, {})).rejects.toThrow(
      "时间范围 94 天超过单次扫描上限 93 天——请缩短范围，或分段搜索",
    );
    try {
      await fetchElectionScan({ startDate: "2026/01/01" }, {});
    } catch (e: any) {
      expect(e.scanError).toEqual({ err: "span_too_large", detail: "span 94.0d exceeds 93.0d; split the request" });
    }
  });

  it("原生：结构化 invalid_conditions 透传 err/detail（与原版同形）", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: -1,
      Result: { err: "invalid_conditions", detail: "unknown condition type: 'x'" },
    } as any);
    await expect(fetchElectionScan({}, {})).rejects.toThrow("invalid_conditions: unknown condition type: 'x'");
  });

  it("原生：conditiontypes → 全表；失败固定码", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    const table = { types: ["aspect"], groups: ["all", "any", "not", "xor"] };
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: table } as any);
    await expect(fetchElectionConditionTypes()).resolves.toEqual(table);
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("electionscan/conditiontypes", {});
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: -1, Result: {} } as any);
    await expect(fetchElectionConditionTypes()).rejects.toThrow("electionscan.conditiontypes.failed");
  });

  it("原生：explain → electionscan/explain，detail 透传", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    const explained = { t: "2026-10-17 09:20:00", tree: { kind: "group", op: "all", pass: true, children: [] } };
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: explained } as any);
    await expect(fetchElectionExplain({ t: "2026-10-17 09:20:00" }, {})).resolves.toEqual(explained);
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("electionscan/explain", { t: "2026-10-17 09:20:00" });
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: -1,
      Result: { err: "invalid_range", detail: "t 需为 YYYY/MM/DD HH:mm:ss" },
    } as any);
    await expect(fetchElectionExplain({ t: "bad" }, {})).rejects.toThrow("t 需为 YYYY/MM/DD HH:mm:ss");
  });

  it("网页/移动端（非 Tauri）：同走 universal RPC 真取数（桌面 invoke / 网页 POST /api/v1/predict/native 同一通道）", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    const result = { intervals: [], truncated: false, stats: { evalPoints: 0, spanDays: 0 } };
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: result } as any);
    const values = { startDate: "2026-10-17", conditions: { type: "all", conditions: [] } };
    await expect(fetchElectionScan(values, {})).resolves.toEqual(result);
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("electionscan/scan", values);
  });

  it("桥/网络异常：透传真实错误（不再包装成「需后端」，排障看得到后端原文）", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(
      new Error("[TauriBridge] 本地预测服务不可达（electionscan/scan）：fetch failed"),
    );
    await expect(fetchElectionScan({}, {})).rejects.toThrow(/本地预测服务不可达/);
    await expect(fetchElectionScan({}, {})).rejects.not.toThrow(/需后端/);
  });

  it("印度择日：indiaelectionscan/scan 与 /explain 走同一通道（端点白名单见 tauriBridge:303-305）", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { intervals: [] } } as any);
    await expect(fetchIndiaElectionScan({ startDate: "2026-10-17" }, {})).resolves.toEqual({ intervals: [] });
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("indiaelectionscan/scan", { startDate: "2026-10-17" });
    await expect(fetchIndiaElectionExplain({ t: "2026-10-17 09:20:00" }, {})).resolves.toEqual({ intervals: [] });
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("indiaelectionscan/explain", { t: "2026-10-17 09:20:00" });
  });

  it("测试钩子 __HOROSA_ZERI_SCAN_FETCH__ 逐调用委托（金标回放路径）", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    const hook = vi.fn((name: string, values: any) => ({ echoed: name, values }));
    (globalThis as any).__HOROSA_ZERI_SCAN_FETCH__ = hook;
    const values = { a: 1 };
    await expect(fetchElectionScan(values, { x: 2 })).resolves.toEqual({
      echoed: "fetchElectionScan",
      values,
    });
    expect(hook).toHaveBeenCalledWith("fetchElectionScan", values, { x: 2 });
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });
});
