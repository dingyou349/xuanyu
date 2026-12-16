import React from "react";
import { render } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { AstroWheel } from "../src/renderers/astro/AstroWheel";
import { writeAstroWheelVisualStyle } from "../src/renderers/astro/astroWheelVisualStore";

beforeEach(() => {
  localStorage.clear();
  writeAstroWheelVisualStyle("classical");
});

const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: (17 + i * 30) % 360 }));
const chartData = { result: { chart: { houses, objects: [{ id: "Sun", lon: 80 }, { id: "Asc", lon: 17 }], isDiurnal: true } } };
const base = { referencePalette: true, referenceAngleLines: true, showCuspDegrees: true, showPlanets: true, showHouses: true };

describe("经典圆盘外环", () => {
  it("清简按宫头分带；经典按十二星座分带", () => {
    const view = render(<AstroWheel chartData={chartData} settings={{ ...base, ringStyle: "current" }} />);
    expect(view.container.querySelectorAll("[data-cusp-degree]")).toHaveLength(12);
    expect(view.container.querySelectorAll("[data-zodiac-band]")).toHaveLength(0);
    view.rerender(<AstroWheel chartData={chartData} settings={{ ...base, ringStyle: "original" }} />);
    expect(view.container.querySelectorAll("[data-cusp-degree]")).toHaveLength(0);
    expect(view.container.querySelectorAll("[data-zodiac-band]")).toHaveLength(12);
  });
});
