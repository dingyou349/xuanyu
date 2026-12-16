import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";
import { relocationAsc, relocationBirth, relocationChart, relocationLondon, relocationReference } from "./support/relocationV314";
import { resetStudioPreferencesForTest } from "../src/hooks/useStudioPreferences";

const { invoke, uiState } = vi.hoisted(() => ({ invoke: vi.fn(), uiState: { divisional: false } }));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative: invoke }));
vi.mock("../src/ai/original/astro/derivedAstroSnapshot", () => ({ saveDerivedAstroSnapshot: vi.fn() }));
vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: ({ chartData }: any) => <div aria-label="派生盘轮盘">{chartData.result.chart.objects.find((p: any) => p.id === "Asc").lon}</div> }));
vi.mock("../src/renderers/relative/ReferenceSingleWheel", () => ({ ReferenceSingleWheel: ({ chartData, placeholder }: any) => chartData ? <div aria-label="分盘轮盘">{chartData.result.chart.objects[0].lon}</div> : placeholder }));
vi.mock("../src/renderers/astro/AstroInfoDeck", () => ({ AstroInfoDeck: ({ chartData }: any) => uiState.divisional ? <div aria-label="分盘信息">{chartData.result.chart.objects[0].lon}</div> : <div aria-label="派生盘信息">{chartData.result.chart.objects.find((p: any) => p.id === "Asc").lon}</div> }));
vi.mock("../src/platform/tauriBridge", () => ({ isTauri: () => false, invokeUniversalBackendRpc: vi.fn(async () => ({ ResultCode: 0, Result: relocationLondon.classical })) }));
vi.mock("../src/components/CityPickerModal", () => ({ CityPickerModal: ({ isOpen, onConfirm, onCancel }: any) => isOpen ? <div role="dialog" aria-label="地点选择"><button onClick={() => onConfirm(uiState.divisional ? { latitude: 51.5, longitude: -0.12, city: "伦敦", zone: "+00:00" } : { latitude: 51.5, longitude: -0.12, city: "伦敦" })}>选择伦敦</button><button onClick={onCancel}>取消</button></div> : null }));

import { AuxiliaryDerivedLabs } from "../src/renderers/auxiliary/AuxiliaryDerivedLabs";
import { AuxiliaryDerivedChartPanel } from "../src/renderers/auxiliary/AuxiliaryDerivedChartPanel";

const stubMobile = () => vi.stubGlobal("matchMedia", (q: string) => ({ media: q, matches: q === "(max-width: 767px)" || q === "(max-width: 1023px)", addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); invoke.mockReset(); localStorage.removeItem("horosa.draconic.settings.v1"); });

describe("aux-derived-mobile-workbench", () => {
  const params = relocationChart.params, chart = relocationChart;
  const result = (lon = 20) => ({
    harmonic: 9, nodeLon: 318.45,
    positions: [{ id: "Sun", natalLon: 280, lon, sign: "Aries", signlon: lon }],
    conjunctions: [{ a: "Sun", b: "Moon", orb: 0.25 }],
    chart: { params, chart: { objects: [{ id: "Asc", lon, sign: "Aries", signlon: lon }, { id: "Sun", lon: 280 }], houses: [{ id: "House1", lon, sign: "Aries", signlon: lon }] } },
  });

  beforeEach(() => {
    uiState.divisional = false; resetStudioPreferencesForTest(); localStorage.removeItem("horosa.draconic.settings.v1"); stubMobile();
    invoke.mockImplementation(async (_ep, payload) => ["relocation", "chartdetails"].includes(payload.method) ? relocationReference(payload) : result());
  });

  it("调波盘以轮盘为首屏，参数抽屉重算与双模式判读共用结果", async () => {
    const view = render(<AuxiliaryDerivedLabs method="harmonic" chart={chart} chartParams={params} sourceChart={chart} />);
    expect(await screen.findByLabelText("派生盘轮盘")).toHaveTextContent("20");
    expect(screen.getByTestId("aux-harmonic-plain-deck")).toBeVisible();
    expect(screen.queryByRole("dialog", { name: "调波盘参数" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /盘面参数/ }));
    let settings = await screen.findByRole("dialog", { name: "调波盘参数" });
    fireEvent.change(within(settings).getByLabelText("调波数"), { target: { value: "12" } });
    fireEvent.click(within(settings).getByRole("button", { name: "计算调波盘" }));
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ method: "harmonic", params: expect.objectContaining({ harmonic: 12 }) })));
    fireEvent.click(within(settings).getByRole("button", { name: /关闭/ }));
    fireEvent.click(screen.getByRole("radio", { name: /专业/ }));
    expect(screen.getByRole("table", { name: /调波合相 \/ 同频/ })).toBeVisible();
    expect(screen.getByTestId("aux-harmonic-pro-deck")).toHaveTextContent("280.00°");
    view.rerender(<AuxiliaryDerivedLabs method="harmonic" chart={chart} chartParams={params} sourceChart={chart} active={false} />);
    view.rerender(<AuxiliaryDerivedLabs method="harmonic" chart={chart} chartParams={params} sourceChart={chart} active />);
    fireEvent.click(screen.getByRole("button", { name: /盘面参数/ }));
    settings = await screen.findByRole("dialog", { name: "调波盘参数" });
    expect(within(settings).getByLabelText("调波数")).toHaveValue(12);
  });

  it("手机盘面只标示已完成计算的调波数", async () => {
    render(<AuxiliaryDerivedLabs method="harmonic" chart={chart} chartParams={params} sourceChart={chart} />);
    expect(await screen.findByLabelText("当前调波结果")).toHaveTextContent("H9");
    fireEvent.click(screen.getByRole("button", { name: /盘面参数/ }));
    const settings = await screen.findByRole("dialog", { name: "调波盘参数" });
    let finish!: (value: ReturnType<typeof result>) => void;
    invoke.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    fireEvent.change(within(settings).getByLabelText("调波数"), { target: { value: "12" } });
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ harmonic: 12 }) })));
    expect(screen.queryByLabelText("当前调波结果")).not.toBeInTheDocument();
    expect(within(settings).getByText("正在计算 H12")).toBeVisible();
    await act(async () => finish({ ...result(21), harmonic: 12 }));
    fireEvent.click(within(settings).getByRole("button", { name: /关闭/ }));
    expect(await screen.findByLabelText("当前调波结果")).toHaveTextContent("H12");
  });

  it("手机快捷调波数切换使用真实计算，并忽略较早的回包", async () => {
    render(<AuxiliaryDerivedLabs method="harmonic" chart={chart} chartParams={params} sourceChart={chart} />);
    expect(await screen.findByLabelText("当前调波结果")).toHaveTextContent("H9");
    const shortcuts = screen.getByRole("radiogroup", { name: "快捷调波数" });
    expect(within(shortcuts).getByRole("radio", { name: "H9" })).toBeChecked();
    let finishSeven!: (v: ReturnType<typeof result>) => void, finishTwelve!: (v: ReturnType<typeof result>) => void;
    invoke.mockImplementationOnce(() => new Promise(r => { finishSeven = r; })).mockImplementationOnce(() => new Promise(r => { finishTwelve = r; }));
    fireEvent.click(within(shortcuts).getByRole("radio", { name: "H7" }));
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ harmonic: 7 }) })));
    fireEvent.click(within(shortcuts).getByRole("radio", { name: "H12" }));
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ params: expect.objectContaining({ harmonic: 12 }) })));
    expect(screen.getByRole("status")).toHaveTextContent("正在计算调波盘 H12");
    expect(screen.queryByLabelText("当前调波结果")).not.toBeInTheDocument();
    await act(async () => finishTwelve({ ...result(21), harmonic: 12 }));
    expect(await screen.findByLabelText("当前调波结果")).toHaveTextContent("H12");
    await act(async () => finishSeven({ ...result(19), harmonic: 7 }));
    expect(screen.getByLabelText("当前调波结果")).toHaveTextContent("H12");
    expect(within(shortcuts).getByRole("radio", { name: "H12" })).toBeChecked();
  });

  it("龙盘宫位口径在抽屉中改变后用于真实请求", async () => {
    render(<AuxiliaryDerivedLabs method="draconic" chart={chart} chartParams={params} sourceChart={chart} />);
    await screen.findByLabelText("派生盘轮盘");
    fireEvent.click(screen.getByRole("button", { name: /盘面参数/ }));
    const settings = await screen.findByRole("dialog", { name: "龙盘参数" });
    chooseSelectValue("宫位口径", "shift");
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ method: "draconic", params: expect.objectContaining({ draconicHouses: "shift" }) })));
    fireEvent.click(within(settings).getByRole("button", { name: /关闭/ }));
    fireEvent.click(screen.getByRole("radio", { name: /专业/ }));
    expect(screen.getByTestId("aux-draconic-pro-deck")).toHaveTextContent("龙盘合相 / 同频");
  });

  it("重置盘地点选择和双模式判读均围绕同一张重算盘", async () => {
    render(<AuxiliaryDerivedLabs method="relocation" chart={chart} chartParams={params} sourceChart={chart} />);
    expect(await screen.findByLabelText("派生盘轮盘")).toHaveTextContent(String(relocationAsc(relocationBirth)));
    fireEvent.click(screen.getByRole("button", { name: /重置地点/ }));
    const settings = await screen.findByRole("dialog", { name: "重置盘参数" });
    fireEvent.click(within(settings).getByRole("button", { name: /出生地/ }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "地点选择" })).getByRole("button", { name: "选择伦敦" }));
    await waitFor(() => expect(screen.getByLabelText("派生盘轮盘")).toHaveTextContent(String(relocationAsc(relocationLondon))));
    fireEvent.click(screen.getByRole("radio", { name: /专业/ }));
    expect(screen.getByRole("table", { name: "四角对比（本命 → 重置）" })).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "完整古典盘面" }));
    expect(screen.getByLabelText("派生盘信息")).toHaveTextContent(String(relocationAsc(relocationLondon)));
  });
});

describe("aux-divisional-mobile-workbench", () => {
  const params = { date: "1990-01-01", time: "12:00:00", zone: "+08:00", lat: 39.9, lon: 116.4, hsys: 1, zodiacal: 0 };
  const chart = { kind: "astrology", name: "测试命盘", params, result: { chart: { objects: [{ id: "Sun", lon: 280, sign: "Capricorn", signlon: 10 }], houses: [{ id: "House1", lon: 15 }] } } };

  beforeEach(() => {
    uiState.divisional = true; resetStudioPreferencesForTest(); stubMobile();
    invoke.mockImplementation(async (_ep, payload) => ({ chart: { params: payload.params, chart: { objects: [{ id: "Sun", lon: payload.params.lon === -0.12 ? 35 : 20, sign: "Taurus", signlon: payload.params.lon === -0.12 ? 5 : 20, house: 1 }], houses: [{ id: "House1", lon: 15 }] } } }));
  });

  it.each([["chart13", "十三分盘"], ["chart12", "十二分盘"]] as const)("%s 手机盘面、设置抽屉与双模式判读保持联动", async (method, title) => {
    const view = render(<AuxiliaryDerivedChartPanel method={method} chart={chart} chartParams={params} sourceChart={chart} />);
    expect(await screen.findByLabelText("分盘轮盘")).toHaveTextContent("20");
    expect(screen.getByTestId(`aux-${method}-plain-deck`)).toBeVisible();
    expect(screen.queryByRole("dialog", { name: `${title}参数` })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /分盘参数/ }));
    const settings = await screen.findByRole("dialog", { name: `${title}参数` });
    fireEvent.click(within(settings).getByRole("button", { name: "选择地点" }));
    fireEvent.click(within(screen.getByRole("dialog", { name: "地点选择" })).getByRole("button", { name: "选择伦敦" }));
    await waitFor(() => expect(invoke).toHaveBeenLastCalledWith("astro_predictive_native", expect.objectContaining({ method, params: expect.objectContaining({ lon: -0.12, lat: 51.5 }) })));
    expect(await screen.findByLabelText("分盘轮盘")).toHaveTextContent("35");
    expect(settings).toHaveTextContent("伦敦");
    fireEvent.click(within(settings).getByRole("button", { name: /关闭/ }));
    fireEvent.click(screen.getByRole("radio", { name: /专业/ }));
    expect(screen.getByTestId(`aux-${method}-pro-deck`)).toBeVisible();
    fireEvent.click(screen.getByRole("tab", { name: "完整古典 8 页" }));
    expect(screen.getByLabelText("分盘信息")).toHaveTextContent("35");
    view.rerender(<AuxiliaryDerivedChartPanel method={method} chart={chart} chartParams={params} sourceChart={chart} active={false} />);
    view.rerender(<AuxiliaryDerivedChartPanel method={method} chart={chart} chartParams={params} sourceChart={chart} active />);
    fireEvent.click(screen.getByRole("button", { name: /分盘参数/ }));
    expect(await screen.findByRole("dialog", { name: `${title}参数` })).toHaveTextContent("伦敦");
  });
});
