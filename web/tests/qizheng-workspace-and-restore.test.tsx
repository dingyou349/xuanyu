import React, { useEffect } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("../src/ResultPanel", () => ({
  ResultPanel: ({ chart, onRecalculate }: any) => (
    <div>
      <div data-testid="active-chart">{chart.name}</div>
      <button onClick={() => onRecalculate({ ...chart.params, guolaoLifeMode: "yumao" })}>重算七政</button>
    </div>
  ),
}));

vi.mock("../src/renderers/qizheng/QiZhengStudio", () => ({
  QiZhengStudio: ({ chart, sidebarExtra, onChartReady }: any) => {
    const key = JSON.stringify(chart.params);
    useEffect(() => {
      onChartReady({ chart: { objects: [{ id: "Sun", lon: 12 }] } });
    }, [key, onChartReady]);
    return (
      <div>
        {sidebarExtra}
        <output data-testid="qizheng-chart">{JSON.stringify(chart)}</output>
      </div>
    );
  },
}));

vi.mock("../src/renderers/zeri/QizhengZeriPanel", () => ({
  QizhengZeriPanel: ({ initialScanOptions, onPickSearch }: any) => (
    <div>
      <output data-testid="qizheng-search-options">{JSON.stringify(initialScanOptions)}</output>
      <button
        onClick={() =>
          onPickSearch(
            { moment: "2026-11-07 23:30:00", dateStr: "2026-11-07", timeStr: "23:30:00", zone: "+00:00", latitude: -33.9, longitude: 0, pos: "搜索地点" },
            { su28Mode: 3, nodeType: "true", nodeMode: "northRahuSouthKetu", lilithType: "true" },
          )
        }
      >
        选择冻结结果
      </button>
    </div>
  ),
}));

import App from "../src/App";
import { archiveRepository } from "../src/archive/repository";
import { saveWorkbenchView } from "../src/routes/workbenchSession";
import { COMPLETE_MODULE_DIRECTORY } from "../src/components/module-form/completeModuleDirectory";
import { ZeriBoard } from "../src/renderers/zeri/ZeriBoard";
import { validateCalculation } from "../src/archive/types";

describe("七政工作台重算竞态恢复", () => {
  const params = { date: "2000-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, gender: "male" };
  const makeChart = (name: string) => ({
    kind: "qizhengkin",
    name,
    params,
    result: { qizheng: { chart: {}, planets: [], houses: [], dasha: {} } },
    coreVersion: "test",
    calculatedAt: "2026-01-01T00:00:00Z",
  } as any);

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("打开另一档案后，先前七政重算的迟到结果不能把工作台切回旧命盘", async () => {
    sessionStorage.clear();
    localStorage.clear();
    saveWorkbenchView("race-old", { chart: makeChart("旧盘"), provenance: { origin: "anonymous" } });
    const route = { page: "chart", step: "result", viewId: "race-old", menu: "guolao" };
    history.replaceState({ xuanyu: route }, "", "/#chart/result/guolao");
    vi.spyOn(archiveRepository, "getLocal").mockResolvedValue({ id: "race-saved", name: "新档案", chart: makeChart("新档案") } as any);
    let resolveCalculation!: (response: Response) => void;
    const calculation = new Promise<Response>((resolve) => {
      resolveCalculation = resolve;
    });
    const fetchMock = vi.fn((input: string) => {
      const url = String(input);
      if (url.endsWith("/modules")) return Promise.resolve(Response.json(COMPLETE_MODULE_DIRECTORY));
      if (url.endsWith("/calculate")) return calculation;
      return Promise.resolve(Response.json([]));
    });
    vi.stubGlobal("fetch", fetchMock);
    render(<App />);
    expect(await screen.findByTestId("active-chart")).toHaveTextContent("旧盘");
    fireEvent.click(screen.getByText("重算七政"));
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => String(url).endsWith("/calculate"))).toBe(true));
    act(() => {
      history.pushState({ xuanyu: { page: "chart", step: "result", localId: "race-saved" } }, "", "/#chart/local/race-saved");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(await screen.findByTestId("active-chart")).toHaveTextContent("新档案");
    await act(async () => resolveCalculation(Response.json({ result: makeChart("迟到结果").result })));
    expect(screen.getByTestId("active-chart")).toHaveTextContent("新档案");
    expect(history.state.xuanyu.localId).toBe("race-saved");
  });
});

describe("七政择日工作台", () => {
  const host = { kind: "zeri", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120, cityName: "测试地点" } };
  const cast = () => JSON.parse(screen.getByTestId("qizheng-chart").textContent!);

  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-11-07T02:00:00Z"));
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("用当前时刻起盘，采用找局时恢复冻结的时地与盘法", async () => {
    render(<ZeriBoard chart={host} initialTab="qizhengzeri" externalTabs />);
    await screen.findByTestId("qizheng-chart");
    expect(cast().params).toMatchObject({ date: "2026-11-07", time: "10:00:00", latitude: 30, longitude: 120, doubingSu28: 2 });
    fireEvent.click(screen.getByRole("button", { name: "七政择日…" }));
    const dialog = await screen.findByRole("dialog", { name: "七政择日·择时工作台" });
    expect(JSON.parse(within(dialog).getByTestId("qizheng-search-options").textContent!)).toEqual({
      su28Mode: 2,
      nodeType: "mean",
      nodeMode: "northKetuSouthRahu",
      lilithType: "mean",
    });
    fireEvent.click(within(dialog).getByRole("button", { name: "选择冻结结果" }));
    expect(cast().params).toMatchObject({
      date: "2026-11-07",
      time: "23:30:00",
      zone: "+00:00",
      latitude: -33.9,
      longitude: 0,
      cityName: "搜索地点",
      doubingSu28: 3,
      guolaoNodeType: "true",
      guolaoNodeMode: "north_rahu",
      guolaoLilithType: "true",
    });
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
    expect(saved.params).toMatchObject({
      time: "23:30:00",
      zone: "+00:00",
      doubingSu28: 3,
      guolaoNodeType: "true",
      guolaoNodeMode: "north_rahu",
      guolaoLilithType: "true",
    });
    expect(saved.result).toMatchObject({ chart: { objects: [{ id: "Sun", lon: 12 }] } });
    expect(metadata).toMatchObject({ recordType: "case", settings: { schema: "zeri-qizheng-v1", module: "qizhengzeri" } });
    expect(() => validateCalculation(saved)).not.toThrow();
    view.unmount();
    render(<ZeriBoard chart={{ ...saved, recordType: "case", settings: metadata?.settings }} initialTab="qizhengzeri" externalTabs />);
    await screen.findByTestId("qizheng-chart");
    expect(cast().params).toMatchObject({ time: "23:30:00", zone: "+00:00", doubingSu28: 3, guolaoNodeType: "true", guolaoNodeMode: "north_rahu" });
  });
});
