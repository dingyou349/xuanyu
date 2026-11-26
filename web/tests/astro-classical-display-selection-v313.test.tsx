import React from "react";
import { cleanup, fireEvent, render, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AstroInfoDeck } from "../src/renderers/AstroInfoDeck";

vi.mock("../src/renderers/astroClassical/AstroDispositorPanel", () => ({ AstroDispositorPanel: () => null }));
vi.mock("../src/renderers/astroClassical/AstroClassicalPanels", () => ({ AstroClassicalPanels: () => null }));
vi.mock("../src/renderers/astroClassical/AstroLifespanPanel", () => ({ AstroLifespanPanel: () => null }));
vi.mock("../src/renderers/astroClassical/AstroDodecaPanel", () => ({ AstroDodecaPanel: () => null }));

const object = (id: string, lon: number, extra: Record<string, unknown> = {}) => ({
  id, lon, sign: "Aries", signlon: lon, house: "House1", ...extra,
});
const chartData = { result: {
  chart: { isDiurnal: true, houses: [], objects: [
    object("Mercury", 10, { degreeQuality: "D", specialDegree: { pitted: true }, feral: true, apogeeDir: "rising", monomoiria: "Mars" }),
    object("Neptune", 25, { outOfBounds: true, oobDelta: 2, phase: "free", joy: true, ofSect: true, degreeQuality: "B", specialDegree: { fortune: true }, apogeeDir: "falling", monomoiria: "Sun" }),
    object("Moon", 5, { outOfBounds: true, oobDelta: 1, degreeQuality: "E", monomoiria: "Saturn" }),
    object("Sun", 0, { outOfBounds: true, oobDelta: 0.5, degreeQuality: "S", monomoiria: "Venus", ninthPart: "Jupiter", dignities: { face: "Mercury" }, darijan: "Moon" }),
  ] },
  receptions: { normal: [
    { beneficiary: "Sun", supplier: "Moon", supplierRulerShip: ["ruler"] },
    { beneficiary: "Neptune", supplier: "Moon", supplierRulerShip: ["ruler"] },
  ], abnormal: [] },
  mutuals: { normal: [
    { planetA: { id: "Sun", rulerShip: ["ruler"] }, planetB: { id: "Moon", rulerShip: ["ruler"] } },
    { planetA: { id: "Sun", rulerShip: ["ruler"] }, planetB: { id: "Neptune", rulerShip: ["ruler"] } },
  ], abnormal: [] },
  surround: { attacks: { Sun: { MinDelta: [{ id: "Moon" }, { id: "Neptune" }] } },
    houses: { House1: [{ id: "Moon" }, { id: "Neptune" }] },
    planets: { Sun: [{ id: "Moon" }, { id: "Neptune" }] } },
  declParallel: { parallel: [["Sun", "Moon", "Neptune"], ["Mercury", "Neptune"]], contraParallel: { Moon: ["Sun", "Neptune"] } },
} };

afterEach(cleanup);

function card(container: HTMLElement, title: string): HTMLElement {
  const el = within(container).getByRole("heading", { name: title, level: 4 }).closest(".classical-card");
  if (!el) throw new Error(`Missing card ${title}`);
  return el as HTMLElement;
}

describe("古典页的参考端显示口径", () => {
  it("随星体选择筛选关系和状态，七政度数按固定顺序；空选择仍按参考端全显", () => {
    const { container, rerender } = render(<AstroInfoDeck chartData={chartData} settings={{ visibleStars: ["Sun", "Moon"] }} />);
    fireEvent.click(within(container).getByRole("tab", { name: "古典" }));
    expect(card(container, "接纳")).toHaveTextContent("太阳 被 ☽ 月亮");
    expect(card(container, "接纳")).not.toHaveTextContent("海王星");
    expect(card(container, "互容")).not.toHaveTextContent("海王星");
    for (const title of ["光线围攻", "夹宫", "夹星", "出界"]) expect(card(container, title)).not.toHaveTextContent("海王星");
    expect(card(container, "出界")).toHaveTextContent("太阳");
    expect(card(container, "宗派")).toHaveTextContent("宗派光");
    expect(card(container, "宗派")).not.toHaveTextContent("海王星");
    expect(card(container, "度数性质")).toHaveTextContent("太阳");
    expect(card(container, "度数性质")).not.toHaveTextContent("水星");
    expect(card(container, "身体部位")).not.toHaveTextContent("水星");

    rerender(<AstroInfoDeck chartData={chartData} settings={{ visibleStars: ["Sun", "Moon", "Mercury", "Neptune"] }} />);
    expect(card(container, "接纳")).toHaveTextContent("海王星");
    expect(card(container, "光线围攻")).toHaveTextContent("海王星");
    expect(card(container, "出界")).toHaveTextContent("海王星");
    const quality = card(container, "度数性质").textContent || "";
    expect(quality.indexOf("太阳")).toBeLessThan(quality.indexOf("月亮"));
    expect(quality.indexOf("月亮")).toBeLessThan(quality.indexOf("水星"));
    expect(quality).not.toContain("海王星");
    expect(card(container, "身体部位")).not.toHaveTextContent("海王星");

    rerender(<AstroInfoDeck chartData={chartData} settings={{ visibleStars: [] }} />);
    expect(card(container, "接纳")).toHaveTextContent("海王星");
  });

  it("纬照保留原始分组与相对纬照，度数主星使用原生字段并可切三分序", () => {
    const { container } = render(<AstroInfoDeck chartData={chartData} settings={{ visibleStars: ["Sun", "Moon"] }} />);
    fireEvent.click(within(container).getByRole("tab", { name: "古典" }));
    const parallel = card(container, "纬照");
    expect(parallel).toHaveTextContent("平行星体 1");
    expect(parallel).toHaveTextContent("海王星"); // 参考端纬照不按星体选择筛选
    expect(parallel).toHaveTextContent("相对");
    expect(parallel).toHaveTextContent("平行星体 2");
    const degree = card(container, "度数主星");
    expect(degree).toHaveTextContent("太阳");
    expect(within(degree).getByLabelText("单度 金星")).toBeInTheDocument(); // 迦勒底序采用回包而非另算
    expect(within(degree).getByLabelText("九分 木星")).toBeInTheDocument();
    expect(within(degree).getByLabelText("面 水星")).toBeInTheDocument();
    expect(within(degree).getByLabelText("Darijan 月亮")).toBeInTheDocument();
    expect(degree).not.toHaveTextContent("海王星");
    fireEvent.click(within(degree).getByRole("radio", { name: "三分序" }));
    expect(within(degree).getByLabelText("单度 太阳")).toBeInTheDocument(); // 白羊 0° 日盘
  });
});
