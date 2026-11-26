import React from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: invoke }));
vi.mock("../src/ai/original/astro/derivedAstroSnapshot", () => ({ saveDerivedAstroSnapshot: vi.fn() }));
vi.mock("../src/renderers/relative/ReferenceSingleWheel", () => ({ ReferenceSingleWheel: ({ chartData, placeholder }: any) => chartData ? <div aria-label="分盘轮盘">{chartData.result.chart.objects[0].lon}</div> : placeholder }));
vi.mock("../src/renderers/AstroInfoDeck", () => ({ AstroInfoDeck: ({ chartData }: any) => <div aria-label="分盘信息">{chartData.result.chart.objects[0].lon}</div> }));
vi.mock("../src/components/CityPickerModal", () => ({ CityPickerModal: ({ onConfirm, onCancel }: any) => <div role="dialog" aria-label="地点选择">
  <button onClick={() => onConfirm({ latitude: 51.5, longitude: -0.12, city: "伦敦", zone: "+00:00" })}>选择伦敦</button><button onClick={onCancel}>取消</button></div> }));
import { AuxiliaryDerivedChartPanel } from "../src/renderers/auxiliary/AuxiliaryDerivedChartPanel";

const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4, hsys: 1, zodiacal: 0 };
const chart = { kind: "astrology", name: "测试命盘", params, result: { chart: { objects: [{ id: "Sun", lon: 280 }], houses: [{ id: "House1", lon: 15 }] } } };
beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
  invoke.mockImplementation(async (_endpoint, payload) => ({ chart: { params: payload.params,
    chart: { objects: [{ id: "Sun", lon: payload.params.lon === -0.12 ? 35 : 20 }], houses: [{ id: "House1", lon: 15 }] } } }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); vi.resetAllMocks(); });

it.each([["chart13", "十三分盘"], ["chart12", "十二分盘"]] as const)("%s 手机盘面、设置与判读保持联动", async (method, title) => {
  const view = render(<AuxiliaryDerivedChartPanel method={method} chart={chart} chartParams={params} sourceChart={chart} />);
  expect(await screen.findByLabelText("分盘轮盘")).toHaveTextContent("20");
  expect(screen.getByLabelText("命盘设置")).not.toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: `${title}参数` }));
  const settings = await screen.findByRole("dialog", { name: `${title}参数` });
  fireEvent.click(within(settings).getByRole("button", { name: "选择地点" }));
  fireEvent.click(within(screen.getByRole("dialog", { name: "地点选择" })).getByRole("button", { name: "选择伦敦" }));
  await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ method, params: expect.objectContaining({ lon: -0.12, lat: 51.5 }) })));
  expect(await screen.findByLabelText("分盘轮盘")).toHaveTextContent("35");
  expect(settings).toHaveTextContent("伦敦");
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: `${title}判读` }));
  const details = await screen.findByRole("dialog", { name: `${title}判读` });
  expect(within(details).getByLabelText("分盘信息")).toHaveTextContent("35");
  fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
  view.rerender(<AuxiliaryDerivedChartPanel method={method} chart={chart} chartParams={params} sourceChart={chart} active={false} />);
  expect(screen.queryByRole("button", { name: `${title}参数` })).not.toBeInTheDocument();
  view.rerender(<AuxiliaryDerivedChartPanel method={method} chart={chart} chartParams={params} sourceChart={chart} active />);
  fireEvent.click(screen.getByRole("button", { name: `${title}参数` }));
  expect(await screen.findByRole("dialog", { name: `${title}参数` })).toHaveTextContent("伦敦");
});
