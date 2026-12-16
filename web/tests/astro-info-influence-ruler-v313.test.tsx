import React from "react";
import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { AstroInfoDeck } from "../src/renderers/astro/AstroInfoDeck";

it("影响盘命主星跟随交换后的上升点，而非原宫头", () => {
  const chart = { result: { chart: {
    houses: [{ id: "House1", sign: "Aries", lon: 13 }],
    objects: [
      { id: "Asc", sign: "Cancer", lon: 93 },
      { id: "Moon", sign: "Virgo", lon: 169, house: "House6" },
      { id: "Mars", sign: "Taurus", lon: 45, house: "House2" },
    ],
  } } };
  const { container } = render(<AstroInfoDeck chartData={chart} />);
  expect(container.querySelector('[data-planet-id="Moon"]')).toBeInTheDocument();
  expect(screen.getByText(/落6宫 - 奴仆宫/)).toBeInTheDocument();
  expect(screen.getByText("处女座")).toBeInTheDocument();
});

it("命主星存在但宫位或星座缺失时仍显示可用信息", () => {
  const chart = { result: { chart: {
    houses: [{ id: "House1", sign: "Aries", lon: 13 }],
    objects: [{ id: "Mars", lon: 45 }],
  } } };
  const { container } = render(<AstroInfoDeck chartData={chart} />);
  expect(container.querySelector('[data-planet-id="Mars"]')).toBeInTheDocument();
  expect(screen.getByText(/落\?/)).toBeInTheDocument();
  expect(screen.getByText(/--座/)).toBeInTheDocument();
});
