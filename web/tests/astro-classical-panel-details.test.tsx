import React from "react";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AstroInfoDeck } from "../src/renderers/astro/AstroInfoDeck";

vi.mock("../src/renderers/astroClassical/AstroDispositorPanel", () => ({ AstroDispositorPanel: () => null }));
vi.mock("../src/renderers/astroClassical/AstroClassicalPanels", () => ({ AstroClassicalPanels: () => null }));
vi.mock("../src/renderers/astroClassical/AstroLifespanPanel", () => ({ AstroLifespanPanel: () => null }));
vi.mock("../src/renderers/astroClassical/AstroDodecaPanel", () => ({ AstroDodecaPanel: () => null }));

const makeBody = (id: string, lon: number, extra: Record<string, unknown> = {}) => ({
  id, lon, sign: "Aries", signlon: lon, house: "House1", ...extra,
});
const card = (container: HTMLElement, title: string): HTMLElement => {
  const el = within(container).getByRole("heading", { name: title, level: 4 }).closest(".classical-card");
  if (!el) throw new Error(`Missing card ${title}`);
  return el as HTMLElement;
};

describe("古典页的参考端显示口径", () => {
  const chartData = {
    result: {
      chart: {
        isDiurnal: true, houses: [], objects: [
          makeBody("Mercury", 10, { degreeQuality: "D", specialDegree: { pitted: true }, feral: true, apogeeDir: "rising", monomoiria: "Mars" }),
          makeBody("Neptune", 25, { outOfBounds: true, oobDelta: 2, phase: "free", joy: true, ofSect: true, degreeQuality: "B", specialDegree: { fortune: true }, apogeeDir: "falling", monomoiria: "Sun" }),
          makeBody("Moon", 5, { outOfBounds: true, oobDelta: 1, degreeQuality: "E", monomoiria: "Saturn" }),
          makeBody("Sun", 0, { outOfBounds: true, oobDelta: 0.5, degreeQuality: "S", monomoiria: "Venus", ninthPart: "Jupiter", dignities: { face: "Mercury" }, darijan: "Moon" }),
        ],
      },
      receptions: { normal: [{ beneficiary: "Sun", supplier: "Moon", supplierRulerShip: ["ruler"] }, { beneficiary: "Neptune", supplier: "Moon", supplierRulerShip: ["ruler"] }], abnormal: [] },
      mutuals: { normal: [{ planetA: { id: "Sun", rulerShip: ["ruler"] }, planetB: { id: "Moon", rulerShip: ["ruler"] } }, { planetA: { id: "Sun", rulerShip: ["ruler"] }, planetB: { id: "Neptune", rulerShip: ["ruler"] } }], abnormal: [] },
      surround: { attacks: { Sun: { MinDelta: [{ id: "Moon" }, { id: "Neptune" }] } }, houses: { House1: [{ id: "Moon" }, { id: "Neptune" }] }, planets: { Sun: [{ id: "Moon" }, { id: "Neptune" }] } },
      declParallel: { parallel: [["Sun", "Moon", "Neptune"], ["Mercury", "Neptune"]], contraParallel: { Moon: ["Sun", "Neptune"] } },
    },
  };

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
    expect(parallel).toHaveTextContent("海王星");
    expect(parallel).toHaveTextContent("相对");
    expect(parallel).toHaveTextContent("平行星体 2");
    const degree = card(container, "度数主星");
    expect(degree).toHaveTextContent("太阳");
    expect(within(degree).getByLabelText("单度 金星")).toBeInTheDocument();
    expect(within(degree).getByLabelText("九分 木星")).toBeInTheDocument();
    expect(within(degree).getByLabelText("面 水星")).toBeInTheDocument();
    expect(within(degree).getByLabelText("Darijan 月亮")).toBeInTheDocument();
    expect(degree).not.toHaveTextContent("海王星");
    fireEvent.click(within(degree).getByRole("radio", { name: "三分序" }));
    expect(within(degree).getByLabelText("单度 太阳")).toBeInTheDocument();
  });
});

describe("古典接纳与互容详情", () => {
  const chart = {
    result: {
      chart: {
        objects: [
          makeBody("Sun", 10, { house: "House2", ruleHouses: ["House1"] }),
          makeBody("Moon", 20, { house: "House1", ruleHouses: ["House2"] }),
          makeBody("Mars", 30, { house: "House2", ruleHouses: ["House12"] }),
          makeBody("Venus", 40, { house: "House4", ruleHouses: ["House3"] }),
          makeBody("Mercury", 50, { house: "House5" }),
        ],
        houses: [],
      },
      receptions: {
        normal: [{ beneficiary: "Sun", supplier: "Moon", supplierRulerShip: ["ruler", "dayTrip"] }],
        abnormal: [{ beneficiary: "Mars", supplier: "Venus", beneficiaryDignity: ["fall", "partTrip"], supplierRulerShip: ["exile"] }],
      },
      mutuals: {
        normal: [{ planetA: { id: "Sun", rulerShip: ["exalt"] }, planetB: { id: "Moon", rulerShip: ["term"] } }],
        abnormal: [{ planetA: { id: "Mercury", rulerShip: ["fall"] }, planetB: { id: "Mars", rulerShip: ["face"] } }],
      },
    },
  };

  it("古典页按参考端分组展示双方尊贵、拒绝与可判定的联结纯粹度", () => {
    const { rerender } = render(<AstroInfoDeck chartData={chart} persistNatalSnapshot={false} referenceTabsOnly initialTab="classical" />);
    const normalRec = screen.getByRole("group", { name: "正接纳" });
    expect(normalRec).toHaveTextContent("本垣+日三分");
    expect(normalRec).toHaveTextContent("有情·世俗纯粹·互换");
    const abnormalRec = screen.getByRole("group", { name: "邪接纳" });
    expect(abnormalRec).toHaveTextContent("落+共管三分");
    expect(abnormalRec).toHaveTextContent("陷");
    expect(abnormalRec).toHaveTextContent("无情");
    expect(abnormalRec).toHaveTextContent("拒绝");

    const normalMut = screen.getByRole("group", { name: "正互容" });
    expect(normalMut).toHaveTextContent("擢升");
    expect(normalMut).toHaveTextContent("界");
    expect(normalMut).toHaveTextContent("有情·世俗纯粹·互换");
    const abnormalMut = screen.getByRole("group", { name: "邪互容" });
    expect(abnormalMut).toHaveTextContent("落");
    expect(abnormalMut).toHaveTextContent("十度");
    expect(abnormalMut).not.toHaveTextContent(/有情|无情/);

    rerender(<AstroInfoDeck chartData={chart} settings={{ visibleStars: ["Sun", "Moon"] }} persistNatalSnapshot={false} referenceTabsOnly initialTab="classical" />);
    expect(within(screen.getByRole("group", { name: "正接纳" })).getByTitle("太阳")).toBeInTheDocument();
    expect(within(screen.getByRole("group", { name: "邪接纳" })).queryByTitle("火星")).toBeNull();
    expect(within(screen.getByRole("group", { name: "邪互容" })).queryByTitle("水星")).toBeNull();
  });
});

describe("古典围攻、夹宫与围绕详情", () => {
  const bodies = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
  const chart = {
    result: {
      chart: { objects: bodies.map((id, index) => ({ id, lon: index * 30, sign: "Aries", house: "House1" })), houses: [] },
      surround: {
        attacks: {
          Mercury: {
            MinDelta: [{ id: "Sun", aspect: 0, delta: 0 }, { id: "Moon", aspect: -60, delta: 1.25 }],
            MarsSaturn: [{ id: "Mars", aspect: 90, delta: 2.3 }, { id: "Saturn", aspect: -120, delta: 4.1 }],
            SunMoon: [{ id: "Moon", aspect: 60, delta: 0.5 }, { id: "Sun", aspect: -90, delta: 3 }],
            VenusJupiter: [{ id: "Venus", aspect: 120, delta: 6 }, { id: "Jupiter", aspect: -60, delta: 7 }],
          },
        },
        houses: { House1: [{ id: "Mars" }, { id: "Jupiter" }] },
        planets: { Sun: [{ id: "Mercury" }, { id: "Venus" }] },
      },
    },
  };

  it("光线围攻依参考顺序显示两侧相位及其误差", () => {
    const { container } = render(<AstroInfoDeck chartData={chart} persistNatalSnapshot={false} referenceTabsOnly initialTab="classical" />);
    const lines = Array.from(card(container, "光线围攻").querySelectorAll(".classical-line"));
    expect(lines).toHaveLength(4);
    expect(lines.map(line => line.textContent)).toEqual([
      expect.stringMatching(/水星.*太阳.*通过0相位.*月亮.*通过-60相位/),
      expect.stringMatching(/水星.*火星.*通过90相位.*土星.*通过-120相位/),
      expect.stringMatching(/水星.*月亮.*通过60相位.*太阳.*通过-90相位/),
      expect.stringMatching(/水星.*金星.*通过120相位.*木星.*通过-60相位/),
    ]);
    expect(within(lines[0] as HTMLElement).getByTitle("误差0")).toHaveTextContent("通过0相位");
    expect(within(lines[0] as HTMLElement).getByTitle("误差1.25")).toHaveTextContent("通过-60相位");
    expect(within(lines[0] as HTMLElement).getByTitle("太阳").querySelector('span[style*="font-family"]')).toBeInTheDocument();
  });

  it("隐藏围攻参与星时过滤对应记录", () => {
    const { container } = render(<AstroInfoDeck chartData={chart} settings={{ visibleStars: ["Mercury", "Sun", "Moon"] }} persistNatalSnapshot={false} referenceTabsOnly initialTab="classical" />);
    const siege = card(container, "光线围攻");
    expect(siege.querySelectorAll(".classical-line")).toHaveLength(2);
    expect(within(siege).queryByTitle("火星")).toBeNull();
    expect(within(siege).queryByTitle("金星")).toBeNull();
  });

  it("夹宫、夹星和围绕采用参考端的星体符号与宫位名称", () => {
    const { container } = render(<AstroInfoDeck chartData={chart} persistNatalSnapshot={false} referenceTabsOnly initialTab="classical" />);
    const houses = card(container, "夹宫"), planets = card(container, "夹星"), encircle = card(container, "围绕");
    expect(houses.querySelector(".classical-line")).toHaveTextContent(/火星.*与.*木星.*夹.*第一宫/);
    expect(planets.querySelector(".classical-line")).toHaveTextContent(/水星.*与.*金星.*夹.*太阳/);
    expect(within(houses).getByTitle("火星").querySelector('span[style*="font-family"]')).toBeInTheDocument();
    expect(within(planets).getByTitle("太阳").querySelector('span[style*="font-family"]')).toBeInTheDocument();
    expect(encircle.querySelector(".classical-line [style*=font-family]")).toBeInTheDocument();
    expect(houses.querySelector(".cl-label")).toBeNull();
    expect(planets.querySelector(".cl-label")).toBeNull();
  });
});
