import { describe, expect, it } from "vitest";
import { APP_THEMES, contrastRatio, hexToRgb, relativeLuminance } from "../src/design/tokens";
import { THEME_CONFIG_MAP } from "../src/theme/palettes";

describe("design tokens", () => {
  it("registers exactly two themes", () => {
    expect(Object.keys(APP_THEMES)).toEqual(["ink", "paper"]);
    expect(APP_THEMES.ink.meta.isDark).toBe(true);
    expect(APP_THEMES.paper.meta.isDark).toBe(false);
  });

  it("keeps primary text contrast above WCAG AA", () => {
    for (const theme of Object.values(APP_THEMES)) {
      expect(contrastRatio(theme.colors.text, theme.colors.bg)).toBeGreaterThanOrEqual(7);
      expect(contrastRatio(theme.colors.textSecondary, theme.colors.bg)).toBeGreaterThanOrEqual(4.5);
      for (const surface of [theme.colors.bg, theme.colors.surface, theme.colors.surfaceRaised]) {
        expect(contrastRatio(theme.colors.textMuted, surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(theme.colors.focus, surface)).toBeGreaterThanOrEqual(3);
      }
      expect(contrastRatio(theme.colors.accentContrast, theme.colors.accentFill)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(theme.colors.accent, theme.colors.bg)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("defines every semantic color for both themes", () => {
    const keys = [
      "bg", "bgDeep", "surface", "surfaceRaised", "surfaceSunken",
      "border", "borderStrong", "text", "textSecondary", "textMuted",
      "accent", "accentFill", "accentContrast", "accentSoft", "accentDeep", "accentInk", "seal", "gold",
      "success", "warning", "danger", "focus",
    ] as const;
    for (const theme of Object.values(APP_THEMES)) {
      for (const key of keys) expect(theme.colors[key]).toMatch(/^#|^rgba/);
    }
  });

  it("keeps the light surfaces neutral-to-cool and ordered from the canvas to floating panels", () => {
    const colors = APP_THEMES.paper.colors;
    const surfaces = [colors.bgDeep, colors.surfaceSunken, colors.bg, colors.surface, colors.surfaceRaised];
    const lightness = surfaces.map(relativeLuminance);
    expect(new Set(lightness).size).toBe(surfaces.length);
    expect(lightness).toEqual([...lightness].sort((a, b) => a - b));
    for (const surface of surfaces) {
      const [red, green, blue] = hexToRgb(surface);
      expect(blue).toBeGreaterThanOrEqual(green);
      expect(green).toBeGreaterThanOrEqual(red);
    }
  });

  it("keeps paper accents legible on the darkest work surface, raised sheets, and selected fills", () => {
    const colors = APP_THEMES.paper.colors;
    const accents = [colors.textMuted, colors.accent, colors.seal, colors.gold, colors.success, colors.warning, colors.danger];
    for (const surface of [colors.bgDeep, colors.surfaceSunken, colors.surfaceRaised, colors.accentSoft]) {
      for (const accent of accents) {
        expect(contrastRatio(accent, surface), `${accent} on ${surface}`).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrastRatio(colors.focus, surface)).toBeGreaterThanOrEqual(3);
    }
    expect(colors.seal).not.toBe(colors.accentFill);
    expect(contrastRatio(colors.accentContrast, colors.seal)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(colors.accentInk, colors.accent)).toBeGreaterThanOrEqual(4.5);
  });

  it("keeps the runtime palette's common surface and text roles tied to shared colors", () => {
    for (const id of ["ink", "paper"] as const) {
      const colors = APP_THEMES[id].colors;
      const palette = THEME_CONFIG_MAP[id];
      expect(palette.brand.primary).toBe(colors.accent);
      expect(palette.surface.bgSpace).toBe(colors.bg);
      expect(palette.surface.bgCanvas).toBe(colors.bgDeep);
      expect(palette.surface.bgSurface).toBe(colors.surface);
      expect(palette.surface.borderSubtle).toBe(colors.border);
      expect(palette.surface.borderHairline).toBe(colors.borderStrong);
      expect(palette.text.textPrimary).toBe(colors.text);
      expect(palette.text.textSecondary).toBe(colors.textSecondary);
      expect(palette.text.textMuted).toBe(colors.textMuted);
    }
  });
});
