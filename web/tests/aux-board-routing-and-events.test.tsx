import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const { calculateChartNative } = vi.hoisted(() => ({ calculateChartNative: vi.fn() }));
vi.mock("../src/platform/tauriBridge", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../src/platform/tauriBridge")>()),
  calculateChartNative,
}));
vi.mock("../src/renderers/election/ElectionPanel", () => ({
  ElectionPanel: ({ active, referenceLayout }: any) => {
    const [text, setText] = React.useState("");
    return <div data-testid="election-panel" data-active={String(active)} data-reference={String(referenceLayout)}><input aria-label="择日测试输入" value={text} onChange={e => setText(e.target.value)} /></div>;
  },
}));
vi.mock("../src/renderers/mundane/MundanePanel", () => ({
  MundanePanel: ({ active, referenceLayout }: any) => {
    const [text, setText] = React.useState("");
    return <div data-testid="mundane-panel" data-active={String(active)} data-reference={String(referenceLayout)}><input aria-label="世俗测试输入" value={text} onChange={e => setText(e.target.value)} /></div>;
  },
}));
vi.mock("../src/renderers/horary/HoraryPanel", () => ({
  HoraryPanel: ({ dateStr, chart, onSchoolChange, timeLocationControls, wheel }: any) => (
    <>{timeLocationControls}{wheel}<button onClick={() => onSchoolChange?.("hellenistic")}>选希腊化流派</button>{chart ? <div>卜卦结果 {dateStr} {chart.result.marker}</div> : null}</>
  ),
}));
vi.mock("../src/renderers/germany/UranianDialPanel", () => ({ UranianDialPanel: () => <div>真实量化盘工作台</div> }));

import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import { AstroWheel } from "../src/renderers/astro/AstroWheel";

const sampleBoardChart = {
  kind: "germany", name: "样本",
  params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
  result: { chart: { objects: [] } },
} as any;

async function expectBoardStateRetention(variant: "electional" | "mundane", testId: string, inputLabel: string) {
  const view = render(<AuxiliaryChartBoard chart={sampleBoardChart} variant={variant} />);
  expect(await screen.findByTestId(testId)).toHaveAttribute("data-reference", "true");
  fireEvent.change(screen.getByLabelText(inputLabel), { target: { value: "事件草稿" } });
  view.rerender(<AuxiliaryChartBoard chart={sampleBoardChart} variant="dice" />);
  await waitFor(() => expect(screen.getByTestId(testId)).toHaveAttribute("data-active", "false"));
  expect(screen.getByTestId(testId)).not.toBeVisible();
  view.rerender(<AuxiliaryChartBoard chart={sampleBoardChart} variant={variant} />);
  await waitFor(() => expect(screen.getByTestId(testId)).toHaveAttribute("data-active", "true"));
  expect(screen.getByLabelText(inputLabel)).toHaveValue("事件草稿");
  view.rerender(<AuxiliaryChartBoard chart={{ ...sampleBoardChart, params: { ...sampleBoardChart.params, date: "1991-01-01" } }} variant={variant} />);
  expect(screen.getByLabelText(inputLabel)).toHaveValue("");
}

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers(); });

describe("aux-babylon-shell-v313", () => {
  it("直接进入巴比伦时只显示该工作台，隐藏无效的通用结果工具条与重复标题", async () => {
    render(<AuxiliaryChartBoard chart={{ kind: "germany", result: {} }} variant="babylonian" />);
    expect(await screen.findByLabelText("巴比伦占星面板")).toBeInTheDocument();
    expect(screen.queryByRole("toolbar", { name: "结果工具条" })).not.toBeInTheDocument();
    expect(screen.queryByText("辅盘 · 原生结果")).not.toBeInTheDocument();
  });
});

describe("aux-election-board-v313", () => {
  it("切换辅盘时保留当前输入，切换来源命盘后重新初始化", () => expectBoardStateRetention("electional", "election-panel", "择日测试输入"));
});

describe("aux-mundane-board-v313", () => {
  it("切换辅盘时保留当前输入，切换来源命盘后重新初始化", () => expectBoardStateRetention("mundane", "mundane-panel", "世俗测试输入"));
});

describe("aux-uranian-route-v313", () => {
  it("辅盘量化页的 90 度入口打开真实工作台", () => {
    const chart = { kind: "astrology", params: sampleBoardChart.params, result: { chart: { objects: [{ id: "Sun", lon: 10 }], houses: [{ id: "House1", lon: 0 }] } } } as any;
    render(<AuxiliaryChartBoard chart={chart} variant="quant" />);
    fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
    expect(screen.getByText("真实量化盘工作台")).toBeVisible();
  });
});

describe("aux-horary-event-v313", () => {
  const birthChart = {
    kind: "astrology",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 26.0666667, longitude: 119.3166667, hsys: 1, gender: "male" },
    result: { chart: { objects: [{ id: "Sun" }], houses: [] } },
  } as any;
  const quickTime = (digits: string) => {
    fireEvent.doubleClick(screen.getByRole("button", { name: "卜卦时间" }));
    fireEvent.change(screen.getByLabelText("卜卦快捷时间"), { target: { value: digits } });
  };

  beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(new Date("2026-11-03T13:24:05Z")); calculateChartNative.mockReset(); });

  it("卜卦以当前时刻和所选地点重新起盘，而不是判读出生盘", async () => {
    calculateChartNative.mockResolvedValue({ result: { marker: "当下" } });
    render(<AuxiliaryChartBoard chart={birthChart} variant="horary" />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalled());
    expect(calculateChartNative.mock.calls[0][0]).toMatchObject({
      kind: "astrology", fullAstrology: true,
      params: { date: "2026-11-03", time: "21:24:05", zone: "+08:00", latitude: 26.0666667, longitude: 119.3166667, hsys: 2, termsVariant: 2, triplicity: "Ptolemaic", lotReversal: 0 },
    });
    expect(await screen.findByText("卜卦结果 2026-11-03 当下")).toBeTruthy();
  });

  it("切换判读流派时用对应宫制和尊贵规则重新排盘", async () => {
    calculateChartNative.mockResolvedValue({ result: { marker: "已计算" } });
    render(<AuxiliaryChartBoard chart={birthChart} variant="horary" />);
    await screen.findByText("卜卦结果 2026-11-03 已计算");
    fireEvent.click(screen.getByRole("button", { name: "选希腊化流派" }));
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(2));
    const params = calculateChartNative.mock.calls[1][0].params;
    expect(params).toMatchObject({ hsys: 0 });
    expect(params).not.toHaveProperty("termsVariant");
    expect(params).not.toHaveProperty("triplicity");
    expect(params).not.toHaveProperty("lotReversal");
  });

  it("修改时地重算时，失败或迟到的旧结果不会被当成新卦盘", async () => {
    let finishOld!: (value: any) => void;
    calculateChartNative.mockImplementationOnce(() => new Promise(resolve => { finishOld = resolve; })).mockRejectedValueOnce(new Error("服务不可用"));
    render(<AuxiliaryChartBoard chart={birthChart} variant="horary" />);
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("卜卦纬度"), { target: { value: "30.5" } });
    fireEvent.change(screen.getByLabelText("卜卦经度"), { target: { value: "120.5" } });
    quickTime("20250102093000");
    await waitFor(() => expect(calculateChartNative).toHaveBeenCalledTimes(2));
    expect(calculateChartNative.mock.calls[1][0].params).toMatchObject({ date: "2025-01-02", time: "09:30:00", latitude: "30.5", longitude: "120.5" });
    expect(await screen.findByRole("alert")).toHaveTextContent("服务不可用");
    await act(async () => finishOld({ result: { marker: "过期" } }));
    expect(screen.queryByText(/卜卦结果/)).toBeNull();
  });

  it("切换辅盘后返回时保留卦盘的时地与结果，不自动重新起盘", async () => {
    calculateChartNative.mockResolvedValue({ result: { marker: "已计算" } });
    const view = render(<AuxiliaryChartBoard chart={birthChart} variant="horary" />);
    await screen.findByText("卜卦结果 2026-11-03 已计算");
    quickTime("20250102212405");
    await screen.findByText("卜卦结果 2025-01-02 已计算");
    const calls = calculateChartNative.mock.calls.filter(([arg]) => arg.name === "卜卦盘").length;
    view.rerender(<AuxiliaryChartBoard chart={birthChart} variant="twelve" />);
    await waitFor(() => expect(screen.getByLabelText("卜卦时间与地点")).not.toBeVisible());
    view.rerender(<AuxiliaryChartBoard chart={birthChart} variant="horary" />);
    expect(await screen.findByText("卜卦结果 2025-01-02 已计算")).toBeVisible();
    expect(screen.getByRole("button", { name: "卜卦时间" })).toHaveTextContent("2025-01-02 21:24:05");
    expect(calculateChartNative.mock.calls.filter(([arg]) => arg.name === "卜卦盘")).toHaveLength(calls);
  });
});

describe("aux-horary-overlay-svg-v313", () => {
  const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30, size: 30 }));
  const chartData = { params: { termsVariant: 0 }, result: { chart: { isDiurnal: true, houses, objects: [{ id: "Asc", lon: 0 }, { id: "Sun", lon: 0 }, { id: "Moon", lon: 90 }, { id: "Mars", lon: 180 }] } } };
  const overlay = {
    terms: true,
    perfection: { lines: [{ from: "Sun", via: "Mars", to: "Moon", kind: "relay" }, { from: "Sun", to: "Moon", kind: "broken" }], marks: [{ id: "Mars", style: "danger" }] },
    antiscia: [{ id: "Sun", alon: 180, onCusp: true }],
    stars: [{ name: "王星", lon: 270, royal: true }],
  };
  const settings = { referencePalette: true, referenceAngleLines: true, showBounds: true, referenceAspects: { enabled: [0, 60, 90, 120, 180], includeOuter: false }, horaryOverlay: overlay };

  it("在真实星体黄经处绘制连线、映点和恒星，关闭开关移除图元", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ width: 800, height: 800 } as DOMRect));
    const view = render(<AstroWheel chartData={chartData} settings={settings} />);
    const root = view.container;
    expect(root.querySelectorAll("[data-horary-term]")).toHaveLength(60);
    const values = [...(root.querySelector('[data-horary-line="relay"] path')!.getAttribute("d") || "").matchAll(/-?\d+(?:\.\d+)?(?:e[+-]?\d+)?/gi)].map(m => Number(m[0]));
    expect(values).toHaveLength(6);
    expect(values[0]).toBeLessThan(400); expect(values[1]).toBeCloseTo(400);
    expect(values[2]).toBeGreaterThan(400); expect(values[3]).toBeCloseTo(400);
    expect(values[4]).toBeCloseTo(400); expect(values[5]).toBeGreaterThan(400);
    expect(root.querySelector('[data-horary-line="relay"] circle')).toBeTruthy();
    expect(root.querySelectorAll('[data-horary-line="broken"] path')).toHaveLength(2);
    expect(root.querySelector('[data-horary-mark="Mars"]')).toBeTruthy();
    expect(root.querySelector('[data-horary-antiscion="Sun"]')!.getAttribute("transform")).toMatch(/rotate\(-270\)/);
    expect(root.querySelector('[data-horary-star="王星"] text')).toHaveTextContent("王星");
    view.rerender(<AstroWheel chartData={chartData} settings={{ ...settings, horaryOverlay: { terms: false } }} />);
    expect(root.querySelectorAll("[data-horary-term], [data-horary-line], [data-horary-mark], [data-horary-antiscion], [data-horary-star]")).toHaveLength(0);
  });
});
