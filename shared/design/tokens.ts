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
    success: string;
    warning: string;
    danger: string;
    focus: string;
  };
}

export const APP_THEMES: Record<ThemeId, AppTheme> = {
  ink: {
    meta: { id: "ink", name: "墨夜", enName: "Ink Night", title: "墨夜 · 黑金", isDark: true },
    colors: {
      bg: "#050607",
      bgDeep: "#030405",
      surface: "#090B0E",
      surfaceRaised: "#0D1014",
      surfaceSunken: "#07090C",
      border: "rgba(215,173,105,0.18)",
      borderStrong: "rgba(231,190,119,0.42)",
      text: "#EFE4D2",
      textSecondary: "#D6C7B0",
      textMuted: "#928B82",
      accent: "#E7BD75",
      accentFill: "#D8AD63",
      accentContrast: "#17130B",
      accentSoft: "rgba(231,189,117,0.14)",
      accentDeep: "#101319",
      accentInk: "#F2CF91",
      seal: "#D8AD63",
      gold: "#E7BD75",
      success: "#7FB79A",
      warning: "#D0A85C",
      danger: "#D97757",
      focus: "#E7BD75",
    },
  },
  paper: {
    meta: { id: "paper", name: "宣纸", enName: "Rice Paper", title: "宣纸 · 玄青与朱砂", isDark: false },
    colors: {
      bg: "#F1E8DA",
      bgDeep: "#E0D3BF",
      surface: "#FBF8F1",
      surfaceRaised: "#FFFCF6",
      surfaceSunken: "#E9DECE",
      border: "#CDBB9D",
      borderStrong: "#9A8157",
      text: "#172A26",
      textSecondary: "#3F5149",
      textMuted: "#4D5B53",
      accent: "#175B4D",
      accentFill: "#12463D",
      accentContrast: "#FFF8E8",
      accentSoft: "#D2E0D6",
      accentDeep: "#0D3029",
      accentInk: "#DEC28A",
      seal: "#9A3A2F",
      gold: "#74501E",
      success: "#2B5F43",
      warning: "#764A1C",
      danger: "#963A2F",
      focus: "#72502D",
    },
  },
};

export function normalizeThemeId(value?: string | null): ThemeId {
  if (value === "ink" || value === "paper") return value;
  if (value === "moonlit" || value === "suxue") return "paper";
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
