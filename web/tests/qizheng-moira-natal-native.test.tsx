import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

/**
 * 七政本命 step1（原生 qizheng/natal）面板接线。
 *
 * 闸门口径（严禁造假）：
 * 1. 原生端 + 出生时刻/坐标齐全 → 星曜黄经/宿度/落宫/行度显示**真实值**，并自报口径；
 * 2. 神煞 / 四柱由原生算法真实交付并驱动 Moira 喜格/忌格实算；庙旺/化曜仍未交付，
 *    必须继续显示「未取数」；**无神煞/四柱时也必须显示「未取数」**，不回落固定清单；
 * 3. 非原生端不取数、RPC 失败 → 显式原因 + 全部未取数，绝不画近似盘。
 */
const mocks = vi.hoisted(() => ({
  invoke: vi.fn(async (_cmd: string, _args?: any): Promise<any> => ({ ResultCode: 0, Result: {} })),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));

import { QiZhengMoiraPanel } from "../src/renderers/qizheng/QiZhengMoiraPanel";

function natalEnvelope(overrides: Record<string, any> = {}) {
  const planets = [
    { id: "Sun", name: "太陽", label: "日", fullName: "太阳", longitude: 152.3456, latitude: 0.1, speed: 1.0146, motion: "顺行", retrograde: false, mansionName: "翼", mansion: "翼火 12.34°", mansionDegree: 12.34, signChinese: "鶉尾", signDegreeText: "02°20'44\"", mansionNameTraditional: "翼" },
    { id: "Moon", name: "太陰", label: "月", fullName: "太阴", longitude: 71.2345, latitude: -2.5, speed: 13.176, motion: "顺行", retrograde: false, mansionName: "觜", mansion: "觜火 05.12°", mansionDegree: 5.12, signChinese: "實沈", signDegreeText: "11°14'04\"" },
    { id: "Mercury", name: "水星", label: "水", fullName: "水星", longitude: 168.9, latitude: 1.2, speed: -0.42, motion: "逆行", retrograde: true, mansionName: "張", mansion: "張月 03.90°", mansionDegree: 3.9 },
    { id: "Venus", name: "金星", label: "金", fullName: "金星", longitude: 200.5, latitude: 2.0, speed: 1.2, motion: "顺行", retrograde: false, mansionName: "角", mansion: "角木 20.10°", mansionDegree: 20.1 },
    { id: "Mars", name: "火星", label: "火", fullName: "火星", longitude: 95.3, latitude: -1.1, speed: 0.6, motion: "顺行", retrograde: false, mansionName: "井", mansion: "井木 00.02°", mansionDegree: 0.02 },
    { id: "Jupiter", name: "木星", label: "木", fullName: "木星", longitude: 310.7, latitude: 0.9, speed: -0.1, motion: "逆行", retrograde: true, mansionName: "危", mansion: "危月 07.35°", mansionDegree: 7.35 },
    { id: "Saturn", name: "土星", label: "土", fullName: "土星", longitude: 233.4, latitude: 1.8, speed: 0.05, motion: "顺行", retrograde: false, mansionName: "氐", mansion: "氐土 08.38°", mansionDegree: 8.38 },
    { id: "Rahu", name: "羅睺", label: "罗", fullName: "罗睺", longitude: 15.0, latitude: -1.0, speed: 0, motion: "顺行", retrograde: false, mansionName: "壁", mansion: "壁水 05.85°", mansionDegree: 5.85 },
    { id: "Ketu", name: "計都", label: "计", fullName: "计都", longitude: 195.0, latitude: 1.0, speed: 0, motion: "顺行", retrograde: false, mansionName: "軫", mansion: "軫水 04.28°", mansionDegree: 4.28 },
    { id: "DarkMoon", name: "月孛", label: "孛", fullName: "月孛", longitude: 88.1, latitude: 3.0, speed: 0, motion: "顺行", retrograde: false, mansionName: "參", mansion: "參水 03.42°", mansionDegree: 3.42 },
    { id: "PurpleClouds", name: "紫氣", label: "炁", fullName: "紫炁", longitude: 250.2, latitude: -0.6, speed: 0, motion: "顺行", retrograde: false, mansionName: "心", mansion: "心月 00.44°", mansionDegree: 0.44 },
  ];
  return {
    ResultCode: 0,
    completeQizhengNatalAvailable: false,
    Result: {
      source: "swiss-ephemeris-2.10.03:swe_calc_ut",
      zodiac: "tropical",
      houseSystem: "placidus",
      ayanamsa: { valueDeg: 23.4712, model: "tang-epoch-linear" },
      jd: 2446306.29,
      mansionSystem: "kinastro-original-static",
      chart: {
        julianDay: 2446306.29,
        ascendant: 109.81,
        ascendantText: "109.81°",
        midheaven: 300.2,
        midheavenText: "300.20°",
        liming: 86.33,
        limingText: "86.33°",
        solarMonth: 8,
        hourBranch: 1,
        hourBranchName: "丑",
        mingGongBranch: 3,
        mingGongBranchName: "卯",
        fixedStarSu28: [],
      },
      planets,
      houses: [],
      // 原生算法真实交付（与 rust/horosa-qizheng 对 1985-08-26 02:55 +08:00
      // 的输出一致）：四柱 乙丑/甲申/丁酉/辛丑；命宫未支的 7 条神煞。
      bazi: {
        year_stem: 1, year_branch: 1, month_stem: 0, month_branch: 8,
        day_stem: 3, day_branch: 9, hour_stem: 7, hour_branch: 1,
        year_pillar: "乙丑", month_pillar: "甲申", day_pillar: "丁酉", hour_pillar: "辛丑",
      },
      shensha: {
        items: [
          { name: "大耗", branch: 7, branchName: "未", category: "凶", source: "地支" },
          { name: "闌干", branch: 7, branchName: "未", category: "凶", source: "地支" },
          { name: "歲破", branch: 7, branchName: "未", category: "凶", source: "地支" },
          { name: "月空", branch: 7, branchName: "未", category: "凶", source: "地支" },
          { name: "豹尾", branch: 7, branchName: "未", category: "凶", source: "地支" },
          { name: "地解", branch: 7, branchName: "未", category: "吉", source: "地支" },
          { name: "絕", branch: 7, branchName: "未", category: "中", source: "納音" },
        ],
        branchMap: { 未: ["大耗", "闌干", "歲破", "月空", "豹尾", "地解", "絕"] },
      },
      warnings: [],
      pendingFields: ["dignity", "huayao", "pattern", "dasha"],
      ...overrides,
    },
  };
}

/** 在默认原生盘上把太阳/金星改到同一宫（戌），用于验证四柱月支驱动 Moira 命中。 */
function drivenEnvelope() {
  const base = natalEnvelope();
  return {
    ...base,
    Result: {
      ...base.Result,
      planets: base.Result.planets.map((planet: any) => {
        if (planet.id === "Sun") {
          return { ...planet, longitude: 10, signChinese: "戌宮(降婁)", signDegreeText: "10°00'00\"" };
        }
        if (planet.id === "Venus") {
          return { ...planet, longitude: 12, signChinese: "戌宮(降婁)", signDegreeText: "12°00'00\"" };
        }
        return planet;
      }),
    },
  };
}

const PARAMS = {
  date: "1985-08-26",
  time: "02:55:00",
  zone: "+08:00",
  latitude: 22.3193,
  longitude: 114.1694,
  gender: "male",
};

function renderPanel(params: any = PARAMS) {
  return render(
    <QiZhengMoiraPanel rootValue={{ params }} value={{ params }} params={params} />,
  );
}

function openStars() {
  fireEvent.click(screen.getByRole("tab", { name: "星度" }));
}

beforeEach(() => {
  mocks.invoke.mockReset();
  mocks.invoke.mockImplementation(async () => natalEnvelope());
  delete (window as any).__TAURI_INTERNALS__;
});

describe("七政本命 step1：原生 qizheng/natal 面板接线", () => {
  it("原生端取数后：黄经/宿度/落宫/行度显示真实值，并自报口径", async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    renderPanel();
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
    expect(mocks.invoke).toHaveBeenCalledWith("universal_backend_rpc", {
      endpoint: "qizheng/natal",
      payload: PARAMS,
    });
    // 星度页签：真实黄经（太阳 152.35°）、宿度、行度（行度由真实速度分档：顺/逆）
    openStars();
    const table = document.querySelector(".qizheng-data-table") as HTMLElement;
    expect(table.textContent).toContain("152.35");
    expect(table.textContent).toContain("翼火 12.34°");
    expect(table.textContent).toContain("顺");
    expect(table.textContent).toContain("逆");
    // 正负速度必须如实体现（水星 -0.42°/日 → 逆）
    expect(table.textContent).toContain("-0.420°");
  });

  it("原生神煞/四柱真实值显示，并驱动 Moira 命中（神煞忌曜 + 四柱月支）", async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    mocks.invoke.mockImplementation(async () => drivenEnvelope());
    renderPanel();
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());

    // 概览：本命四柱直接来自原生回包（乙丑/甲申/丁酉/辛丑）
    expect(screen.getByText("乙丑 甲申 丁酉 辛丑")).toBeTruthy();

    // 神煞页：真实分宫神煞（命宫未支），不再显示「未取数」或固定示例
    fireEvent.click(screen.getByRole("tab", { name: "神煞" }));
    expect(screen.getByText("大耗")).toBeTruthy();
    expect(screen.getByText("地解")).toBeTruthy();
    expect(screen.queryByText(/未取数（缺真实神煞数据/)).toBeNull();

    // 格局：月柱甲申（申）＋日金同宫 → 四柱驱动「白虎从驾」（正式 DSL 命中）。
    // 近似提示（命临忌曜等）与星阙一致，不进「政余格局」正式清单。
    fireEvent.click(screen.getByRole("tab", { name: "格局" }));
    expect(screen.getByText("政余格局")).toBeTruthy();
    expect(screen.getAllByText(/白虎从驾/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/命临忌曜/)).toBeNull();

    // 庙旺仍未交付（庙/垣/殿/旺/落/陷不得因黄经真实而点亮）
    openStars();
    const table = document.querySelector(".qizheng-data-table") as HTMLElement;
    expect(table.textContent).toMatch(/未取数/);
    for (const badge of ["庙", "垣", "殿", "旺", "落", "陷"]) {
      const cells = Array.from(table.querySelectorAll(".qizheng-badge")).map((el) => el.textContent);
      expect(cells).not.toContain(badge);
    }
  });

  it("无神煞/四柱时仍显示未取数；庙旺仍未交付", async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    mocks.invoke.mockImplementation(async () =>
      natalEnvelope({ bazi: null, shensha: { items: [], branchMap: {} } }));
    renderPanel();
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());

    // 概览四柱：无真值即未取数（不编造干支）
    const baziCell = screen.getByText("本命四柱").parentElement as HTMLElement;
    expect(baziCell.textContent).toContain("未取数");

    // 神煞页：无真值即未取数
    fireEvent.click(screen.getByRole("tab", { name: "神煞" }));
    expect(screen.getByText(/未取数（缺真实神煞数据/)).toBeTruthy();

    // 庙旺仍未交付
    openStars();
    const table = document.querySelector(".qizheng-data-table") as HTMLElement;
    expect(table.textContent).toMatch(/未取数/);
    for (const badge of ["庙", "垣", "殿", "旺", "落", "陷"]) {
      const cells = Array.from(table.querySelectorAll(".qizheng-badge")).map((el) => el.textContent);
      expect(cells).not.toContain(badge);
    }
  });

  it("非原生环境不取数，全部显示未取数（不画近似盘）", async () => {
    renderPanel();
    openStars();
    expect(mocks.invoke).not.toHaveBeenCalled();
    const table = document.querySelector(".qizheng-data-table") as HTMLElement;
    expect(table.textContent).toMatch(/未取数/);
    expect(screen.queryByLabelText("七政本命盘已取数")).toBeNull();
  });

  it("RPC 失败时给出显式原因，且不渲染任何星曜读数", async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    mocks.invoke.mockRejectedValue(new Error("Swiss ephemeris data unavailable"));
    renderPanel();
    const banner = await screen.findByLabelText("七政本命取数失败");
    expect(banner.textContent).toContain("Swiss ephemeris data unavailable");
    expect(banner.textContent).toMatch(/缺失项显示「未取数」/);
    openStars();
    const table = document.querySelector(".qizheng-data-table") as HTMLElement;
    expect(table.textContent).toMatch(/未取数/);
  });

  it("出生时刻/坐标不全时不发请求（fail-closed）", async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    renderPanel({ date: "1985-08-26", time: "02:55:00", zone: "+08:00" });
    openStars();
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
});
