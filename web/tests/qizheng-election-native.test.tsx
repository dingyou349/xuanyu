import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { chooseSelectOption } from "./helpers/select";
import { invokeQizhengElectionRpc } from "../src/renderers/qizheng/qizhengElectionRpc";
import { QiZhengElectionSnapshotPanel } from "../src/renderers/qizheng/QiZhengElectionSnapshotPanel";
import { QiZhengElectionDynamicPanel } from "../src/renderers/qizheng/QiZhengElectionDynamicPanel";
import { validateElectionTree } from "../src/renderers/qizheng/QiZhengElectionTreeEditor";
import { useQizhengElectionPan } from "../src/renderers/qizheng/useQizhengElectionPan";
import { QiZhengPickSearch } from "../src/renderers/qizheng/QiZhengPickSearch";
import { QiZhengGuolaoAncientPanel } from "../src/renderers/qizheng/QiZhengGuolaoAncientPanel";
import { invokeRustBackend, invokeUniversalBackendRpc, isTauri } from "../src/platform/tauriBridge";

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: vi.fn(), invokeRustBackend: vi.fn(), invokeUniversalBackendRpc: vi.fn(),
}));

type DesktopRpcArgs = { endpoint: string; payload: Record<string, any> };
function desktopRpc(): DesktopRpcArgs {
  const call = vi.mocked(invokeRustBackend).mock.calls.at(-1);
  expect(call?.[0]).toBe("universal_backend_rpc");
  return call?.[1] as DesktopRpcArgs;
}
function expectNoRpc() {
  expect(invokeRustBackend).not.toHaveBeenCalled();
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
}
function configureDynamicFields() {
  const view = render(<QiZhengElectionDynamicPanel />);
  for (const [name, value] of [["择日开始时间", "2026-10-12T08:00"], ["择日结束时间", "2026-10-13T08:00"], ["择日纬度", "39.90"], ["择日经度", "116.40"]]) {
    fireEvent.change(screen.getByLabelText(name), { target: { value } });
  }
  return view;
}
const QZ_CHART = { qizheng: { chart: { objects: [{ id: "Sun", lon: 195.4, speed: 0.985 }, { id: "Mars", lon: 34.2, speed: 0.52 }, { id: "Moon", lon: 48.6, speed: 12.4 }] } } };
const SCAN_ENVELOPE = {
  ResultCode: 0, completeQizhengElectionScanAvailable: false,
  Result: {
    intervals: [[2461326.5, 2461326.75]], minuteRows: [{ start: "2026-10-12 08:00", end: "2026-10-12 14:00", pick: "2026-10-12 08:01" }],
    truncated: false, stats: { evalPoints: 44, leafCount: 1 }, completeQizhengElectionScanAvailable: false,
  },
};

function setupMockRpc(desktop: boolean, resolvedValue?: unknown) {
  vi.resetAllMocks();
  vi.mocked(isTauri).mockReturnValue(desktop);
  if (resolvedValue !== undefined) {
    vi.mocked(invokeRustBackend).mockResolvedValue(resolvedValue as any);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue(resolvedValue as any);
  }
}

describe("七政选举双通道 RPC 信封解包", () => {
  const payload = { method: "body_in_gong", params: { body: "日", values: ["戌"] }, snapshot: { objects: {} } };
  beforeEach(() => vi.resetAllMocks());

  it("桌面经 invokeRustBackend universal_backend_rpc 取数并解包 Result", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invokeRustBackend).mockResolvedValue({ ResultCode: 0, Result: { ok: true }, completeQizhengElectionScanAvailable: false } as any);
    await expect(invokeQizhengElectionRpc("qizheng/election/snapshot", payload, { incompleteFlag: "completeQizhengElectionScanAvailable" })).resolves.toEqual({ ok: true });
    expect(invokeRustBackend).toHaveBeenCalledWith("universal_backend_rpc", { endpoint: "qizheng/election/snapshot", payload });
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });

  it("网页经 invokeUniversalBackendRpc 使用完全相同的 endpoint 与参数", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: true, completeQizhengElectionScanAvailable: false } as any);
    await expect(invokeQizhengElectionRpc("qizheng/election/snapshot", payload, { incompleteFlag: "completeQizhengElectionScanAvailable" })).resolves.toBe(true);
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizheng/election/snapshot", payload);
    expect(invokeRustBackend).not.toHaveBeenCalled();
  });

  it("ResultCode 非 0 时抛出后端真实错误，不返回默认值", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: -1, Result: { err: "original kernel failed", detail: "epoch out of range" }, completeQizhengElectionScanAvailable: false } as any);
    await expect(invokeQizhengElectionRpc("qizheng/election/scan-partial", payload, { incompleteFlag: "completeQizhengElectionScanAvailable" })).rejects.toThrow("original kernel failed");
  });

  it("缺少 Result 或 ResultCode 时 fail-closed", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, completeQizhengElectionScanAvailable: false } as any);
    await expect(invokeQizhengElectionRpc("qizheng/election/snapshot", payload)).rejects.toThrow("计算暂未完成：七政排盘结果数据缺失");
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ Result: true, completeQizhengElectionScanAvailable: false } as any);
    await expect(invokeQizhengElectionRpc("qizheng/election/snapshot", payload)).rejects.toThrow("计算暂未完成：七政排盘服务返回异常（缺少 ResultCode）");
  });

  it("网页传输失败时显式取数失败并保留真实原因", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockRejectedValue(new Error("本地预测服务不可达（qizheng/guolao/compute）"));
    await expect(invokeQizhengElectionRpc("qizheng/guolao/compute", { method: "jiyuanTable" })).rejects.toThrow("计算暂未完成：七政排盘服务调用失败（本地预测服务不可达（qizheng/guolao/compute））");
  });

  it("完整度标志缺失或不为 false 时拒绝把结果当完整真值", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: true, completeQizhengElectionScanAvailable: true } as any);
    await expect(invokeQizhengElectionRpc("qizheng/election/snapshot", payload, { incompleteFlag: "completeQizhengElectionScanAvailable" })).rejects.toThrow("计算暂未完成：七政排盘结果尚不完整，请重试");
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: true } as any);
    await expect(invokeQizhengElectionRpc("qizheng/election/snapshot", payload, { incompleteFlag: "completeQizhengElectionScanAvailable" })).rejects.toThrow("计算暂未完成：七政排盘结果尚不完整，请重试");
  });
});

describe("七政十类单时刻原生择日判据", () => {
  beforeEach(() => setupMockRpc(true, { ResultCode: 0, Result: true, completeQizhengElectionScanAvailable: false }));

  it("实用本命黄经，严格检查 RPC 结果与伪完整标志", async () => {
    render(<QiZhengElectionSnapshotPanel rootValue={QZ_CHART} />);
    fireEvent.click(screen.getByText("判断当前盘面征象"));
    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalled());
    const { endpoint, payload } = desktopRpc();
    expect(endpoint).toBe("qizheng/election/snapshot");
    expect(payload).toMatchObject({ method: "body_in_gong", params: { body: "日", values: ["戌"] }, snapshot: expect.objectContaining({ objects: expect.objectContaining({ "日": { lon: 195.4, speed: 0.985 } }) }) });
    expect(screen.getByLabelText("择日判据结果").textContent).toBe("条件成立");
  });

  it("网页通道经 invokeUniversalBackendRpc 取真实判据", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    render(<QiZhengElectionSnapshotPanel rootValue={QZ_CHART} />);
    fireEvent.click(screen.getByText("判断当前盘面征象"));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizheng/election/snapshot", expect.objectContaining({
      method: "body_in_gong", params: { body: "日", values: ["戌"] }, snapshot: expect.objectContaining({ objects: expect.objectContaining({ "日": { lon: 195.4, speed: 0.985 } }) }),
    })));
    expect(invokeRustBackend).not.toHaveBeenCalled();
    expect(screen.getByLabelText("择日判据结果").textContent).toBe("条件成立");
  });

  it("网页 Result=false 渲染条件不成立，不当成缺失", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: false, completeQizhengElectionScanAvailable: false } as any);
    render(<QiZhengElectionSnapshotPanel rootValue={QZ_CHART} />);
    fireEvent.click(screen.getByText("判断当前盘面征象"));
    await waitFor(() => expect(screen.getByLabelText("择日判据结果").textContent).toBe("条件不成立"));
  });

  it("网页返回真实错误时显式计算暂未完成并带真实原因，且不出假结论", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: -1, Result: { err: "snapshot failed: missing real longitude" }, completeQizhengElectionScanAvailable: false } as any);
    render(<QiZhengElectionSnapshotPanel rootValue={QZ_CHART} />);
    fireEvent.click(screen.getByText("判断当前盘面征象"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("计算暂未完成"));
    expect(screen.getByRole("alert").textContent).toContain("snapshot failed: missing real longitude");
    expect(screen.queryByLabelText("择日判据结果")).toBeNull();
  });

  it("缺真实实测宿度时失败关闭，不自动28等分", () => {
    render(<QiZhengElectionSnapshotPanel rootValue={QZ_CHART} />);
    fireEvent.change(screen.getByLabelText("择日判据类别"), { target: { value: "deg_lord" } });
    fireEvent.click(screen.getByText("判断当前盘面征象"));
    expect(screen.getByRole("alert").textContent).toContain("实测二十八宿");
    expectNoRpc();
  });

  it("缺真实地平高度时不编造昼夜", () => {
    render(<QiZhengElectionSnapshotPanel rootValue={QZ_CHART} />);
    fireEvent.change(screen.getByLabelText("择日判据类别"), { target: { value: "day_night" } });
    fireEvent.click(screen.getByText("判断当前盘面征象"));
    expect(screen.getByRole("alert").textContent).toContain("太阳地平高度");
    expectNoRpc();
  });
});

describe("七政原生时段扫描 - 功能与失败关闭", () => {
  beforeEach(() => setupMockRpc(true, SCAN_ENVELOPE));

  it("输入所在地日期、坐标与原版树送入真实 Swiss RPC", async () => {
    configureDynamicFields();
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalled());
    const { endpoint, payload } = desktopRpc();
    expect(endpoint).toBe("qizheng/election/scan-partial");
    expect(payload).toMatchObject({ gpsLat: 39.9, gpsLon: 116.4, startJd: expect.any(Number), endJd: expect.any(Number), conditions: { type: "body_in_gong", params: { body: "日", values: ["戌"] } } });
    expect(screen.getByLabelText("择日动态结果").textContent).toContain("1 个时间窗");
    expect(screen.getByLabelText("择日逐分钟对齐结果").textContent).toContain("候选时刻 2026-10-12 08:01");
  });

  it("网页通道经 invokeUniversalBackendRpc 取真实区间并渲染字段", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    configureDynamicFields();
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizheng/election/scan-partial", expect.objectContaining({
      gpsLat: 39.9, gpsLon: 116.4, startJd: expect.any(Number), endJd: expect.any(Number), conditions: { type: "body_in_gong", params: { body: "日", values: ["戌"] } },
    })));
    expect(invokeRustBackend).not.toHaveBeenCalled();
    expect(screen.getByLabelText("择日动态结果").textContent).toContain("1 个时间窗");
    expect(screen.getByLabelText("择日动态结果").textContent).toContain("实算时刻 44 个");
    expect(screen.getByLabelText("择日逐分钟对齐结果").textContent).toContain("候选时刻 2026-10-12 08:01");
  });

  it("网页与桌面使用完全相同的 endpoint 与请求参数", async () => {
    const desktop = configureDynamicFields();
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalled());
    const desktopPayload = desktopRpc().payload;
    desktop.unmount();
    vi.mocked(invokeRustBackend).mockClear();
    vi.mocked(invokeUniversalBackendRpc).mockClear();
    vi.mocked(isTauri).mockReturnValue(false);
    configureDynamicFields();
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalled());
    expect(vi.mocked(invokeUniversalBackendRpc).mock.calls.at(-1)?.[1]).toEqual(desktopPayload);
  });

  it("网页返回真实错误时显式计算暂未完成并带真实原因，且不回退假区间", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: -1, Result: { err: "scan-partial failed: no ephemeris" }, completeQizhengElectionScanAvailable: false } as any);
    configureDynamicFields();
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("计算暂未完成"));
    expect(screen.getByRole("alert").textContent).toContain("scan-partial failed: no ephemeris");
    expect(screen.queryByLabelText("择日动态结果")).toBeNull();
  });

  it("网页信封缺少 Result 时 fail-closed", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, completeQizhengElectionScanAvailable: false } as any);
    configureDynamicFields();
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("数据缺失"));
    expect(screen.queryByLabelText("择日动态结果")).toBeNull();
  });

  it("无坐标不发起任何伪天文请求", () => {
    render(<QiZhengElectionDynamicPanel />);
    fireEvent.change(screen.getByLabelText("择日开始时间"), { target: { value: "2026-10-12T08:00" } });
    fireEvent.change(screen.getByLabelText("择日结束时间"), { target: { value: "2026-10-13T08:00" } });
    fireEvent.click(screen.getByText("开始区间扫描"));
    expect(screen.getByRole("alert").textContent).toContain("实测地理");
    expectNoRpc();
  });

  it("超过 93 天拒绝", () => {
    configureDynamicFields();
    fireEvent.change(screen.getByLabelText("择日结束时间"), { target: { value: "2027-02-01T08:00" } });
    fireEvent.click(screen.getByText("开始区间扫描"));
    expect(screen.getByRole("alert").textContent).toContain("最长 93 天");
    expectNoRpc();
  });

  it("实时28宿两套源制选择与度主传到真实 Rust", async () => {
    configureDynamicFields();
    fireEvent.change(screen.getByLabelText("择日动态宿制"), { target: { value: "3" } });
    fireEvent.change(screen.getByLabelText("择日动态判据"), { target: { value: "deg_lord" } });
    fireEvent.change(screen.getByLabelText("择日动态目标"), { target: { value: "木,金,土" } });
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalled());
    const { endpoint, payload } = desktopRpc();
    expect(endpoint).toBe("qizheng/election/scan-partial");
    expect(payload).toMatchObject({ zone: "+08:00", su28Mode: 3, conditions: { type: "deg_lord", params: { body: "日", values: ["木", "金", "土"] } } });
  });

  it("立春真实年干化禄从落宫切换落宿，不依赖任意生日", async () => {
    configureDynamicFields();
    fireEvent.change(screen.getByLabelText("择日动态判据"), { target: { value: "hua_lu" } });
    fireEvent.change(screen.getByLabelText("择日动态化禄位置"), { target: { value: "xiu" } });
    fireEvent.change(screen.getByLabelText("择日动态目标"), { target: { value: "角,房,危" } });
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalled());
    const { endpoint, payload } = desktopRpc();
    expect(endpoint).toBe("qizheng/election/scan-partial");
    expect(payload).toMatchObject({ conditions: { type: "hua_lu", params: { where: "xiu", values: ["角", "房", "危"] } } });
  });

  it("原版扫描上限93天，不能接受越界窗口", () => {
    configureDynamicFields();
    fireEvent.change(screen.getByLabelText("择日结束时间"), { target: { value: "2027-02-12T08:00" } });
    fireEvent.click(screen.getByText("开始区间扫描"));
    expect(screen.getByRole("alert").textContent).toContain("最长 93 天");
    expectNoRpc();
  });
});

describe("原版十一叶动态扫描的完整树编辑与逐叶 Swiss 解释通道", () => {
  const explainEnvelope = {
    ResultCode: 0, completeQizhengElectionScanAvailable: false,
    Result: {
      tree: {
        kind: "group", op: "all", pass: true,
        children: [
          { kind: "leaf", type: "body_in_gong", pass: true, actual: "日:戌宫·角宿·速+0.986" },
          { kind: "group", op: "not", pass: true, children: [{ kind: "leaf", type: "day_night", pass: false, actual: "" }] },
        ],
      }, completeQizhengElectionScanAvailable: false,
    },
  };
  const scanEnvelope = { ...SCAN_ENVELOPE, Result: { ...SCAN_ENVELOPE.Result, stats: { evalPoints: 18, leafCount: 2 } } };
  const desktopPayload = (endpoint: string): Record<string, any> => {
    const hit = vi.mocked(invokeRustBackend).mock.calls.find(([, args]) => (args as { endpoint?: string })?.endpoint === endpoint);
    expect(hit).toBeTruthy();
    return (hit?.[1] as { payload: Record<string, any> }).payload;
  };

  beforeEach(() => {
    setupMockRpc(true);
    vi.mocked(invokeRustBackend).mockImplementation(async (_cmd, args) => ((args as { endpoint?: string })?.endpoint === "qizheng/election/explain-at" ? explainEnvelope : scanEnvelope) as any);
    vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (endpoint) => (endpoint === "qizheng/election/explain-at" ? explainEnvelope : scanEnvelope) as any);
  });

  it("多条件树全部/任一逻辑与插入叶条件映射原生 Rust", async () => {
    configureDynamicFields();
    fireEvent.click(screen.getByLabelText("启用多条件择日树"));
    fireEvent.change(screen.getByLabelText("择日动态判据"), { target: { value: "day_night" } });
    fireEvent.click(screen.getByText("添加子判据"));
    fireEvent.change(screen.getByLabelText("择日根组逻辑"), { target: { value: "any" } });
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(desktopPayload("qizheng/election/scan-partial")).toBeTruthy());
    expect(desktopPayload("qizheng/election/scan-partial")).toMatchObject({
      conditions: { type: "any", conditions: [{ type: "body_in_gong", params: { body: "日", values: ["戌"] } }, { type: "day_night", params: { value: "day" } }] },
    });
  });

  it("导入任意多层 NOT XOR AND/OR 并保留原版11叶参数", async () => {
    configureDynamicFields();
    fireEvent.click(screen.getByLabelText("启用多条件择日树"));
    fireEvent.click(screen.getByText("高级：导入或编辑完整条件树"));
    const complex = {
      type: "all",
      conditions: [
        { type: "not", conditions: [{ type: "day_night", params: { value: "night" } }] },
        { type: "xor", conditions: [{ type: "body_in_xiu", params: { body: "月", values: ["角", "亢"] } }, { type: "hua_lu", params: { where: "xiu", values: ["心"] } }] },
        { type: "any", conditions: [{ type: "deg_lord", params: { body: "火", values: ["水"] } }] },
      ],
    };
    fireEvent.change(screen.getByLabelText("条件树配置"), { target: { value: JSON.stringify(complex) } });
    fireEvent.click(screen.getByText("应用条件树"));
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(desktopPayload("qizheng/election/scan-partial")).toBeTruthy());
    expect(desktopPayload("qizheng/election/scan-partial")).toMatchObject({ conditions: complex });
  });

  it("扫描结果候选分钟触发真实 Swiss 逐叶查询并展示原版递归说明", async () => {
    configureDynamicFields();
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(screen.getByText("查看此候选时刻解释")).toBeTruthy());
    fireEvent.click(screen.getByText("查看此候选时刻解释"));
    await waitFor(() => expect(desktopPayload("qizheng/election/explain-at")).toBeTruthy());
    expect(desktopPayload("qizheng/election/explain-at")).toMatchObject({
      jd: expect.any(Number), zone: "+08:00", gpsLat: 39.9, gpsLon: 116.4, conditions: { type: "body_in_gong", params: { body: "日", values: ["戌"] } },
    });
    expect(screen.getByLabelText("择日逐项解释结果").textContent).toContain("日:戌宫·角宿·速+0.986");
    expect(screen.getByLabelText("择日逐项解释结果").textContent).toContain("not");
  });

  it("网页通道逐叶解释经 invokeUniversalBackendRpc 渲染真实树", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    configureDynamicFields();
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(screen.getByText("查看此候选时刻解释")).toBeTruthy());
    fireEvent.click(screen.getByText("查看此候选时刻解释"));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizheng/election/explain-at", expect.objectContaining({
      jd: expect.any(Number), zone: "+08:00", gpsLat: 39.9, gpsLon: 116.4, conditions: { type: "body_in_gong", params: { body: "日", values: ["戌"] } },
    })));
    expect(invokeRustBackend).not.toHaveBeenCalled();
    expect(screen.getByLabelText("择日逐项解释结果").textContent).toContain("日:戌宫·角宿·速+0.986");
    expect(screen.getByLabelText("择日逐项解释结果").textContent).toContain("not");
  });

  it("网页解释返回错误时显式计算暂未完成并带真实原因，不渲染假树", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (endpoint) => (endpoint === "qizheng/election/explain-at"
      ? { ResultCode: -1, Result: { err: "explain-at failed: missing snapshot" }, completeQizhengElectionScanAvailable: false }
      : scanEnvelope) as any);
    configureDynamicFields();
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(screen.getByText("查看此候选时刻解释")).toBeTruthy());
    fireEvent.click(screen.getByText("查看此候选时刻解释"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("计算暂未完成"));
    expect(screen.getByRole("alert").textContent).toContain("explain-at failed: missing snapshot");
    expect(screen.queryByLabelText("择日逐叶解释结果")).toBeNull();
  });

  it("缺失时间或失去原生引擎必须禁止模拟解释", () => {
    configureDynamicFields();
    fireEvent.click(screen.getByText("查看逐项说明"));
    expect(screen.getByRole("alert").textContent).toContain("解释时刻需要真实日期");
    expectNoRpc();
    fireEvent.change(screen.getByLabelText("择日解释时刻"), { target: { value: "2026-10-12T09:01" } });
    fireEvent.change(screen.getByLabelText("择日纬度"), { target: { value: "" } });
    vi.mocked(invokeRustBackend).mockClear();
    vi.mocked(invokeUniversalBackendRpc).mockClear();
    fireEvent.click(screen.getByText("查看逐项说明"));
    expect(screen.getByRole("alert").textContent).toContain("解释时刻需要真实日期、固定时区和实测经纬度");
    expectNoRpc();
  });

  it("拒绝伪造预计算区间、未实现叶、超深树及多子节点 NOT", () => {
    expect(() => validateElectionTree({ type: "body_in_gong", params: { body: "日", values: ["戌"], intervals: [[1, 2]] } })).toThrow("不支持导入");
    expect(() => validateElectionTree({ type: "fake-mansion", params: {} })).toThrow("未支持");
    expect(() => validateElectionTree({ type: "not", conditions: [{ type: "day_night", params: {} }, { type: "day_night", params: {} }] })).toThrow("NOT");
    let tooDeep: any = { type: "day_night", params: {} };
    for (let i = 0; i < 17; i++) tooDeep = { type: "all", conditions: [tooDeep] };
    expect(() => validateElectionTree(tooDeep)).toThrow("15层");
  });

  it("单叶状态更改不会悄悄覆盖已独立编辑的多条件组合", async () => {
    configureDynamicFields();
    fireEvent.click(screen.getByLabelText("启用多条件择日树"));
    fireEvent.change(screen.getByLabelText("择日动态判据"), { target: { value: "body_in_xiu" } });
    fireEvent.click(screen.getByText("开始区间扫描"));
    await waitFor(() => expect(desktopPayload("qizheng/election/scan-partial")).toBeTruthy());
    expect(desktopPayload("qizheng/election/scan-partial")).toMatchObject({
      conditions: { type: "all", conditions: [{ type: "body_in_gong", params: { body: "日", values: ["戌"] } }] },
    });
  });
});

describe("七政天星择日盘请求", () => {
  const input = {
    enabled: true, date: "2026-11-20", time: "14:05:00", staticDate: "1990-01-01", staticTime: "12:00:00", zone: "+08:00",
    latitude: "39n54", longitude: "116e24", eleLifeMode: "sunset", nodeType: "true", lilithType: "mean",
    transitObjects: [
      { id: "Purple Clouds", lon: 0, lat: 3, lonspeed: -1 }, { id: "Uranus", lon: 62.5, lat: -0.3, lonspeed: -0.04 },
      { id: "Neptune", lon: 1.2, lat: 1.1, lonspeed: 0.02 }, { id: "Pluto", lon: 300.7, lat: 2, lonspeed: -0.01 },
    ],
  };
  const pan = {
    jdUt: 2461365.75,
    planets: [{ id: "Sun", label: "日", lonTropical: 238, lat: 0, speedLon: 1, retrograde: false, azimuth: 120, altitudeTrue: 21, altitudeAppa: 21.1 }],
    housesBySystem: { P: [0, 30] }, staticHousesBySystem: { P: [1, 31] }, staticAsc: 1, stellarLon: [{ name: "角", lon: 180 }],
    ascmc: { asc: 0, mc: 270 }, rise: { sunrise: "06:00", sunset: "18:00" }, lifeDeg: 4, lifeJd: 2461365.5,
    sunAzimuthSpeedDegPerMin: 0.2, trueSolarTime: "14:00:00", equationOfTimeMin: 4,
  };
  beforeEach(() => setupMockRpc(false, { ResultCode: 0, Result: pan }));

  it("以动静时刻、坐标、选项和真实附加星体请求并返回盘面", async () => {
    const { result } = renderHook(() => useQizhengElectionPan(input));
    await waitFor(() => expect(result.current.data).toEqual(pan));
    expect(result.current.error).toBeNull();
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizhengelection/pan", {
      date: "2026-11-20", time: "14:05:00", staticDate: "1990-01-01", staticTime: "12:00:00", zone: "+08:00",
      gpsLat: 39.9, gpsLon: 116.4, eleLifeMode: "sunset", nodeType: "true", lilithType: "mean", ayanamsaDeg: 0,
      extraBodies: [
        { id: "PurpleClouds", label: "炁", lon: 0, lat: 0, speed: 0 }, { id: "Uranus", label: "天", lon: 62.5, lat: -0.3, speed: -0.04 },
        { id: "Neptune", label: "海", lon: 1.2, lat: 1.1, speed: 0.02 }, { id: "Pluto", label: "冥", lon: 300.7, lat: 2, speed: -0.01 },
      ],
    });
  });

  it("桌面与网页发送相同请求并解包真实结果", async () => {
    vi.mocked(isTauri).mockReturnValue(true);
    vi.mocked(invokeRustBackend).mockResolvedValue({ ResultCode: 0, Result: pan });
    const { result } = renderHook(() => useQizhengElectionPan(input));
    await waitFor(() => expect(result.current.data).toEqual(pan));
    expect(invokeRustBackend).toHaveBeenCalledWith("universal_backend_rpc", {
      endpoint: "qizhengelection/pan", payload: expect.objectContaining({ date: "2026-11-20", staticDate: "1990-01-01", gpsLat: 39.9, gpsLon: 116.4 }),
    });
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  });

  it("兼容契约盘自身的紫炁 ID", async () => {
    renderHook(() => useQizhengElectionPan({ ...input, transitObjects: [{ id: "PurpleClouds", lon: 30 }] }));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizhengelection/pan",
      expect.objectContaining({ extraBodies: [{ id: "PurpleClouds", label: "炁", lon: 30, lat: 0, speed: 0 }] })));
  });

  it("动盘时间变更时隐藏旧数据并忽略迟到回复", async () => {
    let finishFirst!: (value: unknown) => void, finishSecond!: (value: unknown) => void;
    vi.mocked(invokeUniversalBackendRpc).mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }))
      .mockImplementationOnce(() => new Promise(resolve => { finishSecond = resolve; }));
    const { result, rerender } = renderHook(({ time }) => useQizhengElectionPan({ ...input, time }), { initialProps: { time: "14:05:00" } });
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(1));
    rerender({ time: "15:05:00" });
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(2));
    expect(result.current.data).toBeNull();
    expect(result.current.loading).toBe(true);
    await act(async () => finishFirst({ ResultCode: 0, Result: pan }));
    expect(result.current.data).toBeNull();
    const nextPan = { ...pan, jdUt: pan.jdUt + 1 / 24 };
    await act(async () => finishSecond({ ResultCode: 0, Result: nextPan }));
    expect(result.current.data).toEqual(nextPan);
    expect(result.current.loading).toBe(false);
  });

  it("缺坐标不发请求，零坐标有效且关闭后不保留盘面", async () => {
    const { result, rerender } = renderHook(({ latitude, longitude, enabled }) =>
      useQizhengElectionPan({ ...input, latitude, longitude, enabled }), { initialProps: { latitude: "", longitude: 0, enabled: true } });
    expect(result.current.data).toBeNull();
    expect(result.current.error).toBeTruthy();
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
    rerender({ latitude: 0 as any, longitude: 0, enabled: true });
    await waitFor(() => expect(result.current.data).toEqual(pan));
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizhengelection/pan", expect.objectContaining({ gpsLat: 0, gpsLon: 0 }));
    rerender({ latitude: 0 as any, longitude: 0, enabled: false });
    expect(result.current.data).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it("后端错误与缺少星体的回包不会显示为有效盘面", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce({ ResultCode: -1, Result: "qizheng election calculation failed" });
    const { result, rerender } = renderHook(({ date }) => useQizhengElectionPan({ ...input, date }), { initialProps: { date: "2026-11-20" } });
    await waitFor(() => expect(result.current.error).toContain("qizheng election calculation failed"));
    expect(result.current.data).toBeNull();
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValueOnce({ ResultCode: 0, Result: { jdUt: 1 } });
    rerender({ date: "2026-11-21" });
    await waitFor(() => expect(result.current.error).toContain("星体"));
    expect(result.current.data).toBeNull();
  });
});

describe("天星择日搜索", () => {
  const transitParams = { date: "2026-11-20", time: "14:05:00", zone: "+08:00" };
  const props = { transitParams, latitude: "39n54", longitude: "116e24", onAdopt: vi.fn() };
  beforeEach(() => { setupMockRpc(false); props.onAdopt.mockClear(); });

  it("按选星、方位、天数与盘面真实时地搜索并采用结果", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({
      ResultCode: 0, Result: [{ jd: 2461365.8, date: "2026-11-20", time: "15:10:00", azimuth: 90.5 }, { jd: 2461366.1, date: "2026-11-20", time: "22:10:00", azimuth: 270.5 }],
    });
    render(<QiZhengPickSearch {...props} />);
    chooseSelectOption("星曜", "月");
    fireEvent.change(screen.getByLabelText("目标方位°"), { target: { value: "90.5" } });
    fireEvent.change(screen.getByLabelText("未来天数"), { target: { value: "7" } });
    fireEvent.click(screen.getByRole("button", { name: "方位搜索" }));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizhengelection/azimuthsearch", {
      date: "2026-11-20", time: "14:05:00", zone: "+08:00", gpsLat: 39.9, gpsLon: 116.4, body: "月", targetAz: 90.5, days: 7,
    }));
    expect(await screen.findByText("90.5°")).toBeTruthy();
    expect(screen.getByText(/偏差 180.0°/)).toBeTruthy();
    fireEvent.click(screen.getAllByRole("button", { name: "设为择时" })[0]);
    expect(props.onAdopt).toHaveBeenCalledWith({ date: "2026-11-20", time: "15:10:00" });
  });

  it("日食、月食各按参考参数搜索，不要求地理坐标", async () => {
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: [{ jd: 2461400, date: "2027-02-06", time: "11:59:00", kindFlag: 4 }] });
    render(<QiZhengPickSearch {...props} latitude={null} longitude={null} />);
    fireEvent.click(screen.getByRole("button", { name: "日食" }));
    await screen.findByText("2027-02-06");
    expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizhengelection/eclipses", { date: "2026-11-20", zone: "+08:00", kind: "solar", count: 8 });
    fireEvent.click(screen.getByRole("button", { name: "月食" }));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizhengelection/eclipses", { date: "2026-11-20", zone: "+08:00", kind: "lunar", count: 8 }));
  });

  it("无有效坐标、超范围与后端错误显示原因，不伪造结果", async () => {
    const { rerender } = render(<QiZhengPickSearch {...props} latitude="" />);
    fireEvent.click(screen.getByRole("button", { name: "方位搜索" }));
    expect(screen.getByRole("alert").textContent).toContain("经纬度");
    expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
    rerender(<QiZhengPickSearch {...props} />);
    fireEvent.change(screen.getByLabelText("未来天数"), { target: { value: "31" } });
    fireEvent.click(screen.getByRole("button", { name: "方位搜索" }));
    expect(screen.getByRole("alert").textContent).toContain("1–30");
    fireEvent.change(screen.getByLabelText("未来天数"), { target: { value: "3" } });
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: -1, Result: "azimuth search failed" });
    fireEvent.click(screen.getByRole("button", { name: "方位搜索" }));
    expect((await screen.findByRole("alert")).textContent).toContain("azimuth search failed");
    expect(screen.queryByRole("button", { name: "设为择时" })).toBeNull();
  });

  it("动盘时刻更改后忽略旧查询的迟到结果", async () => {
    let finish!: (value: unknown) => void;
    vi.mocked(invokeUniversalBackendRpc).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    const { rerender } = render(<QiZhengPickSearch {...props} />);
    fireEvent.click(screen.getByRole("button", { name: "日食" }));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(1));
    rerender(<QiZhengPickSearch {...props} transitParams={{ ...transitParams, date: "2026-11-21" }} />);
    await act(async () => finish({ ResultCode: 0, Result: [{ date: "2027-02-06", time: "11:59:00" }] }));
    expect(screen.queryByText("2027-02-06")).toBeNull();
  });
});

describe("七政古历原生入口", () => {
  beforeEach(() => setupMockRpc(true, { ResultCode: 0, Result: 3, completeQizhengAvailable: false }));

  it("调用真实本命黄经，更换星体清除旧数据", async () => {
    render(<QiZhengGuolaoAncientPanel rootValue={QZ_CHART} />);
    fireEvent.change(screen.getByLabelText("古法计算技法"), { target: { value: "palaceIndex" } });
    fireEvent.click(screen.getByText("运行算法"));
    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalled());
    expect(desktopRpc()).toEqual({ endpoint: "qizheng/guolao/compute", payload: { method: "palaceIndex", lon: 195.4 } });
    expect((await screen.findByLabelText("古法计算结果")).textContent).toBe("3");
    fireEvent.change(screen.getByLabelText("古法本命星体"), { target: { value: "Moon" } });
    await waitFor(() => expect(screen.queryByLabelText("古法计算结果")).toBeNull());
    fireEvent.click(screen.getByText("运行算法"));
    await waitFor(() => expect(desktopRpc().payload).toEqual({ method: "palaceIndex", lon: 48.6 }));
  });

  it("网页通道经 invokeUniversalBackendRpc 取古法真实结果", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    render(<QiZhengGuolaoAncientPanel rootValue={QZ_CHART} />);
    fireEvent.change(screen.getByLabelText("古法计算技法"), { target: { value: "palaceIndex" } });
    fireEvent.click(screen.getByText("运行算法"));
    await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizheng/guolao/compute", { method: "palaceIndex", lon: 195.4 }));
    expect(invokeRustBackend).not.toHaveBeenCalled();
    expect((await screen.findByLabelText("古法计算结果")).textContent).toBe("3");
  });

  it("网页返回真实错误时显式计算暂未完成，不展示假古法值", async () => {
    vi.mocked(isTauri).mockReturnValue(false);
    vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: -1, Result: { err: "guolao compute failed: missing obliquity" }, completeQizhengAvailable: false } as any);
    render(<QiZhengGuolaoAncientPanel rootValue={QZ_CHART} />);
    fireEvent.click(screen.getByText("运行算法"));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toContain("计算暂未完成"));
    expect(screen.getByRole("alert").textContent).toContain("guolao compute failed: missing obliquity");
    expect(screen.queryByLabelText("古法计算结果")).toBeNull();
  });

  it("不伪造赤道积度", () => {
    render(<QiZhengGuolaoAncientPanel rootValue={QZ_CHART} />);
    fireEvent.change(screen.getByLabelText("古法计算技法"), { target: { value: "jintuiLongitude" } });
    fireEvent.click(screen.getByText("运行算法"));
    expect(screen.getByRole("alert").textContent).toContain("赤道积度");
    expectNoRpc();
  });
});
