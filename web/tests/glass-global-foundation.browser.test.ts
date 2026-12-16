import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Exercise the actual Vite entry in Chromium. This has no browser-library
// dependency; environments without Chromium skip this browser-only suite.
const playwrightDir = join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const shells = existsSync(playwrightDir)
  ? readdirSync(playwrightDir).filter((entry) => entry.startsWith("chromium_headless_shell-")).sort().reverse()
      .map((entry) => join(playwrightDir, entry, "chrome-headless-shell-win64", "chrome-headless-shell.exe"))
  : [];
const browser = [
  process.env.CHROME_HEADLESS_SHELL,
  ...shells,
  "/usr/bin/chromium-headless-shell",
].find((candidate): candidate is string => !!candidate && existsSync(candidate));
const execFileAsync = promisify(execFile);
let server: ViteDevServer;
let cacheDirectory = "";
let origin = "";
let ordinary: Record<string, any>;
let accessible: Record<string, any>;

const fixture = `<!doctype html><html><head><meta charset="utf-8"><style id="fixture-stability">
*, *::before, *::after { transition: none !important; animation: none !important; }
</style></head><body>
<div class="xy-app xy-shell" id="shell">
  <aside class="xy-sidebar" id="sidebar"></aside>
  <div class="xy-mobile-bar" id="mobile-bar"></div>
  <nav class="xy-tabbar" id="tabbar" aria-label="主导航">
    <button type="button" data-solid-glass="button" data-variant="ghost" class="xy-tabbar-item" id="tab-inactive">观象</button>
    <button type="button" data-solid-glass="button" data-variant="ghost" class="xy-tabbar-item is-active" id="tab-active" aria-current="page">万象</button>
  </nav>
  <form class="xy-input-card" id="input-card"><div class="xy-technique-actionbar" id="actionbar"></div></form>
  <section class="xy-today" id="today"></section>
  <section class="xy-panel-frame" id="panel-frame"></section>
  <button class="xy-quick-card" id="quick-card">快捷入口</button>
  <!-- Content surface used by MobileTechniquesPage. -->
  <article class="mobile-technique-card xy-technique-card xy-holographic-card" data-solid-glass="card" id="technique-card">技法</article>
  <div class="xy-card xy-tone-default" id="card">正文</div>
  <div class="card result" id="legacy-card">旧结果卡片</div>
  <div class="ai-grouped-card bg-xy-surface" data-solid-glass="card" id="ai-card">AI 结果</div>
  <div class="xy-card xy-tone-accent" id="accent-card">强调</div>
  <div class="xy-card xy-tone-muted" id="muted-card">弱化</div>
  <button class="xy-btn xy-btn-secondary" id="secondary">次操作</button>
  <button class="xy-btn xy-btn-secondary" id="disabled" disabled>禁用</button>
  <button class="xy-btn xy-btn-secondary" id="pressed" aria-pressed="true">已按下</button>
  <button class="xy-btn xy-btn-primary" id="primary" aria-pressed="true">已选</button>
  <label class="xy-field"><input class="xy-input" id="input"></label>
  <label class="xy-field has-error"><input class="xy-input" id="error" aria-invalid="true"></label>
  <input class="xy-input" id="hidden" type="hidden">
  <input class="xy-input" id="aria-hidden" aria-hidden="true">
  <svg id="svg" class="xy-card" data-slot="select-content"></svg>
  <table><tbody><tr><td id="cell" style="background: rgb(55, 66, 77)">密集数据</td></tr></tbody></table>
</div>
<div class="xy-dialog" id="dialog"><div id="fixed-dialog" style="position:fixed;left:23px;top:17px;width:10px;height:10px"></div></div><div class="xy-sheet" id="sheet"><div id="fixed-sheet" style="position:fixed;left:23px;top:17px;width:10px;height:10px"></div></div>
<div data-slot="select-content" class="bg-xy-surface-raised" id="select-popup"></div>
<div data-slot="combobox-content" class="bg-xy-surface-raised" id="combo-popup"></div>
<div data-slot="dropdown-menu-content" class="bg-xy-surface-raised" id="menu-popup"></div>
<div data-slot="popover-content" data-solid-glass="pane" class="bg-xy-surface-raised" id="popover-popup"></div>
<div data-slot="popover-content" class="relative-settings-popover" id="relative-popup"><svg class="relative-settings-popover-arrow" id="relative-arrow"><path d="M0 0h10L5 5z" /></svg></div>
<div class="modal-backdrop" id="legacy-overlay"></div>
<div class="pd-column-filter-popup" id="column-popup"></div><div class="pd-modal-dialog" id="pd-dialog"></div>
<div class="liquid-glass-active">
  <aside class="planetarium-side" id="planetarium-side">设置</aside>
  <div class="planetarium-time" id="planetarium-time">时间</div>
  <div class="planetarium-scene-readout" data-canvas-glass="standard" id="planetarium-readout">JD <b id="planetarium-number">2451545.0</b></div>
  <div class="planetarium-status is-syncing" id="planetarium-status">更新天空</div>
  <button class="planetarium-fullscreen-btn is-active" id="planetarium-fullscreen">全屏</button>
  <div class="planetarium-view-switch"><button id="planetarium-view" class="is-on">星空</button><button id="planetarium-other-view">图层</button></div>
</div>
<div data-glass="liquid"><aside class="planetarium-side" id="planetarium-attribute-side">设置</aside></div>
<div class="three-view-box">
  <div class="three-toolbar" data-canvas-glass="standard" id="space-toolbar">
    <button data-slot="button" data-solid-glass="button" data-variant="ghost" aria-pressed="false" id="space-unselected">黄道</button>
    <button data-slot="button" data-solid-glass="button" data-variant="ghost" aria-pressed="true" id="space-selected">赤道</button>
  </div>
  <div class="three-telemetry-hud" data-canvas-glass="dense" id="space-hint">
    <strong class="hud-title" id="space-hint-title">太阳</strong>
    <dl><dt class="text-xy-text-muted" id="space-hint-label">黄经</dt><dd>280.474°</dd></dl>
  </div>
</div>
<div data-liquid-glass="rail" id="liquid-rail">顶栏</div>
<div data-liquid-glass="floating" id="liquid-floating">浮层</div>
<div data-liquid-glass="pill" id="liquid-pill">胶囊</div>
<div class="wheel-picker-modal-sheet city-picker-sheet" id="picker-sheet">
  <div class="wheel-picker-header"><button class="picker-btn-cancel" id="picker-cancel">取消</button><span class="picker-title" id="picker-title">出生地点选择</span></div>
  <div class="city-picker-subbar"><span class="subbar-tip-text" id="picker-tip">自定义输入经纬度坐标</span></div>
  <div class="city-custom-entry-box" id="picker-custom"><div class="custom-input-row"><label id="picker-label" for="picker-field">地点名称</label><input id="picker-field" value="杭州"></div><button type="button" data-slot="select-trigger" class="bg-xy-surface text-xy-text" id="picker-zone">UTC +08:00</button></div>
  <div class="wheel-picker-summary-footer"><span class="summary-date-tag" id="picker-summary">浙江 · 杭州</span><span class="summary-sign-tag" id="picker-coordinate">E 120°</span></div>
</div>
<output id="result"></output>
<script>
(async () => {
const doc = globalThis["document"];
const [{ applyThemeCssVariables }, { applyPaperTone }] = await Promise.all([
  import("/src/theme/themeConfig.ts"), import("/src/shell/appearance.ts"),
]);
await import("/src/styles/entry.ts");
await import("/src/planetarium/planetarium.css");
await import("/src/renderers/space/space-workbench.css");
const style = (id, pseudo) => {
  const element = doc.getElementById(id), s = getComputedStyle(element, pseudo);
  const bounds = element.getBoundingClientRect();
  return { left: bounds.left, top: bounds.top, background: s.backgroundColor, image: s.backgroundImage, blur: s.backdropFilter,
    shadow: s.boxShadow, border: s.borderTopColor, color: s.color, fill: s.fill, opacity: s.opacity,
    display: s.display, transition: s.transitionDuration, outline: s.outlineWidth };
};
const ids = ["shell", "sidebar", "mobile-bar", "tabbar", "tab-active", "tab-inactive", "card", "legacy-card", "ai-card", "accent-card", "muted-card",
  "input-card", "today", "panel-frame", "quick-card", "technique-card", "actionbar", "secondary", "disabled", "pressed", "primary", "input", "error", "hidden", "aria-hidden",
  "svg", "cell", "dialog", "sheet", "fixed-dialog", "fixed-sheet", "select-popup", "combo-popup", "menu-popup", "popover-popup", "relative-popup", "relative-arrow", "legacy-overlay", "column-popup", "pd-dialog",
  "planetarium-side", "planetarium-attribute-side", "planetarium-time", "planetarium-readout", "planetarium-status", "planetarium-fullscreen", "planetarium-view", "planetarium-other-view",
  "planetarium-number", "space-toolbar", "space-unselected", "space-selected", "space-hint", "space-hint-title", "space-hint-label",
  "liquid-rail", "liquid-floating", "liquid-pill",
  "picker-sheet", "picker-title", "picker-cancel", "picker-tip", "picker-custom", "picker-label", "picker-field", "picker-zone", "picker-summary", "picker-coordinate"];
const capture = () => ({ ...Object.fromEntries(ids.map(id => [id, style(id)])), tabbarBefore: style("tabbar", "::before") });
const root = doc.documentElement;
const swatch = doc.createElement("span");
swatch.hidden = true;
doc.body.append(swatch);
const themeColor = property => {
  swatch.style.color = "var(" + property + ")";
  return getComputedStyle(swatch).color;
};
applyThemeCssVariables("ink"); applyPaperTone("ink", "xuan");
const ink = capture();
const inkAccent = themeColor("--xy-accent");
doc.getElementById("input").focus();
const focused = style("input");
doc.getElementById("error").focus();
const errorFocused = style("error");
doc.activeElement.blur();
applyThemeCssVariables("paper"); applyPaperTone("paper", "xuan");
const paper = capture();
const paperFieldFill = themeColor("--xy-surface");
doc.getElementById("input").focus();
const paperFocused = style("input");
doc.getElementById("tab-active").focus();
const tabFocused = style("tab-active");
doc.getElementById("picker-field").focus();
const pickerFocused = style("picker-field");
doc.activeElement.blur();
applyPaperTone("paper", "snow");
const snow = capture();
root.style.setProperty("--xy-surface", "#8899aa");
const runtime = capture();
// App theme variables are inline and can be changed by theme registration.
// Exercise translucent legacy tokens so the accessibility override must win
// over an actual runtime declaration rather than a stylesheet default.
root.style.setProperty("--bg-glass-card", "rgba(20, 30, 40, .65)");
root.style.setProperty("--xq-bg-grouped", "rgba(20, 30, 40, .65)");
// Activate just the reduced-transparency query to exercise its real rules even
// when the host OS/browser does not offer a setting for this media feature.
const transparencyRules = [];
const walkMedia = (container) => {
  for (const rule of Array.from(container.cssRules ?? [])) {
    if (rule instanceof CSSMediaRule && rule.conditionText.includes("prefers-reduced-transparency")) {
      transparencyRules.push([rule, rule.media.mediaText]);
      rule.media.mediaText = rule.conditionText.includes("prefers-reduced-transparency: reduce)") ? "all" : "not all";
    }
    if ("cssRules" in rule && rule.cssRules) walkMedia(rule);
  }
};
for (const sheet of Array.from(doc.styleSheets)) walkMedia(sheet);
const reducedTransparency = capture();
for (const [rule, original] of transparencyRules) rule.media.mediaText = original;
// An unsupported engine ignores the enhancement @supports block. Disable that
// same rule in this browser and observe the fallback values that remain.
const stripBackdropSupports = (container) => {
  for (let index = (container.cssRules?.length ?? 0) - 1; index >= 0; index--) {
    const rule = container.cssRules[index];
    if (rule instanceof CSSSupportsRule && rule.conditionText.includes("backdrop-filter")) {
      // A browser without backdrop support activates the inverse fallback and
      // skips enhancement rules. Reproduce both branches in this browser.
      const fallback = rule.conditionText.trim().startsWith("not ") ? Array.from(rule.cssRules, child => child.cssText) : [];
      container.deleteRule(index);
      for (const child of fallback.reverse()) container.insertRule(child, index);
    } else if ("cssRules" in rule && rule.cssRules) {
      stripBackdropSupports(rule);
    }
  }
};
for (const sheet of Array.from(doc.styleSheets)) stripBackdropSupports(sheet);
const unsupported = capture();
doc.getElementById("fixture-stability").remove();
const motionCheck = style("secondary");
doc.getElementById("result").textContent = JSON.stringify({ ink, paper, snow, runtime, focused, errorFocused, paperFocused, tabFocused, pickerFocused, motionCheck,
  inkAccent, paperFieldFill, reducedTransparency, unsupported, forced: matchMedia("(forced-colors: active)").matches,
  reducedMotion: matchMedia("(prefers-reduced-motion: reduce)").matches });
})().catch(error => {
  document.getElementById("result").textContent = JSON.stringify({ error: String(error) });
}).finally(() => fetch("/__glass_fixture_done"));
</script></body></html>`;

async function capture(flags: string[] = []) {
  const { stdout } = await execFileAsync(browser!, [
    "--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run",
    "--dump-dom", ...flags, `${origin}/__glass_fixture`,
  ], { timeout: 60000, maxBuffer: 2_000_000 });
  const result = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!result) throw new Error("Chromium did not render the style fixture: " + stdout.slice(-1000));
  const parsed = JSON.parse(result.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

describe.skipIf(!browser)("global glass foundation in the browser", () => {
  beforeAll(async () => {
    const cacheRoot = process.platform === "win32" ? realpathSync(resolve("node_modules")) : realpathSync(tmpdir());
    cacheDirectory = mkdtempSync(join(cacheRoot, "xuanyu-foundation-vite-"));
    server = await createServer({
      cacheDir: cacheDirectory,
      configFile: "vite.config.ts", logLevel: "error", clearScreen: false,
      optimizeDeps: { noDiscovery: true, entries: [], include: ["lunar-javascript"] },
      server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, watch: null },
      plugins: [{ name: "glass-test-fixture", configureServer(vite) {
        let pending: ServerResponse | undefined;
        vite.middlewares.use("/__glass_fixture_done", (_request, response) => {
          pending?.end();
          pending = undefined;
          response.end("ok");
        });
        vite.middlewares.use("/__glass_fixture", (_request, response) => {
          // Chromium's DOM dump waits for this response to finish. Keep it open
          // until the fixture has imported the real styles and taken its samples.
          pending = response;
          response.setHeader("Content-Type", "text/html; charset=utf-8");
          response.write(fixture);
        });
      } }],
    });
    await server.listen();
    const address = server.httpServer!.address();
    if (!address || typeof address === "string") throw new Error("Vite did not open a TCP port");
    origin = `http://127.0.0.1:${address.port}`;
    ordinary = await capture(["--window-size=390,844"]);
    accessible = await capture(["--force-high-contrast", "--force-prefers-reduced-motion"]);
  }, 150000);

  afterAll(async () => {
    await server?.close();
    if (cacheDirectory && existsSync(cacheDirectory)) {
      const root = process.platform === "win32" ? realpathSync(resolve("node_modules")) : realpathSync(tmpdir());
      const actual = realpathSync(cacheDirectory);
      if (dirname(actual) !== root || !basename(actual).startsWith("xuanyu-foundation-vite-")) {
        throw new Error("Refusing to remove an unexpected cache directory: " + actual);
      }
      rmSync(actual, { recursive: true, force: true });
    }
  });

  const opaqueColor = /^(?:rgb\(\d+, \d+, \d+\)|color\(srgb [\d.]+ [\d.]+ [\d.]+\))$/;
  const navigation = ["tabbarBefore"];

  it("keeps content and header chrome opaque while moving tabbar glass onto ::before", () => {
    // The mobile input form is a layout wrapper for sections.
    for (const state of [ordinary.ink, ordinary.paper]) {
      expect(state.shell.image).toBe("none");
      expect(state["mobile-bar"].blur).toBe("none");
      expect(state["mobile-bar"].background).toMatch(opaqueColor);
      expect(state.tabbar.blur).toBe("none");
      expect(state.tabbar.background).toBe("rgba(0, 0, 0, 0)");
      for (const id of navigation) expect(state[id].blur, id).toContain("blur(");
      for (const id of ["sidebar", "card", "today", "quick-card", "technique-card", "actionbar", "panel-frame",
        "select-popup", "combo-popup", "menu-popup", "popover-popup", "column-popup", "pd-dialog"]) {
        expect(state[id].blur, id).toBe("none");
        expect(state[id].background, id).toMatch(opaqueColor);
      }
      for (const id of ["card", "technique-card", "select-popup", "combo-popup", "menu-popup", "popover-popup"]) {
        expect(state[id].shadow, id).not.toBe("none");
      }
      expect(state["input-card"].background).toBe("rgba(0, 0, 0, 0)");
      expect(state["panel-frame"].background).toBe(state.card.background);
    }
    expect(ordinary.ink.card.background).not.toBe(ordinary.paper.card.background);
    expect(ordinary.ink["technique-card"].background).not.toBe(ordinary.paper["technique-card"].background);
    expect(ordinary.paper.card.background).not.toBe(ordinary.snow.card.background);
    expect(ordinary.snow.card.background).not.toBe(ordinary.runtime.card.background);
    for (const state of [ordinary.ink, ordinary.paper, ordinary.reducedTransparency]) {
      expect(state["relative-arrow"].fill).toBe(state["relative-popup"].background);
    }
  });

  it("preserves field and action states, hidden elements and chart content", () => {
    expect(ordinary.ink.primary.background).toBe(ordinary.inkAccent);
    expect(Number(ordinary.ink.disabled.opacity)).toBeLessThan(1);
    expect(ordinary.ink.disabled.background).toBe(ordinary.ink.secondary.background);
    expect(ordinary.ink.pressed.background).toBe(ordinary.ink.secondary.background);
    expect(ordinary.focused.border).not.toBe(ordinary.ink.input.border);
    expect(ordinary.focused.shadow).not.toBe("none");
    expect(ordinary.errorFocused.border).not.toBe(ordinary.focused.border);
    expect(ordinary.paper.input.background).toBe(ordinary.paperFieldFill);
    expect(ordinary.paperFocused.background).toBe(ordinary.paperFieldFill);
    expect(ordinary.ink.hidden.display).toBe("none");
    expect(ordinary.ink["aria-hidden"].blur).toBe("none");
    expect(ordinary.ink.svg.blur).toBe("none");
    expect(ordinary.ink.cell.background).toBe("rgb(55, 66, 77)");
    expect(ordinary.ink.cell.blur).toBe("none");
    // The workbench frame contains viewport-fixed legacy dialogs. A filter on
    // their ancestor would silently change their positioning reference.
    expect(ordinary.ink["panel-frame"].blur).toBe("none");
    expect(ordinary.ink["input-card"].blur).toBe("none");
    for (const id of ["dialog", "sheet"]) expect(ordinary.ink[id].blur, id).toBe("none");
    for (const id of ["fixed-dialog", "fixed-sheet"]) {
      expect(ordinary.ink[id].left, id).toBeCloseTo(23, 0);
      expect(ordinary.ink[id].top, id).toBeCloseTo(17, 0);
    }
    expect(ordinary.ink["accent-card"].blur).toBe("none");
    expect(ordinary.ink["muted-card"].blur).toBe("none");
  });

  it("remains opaque without backdrop support or when reduced transparency is requested", () => {
    expect(ordinary.reducedTransparency.shell.image).toBe("none");
    expect(ordinary.unsupported.shell.image).toBe("none");
    for (const state of [ordinary.reducedTransparency, ordinary.unsupported]) {
      for (const id of ["mobile-bar", ...navigation, "sidebar", "card", "technique-card", "dialog", "select-popup"]) {
        expect(state[id].blur, id).toBe("none");
        expect(state[id].background, id).toMatch(opaqueColor);
      }
    }
  });

  const channels = (color: string, underneath = "rgb(0, 0, 0)"): number[] => {
    const oklab = /^oklab\(([-.\d]+) ([-.\d]+) ([-.\d]+)(?: \/ ([\d.]+))?\)$/.exec(color);
    if (oklab) {
      const L = Number(oklab[1]), a = Number(oklab[2]), b = Number(oklab[3]);
      const alpha = oklab[4] === undefined ? 1 : Number(oklab[4]);
      const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
      const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
      const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
      const toSrgb = (c: number) => {
        const clamped = Math.max(0, Math.min(1, c));
        return (clamped <= 0.0031308 ? 12.92 * clamped : 1.055 * clamped ** (1 / 2.4) - 0.055) * 255;
      };
      const values = [
        toSrgb(+4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
        toSrgb(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
        toSrgb(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s),
      ];
      if (alpha === 1) return values;
      const base = channels(underneath);
      return values.map((value, index) => value * alpha + base[index] * (1 - alpha));
    }
    const srgb = /^color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)$/.exec(color);
    const rgb = /^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/.exec(color);
    const parts = srgb ?? rgb;
    if (!parts) throw new Error(`Unexpected color: ${color}`);
    const alpha = parts[4] === undefined ? 1 : Number(parts[4]);
    const values = parts.slice(1, 4).map((value) => Number(value) * (srgb ? 255 : 1));
    if (alpha === 1) return values;
    const base = channels(underneath);
    return values.map((value, index) => value * alpha + base[index] * (1 - alpha));
  };
  const luminance = (color: string, underneath?: string) => {
    const linear = channels(color, underneath).map((value) => {
      const n = value / 255;
      return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    });
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  };
  const ratio = (foreground: string, background: string, underneath?: string) => {
    const values = [luminance(foreground), luminance(background, underneath)].sort((a, b) => a - b);
    return (values[1] + 0.05) / (values[0] + 0.05);
  };

  it("gives the mobile dock a translucent rim with readable navigation in all palettes", () => {
    for (const state of [ordinary.ink, ordinary.paper, ordinary.snow]) {
      expect(state.tabbarBefore.blur).toContain("blur(");
      expect(state.tabbarBefore.blur).not.toBe(state["mobile-bar"].blur);
      expect(state.tabbarBefore.background).not.toMatch(opaqueColor);
      expect(state.tabbarBefore.shadow).toContain("inset");
      expect(state["tab-active"].background).not.toBe(state["tab-inactive"].background);
      for (const backdrop of ["rgb(0, 0, 0)", "rgb(255, 255, 255)"]) {
        const dock = `rgb(${channels(state.tabbarBefore.background, backdrop).join(", ")})`;
        expect(ratio(state["tab-inactive"].color, dock)).toBeGreaterThanOrEqual(4.5);
        expect(ratio(state["tab-active"].color, state["tab-active"].background, dock)).toBeGreaterThanOrEqual(4.5);
      }
    }
    expect(ordinary.tabFocused.outline).not.toBe("0px");
    for (const state of [ordinary.reducedTransparency, accessible.ink, ordinary.unsupported]) {
      expect(state.tabbarBefore.blur).toBe("none");
      expect(state.tabbarBefore.background).toMatch(opaqueColor);
      expect(state["tab-active"].background).not.toBe(state["tab-inactive"].background);
    }
    expect(ordinary.reducedTransparency.tabbarBefore.shadow).toBe("none");
  });

  it("keeps picker text and editable values legible in every app theme", () => {
    for (const state of [ordinary.ink, ordinary.paper, ordinary.snow]) {
      for (const id of ["picker-title", "picker-cancel", "picker-tip", "picker-summary", "picker-coordinate"]) {
        expect(ratio(state[id].color, state["picker-sheet"].background), id).toBeGreaterThanOrEqual(4.5);
      }
      expect(ratio(state["picker-label"].color, state["picker-custom"].background)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(state["picker-field"].color, state["picker-field"].background)).toBeGreaterThanOrEqual(4.5);
      expect(ratio(state["picker-zone"].color, state["picker-zone"].background, state["picker-custom"].background)).toBeGreaterThanOrEqual(4.5);
    }
    expect(ratio(ordinary.pickerFocused.color, ordinary.pickerFocused.background)).toBeGreaterThanOrEqual(4.5);
  });

  it("respects forced colors and reduced motion", () => {
    expect(accessible.forced).toBe(true);
    expect(accessible.reducedMotion).toBe(true);
    expect(accessible.ink.card.blur).toBe("none");
    expect(accessible.paper.shell.image).toBe("none");
    expect(accessible.focused.outline).not.toBe("0px");
    expect(accessible.errorFocused.outline).not.toBe("0px");
    expect(parseFloat(accessible.motionCheck.transition)).toBeLessThan(0.01);
    expect(accessible.ink.hidden.display).toBe("none");
  });

  it("keeps legacy cards, AI cards and popovers readable under accessibility preferences", () => {
    for (const state of [ordinary.ink, ordinary.reducedTransparency, accessible.ink]) {
      for (const id of ["legacy-card", "ai-card", "legacy-overlay", "popover-popup"]) {
        expect(state[id].blur, id).toBe("none");
      }
      for (const id of ["legacy-card", "ai-card", "popover-popup"]) {
        expect(state[id].background, id).toMatch(opaqueColor);
      }
    }
    for (const state of [ordinary.reducedTransparency, accessible.ink]) {
      expect(state["ai-card"].shadow).toBe("none");
      expect(state["popover-popup"].shadow).toBe("none");
    }
  });

  it("keeps planetarium overlays readable when transparency is reduced, even with legacy liquid glass enabled", () => {
    expect(ordinary.ink["planetarium-side"].blur).toContain("blur(");
    for (const state of [ordinary.reducedTransparency, accessible.ink, ordinary.unsupported]) {
      for (const id of ["planetarium-side", "planetarium-attribute-side", "planetarium-time", "planetarium-readout", "planetarium-status", "planetarium-fullscreen", "planetarium-view", "planetarium-other-view"]) {
        expect(state[id].blur, id).toBe("none");
        expect(state[id].background, id).toMatch(opaqueColor);
      }
    }
    for (const state of [ordinary.reducedTransparency, ordinary.unsupported]) {
      expect(state["planetarium-view"].border).not.toBe(state["planetarium-other-view"].border);
    }
  });

  it("uses one glass material for canvas overlays and keeps their text legible in all palettes", () => {
    const overlays = ["planetarium-readout", "space-toolbar", "space-hint"];
    for (const state of [ordinary.ink, ordinary.paper, ordinary.snow]) {
      for (const id of overlays) {
        expect(state[id].blur, id).toContain("blur(");
        expect(state[id].blur, id).toBe(state["space-toolbar"].blur);
        expect(state[id].shadow, id).not.toBe("none");
        expect(state[id].background, id).not.toMatch(opaqueColor);
      }
      expect(state["space-hint"].background).not.toBe(state["space-toolbar"].background);
      expect(state["space-unselected"].background).toBe("rgba(0, 0, 0, 0)");
      expect(state["space-selected"].border).not.toBe(state["space-unselected"].border);
      for (const backdrop of ["rgb(0, 0, 0)", "rgb(255, 255, 255)"]) {
        for (const [text, surface] of [
          ["planetarium-readout", "planetarium-readout"], ["planetarium-number", "planetarium-readout"],
          ["space-unselected", "space-toolbar"], ["space-hint-title", "space-hint"], ["space-hint-label", "space-hint"],
        ]) {
          expect(ratio(state[text].color, state[surface].background, backdrop), text).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
    for (const state of [ordinary.reducedTransparency, accessible.ink, ordinary.unsupported]) {
      for (const id of overlays) {
        expect(state[id].blur, id).toBe("none");
        expect(state[id].background, id).toMatch(opaqueColor);
      }
    }
  });

  it("renders Apple Liquid Glass modifiers with oklab translucency and opaque accessibility fallbacks", () => {
    const surfaces = ["liquid-rail", "liquid-floating", "liquid-pill"];
    for (const state of [ordinary.ink, ordinary.paper, ordinary.snow]) {
      for (const id of surfaces) {
        expect(state[id].blur, id).toContain("blur(");
        expect(state[id].blur, id).toContain("saturate(");
        expect(state[id].background, id).not.toMatch(opaqueColor);
        expect(state[id].shadow, id).toContain("inset");
      }
    }
    for (const state of [ordinary.reducedTransparency, accessible.ink, ordinary.unsupported]) {
      for (const id of surfaces) {
        expect(state[id].blur, id).toBe("none");
        expect(state[id].background, id).toMatch(opaqueColor);
      }
    }
  });
});
