import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ZeriBoard } from "../src/renderers/zeri/ZeriBoard";
import { archiveRepository } from "../src/archive/repository";
import { validateCalculation } from "../src/archive/types";
import { buildQimenScanSeeds, computeQimenScanPan } from "../src/platform/zeri/qimenScanEngine.js";

vi.mock("../src/renderers/QiMenNinePalaceBoard", () => ({
  QiMenNinePalaceBoard: ({ chart, sidebarExtra, onSave }: any) => <div>
    <output data-testid="qimen-chart">{JSON.stringify(chart)}</output>{sidebarExtra}<button onClick={onSave}>保存</button>
  </div>,
}));
vi.mock("../src/platform/qimen/qimenWorkspace", () => ({
  calculateQimenZeriSelectedChart: vi.fn().mockRejectedValue(Error("offline")),
}));
const search = {
  version: 1, cfg: { startDate: "2026-11-07", endDate: "2026-11-07", startTime: "08:00", endTime: "09:00" },
  geo: null, options: null, tree: { kind: "group", children: [] }, results: null, truncated: false,
};
vi.mock("../src/renderers/zeri/QimenZeriPanel", () => ({
  QimenZeriPanel: ({ onPickSearch, initialScanOptions, initialSavedSearch, onSavedSearchChange }: any) => <div>
    <output data-testid="saved-search">{JSON.stringify(initialSavedSearch)}</output>
    <button onClick={() => onSavedSearchChange({ search })}>更新搜索范围</button>
    <output data-testid="search-options">{JSON.stringify(initialScanOptions)}</output>
    <button onClick={() => onPickSearch({ moment: "2026-11-07 00:35:00", dateStr: "2026-11-07", timeStr: "00:35:00", zone: "+00:00", latitude: -33.9, longitude: 0, pos: "搜索地点" },
      { paiPanType: 3, qijuMethod: "chaibu", school: "转盘", timeAlg: 0, after23NewDay: 0, lateZiHourUseNextDay: 0 })}>选择冻结结果</button>
  </div>,
}));
vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({ onConfirm }: any) => <button onClick={() => onConfirm({ latitude: 31.2, longitude: 121.5, zone: "+08:00", fullName: "上海", city: "上海" })}>选定地点</button>,
}));
const host = { kind: "zeri", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, cityName: "测试地点" } };
const chart = () => JSON.parse(screen.getByTestId("qimen-chart").textContent!);
afterEach(() => vi.restoreAllMocks());

describe("奇门择日工作台", () => {
  it("打开搜索后以冻结的时间、地点与盘法更新同一张主盘", async () => {
    render(<ZeriBoard chart={host} initialTab="qimenzeri" externalTabs />);
    await screen.findByTestId("qimen-chart");
    expect(chart().params).toMatchObject({ date: "1990-01-01", time: "12:00:00", latitude: 30, longitude: 120 });
    fireEvent.click(screen.getByRole("button", { name: "奇门择日…" }));
    const dialog = await screen.findByRole("dialog", { name: "奇门择日·找局工作台" });
    expect(JSON.parse(within(dialog).getByTestId("search-options").textContent!)).toMatchObject({ paiPanType: 3, timeAlg: 0 });
    fireEvent.click(within(dialog).getByRole("button", { name: "选择冻结结果" }));
    const view = chart();
    expect(view.params).toMatchObject({ date: "2026-11-07", time: "00:35:00", zone: "+00:00", latitude: -33.9, longitude: 0,
      options: { qijuMethod: "chaibu", timeAlg: 0, after23NewDay: 0, lateZiHourUseNextDay: 0 } });
    const opts = view.params.options;
    const expected = computeQimenScanPan({ zone: "+00:00", lat: -33.9, lon: 0, gpsLat: -33.9, gpsLon: 0, ad: 1, gender: 1 },
      opts, buildQimenScanSeeds(2026, 2026, "+00:00"), "2026-11-07", "00:35:00");
    expect(view.result.pan.ganzhi).toEqual(expected.ganzhi);
    expect(view.result.pan.juText).toEqual(expected.juText);
    expect(view.result.pan.cells).toEqual(expected.cells);
    expect(screen.queryByRole("dialog", { name: "奇门择日·找局工作台" })).toBeNull();
  });

  it("保存并重开事件盘时恢复盘面与选项", async () => {
    const save = vi.spyOn(archiveRepository, "saveLocal").mockResolvedValue({} as any);
    const first = render(<ZeriBoard chart={host} initialTab="qimenzeri" externalTabs />);
    await screen.findByTestId("qimen-chart");
    const original = chart();
    fireEvent.click(screen.getByRole("button", { name: "奇门择日…" }));
    const workbench = await screen.findByRole("dialog", { name: "奇门择日·找局工作台" });
    fireEvent.click(within(workbench).getByRole("button", { name: "更新搜索范围" }));
    fireEvent.click(within(workbench).getByRole("button", { name: "关闭" }));
    fireEvent.click(screen.getByRole("button", { name: "保存" }));
    const dialog = await screen.findByRole("dialog", { name: "存为事件盘" });
    fireEvent.change(within(dialog).getByLabelText("事件名称"), { target: { value: "奇门事件" } });
    fireEvent.click(within(dialog).getByRole("button", { name: "保存事件盘" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const notice = await screen.findByText("事件盘已保存到本地档案。");
    expect(notice.closest(".xy-toast-stack")?.parentElement).toBe(document.body);
    expect(first.container.contains(notice)).toBe(false);
    const [saved, metadata] = save.mock.calls[0];
    expect(saved).toMatchObject({ kind: "zeri", name: "奇门事件", params: original.params, result: original.result });
    expect(metadata).toMatchObject({ recordType: "case", settings: { schema: "zeri-qimen-v1", module: "qimenzeri", search } });
    expect(() => validateCalculation(saved)).not.toThrow();
    first.unmount();
    render(<ZeriBoard chart={{ ...saved, recordType: "case", settings: metadata?.settings }} initialTab="qimenzeri" externalTabs />);
    await screen.findByTestId("qimen-chart");
    expect(chart().result).toEqual(original.result);
    fireEvent.click(screen.getByRole("button", { name: "奇门择日…" }));
    const reopened = await screen.findByRole("dialog", { name: "奇门择日·找局工作台" });
    expect(JSON.parse(within(reopened).getByTestId("saved-search").textContent!)).toEqual(search);
  });

  it("缺少真实坐标时不使用示例地点，选择地点后可起盘", async () => {
    render(<ZeriBoard chart={{ kind: "zeri", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00" } }} initialTab="qimenzeri" externalTabs />);
    expect(await screen.findByRole("alert")).toHaveTextContent("地点");
    expect(screen.queryByTestId("qimen-chart")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "选择地点" }));
    fireEvent.click(screen.getByRole("button", { name: "选定地点" }));
    await waitFor(() => expect(chart().params).toMatchObject({ latitude: 31.2, longitude: 121.5, zone: "+08:00" }));
  });
});
