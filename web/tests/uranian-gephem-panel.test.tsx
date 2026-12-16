import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";

/**
 * 图形星历（Graphic Ephemeris）面板接线验收：
 *  · 行运逐日黄经 = 原生 /astroextra/ephemeris（Rust build_ephemeris 逐函数移植）的 dailyPositions；
 *    本测试 mock 端点回**真实值**（tests/fixtures/astroextra-original-source-oracle.json
 *    case6 的 370 日逐日行取前 60 行，原版 Python 实算冻存），核对画出的折算线 = 同一算法在同一真值上的产出。
 *  · 浏览器和原生环境使用同一个真实端点；端点不可用时显式「未取数」，不画任何曲线。
 *  · 盘基切换（90/45/22.5 与流派预设广播 xuanyu-uranian-ephembase）纯前端重折叠。
 *  · 生命图：本命参考线 + 太阳弧推进采样 + 聚焦交点，纯前端（零星历请求）。
 */

const env = vi.hoisted(() => ({ tauri: true }));
const rpc = vi.hoisted(() => vi.fn(async (_endpoint: string, _payload: any) => ({ ResultCode: 0, Result: {} as any })));

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => env.tauri,
  isMobileDevice: () => false,
  getPlatform: () => "web",
  triggerHaptic: vi.fn(),
  setWindowTitle: vi.fn(),
  minimizeWindow: vi.fn(),
  toggleMaximizeWindow: vi.fn(),
  closeWindow: vi.fn(),
  openExternalUrl: vi.fn(),
  copyToClipboard: vi.fn(),
  normalizeNativeInvocationError: (reason: unknown) => new Error(String(reason)),
  invokeRustBackend: vi.fn(async () => { throw new Error("测试桩：非星历链路不走 Rust 后端"); }),
  isRustBackendAvailable: vi.fn(async () => false),
  invokeXuanShiRpc: vi.fn(async () => { throw new Error("测试桩"); }),
  invokeChartRpc: vi.fn(async () => { throw new Error("测试桩"); }),
  invokeUniversalBackendRpc: (endpoint: string, payload: any) => rpc(endpoint, payload),
  calculateChartNative: vi.fn(async () => { throw new Error("测试桩"); }),
  pcOperationNative: vi.fn(async () => { throw new Error("测试桩"); }),
}));

import {
  UranianGraphicEphemeris,
  computeLifeView,
  computeTransitView,
  natalLines,
} from "../src/renderers/germany/UranianGraphicEphemeris";
import { AuxiliaryChartBoard } from "../src/renderers/auxiliary/AuxiliaryChartBoard";
import astroextra from "./fixtures/astroextra-original-source-oracle.json";

// ── 真实逐日黄经（原版 Python 实算：case0 = 2024-01-01..2024-03-01 十星全量）──
const REAL_DAYS = (astroextra as any).ephemeris.cases[0].data.dailyPositions;

const HOST_CHART = {
  chart: {
    objects: [
      { id: "Sun", lon: 45.25 }, { id: "Moon", lon: 135.5 }, { id: "Mercury", lon: 10.1 },
      { id: "Venus", lon: 300.7 }, { id: "Mars", lon: 195.2 }, { id: "Jupiter", lon: 200.1 },
      { id: "Saturn", lon: 12.3 }, { id: "Uranus", lon: 55.4 }, { id: "Neptune", lon: 330.9 },
      { id: "Pluto", lon: 210.5 }, { id: "North Node", lon: 60.25 }, { id: "South Node", lon: 240.25 },
    ],
    angles: [{ id: "Asc", lon: 12.5 }, { id: "MC", lon: 282.5 }],
  },
};
const HOST_PARAMS = { date: "1990-05-18", time: "12:34:56", zone: "+08:00", latitude: 39.9, longitude: 116.4, hsys: 1, zodiacal: 0 };

// jsdom 下几何确定性：W = max(680, innerWidth-220); H = max(340, min(720-66, innerHeight-286))
const GEOM = { W: 980, H: 614, mL: 46, mR: 84, mT: 14, mB: 30 };
const NAT = natalLines(HOST_CHART);

function lineDFor(container: HTMLElement, pid: string): string | null {
  const el = container.querySelector(`g[data-gephem-planet="${pid}"] path.xuanyu-gephem-line-vis`);
  return el ? el.getAttribute("d") : null;
}
function lifeLineDFor(container: HTMLElement, pid: string): string | null {
  const el = container.querySelector(`g[data-gephem-life-planet="${pid}"] path.xuanyu-gephem-line-vis`);
  return el ? el.getAttribute("d") : null;
}

beforeEach(() => {
  env.tauri = true;
  localStorage.clear();
  sessionStorage.clear();
  rpc.mockReset();
  rpc.mockImplementation(async (endpoint: string) => {
    if (endpoint === "astroextra/ephemeris") {
      return { ResultCode: 0, Result: { dailyPositions: REAL_DAYS } };
    }
    throw new Error(`unexpected endpoint ${endpoint}`);
  });
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 1200 });
  Object.defineProperty(window, "innerHeight", { configurable: true, value: 900 });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("有界图形星历按实际绘图区宽度更新而不受旁栏宽度影响", async () => {
  let width = 800;
  let height = 430;
  let resize = () => {};
  vi.stubGlobal("ResizeObserver", class {
    constructor(callback: () => void) { resize = callback; }
    observe() {} disconnect() {} unobserve() {}
  });
  const clientWidth = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("uranian-gephem-content") ? width : 1100;
  });
  const clientHeight = vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockImplementation(function (this: HTMLElement) {
    return this.classList.contains("uranian-gephem-canvas") ? height : 0;
  });
  const { container } = render(<UranianGraphicEphemeris chart={HOST_CHART} hostParams={HOST_PARAMS} desktopFill />);
  const graph = await screen.findByRole("region", { name: "行运星历图，可水平滚动" });
  expect(container.querySelector(".uranian-gephem-workbench")).toHaveAttribute("data-workbench-height", "fill");
  expect(graph.querySelector("svg")).toHaveAttribute("width", "800");
  expect(graph.querySelector("svg")).toHaveAttribute("height", "366");
  width = 920;
  height = 500;
  act(() => resize());
  expect(graph.querySelector("svg")).toHaveAttribute("width", "920");
  expect(graph.querySelector("svg")).toHaveAttribute("height", "436");
  // 平板断点不启用有界高度；保留自然高度，避免测量值反过来逐次压缩图形。
  Object.defineProperty(window, "innerWidth", { configurable: true, value: 900 });
  fireEvent.resize(window);
  expect(graph.querySelector("svg")).toHaveAttribute("height", "614");
  clientWidth.mockRestore();
  clientHeight.mockRestore();
});

it("手机先显示图形星历，参数和模式切换后在视图间保留", async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({ media: query, matches: query === "(max-width: 767px)",
    addEventListener: vi.fn(), removeEventListener: vi.fn(), addListener: vi.fn(), removeListener: vi.fn(), dispatchEvent: vi.fn() }));
  const boardChart = { kind: "germany", result: HOST_CHART, params: HOST_PARAMS };
  render(<AuxiliaryChartBoard chart={boardChart as any} variant="quant" />);
  fireEvent.click(screen.getByRole("tab", { name: "图形星历" }));
  expect(await screen.findByRole("region", { name: "行运星历图，可水平滚动" })).toBeVisible();
  fireEvent.click(screen.getByRole("button", { name: "图形星历参数" }));
  const settings = screen.getByRole("dialog", { name: "图形星历参数" });
  fireEvent.change(within(settings).getByLabelText("起始日期"), { target: { value: "2026-01-01" } });
  fireEvent.change(within(settings).getByLabelText("结束日期"), { target: { value: "2026-02-15" } });
  fireEvent.click(within(settings).getByRole("switch", { name: "含月亮" }));
  await waitFor(() => expect(rpc.mock.calls.some(([, payload]: any) => payload.startDate === "2026/01/01" &&
    payload.endDate === "2026/02/15" && payload.planets.includes("Moon"))).toBe(true));
  fireEvent.click(within(settings).getByRole("button", { name: "关闭" }));
  fireEvent.click(screen.getByRole("button", { name: "太阳弧生命图" }));
  expect(screen.getByRole("region", { name: "太阳弧生命图，可水平滚动" })).toBeVisible();
  fireEvent.click(screen.getByRole("tab", { name: "行星中点" }));
  expect(screen.queryByRole("group", { name: "图形星历操作" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("tab", { name: "图形星历" }));
  expect(screen.getByRole("button", { name: "太阳弧生命图" })).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(screen.getByRole("button", { name: "行运星历" }));
  fireEvent.click(screen.getByRole("button", { name: "图形星历参数" }));
  expect(screen.getByLabelText("起始日期")).toHaveValue("2026-01-01");
  expect(screen.getByLabelText("结束日期")).toHaveValue("2026-02-15");
  expect(screen.getByRole("switch", { name: "含月亮" })).toHaveAttribute("aria-checked", "true");
});

describe("图形星历 · 真实行星星历取数画线", () => {
  it("原生环境：请求键同原版（/astroextra/ephemeris、startDate/endDate、planets、includeTransits:false）", async () => {
    render(<UranianGraphicEphemeris chart={HOST_CHART} hostParams={HOST_PARAMS} />);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    const [endpoint, payload] = rpc.mock.calls[0] as any;
    expect(endpoint).toBe("astroextra/ephemeris");
    expect(payload.date).toBe("1990/05/18");
    expect(payload.time).toBe("12:34:56");
    expect(payload.zone).toBe("+08:00");
    expect(payload.lat).toBe(39.9);
    expect(payload.lon).toBe(116.4);
    expect(payload.startTime).toBe("00:00:00");
    expect(payload.endTime).toBe("00:00:00");
    expect(payload.includeTransits).toBe(false);
    expect(payload.planets).toEqual(["Sun", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"]);
    expect(payload.startDate).toMatch(/^\d{4}\/\d{2}\/\d{2}$/);
    expect(payload.endDate).toMatch(/^\d{4}\/\d{2}\/\d{2}$/);
  });

  it("dailyPositions 真值 → 折叠曲线逐条等同「同真值同算法」产出（含跨 0/base 断段）", async () => {
    const { container } = render(<UranianGraphicEphemeris chart={HOST_CHART} hostParams={HOST_PARAMS} />);
    await waitFor(() => {
      expect(container.querySelector('g[data-gephem-planet="Sun"] path.xuanyu-gephem-line-vis')).toBeTruthy();
    });
    const expected = computeTransitView({
      rows: REAL_DAYS, planets: ["Sun", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune", "Pluto"],
      base: 90, nat: NAT, ...GEOM,
    });
    expected.series.forEach((s) => {
      const d = lineDFor(container, s.pid);
      expect(d, s.pid).toBe(s.d);
      expect(d && d.length).toBeGreaterThan(0);
    });
    // 月份竖网格来自真实行日期（不写死）
    expect(container.textContent).toContain(expected.monthMarks[0].label);
    // 跨 0/base 边界断段：月亮 61 天绕 90° 盘多圈 → 多于一段；太阳 61 天 < 一圈（Sun 279.7°→341° 未跨界）→ 单段
    const moonExpected = computeTransitView({ rows: REAL_DAYS, planets: ["Moon"], base: 90, nat: NAT, ...GEOM });
    expect((moonExpected.series[0].d.match(/M/g) || []).length).toBeGreaterThan(1);
    expect((expected.series.find((s) => s.pid === "Sun")!.d.match(/M/g) || []).length).toBe(1);
  });

  it("浏览器环境通过服务获取逐日星历并绘制曲线", async () => {
    env.tauri = false;
    const { container } = render(<UranianGraphicEphemeris chart={HOST_CHART} hostParams={HOST_PARAMS} />);
    await waitFor(() => expect(lineDFor(container, "Sun")).toBeTruthy());
    expect(rpc).toHaveBeenCalledWith("astroextra/ephemeris", expect.objectContaining({
      date: "1990/05/18", includeTransits: false,
    }));
    expect(screen.queryByText(/暂无数据/)).not.toBeInTheDocument();
  });

  it("暂无数据：端点返回错误（ResultCode≠0）不画曲线", async () => {
    rpc.mockImplementation(async () => ({ ResultCode: 500, Result: null }));
    const { container } = render(<UranianGraphicEphemeris chart={HOST_CHART} hostParams={HOST_PARAMS} />);
    await waitFor(() => expect(screen.getByText(/暂无数据/)).toBeTruthy());
    expect(container.querySelectorAll("path.xuanyu-gephem-line-vis").length).toBe(0);
  });

  it("缺出生资料：显式提示、不发请求", async () => {
    render(<UranianGraphicEphemeris chart={HOST_CHART} hostParams={{}} />);
    await waitFor(() => expect(screen.getByText(/请先完善出生信息/)).toBeTruthy());
    expect(rpc).not.toHaveBeenCalled();
  });

  it("含月亮：勾选后重取且 planets 首位为 Moon", async () => {
    render(<UranianGraphicEphemeris chart={HOST_CHART} hostParams={HOST_PARAMS} />);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText("含月亮"));
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(2));
    const [, payload] = rpc.mock.calls[1] as any;
    expect(payload.planets[0]).toBe("Moon");
  });

  it("时间窗超 366 天：按原版截断到 start+366（dailyPositions 上限）", async () => {
    render(<UranianGraphicEphemeris chart={HOST_CHART} hostParams={HOST_PARAMS} />);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText("起始日期"), { target: { value: "2026-01-01" } });
    fireEvent.change(screen.getByLabelText("结束日期"), { target: { value: "2028-12-31" } });
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(3));
    const [, payload] = rpc.mock.calls[rpc.mock.calls.length - 1] as any;
    expect(payload.startDate).toBe("2026/01/01");
    expect(payload.endDate).toBe("2027/01/02"); // 2026 非闰年:365 天到 2027-01-01,+1 到 01-02
  });
});

describe("图形星历 · 盘基切换纯前端重折叠（零重取）", () => {
  it("面板内切 45°/22.5°：路径重折、请求数不变", async () => {
    const { container } = render(<UranianGraphicEphemeris chart={HOST_CHART} hostParams={HOST_PARAMS} />);
    await waitFor(() => expect(lineDFor(container, "Sun")).toBeTruthy());
    const d90 = lineDFor(container, "Sun");
    fireEvent.click(screen.getByText("45° (H8)"));
    await waitFor(() => {
      expect(lineDFor(container, "Sun")).not.toBe(d90);
    });
    const expect45 = computeTransitView({ rows: REAL_DAYS, planets: ["Sun"], base: 45, nat: NAT, ...GEOM });
    expect(lineDFor(container, "Sun")).toBe(expect45.series[0].d);
    fireEvent.click(screen.getByText("22.5° (H16)"));
    await waitFor(() => {
      const expect225 = computeTransitView({ rows: REAL_DAYS, planets: ["Sun"], base: 22.5, nat: NAT, ...GEOM });
      expect(lineDFor(container, "Sun")).toBe(expect225.series[0].d);
    });
    expect(rpc).toHaveBeenCalledTimes(1); // 纯前端折叠:零重取
  });

  it("ephemBase 广播（原版 UranianDialMain 同款事件）：已挂载实例实时换盘、零重取", async () => {
    const { container } = render(<UranianGraphicEphemeris chart={HOST_CHART} hostParams={HOST_PARAMS} />);
    await waitFor(() => expect(lineDFor(container, "Sun")).toBeTruthy());
    const before = lineDFor(container, "Sun");
    window.dispatchEvent(new CustomEvent("xuanyu-uranian-ephembase", { detail: { base: 22.5 } }));
    await waitFor(() => {
      expect(lineDFor(container, "Sun")).not.toBe(before);
    });
    const expect225 = computeTransitView({ rows: REAL_DAYS, planets: ["Sun"], base: 22.5, nat: NAT, ...GEOM });
    expect(lineDFor(container, "Sun")).toBe(expect225.series[0].d);
    expect(screen.getByText("22.5° (H16)").getAttribute("aria-pressed")).toBe("true");
    // 非法盘基广播忽略
    window.dispatchEvent(new CustomEvent("xuanyu-uranian-ephembase", { detail: { base: 60 } }));
    await waitFor(() => expect(lineDFor(container, "Sun")).toBe(expect225.series[0].d));
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("切换流派后重新打开图形星历，采用该流派的盘基", async () => {
    const boardChart = { kind: "germany", result: HOST_CHART, params: HOST_PARAMS };
    const { container } = render(<AuxiliaryChartBoard chart={boardChart as any} />);
    fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
    chooseSelectValue("流派", "cosmo");
    fireEvent.click(screen.getByRole("tab", { name: "图形星历" }));
    await waitFor(() => {
      expect(container.querySelector('g[data-gephem-planet="Sun"] path.xuanyu-gephem-line-vis')).toBeTruthy();
    });
    const ephemCalls = () => rpc.mock.calls.filter((c: any) => c[0] === "astroextra/ephemeris");
    expect(ephemCalls()).toHaveLength(1);
    const expect45 = computeTransitView({ rows: REAL_DAYS, planets: ["Sun"], base: 45, nat: NAT, ...GEOM });
    expect(lineDFor(container, "Sun")).toBe(expect45.series[0].d);
    expect(screen.getByText("45° (H8)").getAttribute("aria-pressed")).toBe("true");

    fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
    chooseSelectValue("流派", "classic");
    fireEvent.click(screen.getByRole("tab", { name: "图形星历" }));
    await waitFor(() => {
      expect(container.querySelector('g[data-gephem-planet="Sun"] path.xuanyu-gephem-line-vis')).toBeTruthy();
    });
    const expect90 = computeTransitView({ rows: REAL_DAYS, planets: ["Sun"], base: 90, nat: NAT, ...GEOM });
    expect(lineDFor(container, "Sun")).toBe(expect90.series[0].d);
    expect(screen.getByText("90° (H4)").getAttribute("aria-pressed")).toBe("true");
    expect(ephemCalls()).toHaveLength(2);
  });
});

describe("图形星历 · 太阳弧生命图（纯前端零请求）", () => {
  it("生命图：本命水平线 + 推进采样斜线 + 聚焦交点，零星历请求", async () => {
    const { container } = render(<UranianGraphicEphemeris chart={HOST_CHART} hostParams={HOST_PARAMS} />);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText("太阳弧生命图"));
    await waitFor(() => {
      expect(container.querySelector('g[data-gephem-life-planet="Sun"] path.xuanyu-gephem-line-vis')).toBeTruthy();
    });
    const expected = computeLifeView({ nat: NAT, base: 90, lifeRate: "naibod", lifeFocus: "Sun", ...GEOM });
    NAT.forEach((p) => {
      expect(lifeLineDFor(container, p.id), p.id).toBe(expected.series.find((s) => s.pid === p.id)!.d);
    });
    expect(container.querySelectorAll("circle.xuanyu-gephem-hit").length).toBe(expected.hits.length);
    expect(container.textContent).toContain("90岁");
    expect(rpc).toHaveBeenCalledTimes(1); // 切生命图不发新请求
    // 速率切换（均日弧 → 1°/年）纯前端重算
    const beforeD = lifeLineDFor(container, "Sun");
    fireEvent.click(screen.getByText("1°/年"));
    await waitFor(() => expect(lifeLineDFor(container, "Sun")).not.toBe(beforeD));
    expect(rpc).toHaveBeenCalledTimes(1);
    // 聚焦因子切换 → hits 更新（聚焦 AriesPoint 时交点=白羊点与各本命线的交,含 Sun）
    chooseSelectValue("聚焦因子", "AriesPoint");
    await waitFor(() => {
      const expectedFocus = computeLifeView({ nat: NAT, base: 90, lifeRate: "oneDeg", lifeFocus: "AriesPoint", ...GEOM });
      expect(container.querySelectorAll("circle.xuanyu-gephem-hit").length).toBe(expectedFocus.hits.length);
    });
    expect(rpc).toHaveBeenCalledTimes(1);
  });

  it("无本命星体：生命图仅剩白羊点参考线（原版 natalLines 恒含白羊点 0°），无聚焦交点", async () => {
    const { container } = render(<UranianGraphicEphemeris chart={{ chart: { objects: [], angles: [] } }} hostParams={HOST_PARAMS} />);
    await waitFor(() => expect(rpc).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByText("太阳弧生命图"));
    await waitFor(() => expect(lifeLineDFor(container, "AriesPoint")).toBeTruthy());
    const expected = computeLifeView({ nat: [{ id: "AriesPoint", lon: 0 }], base: 90, lifeRate: "naibod", lifeFocus: "Sun", ...GEOM });
    expect(lifeLineDFor(container, "AriesPoint")).toBe(expected.series[0].d);
    expect(expected.hits.length).toBe(0);
    expect(container.querySelectorAll("circle.xuanyu-gephem-hit").length).toBe(0);
    // 行运分支不因缺本命数据假画：仍按真实 rows 画折算线
    fireEvent.click(screen.getByText("行运星历"));
    await waitFor(() => expect(lineDFor(container, "Sun")).toBeTruthy());
  });
});
