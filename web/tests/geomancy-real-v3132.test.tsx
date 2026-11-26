import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import fixture from "../../rust/horosa-contract/test-data/geomancy-real-v3132.json";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";
import { geomancyHistoryReplay, makeGeomancyHistoryEntry } from "../src/platform/geomancy/history";
import { projectionResultMatches } from "../src/platform/geomancy/projection";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { buildManticVerbatimSnapshot } from "../src/ai/original/mantic";

vi.mock("../src/components/xq-ui", async (original) => {
  const actual = await original<typeof import("../src/components/xq-ui")>();
  return { ...actual, XQSelect: ({ label, value, options, onChange, disabled }: any) =>
    <label>{label}<select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {options.map((o: any) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
    </select></label> };
});

const cases = (fixture as unknown as {cases: Array<{id:string; expected:any}>}).cases;
const figure = { nameZh:"道路", nameEn:"Via", dots:[1,1,1,1] };
function sample(id: string) { return structuredClone(cases.find((item) => item.id === id)!.expected); }
function chart(mode: "old" | "asc" | "both" | "projection") {
  const data = sample(mode === "both" ? "london-quadrant" : mode === "projection" ? "projection-only-h1_figure" : "asc-only-sequential");
  const ascSource = mode === "old" || mode === "projection" ? "h1_figure" : "real_chart";
  const houseProjection = mode === "both" || mode === "projection" ? "real_ephemeris" : "sequential";
  const options: Record<string, any> = { seed:7, castMethod:"manual", ascSource, houseProjection, houseSystem:"quadrant" };
  const settings = { ...data.settings, cast_method:"manual", house_projection:houseProjection, asc_source:ascSource,
    house_system:"quadrant", planetary_chart:false, planetary_chart_zodiac:"classical", planetary_chart_nodes:false, planetary_chart_extras:false };
  if (mode === "old") { delete settings.real_chart_requested; delete settings.real_chart_available; }
  const reading: Record<string, any> = { seed:7, question:"测试", questionType:"custom", primaryHouse:1,
    profileId:"european_classical", readingScope:"L4", zodiacSystem:"classical", figures16:Array(16).fill(figure),
    houses:data.houses.map((h: any) => ({ ...h, figure, roles:[] })), judge:figure, ascendantFigure:figure,
    ascendantSign:data.ascendantSign, ascendantSignZh:data.astroErection.sign_zh, settings,
    astroErection: mode === "old" ? { asc_source:"h1_figure", sign:"Aries", sign_zh:"白羊" } : data.astroErection,
    planetPlacement:data.planetPlacement, ...(data.planetPlacementReal ? { planetPlacementReal:data.planetPlacementReal,realChart:data.realChart } : {}) };
  return { kind:"geomancy", params:{ date:"2024-07-01", time:"23:45:30", zone:"+01:00", latitude:51.5, longitude:-8/60, options }, result:{ reading } };
}
beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); localStorage.clear(); __resetTechniqueSnapshots(); });

describe("地占真实时地", () => {
  it("独立切换真实上升和真实落星，旧响应不能写入历史或 AI", () => {
    const old = chart("old"), recalculate = vi.fn();
    const view = render(<GeoMancyBoard chart={old} result={old.result} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByRole("combobox", {name:"上升取法"}), {target:{value:"real_chart"}});
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({seed:7,ascSource:"real_chart"})}));
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    const stale = chart("old"); stale.params.options.ascSource="real_chart";
    view.rerender(<GeoMancyBoard chart={stale} result={stale.result} onRecalculate={recalculate} />);
    expect(screen.getByText(/新的起盘尚未完成/)).toBeTruthy();
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    const asc = chart("asc");
    view.rerender(<GeoMancyBoard chart={asc} result={asc.result} onRecalculate={recalculate} />);
    expect(screen.queryByText(/新的起盘尚未完成/)).toBeNull();
    expect(screen.getByText(/已按所选时地起真实上升/)).toBeTruthy();
    const summary = screen.getByRole("heading", {name:"本占概要"}).parentElement!;
    expect(within(summary).getByText(/真实上升/).textContent).toContain(asc.result.reading.astroErection.sign_zh);
    expect(summary.textContent).not.toContain("道路 ·");
    fireEvent.change(screen.getByRole("combobox", {name:"落星法"}), {target:{value:"real_ephemeris"}});
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({options:expect.objectContaining({seed:7,ascSource:"real_chart",houseProjection:"real_ephemeris"})}));
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    const both = chart("both");
    view.rerender(<GeoMancyBoard chart={both} result={both.result} onRecalculate={recalculate} />);
    expect(screen.queryByText(/新的起盘尚未完成/)).toBeNull();
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain("[定局落星·真实星历]");
    const entry=JSON.parse(localStorage.getItem("horosaGeomancyHistory") || "[]")[0];
    expect(geomancyHistoryReplay(entry).replay?.options).toEqual(expect.objectContaining({ascSource:"real_chart",houseProjection:"real_ephemeris",houseSystem:"quadrant"}));
  });

  it("四种宫盘显示实际九星，并说明真实落宫与图形上升可以不同源", () => {
    const current=chart("projection");
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={vi.fn()} />);
    expect(screen.getByText(/真实落宫按所选时地.*图形上升/)).toBeTruthy();
    const placement=current.result.reading.planetPlacementReal as Record<string,number>;
    const labels:Record<string,string>={Sun:"太阳",Moon:"太阴",Venus:"金星",Mercury:"水星",Saturn:"土星",Jupiter:"木星",Mars:"火星",NorthNode:"北交点",SouthNode:"南交点"};
    for (const [button,label] of [["十二宫盘","地占十二宫盘数据"],["方形宫盘","地占方形宫盘数据"],["北印度式","地占北印度式方盘数据"],["中世纪盘","地占中世纪方盘数据"]]) {
      fireEvent.click(screen.getByRole("button", {name:button}));
      const rows=within(screen.getByRole("table", {name:label})).getAllByRole("row");
      for (const [name,house] of Object.entries(placement)) expect(rows[house].textContent).toContain(labels[name]);
    }
    const snapshot=resolveTechniqueSnapshot("geomancy")?.content || "";
    expect(snapshot).toContain("真实上升黄经");
    expect(snapshot).toContain("宫盘上升仍取图形");
  });

  it("缺失、损坏或迟到的真实数据不会生成历史或 AI 快照", () => {
    const current=chart("both");
    delete current.result.reading.planetPlacementReal.Mars;
    expect(projectionResultMatches(current.result.reading,current.params.options)).toBe(false);
    expect(makeGeomancyHistoryEntry(current,current.result.reading)).toBeNull();
    expect(buildManticVerbatimSnapshot("geomancy",current.result)).toBeNull();
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", {name:"十二宫盘"}));
    expect(screen.getByText(/真实星历落星.*缺失或不完整/)).toBeTruthy();
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    for (const value of [0,13,"7"]) {
      const bad=chart("both"); bad.result.reading.planetPlacementReal.Mars=value;
      expect(projectionResultMatches(bad.result.reading,bad.params.options)).toBe(false);
    }
    const wrong=chart("both"); wrong.result.reading.settings.asc_source="h1_figure";
    expect(projectionResultMatches(wrong.result.reading,wrong.params.options)).toBe(false);
    const corrupt=chart("both"); corrupt.result.reading.realChart.cusps.pop();
    expect(projectionResultMatches(corrupt.result.reading,corrupt.params.options)).toBe(false);
  });

  it("真实盘不可用时明确显示图形回落，快照也注明回落", () => {
    const fallback=chart("both"), r=fallback.result.reading;
    r.settings.real_chart_available=false;
    r.astroErection={asc_source:"h1_figure",sign:"Aries",sign_zh:"白羊",real_chart_requested:true,real_chart_unavailable:"缺所问之时地或星历不可用,已回落「取第一宫之图」"};
    r.planetPlacement=sample("asc-only-astro_from_chart").planetPlacement;
    delete r.planetPlacementReal; delete r.realChart;
    render(<GeoMancyBoard chart={fallback} result={fallback.result} onRecalculate={vi.fn()} />);
    expect(screen.getByRole("alert").textContent).toMatch(/星历不可用.*回落/);
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain("本盘已如实回落图形取法");
    expect(makeGeomancyHistoryEntry(fallback,r)).not.toBeNull();
  });

  it("宫头已算出但星体计算失败时，保留真实上升并明确回落甲法落星", () => {
    const fallback=chart("both"), r=fallback.result.reading;
    r.planetPlacement=sample("asc-only-astro_from_chart").planetPlacement;
    delete r.planetPlacementReal; delete r.realChart;
    expect(projectionResultMatches(r, fallback.params.options)).toBe(true);
    render(<GeoMancyBoard chart={fallback} result={fallback.result} onRecalculate={vi.fn()} />);
    expect(screen.getByRole("alert").textContent).toMatch(/星体落宫.*回落图形甲法/);
    fireEvent.click(screen.getByRole("button", {name:"十二宫盘"}));
    const rows=within(screen.getByRole("table", {name:"地占十二宫盘数据"})).getAllByRole("row");
    for (const house of r.planetPlacement.Sun) expect(rows[house].textContent).toContain("太阳");
    expect(resolveTechniqueSnapshot("geomancy")?.content).toMatch(/星体落宫.*回落图形甲法/);
    expect(makeGeomancyHistoryEntry(fallback,r)).not.toBeNull();
  });

  it("另起四点时，上升概要与快照使用实际所起的图形", () => {
    const current=chart("projection"), r=current.result.reading;
    current.params.options.ascSource="fresh_points";
    r.settings.asc_source="fresh_points";
    r.astroErection={...r.astroErection,asc_source:"fresh_points",figure:"Acquisitio",sign:"Sagittarius",sign_zh:"射手"};
    r.ascendantSign="Sagittarius"; r.ascendantSignZh="射手";
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={vi.fn()} />);
    const summary=screen.getByRole("heading", {name:"本占概要"}).parentElement!;
    expect(summary.textContent).toContain("Acquisitio · 射手");
    expect(summary.textContent).not.toContain("道路 · 射手");
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain("上升图形：Acquisitio（上升星座 射手）");
  });
});
