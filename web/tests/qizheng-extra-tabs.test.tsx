import React from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

const mocks = vi.hoisted(() => ({
  invoke: vi.fn(async (_cmd: string, _args?: any): Promise<any> => ({ ResultCode: 0, Result: {} })),
}));
vi.mock("@tauri-apps/api/core", () => ({ invoke: mocks.invoke }));

import { QiZhengMoiraPanel } from "../src/renderers/qizheng/QiZhengMoiraPanel";

const PARAMS = {
  date: "1985-08-26",
  time: "02:55:00",
  zone: "+08:00",
  latitude: 22.3193,
  longitude: 114.1694,
  gender: "male",
};

const PLANETS = [
  { id: "Sun", name: "太陽", label: "日", fullName: "太阳", longitude: 152.3456, speed: 1.0146, mansion: "翼火 12.34°" },
  { id: "Moon", name: "太陰", label: "月", fullName: "太阴", longitude: 71.2345, speed: 13.176, mansion: "觜火 05.12°" },
  { id: "Mercury", name: "水星", label: "水", fullName: "水星", longitude: 168.9, speed: -0.42, mansion: "張月 03.90°" },
  { id: "Venus", name: "金星", label: "金", fullName: "金星", longitude: 200.5, speed: 1.2, mansion: "角木 20.10°" },
  { id: "Mars", name: "火星", label: "火", fullName: "火星", longitude: 95.3, speed: 0.6, mansion: "井木 00.02°" },
  { id: "Jupiter", name: "木星", label: "木", fullName: "木星", longitude: 310.7, speed: -0.1, mansion: "危月 07.35°" },
  { id: "Saturn", name: "土星", label: "土", fullName: "土星", longitude: 233.4, speed: 0.05, mansion: "氐土 08.38°" },
];

function envelope() {
  return {
    ResultCode: 0,
    Result: {
      source: "swiss-ephemeris",
      chart: {
        julianDay: 2446306.29,
        ascendant: 109.81,
        midheaven: 300.2,
        liming: 86.33,
        fixedStarSu28: Array.from({ length: 28 }, (_, index) => ({
          name: `宿${index + 1}`,
          ra: index * 12.5,
        })),
        shensha: ["天乙贵人", "文昌"],
      },
      planets: PLANETS,
      houses: [],
    },
  };
}

beforeEach(() => {
  mocks.invoke.mockReset();
  mocks.invoke.mockImplementation(async () => envelope());
  (window as any).__TAURI_INTERNALS__ = { invoke: mocks.invoke };
});

describe("七政 Moira 右栏扩展页", () => {
  it("判读页签支持方向键并关联当前内容面板", async () => {
    render(<QiZhengMoiraPanel rootValue={{ params: PARAMS }} value={{ params: PARAMS }} params={PARAMS} />);
    const overview = screen.getByRole("tab", { name: "概览" });
    const stars = screen.getByRole("tab", { name: "星度" });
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

  it("renders the nine 坚七政 pages plus reference pages", async () => {
    render(<QiZhengMoiraPanel rootValue={{ params: PARAMS }} value={{ params: PARAMS }} params={PARAMS} />);
    for (const label of ["概览", "星度", "宫限", "神煞", "年限", "断语", "流时", "择日判据", "宿度"]) {
      expect(screen.getByRole("tab", { name: label })).toBeInTheDocument();
    }
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
  });

  it("年限页使用真实命度与年龄，缺值不推算", async () => {
    render(<QiZhengMoiraPanel rootValue={{ params: PARAMS }} value={{ params: PARAMS }} params={PARAMS} />);
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "年限" }));
    expect(screen.getByText(/年限 ·/)).toBeInTheDocument();
    expect(screen.getAllByText(/飞限|小限|限度|未取数/).length).toBeGreaterThan(0);
  });

  it("断语页只汇总真实结构，并明确规则层未交付", async () => {
    render(<QiZhengMoiraPanel rootValue={{ params: PARAMS }} value={{ params: PARAMS }} params={PARAMS} />);
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "断语" }));
    expect(screen.getByText("命身与主曜")).toBeInTheDocument();
    expect(screen.getByText(/自动吉凶判词规则层尚未交付/)).toBeInTheDocument();
    expect(screen.getByText("神煞（2）")).toBeInTheDocument();
  });

  it("流时页按目标时刻重算真实行运星曜", async () => {
    render(
      <QiZhengMoiraPanel
        rootValue={{ params: PARAMS }}
        value={{ params: PARAMS }}
        params={PARAMS}
        transitParams={{ date: "2026-10-08", time: "12:00:00" }}
      />,
    );
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "流时" }));
    expect(mocks.invoke).toHaveBeenCalledWith(
      "universal_backend_rpc",
      expect.objectContaining({ endpoint: "qizheng/natal" }),
    );
    await waitFor(() =>
      expect(document.querySelector(".qizheng-data-table")?.textContent).toContain("152.3456"),
    );
    const table = document.querySelector(".qizheng-data-table") as HTMLElement;
    expect(table.textContent).toContain("日");
    expect(table.textContent).toContain("翼火 12.34°");
  });

  it("宿度页显示本命宿度与原生二十八宿表", async () => {
    render(<QiZhengMoiraPanel rootValue={{ params: PARAMS }} value={{ params: PARAMS }} params={PARAMS} />);
    await waitFor(() => expect(screen.getByLabelText("七政本命盘已取数")).toBeTruthy());
    fireEvent.click(screen.getByRole("tab", { name: "宿度" }));
    expect(screen.getByText("本命星曜宿度")).toBeInTheDocument();
    expect(screen.getByText(/二十八宿距星 · 原生 fixedStarSu28/)).toBeInTheDocument();
  });

  it("非原生环境流时页显式未取数", () => {
    delete (window as any).__TAURI_INTERNALS__;
    render(
      <QiZhengMoiraPanel
        rootValue={{ params: PARAMS }}
        value={{ params: PARAMS }}
        params={PARAMS}
        transitParams={{ date: "2026-10-08", time: "12:00:00" }}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: "流时" }));
    expect(screen.getByRole("status").textContent).toMatch(/未取数/);
  });
});
