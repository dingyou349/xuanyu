export type ThemeId = "ink" | "paper";
export type LegacyThemeId = "obsidian" | "moonlit" | "suxue" | "celadon" | "amethyst" | "ios26";

export interface AppTheme {
  meta: { id: ThemeId; name: string; enName: string; title: string; isDark: boolean };
  colors: {
    bg: string;
    bgDeep: string;
    surface: string;
    surfaceRaised: string;
    surfaceSunken: string;
    surfaceSubtle: string;
    border: string;
    borderStrong: string;
    text: string;
    textSecondary: string;
    textMuted: string;
    accent: string;
    accentFill: string;
    accentContrast: string;
    accentSoft: string;
    accentDeep: string;
    accentInk: string;
    seal: string;
    gold: string;
    info: string;
    success: string;
    warning: string;
    danger: string;
    focus: string;
  };
}

export const APP_THEMES: Record<ThemeId, AppTheme> = {
  ink: {
    meta: { id: "ink", name: "松墨", enName: "Oriental Lacquer", title: "松墨 · 东方大漆", isDark: true },
    colors: {
      bg: "#0B0A09",
      bgDeep: "#060504",
      surface: "#181512",
      surfaceRaised: "#221E1A",
      surfaceSunken: "#110F0D",
      surfaceSubtle: "#141210",
      border: "rgba(244, 232, 208, 0.09)",
      borderStrong: "rgba(244, 232, 208, 0.18)",
      text: "#F3ECE1",
      textSecondary: "#C1B7A7",
      textMuted: "#9D9384",
      accent: "#E2B96E",
      accentFill: "#DCAD5C",
      accentContrast: "#141009",
      accentSoft: "rgba(226, 185, 110, 0.14)",
      accentDeep: "#17130E",
      accentInk: "#F0D194",
      seal: "#E0684E",
      gold: "#EAC377",
      info: "#6BB2E8",
      success: "#52C99A",
      warning: "#E6A84C",
      danger: "#F25A6B",
      focus: "#E2B96E",
    },
  },
  paper: {
    meta: { id: "paper", name: "宣纸", enName: "Song Celadon Parchment", title: "宣纸 · 温润书房", isDark: false },
    colors: {
      bg: "#FAF8F3",
      bgDeep: "#ECE7DC",
      surface: "#FDFBF7",
      surfaceRaised: "#FFFDF9",
      surfaceSunken: "#F3EFE6",
      surfaceSubtle: "#F6F3EB",
      border: "#E6E0D3",
      borderStrong: "#CFC7B7",
      text: "#1F1C18",
      textSecondary: "#524C44",
      textMuted: "#5E5850",
      accent: "#14544D",
      accentFill: "#14544D",
      accentContrast: "#FAF8F3",
      accentSoft: "#E3EFEA",
      accentDeep: "#0B332F",
      accentInk: "#E8C684",
      seal: "#A63A28",
      gold: "#7D5717",
      info: "#1C598C",
      success: "#1A6447",
      warning: "#854B10",
      danger: "#B92138",
      focus: "#14544D",
    },
  },
};

/** 纯净画廊素白（Apple Gallery White）：`[data-theme="paper"][data-xuanyu-tone="snow"]` 的唯一真值源。 */
export const PAPER_SNOW_COLORS: AppTheme["colors"] = {
  bg: "#F3F4F7",
  bgDeep: "#E6E8EE",
  surface: "#FFFFFF",
  surfaceRaised: "#FFFFFF",
  surfaceSunken: "#ECEEF3",
  surfaceSubtle: "#F0F2F6",
  border: "#DFE2E9",
  borderStrong: "#C5CAD5",
  text: "#1B1C1F",
  textSecondary: "#43454C",
  textMuted: "#60636C",
  accent: "#125750",
  accentFill: "#1B1C1F",
  accentContrast: "#FFFFFF",
  accentSoft: "#E2EFEA",
  accentDeep: "#0A332F",
  accentInk: "#E8C684",
  seal: "#B53526",
  gold: "#7C5816",
  info: "#19558E",
  success: "#166246",
  warning: "#874F12",
  danger: "#C6243E",
  focus: "#125750",
};

export function normalizeThemeId(value?: string | null): ThemeId {
  if (value === "ink" || value === "paper") return value;
  if (value === "moonlit" || value === "suxue") return "paper";
  if (value === "obsidian" || value === "celadon" || value === "amethyst" || value === "ios26") return "ink";
  return "ink";
}

export function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace("#", "");
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16)) as [number, number, number];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((value) => {
    const channel = value / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}
