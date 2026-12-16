import React from "react";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { AstroWheel } from "../src/renderers/astro/AstroWheel";
import { AstroDualWheel } from "../src/renderers/astro/AstroDualWheel";
import { AstroWheelArtChart } from "../src/renderers/astro/AstroWheelArtChart";
import { AstroDoubleWheel } from "../src/direction/components/AstroDoubleWheel";
import { AstroReturnComparisonWheel } from "../src/direction/AstroReturnComparisonWheel";
import { SixHouseWheel } from "../src/renderers/auxiliary/SixHouseWheel";
import { BabylonReferenceWheel } from "../src/renderers/babylon/BabylonReferenceWheel";
import { GeoMancyHouseWheel } from "../src/renderers/geomancy/GeomancyHouseWheel";
import { GlobalSettingsDialog } from "../src/shell/GlobalSettingsDialog";
import {
  readGlobalSettings,
  resetGlobalSettings,
  writeGlobalSettings,
} from "../src/shell/globalSettings";
import {
  ASTRO_WHEEL_VISUAL_STORAGE_KEY,
  readAstroWheelVisualStyle,
  writeAstroWheelVisualStyle,
} from "../src/renderers/astro/astroWheelVisualStore";
import { readWheelArt, writeWheelArt } from "../src/renderers/astroSettings/wheelArtStore";
import type { SixHouseFrame } from "../src/platform/auxiliary/sixHouses";

const SAMPLE_HOUSES = Array.from({ length: 12 }, (_, i) => ({
  id: `House${i + 1}`,
  house: i + 1,
  lon: i * 30,
  size: 30,
}));

const SAMPLE_OBJECTS = [
  { id: "Sun", lon: 359.999, house: "House12", movedir: "Direct", lonspeed: 1.0, sign: "Pisces", signlon: 29.999 },
  { id: "Moon", lon: 120.5, house: "House5", movedir: "Direct", lonspeed: 13.1, sign: "Leo", signlon: 0.5 },
  { id: "Mercury", lon: 42.25, house: "House2", movedir: "Retrograde", lonspeed: -0.6, sign: "Taurus", signlon: 12.25 },
  { id: "Asc", lon: 0, house: "House1", sign: "Aries", signlon: 0 },
  { id: "MC", lon: 270, house: "House10", sign: "Capricorn", signlon: 0 },
];

const SAMPLE_CHART = {
  result: {
    aspects: [{ p1: "Sun", p2: "Moon", aspectDeg: 120, orb: 0.5 }],
    chart: {
      isDiurnal: true,
      houses: SAMPLE_HOUSES,
      objects: SAMPLE_OBJECTS,
    },
  },
};

const SAMPLE_RETURN_CHART = {
  result: {
    chart: {
      isDiurnal: true,
      houses: SAMPLE_HOUSES,
      objects: [
        { id: "Sun", lon: 10.0, house: "House1", movedir: "Direct", sign: "Aries", signlon: 10.0 },
        { id: "Moon", lon: 215.5, house: "House8", movedir: "Direct", sign: "Scorpio", signlon: 5.5 },
        { id: "Asc", lon: 15, house: "House1", sign: "Aries", signlon: 15 },
      ],
    },
  },
};

const SIX_HOUSE_FRAME: SixHouseFrame = {
  key: "meridian",
  label: "子午局",
  cusps: Array.from({ length: 12 }, (_, i) => i * 30),
  equal: false,
  firstCusp: 0,
  tenthCusp: 270,
  placements: {},
  anchorSource: "chart",
};

const GEOMANCY_READING: Record<string, unknown> = {
  ascendantSignZh: "白羊座",
  settings: { house_projection: "astro_from_chart", direction: "LTR" },
  planetPlacement: { Sun: [1], Moon: [4] },
  houses: Array.from({ length: 12 }, (_, i) => ({
    house: i + 1,
    sign: ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo", "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"][i],
    signZh: "白羊座",
    figure: { nameZh: "获得" },
    roles: i === 0 ? ["querent"] : [],
  })),
};

describe("global astro wheel unification", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    document.documentElement.setAttribute("data-theme", "paper");
    document.documentElement.setAttribute("data-xuanyu-tone", "xuan");
  });

  it("非本命单盘默认渲染现代天球仪并正确处理 359.999° 进位与统一工具栏", () => {
    const { container } = render(<AstroWheel chartData={SAMPLE_CHART} />);

    const shell = container.querySelector(".pc-astro-wheel-container");
    expect(shell).toHaveAttribute("data-wheel-visual", "astrolabe");
    expect(shell).toHaveAttribute("data-astrolabe-palette", "paper");
    expect(container.querySelector('[data-astrolabe-wheel="true"]')).toBeTruthy();

    // 359.999° rounds to 360°00′ -> 0°00′ 白羊座 (no 30°00′ or 60′ overflow)
    const sunNode = container.querySelector('[data-natal-point="Sun"]');
    expect(sunNode?.getAttribute("aria-label")).toContain("白羊座 0°00′");

    // Unified toolbar dropdown exists on non-natal wheels too
    expect(screen.getByRole("button", { name: "星盘样式：天球仪" })).toBeInTheDocument();
  });

  it("启用古典叠层（如界限环）时自动切换至兼容古典细线绘盘同时保留全局皮肤标记", () => {
    const { container } = render(
      <AstroWheel chartData={SAMPLE_CHART} settings={{ showBounds: true }} />,
    );

    const shell = container.querySelector(".pc-astro-wheel-container");
    expect(shell).toHaveAttribute("data-wheel-visual", "astrolabe");
    expect(container.querySelector('[data-astrolabe-wheel="true"]')).toBeNull();
    expect(container.querySelector("[data-single-term-sign]")).toBeTruthy();
  });

  it("GlobalSettingsDialog 切换全站星盘样式时所有单盘/双盘/方盘/特型西占盘即时同步", () => {
    const { container } = render(
      <div>
        <GlobalSettingsDialog open onClose={() => {}} />
        <AstroWheel chartData={SAMPLE_CHART} />
        <AstroDualWheel
          innerPoints={[{ id: "Sun", lon: 15 }, { id: "Moon", lon: 120 }]}
          outerPoints={[{ id: "Sun", lon: 195 }, { id: "Mars", lon: 250 }]}
        />
        <AstroDoubleWheel
          natalChart={SAMPLE_CHART.result.chart}
          dirChart={SAMPLE_RETURN_CHART.result.chart}
          mode="tropical"
        />
        <AstroReturnComparisonWheel
          natal={{ result: { chart: SAMPLE_CHART.result.chart, aspects: { normalAsp: { Sun: { Exact: [{ id: "Moon", asp: 120 }] } } } } }}
          returned={SAMPLE_RETURN_CHART}
        />
        <AstroWheelArtChart chartData={SAMPLE_CHART} wheelArt="hellenistic" />
        <SixHouseWheel frame={SIX_HOUSE_FRAME} points={[{ id: "Sun", lon: 280 }]} />
        <BabylonReferenceWheel
          rows={[{ key: "sun", cn: "日", lon: 45, deg: 15, combust: false }]}
          solstice="B8"
        />
        <GeoMancyHouseWheel reading={GEOMANCY_READING} />
      </div>,
    );

    const allTracked = () => Array.from(container.querySelectorAll("[data-wheel-visual]"));
    expect(allTracked().length).toBeGreaterThanOrEqual(8);
    expect(allTracked().every((el) => el.getAttribute("data-wheel-visual") === "astrolabe")).toBe(true);

    const dialog = screen.getByRole("dialog");
    fireEvent.click(within(dialog).getByRole("radio", { name: "星曜暗盘" }));

    expect(readAstroWheelVisualStyle()).toBe("celestial_dark");
    expect(readGlobalSettings().wheelVisualStyle).toBe("celestial_dark");
    expect(allTracked().every((el) => el.getAttribute("data-wheel-visual") === "celestial_dark")).toBe(true);
    expect(allTracked().every((el) => el.getAttribute("data-astrolabe-palette") === "celestial_dark")).toBe(true);

    fireEvent.click(within(dialog).getByRole("radio", { name: "古典细线" }));
    expect(readAstroWheelVisualStyle()).toBe("classical");
    expect(allTracked().every((el) => el.getAttribute("data-wheel-visual") === "classical")).toBe(true);
    expect(container.querySelector('[data-astrolabe-wheel="true"]')).toBeNull();

    // Reset restores both wheelVisualStyle ("astrolabe") and wheelArt ("classic")
    act(() => {
      writeWheelArt("medieval");
    });
    expect(readWheelArt()).toBe("medieval");
    fireEvent.click(within(dialog).getByRole("button", { name: "恢复默认" }));
    expect(readAstroWheelVisualStyle()).toBe("astrolabe");
    expect(readWheelArt()).toBe("classic");
  });

  it("兼容旧版 localStorage 键迁移并在 resetGlobalSettings 后归位默认", () => {
    localStorage.setItem(ASTRO_WHEEL_VISUAL_STORAGE_KEY, "celestial_dark");
    expect(readGlobalSettings().wheelVisualStyle).toBe("celestial_dark");
    expect(readAstroWheelVisualStyle()).toBe("celestial_dark");

    writeAstroWheelVisualStyle("classical");
    expect(readGlobalSettings().wheelVisualStyle).toBe("classical");

    writeGlobalSettings({ wheelVisualStyle: "celestial_dark" });
    expect(readAstroWheelVisualStyle()).toBe("celestial_dark");

    resetGlobalSettings();
    expect(readGlobalSettings().wheelVisualStyle).toBe("astrolabe");
    expect(readAstroWheelVisualStyle()).toBe("astrolabe");
  });
});
