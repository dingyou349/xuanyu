import { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ZeriBoard } from "../src/renderers/zeri/ZeriBoard";
import { archiveRepository } from "../src/archive/repository";
import { validateCalculation } from "../src/archive/types";

vi.mock("../src/renderers/qizheng/QiZhengStudio", () => ({
  QiZhengStudio: ({ chart, sidebarExtra, onChartReady }: any) => {
    const key = JSON.stringify(chart.params);
    useEffect(() => { onChartReady({ chart: { objects: [{ id: "Sun", lon: 12 }] } }); }, [key, onChartReady]);
    return <div>{sidebarExtra}<output data-testid="qizheng-chart">{JSON.stringify(chart)}</output></div>;
  },
}));
vi.mock("../src/renderers/zeri/QizhengZeriPanel", () => ({
  QizhengZeriPanel: ({ initialScanOptions, onPickSearch }: any) => <div>
    <output data-testid="qizheng-search-options">{JSON.stringify(initialScanOptions)}</output>
    <button onClick={() => onPickSearch({ moment: "2026-11-07 23:30:00", dateStr: "2026-11-07", timeStr: "23:30:00", zone: "+00:00", latitude: -33.9, longitude: 0, pos: "搜索地点" },
      { su28Mode: 3, nodeType: "true", lilithType: "true" })}>选择冻结结果</button>
  </div>,
}));

const host = { kind: "zeri", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, cityName: "测试地点" } };
const cast = () => JSON.parse(screen.getByTestId("qizheng-chart").textContent!);
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-07T02:00:00Z")); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe("七政择日工作台", () => {
  it("用当前时刻起盘，采用找局时恢复冻结的时地与盘法", async () => {
    render(<ZeriBoard chart={host} initialTab="qizhengzeri" externalTabs />);
    await screen.findByTestId("qizheng-chart");
    expect(cast().params).toMatchObject({ date: "2026-11-07", time: "10:00:00", latitude: 30, longitude: 120, doubingSu28: 2 });
    fireEvent.click(screen.getByRole("button", { name: "七政择日…" }));
    const dialog = await screen.findByRole("dialog", { name: "七政择日·择时工作台" });
    expect(JSON.parse(within(dialog).getByTestId("qizheng-search-options").textContent!)).toEqual({ su28Mode: 2, nodeType: "mean", lilithType: "mean" });
    fireEvent.click(within(dialog).getByRole("button", { name: "选择冻结结果" }));
    expect(cast().params).toMatchObject({ date: "2026-11-07", time: "23:30:00", zone: "+00:00", latitude: -33.9, longitude: 0,
      cityName: "搜索地点", doubingSu28: 3, guolaoNodeType: "true", guolaoLilithType: "true" });
  });

  it("保存和重开事盘时保留实算结果与参数", async () => {
    const save = vi.spyOn(archiveRepository, "saveLocal").mockResolvedValue({} as any);
    const view = render(<ZeriBoard chart={host} initialTab="qizhengzeri" externalTabs />);
    fireEvent.click(await screen.findByRole("button", { name: "七政择日…" }));
    fireEvent.click(within(await screen.findByRole("dialog", { name: "七政择日·择时工作台" })).getByRole("button", { name: "选择冻结结果" }));
    fireEvent.click(screen.getByRole("button", { name: "存为事盘" }));
    const dialog = await screen.findByRole("dialog", { name: "存为事盘" });
    fireEvent.click(within(dialog).getByRole("button", { name: "保存事盘" }));
    await waitFor(() => expect(save).toHaveBeenCalledOnce());
    const [saved, metadata] = save.mock.calls[0];
    expect(saved.params).toMatchObject({ time: "23:30:00", zone: "+00:00", doubingSu28: 3, guolaoNodeType: "true", guolaoLilithType: "true" });
    expect(saved.result).toMatchObject({ chart: { objects: [{ id: "Sun", lon: 12 }] } });
    expect(metadata).toMatchObject({ recordType: "case", settings: { schema: "zeri-qizheng-v1", module: "qizhengzeri" } });
    expect(() => validateCalculation(saved)).not.toThrow();
    view.unmount();
    render(<ZeriBoard chart={{ ...saved, recordType: "case", settings: metadata?.settings }} initialTab="qizhengzeri" externalTabs />);
    await screen.findByTestId("qizheng-chart");
    expect(cast().params).toMatchObject({ time: "23:30:00", zone: "+00:00", doubingSu28: 3, guolaoNodeType: "true" });
  });
});
