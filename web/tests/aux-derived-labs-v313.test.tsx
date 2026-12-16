import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { relocationAsc, relocationBirth, relocationChart, relocationLondon, relocationReference } from "./support/relocationV314";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const { invoke, save } = vi.hoisted(() => ({ invoke: vi.fn(), save: vi.fn() }));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: invoke }));
vi.mock("../src/ai/original/astro/derivedAstroSnapshot", () => ({ saveDerivedAstroSnapshot: save }));
vi.mock("../src/platform/tauriBridge", () => ({ calculateChartNative: vi.fn(), invokeUniversalBackendRpc: vi.fn(), isTauri: () => false }));
vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: ({ chartData }: any) => <div aria-label="派生盘轮盘">{chartData.result.chart.objects.find((point: any) => point.id === "Asc").lon}</div> }));
vi.mock("../src/renderers/astro/AstroInfoDeck", () => ({ AstroInfoDeck: ({ chartData, persistNatalSnapshot }: any) => <div aria-label="派生盘信息" data-chart-name={chartData.name}>{chartData.result.chart.objects.find((point: any) => point.id === "Asc").lon}/{String(persistNatalSnapshot)}</div> }));
vi.mock("../src/components/CityPickerModal", () => ({
  CityPickerModal: ({ isOpen, onConfirm, onCancel }: any) => isOpen ? (
    <div role="dialog" aria-label="地点选择">
      <button onClick={() => onConfirm({ latitude: 51.5, longitude: -0.12, zone: "+00:00", city: "伦敦" })}>选择伦敦</button>
      <button onClick={onCancel}>取消</button>
    </div>
  ) : null,
}));
import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";

const params = relocationChart.params;
const chart = relocationChart as any;
function response(lon = 20) {
  return {
    harmonic: 9,
    nodeLon: 318.45,
    positions: [{ id: "Sun", natalLon: 280, lon, sign: "Aries", signlon: lon }],
    conjunctions: [{ a: "Sun", b: "Moon", orb: 0.25 }],
    chart: { chart: { objects: [{ id: "Asc", lon, sign: "Aries", signlon: lon }, { id: "Sun", lon: 280 }], houses: [{ id: "House1", lon, sign: "Aries", signlon: lon }] }, params },
  };
}
beforeEach(() => {
  resetStudioPreferencesForTest({ auxiliary: { mode: "pro", pinned: true } });
});
afterEach(() => { cleanup(); vi.resetAllMocks(); sessionStorage.clear(); });

it("调波盘以 H9 自动计算，展示位置及同频，调波数限制 1–360 后重算", async () => {
  invoke.mockResolvedValue(response());
  render(<AuxiliaryChartBoard chart={chart} variant="harmonics" />);
  expect(await screen.findByLabelText("派生盘轮盘")).toHaveTextContent("20");
  expect(screen.getByTestId("aux-harmonic-studio")).toHaveAttribute("data-studio-mode", "pro");
  expect(invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ method: "harmonic", params: expect.objectContaining({ harmonic: 9, orb: 2 }) }));
  expect(screen.getByRole("table", { name: /调波位置/ })).toBeVisible();
  expect(screen.getByRole("table", { name: /调波合相 \/ 同频/ })).toBeVisible();
  expect(save.mock.lastCall?.[3]()).toEqual([
    "[调波盘]", "调波数：H9", "日：本命黄经 280.00° → 调波 牡羊 20.00°", "同频：日 合 月（误差 0.250）",
  ]);
  const n = screen.getByLabelText("调波数");
  fireEvent.change(n, { target: { value: "999" } }); fireEvent.blur(n);
  await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ method: "harmonic", params: expect.objectContaining({ harmonic: 360, orb: 2 }) })));
});

it("龙盘展示真实北交点与位置表并使用全局交点类型", async () => {
  invoke.mockResolvedValue(response());
  render(<AuxiliaryChartBoard chart={{ ...chart, params: { ...params, westNodeType: "true" } }} variant="draconic" />);
  expect(await screen.findByLabelText("派生盘轮盘")).toHaveTextContent("20");
  expect(screen.getByTestId("aux-draconic-studio")).toHaveAttribute("data-studio-mode", "pro");
  expect(screen.getAllByText(/318\.45°/).length).toBeGreaterThan(0);
  expect(screen.getByRole("table", { name: /龙盘位置/ })).toBeVisible();
  expect(invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ method: "draconic", params: expect.objectContaining({ westNodeType: "true", orb: 2 }) }));
});

it("重置盘默认出生地；选择地点后只更换地点，右侧宽表与完整古典盘面联动更新", async () => {
  invoke.mockImplementation(async (_endpoint, payload) => relocationReference(payload));
  render(<AuxiliaryChartBoard chart={chart} variant="relocation" />);
  expect(await screen.findByLabelText("派生盘轮盘")).toHaveTextContent(String(relocationAsc(relocationBirth)));
  expect(invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ method: "relocation", params: expect.objectContaining({ relocLat: "30n00", relocLon: "120e00", zone: "+08:00" }) }));
  // 四角对比移出左栏，展示于右侧宽表区
  expect(screen.getByRole("table", { name: "四角对比（本命 → 重置）" })).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "重置十二宫" }));
  expect(screen.getByRole("table", { name: "重置十二宫头" })).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "完整古典盘面" }));
  expect(screen.getByLabelText("派生盘信息")).toHaveTextContent(`${relocationAsc(relocationBirth)}/false`);
  expect(screen.getByLabelText("派生盘信息")).toHaveAttribute("data-chart-name", "测试命盘");
  fireEvent.click(screen.getAllByRole("button", { name: /出生地/ })[0]);
  fireEvent.click(within(screen.getByRole("dialog", { name: "地点选择" })).getByRole("button", { name: "选择伦敦" }));
  await waitFor(() => expect(screen.getByLabelText("派生盘轮盘")).toHaveTextContent(String(relocationAsc(relocationLondon))));
  expect(invoke).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({ method: "relocation", params: expect.objectContaining({ relocLat: "51n30", relocLon: "0w07", zone: "+08:00" }) }));
  expect(screen.getAllByRole("button", { name: /伦敦/ }).some((b) => b.textContent?.includes("51°30′0″N"))).toBe(true);
});

it("切换命盘后忽略前一命盘的迟到派生结果", async () => {
  let finish!: (result: any) => void;
  invoke.mockImplementation((_endpoint, payload) => payload.params.date === "1990/01/01" ? new Promise(resolve => { finish = resolve; }) : Promise.resolve(response(42)));
  const view = render(<AuxiliaryChartBoard chart={chart} variant="draconic" />);
  await waitFor(() => expect(invoke).toHaveBeenCalled());
  view.rerender(<AuxiliaryChartBoard chart={{ ...chart, params: { ...params, date: "1991-01-01" } }} variant="draconic" />);
  expect(await screen.findByLabelText("派生盘轮盘")).toHaveTextContent("42");
  await act(async () => finish(response(20)));
  expect(screen.getByLabelText("派生盘轮盘")).toHaveTextContent("42");
});

it("切换到其他辅盘再返回，保留调波数和重置地点", async () => {
  invoke.mockImplementation(async (_endpoint, payload) => ["relocation", "chartdetails"].includes(payload.method) ? relocationReference(payload) : response());
  const view = render(<AuxiliaryChartBoard chart={chart} variant="harmonics" />);
  await screen.findByLabelText("派生盘轮盘");
  fireEvent.change(screen.getByLabelText("调波数"), { target: { value: "12" } });
  await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ method: "harmonic", params: expect.objectContaining({ harmonic: 12 }) })));
  view.rerender(<AuxiliaryChartBoard chart={chart} variant="relocation" />);
  await waitFor(() => expect(screen.getAllByRole("button", { name: /出生地/ }).length).toBeGreaterThan(0));
  fireEvent.click(screen.getAllByRole("button", { name: /出生地/ })[0]);
  fireEvent.click(within(screen.getByRole("dialog", { name: "地点选择" })).getByRole("button", { name: "选择伦敦" }));
  await waitFor(() => expect(within(screen.getByTestId("aux-relocation-studio")).getByLabelText("派生盘轮盘")).toHaveTextContent(String(relocationAsc(relocationLondon))));
  view.rerender(<AuxiliaryChartBoard chart={chart} variant="harmonics" />);
  expect(await screen.findByLabelText("调波数")).toHaveValue(12);
  view.rerender(<AuxiliaryChartBoard chart={chart} variant="relocation" />);
  expect(await screen.findAllByRole("button", { name: /伦敦/ })).toBeTruthy();
  expect(within(screen.getByTestId("aux-relocation-studio")).getByLabelText("派生盘轮盘")).toHaveTextContent(String(relocationAsc(relocationLondon)));
});

it("返回缓存的调波盘时，重新发布当前盘面对应的 AI 快照", async () => {
  invoke.mockResolvedValue(response());
  const view = render(<AuxiliaryChartBoard chart={chart} variant="harmonics" />);
  await screen.findByLabelText("调波数");
  fireEvent.change(screen.getByLabelText("调波数"), { target: { value: "12" } });
  await waitFor(() => expect(save).toHaveBeenLastCalledWith("harmonic", expect.anything(), expect.objectContaining({ harmonic: 12 }), expect.any(Function), expect.anything()));
  view.rerender(<AuxiliaryChartBoard chart={chart} variant="twelve" />);
  await waitFor(() => expect(save).toHaveBeenCalledWith("dwadasamsa", expect.anything(), expect.anything(), null, expect.anything()));
  const calls = invoke.mock.calls.length;
  save.mockClear();
  view.rerender(<AuxiliaryChartBoard chart={chart} variant="harmonics" />);
  expect(await screen.findByLabelText("调波数")).toHaveValue(12);
  await waitFor(() => expect(save).toHaveBeenCalledWith("harmonic", expect.anything(), expect.objectContaining({ harmonic: 12 }), expect.any(Function), expect.anything()));
  expect(invoke).toHaveBeenCalledTimes(calls);
});
