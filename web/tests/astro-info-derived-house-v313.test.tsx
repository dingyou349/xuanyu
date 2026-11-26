import React from "react";
import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AstroInfoDeck } from "../src/renderers/AstroInfoDeck";

it("变换后以整宫划分的派生盘显示实际宫制，不误标母盘宫制", () => {
  const chart = { params: { hsys: 1 }, result: { params: { hsysDerived: "wholeFromAsc" }, chart: {
    hsys: "Alcabitius", houses: [{ id: "House1", sign: "Aries", lon: 0 }], objects: []
  } } };
  render(<AstroInfoDeck chartData={chart} persistNatalSnapshot={false} referenceTabsOnly />);
  expect(screen.getByText("整宫(变换后上升)")).toBeVisible();
});

it.each([
  [{}, { zodiacal: "Tropical" }, "回归黄道"],
  [{}, { zodiacal: "Sidereal" }, "恒星黄道"],
  [{ zodiacal: 0 }, { zodiacal: "Sidereal" }, "回归黄道"],
  [{ zodiacal: 1 }, { zodiacal: "Tropical" }, "恒星黄道"],
  [{}, {}, "--"],
])("信息栏按排盘口径显示黄道（%o / %o）", (params, perchart, expected) => {
  const chart = { params, result: { chart: { ...perchart, houses: [], objects: [] } } };
  render(<AstroInfoDeck chartData={chart} persistNatalSnapshot={false} referenceTabsOnly />);
  expect(screen.getByText("黄道").parentElement).toHaveTextContent(expected);
});
