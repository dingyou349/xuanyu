import { describe, it, expect, beforeEach } from "vitest";
import { APP_THEMES } from "../src/design/tokens";
import {
  applyThemeCssVariables,
  getThemeTokens,
  normalizeThemeTokens,
  ThemeDefinition,
} from "../src/theme/themeConfig";
import { resolveThemeCssToken } from "./helpers/cssThemeTokens";

function getLuminance(hexColor: string): number {
  const hex = hexColor.replace("#", "");
  const r = parseInt(hex.substring(0, 2), 16) / 255;
  const g = parseInt(hex.substring(2, 4), 16) / 255;
  const b = parseInt(hex.substring(4, 6), 16) / 255;
  const toLinear = (c: number) =>
    c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

function getContrastRatio(hex1: string, hex2: string): number {
  const l1 = getLuminance(hex1);
  const l2 = getLuminance(hex2);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

describe("Theme Typography Harmony & Contrast Safety Guardian", () => {
  beforeEach(() => {
    document.documentElement.style.cssText = "";
  });

  it("ink theme binds Pure-CSS semantic tokens and legacy aliases", () => {
    applyThemeCssVariables("ink");
    const root = document.documentElement;
    const style = root.style;

    expect(root.getAttribute("data-theme")).toBe("ink");
    expect(root.getAttribute("data-horosa-appearance")).toBe("dark");
    expect(style.getPropertyValue("--xy-text")).toBe("");
    expect(resolveThemeCssToken(root, "--xy-text")).toBe(APP_THEMES.ink.colors.text);
    expect(resolveThemeCssToken(root, "--xy-accent")).toBe(APP_THEMES.ink.colors.accent);
    expect(resolveThemeCssToken(root, "--text-primary")).toBe(APP_THEMES.ink.colors.text);
    expect(resolveThemeCssToken(root, "--text-secondary")).toBe(APP_THEMES.ink.colors.textSecondary);
    expect(resolveThemeCssToken(root, "--text-tertiary")).toBe(APP_THEMES.ink.colors.textMuted);
    expect(resolveThemeCssToken(root, "--text-gold")).toBe(APP_THEMES.ink.colors.accent);
    expect(style.getPropertyValue("color-scheme")).toBe("dark");
  });

  it("legacy theme ids map to ink/paper without color pollution", () => {
    expect(getThemeTokens("obsidian").meta.id).toBe("ink");
    expect(getThemeTokens("celadon").meta.id).toBe("ink");
    expect(getThemeTokens("amethyst").meta.id).toBe("ink");
    expect(getThemeTokens("ios26").meta.id).toBe("ink");

    const ink = getThemeTokens("ink");
    expect(ink.brand.primary).toBe(APP_THEMES.ink.colors.accent);
    expect(ink.text.textPrimary).toBe(APP_THEMES.ink.colors.text);

    const paper = getThemeTokens("moonlit");
    expect(paper.meta.id).toBe("paper");
    expect(paper.text.textPrimary).toBe(APP_THEMES.paper.colors.text);
    expect(paper.brand.primary).toBe(APP_THEMES.paper.colors.accent);
  });

  it("both themes satisfy WCAG AA contrast for primary and secondary text", () => {
    for (const themeId of ["ink", "paper"] as const) {
      const def = getThemeTokens(themeId);
      const bg = def.surface.bgSpace;
      expect(getContrastRatio(def.text.textPrimary, bg)).toBeGreaterThanOrEqual(7.0);
      expect(getContrastRatio(def.text.textSecondary, bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("normalizeThemeTokens still guards against fluorescent neon secondary colors", () => {
    const badTheme: ThemeDefinition = {
      meta: {
        id: "neon-test",
        name: "测试霓虹",
        enName: "Neon Test",
        title: "测试",
        icon: "⚡",
        isDark: true,
        description: "测试",
      },
      brand: {
        primary: "#10b981",
        primaryLight: "#6ee7b7",
        primaryDeep: "#047857",
        primaryGlow: "rgba(16, 185, 129, 0.2)",
        gradient: "none",
        accent: "#34d399",
        glowButtonShadow: "none",
      },
      surface: {
        bgSpace: "#0f172a",
        bgCanvas: "#1e293b",
        bgSurface: "rgba(30, 41, 59, 0.8)",
        bgSurfaceElevated: "rgba(51, 65, 85, 0.8)",
        bgSurfaceHover: "rgba(71, 85, 105, 0.8)",
        bgInput: "rgba(15, 23, 42, 0.8)",
        bgGlassCard: "rgba(30, 41, 59, 0.8)",
        borderSubtle: "rgba(255, 255, 255, 0.1)",
        borderHairline: "rgba(255, 255, 255, 0.15)",
        borderPrimary: "rgba(16, 185, 129, 0.4)",
        borderPrimaryGlow: "rgba(16, 185, 129, 0.6)",
        glassSurfaceBg: "rgba(30, 41, 59, 0.8)",
        glassSheen: "none",
        glassSpecularBorder: "rgba(255, 255, 255, 0.2)",
        glassRimColor: "rgba(16, 185, 129, 0.4)",
        glassElevationShadow: "none",
        bgSidebar: "#0f172a",
        bgSidebarMobile: "#0f172a",
        borderSidebar: "rgba(255, 255, 255, 0.1)",
        shadowSidebar: "none",
      },
      text: {
        textPrimary: "#f8fafc",
        textSecondary: "#00ffff",
        textTertiary: "#39ff14",
        textMuted: "#ff00ff",
        textAccent: "#10b981",
      },
      chart: {} as any,
      technique: {} as any,
    };

    const sanitized = normalizeThemeTokens(badTheme);
    expect(sanitized.text.textSecondary).toBe("#cbd5e1");
    expect(sanitized.text.textTertiary).toBe("#94a3b8");
    expect(sanitized.text.textMuted).toBe("#64748b");
    expect(sanitized.appleHig?.textSecondary).toBe("#cbd5e1");
  });
});
