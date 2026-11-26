import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

// Mount the actual XQ components in Chromium so the tests observe the DOM
// produced by Base UI, including its hidden form controls and dialog portals.
const cache = join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const shells = existsSync(cache)
  ? readdirSync(cache).filter((name) => name.startsWith("chromium_headless_shell-")).sort().reverse()
      .map((name) => join(cache, name, "chrome-headless-shell-win64", "chrome-headless-shell.exe"))
  : [];
const browser = [process.env.CHROME_HEADLESS_SHELL, ...shells, "/usr/bin/chromium-headless-shell"]
  .find((path): path is string => !!path && existsSync(path));
const run = promisify(execFile);
let server: ViteDevServer;
let origin = "";
let cacheDirectory = "";
let desktop: Record<string, any>;
let mobile: Record<string, any>;
let highContrast: Record<string, any>;

async function capture(flags: string[]) {
  const { stdout } = await run(browser!, ["--headless", "--disable-gpu", "--disable-background-networking", "--dump-dom", ...flags, `${origin}/__xq_glass`], { timeout: 90000, maxBuffer: 2_000_000 });
  const data = stdout.match(/<output id="result"[^>]*>([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("XQ browser fixture did not finish: " + stdout.slice(-1500));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error("Browser fixture error: " + parsed.error);
  return parsed;
}

describe.skipIf(!browser)("glass foundation with real XQ controls", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".xq-foundation-vite-"));
    server = await createServer({
      cacheDir: cacheDirectory, configFile: "vite.config.ts", logLevel: "error", clearScreen: false,
      optimizeDeps: { entries: ["tests/fixtures/glass-global-foundation-xq-browser.jsx"], include: ["use-sync-external-store/shim", "lunar-javascript"] },
      server: { host: "127.0.0.1", port: 0, strictPort: false, hmr: false, watch: null },
      plugins: [{ name: "xq-glass-browser-fixture",
        configureServer(vite) {
          let pending: ServerResponse | undefined;
          vite.middlewares.use("/__xq_glass_done", (_req, res) => { pending?.end(); pending = undefined; res.end("ok"); });
          vite.middlewares.use("/__xq_glass", (_req, res) => {
            pending = res;
            res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.write(`<!doctype html><html><head><style>*,*::before,*::after { transition:none!important; animation:none!important }</style></head><body><div id="fixture"></div><output id="result"></output>
              <script>const out=document.getElementById("result");
                addEventListener("error", e => out.textContent=JSON.stringify({error:e.message}));
                addEventListener("unhandledrejection", e => out.textContent=JSON.stringify({error:String(e.reason)}));
                let sent=false; new MutationObserver(()=>{if(!sent && out.textContent){sent=true;fetch("/__xq_glass_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
              <script>import("/tests/fixtures/glass-global-foundation-xq-browser.jsx").catch(e=>document.getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);
          });
        },
      }],
    });
    await server.listen();
    await server.environments.client.transformRequest("/tests/fixtures/glass-global-foundation-xq-browser.jsx");
    await server.environments.client.waitForRequestsIdle();
    const address = server.httpServer!.address();
    if (!address || typeof address === "string") throw new Error("Vite did not open a TCP port");
    origin = `http://127.0.0.1:${address.port}`;
    desktop = await capture(["--window-size=1440,900"]);
    mobile = await capture(["--window-size=390,844"]);
    highContrast = await capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await server?.close();
    if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules")));
    const actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".xq-foundation-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  }, 30000);

  it("keeps real inputs, textarea and chips themed without content blur", () => {
    for (const sample of [desktop, mobile]) {
      for (const theme of [sample.ink, sample.paper]) {
        expect(theme.wrapper.shadow).not.toBe("none");
        expect(theme.numberWrapper.shadow).not.toBe("none");
        expect(theme.textarea.blur).toBe("none");
        expect(theme.chip.blur).toBe("none");
        expect(theme.pill.blur).toBe("none");
        expect(theme.input.blur).toBe("none");
        expect(theme.input.bg).toBe("rgba(0, 0, 0, 0)");
      }
      expect(sample.ink.wrapper.bg).not.toBe(sample.paper.wrapper.bg);
      expect(sample.paperFocused.input.bg).toBe("rgba(0, 0, 0, 0)");
      expect(sample.focused.wrapper.border).not.toBe(sample.ink.wrapper.border);
    }
  });

  it("uses one thin ink edge across outlined actions and editable controls", () => {
    for (const { ink, paper, focused } of [desktop, mobile]) {
      const edge = ink.outlineButton.border;
      for (const control of [ink.outlineButton, ink.secondaryButton, ink.surfaceButton, ink.wrapper,
        ink.numberWrapper, ink.textarea, ink.select, ink.nativeSelect]) {
        expect(control.border).toBe(edge);
        expect(control.borderWidth).toBe("1px");
      }
      expect(edge).not.toBe(paper.outlineButton.border);
      expect(ink.ghostButton.border).toBe("rgba(0, 0, 0, 0)");
      for (const control of [ink.danger, ink.disabledWrapper, ink.invalidWrapper, ink.pressedButton, focused.wrapper]) {
        expect(control.border).not.toBe(edge);
      }
    }
  });

  it("keeps selection, disabled, invalid, danger and native hidden controls distinct", () => {
    const s = desktop.ink;
    expect(s.selectedChip.pressed).toBe("true");
    expect(s.selectedChip.blur).toBe("none");
    expect(s.checkedPill.checked).toBe("true");
    expect(s.checkedPill.blur).toBe("none");
    expect(s.segmentSelected.checked).toBe("true");
    expect(Number(s.segmentDisabled.opacity)).toBeLessThan(1);
    expect(Number(s.disabledWrapper.opacity)).toBeLessThan(1);
    expect(s.invalidWrapper.image).toBe("none");
    expect(s.danger.blur).toBe("none");
    expect(s.hidden.clipPath).toBe("inset(50%)");
    expect(s.hidden.tabIndex).toBe(-1);
    expect(s.hidden.ariaHidden).toBe("true");
    expect(s.hidden.blur).toBe("none");
    expect(s.svg.blur).toBe("none");
    expect(s.cell.bg).toBe("rgb(55, 66, 77)");
    expect(s.cell.blur).toBe("none");
    expect(s.toast.role).toBe("alert");
    expect(s.toast.blur).toBe("none");
  });

  it("shares reading card, heading, table and status treatments across layouts and themes", () => {
    for (const key of ["inkSurfaces", "paperSurfaces", "snowSurfaces"]) {
      for (const viewport of [desktop, mobile]) {
        const { inspector, chart } = viewport[key];
        expect(inspector.shared).toEqual(inspector.legacy);
        expect(inspector.shared.card).toBe(chart);
        expect(inspector.shared.heading).not.toBe(inspector.shared.card);
        expect(inspector.shared.shadow).toBe("none");
        expect(inspector.headerCell).toBe(inspector.shared.heading);
        expect(inspector.formatted).toBe("tabular-nums");
        expect(inspector.rule).toBe("1px");
        expect(inspector.warning).toBe(inspector.warningProbe);
      }
      expect(desktop[key].inspector).toEqual(mobile[key].inspector);
    }
  });

  it("can select and reveal a clipped reading tab through the shared menu", () => {
    for (const viewport of [desktop, mobile]) {
      expect(viewport.overflowTabs).toEqual({ opened: true, selected: "择日判据", scrolledIntoView: true });
    }
  });

  it("styles the actual desktop and mobile drawer surfaces without altering dialog semantics", () => {
    for (const sample of [desktop, mobile]) {
      expect(sample.drawer.role).toBe("dialog");
      expect(sample.drawer.label).toBe("命盘设置抽屉");
      expect(sample.drawer.blur).toBe("none");
      expect(sample.drawer.rect.left).toBeGreaterThanOrEqual(0);
    }
    expect(mobile.drawer.rect.right).toBeLessThanOrEqual(390);
  });

  it("uses the current theme's panel tone for both workbench sides and both phone sheets", () => {
    for (const key of ["inkSurfaces", "paperSurfaces"]) {
      for (const sample of [desktop[key], mobile[key]]) {
        expect(sample.settings.bg).toBe(sample.panel);
        expect(sample.details.bg).toBe(sample.panel);
        expect(sample.settings.image).toBe("none");
        expect(sample.details.image).toBe("none");
        expect(sample.stage).toBe(sample.chart);
        expect(sample.stage).not.toBe(sample.panel);
      }
      for (const panel of [mobile[key].settings, mobile[key].details]) {
        expect(panel.role).toBe("dialog");
        expect(["rgba(0, 0, 0, 0)", mobile[key].panel]).toContain(panel.content.bg);
      }
    }
  });

  it("uses the workbench tone behind shared side sections and both astrology settings drawers", () => {
    for (const sample of [desktop, mobile]) {
      for (const theme of ["ink", "paper"]) {
        const { panel, settings, details } = sample[`${theme}Surfaces`];
        const surface = { bg: panel, image: "none" };
        for (const pane of [settings, details]) {
          expect(pane.groups).toEqual([surface, surface, surface]);
        }
        for (const drawer of Object.values(sample[`${theme}AstroDrawers`]) as { bg: string; image: string; group: unknown }[]) {
          expect(drawer).toMatchObject(surface);
          expect(drawer.group).toEqual(surface);
        }
      }
    }
  });

  it("uses solid controls under reduced transparency and forced colors", () => {
    expect(highContrast.force).toBe(true);
    for (const s of [desktop.reduced, mobile.reduced, highContrast.ink, highContrast.paper]) {
      expect(s.wrapper.blur).toBe("none");
      expect(s.textarea.blur).toBe("none");
      expect(s.chip.blur).toBe("none");
      expect(s.toast.blur).toBe("none");
      expect(s.hidden.clipPath).toBe("inset(50%)");
      expect(s.cell.blur).toBe("none");
    }
    expect(highContrast.drawer.blur).toBe("none");
  });
});
