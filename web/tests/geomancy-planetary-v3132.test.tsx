import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import samples from "../../rust/horosa-contract/test-data/geomancy-planetary-v3132.json";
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

const figure = { nameZh: "道路", nameEn: "Via", dots: [1, 1, 1, 1] };
const sample = samples.cases.find((entry) => entry.id === "0-planetary_alt-true-true")!;
const pc = sample.expected.planetaryChart!;
const opts = { seed: 0, castMethod: "numbers", castNumbers: "1 2 3 4 5 6 7 8 9 10 11 12 13 14 15 16",
  planetaryChart: true, planetaryChartZodiac: "planetary_alt", planetaryChartNodes: true, planetaryChartExtras: true };
function chart(enabled = true) {
  const options = enabled ? opts : { ...opts, planetaryChart: false };
  const settings = { cast_method: "numbers", direction: "LTR", mark_style: "dots", reconciler: true,
    planetary_chart: enabled, planetary_chart_zodiac: "planetary_alt", planetary_chart_nodes: true, planetary_chart_extras: true };
  const reading: Record<string, any> = { seed: 0, question: "测试", questionType: "custom", primaryHouse: 1,
    profileId: "european_classical", readingScope: "L3", zodiacSystem: "classical", figures16: Array(16).fill(figure),
    judge: figure, ascendantFigure: figure, settings, ...(enabled ? { planetaryChart: structuredClone(pc) } : {}) };
  const result = { reading };
  return { kind: "geomancy", params: { date: "1990-01-01", time: "12:00:00", zone: "+08:00",
    latitude: 30, longitude: 120, options }, result };
}

beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); localStorage.clear(); __resetTechniqueSnapshots(); });

describe("行星地占独立盘", () => {
  it("选项重算保留本盘种子和报数，契约保留四个值及 false", () => {
    const current = chart(false), recalculate = vi.fn();
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "另起行星地占盘" }));
    expect(recalculate).toHaveBeenLastCalledWith(expect.objectContaining({ options: expect.objectContaining({ ...opts, planetaryChart: true }) }));
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    const body = sanitizeCalculateBody({ kind: "geomancy", params: { options: { ...opts, planetaryChartNodes: false } } }) as any;
    expect(body.params.options).toMatchObject({ ...opts, planetaryChartNodes: false });
  });

  it("盘和判读使用返回的十二宫与抽数，包含交点及月孛三王星", () => {
    const current = chart(), recalculate = vi.fn();
    render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("button", { name: "行星地占盘" }));
    expect(screen.getByRole("img", { name: "行星地占盘" })).toBeTruthy();
    const table = screen.getByRole("table", { name: "行星地占盘数据" });
    expect(within(table).getAllByRole("row")).toHaveLength(13);
    for (const item of [...pc.planets, pc.nodes!.north, pc.nodes!.south, ...pc.extras!]) {
      expect(within(table).getAllByText(new RegExp(item.planet_zh)).length).toBeGreaterThan(0);
    }
    fireEvent.click(screen.getByRole("tab", { name: "判断" }));
    expect(screen.getAllByText(/首图.*定上升/)).toHaveLength(2);
    expect(screen.getByText(`${pc.planets[0].draws.join("+")}=${pc.planets[0].total}`)).toBeTruthy();
    expect(screen.getByText("取北交对宫")).toBeTruthy();
    expect(recalculate).not.toHaveBeenCalled();
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain("[行星地占盘]");
  });

  it("失效盘不暴露不完整数据；关闭选项后回到护盾", () => {
    const current = chart(), view = render(<GeoMancyBoard chart={current} result={current.result} onRecalculate={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "行星地占盘" }));
    const broken = chart(); broken.result.reading.planetaryChart.planets.pop();
    view.rerender(<GeoMancyBoard chart={broken} result={broken.result} onRecalculate={vi.fn()} />);
    expect(screen.getByText(/行星地占盘数据缺失或不完整/)).toBeTruthy();
    expect(screen.queryByRole("img", { name: "行星地占盘" })).toBeNull();
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    const off = chart(false);
    view.rerender(<GeoMancyBoard chart={off} result={off.result} onRecalculate={vi.fn()} />);
    expect(screen.queryByRole("button", { name: "行星地占盘" })).toBeNull();
    expect(screen.getByRole("heading", { name: /护盾方盘/ })).toBeTruthy();
  });

  it("切换后只接纳匹配请求的完整新盘，迟到的旧设置不写入历史或 AI", () => {
    const initial = chart(false), recalculate = vi.fn();
    const view = render(<GeoMancyBoard chart={initial} result={initial.result} onRecalculate={recalculate} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "另起行星地占盘" }));
    view.rerender(<GeoMancyBoard chart={initial} result={initial.result} onRecalculate={recalculate} calculating />);
    const wrong = chart(); wrong.result.reading.settings.planetary_chart_nodes = false;
    view.rerender(<GeoMancyBoard chart={wrong} result={wrong.result} onRecalculate={recalculate} />);
    expect(screen.getByText(/新的起盘尚未完成/)).toBeTruthy();
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    expect(JSON.parse(localStorage.getItem("horosaGeomancyHistory") || "[]")[0].planetaryChart).toBe(false);
    const correct = chart();
    view.rerender(<GeoMancyBoard chart={correct} result={correct.result} onRecalculate={recalculate} />);
    expect(screen.queryByText(/新的起盘尚未完成/)).toBeNull();
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain("[行星地占盘]");
    expect(JSON.parse(localStorage.getItem("horosaGeomancyHistory") || "[]")[0].planetaryChart).toBe(true);
  });

  it("历史回放保留四个开关并拒绝含糊或与响应不符的数据", () => {
    const current = chart();
    const entry = makeGeomancyHistoryEntry(current, current.result.reading)!;
    expect(entry).toMatchObject({ planetaryChart: true, planetaryChartZodiac: "planetary_alt", planetaryChartNodes: true, planetaryChartExtras: true });
    expect(geomancyHistoryReplay(entry).replay?.options).toMatchObject(opts);
    expect(geomancyHistoryReplay({ ...entry, planetaryChartNodes: "true" }).replay).toBeNull();
    expect(geomancyHistoryReplay({ ...entry, planetaryChartZodiac: "unknown" }).replay).toBeNull();
    const missing = chart(); delete missing.result.reading.planetaryChart;
    expect(makeGeomancyHistoryEntry(missing, missing.result.reading)).toBeNull();
    expect(buildManticVerbatimSnapshot("geomancy", missing.result)).toBeNull();
    const mismatch = chart(); mismatch.result.reading.settings.planetary_chart_nodes = false;
    expect(makeGeomancyHistoryEntry(mismatch, mismatch.result.reading)).toBeNull();
  });
});
