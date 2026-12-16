import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({ invoke: vi.fn(async (_cmd: string, _args?: any): Promise<any> => ({ ResultCode: 0, Result: {} })) }));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));

import { QiZhengMoiraPanel } from "../src/renderers/qizheng/QiZhengMoiraPanel";

const PARAMS = { date: "1985-08-26", time: "02:55:00", zone: "+08:00", latitude: 22.3193, longitude: 114.1694, gender: "male" };
const BASE_PLANETS = [
  { id: "Sun", name: "太陽", label: "日", fullName: "太阳", longitude: 152.3456, latitude: 0.1, speed: 1.0146, motion: "顺行", retrograde: false, mansionName: "翼", mansion: "翼火 12.34°", mansionDegree: 12.34, signChinese: "鶉尾", signDegreeText: "02°20'44\"", mansionNameTraditional: "翼" },
  { id: "Moon", name: "太陰", label: "月", fullName: "太阴", longitude: 71.2345, latitude: -2.5, speed: 13.176, motion: "顺行", retrograde: false, mansionName: "觜", mansion: "觜火 05.12°", mansionDegree: 5.12, signChinese: "實沈", signDegreeText: "11°14'04\"" },
  { id: "Mercury", name: "水星", label: "水", fullName: "水星", longitude: 168.9, latitude: 1.2, speed: -0.42, motion: "逆行", retrograde: true, mansionName: "張", mansion: "張月 03.90°", mansionDegree: 3.9 },
  { id: "Venus", name: "金星", label: "金", fullName: "金星", longitude: 200.5, latitude: 2.0, speed: 1.2, motion: "顺行", retrograde: false, mansionName: "角", mansion: "角木 20.10°", mansionDegree: 20.1 },
  { id: "Mars", name: "火星", label: "火", fullName: "火星", longitude: 95.3, latitude: -1.1, speed: 0.6, motion: "顺行", retrograde: false, mansionName: "井", mansion: "井木 00.02°", mansionDegree: 0.02 },
  { id: "Jupiter", name: "木星", label: "木", fullName: "木星", longitude: 310.7, latitude: 0.9, speed: -0.1, motion: "逆行", retrograde: true, mansionName: "危", mansion: "危月 07.35°", mansionDegree: 7.35 },
  { id: "Saturn", name: "土星", label: "土", fullName: "土星", longitude: 233.4, latitude: 1.8, speed: 0.05, motion: "顺行", retrograde: false, mansionName: "氐", mansion: "氐土 08.38°", mansionDegree: 8.38 },
];
const EXTRA_BODIES = [
  { id: "Rahu", name: "羅睺", label: "罗", fullName: "罗睺", longitude: 15.0, latitude: -1.0, speed: 0, motion: "顺行", retrograde: false, mansionName: "壁", mansion: "壁水 05.85°", mansionDegree: 5.85 },
  { id: "Ketu", name: "計都", label: "计", fullName: "计都", longitude: 195.0, latitude: 1.0, speed: 0, motion: "顺行", retrograde: false, mansionName: "軫", mansion: "軫水 04.28°", mansionDegree: 4.28 },
  { id: "DarkMoon", name: "月孛", label: "孛", fullName: "月孛", longitude: 88.1, latitude: 3.0, speed: 0, motion: "顺行", retrograde: false, mansionName: "參", mansion: "參水 03.42°", mansionDegree: 3.42 },
  { id: "PurpleClouds", name: "紫氣", label: "炁", fullName: "紫炁", longitude: 250.2, latitude: -0.6, speed: 0, motion: "顺行", retrograde: false, mansionName: "心", mansion: "心月 00.44°", mansionDegree: 0.44 },
];
const renderMoiraPanel = (params: any = PARAMS, extra?: { transitParams?: { date: string; time: string } }) =>
  render(<QiZhengMoiraPanel rootValue={{ params }} value={{ params }} params={params} {...extra} />);
const openTabGroup = (group: string, leaf: string) => {
  fireEvent.click(screen.getByRole("tab", { name: group }));
  fireEvent.click(screen.getByRole("tab", { name: leaf }));
};

describe("七政 Moira 右栏扩展页", () => {
  const envelope = () => ({
    ResultCode: 0,
    Result: {
      source: "swiss-ephemeris",
      chart: { julianDay: 2446306.29, ascendant: 109.81, midheaven: 300.2, liming: 86.33, fixedStarSu28: Array.from({ length: 28 }, (_, i) => ({ name: `宿${i + 1}`, ra: i * 12.5 })), shensha: ["天乙贵人", "文昌"] },
      planets: BASE_PLANETS, houses: [],
    },
  });
  beforeEach(() => {
    mocks.invoke.mockReset(); mocks.invoke.mockImplementation(async () => envelope());
    (window as any).__TAURI_INTERNALS__ = { invoke: mocks.invoke };
  });

  it("判读页签支持方向键并关联当前内容面板", async () => {
    renderMoiraPanel();
    const overview = screen.getByRole("tab", { name: "概览" }), stars = screen.getByRole("tab", { name: "星度" });
    const oldPanel = document.getElementById(overview.getAttribute("aria-controls") || "");
    expect(oldPanel).toHaveAttribute("role", "tabpanel");
    expect(oldPanel).toHaveAttribute("aria-labelledby", overview.id);
    overview.focus();
    fireEvent.keyDown(overview, { key: "ArrowRight" });
    expect(stars).toHaveAttribute("aria-selected", "true");
    const panel = document.getElementById(stars.getAttribute("aria-controls") || "");
    expect(panel).toHaveAttribute("role", "tabpanel");
    expect(panel).toHaveAttribute("aria-labelledby", stars.id);
    expect(panel).not.toHaveAttribute("hidden");
    expect(panel).toHaveTextContent("本命星点动态");
    expect(document.getElementById(overview.getAttribute("aria-controls") || "")).toHaveAttribute("hidden");
  });

  it("renders the nine 坚七政 pages plus reference pages via 5 grouped categories", async () => {
    renderMoiraPanel();
    for (const [group, leaves] of [["总览星度", ["概览", "星度"]], ["宫限流年", ["年限", "宫限", "流时"]], ["格局相位", ["格局", "相位"]], ["神煞宿度", ["神煞", "宿度"]], ["古历择日", ["古历", "择日判据", "断语"]]] as Array<[string, string[]]>) {
      fireEvent.click(screen.getByRole("tab", { name: group }));
      for (const label of leaves) expect(screen.getByRole("tab", { name: label })).toBeInTheDocument();
    }
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
  });

  it("年限页使用真实命度与年龄，缺值不推算", async () => {
    renderMoiraPanel();
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
    openTabGroup("宫限流年", "年限");
    expect(screen.getByText(/年限 ·/)).toBeInTheDocument();
    expect(screen.getAllByText(/飞限|小限|限度|未取数/).length).toBeGreaterThan(0);
  });

  it("断语页只汇总真实结构，并明确规则层未交付", async () => {
    renderMoiraPanel();
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
    openTabGroup("古历择日", "断语");
    expect(screen.getByText("命身与主曜")).toBeInTheDocument();
    expect(screen.getByText(/自动吉凶判词规则层尚未交付/)).toBeInTheDocument();
    expect(screen.getByText("神煞（2）")).toBeInTheDocument();
  });

  it("流时页按目标时刻重算真实行运星曜", async () => {
    renderMoiraPanel(PARAMS, { transitParams: { date: "2026-10-08", time: "12:00:00" } });
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
    openTabGroup("宫限流年", "流时");
    expect(mocks.invoke).toHaveBeenCalledWith("universal_backend_rpc", expect.objectContaining({ endpoint: "qizheng/natal" }));
    await waitFor(() => expect(document.querySelector(".qizheng-data-table")?.textContent).toContain("152.3456"));
    const table = document.querySelector(".qizheng-data-table") as HTMLElement;
    expect(table.textContent).toContain("日");
    expect(table.textContent).toContain("翼火 12.34°");
  });

  it("宿度页显示本命宿度与本盘实测二十八宿表", async () => {
    renderMoiraPanel();
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
    openTabGroup("神煞宿度", "宿度");
    expect(screen.getByText("本命星曜宿度")).toBeInTheDocument();
    expect(screen.getByText(/二十八宿距星 · 本盘实测宿界/)).toBeInTheDocument();
  });

  it("非原生环境流时页显式未取数", () => {
    delete (window as any).__TAURI_INTERNALS__;
    renderMoiraPanel(PARAMS, { transitParams: { date: "2026-10-08", time: "12:00:00" } });
    openTabGroup("宫限流年", "流时");
    expect(screen.getByRole("status").textContent).toMatch(/暂无数据/);
  });
});

describe("七政本命 step1：原生 qizheng/natal 面板接线", () => {
  function natalEnvelope(overrides: Record<string, any> = {}) {
    return {
      ResultCode: 0, completeQizhengNatalAvailable: false,
      Result: {
        source: "swiss-ephemeris-2.10.03:swe_calc_ut", zodiac: "tropical", houseSystem: "placidus",
        ayanamsa: { valueDeg: 23.4712, model: "tang-epoch-linear" }, jd: 2446306.29, mansionSystem: "kinastro-original-static",
        chart: { julianDay: 2446306.29, ascendant: 109.81, ascendantText: "109.81°", midheaven: 300.2, midheavenText: "300.20°", liming: 86.33, limingText: "86.33°", solarMonth: 8, hourBranch: 1, hourBranchName: "丑", mingGongBranch: 3, mingGongBranchName: "卯", fixedStarSu28: [] },
        planets: [...BASE_PLANETS, ...EXTRA_BODIES], houses: [],
        bazi: { year_stem: 1, year_branch: 1, month_stem: 0, month_branch: 8, day_stem: 3, day_branch: 9, hour_stem: 7, hour_branch: 1, year_pillar: "乙丑", month_pillar: "甲申", day_pillar: "丁酉", hour_pillar: "辛丑" },
        shensha: {
          items: [
            { name: "大耗", branch: 7, branchName: "未", category: "凶", source: "地支" }, { name: "闌干", branch: 7, branchName: "未", category: "凶", source: "地支" },
            { name: "歲破", branch: 7, branchName: "未", category: "凶", source: "地支" }, { name: "月空", branch: 7, branchName: "未", category: "凶", source: "地支" },
            { name: "豹尾", branch: 7, branchName: "未", category: "凶", source: "地支" }, { name: "地解", branch: 7, branchName: "未", category: "吉", source: "地支" },
            { name: "絕", branch: 7, branchName: "未", category: "中", source: "納音" },
          ],
          branchMap: { 未: ["大耗", "闌干", "歲破", "月空", "豹尾", "地解", "絕"] },
        },
        warnings: [], pendingFields: ["dignity", "huayao", "pattern", "dasha"], ...overrides,
      },
    };
  }
  function drivenEnvelope() {
    const base = natalEnvelope();
    return {
      ...base,
      Result: {
        ...base.Result,
        planets: base.Result.planets.map((p: any) => p.id === "Sun" ? { ...p, longitude: 10, signChinese: "戌宮(降婁)", signDegreeText: "10°00'00\"" }
          : p.id === "Venus" ? { ...p, longitude: 12, signChinese: "戌宮(降婁)", signDegreeText: "12°00'00\"" } : p),
      },
    };
  }
  const expectNoDignityBadges = () => {
    const table = document.querySelector(".qizheng-data-table") as HTMLElement;
    expect(table.textContent).toMatch(/暂无数据/);
    for (const badge of ["庙", "垣", "殿", "旺", "落", "陷"]) {
      expect(Array.from(table.querySelectorAll(".qizheng-badge")).map((el) => el.textContent)).not.toContain(badge);
    }
    return table;
  };
  beforeEach(() => {
    mocks.invoke.mockReset(); mocks.invoke.mockImplementation(async () => natalEnvelope());
    delete (window as any).__TAURI_INTERNALS__;
  });

  it("原生端取数后：黄经/宿度/落宫/行度显示真实值，并自报口径", async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    renderMoiraPanel();
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
    expect(mocks.invoke).toHaveBeenCalledWith("universal_backend_rpc", { endpoint: "qizheng/natal", payload: PARAMS });
    openTabGroup("总览星度", "星度");
    const table = document.querySelector(".qizheng-data-table") as HTMLElement;
    for (const s of ["152.35", "翼火 12.34°", "顺", "逆", "-0.420°"]) expect(table.textContent).toContain(s);
  });

  it("原生神煞/四柱真实值显示，并驱动 Moira 命中（神煞忌曜 + 四柱月支）", async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    mocks.invoke.mockImplementation(async () => drivenEnvelope());
    renderMoiraPanel();
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
    expect(screen.getByText("乙丑 甲申 丁酉 辛丑")).toBeTruthy();
    openTabGroup("神煞宿度", "神煞");
    expect(screen.getByText("大耗")).toBeTruthy();
    expect(screen.getByText("地解")).toBeTruthy();
    expect(screen.queryByText(/当前暂未生成神煞数据/)).toBeNull();
    openTabGroup("格局相位", "格局");
    expect(screen.getByText("政余格局")).toBeTruthy();
    expect(screen.getAllByText(/白虎从驾/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/命临忌曜/)).toBeNull();
    openTabGroup("总览星度", "星度");
    expectNoDignityBadges();
  });

  it("无神煞/四柱时仍显示未取数；庙旺仍未交付", async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    mocks.invoke.mockImplementation(async () => natalEnvelope({ bazi: null, shensha: { items: [], branchMap: {} } }));
    renderMoiraPanel();
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
    expect((screen.getByText("本命四柱").parentElement as HTMLElement).textContent).toContain("暂无数据");
    openTabGroup("神煞宿度", "神煞");
    expect(screen.getByText(/当前暂未生成神煞数据/)).toBeTruthy();
    openTabGroup("总览星度", "星度");
    expectNoDignityBadges();
  });

  it("非原生环境不取数，全部显示未取数（不画近似盘）", async () => {
    renderMoiraPanel();
    openTabGroup("总览星度", "星度");
    expect(mocks.invoke).not.toHaveBeenCalled();
    expect((document.querySelector(".qizheng-data-table") as HTMLElement).textContent).toMatch(/暂无数据/);
    expect(screen.queryByLabelText("七政本命盘已取数")).toBeNull();
  });

  it("RPC 失败时给出显式原因，且不渲染任何星曜读数", async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    mocks.invoke.mockRejectedValue(new Error("Swiss ephemeris data unavailable"));
    renderMoiraPanel();
    const banner = await screen.findByLabelText("七政本命计算暂未完成");
    expect(banner.textContent).toContain("Swiss ephemeris data unavailable");
    expect(banner.textContent).toMatch(/缺失项将显示「暂无数据」/);
    openTabGroup("总览星度", "星度");
    expect((document.querySelector(".qizheng-data-table") as HTMLElement).textContent).toMatch(/暂无数据/);
  });

  it("出生时刻/坐标不全时不发请求（fail-closed）", async () => {
    (window as any).__TAURI_INTERNALS__ = {};
    renderMoiraPanel({ date: "1985-08-26", time: "02:55:00", zone: "+08:00" });
    openTabGroup("总览星度", "星度");
    expect(mocks.invoke).not.toHaveBeenCalled();
  });
});
