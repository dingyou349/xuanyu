import React from "react";
import { fireEvent, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AstroWheel } from "../src/renderers/astro/AstroWheel";
import { writeAstroWheelVisualStyle } from "../src/renderers/astro/astroWheelVisualStore";
import { toCoord } from "../src/renderers/astro/astroWheelMath";

const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30 }));
const objects = [
  { id: "Sun", lon: 359, movedir: "Direct" },
  { id: "Moon", lon: 0, movedir: "Retrograde" },
  { id: "Mercury", lon: 1 },
  { id: "Venus", lon: 2 },
  { id: "Mars", lon: 3 },
  { id: "Jupiter", lon: 4 },
];
const chart = {
  result: {
    chart: { houses, objects },
    aspects: { normalAsp: { Sun: { Exact: [{ id: "Mars", asp: 90 }] } } },
  },
};

beforeEach(() => {
  localStorage.clear();
  writeAstroWheelVisualStyle("classical");
});

describe("mobile natal wheel", () => {
  it("keeps real objects legible and selectable, and draws aspects at their real longitudes", () => {
    const onSelect = vi.fn();
    const { container, getByRole } = render(<AstroWheel chartData={chart} mobileCompact onSelectObject={onSelect} />);
    const svg = container.querySelector("svg[data-mobile-wheel]")!;
    expect(svg).not.toBeNull();
    expect(svg.querySelectorAll("[data-mobile-sign]")).toHaveLength(12);
    expect(svg.querySelectorAll("[data-mobile-point]")).toHaveLength(objects.length);

    const glyphs = [...svg.querySelectorAll<SVGElement>("[data-natal-glyph]")];
    // Reference-style glyphs keep a minimum readable size and never overlap after decluttering.
    expect(glyphs.every((glyph) => Number(glyph.getAttribute("data-glyph-size") ?? glyph.getAttribute("font-size")) >= 30)).toBe(true);
    for (let i = 0; i < glyphs.length; i++) for (let j = i + 1; j < glyphs.length; j++) {
      const gx = (el: SVGElement) => Number(el.getAttribute("data-glyph-x") ?? el.getAttribute("x"));
      const gy = (el: SVGElement) => Number(el.getAttribute("data-glyph-y") ?? el.getAttribute("y"));
      const dx = gx(glyphs[i]) - gx(glyphs[j]);
      const dy = gy(glyphs[i]) - gy(glyphs[j]);
      expect(Math.hypot(dx, dy)).toBeGreaterThanOrEqual(33);
    }

    const sun = getByRole("button", { name: /太阳.*双鱼.*29°/ });
    fireEvent.keyDown(sun, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "Sun", lon: 359 }), sun);
    const aspect = svg.querySelector("[data-mobile-aspect] line")!;
    const expectedSun = toCoord(359, 248, 0);
    const expectedMars = toCoord(3, 248, 0);
    expect(Number(aspect.getAttribute("x1"))).toBeCloseTo(expectedSun.x);
    expect(Number(aspect.getAttribute("y1"))).toBeCloseTo(expectedSun.y);
    expect(Number(aspect.getAttribute("x2"))).toBeCloseTo(expectedMars.x);
    expect(Number(aspect.getAttribute("y2"))).toBeCloseTo(expectedMars.y);
  });

  it("honors visibility controls and leaves the detailed wheel available", () => {
    const view = render(<AstroWheel chartData={chart} mobileCompact settings={{ showPlanets: false, showHouses: false, showAspectLines: false }} />);
    expect(view.container.querySelectorAll("[data-mobile-point], [data-mobile-house], [data-mobile-aspect]")).toHaveLength(0);
    view.rerender(<AstroWheel chartData={chart} />);
    expect(view.container.querySelector("[data-mobile-wheel]")).toBeNull();
    expect(view.container.querySelector('[data-natal-planet-degree="Sun"]')).not.toBeNull();
  });

  it("shows only supplied axis positions and respects the angle visibility setting", () => {
    const withAxes = { result: { ...chart.result, chart: { ...chart.result.chart, axes: { Asc: { lon: 5 }, MC: { lon: 275 } } } } };
    const view = render(<AstroWheel chartData={withAxes} mobileCompact />);
    expect(view.container.querySelector('[data-mobile-axis="Asc"]')?.getAttribute("data-longitude")).toBe("5");
    expect(view.container.querySelector('[data-mobile-axis="Desc"]')?.getAttribute("data-longitude")).toBe("185");
    expect(view.container.querySelector('[data-mobile-axis="MC"]')?.getAttribute("data-longitude")).toBe("275");
    expect(view.container.querySelector('[data-mobile-axis="IC"]')?.getAttribute("data-longitude")).toBe("95");
    view.rerender(<AstroWheel chartData={withAxes} mobileCompact settings={{ showAngles: false }} />);
    expect(view.container.querySelector("[data-mobile-axis]")).toBeNull();
    view.rerender(<AstroWheel chartData={{ result: { chart: { objects } } }} mobileCompact />);
    expect(view.container.querySelector("[data-mobile-axis]")).toBeNull();
  });

  it("allows selecting visible angles and reflects selection from the position list", () => {
    const withAxes = { result: { ...chart.result, chart: { ...chart.result.chart, axes: { Asc: { lon: 5 }, MC: { lon: 275 } } } } };
    const onSelect = vi.fn();
    const view = render(<AstroWheel chartData={withAxes} mobileCompact selectedId="Asc" onSelectObject={onSelect}
      settings={{ visibleStars: ["Asc", "Desc", "MC", "IC"] }} />);
    const asc = view.getByRole("button", { name: /上升.*白羊.*5°00/ });
    expect(asc).toHaveAttribute("aria-pressed", "true");
    fireEvent.keyDown(asc, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "Asc", lon: 5 }), asc);
    expect(view.getByRole("button", { name: /下降.*天秤.*5°00/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("keeps enabled advanced ring annotations in the detailed view", () => {
    const view = render(<AstroWheel chartData={chart} mobileCompact settings={{ showBounds: true }} />);
    expect(view.container.querySelector("[data-mobile-wheel]")).toBeNull();
    expect(view.container.querySelector("[data-single-term-sign]")).not.toBeNull();
  });
});
