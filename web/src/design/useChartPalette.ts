import { useMemo, useSyncExternalStore } from "react";
import type { ThemeId } from "./tokens";

export type ChartThemeTone = "ink" | "paper" | "snow";
export type ChartElementKey = "fire" | "earth" | "air" | "water";

export interface ChartPalette {
  tone: ChartThemeTone;
  isDark: boolean;
  bg: string;
  disc: string;
  stroke: string;
  strokeSubtle: string;
  spoke: string;
  axisHorizon: string;
  axisMeridian: string;
  text: string;
  textMuted: string;
  retro: string;
  info: string;
  danger: string;
  accent: string;
  accentSoft: string;
  gold: string;
  success: string;
  warning: string;
  surface: string;
  surfaceRaised: string;
  surfaceSunken: string;
  border: string;
  borderStrong: string;
  aspects: Record<number, string>;
  natalAspects: Record<number, string>;
  elements: Record<ChartElementKey, string>;
  lanes: {
    direct: string;
    converse: string;
  };
}

/**
 * Calibrated fallback tables mirroring `:root` / `:root[data-theme="paper"]` /
 * `:root[data-theme="paper"][data-xuanyu-tone="snow"]` in `web/src/styles/v2/tokens.css`
 * and `wuxing-tokens.css` for SSR, Canvas/SVG snapshots, and JSDOM tests.
 */
const TONE_DEFAULTS: Record<ChartThemeTone, Omit<ChartPalette, "tone" | "isDark">> = {
  ink: {
    bg: "#110F0D",
    disc: "#12100D",
    stroke: "#D0AC6B",
    strokeSubtle: "rgba(208, 172, 107, 0.30)",
    spoke: "rgba(208, 172, 107, 0.22)",
    axisHorizon: "#9BB6C4",
    axisMeridian: "#D0AC6B",
    text: "#F3ECE1",
    textMuted: "#9D9384",
    retro: "#F27B58",
    info: "#6BB2E8",
    danger: "#F25A6B",
    accent: "#E2B96E",
    accentSoft: "rgba(226, 185, 110, 0.14)",
    gold: "#EAC377",
    success: "#52C99A",
    warning: "#E6A84C",
    surface: "#181512",
    surfaceRaised: "#221E1A",
    surfaceSunken: "#110F0D",
    border: "rgba(244, 232, 208, 0.09)",
    borderStrong: "rgba(244, 232, 208, 0.18)",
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
    natalAspects: {
      0: "#E2B96E",
      45: "#C49EDB",
      60: "#6CC4C4",
      90: "#F27B58",
      120: "#6BC79A",
      180: "#E47D9C",
    },
    elements: {
      fire: "#EF7B5A",
      earth: "#D4AE6A",
      air: "#6CC4C4",
      water: "#85ACE4",
    },
    lanes: {
      direct: "#EAC377",
      converse: "#6BB2E8",
    },
  },
  paper: {
    bg: "#FCF9F2",
    disc: "#F6F1E7",
    stroke: "#145952",
    strokeSubtle: "rgba(20, 89, 82, 0.28)",
    spoke: "rgba(20, 89, 82, 0.20)",
    axisHorizon: "#A83624",
    axisMeridian: "#825B18",
    text: "#1A1714",
    textMuted: "#635B50",
    retro: "#B83B1D",
    info: "#1C598C",
    danger: "#C1223A",
    accent: "#145952",
    accentSoft: "#E1EEEB",
    gold: "#825B18",
    success: "#1A6447",
    warning: "#8A4E10",
    surface: "#FCF9F2",
    surfaceRaised: "#FFFDF8",
    surfaceSunken: "#EFE9DC",
    border: "#E3DACA",
    borderStrong: "#C9BEA9",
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
    natalAspects: {
      0: "#825B18",
      45: "#6A4D85",
      60: "#166668",
      90: "#B83B1D",
      120: "#1B6E4C",
      180: "#9A3359",
    },
    elements: {
      fire: "#B83D1F",
      earth: "#865A18",
      air: "#166668",
      water: "#25568E",
    },
    lanes: {
      direct: "#825B18",
      converse: "#1C598C",
    },
  },
  snow: {
    bg: "#FFFFFF",
    disc: "#F8F9FB",
    stroke: "#125750",
    strokeSubtle: "rgba(18, 87, 80, 0.24)",
    spoke: "rgba(18, 87, 80, 0.18)",
    axisHorizon: "#B53526",
    axisMeridian: "#7C5816",
    text: "#1B1C1F",
    textMuted: "#60636C",
    retro: "#BC3B1E",
    info: "#19558E",
    danger: "#C6243E",
    accent: "#125750",
    accentSoft: "#E2EFEA",
    gold: "#7C5816",
    success: "#166246",
    warning: "#874F12",
    surface: "#FFFFFF",
    surfaceRaised: "#FFFFFF",
    surfaceSunken: "#ECEEF3",
    border: "#DFE2E9",
    borderStrong: "#C5CAD5",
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
    natalAspects: {
      0: "#7C5816",
      45: "#65488A",
      60: "#12615B",
      90: "#BC3B1E",
      120: "#156747",
      180: "#99325F",
    },
    elements: {
      fire: "#BC3C22",
      earth: "#7E5A1B",
      air: "#14657A",
      water: "#29529A",
    },
    lanes: {
      direct: "#7C5816",
      converse: "#19558E",
    },
  },
};

export function detectChartThemeTone(explicitTheme?: ThemeId | (string & {})): ChartThemeTone {
  const root = typeof document !== "undefined" ? document.documentElement : null;
  const domTheme = root?.getAttribute("data-theme");
  const domTone = root?.getAttribute("data-xuanyu-tone");
  if (explicitTheme === "ink") return "ink";
  if (explicitTheme === "paper") return domTone === "snow" ? "snow" : "paper";
  if (domTheme === "paper") return domTone === "snow" ? "snow" : "paper";
  return "ink";
}

function readVar(styles: CSSStyleDeclaration | null, name: string, fallback: string): string {
  const raw = styles?.getPropertyValue(name).trim();
  return raw || fallback;
}

/**
 * Resolve live chart tokens from `:root` CSS custom properties across
 * `ink` (松墨), `paper` (宣纸), and `snow` (素白).
 */
export function readChartPalette(explicitTheme?: ThemeId | (string & {}), _domKey?: string): ChartPalette {
  const tone = detectChartThemeTone(explicitTheme);
  const defaults = TONE_DEFAULTS[tone];
  const root = typeof document !== "undefined" ? document.documentElement : null;
  const domTone = detectChartThemeTone();
  const canReadLiveDom = Boolean(
    root &&
    typeof window !== "undefined" &&
    typeof window.getComputedStyle === "function" &&
    (!explicitTheme || domTone === tone),
  );
  const styles = canReadLiveDom && root ? window.getComputedStyle(root) : null;

  const aspect0 = readVar(styles, "--xy-chart-aspect-0", defaults.aspects[0]);
  const aspect30 = readVar(styles, "--xy-chart-aspect-30", defaults.aspects[30]);
  const aspect45 = readVar(styles, "--xy-chart-aspect-45", defaults.aspects[45]);
  const aspect60 = readVar(styles, "--xy-chart-aspect-60", defaults.aspects[60]);
  const aspect90 = readVar(styles, "--xy-chart-aspect-90", defaults.aspects[90]);
  const aspect120 = readVar(styles, "--xy-chart-aspect-120", defaults.aspects[120]);
  const aspect150 = readVar(styles, "--xy-chart-aspect-150", defaults.aspects[150]);
  const aspect180 = readVar(styles, "--xy-chart-aspect-180", defaults.aspects[180]);

  const info = readVar(styles, "--xy-chart-info", readVar(styles, "--xy-info", defaults.info));
  const danger = readVar(styles, "--xy-chart-danger", readVar(styles, "--xy-danger", defaults.danger));
  const gold = readVar(styles, "--xy-gold", defaults.gold);

  return {
    tone,
    isDark: tone === "ink",
    bg: readVar(styles, "--xy-chart-bg", defaults.bg),
    disc: readVar(styles, "--xy-chart-disc", defaults.disc),
    stroke: readVar(styles, "--xy-chart-stroke", defaults.stroke),
    strokeSubtle: readVar(styles, "--xy-chart-stroke-subtle", defaults.strokeSubtle),
    spoke: readVar(styles, "--xy-chart-spoke", defaults.spoke),
    axisHorizon: readVar(styles, "--xy-chart-axis-horizon", defaults.axisHorizon),
    axisMeridian: readVar(styles, "--xy-chart-axis-meridian", defaults.axisMeridian),
    text: readVar(styles, "--xy-chart-text", defaults.text),
    textMuted: readVar(styles, "--xy-chart-text-muted", defaults.textMuted),
    retro: readVar(styles, "--xy-chart-retro", defaults.retro),
    info,
    danger,
    accent: readVar(styles, "--xy-accent", defaults.accent),
    accentSoft: readVar(styles, "--xy-accent-soft", defaults.accentSoft),
    gold,
    success: readVar(styles, "--xy-success", defaults.success),
    warning: readVar(styles, "--xy-warning", defaults.warning),
    surface: readVar(styles, "--xy-surface", defaults.surface),
    surfaceRaised: readVar(styles, "--xy-surface-raised", defaults.surfaceRaised),
    surfaceSunken: readVar(styles, "--xy-surface-sunken", defaults.surfaceSunken),
    border: readVar(styles, "--xy-border", defaults.border),
    borderStrong: readVar(styles, "--xy-border-strong", defaults.borderStrong),
    aspects: {
      0: aspect0,
      30: aspect30,
      45: aspect45,
      60: aspect60,
      90: aspect90,
      120: aspect120,
      150: aspect150,
      180: aspect180,
    },
    natalAspects: {
      0: readVar(styles, "--xy-natal-aspect-0", aspect0),
      45: readVar(styles, "--xy-natal-aspect-45", aspect45),
      60: readVar(styles, "--xy-natal-aspect-60", aspect60),
      90: readVar(styles, "--xy-natal-aspect-90", aspect90),
      120: readVar(styles, "--xy-natal-aspect-120", aspect120),
      180: readVar(styles, "--xy-natal-aspect-180", aspect180),
    },
    elements: {
      fire: readVar(styles, "--xy-chart-element-fire", defaults.elements.fire),
      earth: readVar(styles, "--xy-chart-element-earth", defaults.elements.earth),
      air: readVar(styles, "--xy-chart-element-air", defaults.elements.air),
      water: readVar(styles, "--xy-chart-element-water", defaults.elements.water),
    },
    lanes: {
      direct: readVar(styles, "--xy-chart-lane-direct", gold),
      converse: readVar(styles, "--xy-chart-lane-converse", info),
    },
  };
}

export function getChartAspectColor(palette: ChartPalette, deg: number): string {
  return palette.aspects[deg] ?? palette.natalAspects[deg] ?? palette.accent;
}

function readThemeSnapshot(): string {
  if (typeof document === "undefined") return "ink:";
  const root = document.documentElement;
  return `${root.getAttribute("data-theme") ?? "ink"}:${root.getAttribute("data-xuanyu-tone") ?? ""}`;
}

function subscribeThemeDom(onChange: () => void): () => void {
  if (typeof document === "undefined" || typeof MutationObserver === "undefined") {
    return () => {};
  }
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-theme", "data-xuanyu-tone"],
  });
  return () => observer.disconnect();
}

/**
 * Shared reactive hook observing `data-theme` and `data-xuanyu-tone` on
 * `document.documentElement` so SVG and Canvas renderers stay locked to the
 * live `--xy-chart-*` / `--xy-natal-aspect-*` / `--xy-info` / `--xy-danger` tokens.
 */
export function useChartPalette(explicitTheme?: ThemeId | (string & {})): ChartPalette {
  const domKey = useSyncExternalStore(subscribeThemeDom, readThemeSnapshot, () => "ink:");
  return useMemo(() => readChartPalette(explicitTheme, domKey), [explicitTheme, domKey]);
}
