import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { buildBands, buildKlimataSnapshotLines } from "../src/renderers/astroClassical/astroClassicalDerived.js";
import { AstroKlimataPanel } from "../src/renderers/astroClassical/AstroKlimataPanel";
import { AstroLotsPanel } from "../src/renderers/astroClassical/AstroLotsPanel";
import { originalHellenisticLots, originalKlimata } from "../src/direction/astroClassicalDerivedOriginal";
import { AstroKlimataOriginalPanel } from "../src/direction/AstroClassicalDerivedOriginalPanels";
import { computeElectionLots } from "../src/platform/election/lotsEngine.js";
import { computeLotsSet } from "../src/platform/horary/lots.js";

// Real inputs and v3.13.2 PerChart outputs, 2000-01-01 at 26n04, 119e19.
const cases = [
  { time: "12:34:57", isDiurnal: true, asc: 24.7742655350572, sun: 280.0538546787383,
    moon: 219.60103470384178, venus: 241.19217340453798, fortune: 324.32144556016067,
    spirit: 85.22708550995372, eros: 180.73935342964148, display: "天秤 0° 44′" },
  { time: "00:34:57", isDiurnal: false, asc: 195.89376111596707, sun: 279.5441666139634,
    moon: 213.54375800957098, venus: 240.58797482607415, fortune: 261.8941697203595,
    spirit: 129.89335251157468, eros: 85.19913880146763, display: "双子 25° 12′" },
];

function chartData(c: typeof cases[number], options: Record<string, unknown> = {}, lots?: unknown[]) {
  return {
    params: { date: "2000/01/01", time: c.time, zone: "+08:00", lat: "26n04", ...options },
    result: { lots, chart: {
      isDiurnal: c.isDiurnal,
      objects: [{ id: "Sun", lon: c.sun }, { id: "Moon", lon: c.moon }, { id: "Venus", lon: c.venus }],
      angles: [{ id: "Asc", lon: c.asc }], houses: [],
    } },
  };
}

describe("v3.13.2 爱欲点", () => {
  it.each(cases)("昼夜盘按保卢斯式显示金星点同位的爱欲点 ($time)", (c) => {
    const input = chartData(c);
    const lots = originalHellenisticLots(input)!;
    expect(lots.lots.find((p) => p.id === "Pars Eros")?.lon).toBeCloseTo(c.eros, 8);
    render(<AstroLotsPanel value={{ ...input.result, params: input.params }} />);
    const card = screen.getByText("Pars Eros").parentElement!.parentElement!;
    expect(card).toHaveTextContent(c.display);
  });

  it("优先显示服务端计算的爱欲点，保留所选替式及投射结果", () => {
    const input = chartData(cases[0], { erosConstruction: "valens", lotProjection: "sign" }, [{ id: "Pars Eros", lon: 77.25 }]);
    expect(originalHellenisticLots(input)!.lots.find((p) => p.id === "Pars Eros")?.lon).toBe(77.25);
    render(<AstroLotsPanel value={{ ...input.result, params: input.params }} />);
    const card = screen.getByText("Pars Eros").parentElement!.parentElement!;
    expect(card).toHaveTextContent("双子 17° 15′");
  });

  it("显式选择 Valens 时，缺少服务端虚点仍按福点与精神点替式计算", () => {
    const input = chartData(cases[0], { erosConstruction: "valens" });
    expect(originalHellenisticLots(input)!.lots.find((p) => p.id === "Pars Eros")?.lon).toBeCloseTo(145.67990548485025, 8);
    render(<AstroLotsPanel value={{ ...input.result, params: input.params }} />);
    const card = screen.getByText("Pars Eros").parentElement!.parentElement!;
    expect(card).toHaveTextContent("狮子 25° 41′");
  });

  it("默认公式缺少金星时不虚构爱欲点", () => {
    const input = chartData(cases[0]);
    input.result.chart.objects = input.result.chart.objects.filter((p) => p.id !== "Venus");
    expect(originalHellenisticLots(input)!.lots.find((p) => p.id === "Pars Eros")).toBeUndefined();
    render(<AstroLotsPanel value={{ ...input.result, params: input.params }} />);
    expect(screen.queryByText("Pars Eros")).toBeNull();
  });

  it.each(cases)("择日和卜卦的保卢斯式已与上游昼夜输出一致 ($time)", (c) => {
    const facts = { meta: { isDiurnal: c.isDiurnal, ascLon: c.asc }, houses: {}, planets: {
      fortune: { lon: c.fortune }, venus: { lon: c.venus },
    } };
    const election = computeElectionLots(facts, { erosConstruction: "paulus" });
    expect(election.hermetic.find((p: any) => p.id === "erosAlt")?.lon).toBeCloseTo(c.eros, 2);
    const horary = computeLotsSet({ asc: c.asc, fortune: c.fortune, spirit: c.spirit, venus: c.venus }, c.isDiurnal, ["erosAlt"]);
    expect(horary.find((p: any) => p.id === "erosAlt")?.lon).toBeCloseTo(c.eros, 8);
  });
});

describe("v3.13.2 七气候带半圆上升时度", () => {
  it("七带按最长昼计算，并传入方向页和 AI 快照", () => {
    expect(buildBands().map((b: any) => b.valens)).toEqual([195, 202.5, 210, 217.5, 225, 232.5, 240]);
    const chart = { params: { lat: "16n27" } };
    expect(originalKlimata(chart)!.currentBand?.valens).toBe(195);
    expect(buildKlimataSnapshotLines(chart, null)[0]).toContain("巨蟹至射手上升时度 195");
    render(<AstroKlimataOriginalPanel chart={chart} />);
    expect(screen.getByText("半圆上升时度")).toBeTruthy();
    expect(screen.getByText(/最长白昼：13 小时 · 半圆上升时度：195/)).toBeTruthy();
  });

  it("古典页呈现正确的七带值及说明", () => {
    render(<AstroKlimataPanel value={{ params: { lat: "16n27" } }} />);
    fireEvent.click(screen.getByRole("button", { name: /七气候带/ }));
    const table = screen.getByText("半圆上升时度").closest("table")!;
    const rows = within(table).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("195");
    expect(rows[7]).toHaveTextContent("240");
    expect(screen.getByText(/巨蟹至射手六座上升时度之和/)).toBeTruthy();
  });
});
