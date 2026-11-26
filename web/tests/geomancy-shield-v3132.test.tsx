import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { GeoMancyBoard } from "../src/renderers/mantic/GeoMancyBoard";
import { buildManticVerbatimSnapshot } from "../src/ai/original/mantic";
import { __resetTechniqueSnapshots, loadTechniqueSnapshot, resolveTechniqueSnapshot } from "../src/ai/techniqueSnapshots";

// The first and second sequences are the real Rust results for seeds 19900101
// and 19900102; the independent catalog intentionally stays the same.
const figuresByName = {
  "大吉": { nameZh: "大吉", nameEn: "Fortuna Maior", dots: [0, 0, 1, 1] },
  "白": { nameZh: "白", nameEn: "Albus", dots: [0, 0, 1, 0] },
  "龙首": { nameZh: "龙首", nameEn: "Caput Draconis", dots: [0, 1, 1, 1] },
  "民众": { nameZh: "民众", nameEn: "Populus", dots: [0, 0, 0, 0] },
  "道路": { nameZh: "道路", nameEn: "Via", dots: [1, 1, 1, 1] },
  "少女": { nameZh: "少女", nameEn: "Puella", dots: [1, 0, 1, 1] },
  "忧伤": { nameZh: "忧伤", nameEn: "Tristitia", dots: [0, 0, 0, 1] },
  "赤红": { nameZh: "赤红", nameEn: "Rubeus", dots: [0, 1, 0, 0] },
  "获得": { nameZh: "获得", nameEn: "Acquisitio", dots: [0, 1, 0, 1] },
  "会合": { nameZh: "会合", nameEn: "Coniunctio", dots: [0, 1, 1, 0] },
  "龙尾": { nameZh: "龙尾", nameEn: "Cauda Draconis", dots: [1, 1, 1, 0] },
  "喜悦": { nameZh: "喜悦", nameEn: "Laetitia", dots: [1, 0, 0, 0] },
  "赤子": { nameZh: "赤子", nameEn: "Puer", dots: [1, 1, 0, 1] },
} as const;
type FigureName = keyof typeof figuresByName;
const first: FigureName[] = ["大吉", "白", "龙首", "大吉", "民众", "白", "道路", "少女", "忧伤", "赤红", "白", "赤红", "获得", "会合", "大吉", "民众"];
const second: FigureName[] = ["忧伤", "大吉", "道路", "民众", "白", "白", "会合", "龙尾", "白", "道路", "民众", "喜悦", "赤子", "喜悦", "获得", "赤红"];
const catalog = Object.values(figuresByName);
const resultFor = (names: FigureName[], settings: Record<string, unknown> = {}) => ({
  figures: catalog,
  reading: { figures16: names.map((name) => figuresByName[name]), settings },
});
const card = (slot: string) => screen.getByRole("article", { name: slot });

afterEach(() => {
  cleanup();
  __resetTechniqueSnapshots();
});

describe("地占护盾使用当前起盘结果", () => {
  it("按真实位序和点数显示，换盘后不使用固定目录", () => {
    const view = render(<GeoMancyBoard result={resultFor(first)} />);
    expect(screen.getByRole("heading", { name: /护盾方盘/ })).toBeTruthy();
    expect(within(card("母一")).getByText("大吉")).toBeTruthy();
    expect(within(card("判官")).getByText("大吉")).toBeTruthy();
    expect(within(card("母一")).getByRole("img").querySelectorAll("circle")).toHaveLength(6);
    view.rerender(<GeoMancyBoard result={resultFor(second)} />);
    expect(within(card("母一")).getByText("忧伤")).toBeTruthy();
    expect(within(card("判官")).getByText("获得")).toBeTruthy();
    expect(within(card("母一")).getByRole("img").querySelectorAll("circle")).toHaveLength(7);
    expect(within(screen.getByRole("group", { name: "见证·判官" })).getAllByRole("article")).toHaveLength(4);
  });

  it("RTL 每行镜像位序；不取调和者时不编造第十六图", () => {
    render(<GeoMancyBoard result={resultFor(first.slice(0, 15), { direction: "RTL", reconciler: false })} />);
    const mothers = within(screen.getByRole("group", { name: "四母" })).getAllByRole("article");
    expect(mothers.map((node) => node.getAttribute("aria-label"))).toEqual(["母四", "母三", "母二", "母一"]);
    expect(within(card("调和者")).getByText("不取调和者")).toBeTruthy();
    expect(within(card("调和者")).queryByRole("img")).toBeNull();
  });

  it("只有目录或损坏的点阵时不显示假盘，也不把旧快照作为当前盘", () => {
    const valid = resultFor(first);
    const view = render(<GeoMancyBoard result={valid} />);
    expect(resolveTechniqueSnapshot("geomancy")?.content).toContain("[十六图形]");
    const malformed = { ...valid, reading: { ...valid.reading, figures16: [{ ...firstFigure(), dots: [1, "html", 0, 9] }, ...valid.reading.figures16.slice(1)] } };
    view.rerender(<GeoMancyBoard result={malformed} />);
    expect(screen.getByTestId("geomancy-degrade")).toBeTruthy();
    expect(screen.queryByRole("img")).toBeNull();
    expect(resolveTechniqueSnapshot("geomancy")).toBeNull();
    expect(loadTechniqueSnapshot("geomancy")?.invalidated).toBe(true);
    expect(buildManticVerbatimSnapshot("geomancy", malformed)).toBeNull();
    view.rerender(<GeoMancyBoard result={{ figures: catalog }} />);
    expect(screen.getByTestId("geomancy-degrade")).toBeTruthy();
    expect(buildManticVerbatimSnapshot("geomancy", { figures: catalog })).toBeNull();
  });
});

function firstFigure() {
  return figuresByName["大吉"];
}
