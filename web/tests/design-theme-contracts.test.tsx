import { applyPaperTone } from "../src/shell/appearance";
import { APP_THEMES } from "../src/design/tokens";
/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { render } from "@testing-library/react";
import { BrandMark } from "../src/components/shared/BrandMark";
import inkIcon from "../public/icon.svg?inline";
import paperIcon from "../public/icon-light.svg?inline";
import { applyAppTheme, resolveThemeId } from "../src/design/theme";
import { SOLAR_TERM_PREF_STORAGE_KEY, saveSolarTermPref } from "../src/design/solarTerms";
import { getAllThemeList, getThemeTokens } from "../src/theme";
import fs from "node:fs";
import path from "node:path";
import { applyThemeCssVariables, THEME_CONFIG_MAP, ThemeId } from "../src/theme/themeConfig";

// jsdom keeps custom-property references as authored text; resolve that chain for color assertions.
function readColor(style: CSSStyleDeclaration, name: string): string {
  const raw = style.getPropertyValue(name).trim();
  const ref = /^var\((--[a-z-]+)\)$/.exec(raw);
  return ref ? readColor(style, ref[1]) : raw;
}

describe("design-theme", () => {
describe("theme application", () => {
  it("maps legacy ids", () => {
    expect(resolveThemeId("obsidian")).toBe("ink");
    expect(resolveThemeId("moonlit")).toBe("paper");
    expect(resolveThemeId("suxue")).toBe("paper");
    expect(resolveThemeId("celadon")).toBe("ink");
    expect(resolveThemeId("ios26")).toBe("ink");
  });

  it("applies tokens and legacy aliases", () => {
    const root = document.createElement("div");
    const colors = APP_THEMES.paper.colors;
    applyAppTheme("paper", root);
    expect(root.getAttribute("data-theme")).toBe("paper");
    expect(readColor(root.style, "--xy-accent")).toBe(colors.accent);
    expect(readColor(root.style, "--xy-accent-fill")).toBe(colors.accentFill);
    expect(readColor(root.style, "--xy-accent-deep")).toBe(colors.accentDeep);
    expect(readColor(root.style, "--xy-accent-ink")).toBe(colors.accentInk);
    expect(readColor(root.style, "--xy-seal")).toBe(colors.seal);
    expect(readColor(root.style, "--gold-primary")).toBe(colors.accent);
    expect(readColor(root.style, "--bg-space")).toBe(colors.bg);
  });

  it("exposes only two themes to the picker", () => {
    expect(getAllThemeList().map((t) => t.id)).toEqual(["ink", "paper"]);
    expect(getThemeTokens("obsidian").meta.id).toBe("ink");
    expect(getThemeTokens("moonlit").meta.id).toBe("paper");
  });
});
});

describe("theme-keeps-solar-term-preference", () => {
  afterEach(() => {
    localStorage.removeItem(SOLAR_TERM_PREF_STORAGE_KEY);
  });

  it("主题换档沿用生效节气（pinned 驻留与 quiet 静默都不被实算值冲掉）", () => {
    const root = document.createElement("div");

    saveSolarTermPref({ mode: "pinned", pinnedTermName: "白露" });
    applyAppTheme("paper", root);
    expect(root.getAttribute("data-theme")).toBe("paper");
    expect(root.getAttribute("data-term")).toBe("白露");
    expect(root.getAttribute("data-term-mode")).toBe("pinned");

    saveSolarTermPref({ mode: "quiet", pinnedTermName: null });
    applyAppTheme("ink", root);
    expect(root.getAttribute("data-term-mode")).toBe("quiet");
    expect(root.style.getPropertyValue("--xy-term-wash-hero")).toBe("transparent");

    saveSolarTermPref({ mode: "auto", pinnedTermName: null });
    applyAppTheme("paper", root);
    expect(root.getAttribute("data-term-mode")).toBe("auto");
    expect(root.style.getPropertyValue("--xy-term-wash-hero")).toContain("rgba(");
  });
});

describe("theme-first-paint", () => {
/**
 * 首帧主题护栏：index.html 的内联脚本在 React 挂载前写 data-theme。
 * 旧版本可能留下 moonlit/suxue/celadon 等 id；它必须与 design/tokens.ts 的
 * normalizeThemeId 同口径（moonlit/suxue → paper，其余旧 id → ink），
 * 否则会在首帧短暂套用已删除的旧主题样式。
 */
const html = fs.readFileSync(path.resolve(__dirname, "../index.html"), "utf8");
const firstScript = html.match(/<script>([\s\S]*?)<\/script>/)?.[1] || "";

function applyFirstPaint(raw: string | null) {
  if (raw === null) localStorage.removeItem("horosa-theme");
  else localStorage.setItem("horosa-theme", raw);
  // 内联脚本只依赖 document/localStorage，直接在 jsdom 里执行生产文本。
  new Function(firstScript)();
  return {
    theme: document.documentElement.getAttribute("data-theme"),
    appearance: document.documentElement.getAttribute("data-horosa-appearance"),
  };
}

beforeEach(() => {
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-horosa-appearance");
  localStorage.clear();
});

describe("首帧主题归一", () => {
  it("没有存档时默认 ink", () => {
    expect(applyFirstPaint(null)).toEqual({ theme: "ink", appearance: "dark" });
  });

  it.each([
    ["ink", "ink", "dark"],
    ["paper", "paper", "light"],
    ["moonlit", "paper", "light"],
    ["suxue", "paper", "light"],
    ["celadon", "ink", "dark"],
    ["amethyst", "ink", "dark"],
    ["ios26", "ink", "dark"],
  ])("旧 id %s → %s", (raw, theme, appearance) => {
    expect(applyFirstPaint(raw)).toEqual({ theme, appearance });
  });
});
});

describe("theme-unified-management", () => {
describe("Unified Theme Management (SSOT) & Apple HIG Token Injection", () => {
  beforeEach(() => {
    document.documentElement.style.cssText = "";
  });

  it("injects paper (宣纸) Apple HIG design tokens without dark fallbacks", () => {
    applyThemeCssVariables("paper");
    const style = document.documentElement.style;
    const colors = APP_THEMES.paper.colors;

    expect(readColor(style, "--xq-bg-grouped")).toBe(colors.surfaceSunken);
    expect(readColor(style, "--xq-bg-card")).toBe(colors.surface);
    expect(readColor(style, "--xq-bg-control")).toBe(colors.accentSoft);
    expect(readColor(style, "--xq-bg-popover")).toBe(colors.surfaceRaised);
    expect(readColor(style, "--xq-text-primary")).toBe(colors.text);
    expect(readColor(style, "--xq-text-secondary")).toBe(colors.textSecondary);
    expect(readColor(style, "--xq-text-tertiary")).toBe(colors.textMuted);
    expect(readColor(style, "--xq-border-specular")).toBe(colors.border);
  });

  it("switches cleanly between paper, ink and legacy aliases", () => {
    applyThemeCssVariables("moonlit");
    expect(readColor(document.documentElement.style, "--xq-bg-card")).toBe(APP_THEMES.paper.colors.surface);
    expect(document.documentElement.getAttribute("data-theme")).toBe("paper");

    applyThemeCssVariables("obsidian");
    expect(readColor(document.documentElement.style, "--xq-bg-card")).toBe("#090B0E");
    expect(readColor(document.documentElement.style, "--xq-text-primary")).toBe("#EFE4D2");
    expect(document.documentElement.getAttribute("data-theme")).toBe("ink");

    applyThemeCssVariables("ios26");
    expect(readColor(document.documentElement.style, "--xq-bg-card")).toBe("#090B0E");
    expect(readColor(document.documentElement.style, "--xq-text-primary")).toBe("#EFE4D2");
    expect(document.documentElement.getAttribute("data-theme")).toBe("ink");
  });

  it("all themes configured in THEME_CONFIG_MAP have valid appleHig definitions", () => {
    const themeKeys = Object.keys(THEME_CONFIG_MAP) as ThemeId[];
    expect(themeKeys.sort()).toEqual(["ink", "paper"]);
    for (const key of themeKeys) {
      const hig = THEME_CONFIG_MAP[key].appleHig;
      for (const role of ["bgGrouped", "bgCard", "bgControl", "bgPopover", "borderSpecular", "borderActive", "separator", "textPrimary", "textSecondary", "textTertiary", "shadowPopover", "hoverBg"] as const) {
        expect(hig?.[role], `${key}.${role}`).toBeTruthy();
      }
      applyThemeCssVariables(key);
      expect(readColor(document.documentElement.style, "--xq-bg-card")).toBeTruthy();
      expect(readColor(document.documentElement.style, "--xq-text-primary")).toBeTruthy();
    }
  });

  it("keeps predictive-panel colors for the two themes and their saved aliases", () => {
    const readDirection = (id: string) => {
      const root = document.createElement("div");
      applyThemeCssVariables(id, root);
      return ["--direction-card-bg", "--direction-card-border", "--direction-chip-bg", "--direction-tag-converse-text"]
        .map((name) => readColor(root.style, name));
    };
    const ink = readDirection("ink");
    const paper = readDirection("paper");
    expect(ink).toEqual([
      THEME_CONFIG_MAP.ink.technique.panelBg,
      THEME_CONFIG_MAP.ink.surface.borderSubtle, THEME_CONFIG_MAP.ink.technique.chipBg, "#7dd3fc",
    ]);
    const colors = APP_THEMES.paper.colors;
    expect(paper).toEqual([colors.surfaceRaised, colors.border, colors.surfaceSunken, "#1d4ed8"]);
    for (const alias of ["obsidian", "celadon", "amethyst", "ios26"]) expect(readDirection(alias)).toEqual(ink);
    for (const alias of ["moonlit", "suxue"]) expect(readDirection(alias)).toEqual(paper);
  });
});
});


it("every retained generic panel alias follows theme switching, including previously missing surface aliases", () => {
  const root = document.createElement("div");
  for (const id of ["ink", "paper", "ink"] as const) {
    applyThemeCssVariables(id, root);
    const colors = THEME_CONFIG_MAP[id];
    expect(readColor(root.style, "--horosa-surface-solid")).toBe(colors.surface.bgSurface);
    expect(readColor(root.style, "--horosa-panel-soft")).toBe(APP_THEMES[id].colors.surfaceSunken);
    expect(readColor(root.style, "--horosa-astro-line")).toBe(colors.surface.borderSubtle);
    expect(readColor(root.style, "--horosa-text-secondary")).toBe(colors.text.textSecondary);
    expect(readColor(root.style, "--xq-secondary-system-background")).toBe(colors.surface.bgSurface);
    expect(readColor(root.style, "--xq-secondary-label")).toBe(colors.text.textSecondary);
  }
});


it("retained panel colors follow snow tone overrides after applying the full runtime theme", () => {
  const root = document.createElement("div");
  applyThemeCssVariables("paper", root);
  applyPaperTone("paper", "snow", root);
  const value = (name: string) => readColor(root.style, name);
  expect(value("--horosa-surface-solid")).toBe("#FFFFFF");
  expect(value("--horosa-surface-panel")).toBe("#FFFFFF");
  expect(value("--horosa-text")).toBe("#18181B");
  expect(value("--xq-bg-card")).toBe("#FFFFFF");
  expect(value("--xq-text-secondary")).toBe("#3F3F46");
  expect(value("--direction-card-bg")).toBe("#FFFFFF");
  expect(value("--theme-panel-bg")).toBe("#FFFFFF");
  expect(value("--xy-accent-fill")).toBe(APP_THEMES.paper.colors.accentFill);
  applyThemeCssVariables("ink", root);
  expect(value("--horosa-surface-solid")).toBe("#090B0E");
});

describe("theme-adaptive-app-icons", () => {
  const headMatch = fs
    .readFileSync(path.resolve(__dirname, "../index.html"), "utf8")
    .match(/<head>([\s\S]*?)<\/head>/)?.[1] || "";

  afterEach(() => {
    document.head.innerHTML = "";
    localStorage.clear();
  });

  it("maintains paired dark (black-ground) and light (white-ground) vector icon masters", () => {
    const darkSvg = fs.readFileSync(path.resolve(__dirname, "../public/icon.svg"), "utf8");
    const lightSvg = fs.readFileSync(path.resolve(__dirname, "../public/icon-light.svg"), "utf8");
    expect(darkSvg).toContain('<rect id="tile"');
    expect(lightSvg).toContain('<rect id="tile"');
    expect(darkSvg).toContain('stop-color="#040405"');
    expect(lightSvg).toContain('stop-color="#FFFFFF"');
  });

  it("uses both source assets for decorative in-app branding at the same size", () => {
    const { container } = render(<BrandMark />);
    const marks = container.querySelectorAll("img.xy-brand-mark");
    expect(marks).toHaveLength(2);
    for (const [scheme, source] of [["dark", inkIcon], ["light", paperIcon]]) {
      const mark = container.querySelector(`.xy-brand-mark[data-horosa-icon-scheme="${scheme}"]`);
      expect(mark).toHaveAttribute("src", source);
      expect(mark).toHaveAttribute("alt", "");
      expect(mark).toHaveAttribute("width", "30");
      expect(mark).toHaveAttribute("height", "30");
    }
  });

  it("switches document icon links between light and dark schemes on first paint and runtime theme toggle", () => {
    document.head.innerHTML = headMatch.replace(/<script[\s\S]*?<\/script>/g, "");
    const links = () => Array.from(document.head.querySelectorAll<HTMLLinkElement>("link[data-horosa-icon-scheme]"));
    expect(links().length).toBe(6);

    applyAppTheme("paper", document.documentElement);
    for (const link of links()) {
      expect(link.getAttribute("media")).toBe(
        link.getAttribute("data-horosa-icon-scheme") === "light" ? "all" : "not all",
      );
    }

    applyAppTheme("ink", document.documentElement);
    for (const link of links()) {
      expect(link.getAttribute("media")).toBe(
        link.getAttribute("data-horosa-icon-scheme") === "dark" ? "all" : "not all",
      );
    }

    const firstScript = headMatch.match(/<script>([\s\S]*?)<\/script>/)?.[1] || "";
    localStorage.setItem("horosa-theme", "paper");
    new Function(firstScript)();
    for (const link of links()) {
      expect(link.getAttribute("media")).toBe(
        link.getAttribute("data-horosa-icon-scheme") === "light" ? "all" : "not all",
      );
    }
  });
});

