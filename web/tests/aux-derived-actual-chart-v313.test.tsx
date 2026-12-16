import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const { invoke, save } = vi.hoisted(() => ({ invoke: vi.fn(), save: vi.fn() }));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: invoke }));
vi.mock("../src/ai/original/astro/derivedAstroSnapshot", () => ({ saveDerivedAstroSnapshot: save }));
vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative: vi.fn(), invokeUniversalBackendRpc: vi.fn(), isTauri: () => false,
}));
vi.mock("../src/renderers/astro/AstroWheel", () => ({
  AstroWheel: ({ chartData }: any) => <div aria-label="派生轮盘">{chartData.result.chart.objects[0].lon}</div>,
}));
vi.mock("../src/renderers/astro/AstroInfoDeck", () => ({
  AstroInfoDeck: ({ chartData, persistNatalSnapshot }: any) =>
    <div aria-label="派生信息">{chartData.result.chart.objects[0].lon}/{String(persistNatalSnapshot)}</div>,
}));

import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const params = { date: "1987-03-15", time: "12:00:00", zone: "+08:00", lat: "39n54", lon: "116e24", hsys: 3, zodiacal: 0 };
const chart = { kind: "astrology", params, result: { chart: { objects: [{ id: "Sun", lon: 354 }], houses: [] } } } as any;
const result = (lon: number) => ({ chart: { chart: { objects: [{ id: "Sun", lon }], houses: [{ id: "House1", lon: 0 }] }, params } });
beforeEach(() => { resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } }); });
afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("辅盘十三分与十二分", () => {
  it("分别自动调用两种派生计算，并以结果绘制轮盘和信息，不覆盖本命快照", async () => {
    invoke.mockImplementation(async (_endpoint, payload) => result(payload.method === "chart13" ? 41 : 83));
    const view = render(<AuxiliaryChartBoard chart={chart} variant="thirteen" />);
    expect((await screen.findByLabelText("派生轮盘")).textContent).toBe("41");
    fireEvent.click(screen.getByRole("tab", { name: "完整古典 8 页" }));
    expect(screen.getByLabelText("派生信息").textContent).toBe("41/false");
    expect(invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({
      method: "chart13", params: expect.objectContaining({ date: "1987/03/15", lat: "39n54", lon: "116e24", strongRecption: 0 }),
    }));
    expect(save).toHaveBeenCalledWith("hellenastro", expect.anything(), expect.anything(), null, expect.anything());
    view.rerender(<AuxiliaryChartBoard chart={chart} variant="twelve" />);
    await waitFor(() => expect(within(screen.getByRole("region", { name: "十二分星盘" })).getByLabelText("派生轮盘").textContent).toBe("83"));
    expect(invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ method: "chart12" }));
    expect(save).toHaveBeenCalledWith("dwadasamsa", expect.anything(), expect.anything(), null, expect.anything());
  });

  it("继承明确指定的接纳口径，缺省时使用参考界面的弱接纳", async () => {
    invoke.mockImplementation(async () => result(41));
    const explicit = { ...chart, params: { ...params, options: { strongRecption: 1 } } };
    const view = render(<AuxiliaryChartBoard chart={explicit} variant="thirteen" />);
    await screen.findByLabelText("派生轮盘");
    expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({
      method: "chart13", params: expect.objectContaining({ strongRecption: 1 }),
    }));
    view.rerender(<AuxiliaryChartBoard chart={chart} variant="twelve" />);
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({
      method: "chart12", params: expect.objectContaining({ strongRecption: 0 }),
    })));
  });

  it("切换盘型后忽略旧请求，并在失败时不显示旧盘或本命盘", async () => {
    let finishFirst!: (value: unknown) => void;
    invoke.mockImplementation((_endpoint, payload) => payload.method === "chart13"
      ? new Promise(resolve => { finishFirst = resolve; })
      : Promise.reject(new Error("计算失败")));
    const view = render(<AuxiliaryChartBoard chart={chart} variant="thirteen" />);
    await waitFor(() => expect(invoke).toHaveBeenCalled());
    view.rerender(<AuxiliaryChartBoard chart={chart} variant="twelve" />);
    expect((await screen.findByRole("alert")).textContent).toContain("计算失败");
    await act(async () => { finishFirst(result(41)); });
    expect(screen.queryByLabelText("派生轮盘")).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });
});


it("返回缓存的十三分盘时，重新发布当前结果的 AI 快照", async () => {
  invoke.mockImplementation(async (_endpoint, payload) => result(payload.method === "chart13" ? 41 : 83));
  const view = render(<AuxiliaryChartBoard chart={chart} variant="thirteen" />);
  expect(await screen.findByLabelText("派生轮盘")).toHaveTextContent("41");
  view.rerender(<AuxiliaryChartBoard chart={chart} variant="twelve" />);
  await waitFor(() => expect(within(screen.getByRole("region", { name: "十二分星盘" })).getByLabelText("派生轮盘")).toHaveTextContent("83"));
  const calls = invoke.mock.calls.length;
  save.mockClear(); // 模拟其他页面覆盖或使同一技法的快照失效
  view.rerender(<AuxiliaryChartBoard chart={chart} variant="thirteen" />);
  await waitFor(() => expect(within(screen.getByRole("region", { name: "十三分形星盘" })).getByLabelText("派生轮盘")).toHaveTextContent("41"));
  await waitFor(() => expect(save).toHaveBeenCalledWith("hellenastro", result(41).chart, expect.anything(), null, expect.anything()));
  expect(invoke).toHaveBeenCalledTimes(calls);
});
