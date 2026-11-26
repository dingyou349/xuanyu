import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ZeriBoard } from "../src/renderers/zeri/ZeriBoard";
import { archiveRepository } from "../src/archive/repository";
import { computeZiweiScanPan } from "../src/platform/zeri/ziweiZeriScanEngine.js";

vi.mock("../src/components/result/ZiWeiStudio", () => ({
  ZiWeiStudio: ({ chart, sidebarExtra, onSchoolOptionsChange, onRecalculate }: any) => <div>
    <output data-testid="ziwei-board">{JSON.stringify(chart)}</output>{sidebarExtra}
    <button onClick={() => onSchoolOptionsChange({ lateZi: "zi_zheng" })}>更换日界</button>
    <button onClick={() => onRecalculate({ ...chart.params, time: "13:00:00" })}>变更主盘时间</button>
  </div>,
}));
vi.mock("../src/renderers/zeri/ZiweiZeriPanel", () => ({
  ZiweiZeriPanel: ({ initialScanOptions, onPickSearch }: any) => <div>
    <output data-testid="ziwei-search-options">{JSON.stringify(initialScanOptions)}</output>
    <button onClick={() => onPickSearch({ moment: "2026-11-07 23:30:00", dateStr: "2026-11-07", timeStr: "23:30:00", zone: "+00:00", latitude: -33.9, longitude: 0, pos: "搜索地点" },
      { timeAlg: 0, gender: 0, lateZi: "zi_chu", yearBoundary: "lunar_1_1" })}>选择冻结结果</button>
  </div>,
}));
vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({ onConfirm }: any) => <button onClick={() => onConfirm({ latitude: 31.2, longitude: 121.5, zone: "+08:00", fullName: "上海", city: "上海" })}>选定地点</button>,
}));

const host = { kind: "zeri", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, cityName: "测试地点" } };
const board = () => JSON.parse(screen.getByTestId("ziwei-board").textContent!);
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-07T02:00:00Z")); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("紫微择日工作台", () => {
  it("以当地当前时刻独立起盘，并以冻结的时间地点和选项回盘", async () => {
    render(<ZeriBoard chart={host} initialTab="ziweizeri" externalTabs />);
    await screen.findByTestId("ziwei-board");
    expect(board().params).toMatchObject({ date: "2026-11-07", time: "10:00:00", latitude: 30, longitude: 120 });
    expect(board().result.chart.houses).toHaveLength(12);
    expect(board().result.chart).toMatchObject({ gender: "male", yearPolar: "positive", zone: "+08:00", lon: 120, lat: 30, timeAlg: 1 });
    expect(Object.values(board().result.chart.fourPillars).every(value => typeof value === "string" && value.length === 2)).toBe(true);
    fireEvent.click(screen.getByRole("button", { name: "更换日界" }));
    fireEvent.click(screen.getByRole("button", { name: "紫微择日…" }));
    const dialog = await screen.findByRole("dialog", { name: "紫微择日·择时工作台" });
    expect(JSON.parse(within(dialog).getByTestId("ziwei-search-options").textContent!)).toMatchObject({ lateZi: "zi_zheng", gender: 1 });
    fireEvent.click(within(dialog).getByRole("button", { name: "选择冻结结果" }));
    const view = board();
    expect(view.params).toMatchObject({ date: "2026-11-07", time: "23:30:00", zone: "+00:00", latitude: -33.9, longitude: 0,
      gender: "female", options: { timeAlg: 0, lateZi: "zi_chu", yearBoundary: "lunar_1_1" } });
    expect(view.result.chart).toMatchObject({ gender: "female", zone: "+00:00", lon: 0, lat: -33.9, timeAlg: 0 });
    const scan = computeZiweiScanPan({ zone: "+00:00", lat: -33.9, lon: 0 }, { ...view.params.options, gender: 0 }, "2026-11-07", "23:30:00");
    expect(view.result.chart.lifeHouseIndex).toBe(scan.lifeHouseIndex);
    expect(view.result.chart.wuxingJuText).toBe(scan.wuxingJuText);
    expect(view.result.chart.houses.map((h: any) => [h.ganzi, h.starsMain.map((s: any) => s.name)])).toEqual(scan.houses.map((h: any) => [h.ganzi, h.starsMain.map((s: any) => s.name)]));
    expect(screen.queryByRole("dialog", { name: "紫微择日·择时工作台" })).toBeNull();
  });

  it("事件盘保存并恢复所选时刻及排盘口径", async () => {
    const save = vi.spyOn(archiveRepository, "saveLocal").mockResolvedValue({} as any);
    const view = render(<ZeriBoard chart={host} initialTab="ziweizeri" externalTabs />);
    fireEvent.click(await screen.findByRole("button", { name: "更换日界" }));
    fireEvent.click(screen.getByRole("button", { name: "变更主盘时间" }));
    fireEvent.click(screen.getByRole("button", { name: "存为事盘" }));
    const dialog = await screen.findByRole("dialog", { name: "存为事盘" });
    fireEvent.change(within(dialog).getByLabelText("事件名称"), { target: { value: "紫微事件" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "保存事盘" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const [saved, metadata] = save.mock.calls[0];
    expect(saved.params).toMatchObject({ date: "2026-11-07", time: "13:00:00", options: { lateZi: "zi_zheng" } });
    expect(metadata).toMatchObject({ recordType: "case", settings: { schema: "zeri-ziwei-v1", module: "ziweizeri" } });
    view.unmount();
    render(<ZeriBoard chart={{ ...saved, recordType: "case", settings: metadata?.settings }} initialTab="ziweizeri" externalTabs />);
    await screen.findByTestId("ziwei-board");
    expect(board().params).toMatchObject(saved.params);
    expect(board().result.chart.houses).toEqual((saved.result as any).chart.houses);
  });
});
