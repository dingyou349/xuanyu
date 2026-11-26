import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import samples from "../../rust/horosa-contract/test-data/geomancy-bytwelves-v3132.json";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";
import { geomancyHistoryReplay, makeGeomancyHistoryEntry } from "../src/platform/geomancy/history";
import { sanitizeCalculateBody } from "../src/platform/calculateContractParams";
import { __resetTechniqueSnapshots, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";
import { buildManticVerbatimSnapshot } from "../src/ai/original/mantic";

vi.mock("../src/components/xq-ui", async (original) => {
  const actual = await original<typeof import("../src/components/xq-ui")>();
  return { ...actual, XQSelect: ({ label, value, options, onChange, disabled }: any) =>
    <label>{label}<select aria-label={label} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {options.map((o: any) => <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>)}
    </select></label> };
});

const sample = samples.cases.find((entry) => entry.id === "0-h1_figure-true")!;
const placement = sample.expected.planetPlacementByTwelves!;
const pc = sample.expected.planetaryChart!;
const figure = { nameZh: "道路", nameEn: "Via", dots: [1, 1, 1, 1] };
const numbers = "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16";
function chart(mode: "sequential" | "astro_bytwelves", independent = false) {
  const options: Record<string, any> = { seed: 0, castMethod: "numbers", castNumbers: numbers, houseProjection: mode,
    ...(independent ? { planetaryChart: true, planetaryChartZodiac: "planetary_alt", planetaryChartNodes: true, planetaryChartExtras: true } : {}) };
  const settings = { cast_method: "numbers", direction: "LTR", mark_style: "dots", reconciler: true, house_projection: mode,
    planetary_chart: independent, planetary_chart_zodiac: independent ? "planetary_alt" : "classical",
    planetary_chart_nodes: independent, planetary_chart_extras: independent };
  const reading: Record<string, any> = { seed: 0, question: "测试", questionType: "custom", primaryHouse: 1,
    profileId: "european_classical", readingScope: "L3", zodiacSystem: "classical", figures16: Array(16).fill(figure),
    houses: Array.from({ length: 12 }, (_, i) => ({ house: i + 1, figure, sign: "Aries", signZh: "白羊", roles: [] })),
    judge: figure, ascendantFigure: figure, settings,
    ...(mode === "astro_bytwelves" ? { planetPlacementByTwelves: structuredClone(placement) } : {}),
    ...(independent ? { planetaryChart: structuredClone(pc) } : {}) };
  return { kind: "geomancy", params: { date:"1990-01-01", time:"12:00:00", zone:"+08:00", latitude:30, longitude:120, options }, result: { reading } };
}

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); localStorage.clear(); __resetTechniqueSnapshots(); });

describe("地占定局乙", () => {
  it("可切换并保留起卦来源，只在响应与请求一致后记录历史和 AI", () => {
    const old = chart("sequential"), recalculate = vi.fn();
    const view = render(<GeoMancyBoard chart={old} result={old.result} onRecalculate={recalculate} />);
    const select = screen.getByRole("combobox", { name: "落星法" });
    expect(within(select).getByRole("option", { name: "占星定局乙" })).toBeTruthy();
    fireEvent.change(select, { target:{ value:"astro_bytwelves" } });
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({
      seed:0, castMethod:"numbers", castNumbers:numbers, houseProjection:"astro_bytwelves" }) }));
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    const stale = chart("sequential"); stale.params.options.houseProjection = "astro_bytwelves";
    view.rerender(<GeoMancyBoard chart={stale} result={stale.result} onRecalculate={recalculate} />);
    expect(screen.getByText(/新的起盘尚未完成/)).toBeTruthy();
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    expect(JSON.parse(localStorage.getItem("horosaGeomancyHistory") || "[]")[0].granular.houseProjection).toBe("sequential");
    const valid = chart("astro_bytwelves");
    view.rerender(<GeoMancyBoard chart={valid} result={valid.result} onRecalculate={recalculate} />);
    expect(screen.queryByText(/新的起盘尚未完成/)).toBeNull();
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain("[定局落星·乙]");
    const entry = JSON.parse(localStorage.getItem("horosaGeomancyHistory") || "[]")[0];
    expect(entry.granular.houseProjection).toBe("astro_bytwelves");
    expect(geomancyHistoryReplay(entry).replay?.options.houseProjection).toBe("astro_bytwelves");
    const body = sanitizeCalculateBody({ kind:"geomancy", params:{ options:valid.params.options } }) as any;
    expect(body.params.options.houseProjection).toBe("astro_bytwelves");
  });

  it("切换失败后重新起盘可恢复当前落星法，而不会一直等待旧请求", () => {
    const old = chart("sequential"), recalculate = vi.fn();
    const view = render(<GeoMancyBoard chart={old} result={old.result} onRecalculate={recalculate} />);
    fireEvent.change(screen.getByRole("combobox", { name:"落星法" }), { target:{ value:"astro_bytwelves" } });
    view.rerender(<GeoMancyBoard chart={old} result={old.result} onRecalculate={recalculate} calculating />);
    view.rerender(<GeoMancyBoard chart={old} result={old.result} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button", { name:"起盘" }));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ options:expect.objectContaining({ houseProjection:"sequential" }) }));
    const recovered = chart("sequential");
    view.rerender(<GeoMancyBoard chart={recovered} result={recovered.result} onRecalculate={recalculate} />);
    expect(screen.queryByText(/新的起盘尚未完成/)).toBeNull();
    expect(resolveTechniqueSnapshot("geomancy")).not.toBeNull();
  });

  it("四种宫盘呈现参考返回的九颗落星，并保留并用的独立行星盘", () => {
    const current = chart("astro_bytwelves", true);
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={vi.fn()} />);
    expect(screen.getByText(/本式非十二宫盘.*不呈现落星/)).toBeTruthy();
    for (const [button, label] of [["十二宫盘","地占十二宫盘数据"],["方形宫盘","地占方形宫盘数据"],
      ["北印度式","地占北印度式方盘数据"],["中世纪盘","地占中世纪方盘数据"]]) {
      fireEvent.click(screen.getByRole("button", { name:button }));
      const rows = within(screen.getByRole("table", { name:label })).getAllByRole("row");
      for (const [name, house] of Object.entries(placement)) {
        const labels: Record<string,string> = { Sun:"太阳",Moon:"太阴",Venus:"金星",Mercury:"水星",Saturn:"土星",Jupiter:"木星",Mars:"火星",NorthNode:"北交点",SouthNode:"南交点" };
        expect(rows[house].textContent).toContain(labels[name]);
      }
    }
    const snapshot = resolveTechniqueSnapshot("geomancy")?.content || "";
    expect(snapshot).toContain("[定局落星·乙]");
    expect(snapshot).toContain("[行星地占盘]");
  });

  it("缺少或损坏的九星结果不冒充完整落星，不进入历史或 AI", () => {
    const current = chart("astro_bytwelves"); delete current.result.reading.planetPlacementByTwelves.Mars;
    const view = render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name:"十二宫盘" }));
    expect(screen.getByText(/定局乙.*缺失或不完整/)).toBeTruthy();
    expect(screen.queryByRole("img", { name:"地占十二宫盘" })).toBeNull();
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    expect(localStorage.getItem("horosaGeomancyHistory")).toBeNull();
    expect(makeGeomancyHistoryEntry(current, current.result.reading)).toBeNull();
    expect(buildManticVerbatimSnapshot("geomancy", current.result)).toBeNull();
    const unknown = chart("sequential");
    unknown.params.options.houseProjection = "future_mode";
    unknown.result.reading.settings.house_projection = "future_mode";
    expect(buildManticVerbatimSnapshot("geomancy", unknown.result)).toBeNull();
    for (const bad of [0,13,"7"]) {
      const corrupt=chart("astro_bytwelves"); corrupt.result.reading.planetPlacementByTwelves.Mars=bad;
      view.rerender(<GeoMancyBoard chart={corrupt} result={corrupt.result} onRecalculate={vi.fn()} />);
      expect(screen.getByText(/定局乙.*缺失或不完整/)).toBeTruthy();
      expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    }
  });
});
