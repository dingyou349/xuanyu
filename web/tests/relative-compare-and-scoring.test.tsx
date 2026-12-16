import { chooseSelectOption } from "./helpers/select";
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const api = vi.hoisted(() => ({ pc: vi.fn(), rpc: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async importOriginal => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  pcOperation: api.pc,
  invokeUniversalBackendRpc: api.rpc,
  isTauri: () => false,
}));
vi.mock("../src/renderers/astro/AstroWheel", () => ({ AstroWheel: () => <div aria-label="组合盘轮盘" /> }));
vi.mock("../src/renderers/astro/AstroInfoDeck", () => ({ AstroInfoDeck: () => null }));

import { SynastryBoard } from "../src/renderers/relative/SynastryBoard";
import { writeStudioPinnedSidebar, writeStudioViewMode } from "../src/hooks/useStudioPreferences";
import { RelativeComparePanel } from "../src/renderers/relative/RelativeComparePanel";
import { partnersFromChartParams } from "../src/platform/relative/relativeMobile";

describe("比较盘口径与工作台联动", () => {
  const body = (lon: number) => ({
    chart: {
      objects: [{ id: "Sun", lon }, { id: "Moon", lon: lon + 20 }],
      houses: [{ id: "House1", lon: 30 }],
    },
  });
  const raw = (lon: number) => ({
    inner: body(lon), outer: body(60),
    inToOutAsp: [{ id: "Sun", objects: [] }], outToInAsp: [{ id: "Sun", objects: [] }],
    inToOutAnti: [], outToInAnti: [], inToOutCAnti: [], outToInCAnti: [], inToOutMidpoint: {}, outToInMidpoint: {},
  });
  const chart = {
    kind: "synastry",
    params: {
      date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26, longitude: 119,
      hsys: 1, zodiacal: 0, westNodeType: "true", termsVariant: 1,
      options: { secondDate: "1987-03-15", secondTime: "12:00:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119 },
    },
    result: { inner: body(40), outer: body(60) },
  } as any;

  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.clearAllMocks();
    writeStudioViewMode("relative", "pro");
    writeStudioPinnedSidebar("relative", true);
    api.pc.mockResolvedValue({ response: { ResultCode: 0, Result: body(40) } });
    api.rpc.mockImplementation(async (_endpoint, req) => ({
      ResultCode: 0,
      Result: req.method === "relative_compare" ? raw(42) : { score: 71, aspects: [], highlights: [], challenges: [] },
    }));
  });
  afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); });

  it("比较盘取原版比较数据并沿用侧栏口径，关系量化仍走独立评分", async () => {
    const view = render(<SynastryBoard chart={chart} variant="composite" />);
    await screen.findByLabelText("组合盘轮盘");
    chooseSelectOption("合盘宫制", "Placidus");
    chooseSelectOption("合盘黄道", "恒星黄道 · fagan bradley");
    view.rerender(<SynastryBoard chart={chart} variant="synastry" />);
    await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({
      method: "relative_compare",
      params: expect.objectContaining({
        hsys: 3, zodiacal: 1, siderealAyanamsa: "fagan_bradley", westNodeType: "true", termsVariant: 1,
        inner: expect.objectContaining({ date: "1990/01/01" }), outer: expect.objectContaining({ date: "1987/03/15" }),
      }),
    })));
    expect(await screen.findByRole("img", { name: /比较盘/ })).toBeInTheDocument();
    view.rerender(<SynastryBoard chart={chart} variant="scoring" />);
    await waitFor(() => expect(api.rpc).toHaveBeenCalledWith("astro_predictive_native", expect.objectContaining({
      method: "relative_score_auto", params: expect.objectContaining({ hsys: 3, zodiacal: 1 }),
    })));
    expect(await screen.findByText("71")).toBeVisible();
  });

  it("选项改变时不展示过时的比较盘或迟到结果", async () => {
    let finish!: (value: unknown) => void;
    api.rpc.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce({ ResultCode: 0, Result: raw(80) });
    const view = render(<RelativeComparePanel chart={chart} referenceLayout />);
    await waitFor(() => expect(api.rpc).toHaveBeenCalledTimes(1));
    view.rerender(<RelativeComparePanel chart={{ ...chart, params: { ...chart.params, zodiacal: 1, siderealAyanamsa: "fagan_bradley" } }} referenceLayout />);
    const wheel = await screen.findByRole("img", { name: /比较盘/ });
    expect(wheel.querySelector('[data-body="Sun"][data-longitude="80.000000"]')).toBeTruthy();
    await act(async () => finish({ ResultCode: 0, Result: raw(20) }));
    expect(wheel.querySelector('[data-body="Sun"][data-longitude="80.000000"]')).toBeTruthy();
    expect(wheel.querySelector('[data-body="Sun"][data-longitude="20.000000"]')).toBeNull();
  });

  it("独立纪元与带负号的出生日期都保留公元前年份", () => {
    const pair = partnersFromChartParams({
      ...chart.params, date: "0044-03-15", ad: -1,
      options: { ...chart.params.options, secondDate: "0030-01-05", secondAd: -1 },
    });
    expect(pair?.a.date).toBe("-0044-03-15");
    expect(pair?.b.date).toBe("-0030-01-05");
  });
});

describe("关系量化评分工作台", () => {
  const chart = {
    params: {
      date: "1990-01-01", time: "12:00", zone: "+08:00", latitude: 26, longitude: 119,
      options: { secondDate: "1987-03-15", secondTime: "12:00", secondZone: "+08:00", secondLatitude: 26, secondLongitude: 119 },
    },
    result: { inner: { chart: { objects: [{ id: "Sun", lon: 1 }] } }, outer: { chart: { objects: [{ id: "Sun", lon: 2 }] } } },
  } as any;
  const scored = (score: number) => ({
    ResultCode: 0,
    Result: { score, highlights: [{ a: "Mars", b: "Saturn", aspect: 120, orb: 0.1579, impact: 3.921 }], challenges: [], aspects: [] },
  });

  beforeEach(() => {
    localStorage.clear();
    api.rpc.mockReset();
    api.pc.mockReset();
    writeStudioViewMode("relative", "pro");
  });
  afterEach(() => { cleanup(); vi.resetAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); });

  it("关系量化呈现参考端的分数与权重表，重新计算使用新结果", async () => {
    api.rpc.mockResolvedValueOnce(scored(82.5)).mockResolvedValueOnce(scored(83));
    render(<SynastryBoard chart={chart} variant="scoring" />);
    expect(await screen.findByText("82.5")).toBeVisible();
    expect(screen.getByText("0.158")).toBeVisible();
    expect(screen.getByText("3.92")).toBeVisible();
    expect(screen.getByRole("region", { name: "关系量化" }).querySelectorAll(".relative-score-card")).toHaveLength(4);
    expect(screen.getByRole("table", { name: "顺畅连接权重明细" }).querySelector('[title="火"]')).toBeInTheDocument();
    expect(screen.queryByText(/双盘交叉相位|六维量化模型/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "重新计算" }));
    await waitFor(() => expect(screen.getByText("83")).toBeVisible());
    expect(api.rpc).toHaveBeenCalledTimes(2);
  });

  it("切换第二人时不展示先前分数或迟到的旧结果", async () => {
    let finish!: (value: any) => void;
    api.rpc.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockRejectedValueOnce(new Error("计算失败"));
    const view = render(<SynastryBoard chart={chart} variant="scoring" />);
    await waitFor(() => expect(api.rpc).toHaveBeenCalledTimes(1));
    view.rerender(<SynastryBoard chart={{ ...chart, params: { ...chart.params, options: { ...chart.params.options, secondDate: "1988-03-15" } } }} variant="scoring" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("计算失败");
    await act(async () => finish(scored(82.5)));
    expect(screen.queryByText("82.5")).toBeNull();
  });

  it("手机优先显示分数，权重表由判读抽屉打开并使用同一份结果", async () => {
    vi.stubGlobal("matchMedia", (query: string) => ({
      media: query, matches: query === "(max-width: 767px)", addEventListener: vi.fn(), removeEventListener: vi.fn(),
    }));
    api.rpc.mockResolvedValueOnce(scored(82.5));
    render(<SynastryBoard chart={chart} variant="scoring" />);
    expect(await screen.findByText("82.5")).toBeVisible();
    expect(screen.queryByRole("table", { name: "顺畅连接权重明细" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "关系量化判读" }));
    const details = screen.getByRole("dialog", { name: "关系量化判读" });
    expect(within(details).getByRole("table", { name: "顺畅连接权重明细" })).toHaveTextContent("3.92");
    fireEvent.click(within(details).getByRole("button", { name: "关闭" }));
    expect(screen.getByText("82.5")).toBeVisible();
    expect(api.rpc).toHaveBeenCalledTimes(1);
  });
});
