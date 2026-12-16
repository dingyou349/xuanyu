import { applyPaperTone, getPaperToneColors } from "../src/shell/appearance";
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
import { resolveThemeCssToken } from "./helpers/cssThemeTokens";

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
    expect(root.getAttribute("data-horosa-appearance")).toBe("light");
    expect(root.style.colorScheme).toBe("light");
    expect(root.style.getPropertyValue("--xy-accent")).toBe("");
    expect(resolveThemeCssToken(root, "--xy-accent")).toBe(colors.accent);
    expect(resolveThemeCssToken(root, "--xy-accent-fill")).toBe(colors.accentFill);
    expect(resolveThemeCssToken(root, "--xy-accent-deep")).toBe(colors.accentDeep);
    expect(resolveThemeCssToken(root, "--xy-accent-ink")).toBe(colors.accentInk);
    expect(resolveThemeCssToken(root, "--xy-seal")).toBe(colors.seal);
    expect(resolveThemeCssToken(root, "--gold-primary")).toBe(colors.accent);
    expect(resolveThemeCssToken(root, "--bg-space")).toBe(colors.bg);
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
  if (raw === null) localStorage.removeItem("xuanyu-theme");
  else localStorage.setItem("xuanyu-theme", raw);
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
  document.documentElement.removeAttribute("data-xuanyu-tone");
  localStorage.clear();
});

afterEach(() => {
  document.documentElement.removeAttribute("data-theme");
  document.documentElement.removeAttribute("data-horosa-appearance");
  document.documentElement.removeAttribute("data-xuanyu-tone");
  localStorage.clear();
});

describe("首帧主题归一", () => {
  it("静态 HTML 根标签直接宣告温润宣纸默认值与浅色主题色", () => {
    expect(html).toContain('<html lang="zh-CN" data-theme="paper" data-horosa-appearance="light" data-xuanyu-tone="xuan">');
    expect(html).toContain('<meta name="theme-color" content="#FAF8F3" />');
    expect(html).toContain('<meta name="color-scheme" content="light" />');
  });

  it("没有存档时默认 paper（温润宣纸）", () => {
    expect(applyFirstPaint(null)).toEqual({ theme: "paper", appearance: "light" });
  });

  it.each([
    ["ink", "ink", "dark"],
    ["paper", "paper", "light"],
    ["moonlit", "paper", "light"],
    ["suxue", "paper", "light"],
    ["celadon", "ink", "dark"],
    ["amethyst", "ink", "dark"],
    ["ios26", "ink", "dark"],
    ["system", "ink", "dark"],
  ])("旧 id %s → %s", (raw, theme, appearance) => {
    expect(applyFirstPaint(raw)).toEqual({ theme, appearance });
  });

  it("官网 theme-init.js 在空存档或遗留 system 值时均默认松墨（不跟随系统浅色）", () => {
    const siteInit = fs.readFileSync(path.resolve(__dirname, "../../site/public/theme-init.js"), "utf8");
    const runSiteInit = (saved: string | null) => {
      document.documentElement.removeAttribute("data-theme");
      document.documentElement.removeAttribute("data-xuanyu-tone");
      localStorage.clear();
      if (saved !== null) localStorage.setItem("xuanyu-site-theme", saved);
      new Function(siteInit)();
      return {
        theme: document.documentElement.getAttribute("data-theme"),
        tone: document.documentElement.getAttribute("data-xuanyu-tone"),
      };
    };
    expect(runSiteInit(null)).toEqual({ theme: "ink", tone: null });
    expect(runSiteInit("system")).toEqual({ theme: "ink", tone: null });
    expect(runSiteInit("paper")).toEqual({ theme: "paper", tone: "xuan" });
    expect(runSiteInit("snow")).toEqual({ theme: "paper", tone: "snow" });
  });
});
});

describe("theme-unified-management", () => {
describe("Unified Theme Management (SSOT) & Apple HIG Token Injection", () => {
  beforeEach(() => {
    document.documentElement.style.cssText = "";
  });

  it("binds paper (宣纸) Apple HIG design tokens via Pure-CSS SSOT without dark fallbacks", () => {
    applyThemeCssVariables("paper");
    const root = document.documentElement;
    const colors = APP_THEMES.paper.colors;

    expect(root.getAttribute("data-theme")).toBe("paper");
    expect(root.getAttribute("data-horosa-appearance")).toBe("light");
    expect(root.style.colorScheme).toBe("light");
    expect(resolveThemeCssToken(root, "--xq-bg-grouped")).toBe(colors.surfaceSunken);
    expect(resolveThemeCssToken(root, "--xq-bg-card")).toBe(colors.surface);
    expect(resolveThemeCssToken(root, "--xq-bg-control")).toBe(colors.accentSoft);
    expect(resolveThemeCssToken(root, "--xq-bg-popover")).toBe(colors.surfaceRaised);
    expect(resolveThemeCssToken(root, "--xq-text-primary")).toBe(colors.text);
    expect(resolveThemeCssToken(root, "--xq-text-secondary")).toBe(colors.textSecondary);
    expect(resolveThemeCssToken(root, "--xq-text-tertiary")).toBe(colors.textMuted);
    expect(resolveThemeCssToken(root, "--xq-border-specular")).toBe(colors.border);
  });

  it("switches cleanly between paper, ink and legacy aliases", () => {
    const root = document.documentElement;
    applyThemeCssVariables("moonlit");
    expect(root.getAttribute("data-theme")).toBe("paper");
    expect(root.getAttribute("data-horosa-appearance")).toBe("light");
    expect(resolveThemeCssToken(root, "--xq-bg-card")).toBe(APP_THEMES.paper.colors.surface);

    applyThemeCssVariables("obsidian");
    expect(root.getAttribute("data-theme")).toBe("ink");
    expect(root.getAttribute("data-horosa-appearance")).toBe("dark");
    expect(resolveThemeCssToken(root, "--xq-bg-card")).toBe(APP_THEMES.ink.colors.surface);
    expect(resolveThemeCssToken(root, "--xq-text-primary")).toBe(APP_THEMES.ink.colors.text);

    applyThemeCssVariables("ios26");
    expect(root.getAttribute("data-theme")).toBe("ink");
    expect(root.getAttribute("data-horosa-appearance")).toBe("dark");
    expect(resolveThemeCssToken(root, "--xq-bg-card")).toBe(APP_THEMES.ink.colors.surface);
    expect(resolveThemeCssToken(root, "--xq-text-primary")).toBe(APP_THEMES.ink.colors.text);
  });

  it("all themes configured in THEME_CONFIG_MAP have valid appleHig definitions", () => {
    const root = document.documentElement;
    const themeKeys = Object.keys(THEME_CONFIG_MAP) as ThemeId[];
    expect(themeKeys.sort()).toEqual(["ink", "paper"]);
    for (const key of themeKeys) {
      const hig = THEME_CONFIG_MAP[key].appleHig;
      for (const role of ["bgGrouped", "bgCard", "bgControl", "bgPopover", "borderSpecular", "borderActive", "separator", "textPrimary", "textSecondary", "textTertiary", "shadowPopover", "hoverBg"] as const) {
        expect(hig?.[role], `${key}.${role}`).toBeTruthy();
      }
      applyThemeCssVariables(key);
      expect(root.getAttribute("data-theme")).toBe(key);
      expect(resolveThemeCssToken(root, "--xq-bg-card")).toBeTruthy();
      expect(resolveThemeCssToken(root, "--xq-text-primary")).toBeTruthy();
    }
  });

  it("keeps predictive-panel colors for the two themes and their saved aliases", () => {
    const readDirection = (id: string) => {
      const root = document.createElement("div");
      applyThemeCssVariables(id, root);
      return ["--direction-card-bg", "--direction-card-border", "--direction-chip-bg", "--direction-tag-converse-text"]
        .map((name) => resolveThemeCssToken(root, name));
    };
    const ink = readDirection("ink");
    const paper = readDirection("paper");
    expect(ink).toEqual([
      THEME_CONFIG_MAP.ink.technique.panelBg,
      THEME_CONFIG_MAP.ink.surface.borderSubtle,
      THEME_CONFIG_MAP.ink.technique.chipBg,
      APP_THEMES.ink.colors.info,
    ]);
    const colors = APP_THEMES.paper.colors;
    expect(paper).toEqual([colors.surfaceRaised, colors.border, colors.surfaceSunken, colors.info]);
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
    expect(root.getAttribute("data-theme")).toBe(id);
    expect(resolveThemeCssToken(root, "--horosa-surface-solid")).toBe(colors.surface.bgSurface);
    expect(resolveThemeCssToken(root, "--horosa-panel-soft")).toBe(APP_THEMES[id].colors.surfaceSunken);
    expect(resolveThemeCssToken(root, "--horosa-astro-line")).toBe(colors.surface.borderSubtle);
    expect(resolveThemeCssToken(root, "--horosa-text-secondary")).toBe(colors.text.textSecondary);
    expect(resolveThemeCssToken(root, "--xq-secondary-system-background")).toBe(colors.surface.bgSurface);
    expect(resolveThemeCssToken(root, "--xq-secondary-label")).toBe(colors.text.textSecondary);
  }
});

it("retained panel colors follow snow tone overrides after applying the full runtime theme", () => {
  const root = document.createElement("div");
  applyThemeCssVariables("paper", root);
  applyPaperTone("paper", "snow", root);
  expect(root.getAttribute("data-theme")).toBe("paper");
  expect(root.getAttribute("data-horosa-appearance")).toBe("light");
  expect(root.getAttribute("data-xuanyu-tone")).toBe("snow");
  const value = (name: string) => resolveThemeCssToken(root, name);
  const snow = getPaperToneColors("snow");
  expect(value("--horosa-surface-solid")).toBe(snow.surface);
  expect(value("--horosa-surface-panel")).toBe(snow.surface);
  expect(value("--horosa-text")).toBe(snow.text);
  expect(value("--xq-bg-card")).toBe(snow.surface);
  expect(value("--xq-text-secondary")).toBe(snow.textSecondary);
  expect(value("--direction-card-bg")).toBe(snow.surfaceRaised);
  expect(value("--theme-panel-bg")).toBe(snow.surface);
  expect(value("--xy-accent-fill")).toBe(snow.accentFill);
  applyPaperTone("ink", "snow", root);
  applyThemeCssVariables("ink", root);
  expect(root.getAttribute("data-theme")).toBe("ink");
  expect(root.getAttribute("data-horosa-appearance")).toBe("dark");
  expect(root.getAttribute("data-xuanyu-tone")).toBeNull();
  expect(value("--horosa-surface-solid")).toBe(APP_THEMES.ink.colors.surface);
  expect(value("--xy-surface")).toBe(APP_THEMES.ink.colors.surface);
  expect(value("--xy-accent-fill")).toBe(APP_THEMES.ink.colors.accentFill);
  expect(value("--xy-text")).toBe(APP_THEMES.ink.colors.text);
});

describe("theme-adaptive-app-icons", () => {
  const headMatch = fs
    .readFileSync(path.resolve(__dirname, "../index.html"), "utf8")
    .match(/<head>([\s\S]*?)<\/head>/)?.[1] || "";

  afterEach(() => {
    document.head.innerHTML = "";
  });

  it("maintains unified obsidian-gold solar eclipse vector icon masters for dark and light slots", () => {
    const darkSvg = fs.readFileSync(path.resolve(__dirname, "../public/icon.svg"), "utf8");
    const lightSvg = fs.readFileSync(path.resolve(__dirname, "../public/icon-light.svg"), "utf8");
    for (const svg of [darkSvg, lightSvg]) {
      expect(svg).toContain('<rect id="tile"');
      expect(svg).toContain("<title>玄语</title>");
      expect(svg).toContain('stop-color="#050707"');
      expect(svg).toContain('stop-color="#E7BA61"');
      expect(svg).toContain('stop-color="#FFFFFF"');
    }
    expect(lightSvg).toBe(darkSvg);
  });

  it("uses both source assets for decorative in-app branding at the same size", () => {
    const { container } = render(<BrandMark />);
    const marks = container.querySelectorAll("img.xy-brand-mark");
    expect(marks).toHaveLength(2);
    for (const [scheme, source] of [["dark", inkIcon], ["light", paperIcon]]) {
      const mark = container.querySelector(`.xy-brand-mark[data-xuanyu-icon-scheme="${scheme}"]`);
      expect(mark).toHaveAttribute("src", source);
      expect(mark).toHaveAttribute("alt", "");
      expect(mark).toHaveAttribute("width", "30");
      expect(mark).toHaveAttribute("height", "30");
    }
  });

  it("switches document icon links between light and dark schemes on first paint and runtime theme toggle", () => {
    document.head.innerHTML = headMatch.replace(/<script[\s\S]*?<\/script>/g, "");
    const links = () => Array.from(document.head.querySelectorAll<HTMLLinkElement>("link[data-xuanyu-icon-scheme]"));
    expect(links().length).toBe(4);

    applyAppTheme("paper", document.documentElement);
    for (const link of links()) {
      expect(link.getAttribute("media")).toBe(
        link.getAttribute("data-xuanyu-icon-scheme") === "light" ? "all" : "not all",
      );
    }

    applyAppTheme("ink", document.documentElement);
    for (const link of links()) {
      expect(link.getAttribute("media")).toBe(
        link.getAttribute("data-xuanyu-icon-scheme") === "dark" ? "all" : "not all",
      );
    }

    const firstScript = headMatch.match(/<script>([\s\S]*?)<\/script>/)?.[1] || "";
    localStorage.setItem("xuanyu-theme", "paper");
    new Function(firstScript)();
    for (const link of links()) {
      expect(link.getAttribute("media")).toBe(
        link.getAttribute("data-xuanyu-icon-scheme") === "light" ? "all" : "not all",
      );
    }
  });
});

