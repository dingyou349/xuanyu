import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
// @ts-expect-error Production Vite entry point, also run directly by Node.
import { buildAstrodataUi } from "../scripts/build-astrodata-ui.mjs";
import { astrodataSnowCss } from "../src/database/astrodataAppearance";
import { APP_THEMES, hexToRgb } from "../src/design/tokens";
import { getPaperToneColors } from "../src/shell/appearance";

const browser = [
  process.env.CHROME_BIN,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/chromium",
  "/usr/bin/google-chrome",
].find((candidate): candidate is string => Boolean(candidate && existsSync(candidate)));

type Surface = { background: string; color: string; border: string; blur: string; shadow: string; transition: string; height: string };
type Observation = {
  supported: boolean; forced: boolean; reduced: boolean;
  themes: Record<string, { body: Surface; panel: Surface; field: Surface; card: Surface; button: Surface; drawer: Surface; wheel: Surface; wheelOutline: string }>;
  spinnerDuration: string;
  spinnerIterations: string;
};

function observe(css: string, flag?: string): Observation {
  const root = realpathSync(tmpdir());
  const temp = mkdtempSync(join(root, "xuanyu-astrodata-glass-"));
  const page = join(temp, "fixture.html");
  const fixture = `<!doctype html><html><head><meta charset="utf-8"><style>${css}${astrodataSnowCss}</style></head><body id="canvas">
    <aside id="panel" class="panel" data-solid-glass="card"><label for="q">搜索</label>
      <input id="q" class="h-(--xy-field-height)" data-solid-glass="field">
    </aside>
    <article id="card" class="astro-record border border-border bg-card text-card-foreground" data-solid-glass="card">人物与出生数据</article>
    <button id="action" class="xy-solid-primary h-(--xy-button-height)" data-solid-glass="button" data-variant="default">加入命盘</button>
    <div id="drawer" class="drawer bg-xy-surface-raised" data-slot="dialog-popup" data-solid-glass="pane"><div id="wheel" class="wheelwrap">
      <svg width="10" height="10"><circle id="ring" cx="5" cy="5" r="4" stroke="var(--xy-border-strong)" /></svg>
    </div></div>
    <span id="spinner" class="xy-spinner"></span><pre id="result"></pre>
    <script>
      const byId = (id) => document.getElementById(id);
      const style = (id) => { const s = getComputedStyle(byId(id)); return {
        background: s.backgroundColor, color: s.color, border: s.borderTopColor, blur: s.backdropFilter,
        shadow: s.boxShadow, transition: s.transitionDuration, height: s.height,
      }; };
      const themes = {};
      for (const [name, theme, paperTone] of [["ink", "ink", ""], ["paper", "paper", "xuan"], ["snow", "paper", "snow"]]) {
        Object.assign(document.documentElement.dataset, { theme, xuanyuTone: paperTone, horosaAppearance: theme === "ink" ? "dark" : "light" });
        // Sample a fresh button instead of capturing a running color transition.
        const action = byId("action");
        action.replaceWith(action.cloneNode(true));
        themes[name] = { body: style("canvas"), panel: style("panel"), field: style("q"), card: style("card"), button: style("action"),
          drawer: style("drawer"), wheel: style("wheel"), wheelOutline: getComputedStyle(byId("ring")).stroke };
      }
      byId("result").textContent = JSON.stringify({ themes,
        supported: CSS.supports("backdrop-filter", "blur(1px)"),
        forced: matchMedia("(forced-colors: active)").matches,
        reduced: matchMedia("(prefers-reduced-motion: reduce)").matches,
        spinnerDuration: getComputedStyle(byId("spinner")).animationDuration,
        spinnerIterations: getComputedStyle(byId("spinner")).animationIterationCount,
      });
    </script></body></html>`;
  try {
    writeFileSync(page, fixture);
    const args = ["--headless=new", "--window-size=1280,800", "--no-sandbox", "--disable-gpu", "--disable-background-networking",
      "--disable-extensions", "--no-first-run", `--user-data-dir=${join(temp, "profile")}`,
      "--dump-dom", pathToFileURL(page).href];
    if (flag) args.unshift(flag);
    const result = spawnSync(browser!, args, { encoding: "utf8", timeout: 25000 });
    if (result.error || result.status !== 0) throw new Error(`Browser failed: ${result.error?.message ?? result.stderr}`);
    const json = /<pre id="result">([^<]+)<\/pre>/.exec(result.stdout)?.[1];
    if (!json) throw new Error(`Browser did not report standalone styles. stdout=${result.stdout.slice(0, 600)} stderr=${result.stderr.slice(0, 600)}`);
    return JSON.parse(json) as Observation;
  } finally {
    const target = realpathSync(temp);
    if (dirname(target) !== root || !basename(target).startsWith("xuanyu-astrodata-glass-")) {
      throw new Error(`Refusing to remove unexpected test directory: ${target}`);
    }
    rmSync(target, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
}

const cssColor = (hex: string) => `rgb(${hexToRgb(hex).join(", ")})`;

describe.skipIf(!browser)("standalone astrodata glass surfaces", () => {
  let css: string;
  beforeAll(async () => {
    type BuildOutput = { output: { fileName: string; source?: string }[] };
    const build = await buildAstrodataUi({ write: false }) as BuildOutput | BuildOutput[];
    const stylesheet = [build].flat().flatMap(group => group.output).find(file => file.fileName === "controls.css")?.source;
    if (!stylesheet) throw new Error("Production Astrodata bundle is missing its stylesheet");
    css = stylesheet;
  }, 30_000);

  it("uses the shared themes, control metrics and solid surfaces", () => {
    const result = observe(css);
    expect(result.supported).toBe(true);
    const palettes = { ink: APP_THEMES.ink.colors, paper: APP_THEMES.paper.colors, snow: getPaperToneColors("snow") };
    for (const [name, palette] of Object.entries(palettes)) {
      const xuanControls = name === "paper";
      const { body, panel, field, card, button, drawer, wheel } = result.themes[name];
      expect(body.background).toBe(cssColor(palette.bg));
      expect(panel.background).toBe(cssColor(palette.surface));
      expect(card.background).toBe(cssColor(palette.surfaceRaised));
      expect(card.color).toBe(cssColor(palette.text));
      expect(field.background).toBe(cssColor(xuanControls ? palette.surfaceRaised : palette.surface));
      expect(field.height).toBe("42px");
      expect(button.background).toBe(cssColor(xuanControls ? palette.accentFill : palette.accent));
      expect(button.color).toBe(cssColor(xuanControls ? palette.accentContrast : palette.bg));
      expect(button.height).toBe("40px");
      expect(drawer.background).toBe(cssColor(palette.surfaceRaised));
      expect(wheel.background).toBe(cssColor(palette.surface));
      expect(panel.shadow).not.toBe("none");
      expect(wheel.blur).toBe("none");
    }
    expect(result.themes.snow.card.border).toBe(cssColor(palettes.snow.border));
    expect(result.themes.snow.wheelOutline).toBe(cssColor(palettes.snow.borderStrong));
  }, 30000);

  it("disables glass effects for forced colors", () => {
    const result = observe(css, "--force-high-contrast");
    expect(result.forced).toBe(true);
    for (const { panel, drawer } of Object.values(result.themes)) {
      expect(panel.blur).toBe("none");
      expect(panel.shadow).toBe("none");
      expect(drawer.shadow).toBe("none");
    }
    expect(result.themes.snow.panel.background).toBe(result.themes.paper.panel.background);
  }, 30000);

  it("reduces decorative motion when requested", () => {
    const result = observe(css, "--force-prefers-reduced-motion");
    expect(result.reduced).toBe(true);
    expect(parseFloat(result.themes.ink.drawer.transition)).toBeLessThan(0.001);
    expect(parseFloat(result.spinnerDuration)).toBeLessThan(0.001);
    expect(result.spinnerIterations).toBe("1");
  }, 30000);
});
