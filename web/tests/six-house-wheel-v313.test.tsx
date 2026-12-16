import React from "react";
import { beforeEach, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { SixHouseWheel } from "../src/renderers/auxiliary/SixHouseWheel";
import { astroWheelPalette } from "../src/renderers/astro/astroWheelPresentation";
import { writeAstroWheelVisualStyle } from "../src/renderers/astro/astroWheelVisualStore";
import type { SixHouseFrame } from "../src/platform/auxiliary/sixHouses";

beforeEach(() => {
  localStorage.clear();
  writeAstroWheelVisualStyle("classical");
});

it("六宫框轮盘按主题显示字形，虚星笔画在缩放后保持清晰", () => {
  const frame: SixHouseFrame = {
    key: "meridian", label: "子午局", cusps: Array.from({ length: 12 }, (_, i) => i * 30),
    equal: false, firstCusp: 0, tenthCusp: 270, placements: {}, anchorSource: "chart",
  };
  const points = [{ id: "Sun", lon: 280 }, { id: "Cupido", lon: 20 }];
  const { rerender } = render(<SixHouseWheel frame={frame} points={points} size={200} showLabel={false} />);
  const wheel = screen.getByRole("img", { name: "子午局六宫框轮盘" });
  const titles = Array.from(wheel.querySelectorAll("title"));
  const sun = titles.find(title => title.textContent?.includes("太阳"))!.parentElement!.querySelector('[data-planet-id="Sun"]')!;
  const cupido = titles.find(title => title.textContent?.includes("丘比特"))!.parentElement!.querySelector('[data-planet-id="Cupido"]')!;
  expect(wheel.querySelector("circle")).toHaveAttribute("stroke", astroWheelPalette().ringStroke);
  expect(wheel.querySelector('[data-wheel-sign="Aries"] path')).not.toBeNull();
  expect(sun.querySelector("path")).not.toBeNull();
  expect(cupido.querySelector("path")).not.toBeNull();
  expect(wheel.textContent).not.toContain("子午局");
  expect(wheel.style.color).toContain("--xy-text");
  expect(sun).toHaveAttribute("fill", "currentColor");
  expect(cupido).toHaveAttribute("fill", "currentColor");
  const size200 = Number(sun.getAttribute("data-glyph-size"));
  expect(size200).toBeGreaterThan(0);
  rerender(<SixHouseWheel frame={frame} points={points} size={400} showLabel={false} />);
  expect(wheel).toHaveAttribute("viewBox", "0 0 400 400");
  expect(Number(sun.getAttribute("data-glyph-size"))).toBeGreaterThan(size200);
});
