import { useSyncExternalStore } from "react";

export type PrimarySphereThemeId = "ink" | "paper" | "snow";

export interface PrimarySpherePalette {
  themeId: PrimarySphereThemeId;
  isLight: boolean;
  clearColor: string;
  labelHalo: string;
  ecliptic: string;
  eclipticLabel: string;
  zodiacGlyph: string;
  grid: string;
  gridOpacity: number;
  houseLine: string;
  houseLabel: string;
  equator: string;
  horizon: string;
  meridian: string;
  primeVertical: string;
  markerDot: string;
  directLane: string;
  converseLane: string;
  trueMotionInk: string;
  starWarm: string;
  starCool: string;
  starOpacity: number;
  virtualPoint: string;
  pointFallback: string;
}

const FALLBACK_PALETTES: Record<PrimarySphereThemeId, PrimarySpherePalette> = {
  ink: {
    themeId: "ink",
    isLight: false,
    clearColor: "#0B0A09",
    labelHalo: "#081225",
    ecliptic: "#E3C17A",
    eclipticLabel: "#F3DFA9",
    zodiacGlyph: "#D8AB52",
    grid: "#35506B",
    gridOpacity: 0.22,
    houseLine: "#B98CFF",
    houseLabel: "#C9A8FF",
    equator: "#6EB5E8",
    horizon: "#6DC79E",
    meridian: "#B898CE",
    primeVertical: "#72C2B8",
    markerDot: "#D7E3F4",
    directLane: "#E3C17A",
    converseLane: "#6EB5E8",
    trueMotionInk: "#DBE7F5",
    starWarm: "#FFE9BD",
    starCool: "#DFE6F2",
    starOpacity: 0.45,
    virtualPoint: "#8E9298",
    pointFallback: "#E3C17A",
  },
  paper: {
    themeId: "paper",
    isLight: true,
    clearColor: "#F3EFE6",
    labelHalo: "#FCFAF6",
    ecliptic: "#755218",
    eclipticLabel: "#755218",
    zodiacGlyph: "#7E591E",
    grid: "#8B8172",
    gridOpacity: 0.28,
    houseLine: "#6A4D85",
    houseLabel: "#6A4D85",
    equator: "#1B5685",
    horizon: "#185C3E",
    meridian: "#6A4D85",
    primeVertical: "#1A6B6E",
    markerDot: "#141A18",
    directLane: "#755218",
    converseLane: "#1B5685",
    trueMotionInk: "#141A18",
    starWarm: "#755218",
    starCool: "#525D58",
    starOpacity: 0.26,
    virtualPoint: "#6B6254",
    pointFallback: "#0B4D40",
  },
  snow: {
    themeId: "snow",
    isLight: true,
    clearColor: "#EFF1F4",
    labelHalo: "#FFFFFF",
    ecliptic: "#7B591B",
    eclipticLabel: "#7B591B",
    zodiacGlyph: "#7F5B18",
    grid: "#7C8594",
    gridOpacity: 0.28,
    houseLine: "#65488A",
    houseLabel: "#65488A",
    equator: "#17528A",
    horizon: "#0B5245",
    meridian: "#65488A",
    primeVertical: "#0F5D56",
    markerDot: "#1D1D1F",
    directLane: "#7B591B",
    converseLane: "#17528A",
    trueMotionInk: "#1D1D1F",
    starWarm: "#7B591B",
    starCool: "#636368",
    starOpacity: 0.24,
    virtualPoint: "#636368",
    pointFallback: "#0B5245",
  },
};

export function readPrimarySphereTheme(): PrimarySphereThemeId {
  if (typeof document === "undefined") return "ink";
  const root = document.documentElement;
  const theme = root.getAttribute("data-theme");
  const tone = root.getAttribute("data-xuanyu-tone");
  if (theme === "paper") return tone === "snow" ? "snow" : "paper";
  return "ink";
}

function subscribePrimarySphereTheme(listener: () => void) {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
    return () => {};
  }
  const observer = new MutationObserver(listener);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "data-xuanyu-tone"],
  });
  return () => observer.disconnect();
}

export function usePrimarySphereTheme(): PrimarySphereThemeId {
  return useSyncExternalStore(subscribePrimarySphereTheme, readPrimarySphereTheme, () => "ink");
}

function readCssColor(style: CSSStyleDeclaration | null, prop: string, fallback: string): string {
  const raw = style?.getPropertyValue(prop)?.trim();
  return raw && !raw.startsWith("var(") ? raw : fallback;
}

export function resolvePrimarySpherePalette(
  themeId: PrimarySphereThemeId = readPrimarySphereTheme(),
): PrimarySpherePalette {
  const base = FALLBACK_PALETTES[themeId];
  const style =
    typeof document !== "undefined" && typeof getComputedStyle === "function"
      ? getComputedStyle(document.documentElement)
      : null;

  return {
    ...base,
    clearColor: readCssColor(style, "--xy-chart-disc", base.clearColor),
    labelHalo: readCssColor(style, "--xy-surface-raised", base.labelHalo),
    ecliptic: readCssColor(style, "--xy-chart-aspect-0", base.ecliptic),
    eclipticLabel: readCssColor(style, "--xy-chart-axis-meridian", base.eclipticLabel),
    zodiacGlyph: readCssColor(style, "--xy-chart-stroke", base.zodiacGlyph),
    houseLine: readCssColor(style, "--xy-chart-aspect-150", base.houseLine),
    houseLabel: readCssColor(style, "--xy-chart-aspect-45", base.houseLabel),
    equator: readCssColor(style, "--xy-chart-info", base.equator),
    horizon: readCssColor(style, "--xy-chart-aspect-120", base.horizon),
    meridian: readCssColor(style, "--xy-chart-aspect-150", base.meridian),
    primeVertical: readCssColor(style, "--xy-chart-aspect-60", base.primeVertical),
    markerDot: readCssColor(style, "--xy-chart-text", base.markerDot),
    directLane: readCssColor(style, "--xy-chart-lane-direct", base.directLane),
    converseLane: readCssColor(style, "--xy-chart-lane-converse", base.converseLane),
    trueMotionInk: readCssColor(style, "--xy-chart-text", base.trueMotionInk),
    virtualPoint: readCssColor(style, "--xy-chart-text-muted", base.virtualPoint),
    pointFallback: readCssColor(style, "--xy-accent", base.pointFallback),
  };
}
