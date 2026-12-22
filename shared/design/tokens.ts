export type ThemeId = "ink" | "paper";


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

/**
 * 原生 iOS 27 中性色板 + 系统蓝（web/ 主应用唯一真值源，全部核心对比度满足 WCAG AA >= 4.5:1）。
 * 内部保留 ink / paper 两个 ThemeId 以复用既有属性与测试契约；面向用户展示为「浅色 / 深色 / 跟随系统」。
 * 官网 site/ 的独立纸墨色板冻结维护于 scripts/audit/gen-tokens.mjs，不随此处改动。
 */
export const APP_THEMES: Record<ThemeId, AppTheme> = {
  ink: {
    meta: { id: "ink", name: "深色", enName: "iOS Dark", title: "深色", isDark: true },
    colors: {
      bg: "#000000",
      bgDeep: "#000000",
      surface: "#1C1C1E",
      surfaceRaised: "#2C2C2E",
      surfaceSunken: "#111113",
      surfaceSubtle: "#161618",
      border: "rgba(84, 84, 88, 0.42)",
      borderStrong: "rgba(120, 120, 128, 0.42)",
      text: "#FFFFFF",
      textSecondary: "#C7C7CC",
      textMuted: "#AEAEB2",
      accent: "#E28768",
      accentFill: "#B85332",
      accentContrast: "#FFFFFF",
      accentSoft: "rgba(217, 119, 87, 0.22)",
      accentDeep: "#3B1D13",
      accentInk: "#FFD9CC",
      seal: "#FF6961",
      gold: "#FFD60A",
      info: "#64D2FF",
      success: "#30D158",
      warning: "#FF9F0A",
      danger: "#FF6961",
      focus: "#E28768",
    },
  },
  paper: {
    meta: { id: "paper", name: "浅色", enName: "iOS Light", title: "浅色", isDark: false },
    colors: {
      bg: "#F2F2F7",
      bgDeep: "#E5E5EA",
      surface: "#FAFAFC",
      surfaceRaised: "#FFFFFF",
      surfaceSunken: "#ECECF0",
      surfaceSubtle: "#F7F7FA",
      border: "rgba(60, 60, 67, 0.14)",
      borderStrong: "rgba(60, 60, 67, 0.24)",
      text: "#000000",
      textSecondary: "#48484A",
      textMuted: "#58585C",
      accent: "#A64625",
      accentFill: "#B85332",
      accentContrast: "#FFFFFF",
      accentSoft: "#FAEDE7",
      accentDeep: "#6E2C15",
      accentInk: "#FFF2EC",
      seal: "#C41E16",
      gold: "#7A5200",
      info: "#005EC4",
      success: "#146C2E",
      warning: "#854900",
      danger: "#C41C24",
      focus: "#B85332",
    },
  },
};

/** 浅色别名色板（与 APP_THEMES.paper.colors 严格同源，供令牌生成脚本与旧属性兼容读取）。 */
export const PAPER_SNOW_COLORS: AppTheme["colors"] = {
  bg: "#F2F2F7",
  bgDeep: "#E5E5EA",
  surface: "#FAFAFC",
  surfaceRaised: "#FFFFFF",
  surfaceSunken: "#ECECF0",
  surfaceSubtle: "#F7F7FA",
  border: "rgba(60, 60, 67, 0.14)",
  borderStrong: "rgba(60, 60, 67, 0.24)",
  text: "#000000",
  textSecondary: "#48484A",
  textMuted: "#58585C",
  accent: "#A64625",
  accentFill: "#B85332",
  accentContrast: "#FFFFFF",
  accentSoft: "#FAEDE7",
  accentDeep: "#6E2C15",
  accentInk: "#FFF2EC",
  seal: "#C41E16",
  gold: "#7A5200",
  info: "#005EC4",
  success: "#146C2E",
  warning: "#854900",
  danger: "#C41C24",
  focus: "#B85332",
};

export function normalizeThemeId(value?: string | null): ThemeId {
  if (
    value === "paper" ||
    value === "light" ||
    value === "snow" ||
    value === "xuan" ||
    value === "moonlit" ||
    value === "suxue"
  ) {
    return "paper";
  }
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
