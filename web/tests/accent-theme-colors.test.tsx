import fs from "node:fs";
import path from "node:path";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  ACCENT_COLOR_OPTIONS,
  ACCENT_COLOR_STORAGE_KEY,
  applyAccentColor,
  DEFAULT_ACCENT_COLOR,
  normalizeAccentColor,
  readAccentColor,
  saveAccentColor,
} from "../src/design/accentThemes";
import { APP_THEMES, contrastRatio, PAPER_SNOW_COLORS } from "../src/design/tokens";
import { AccentColorPalette, AccentColorQuickPopover } from "../src/settings/AccentColorPicker";

const WEB_ROOT = path.resolve(__dirname, "..");

beforeEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-accent");
  document.documentElement.removeAttribute("data-cosmetic-theme");
});

afterEach(() => {
  localStorage.clear();
  document.documentElement.removeAttribute("data-accent");
});

describe("Multi-Accent Theme System (Claude Terracotta default + 9 presets)", () => {
  it("defaults to Claude terracotta with WCAG AA >= 4.5:1 contrast across light and dark base tokens", () => {
    expect(DEFAULT_ACCENT_COLOR).toBe("claude");
    expect(readAccentColor()).toBe("claude");
    expect(normalizeAccentColor("unknown")).toBe("claude");

    expect(APP_THEMES.paper.colors.accentFill).toBe("#B85332");
    expect(APP_THEMES.ink.colors.accentFill).toBe("#B85332");
    expect(PAPER_SNOW_COLORS.accentFill).toBe("#B85332");

    expect(contrastRatio(APP_THEMES.paper.colors.accentContrast, APP_THEMES.paper.colors.accentFill)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(APP_THEMES.ink.colors.accentContrast, APP_THEMES.ink.colors.accentFill)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(APP_THEMES.paper.colors.accent, APP_THEMES.paper.colors.surfaceSunken)).toBeGreaterThanOrEqual(4.5);
    expect(contrastRatio(APP_THEMES.ink.colors.accent, APP_THEMES.ink.colors.surfaceRaised)).toBeGreaterThanOrEqual(4.5);
  });

  it("renders all 9 accent options in Settings palette, persists selection, and syncs live with quick popover", () => {
    applyAccentColor("claude");
    render(
      <div>
        <AccentColorPalette />
        <AccentColorQuickPopover compact />
      </div>,
    );

    const group = screen.getByRole("radiogroup", { name: "选择主题色" });
    const radios = within(group).getAllByRole("radio");
    expect(radios).toHaveLength(ACCENT_COLOR_OPTIONS.length);
    expect(radios[0]).toHaveAttribute("aria-checked", "true");

    // Pick 松青绿 from settings palette
    fireEvent.click(within(group).getByRole("radio", { name: "主题色：松青绿" }));
    expect(document.documentElement.getAttribute("data-accent")).toBe("pine");
    expect(localStorage.getItem(ACCENT_COLOR_STORAGE_KEY)).toBe("pine");

    // Quick popover trigger reflects live accent and switches to 极简黑白
    const quickTrigger = screen.getByRole("button", { name: "切换主题色，当前：松青绿" });
    fireEvent.click(quickTrigger);
    const quickGroup = screen.getByRole("radiogroup", { name: "快捷切换主题色" });
    fireEvent.click(within(quickGroup).getByRole("radio", { name: "切换主题色为极简黑白" }));

    expect(document.documentElement.getAttribute("data-accent")).toBe("graphite");
    expect(localStorage.getItem(ACCENT_COLOR_STORAGE_KEY)).toBe("graphite");
    expect(within(group).getByRole("radio", { name: "主题色：极简黑白" })).toHaveAttribute("aria-checked", "true");
  });

  it("shows cosmetic skin priority hint when a full-site cosmetic skin is equipped", () => {
    saveAccentColor("indigo");
    render(<AccentColorPalette hasCosmeticSkin />);
    expect(screen.getByRole("note")).toHaveTextContent("典藏全站皮肤");
  });

  it("guards every preset block in accent-tokens.css with :not([data-cosmetic-theme])", () => {
    const css = fs.readFileSync(path.join(WEB_ROOT, "src/styles/v2/accent-tokens.css"), "utf8");
    for (const opt of ACCENT_COLOR_OPTIONS) {
      expect(css).toContain(`[data-theme="ink"][data-accent="${opt.id}"]:not([data-cosmetic-theme])`);
      expect(css).toContain(`[data-theme="paper"][data-accent="${opt.id}"]:not([data-cosmetic-theme])`);
    }
  });
});
