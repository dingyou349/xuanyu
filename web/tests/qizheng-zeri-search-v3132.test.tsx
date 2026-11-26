import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { gunzipSync } from "node:zlib";
import { setZeriScanMoment } from "./helpers/zeriTime";
import { QizhengZeriPanel } from "../src/renderers/zeri/QizhengZeriPanel";
import { jdOfLocal, zoneOffsetMinutes } from "../src/renderers/zeri/qizhengZeriTime";
import { invokeUniversalBackendRpc } from "../src/platform/tauriBridge";
import { chooseSelectOption } from "./helpers/select";

vi.mock("../src/platform/tauriBridge", async importOriginal => ({ ...await importOriginal<typeof import("../src/platform/tauriBridge")>(), invokeUniversalBackendRpc: vi.fn() }));
const props = { compact: true, chart: { params: { latitude: -33.9, longitude: 0, cityName: "搜索地点" } }, dateStr: "2026-11-07", timeStr: "10:00:00", zone: "+05:30", initialScanOptions: { su28Mode: 3, nodeType: "true", lilithType: "true" } };
beforeEach(() => { vi.mocked(invokeUniversalBackendRpc).mockReset(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

it("以独立时间、地点和盘法找局，判读和采用结果沿用冻结口径", async () => {
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (endpoint) => endpoint === "qizhengelectionscan/scan"
    ? { ResultCode: 0, Result: { intervals: [{ start: "2026-11-07 12:00", end: "2026-11-07 13:00", pick: "2026-11-07 12:01" }], truncated: false, stats: { evalPoints: 10, suMode: 3 } } } as any
    : { ResultCode: 0, Result: { tree: { kind: "leaf", type: "body_in_gong", actual: "午", pass: true } } } as any);
  const pick = vi.fn();
  render(<QizhengZeriPanel {...props} onPickSearch={pick} />);
  setZeriScanMoment("起始", { date: "2026-11-06" });
  setZeriScanMoment("起始", { time: "06:15" });
  setZeriScanMoment("结束", { time: "20:30" });
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledOnce());
  const [endpoint, body, options] = vi.mocked(invokeUniversalBackendRpc).mock.calls[0];
  expect(endpoint).toBe("qizhengelectionscan/scan");
  expect(body).toEqual({ startDate: "2026-11-06", startTime: "06:15:00", endDate: "2026-11-07", endTime: "20:30:59", zone: "+05:30", gpsLat: -33.9, gpsLon: 0, su28Mode: 3, nodeType: "true", lilithType: "true", conditions: { type: "body_in_gong", params: { body: "月", values: ["午"] } } });
  expect(options?.signal).toBeInstanceOf(AbortSignal);
  await screen.findByRole("button", { name: "2026-11-07 12:00" });
  fireEvent.click(screen.getByRole("tab", { name: "扫描设置" }));
  fireEvent.change(screen.getByLabelText("找局经度"), { target: { value: "42" } });
  setZeriScanMoment("结束", { date: "2026-11-08", time: "03:00" });
  chooseSelectOption("七政宿度制", "宿制·回归今宿");
  fireEvent.click(screen.getByRole("tab", { name: "找局结果(1)" }));
  expect(screen.getByText(/上一次找局/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "详情 ▼" }));
  await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(2));
  expect(vi.mocked(invokeUniversalBackendRpc).mock.calls[1]).toEqual(["qizhengelectionscan/explain", { startDate: "2026-11-06", startTime: "06:15:00", endDate: "2026-11-07", endTime: "20:30:59", zone: "+05:30", gpsLat: -33.9, gpsLon: 0, su28Mode: 3, nodeType: "true", lilithType: "true", conditions: { type: "body_in_gong", params: { body: "月", values: ["午"] } }, t: "2026-11-07 12:01" }]);
  expect(await screen.findByText(/实际 午/)).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "采用" }));
  expect(pick).toHaveBeenCalledWith(expect.objectContaining({ dateStr: "2026-11-07", timeStr: "12:01:00", zone: "+05:30", latitude: -33.9, longitude: 0, pos: "搜索地点" }), { su28Mode: 3, nodeType: "true", lilithType: "true" });
});

it("连续找局的详情分别使用各自冻结时窗，旧判读迟到不覆盖新结果", async () => {
  let scans = 0, explains = 0;
  let finishOldExplain!: (value: any) => void;
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async endpoint => {
    if (endpoint === "qizhengelectionscan/scan") {
      scans += 1;
      return { ResultCode: 0, Result: { intervals: [{ start: "2026-11-07 12:00", end: "2026-11-07 13:00", pick: scans === 1 ? "2026-11-07 12:01" : "2026-11-07 12:02" }], truncated: false, stats: { evalPoints: 10, suMode: 3 } } };
    }
    explains += 1;
    if (explains === 1) return new Promise(resolve => { finishOldExplain = resolve; });
    return { ResultCode: 0, Result: { tree: { kind: "leaf", type: "body_in_gong", actual: "新结果", pass: true } } };
  });
  render(<QizhengZeriPanel {...props} onPickSearch={vi.fn()} />);
  setZeriScanMoment("结束", { date: "2026-11-08", time: "23:59" });
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  await screen.findByRole("button", { name: "2026-11-07 12:00" });
  fireEvent.click(screen.getByRole("button", { name: "详情 ▼" }));
  await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(2));
  expect(vi.mocked(invokeUniversalBackendRpc).mock.calls[1]).toMatchObject(["qizhengelectionscan/explain", { endDate: "2026-11-08", endTime: "23:59:59", t: "2026-11-07 12:01" }]);
  fireEvent.click(screen.getByRole("tab", { name: "扫描设置" }));
  setZeriScanMoment("结束", { date: "2026-11-09", time: "10:00" });
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  await screen.findByRole("button", { name: "2026-11-07 12:00" });
  fireEvent.click(screen.getByRole("button", { name: "详情 ▼" }));
  expect(await screen.findByText(/实际 新结果/)).toBeTruthy();
  expect(vi.mocked(invokeUniversalBackendRpc).mock.calls[3]).toMatchObject(["qizhengelectionscan/explain", { endDate: "2026-11-09", endTime: "10:00:59", t: "2026-11-07 12:02" }]);
  await act(async () => finishOldExplain({ ResultCode: 0, Result: { tree: { kind: "leaf", type: "body_in_gong", actual: "旧结果", pass: true } } }));
  expect(screen.queryByText(/实际 旧结果/)).toBeNull();
  expect(screen.getByText(/实际 新结果/)).toBeTruthy();
});

it("禁止超过 93 天的扫描且不调用后端", async () => {
  render(<QizhengZeriPanel {...props} onPickSearch={vi.fn()} />);
  setZeriScanMoment("结束", { date: "2027-03-01" });
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("93 天");
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
});

it("所选起止分钟相同时，扫描完整的这一分钟", async () => {
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { intervals: [], truncated: false, stats: { evalPoints: 2, suMode: 3 } } } as any);
  render(<QizhengZeriPanel {...props} onPickSearch={vi.fn()} />);
  setZeriScanMoment("结束", { date: "2026-11-07", time: "00:00" });
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  await screen.findByText("时间范围内无满足条件的时辰。");
  expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizhengelectionscan/scan", expect.objectContaining({ startDate: "2026-11-07", startTime: "00:00:00", endDate: "2026-11-07", endTime: "00:00:59" }), { signal: expect.any(AbortSignal) });
});

it("按分钟末而非分钟初检查 93 天上限", async () => {
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { intervals: [], truncated: false, stats: { evalPoints: 2, suMode: 3 } } } as any);
  render(<QizhengZeriPanel {...props} onPickSearch={vi.fn()} />);
  setZeriScanMoment("结束", { date: "2027-02-08", time: "00:00" });
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("93 天");
  expect(invokeUniversalBackendRpc).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("tab", { name: "扫描设置" }));
  setZeriScanMoment("结束", { date: "2027-02-07", time: "23:59" });
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  await screen.findByText("时间范围内无满足条件的时辰。");
  expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizhengelectionscan/scan", expect.objectContaining({ endDate: "2027-02-07", endTime: "23:59:59" }), { signal: expect.any(AbortSignal) });
});

it("未返回候选时段时显示错误，不把不完整响应当作空结果", async () => {
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { intervals: [[1, 2]] } } as any);
  render(<QizhengZeriPanel {...props} onPickSearch={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("未返回有效时段");
  expect(screen.queryByRole("button", { name: "采用" })).toBeNull();
});

it("后端返回有效空列表时显示未命中", async () => {
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { intervals: [], truncated: false, stats: { evalPoints: 5, suMode: 3 } } } as any);
  render(<QizhengZeriPanel {...props} onPickSearch={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  expect(await screen.findByText("时间范围内无满足条件的时辰。")).toBeTruthy();
  expect(screen.queryByRole("alert")).toBeNull();
});

it("后端拒绝条件时显示真实错误而不显示候选", async () => {
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: -1, Result: { err: "invalid_conditions", detail: "条件计算失败" } } as any);
  render(<QizhengZeriPanel {...props} onPickSearch={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("条件计算失败");
  expect(screen.queryByRole("button", { name: "采用" })).toBeNull();
});

it("取消后丢弃迟到的完整扫描结果", async () => {
  let finish!: (value: any) => void;
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(() => new Promise(resolve => { finish = resolve; }));
  const pick = vi.fn();
  render(<QizhengZeriPanel {...props} onPickSearch={pick} />);
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  fireEvent.click(await screen.findByRole("button", { name: "取消扫描" }));
  await act(async () => finish({ ResultCode: 0, Result: { intervals: [{ start: "2026-11-07 12:00", end: "2026-11-07 13:00", pick: "2026-11-07 12:01" }], truncated: false, stats: { evalPoints: 10, suMode: 3 } } }));
  await waitFor(() => expect(screen.queryByRole("button", { name: "取消扫描" })).toBeNull());
  expect(screen.queryByRole("button", { name: "采用" })).toBeNull();
  expect(screen.queryByRole("alert")).toBeNull();
  expect(pick).not.toHaveBeenCalled();
});

it("拒绝落在候选时段之外的采用时刻", async () => {
  vi.mocked(invokeUniversalBackendRpc).mockResolvedValue({ ResultCode: 0, Result: { intervals: [{ start: "2026-11-07 12:00", end: "2026-11-07 13:00", pick: "2026-11-07 13:01" }], truncated: false, stats: { evalPoints: 10, suMode: 3 } } } as any);
  render(<QizhengZeriPanel {...props} onPickSearch={vi.fn()} />);
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("未返回有效时段");
  expect(screen.queryByRole("button", { name: "采用" })).toBeNull();
});

// 独立 Python HTTP 原始录制；详情样本是 09:00，扫描样本的 pick 是 08:01，
// 因此分别验证，不把两次参考调用描述成同一次端到端执行。
function recordedCase(id: string) {
  const path = resolve(process.cwd(), "../rust/horosa-contract/test-data/technique-http-python-scans-final.json.gz");
  const recording = JSON.parse(gunzipSync(readFileSync(path)).toString("utf8"));
  const row = recording.cases.find((entry: { id: string }) => entry.id === id);
  if (!row || row.httpStatus !== 200) throw new Error(`录制样本不可用：${id}`);
  return { request: JSON.parse(row.requestText), response: JSON.parse(row.decodedText) };
}

function prepareDayNightSearch(longitude = 116.46) {
  const referenceProps = { ...props, chart: { params: { latitude: 39.9, longitude, cityName: "北京" } }, dateStr: "2026-10-12", zone: "+08:00", initialScanOptions: { su28Mode: 2, nodeType: "mean", lilithType: "mean" } };
  const pick = vi.fn();
  render(<QizhengZeriPanel {...referenceProps} onPickSearch={pick} />);
  chooseSelectOption("征象类型", "昼占/夜占");
  fireEvent.click(screen.getByRole("button", { name: "+ 添加条件" }));
  fireEvent.click(screen.getAllByRole("button", { name: "删除" })[0]);
  setZeriScanMoment("起始", { time: "08:00" });
  setZeriScanMoment("结束", { date: "2026-10-12", time: "12:15" });
  return pick;
}

it("匹配星阙现场昼占扫描与选中时刻的请求，显示其实抓的扫描时段", async () => {
  // 星阙安装版 18832889…：IAB 网络实抓的本次输入及完整 scan 回包；
  // 与旧录制的 116.4 / 12:15:00 不是同一请求。详情回包仅作界面连线替身。
  const observedRequest = { startDate: "2026-10-12", startTime: "08:00:00", endDate: "2026-10-12", endTime: "12:15:59", zone: "+08:00", gpsLat: 39.9, gpsLon: 116.46, nodeType: "mean", lilithType: "mean", su28Mode: 2, conditions: { type: "day_night", params: { value: "day" } } };
  const observedScan = { ResultCode: 0, Result: { intervals: [{ start: "2026-10-12 08:00", end: "2026-10-12 12:15", pick: "2026-10-12 08:01" }], truncated: false, stats: { evalPoints: 5, suMode: 2 } } };
  const syntheticExplain = { ResultCode: 0, Result: { tree: { kind: "leaf", type: "day_night", pass: true, actual: "" } } };
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async endpoint => endpoint === "qizhengelectionscan/scan" ? observedScan : syntheticExplain);
  const pick = prepareDayNightSearch();
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  await screen.findByRole("button", { name: "2026-10-12 08:00" });
  expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizhengelectionscan/scan", observedRequest, { signal: expect.any(AbortSignal) });
  expect(screen.getByRole("button", { name: "2026-10-12 12:15" })).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "详情 ▼" }));
  await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledWith("qizhengelectionscan/explain", { ...observedRequest, t: "2026-10-12 08:01" }));
  fireEvent.click(screen.getByRole("button", { name: "采用" }));
  expect(pick).toHaveBeenCalledWith(expect.objectContaining({ dateStr: "2026-10-12", timeStr: "08:01:00", zone: "+08:00", latitude: 39.9, longitude: 116.46 }), { su28Mode: 2, nodeType: "mean", lilithType: "mean" });
});

it("以 09:00 的独立参考录制验证判读树和冻结参数", async () => {
  const scan = recordedCase("qizhengelectionscan-scan/day_night-mode-2");
  const explanation = recordedCase("qizhengelectionscan-explain/day_night-mode-2");
  // 构造界面候选对齐独立录制的 09:00 判读；扫描 pick 不是该录制的结果。
  // 录制中 endTime 是 12:15:00；参考源码的 explain 不读取扫描区间字段。
  const syntheticScan = { ...scan.response, Result: { ...scan.response.Result, intervals: [{ ...scan.response.Result.intervals[0], pick: "2026-10-12 09:00" }] } };
  vi.mocked(invokeUniversalBackendRpc).mockImplementation(async (endpoint) => endpoint === "qizhengelectionscan/scan" ? syntheticScan : explanation.response);
  expect(explanation.request.endTime).toBe("12:15:00");
  expect(explanation.request.t).toBe("2026-10-12 09:00");
  prepareDayNightSearch(116.4);
  fireEvent.click(screen.getByRole("button", { name: "找局" }));
  await screen.findByRole("button", { name: "2026-10-12 08:00" });
  fireEvent.click(screen.getByRole("button", { name: "详情 ▼" }));
  await waitFor(() => expect(invokeUniversalBackendRpc).toHaveBeenCalledTimes(2));
  expect(vi.mocked(invokeUniversalBackendRpc).mock.calls[1]).toEqual(["qizhengelectionscan/explain", { ...explanation.request, endTime: "12:15:59" }]);
  expect(await screen.findByText(/昼占\/夜占.*✓/)).toBeTruthy();
});

it("换算时保留秒数，并拒绝无效的日期和时区", () => {
  expect(jdOfLocal("2026-11-07", "12:01:30", 330)).toBeCloseTo(Date.UTC(2026, 10, 7, 6, 31, 30) / 86400000 + 2440587.5, 9);
  expect(jdOfLocal("2026-02-30", "12:00", 0)).toBeNull();
  expect(jdOfLocal("2026-11-07", "12:00:60", 0)).toBeNull();
  expect(zoneOffsetMinutes("+14:01")).toBeNull();
  expect(zoneOffsetMinutes("")).toBeNull();
});
