import React from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { render } from "@testing-library/react";
import { AstroWheel } from "../src/renderers/astro/AstroWheel";

const houses = Array.from({ length: 12 }, (_, i) => ({ id: `House${i + 1}`, lon: i * 30, size: 30 }));
const wheel = (point: Record<string, unknown>) => ({ result: { chart: {
  houses, objects: [{ id: "Asc", lon: 0 }, { id: "MC", lon: 270 }, point],
} } });
const settings = { referencePalette: true, referenceAngleLines: true,
  referenceAspects: { enabled: [0, 60, 90, 120, 180], includeOuter: false } };

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("骰子盘的重点宫位", () => {
  it("优先使用后端落宫，遮罩其他宫位；天象盘没有遮罩", () => {
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(() => ({ width: 800, height: 800 } as DOMRect));
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    // 黄经仍在第一宫，但 5° 宫头前移规则令它属于第二宫。
    const chartData = wheel({ id: "Sun", lon: 28, house: "House2" });
    const view = render(<AstroWheel chartData={chartData} settings={{ ...settings, keyPlanets: ["Sun"] }} />);
    expect(view.container.querySelectorAll('[data-dice-house-mask="key"]')).toHaveLength(1);
    expect(view.container.querySelector('[data-dice-house-mask="key"]')).toHaveAttribute("data-house-id", "House2");
    expect(view.container.querySelectorAll('[data-dice-house-mask="other"]')).toHaveLength(11);
    view.rerender(<AstroWheel chartData={chartData} settings={settings} />);
    expect(view.container.querySelectorAll("[data-dice-house-mask]")).toHaveLength(0);
  });

  it("星体缺少落宫字段时，按真实宫头弧度回退，支持跨零度", () => {
    const rotated = houses.map(h => ({ ...h, lon: (h.lon + 345) % 360 }));
    const chartData = { result: { chart: { houses: rotated, objects: [{ id: "Asc", lon: 345 }, { id: "Moon", lon: 4 }] } } };
    const view = render(<AstroWheel chartData={chartData} settings={{ ...settings, keyPlanets: ["Moon"] }} />);
    expect(view.container.querySelector('[data-dice-house-mask="key"]')).toHaveAttribute("data-house-id", "House1");
  });

  it("骰子盘的中点使用参考端字形和中文名称，而不是挤在一起的内部标识", () => {
    const chartData = { result: { chart: { houses, objects: [
      { id: "Asc", lon: 0 },
      { id: "MoonSun", lon: 30 },
      { id: "SaturnMars", lon: 120 },
      { id: "JupiterVenus", lon: 210 },
    ] } } };
    const view = render(<AstroWheel chartData={chartData} settings={{ ...settings,
      visibleStars: ["MoonSun", "SaturnMars", "JupiterVenus"] }} />);
    for (const [id, glyph, label] of [
      ["MoonSun", "Q", "日月中点"], ["SaturnMars", "X", "火土中点"], ["JupiterVenus", "U", "金木中点"],
    ]) {
      expect(view.container.querySelector(`[data-natal-glyph="${id}"]`)).toHaveTextContent(glyph);
      expect(view.container.querySelector(`[data-natal-point="${id}"] title`)).toHaveTextContent(label);
    }
  });
});
