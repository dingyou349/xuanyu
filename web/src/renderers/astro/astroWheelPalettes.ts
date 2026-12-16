import type { ThemeId } from "../../theme";
import { detectChartThemeTone, readChartPalette } from "../../design/useChartPalette";
import type { AstroWheelVisualStyle } from "./astroWheelVisualStore";

export type AstroElementKey = "fire" | "earth" | "air" | "water";

export interface AstrolabePalette {
  id: "paper" | "snow" | "ink" | "celestial_dark" | "brass_armillary" | "illuminated_codex";
  isDark: boolean;
  /** Radial disc backdrop stops (center -> edge). */
  discCenter: string;
  discEdge: string;
  innerSkyCenter: string;
  innerSkyEdge: string;
  /** Concentric strokes & horological bezel ticks. */
  outerRim: string;
  ringStroke: string;
  ringSubtle: string;
  houseLine: string;
  houseOddFill: string;
  tickMajor: string;
  tickMid: string;
  tickMinor: string;
  /** Cardinal axes (ASC-DSC horizon / MC-IC meridian). */
  horizonAxis: string;
  meridianAxis: string;
  axisBadgeBg: string;
  /** Typography & retrograde. */
  textPrimary: string;
  textMuted: string;
  houseNum: string;
  houseNumAngular: string;
  retroColor: string;
  /** Focus halo & pill surfaces. */
  focusRing: string;
  focusFill: string;
  pillBg: string;
  pillBorder: string;
  /** Four-element mineral/gem palette. */
  elements: Record<AstroElementKey, string>;
  elementBandOpacity: number;
  /** Aspect chord palette keyed by degree. */
  aspects: Record<number, string>;
}

const PAPER_PALETTE: AstrolabePalette = {
  id: "paper",
  isDark: false,
  discCenter: "#FCF9F2",
  discEdge: "#F3EDE0",
  innerSkyCenter: "#FFFDF8",
  innerSkyEdge: "#F6F1E7",
  outerRim: "#1B4A45",
  ringStroke: "rgba(20, 89, 82, 0.42)",
  ringSubtle: "rgba(20, 89, 82, 0.16)",
  houseLine: "rgba(20, 89, 82, 0.18)",
  houseOddFill: "rgba(20, 89, 82, 0.024)",
  tickMajor: "rgba(20, 89, 82, 0.62)",
  tickMid: "rgba(42, 60, 56, 0.36)",
  tickMinor: "rgba(42, 60, 56, 0.16)",
  horizonAxis: "#A83624",
  meridianAxis: "#145952",
  axisBadgeBg: "#FCF9F2",
  textPrimary: "#1A1714",
  textMuted: "#635B50",
  houseNum: "#635B50",
  houseNumAngular: "#145952",
  retroColor: "#B83B1D",
  focusRing: "#145952",
  focusFill: "rgba(20, 89, 82, 0.12)",
  pillBg: "#FCF9F2",
  pillBorder: "rgba(20, 89, 82, 0.34)",
  elements: {
    fire: "#B83D1F",
    earth: "#865A18",
    air: "#166668",
    water: "#25568E",
  },
  elementBandOpacity: 0.105,
  aspects: {
    0: "#825B18",
    30: "#635B50",
    45: "#6A4D85",
    60: "#166668",
    90: "#B83B1D",
    120: "#1B6E4C",
    150: "#6A4D85",
    180: "#9A3359",
  },
};

const SNOW_PALETTE: AstrolabePalette = {
  id: "snow",
  isDark: false,
  discCenter: "#FFFFFF",
  discEdge: "#F3F4F7",
  innerSkyCenter: "#FFFFFF",
  innerSkyEdge: "#F8F9FB",
  outerRim: "#125750",
  ringStroke: "rgba(18, 87, 80, 0.38)",
  ringSubtle: "rgba(18, 87, 80, 0.16)",
  houseLine: "rgba(18, 87, 80, 0.18)",
  houseOddFill: "rgba(18, 87, 80, 0.025)",
  tickMajor: "rgba(18, 87, 80, 0.56)",
  tickMid: "rgba(27, 28, 31, 0.32)",
  tickMinor: "rgba(27, 28, 31, 0.14)",
  horizonAxis: "#B53526",
  meridianAxis: "#125750",
  axisBadgeBg: "#FFFFFF",
  textPrimary: "#1B1C1F",
  textMuted: "#60636C",
  houseNum: "#60636C",
  houseNumAngular: "#0E4640",
  retroColor: "#BC3B1E",
  focusRing: "#125750",
  focusFill: "rgba(18, 87, 80, 0.11)",
  pillBg: "#FFFFFF",
  pillBorder: "rgba(18, 87, 80, 0.32)",
  elements: {
    fire: "#BC3C22",
    earth: "#7E5A1B",
    air: "#14657A",
    water: "#29529A",
  },
  elementBandOpacity: 0.095,
  aspects: {
    0: "#7C5816",
    30: "#60636C",
    45: "#65488A",
    60: "#12615B",
    90: "#BC3B1E",
    120: "#156747",
    150: "#65488A",
    180: "#99325F",
  },
};

const INK_PALETTE: AstrolabePalette = {
  id: "ink",
  isDark: true,
  discCenter: "#1D1915",
  discEdge: "#12100D",
  innerSkyCenter: "#221E19",
  innerSkyEdge: "#15120F",
  outerRim: "rgba(226, 185, 110, 0.72)",
  ringStroke: "rgba(226, 185, 110, 0.36)",
  ringSubtle: "rgba(244, 232, 208, 0.13)",
  houseLine: "rgba(244, 232, 208, 0.15)",
  houseOddFill: "rgba(226, 185, 110, 0.032)",
  tickMajor: "rgba(234, 195, 119, 0.70)",
  tickMid: "rgba(244, 232, 208, 0.34)",
  tickMinor: "rgba(244, 232, 208, 0.15)",
  horizonAxis: "#F27B58",
  meridianAxis: "#E2B96E",
  axisBadgeBg: "#1F1B16",
  textPrimary: "#F3ECE1",
  textMuted: "#9D9384",
  houseNum: "#9D9384",
  houseNumAngular: "#E2B96E",
  retroColor: "#F27B58",
  focusRing: "#E2B96E",
  focusFill: "rgba(226, 185, 110, 0.18)",
  pillBg: "#1E1A16",
  pillBorder: "rgba(226, 185, 110, 0.45)",
  elements: {
    fire: "#EF7B5A",
    earth: "#D4AE6A",
    air: "#6CC4C4",
    water: "#85ACE4",
  },
  elementBandOpacity: 0.13,
  aspects: {
    0: "#E2B96E",
    30: "#9EA8B5",
    45: "#C49EDB",
    60: "#6CC4C4",
    90: "#F27B58",
    120: "#6BC79A",
    150: "#BA98CE",
    180: "#E47D9C",
  },
};

const CELESTIAL_DARK_PALETTE: AstrolabePalette = {
  id: "celestial_dark",
  isDark: true,
  discCenter: "#101B30",
  discEdge: "#09101E",
  innerSkyCenter: "#142340",
  innerSkyEdge: "#0A1326",
  outerRim: "rgba(232, 198, 128, 0.78)",
  ringStroke: "rgba(214, 186, 128, 0.38)",
  ringSubtle: "rgba(176, 198, 232, 0.15)",
  houseLine: "rgba(176, 198, 232, 0.18)",
  houseOddFill: "rgba(148, 184, 240, 0.04)",
  tickMajor: "rgba(240, 206, 132, 0.78)",
  tickMid: "rgba(184, 204, 236, 0.38)",
  tickMinor: "rgba(184, 204, 236, 0.16)",
  horizonAxis: "#FF846D",
  meridianAxis: "#F0CB78",
  axisBadgeBg: "#111D35",
  textPrimary: "#EEF3FA",
  textMuted: "#98AAC6",
  houseNum: "#8FA4C4",
  houseNumAngular: "#F0CB78",
  retroColor: "#FF846D",
  focusRing: "#F0CB78",
  focusFill: "rgba(240, 203, 120, 0.2)",
  pillBg: "#0E182C",
  pillBorder: "rgba(240, 203, 120, 0.52)",
  elements: {
    fire: "#FF7D66",
    earth: "#E7C173",
    air: "#62D2DC",
    water: "#84ADFA",
  },
  elementBandOpacity: 0.15,
  aspects: {
    0: "#F0CB78",
    30: "#9AB0CC",
    45: "#C5A3E6",
    60: "#5DD0D9",
    90: "#F47260",
    120: "#66D49F",
    150: "#B898CE",
    180: "#E484B3",
  },
};

const BRASS_ARMILLARY_PALETTE: AstrolabePalette = {
  id: "brass_armillary",
  isDark: true,
  discCenter: "#1D160E",
  discEdge: "#110C07",
  innerSkyCenter: "#241B11",
  innerSkyEdge: "#140F09",
  outerRim: "rgba(226, 180, 96, 0.86)",
  ringStroke: "rgba(218, 170, 88, 0.46)",
  ringSubtle: "rgba(232, 206, 154, 0.16)",
  houseLine: "rgba(226, 188, 120, 0.22)",
  houseOddFill: "rgba(226, 180, 96, 0.045)",
  tickMajor: "rgba(238, 196, 114, 0.86)",
  tickMid: "rgba(226, 196, 140, 0.42)",
  tickMinor: "rgba(226, 196, 140, 0.18)",
  horizonAxis: "#E36B52",
  meridianAxis: "#E8BC68",
  axisBadgeBg: "#211910",
  textPrimary: "#F5E9D2",
  textMuted: "#B7A282",
  houseNum: "#B59C76",
  houseNumAngular: "#E8BC68",
  retroColor: "#E36B52",
  focusRing: "#E8BC68",
  focusFill: "rgba(232, 188, 104, 0.22)",
  pillBg: "#1F170F",
  pillBorder: "rgba(232, 188, 104, 0.56)",
  elements: {
    fire: "#E57A62",
    earth: "#DFB86E",
    air: "#6BC2BA",
    water: "#7EA6DF",
  },
  elementBandOpacity: 0.145,
  aspects: {
    0: "#E8BC68",
    30: "#A89E90",
    45: "#C79CE0",
    60: "#6BC2BA",
    90: "#E56B55",
    120: "#6DC998",
    150: "#BA94D1",
    180: "#E07A94",
  },
};

const ILLUMINATED_CODEX_PALETTE: AstrolabePalette = {
  id: "illuminated_codex",
  isDark: false,
  discCenter: "#FAF4E6",
  discEdge: "#EFE4CC",
  innerSkyCenter: "#FCF8EE",
  innerSkyEdge: "#F3E9D3",
  outerRim: "#7A5518",
  ringStroke: "rgba(122, 85, 24, 0.46)",
  ringSubtle: "rgba(122, 85, 24, 0.18)",
  houseLine: "rgba(32, 71, 122, 0.22)",
  houseOddFill: "rgba(183, 138, 50, 0.045)",
  tickMajor: "rgba(122, 85, 24, 0.72)",
  tickMid: "rgba(32, 71, 122, 0.36)",
  tickMinor: "rgba(122, 85, 24, 0.18)",
  horizonAxis: "#B23626",
  meridianAxis: "#20477A",
  axisBadgeBg: "#FAF4E6",
  textPrimary: "#231B12",
  textMuted: "#6B5A44",
  houseNum: "#6B5A44",
  houseNumAngular: "#20477A",
  retroColor: "#B23626",
  focusRing: "#20477A",
  focusFill: "rgba(32, 71, 122, 0.14)",
  pillBg: "#FAF4E6",
  pillBorder: "rgba(122, 85, 24, 0.42)",
  elements: {
    fire: "#B23626",
    earth: "#8C621B",
    air: "#1B6B72",
    water: "#20477A",
  },
  elementBandOpacity: 0.11,
  aspects: {
    0: "#8C621B",
    30: "#6B5A44",
    45: "#6E4C8A",
    60: "#1B6B72",
    90: "#B23626",
    120: "#1D6846",
    150: "#6E4C8A",
    180: "#8E345A",
  },
};

export function resolveAstrolabePalette(
  visualStyle: AstroWheelVisualStyle,
  explicitTheme?: ThemeId,
): AstrolabePalette {
  if (typeof document !== "undefined") {
    const astroSkin = document.documentElement.getAttribute("data-astro-skin");
    if (astroSkin === "brass-armillary") return BRASS_ARMILLARY_PALETTE;
    if (astroSkin === "illuminated-codex") return ILLUMINATED_CODEX_PALETTE;
  }
  if (visualStyle === "celestial_dark") return CELESTIAL_DARK_PALETTE;
  const tone = detectChartThemeTone(explicitTheme);
  const base = tone === "snow" ? SNOW_PALETTE : tone === "paper" ? PAPER_PALETTE : INK_PALETTE;
  const chart = readChartPalette(explicitTheme);
  return {
    ...base,
    retroColor: chart.retro,
    elements: {
      fire: chart.elements.fire,
      earth: chart.elements.earth,
      air: chart.elements.air,
      water: chart.elements.water,
    },
    aspects: {
      ...base.aspects,
      ...chart.aspects,
    },
  };
}
