import React from "react";
import { expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SixHouseWheel } from "../src/renderers/auxiliary/SixHouseWheel";
import { astroWheelPalette } from "../src/renderers/astro/astroWheelPresentation";
import * as AstroText from "../src/renderers/astroClassical/astroText.js";
import type { SixHouseFrame } from "../src/platform/auxiliary/sixHouses";

it("六宫框轮盘按主题显示字形，虚星笔画在缩放后保持清晰", () => {
  const frame: SixHouseFrame = {
    key: "meridian", label: "子午局", cusps: Array.from({ length: 12 }, (_, i) => i * 30),
    equal: false, firstCusp: 0, tenthCusp: 270, placements: {}, anchorSource: "chart",
  };
  const points = [{ id: "Sun", lon: 280 }, { id: "Cupido", lon: 20 }];
  const { rerender } = render(<SixHouseWheel frame={frame} points={points} size={200} showLabel={false} />);
  const wheel = screen.getByRole("img", { name: "子午局六宫框轮盘" });
  const titles = Array.from(wheel.querySelectorAll("title"));
  const sun = titles.find(title => title.textContent?.includes("太阳"))!.parentElement!.querySelector("text")!;
  const cupido = titles.find(title => title.textContent?.includes("丘比特"))!.parentElement!.querySelector("path")!;
  expect(wheel.querySelector("circle")).toHaveAttribute("stroke", astroWheelPalette().ringStroke);
  expect(wheel.querySelector('[data-wheel-sign="Aries"]')).toHaveTextContent(AstroText.AstroMsg.Aries);
  expect(sun).toHaveAttribute("font-family", "ywastrochart");
  expect(sun).toHaveTextContent(AstroText.AstroMsg.Sun);
  expect(wheel.textContent).not.toContain("子午局");
  expect(wheel.style.color).toContain("--xy-text");
  expect(sun).toHaveAttribute("fill", "currentColor");
  expect(sun).toHaveAttribute("font-size", "9");
  expect(cupido).toHaveAttribute("stroke", "currentColor");
  expect(cupido).toHaveAttribute("vector-effect", "non-scaling-stroke");
  rerender(<SixHouseWheel frame={frame} points={points} size={400} showLabel={false} />);
  expect(wheel).toHaveAttribute("viewBox", "0 0 400 400");
  expect(sun).toHaveAttribute("font-size", "15");
});
