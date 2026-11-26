import React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";

const { calculateChartNative, invokeAstroPredictiveNative } = vi.hoisted(() => ({
  calculateChartNative: vi.fn(), invokeAstroPredictiveNative: vi.fn(),
}));
vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: () => null }));
vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative, invokeUniversalBackendRpc: vi.fn(), isTauri: () => false,
}));
vi.mock("../src/direction/astroPredictiveNativeRpc", () => ({ invokeAstroPredictiveNative }));
import { AuxiliaryChartBoard } from "../src/renderers/AuxiliaryChartBoard";

afterEach(() => { cleanup(); localStorage.clear(); vi.resetAllMocks(); });

const chart = {
  kind: "germany",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
  result: { chart: { objects: [{ id: "Sun", lon: 178 }, { id: "Moon", lon: 180 }],
    angles: [{ id: "Asc", lon: 12 }, { id: "MC", lon: 100 }] },
    tnp: [{ id: "Cupido", lon: 42 }], midpoints: [],
    declination: { decls: {}, parallel: [], contraParallel: [] } },
};

function titles(svg: Element) { return Array.from(svg.querySelectorAll("title")).map(el => el.textContent || ""); }

it("把真实角点和虚星画入本命盘，并让太阳弧和虚星开关作用于盘面", async () => {
  calculateChartNative.mockResolvedValue({ result: chart.result });
  render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
  fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
  const dial = screen.getByRole("img", { name: "量化折叠盘" });
  expect(titles(dial).some(s => s.includes("上升"))).toBe(true);
  await waitFor(() => expect(titles(dial).some(s => s.includes("丘比特"))).toBe(true));
  fireEvent.click(screen.getByRole("switch", { name: "太阳弧" }));
  expect(titles(dial).some(s => s.includes("太阳弧 · 太阳"))).toBe(true);
  fireEvent.click(screen.getByRole("switch", { name: "TNP 虚星" }));
  expect(titles(dial).some(s => s.includes("丘比特"))).toBe(false);
});

it("行运以选定时刻请求真实盘，旧请求晚到不会覆盖新环", async () => {
  const delayed: Array<(value: any) => void> = [];
  calculateChartNative.mockImplementation(({ kind, name, params }) => {
    if (name === "量化盘") return Promise.resolve({ result: chart.result });
    if (params.date !== "2024-01-02") return new Promise(resolve => delayed.push(resolve));
    return Promise.resolve(kind === "astrology"
      ? { result: { chart: { objects: [{ id: "Sun", lon: 45 }], angles: [] } } }
      : { result: { tnp: [] } });
  });
  render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
  fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
  fireEvent.click(screen.getByRole("switch", { name: "行运" }));
  await waitFor(() => expect(delayed).toHaveLength(2));
  fireEvent.doubleClick(screen.getByRole("button", { name: "行运时刻" }));
  fireEvent.change(screen.getByLabelText("行运时刻快捷时间"), { target: { value: "20240102123400" } });
  await waitFor(() => expect(calculateChartNative.mock.calls.filter(([p]) =>
    p.name === "量化盘行运" || p.name === "量化盘行运中点")).toHaveLength(4));
  const dial = screen.getByRole("img", { name: "量化折叠盘" });
  await waitFor(() => expect(titles(dial).some(s => s.includes("行运 · 太阳"))).toBe(true));
  const dot = () => {
    const title = Array.from(dial.querySelectorAll("title")).find(el => el.textContent?.includes("行运 · 太阳"));
    const circle = title?.parentElement?.previousElementSibling;
    return [circle?.getAttribute("cx"), circle?.getAttribute("cy")];
  };
  const newPosition = dot();
  const transitCalls = calculateChartNative.mock.calls.filter(([p]) => p.name === "量化盘行运" || p.name === "量化盘行运中点");
  expect(transitCalls.slice(-2).every(([p]) => p.params.date === "2024-01-02" && p.params.time === "12:34:00")).toBe(true);
  await act(async () => {
    delayed[0]({ result: { chart: { objects: [{ id: "Sun", lon: 10 }] } } });
    delayed[1]({ result: { tnp: [] } });
  });
  expect(dot()).toEqual(newPosition);
});

it("东点、宿命点和赤纬接触使用后端数据，容许度调整会更新接触", async () => {
  const withExtras = { ...chart, result: { ...chart.result,
    houseFrames: { eastPoint: 12, vertex: 30 },
    declination: { decls: { Sun: 10, Moon: 10.5, Mars: -10.8 },
      parallel: [{ a: "Sun", b: "Moon", decA: 10, decB: 10.5, delta: 0.5 }],
      contraParallel: [{ a: "Sun", b: "Mars", decA: 10, decB: -10.8, delta: 0.8 }] },
  } };
  calculateChartNative.mockImplementation(({ params }) => Promise.resolve({ result: params.orb === 0.5
    ? { ...withExtras.result, declination: { ...withExtras.result.declination, contraParallel: [] } }
    : withExtras.result }));
  render(<AuxiliaryChartBoard chart={withExtras} variant="quant" />);
  fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
  const dial = screen.getByRole("img", { name: "量化折叠盘" });
  expect(titles(dial).some(s => s.includes("东点"))).toBe(false);
  fireEvent.click(screen.getByRole("switch", { name: "东点 赤道上升" }));
  fireEvent.click(screen.getByRole("switch", { name: "宿命点 Vertex" }));
  await waitFor(() => expect(titles(dial).some(s => s.includes("东点"))).toBe(true));
  expect(titles(dial).some(s => s.includes("宿命点"))).toBe(true);
  fireEvent.click(screen.getByRole("tab", { name: "接触" }));
  expect(screen.getByText(/太阳 ∥ 月亮/)).toBeInTheDocument();
  expect(screen.getByText(/太阳 ⥮ 火星/)).toBeInTheDocument();
  fireEvent.change(screen.getByRole("slider", { name: "容许度" }), { target: { value: "0.5" } });
  await waitFor(() => expect(screen.getByText(/太阳 ∥ 月亮/)).toBeInTheDocument());
  expect(screen.queryByText(/太阳 ⥮ 火星/)).not.toBeInTheDocument();
});

it("次限推运按目标时刻请求真实位置，并丢弃迟到的旧结果", async () => {
  const delayed: Array<(value: any) => void> = [];
  invokeAstroPredictiveNative.mockImplementation((_endpoint, request) => {
    if (request.params.targetDate !== "2024-01-02") return new Promise(resolve => delayed.push(resolve));
    return Promise.resolve({ methods: [{ method: "secondary", positions: [{ id: "Sun", lon: 45 }] }] });
  });
  render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
  fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
  fireEvent.click(screen.getByRole("switch", { name: "次限推运" }));
  await waitFor(() => expect(delayed.length).toBeGreaterThan(0));
  fireEvent.doubleClick(screen.getByRole("button", { name: "推运目标时刻" }));
  fireEvent.change(screen.getByLabelText("推运目标时刻快捷时间"), { target: { value: "20240102030400" } });
  await waitFor(() => expect(invokeAstroPredictiveNative).toHaveBeenCalledWith("astro_predictive_native",
    expect.objectContaining({ method: "progressions", params: expect.objectContaining({ targetDate: "2024-01-02", targetTime: "03:04:00" }) })));
  const dial = screen.getByRole("img", { name: "量化折叠盘" });
  await waitFor(() => expect(titles(dial).some(s => s.includes("次限推运 · 太阳"))).toBe(true));
  await act(async () => { delayed.forEach(resolve => resolve({ methods: [{ method: "secondary", positions: [{ id: "Moon", lon: 20 }] }] })); });
  expect(titles(dial).some(s => s.includes("次限推运 · 月亮"))).toBe(false);
});

it("行运地点仅在经纬度同时填写时覆盖两种请求，清空或更换本命后恢复本命地点", async () => {
  calculateChartNative.mockImplementation(({ kind }) => Promise.resolve(kind === "astrology"
    ? { result: { chart: { objects: [{ id: "Sun", lon: 45 }], angles: [] } } }
    : { result: { tnp: [] } }));
  const view = render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
  fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
  fireEvent.click(screen.getByRole("switch", { name: "行运" }));
  const transitCalls = () => calculateChartNative.mock.calls.filter(([p]) =>
    p.name === "量化盘行运" || p.name === "量化盘行运中点");
  const expectLatestTransit = async (minimum: number, expected: Record<string, unknown>) => {
    await waitFor(() => {
      const calls = transitCalls();
      expect(calls.length).toBeGreaterThanOrEqual(minimum);
      const latest = calls.slice(-2).map(([request]) => request);
      expect(latest.map(request => request.name).sort()).toEqual(["量化盘行运", "量化盘行运中点"].sort());
      for (const request of latest) expect(request.params).toMatchObject(expected);
    });
  };
  await expectLatestTransit(2, { latitude: 30, longitude: 120 });
  const lat = screen.getByLabelText("行运纬度");
  const lon = screen.getByLabelText("行运经度");
  fireEvent.change(lat, { target: { value: "0" } });
  await expectLatestTransit(4, { latitude: 30, longitude: 120 });
  fireEvent.change(lon, { target: { value: "-73.985" } });
  await expectLatestTransit(6, { latitude: 0, longitude: -73.985, lat: "0n00:00", lon: "73w59:06" });
  fireEvent.change(lat, { target: { value: "" } });
  await expectLatestTransit(8, { latitude: 30, longitude: 120 });
  fireEvent.change(lat, { target: { value: "40.75" } });
  await expectLatestTransit(10, { latitude: 40.75, longitude: -73.985 });
  view.rerender(<AuxiliaryChartBoard chart={{ ...chart, params: { ...chart.params, date: "1991-01-01", latitude: 35, longitude: 139 } }} variant="quant" />);
  await expectLatestTransit(12, { latitude: 35, longitude: 139 });
  await waitFor(() => expect(calculateChartNative.mock.calls.some(([request]) =>
    request.name === "量化盘" && request.params.date === "1991-01-01")).toBe(true));
  expect(screen.getByLabelText("行运纬度")).toHaveValue(null);
  expect(screen.getByLabelText("行运经度")).toHaveValue(null);
});
