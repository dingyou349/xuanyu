import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { setZeriScanMoment } from "./helpers/zeriTime";
import { ZeriBoard } from "../src/renderers/zeri/ZeriBoard";
import { archiveRepository } from "../src/archive/repository";

const api = vi.hoisted(() => ({ calculate: vi.fn() }));
vi.mock("../src/platform/election/electionNative", async (load) => ({
  ...(await load<typeof import("../src/platform/election/electionNative")>()),
  calculateTianxingSelectedChart: api.calculate,
}));
vi.mock("../src/renderers/relative/ReferenceSingleWheel", () => ({
  ReferenceSingleWheel: ({ chartData, placeholder }: any) => <div aria-label="天星星盘">{chartData?.result?.marker || placeholder}</div>,
}));
vi.mock("../src/renderers/astro/AstroInfoDeck", () => ({
  AstroInfoDeck: ({ chartData }: any) => <div aria-label="天星信息">{chartData.result.marker}</div>,
}));
vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({ onConfirm }: any) => <button type="button" onClick={() => onConfirm({ latitude: -33.9, longitude: 151.2, zone: "+10:00", fullName: "悉尼", city: "悉尼" })}>选定悉尼</button>,
}));

const host = { params: { date: "1980-02-03", time: "04:05:00", zone: "+08:00", latitude: 31.25, longitude: 121.5, cityName: "上海" } };
const result = (marker: string) => ({ marker, chart: { objects: [{ id: "Sun", longitude: 123 }], houses: [{ longitude: 0 }] }, params: {} });
const pending = () => {
  let resolve!: (value: any) => void;
  const promise = new Promise<any>(done => { resolve = done; });
  return { promise, resolve };
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-11-07T02:00:00Z"));
  api.calculate.mockReset();
});
afterEach(() => { vi.useRealTimers(); delete (globalThis as any).__HOROSA_ZERI_SCAN_FETCH__; });

describe("天星择日工作台", () => {
  it("以地点的当前时间独立起盘，搜索在弹窗中打开，分册导航交给外壳", async () => {
    api.calculate.mockResolvedValue(result("当前盘"));
    render(<ZeriBoard chart={host} dateStr={host.params.date} timeStr={host.params.time} zone="+08:00" initialTab="tianxing" externalTabs />);
    await waitFor(() => expect(api.calculate).toHaveBeenCalledWith("2026-11-07", "10:00:00", expect.objectContaining({ zone: "+08:00", lat: "31.25", lon: "121.5", hsys: 0, zodiacal: 0 })));
    expect(await screen.findByLabelText("天星星盘")).toHaveTextContent("当前盘");
    expect(screen.getByLabelText("天星信息")).toHaveTextContent("当前盘");
    expect(screen.queryByRole("button", { name: "天星择日" })).toBeNull();
    expect(screen.queryByRole("button", { name: "找局起始" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "征象搜索" }));
    const dialog = await screen.findByRole("dialog", { name: /征象搜索/ });
    expect(within(dialog).getByRole("button", { name: "找局起始" })).toHaveTextContent("2026-11-07");
    setZeriScanMoment("起始", { date: "2026-11-09" });
    fireEvent.click(within(dialog).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "征象搜索" }));
    expect(within(await screen.findByRole("dialog", { name: /征象搜索/ })).getByRole("button", { name: "找局起始" })).toHaveTextContent("2026-11-09");
  });

  it("搜索地点和盘面随请求冻结，点击命中时刻以同一地点与盘面起盘", async () => {
    api.calculate.mockResolvedValue(result("新盘"));
    const fetchScan = vi.fn().mockResolvedValue({ intervals: [{ start: "2026-11-07 12:00:00", end: "2026-11-07 13:00:00", durationMin: 60 }], stats: {} });
    (globalThis as any).__HOROSA_ZERI_SCAN_FETCH__ = fetchScan;
    render(<ZeriBoard chart={host} zone="+08:00" initialTab="tianxing" externalTabs />);
    fireEvent.click(screen.getByRole("button", { name: "征象搜索" }));
    const dialog = await screen.findByRole("dialog", { name: /征象搜索/ });
    fireEvent.click(within(dialog).getByRole("button", { name: "选择搜索地点" }));
    fireEvent.click(screen.getByRole("button", { name: "选定悉尼" }));
    setZeriScanMoment("结束", { date: "2026-11-07" });
    fireEvent.click(within(dialog).getByRole("button", { name: "找局" }));
    const hit = await within(dialog).findByRole("button", { name: "2026-11-07 12:00:00" });
    expect(fetchScan).toHaveBeenCalledWith("fetchElectionScan", expect.objectContaining({ zone: "+10:00", gpsLat: -33.9, gpsLon: 151.2, hsys: 0, zodiacal: 0 }), expect.anything());
    fireEvent.click(hit);
    await waitFor(() => expect(api.calculate).toHaveBeenLastCalledWith("2026-11-07", "12:00:00", expect.objectContaining({ zone: "+10:00", lat: "-33.9", lon: "151.2", hsys: 0, zodiacal: 0 })));
    expect(screen.queryByRole("dialog", { name: /征象搜索/ })).toBeNull();
  });

  it("快速改时后忽略旧请求，星盘和信息栏始终显示同一结果", async () => {
    const first = pending(), second = pending();
    api.calculate.mockReturnValueOnce(first.promise).mockReturnValueOnce(second.promise);
    render(<ZeriBoard chart={host} zone="+08:00" initialTab="tianxing" externalTabs />);
    await waitFor(() => expect(api.calculate).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole("button", { name: "时间向后" }));
    await waitFor(() => expect(api.calculate).toHaveBeenCalledTimes(2));
    expect(api.calculate.mock.calls[1][1]).toBe("10:04:00");
    second.resolve(result("新盘"));
    expect(await screen.findByLabelText("天星信息")).toHaveTextContent("新盘");
    first.resolve(result("旧盘"));
    await waitFor(() => expect(screen.getByLabelText("天星星盘")).toHaveTextContent("新盘"));
    expect(screen.getByLabelText("天星信息")).not.toHaveTextContent("旧盘");
  });

  it("事件盘重新打开时恢复选中的盘、搜索范围和命中区间", async () => {
    api.calculate.mockResolvedValue(result("保存盘"));
    const save = vi.spyOn(archiveRepository, "saveLocal").mockResolvedValue({} as any);
    const first = render(<ZeriBoard chart={host} zone="+08:00" initialTab="tianxing" externalTabs />);
    await screen.findByLabelText("天星信息");
    const interval = { start: "2026-11-09 12:00:00", end: "2026-11-09 13:00:00", durationMin: 60 };
    const explanation = { kind: "leaf", type: "aspect", actual: "真实判读行", pass: true };
    const fetchScan = vi.fn(async (method: string) => method === "fetchElectionExplain" ? { tree: explanation } : { intervals: [interval], stats: {} });
    (globalThis as any).__HOROSA_ZERI_SCAN_FETCH__ = fetchScan;
    fireEvent.click(screen.getByRole("button", { name: "征象搜索" }));
    const search = await screen.findByRole("dialog", { name: /征象搜索/ });
    setZeriScanMoment("起始", { date: "2026-11-09" });
    setZeriScanMoment("结束", { date: "2026-11-09" });
    fireEvent.click(within(search).getByRole("button", { name: "找局" }));
    await within(search).findByRole("button", { name: interval.start });
    fireEvent.click(within(search).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "存为事件盘" }));
    const dialog = await screen.findByRole("dialog", { name: "存为事件盘" });
    fireEvent.change(within(dialog).getByLabelText("事件名称"), { target: { value: "示例事件" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "保存事件盘" }));
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1));
    const [savedChart, metadata] = save.mock.calls[0];
    expect(savedChart).toMatchObject({ kind: "zeri", params: { date: "2026-11-07", time: "10:00:00", latitude: 31.25, longitude: 121.5 }, result: { marker: "保存盘" } });
    expect(metadata).toMatchObject({ recordType: "case", settings: { schema: "zeri-tianxing-v1", module: "tianxing",
      search: { version: 1, cfg: { startDate: "2026-11-09", endDate: "2026-11-09" }, results: [interval],
        explanations: [{ tree: explanation }] },
    } });
    first.unmount();
    api.calculate.mockClear();
    render(<ZeriBoard chart={{ ...savedChart, recordType: "case", settings: metadata?.settings }} initialTab="tianxing" externalTabs />);
    expect(await screen.findByLabelText("天星信息")).toHaveTextContent("保存盘");
    expect(api.calculate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "征象搜索" }));
    const reopened = await screen.findByRole("dialog", { name: /征象搜索/ });
    expect(await within(reopened).findByRole("button", { name: interval.start })).toBeVisible();
    fireEvent.click(within(reopened).getByRole("button", { name: "详情 ▼" }));
    expect(within(reopened).getByText(/真实判读行/)).toBeVisible();
    expect(fetchScan.mock.calls.map(call => call[0])).toEqual(["fetchElectionScan", "fetchElectionExplain"]);
    save.mockRestore();
  });
});
