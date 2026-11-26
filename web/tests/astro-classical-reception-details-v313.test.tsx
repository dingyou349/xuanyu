import React from "react";
import { afterEach, expect, it, vi } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { AstroInfoDeck } from "../src/renderers/AstroInfoDeck";

vi.mock("../src/renderers/astroClassical/AstroDispositorPanel", () => ({ AstroDispositorPanel: () => null }));
vi.mock("../src/renderers/astroClassical/AstroClassicalPanels", () => ({ AstroClassicalPanels: () => null }));
vi.mock("../src/renderers/astroClassical/AstroLifespanPanel", () => ({ AstroLifespanPanel: () => null }));
vi.mock("../src/renderers/astroClassical/AstroDodecaPanel", () => ({ AstroDodecaPanel: () => null }));

const body = (id: string, lon: number, house: string, ruleHouses?: string[]) => ({
  id, lon, sign: "Aries", signlon: lon, house, ruleHouses,
});
const chart = { result: {
  chart: { objects: [
    body("Sun", 10, "House2", ["House1"]), body("Moon", 20, "House1", ["House2"]),
    body("Mars", 30, "House2", ["House12"]), body("Venus", 40, "House4", ["House3"]),
    body("Mercury", 50, "House5"),
  ], houses: [] },
  receptions: {
    normal: [{ beneficiary: "Sun", supplier: "Moon", supplierRulerShip: ["ruler", "dayTrip"] }],
    abnormal: [{ beneficiary: "Mars", supplier: "Venus", beneficiaryDignity: ["fall", "partTrip"], supplierRulerShip: ["exile"] }],
  },
  mutuals: {
    normal: [{ planetA: { id: "Sun", rulerShip: ["exalt"] }, planetB: { id: "Moon", rulerShip: ["term"] } }],
    abnormal: [{ planetA: { id: "Mercury", rulerShip: ["fall"] }, planetB: { id: "Mars", rulerShip: ["face"] } }],
  },
} };

afterEach(() => { cleanup(); localStorage.clear(); });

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
  expect(abnormalMut).not.toHaveTextContent(/有情|无情/); // 水星缺少主宰宫，不推断纯粹度。

  rerender(<AstroInfoDeck chartData={chart} settings={{ visibleStars: ["Sun", "Moon"] }} persistNatalSnapshot={false} referenceTabsOnly initialTab="classical" />);
  expect(within(screen.getByRole("group", { name: "正接纳" })).getByTitle("太阳")).toBeInTheDocument();
  expect(within(screen.getByRole("group", { name: "邪接纳" })).queryByTitle("火星")).toBeNull();
  expect(within(screen.getByRole("group", { name: "邪互容" })).queryByTitle("水星")).toBeNull();
});
