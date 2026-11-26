import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import * as d3 from "d3";
import oracle from "./fixtures/acg-original-source-oracle.json";
import { AcgPanel } from "../src/renderers/acg/AcgPanel";
import { collectAiSnapshots, __resetAiSnapshots } from "../src/ai/snapshotRegistry";

const nativeInvoke = vi.hoisted(() => vi.fn(async (_cmd: string, _args?: any) => ({ ResultCode: 0, Result: {} as any })));
vi.mock("@tauri-apps/api/core", () => ({ invoke: nativeInvoke }));

/**
 * 占星地图（ACG）移动端面板验收。
 *
 * 数据真值：tests/fixtures/acg-original-source-oracle.json 的 acgBackend.full（**原版后端
 * Python astrostudy/acg/ACGraph.py 实算**的完整线数据，非估算/示例）。
 * 取数路径：宿主 chart 携带后端响应直接画；原生环境（Tauri）无宿主响应时面板按原版
 * genParams 参数调 Rust 端点 /location/acg（ACGraph.py 逐函数移植）取真实线数据；
 * 非原生环境或无响应 → 显式「未取数」且不画图（绝不伪造）。
 * 有响应时地图/线表/解读必须落在真实数值上。
 */

class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}

const backend: any = (oracle as any).acgBackend;
const FULL = backend.full[0];
const DATA = FULL.data;
const INPUT = FULL.input;

const birthProps = {
  dateStr: INPUT.date.replace(/\//g, "-"),
  timeStr: INPUT.time,
  zone: INPUT.zone,
  lat: 39.9056,
  lon: 116.4,
};

const chartWith = (result: any) => ({ kind: "acg", result });

beforeEach(() => {
  vi.stubGlobal("ResizeObserver", ResizeObserverStub);
  __resetAiSnapshots();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AcgPanel · 缺参数 fail-closed", () => {
  it("缺经纬度/时刻时显式「未取数」且不画图", () => {
    const { container } = render(<AcgPanel chart={chartWith({ acg: DATA })} dateStr={birthProps.dateStr} timeStr={birthProps.timeStr} zone={birthProps.zone} />);
    expect(screen.getAllByText(/未取数/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/经度/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/纬度/).length).toBeGreaterThan(0);
    expect(container.querySelector(".horosa-acg-d3-map svg")).toBeNull();
  });

  it("参数齐全但 chart 未携带后端 ACG 响应 → 未取数并说明需后端，不画图", () => {
    const { container } = render(<AcgPanel chart={chartWith({})} {...birthProps} />);
    expect(screen.getAllByText(/未取数/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/实时计算/).length).toBeGreaterThan(0);
    expect(container.querySelector(".horosa-acg-d3-map svg")).toBeNull();
    expect(collectAiSnapshots().some((s) => s.id === "acg.map")).toBe(false);
  });
});

/** 日界线切分段数（与 vendored splitAtDateline 同判据：|Δlon| > 180 即断开；单点不成段）。 */
function datelineSegments(points: { lat: number; lon: number }[]): number {
  let segs = 0;
  let cur = 0;
  let prev: { lat: number; lon: number } | null = null;
  for (const p of points) {
    if (prev && Math.abs(p.lon - prev.lon) > 180) {
      if (cur > 1) segs += 1;
      cur = 0;
    }
    cur += 1;
    prev = p;
  }
  if (cur > 1) segs += 1;
  return segs;
}

describe("AcgPanel · 真实线数值渲染", () => {
  it("绘制世界地图与真实行星线（路径与 d3 投影逐值一致、条数与四线切分吻合）", () => {
    const { container } = render(<AcgPanel chart={chartWith({ acg: DATA })} {...birthProps} />);
    expect(container.querySelector(".horosa-acg-d3-map svg")).not.toBeNull();
    const paths = Array.from(container.querySelectorAll(".acg-lines path")) as SVGPathElement[];

    // 与 vendored AcgD3Map 同口径：equirect + fitSize([960,480], Sphere)（jsdom 宿主宽高为 0 → 回退 960×480）
    const projection = d3.geoEquirectangular().fitSize([960, 480], { type: "Sphere" } as any);
    const path = d3.geoPath(projection);
    const sun = DATA.planets.Sun;
    const icPath = path({ type: "LineString", coordinates: [[sun.lines.ic.lon, -85], [sun.lines.ic.lon, 85]] } as any);
    const ds = paths.map((p) => p.getAttribute("d"));
    expect(ds).toContain(icPath);

    // 条数 = Σ 每体(MC/IC 各 1 条 + 升/降曲线按日界线切分的段数)
    const expected = Object.values(DATA.planets as Record<string, any>).reduce((n: number, p: any) => {
      const asc = Array.isArray(p.lines?.asc) ? p.lines.asc : [];
      const desc = Array.isArray(p.lines?.desc) ? p.lines.desc : [];
      const mc = typeof p.lines?.mc?.lon === "number" ? 1 : 0;
      const ic = typeof p.lines?.ic?.lon === "number" ? 1 : 0;
      return n + mc + ic + datelineSegments(asc) + datelineSegments(desc);
    }, 0);
    // 每条线 = 描边 casing + 彩线两条 path（原版 stroke() 的 casing 口径）
    expect(paths.length).toBe(expected * 2);
    expect(sun.lines.asc.length).toBeGreaterThan(100);
  });

  it("线表/解读落在真实数值上（MC/IC 经度 + 升落锚点 + 解读文案）", () => {
    render(<AcgPanel chart={chartWith({ acg: DATA })} {...birthProps} />);
    const sunMc = DATA.planets.Sun.lines.mc.lon as number;
    const expectText = `${Math.abs(sunMc).toFixed(2)}°${sunMc >= 0 ? "E" : "W"}`;
    expect(screen.getAllByText(new RegExp(expectText.replace(".", "\\."))).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/太阳/).length).toBeGreaterThan(0);
    // 线表下方正文即随包 interpretations.zh 的原版文案（getInterp = "中天:" + 原版单元格文本）
    const interpText = (oracle as any).interpTables.PLANET_ANGLE.Sun.MC as string;
    expect(interpText.length).toBeGreaterThan(0);
    const head = interpText.slice(0, 12);
    expect(screen.getAllByText((text) => text.includes(head), { exact: false }).length).toBeGreaterThan(0);
  });

  it("AI 快照注册 acg.map（真实响应驱动，非示例文本）", () => {
    render(<AcgPanel chart={chartWith({ acg: DATA })} {...birthProps} />);
    const snap = collectAiSnapshots().find((s) => s.id === "acg.map");
    expect(snap).toBeTruthy();
    expect(snap!.text).toContain("【占星地图】");
    const sunMc = DATA.planets.Sun.lines.mc.lon as number;
    expect(snap!.text).toContain(`${Math.abs(sunMc).toFixed(2)}°${sunMc >= 0 ? "E" : "W"}`);
  });

  it("落点分析：无后端落点响应时显式未取数（不伪造命中）", async () => {
    const { container } = render(<AcgPanel chart={chartWith({ acg: DATA })} {...birthProps} />);
    const svg = container.querySelector(".horosa-acg-d3-map svg")!;
    svg.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 100, clientY: 100 }));
    await waitFor(() => expect(screen.getAllByText(/目标点/).length).toBeGreaterThan(0));
    expect(screen.getAllByText(/落点/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/未取数/).length).toBeGreaterThan(0);
  });
});

describe("AcgPanel · 原生端点 /location/acg 取数", () => {
  beforeEach(() => {
    (window as any).__TAURI_INTERNALS__ = {};
  });
  afterEach(() => {
    delete (window as any).__TAURI_INTERNALS__;
    nativeInvoke.mockReset();
    nativeInvoke.mockImplementation(async (_cmd: string, _args?: any) => ({ ResultCode: 0, Result: {} as any }));
  });

  it("宿主无响应时按原版 genParams 调原生端点，并用真实响应画线/注册快照", async () => {
    nativeInvoke.mockImplementation(async (cmd: string, args: any) => {
      expect(cmd).toBe("universal_backend_rpc");
      expect(args.endpoint).toBe("/location/acg");
      expect(args.payload.date).toBe(birthProps.dateStr.replace(/-/g, "/"));
      expect(args.payload.time).toBe(birthProps.timeStr);
      expect(args.payload.zone).toBe(birthProps.zone);
      // 原版字段口径：经纬度为 '39n54' 这类方向串（ACGraph 的 GeoPos 口径）
      expect(String(args.payload.lat)).toMatch(/^\d+n?\d*/);
      expect(String(args.payload.lon)).toMatch(/^\d+[ew]\d+$/);
      return { ResultCode: 0, Result: DATA, completeAcgAvailable: false };
    });
    const { container } = render(<AcgPanel chart={chartWith({})} {...birthProps} />);
    await waitFor(() => expect(container.querySelector(".horosa-acg-d3-map svg")).not.toBeNull());
    expect(nativeInvoke).toHaveBeenCalledTimes(1);
    // 线表落在真实数值上 + AI 快照仅在真实响应时注册
    const sunMc = DATA.planets.Sun.lines.mc.lon as number;
    const expectText = `${Math.abs(sunMc).toFixed(2)}°${sunMc >= 0 ? "E" : "W"}`;
    expect(screen.getAllByText(new RegExp(expectText.replace(".", "\\."))).length).toBeGreaterThan(0);
    await waitFor(() => {
      const snapshot = collectAiSnapshots().find((item) => item.id === "acg.map");
      expect(snapshot?.text).toContain("【占星地图】");
      expect(snapshot?.text).toContain(expectText);
    });
  });

  it("原生端点报错 → 显式「未取数」并给出失败原因，不画图、不注册快照", async () => {
    nativeInvoke.mockImplementation(async () => {
      throw new Error("Swiss Ephemeris body 15: ephemeris file not found");
    });
    const { container } = render(<AcgPanel chart={chartWith({})} {...birthProps} />);
    await waitFor(() => expect(screen.getAllByText(/取数失败/).length).toBeGreaterThan(0));
    expect(screen.getAllByText(/未取数/).length).toBeGreaterThan(0);
    expect(screen.getByText(/Swiss Ephemeris body 15/)).toBeTruthy();
    expect(container.querySelector(".horosa-acg-d3-map svg")).toBeNull();
    expect(collectAiSnapshots().some((s) => s.id === "acg.map")).toBe(false);
  });

  it("宿主已携带真实响应时不再重复请求原生端点", () => {
    render(<AcgPanel chart={chartWith({ acg: DATA })} {...birthProps} />);
    expect(nativeInvoke).not.toHaveBeenCalled();
  });
});

describe("AcgPanel · 落点分析端点 /location/acgpoint", () => {
  // 真值形态取自 acg-original-source-oracle.json 的 pointReport 口径（hits/relocAngles）
  const POINT = {
    lat: 39.9,
    lon: 116.4,
    orb: 2,
    hits: [
      { planet: "Sun", angle: "ASC", orb: 1.06 },
      { planet: "Moon", angle: "MC", orb: 1.75 },
    ],
    relocAngles: { Asc: 284.928, MC: 218.979 },
  };

  beforeEach(() => {
    (window as any).__TAURI_INTERNALS__ = {};
  });
  afterEach(() => {
    delete (window as any).__TAURI_INTERNALS__;
    nativeInvoke.mockReset();
    nativeInvoke.mockImplementation(async (_cmd: string, _args?: any) => ({ ResultCode: 0, Result: {} as any }));
  });

  it("点击地图按原版默认（orb=2、hsys=placidus）调原生端点，并以真实响应渲染命中", async () => {
    nativeInvoke.mockImplementation(async (_cmd: string, args: any) => {
      if (args.endpoint === "/location/acg") return { ResultCode: 0, Result: DATA };
      if (args.endpoint === "/location/acgpoint") {
        expect(args.payload.orb).toBe(2);
        expect(args.payload.hsys).toBe("placidus");
        expect(typeof args.payload.clickLat).toBe("number");
        expect(typeof args.payload.clickLon).toBe("number");
        expect(args.payload.date).toBe(birthProps.dateStr.replace(/-/g, "/"));
        return { ResultCode: 0, Result: POINT, completeAcgAvailable: false };
      }
      throw new Error(`unexpected endpoint ${args.endpoint}`);
    });
    const { container } = render(<AcgPanel chart={chartWith({})} {...birthProps} />);
    await waitFor(() => expect(container.querySelector(".horosa-acg-d3-map svg")).not.toBeNull());
    container.querySelector(".horosa-acg-d3-map svg")!.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 200, clientY: 160 }));
    await waitFor(() => expect(nativeInvoke.mock.calls.some((call) => (call[1] as any)?.endpoint === "/location/acgpoint")).toBe(true));
    await waitFor(() => expect(screen.getAllByText((t) => t.includes("此地命中 2 条行星线")).length).toBeGreaterThan(0));
    // 命中行的真实数值（太阳 ASC 偏差 1.06）在表内
    expect(screen.getAllByText((t) => t.includes("1.06")).length).toBeGreaterThan(0);
  });

  it("落点端点失败 → 该块显式未取数并给出原因，不伪造命中", async () => {
    nativeInvoke.mockImplementation(async (_cmd: string, args: any) => {
      if (args.endpoint === "/location/acg") return { ResultCode: 0, Result: DATA };
      throw new Error("acgpoint 端点未就绪");
    });
    const { container } = render(<AcgPanel chart={chartWith({})} {...birthProps} />);
    await waitFor(() => expect(container.querySelector(".horosa-acg-d3-map svg")).not.toBeNull());
    container.querySelector(".horosa-acg-d3-map svg")!.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 200, clientY: 160 }));
    await waitFor(() => expect(screen.getAllByText((t) => t.includes("acgpoint 端点未就绪")).length).toBeGreaterThan(0));
    expect(screen.queryAllByText((t) => t.includes("此地命中")).length).toBe(0);
  });

  it("非原生环境点击不发起落点请求（保持「未取数」语义）", async () => {
    delete (window as any).__TAURI_INTERNALS__;
    const { container } = render(<AcgPanel chart={chartWith({ acg: DATA })} {...birthProps} />);
    container.querySelector(".horosa-acg-d3-map svg")!.dispatchEvent(new MouseEvent("click", { bubbles: true, clientX: 200, clientY: 160 }));
    await waitFor(() => expect(screen.getAllByText((t) => t.includes("目标点")).length).toBeGreaterThan(0));
    expect(nativeInvoke).not.toHaveBeenCalled();
    expect(screen.getAllByText(/未取数/).length).toBeGreaterThan(0);
  });
});

describe("AcgPanel · 世运事件端点 /location/acgevent", () => {
  // 回包口径取自 Rust acg_endpoint_routing_tests（kind/jd/date/time/zone 五键，date 为时区钟面）
  const EVENT = { kind: "aries_ingress", jd: 2461121.417, date: "2026/03/20", time: "21:45:12", zone: "+00:00" };

  beforeEach(() => {
    (window as any).__TAURI_INTERNALS__ = {};
  });
  afterEach(() => {
    delete (window as any).__TAURI_INTERNALS__;
    nativeInvoke.mockReset();
    nativeInvoke.mockImplementation(async (_cmd: string, _args?: any) => ({ ResultCode: 0, Result: {} as any }));
  });

  it("选择事件后按原版口径调原生端点，命中即渲染真实事件日期/时刻", async () => {
    nativeInvoke.mockImplementation(async (cmd: string, args: any) => {
      expect(cmd).toBe("universal_backend_rpc");
      expect(args.endpoint).toBe("/location/acgevent");
      expect(args.payload).toMatchObject({
        kind: "aries_ingress", direction: "next", fromDate: "1900/01/01", zone: "+00:00",
      });
      return { ResultCode: 0, Result: EVENT, completeAcgAvailable: false };
    });
    render(<AcgPanel chart={chartWith({ acg: DATA })} {...birthProps} />);
    fireEvent.change(screen.getByLabelText("世运事件种类"), { target: { value: "aries_ingress" } });
    const box = await screen.findByLabelText("世运事件结果");
    // 命中渲染端点返回的真值（不显示任何本地推算日期）
    expect(box.textContent).toContain("2026/03/20");
    expect(box.textContent).toContain("21:45:12");
    expect(box.textContent).toContain("2461121.417");
    expect(box.textContent).toContain("春分入境");
  });

  it("{err:'not found'} → 显式未命中提示，不显示任何日期", async () => {
    nativeInvoke.mockImplementation(async () => ({ ResultCode: 0, Result: { err: "not found" }, completeAcgAvailable: false }));
    render(<AcgPanel chart={chartWith({ acg: DATA })} {...birthProps} />);
    fireEvent.change(screen.getByLabelText("世运事件种类"), { target: { value: "newmoon" } });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("未命中");
    expect(alert.textContent).toContain("无该世运事件");
    expect(screen.queryByLabelText("世运事件结果")).toBeNull();
    // 未命中时只出现请求用的本命日期（1900/01/01），绝不出现端点口径的替代日期
    expect(alert.textContent).not.toMatch(/20\d\d\/\d\d\/\d\d/);
    expect(alert.textContent).not.toContain("JD ");
  });

  it("端点失败 → 显式失败原因 + 未取数，不显示日期", async () => {
    nativeInvoke.mockImplementation(async () => {
      throw new Error("swe_sol_eclipse_when_glob: ephemeris file not found");
    });
    render(<AcgPanel chart={chartWith({ acg: DATA })} {...birthProps} />);
    fireEvent.change(screen.getByLabelText("世运事件种类"), { target: { value: "solar_eclipse" } });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("取数失败");
    expect(alert.textContent).toContain("ephemeris file not found");
    expect(screen.queryByLabelText("世运事件结果")).toBeNull();
    expect(document.body.textContent).not.toMatch(/\d{4}\/\d{2}\/\d{2}/);
  });

  it("网页本地服务不可达时不发起 Tauri 调用，也不伪造世运日期", async () => {
    delete (window as any).__TAURI_INTERNALS__;
    const originalFetch = globalThis.fetch;
    globalThis.fetch = vi.fn(async () => {
      throw new Error("connect ECONNREFUSED 127.0.0.1:8090");
    }) as any;
    try {
      render(<AcgPanel chart={chartWith({ acg: DATA })} {...birthProps} />);
      fireEvent.change(screen.getByLabelText("世运事件种类"), { target: { value: "fullmoon" } });
      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toMatch(/ECONNREFUSED|Failed to fetch|取数/);
      expect(nativeInvoke).not.toHaveBeenCalled();
      expect(screen.queryByLabelText("世运事件结果")).toBeNull();
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it("回包缺 date/time/jd → 未取数，不以残缺结构渲染日期", async () => {
    nativeInvoke.mockImplementation(async () => ({ ResultCode: 0, Result: { kind: "newmoon", date: "2026/03/19" }, completeAcgAvailable: false }));
    render(<AcgPanel chart={chartWith({ acg: DATA })} {...birthProps} />);
    fireEvent.change(screen.getByLabelText("世运事件种类"), { target: { value: "newmoon" } });
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("暂未取到该事件时刻");
    expect(screen.queryByLabelText("世运事件结果")).toBeNull();
  });
});


describe("ACG · shared presentation contract", () => {
  it("keeps birth summary in a row and uses theme-aware event controls", () => {
    const { container } = render(<AcgPanel {...birthProps} />);
    const summary = container.querySelector(".acg-birth");
    expect(summary?.getAttribute("data-slot")).toBe("card");
    expect(summary?.className).toContain("flex-row");
    expect(screen.getByRole("combobox", {name: "世运事件种类"}).getAttribute("data-solid-glass")).toBe("field");
  });
});
