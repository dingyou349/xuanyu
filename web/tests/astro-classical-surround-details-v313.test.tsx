import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { AstroInfoDeck } from "../src/renderers/AstroInfoDeck";

vi.mock("../src/renderers/astroClassical/AstroDispositorPanel", () => ({ AstroDispositorPanel: () => null }));
vi.mock("../src/renderers/astroClassical/AstroClassicalPanels", () => ({ AstroClassicalPanels: () => null }));
vi.mock("../src/renderers/astroClassical/AstroLifespanPanel", () => ({ AstroLifespanPanel: () => null }));
vi.mock("../src/renderers/astroClassical/AstroDodecaPanel", () => ({ AstroDodecaPanel: () => null }));

const bodies = ["Sun", "Moon", "Mercury", "Venus", "Mars", "Jupiter", "Saturn"];
const chart = { result: {
  chart: { objects: bodies.map((id, index) => ({ id, lon: index * 30, sign: "Aries", house: "House1" })), houses: [] },
  surround: { attacks: { Mercury: {
    MinDelta: [{ id: "Sun", aspect: 0, delta: 0 }, { id: "Moon", aspect: -60, delta: 1.25 }],
    MarsSaturn: [{ id: "Mars", aspect: 90, delta: 2.3 }, { id: "Saturn", aspect: -120, delta: 4.1 }],
    SunMoon: [{ id: "Moon", aspect: 60, delta: 0.5 }, { id: "Sun", aspect: -90, delta: 3 }],
    VenusJupiter: [{ id: "Venus", aspect: 120, delta: 6 }, { id: "Jupiter", aspect: -60, delta: 7 }],
  } },
    houses: { House1: [{ id: "Mars" }, { id: "Jupiter" }] },
    planets: { Sun: [{ id: "Mercury" }, { id: "Venus" }] },
  },
} };

afterEach(() => { cleanup(); localStorage.clear(); });

it("光线围攻依参考顺序显示两侧相位及其误差", () => {
  render(<AstroInfoDeck chartData={chart} persistNatalSnapshot={false} referenceTabsOnly initialTab="classical" />);
  const card = screen.getByText("光线围攻").closest(".classical-card") as HTMLElement;
  const lines = Array.from(card.querySelectorAll(".classical-line"));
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
  render(<AstroInfoDeck chartData={chart} settings={{ visibleStars: ["Mercury", "Sun", "Moon"] }} persistNatalSnapshot={false} referenceTabsOnly initialTab="classical" />);
  const card = screen.getByText("光线围攻").closest(".classical-card") as HTMLElement;
  expect(card.querySelectorAll(".classical-line")).toHaveLength(2);
  expect(within(card).queryByTitle("火星")).toBeNull();
  expect(within(card).queryByTitle("金星")).toBeNull();
});


it("夹宫、夹星和围绕采用参考端的星体符号与宫位名称", () => {
  render(<AstroInfoDeck chartData={chart} persistNatalSnapshot={false} referenceTabsOnly initialTab="classical" />);
  const houses = screen.getByRole("heading", { name: "夹宫", level: 4 }).closest(".classical-card") as HTMLElement;
  const planets = screen.getByRole("heading", { name: "夹星", level: 4 }).closest(".classical-card") as HTMLElement;
  const encircle = screen.getByRole("heading", { name: "围绕", level: 4 }).closest(".classical-card") as HTMLElement;
  expect(houses.querySelector(".classical-line")).toHaveTextContent(/火星.*与.*木星.*夹.*第一宫/);
  expect(planets.querySelector(".classical-line")).toHaveTextContent(/水星.*与.*金星.*夹.*太阳/);
  expect(within(houses).getByTitle("火星").querySelector('span[style*="font-family"]')).toBeInTheDocument();
  expect(within(planets).getByTitle("太阳").querySelector('span[style*="font-family"]')).toBeInTheDocument();
  expect(encircle.querySelector(".classical-line [style*=font-family]")).toBeInTheDocument();
  expect(houses.querySelector(".cl-label")).toBeNull();
  expect(planets.querySelector(".cl-label")).toBeNull();
});
