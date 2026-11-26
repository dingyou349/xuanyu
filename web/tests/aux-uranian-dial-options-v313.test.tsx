import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { chooseSelectValue } from "./helpers/select";

vi.mock("../src/renderers/AstroWheel", () => ({ AstroWheel: () => null }));
vi.mock("../src/platform/tauriBridge", () => ({
  calculateChartNative: vi.fn(),
  invokeUniversalBackendRpc: vi.fn(),
  isTauri: () => false,
}));

import { AuxiliaryChartBoard } from "../src/renderers/AuxiliaryChartBoard";
import { schoolComparisonRows } from "../src/ai/original/astro/UranianSchools";
import { schoolComparisonRows as helpSchoolComparisonRows } from "../src/renderers/help/helpLocalSources";

afterEach(() => { cleanup(); localStorage.clear(); });

it("90度盘的盘基改变实际星位投影，三种盘式各自绘制对应盘面", () => {
  const chart = {
    kind: "germany",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
    result: { chart: { objects: [{ id: "Sun", lon: 178 }, { id: "Moon", lon: 180 }] }, tnp: [], midpoints: [] },
  };
  render(<AuxiliaryChartBoard chart={chart as any} variant="quant" />);
  fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));

  const folded = screen.getByRole("img", { name: "量化折叠盘" });
  const sunDot = () => {
    const title = Array.from(folded.querySelectorAll("title")).find(el => el.textContent?.includes("本命 · 太阳"));
    const dot = title?.parentElement?.previousElementSibling;
    return [dot?.getAttribute("cx"), dot?.getAttribute("cy")];
  };
  const h4 = sunDot();
  expect(h4.every(Boolean)).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "H8 45°" }));
  expect(sunDot()).not.toEqual(h4);
  fireEvent.click(screen.getByRole("radio", { name: "模数盘" }));
  expect(screen.getByRole("img", { name: "量化模数盘" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("radio", { name: "宇宙图" }));
  const cosmogram = screen.getByRole("img", { name: "量化宇宙图" });
  expect(within(cosmogram).getAllByText(/太阳/).length).toBeGreaterThan(0);
});

it("新盘基在修改其他设置并重新打开后仍保留，结果区不显示错误的未取数工具条", () => {
  const chart = {
    kind: "germany",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
    result: { chart: { objects: [{ id: "Sun", lon: 178 }, { id: "Moon", lon: 180 }] }, tnp: [], midpoints: [] },
  };
  const first = render(<AuxiliaryChartBoard chart={chart as any} variant="quant" />);
  fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
  chooseSelectValue("盘基（模数）", "72");
  fireEvent.click(screen.getByRole("switch", { name: "TNP 虚星" }));
  expect(screen.queryByRole("toolbar", { name: "结果工具条" })).not.toBeInTheDocument();
  first.unmount();

  render(<AuxiliaryChartBoard chart={chart as any} variant="quant" />);
  fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
  expect(screen.getByRole("combobox", { name: "盘基（模数）" })).toHaveAttribute("data-value", "72");
});

it("流派对照展示实际预设，帮助页使用同一数据并可关闭对照", () => {
  const chart = {
    kind: "germany",
    params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00", latitude: 30, longitude: 120 },
    result: { chart: { objects: [{ id: "Sun", lon: 178 }, { id: "Moon", lon: 180 }] }, tnp: [], midpoints: [] },
  };
  render(<AuxiliaryChartBoard chart={chart as any} variant="quant" />);
  fireEvent.click(screen.getByRole("tab", { name: "90°中点盘" }));
  fireEvent.click(screen.getByRole("button", { name: "流派对照" }));
  const dialog = screen.getByRole("dialog", { name: "四流派设置对照（随预设实值派生）" });
  const table = within(dialog).getByRole("table");
  for (const row of schoolComparisonRows()) {
    const rendered = within(table).getByRole("row", { name: [row.k, row.classic, row.pure, row.uranian, row.cosmo].join(" ") });
    expect(rendered).toBeVisible();
  }
  expect(helpSchoolComparisonRows()).toEqual(schoolComparisonRows());
  expect(schoolComparisonRows().find((row: any) => row.k === "图形星历盘基")?.classic).toBe("90°");
  fireEvent.click(within(dialog).getByRole("button", { name: "关闭" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});
