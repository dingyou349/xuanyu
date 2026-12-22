import type { ThemeId } from "../../theme";
import { detectChartThemeTone } from "../../design/useChartPalette";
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
  discCenter: "#FFFFFF",
  discEdge: "#FAFAFC",
  innerSkyCenter: "#FFFFFF",
  innerSkyEdge: "#F5F6FA",
  outerRim: "#1D1D1F",
  ringStroke: "rgba(29, 29, 31, 0.42)",
  ringSubtle: "rgba(29, 29, 31, 0.16)",
  houseLine: "rgba(29, 29, 31, 0.24)",
  houseOddFill: "#F5F6FA",
  tickMajor: "rgba(29, 29, 31, 0.72)",
  tickMid: "rgba(29, 29, 31, 0.42)",
  tickMinor: "rgba(29, 29, 31, 0.18)",
  horizonAxis: "#D92D20",
  meridianAxis: "#005EC4",
  axisBadgeBg: "#FFFFFF",
  textPrimary: "#1D1D1F",
  textMuted: "#3A3A3C",
  houseNum: "#3A3A3C",
  houseNumAngular: "#1D1D1F",
  retroColor: "#D92D20",
  focusRing: "#005EC4",
  focusFill: "rgba(0, 122, 255, 0.12)",
  pillBg: "#FFFFFF",
  pillBorder: "rgba(29, 29, 31, 0.28)",
  elements: {
    fire: "#DC2626",
    earth: "#B45309",
    air: "#0284C7",
    water: "#4F46E5",
  },
  elementBandOpacity: 0.145,
  aspects: {
    0: "#B45309",
    30: "#636366",
    45: "#7C3AED",
    60: "#0284C7",
    90: "#DC2626",
    120: "#15803D",
    150: "#7C3AED",
    180: "#BE123C",
  },
};

const SNOW_PALETTE: AstrolabePalette = {
  id: "snow",
  isDark: false,
  discCenter: "#FFFFFF",
  discEdge: "#FAFAFC",
  innerSkyCenter: "#FFFFFF",
  innerSkyEdge: "#F5F6FA",
  outerRim: "#1D1D1F",
  ringStroke: "rgba(29, 29, 31, 0.42)",
  ringSubtle: "rgba(29, 29, 31, 0.16)",
  houseLine: "rgba(29, 29, 31, 0.24)",
  houseOddFill: "#F5F6FA",
  tickMajor: "rgba(29, 29, 31, 0.72)",
  tickMid: "rgba(29, 29, 31, 0.42)",
  tickMinor: "rgba(29, 29, 31, 0.18)",
  horizonAxis: "#D92D20",
  meridianAxis: "#005EC4",
  axisBadgeBg: "#FFFFFF",
  textPrimary: "#1D1D1F",
  textMuted: "#3A3A3C",
  houseNum: "#3A3A3C",
  houseNumAngular: "#1D1D1F",
  retroColor: "#D92D20",
  focusRing: "#005EC4",
  focusFill: "rgba(0, 122, 255, 0.12)",
  pillBg: "#FFFFFF",
  pillBorder: "rgba(29, 29, 31, 0.28)",
  elements: {
    fire: "#DC2626",
    earth: "#B45309",
    air: "#0284C7",
    water: "#4F46E5",
  },
  elementBandOpacity: 0.145,
  aspects: {
    0: "#B45309",
    30: "#636366",
    45: "#7C3AED",
    60: "#0284C7",
    90: "#DC2626",
    120: "#15803D",
    150: "#7C3AED",
    180: "#BE123C",
  },
};

const INK_PALETTE: AstrolabePalette = {
  id: "ink",
  isDark: true,
  discCenter: "#111216",
  discEdge: "#0D0E12",
  innerSkyCenter: "#14151A",
  innerSkyEdge: "#0E0F14",
  outerRim: "rgba(255, 255, 255, 0.44)",
  ringStroke: "rgba(255, 255, 255, 0.28)",
  ringSubtle: "rgba(255, 255, 255, 0.13)",
  houseLine: "rgba(255, 255, 255, 0.22)",
  houseOddFill: "rgba(255, 255, 255, 0.04)",
  tickMajor: "rgba(255, 255, 255, 0.64)",
  tickMid: "rgba(255, 255, 255, 0.36)",
  tickMinor: "rgba(255, 255, 255, 0.16)",
  horizonAxis: "#FF6961",
  meridianAxis: "#409CFF",
  axisBadgeBg: "#1C1C1E",
  textPrimary: "#F5F5F7",
  textMuted: "#C7C7CC",
  houseNum: "#AEAEB2",
  houseNumAngular: "#FFFFFF",
  retroColor: "#FF6961",
  focusRing: "#0A84FF",
  focusFill: "rgba(10, 132, 255, 0.20)",
  pillBg: "#1C1C1E",
  pillBorder: "rgba(255, 255, 255, 0.30)",
  elements: {
    fire: "#FF6B5B",
    earth: "#F5B74F",
    air: "#38BDF8",
    water: "#818CF8",
  },
  elementBandOpacity: 0.17,
  aspects: {
    0: "#F5B74F",
    30: "#98989D",
    45: "#C084FC",
    60: "#38BDF8",
    90: "#FF6961",
    120: "#34D399",
    150: "#C084FC",
    180: "#FB7185",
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
  return tone === "snow" ? SNOW_PALETTE : tone === "paper" ? PAPER_PALETTE : INK_PALETTE;
}
