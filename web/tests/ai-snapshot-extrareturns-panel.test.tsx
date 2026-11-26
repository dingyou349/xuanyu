/**
 * `extrareturns` 端到端测试（task-20 收尾）：只读三体返照面板 → 真实原生结果 → AI 快照落库。
 *
 * 覆盖：
 *  1) 三体真实回包齐全 → 面板渲染真实日期/逆行三过，并写入 'extrareturns' 快照（含原版段头 [多重回归] 与三体行）；
 *  2) 缺体（木星失败）→ 快照保留成功的土星和月交；
 *  3) 纯浏览器（isTauri=false）→ 请求真实服务并写入快照。
 *
 * 原生桥按测试惯例 mock：`invokeRustBackend` 只回放真实形状的瑞士星历回包（不含近似/占位）。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

const invokeRustBackend = vi.fn();
let tauri = true;

vi.mock("../src/platform/tauriBridge", () => ({
  isTauri: () => tauri,
  invokeRustBackend: (...args: any[]) => invokeRustBackend(...args),
  invokeUniversalBackendRpc: (...args: any[]) => invokeRustBackend(...args),
  calculateChartNative: vi.fn(),
}));

import { AstroExtraReturnsOriginalPanel } from "../src/direction/AstroExtraReturnsOriginalPanel";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

const passes = (year: number) => [
  { pass: 1, date: `${year}-03-04`, time: "08:12:00", retrograde: false, jd: 2460000.1 },
  { pass: 2, date: `${year}-07-11`, time: "19:40:00", retrograde: true, jd: 2460120.2 },
  { pass: 3, date: `${year}-11-28`, time: "02:05:00", retrograde: false, jd: 2460240.3 },
];

const bodyResult = (body: string, natalLon: number, base: number) => ({
  body,
  natalLon,
  returns: Array.from({ length: 5 }, (_, i) => ({
    which: i + 1,
    date: `${base + i * 29}-06-1${i}`,
    time: `1${i}:2${i}:0${i}`,
    jd: 2460000 + i * 29,
    estimated: false,
    passes: i === 1 ? passes(base + i * 29) : [{ pass: 1, date: `${base + i * 29}-06-1${i}`, time: "10:00:00", retrograde: false, jd: 2460000 + i * 29 }],
  })),
});

const NATAL = {
  params: {
    birth: "1990-01-01 12:00:00",
    date: "1990/01/01",
    time: "12:00:00",
    zone: "+08:00",
    lat: 31.23,
    lon: 121.47,
    hsys: 0,
    zodiacal: 0,
  },
  result: {
    chart: {
      objects: [{ id: "Sun", lon: 280.1 }, { id: "Moon", lon: 120.4 }],
      houses: [{ id: "House1", lon: 15.0 }],
    },
  },
  paramsSnapshot: {},
};

const CHART = { params: NATAL.params, result: NATAL.result };

function mockBodies(handlers: Partial<Record<string, any>> = {}) {
  invokeRustBackend.mockImplementation((command: string, payload: any) => {
    const body = payload?.params?.body;
    if (handlers[body] === undefined) {
      return Promise.resolve(
        body === "Saturn"
          ? bodyResult("Saturn", 300.123, 2020)
          : body === "Jupiter"
            ? bodyResult("Jupiter", 15.5, 2021)
            : bodyResult("Node", 12.75, 2022),
      );
    }
    const handler = handlers[body];
    return typeof handler === "function" ? handler() : Promise.resolve(handler);
  });
}

beforeEach(() => {
  __resetTechniqueSnapshots();
  localStorage.clear();
  invokeRustBackend.mockReset();
  tauri = true;
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("extrareturns · 三体只读面板 → 快照落库", () => {
  it("三体真实回包齐全 → 渲染真实日期/逆行三过，并写入 'extrareturns' 快照", async () => {
    mockBodies();
    render(<AstroExtraReturnsOriginalPanel chart={CHART} chartParams={NATAL.params} />);

    await waitFor(() => expect(screen.getByLabelText("多重回归结果")).toBeTruthy());
    // 真实回包字段（土星首回日期 + 第二回的逆行三过）：正文由多元素拼装，故整卡文本比对
    const tableText = (screen.getByLabelText("多重回归结果") as HTMLElement).textContent || "";
    expect(tableText).toContain("2020-06-10");
    expect(tableText).toContain("2049-07-11");
    expect(tableText).toContain("共 3 过 · 首过");
    expect(tableText).toContain("第 2 过（逆）");

    await waitFor(() => {
      const pending = loadTechniqueSnapshot("extrareturns");
      expect(pending?.content).toContain("[多重回归]");
    });
    const record = loadTechniqueSnapshot("extrareturns");
    expect(record?.module).toBe("extrareturns");
    expect(record?.content).toContain("[多重回归]");
    expect(record?.content).toContain("土星返照");
    expect(record?.content).toContain("木星返照");
    expect(record?.content).toContain("月交返照");
    // 三体各 5 回 → 正文含 15 条「第N回」日期串
    expect((record?.content.match(/第\d回/g) || []).length).toBeGreaterThanOrEqual(15);
    // 严禁占位/未定义
    expect(record?.content).not.toMatch(/undefined|NaN|示例|占位/);

    // 三次原生调用（三体串行）且都打在 planetreturn 上
    expect(invokeRustBackend).toHaveBeenCalledTimes(3);
    for (const call of invokeRustBackend.mock.calls) {
      expect(call[0]).toBe("astro_predictive_native");
      expect(call[1].method).toBe("planetreturn");
      expect(call[1].params.count).toBe(5);
    }
  });

  it("木星失败时，快照保留成功的土星和月交结果", async () => {
    // 先写入一份旧快照
    localStorage.setItem(
      "horosa.ai.snapshot.module.v1.extrareturns",
      JSON.stringify({ module: "extrareturns", content: "OLD_CONTENT", savedAt: 1, meta: { tab: "extrareturns" } }),
    );
    mockBodies({ Jupiter: () => Promise.reject(new Error("原生瑞士星历不可用")) });
    render(<AstroExtraReturnsOriginalPanel chart={CHART} chartParams={NATAL.params} />);

    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalledTimes(3));
    expect(screen.getByLabelText("多重回归结果")).toBeTruthy();
    await waitFor(() => expect(loadTechniqueSnapshot("extrareturns")?.content).toContain("土星返照"));
    expect(loadTechniqueSnapshot("extrareturns")?.content).toContain("月交返照");
    expect(loadTechniqueSnapshot("extrareturns")?.content).not.toContain("木星返照");
  });

  it("纯浏览器（isTauri=false）→ 同样请求真实服务并写真实快照", async () => {
    tauri = false;
    mockBodies();
    render(<AstroExtraReturnsOriginalPanel chart={CHART} chartParams={NATAL.params} />);

    await waitFor(() => expect(invokeRustBackend).toHaveBeenCalledTimes(3));
    // 快照在三次原生回包齐全后才异步落库，全量并发时可能晚于调用计数一帧；
    // 用 waitFor 等落库，避免 2026-10-22 全量跑中观察到的偶发失败。
    await waitFor(() => expect(loadTechniqueSnapshot("extrareturns")).toBeTruthy());
  });
});

