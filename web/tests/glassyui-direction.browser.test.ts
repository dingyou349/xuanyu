import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const cache = join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const shells = existsSync(cache) ? readdirSync(cache).filter(n => n.startsWith("chromium_headless_shell-"))
  .sort().reverse().map(n => join(cache, n, "chrome-headless-shell-win64", "chrome-headless-shell.exe")) : [];
const browser = [process.env.CHROME_HEADLESS_SHELL, ...shells, "/usr/bin/chromium-headless-shell"].find((p): p is string => !!p && existsSync(p));
const run = promisify(execFile);
let server: ViteDevServer, origin = "", cacheDirectory = "";
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;

function contrast(color: string, background: string): number {
  const luminance = (value: string) => {
    const parts = value.match(/[\d.]+/g)?.map(Number) ?? [];
    if (parts.length < 3 || (parts.length > 3 && parts[3] === 0)) return null;
    const linear = parts.slice(0, 3).map(channel => {
      const n = channel / 255;
      return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
    });
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  };
  const a = luminance(color), b = luminance(background);
  return a === null || b === null ? 0 : (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function actionContrast(action: {color: string; background: string; image: string}): number {
  const stops = action.image.match(/rgba?\([^)]*\)/g) ?? [];
  if (stops.length) return Math.min(...stops.map(stop => contrast(action.color, stop)));
  return contrast(action.color, action.background);
}

async function capture(flags: string[]) {
  const { stdout } = await run(browser!, ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run", "--dump-dom", ...flags, `${origin}/__direction_glass`], {timeout:90000, maxBuffer:12_000_000});
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("Direction fixture did not finish: " + stdout.slice(-1000));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

describe.skipIf(!browser)("Direction floating surfaces in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-direction-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-direction-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"direction-fixture", configureServer(vite) { let pending: ServerResponse | undefined;
        vite.middlewares.use("/__direction_done", (_req, res) => {pending?.end(); pending = undefined; res.end("ok");});
        vite.middlewares.use("/__direction_glass", (_req, res) => {pending = res; res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__direction_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-direction-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen(); await server.environments.client.transformRequest("/tests/fixtures/glassyui-direction-browser.jsx"); await server.environments.client.waitForRequestsIdle();
    const addr = server.httpServer!.address(); if (!addr || typeof addr === "string") throw new Error("Vite did not open a TCP port"); origin = `http://127.0.0.1:${addr.port}`;
    desktop = await capture(["--window-size=1000,800"]); mobile = await capture(["--window-size=390,844"]); forced = await capture(["--window-size=390,844", "--force-high-contrast"]);
    if (process.env.HOROSA_DIRECTION_MOBILE_QA_DIR) {
      const dir = realpathSync(process.env.HOROSA_DIRECTION_MOBILE_QA_DIR);
      for (const [name, visual, theme] of [["direction-drawer-paper-20261105.png", "drawer", "paper"], ["direction-extension-ink-20261105.png", "extension", "ink"]]) {
        const target = join(dir, name);
        if (existsSync(target)) throw new Error("Screenshot already exists: " + target);
        await run(browser!, ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run", "--window-size=390,844", `--screenshot=${target}`, `${origin}/__direction_glass?visual=${visual}&theme=${theme}`], {timeout:90000});
      }
    }
  }, 240000);
  afterAll(async () => {
    await server?.close(); if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules"))), actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-direction-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  });

  it("keeps anchored arrows, controls and an opaque mobile drawer in both themes", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const panel of [theme.extension, theme.column, theme.drawer]) {
        expect.soft(panel.engine).toBeNull(); expect.soft(panel.opaque, JSON.stringify(panel)).toBe(true);
        expect.soft(panel.ownBackdrop).toBe("none"); expect.soft(panel.afterBackdrop).toBe("none"); expect.soft(panel.closed).toBe(true);
        expect.soft(panel.left).toBeGreaterThanOrEqual(-1); expect.soft(panel.right).toBeLessThanOrEqual(sample.width + 1);
        expect.soft(panel.top).toBeGreaterThanOrEqual(-1); expect.soft(panel.bottom).toBeLessThanOrEqual(sample.height + 1);
      }
      expect.soft(theme.extension.checked).toBe(true); expect.soft(theme.column.toggled).toBe(true);
      expect.soft(theme.extension.focus).toBe(true); expect.soft(theme.column.focus).toBe(true); expect.soft(theme.drawer.scroll).toBe("auto");
      expect.soft(theme.drawer.focusInside).toBe(true); expect.soft(theme.drawer.locked).toBe(true); expect.soft(theme.drawer.namedControls).toBe(true);
      expect.soft(theme.drawer.focusRestored).toBe(true); expect.soft(theme.drawer.unlocked).toBe(true); expect.soft(theme.drawer.backdropClosed).toBe(true);
      expect.soft(actionContrast(theme.drawer.action), JSON.stringify(theme.drawer.action)).toBeGreaterThanOrEqual(4.5);
      if (sample.width < 768) {
        expect.soft(actionContrast(theme.extension.action), JSON.stringify(theme.extension.action)).toBeGreaterThanOrEqual(4.5);
        expect.soft(theme.drawer.extensionFocus).toBe(true); expect.soft(theme.drawer.extensionClosed).toBe(true); expect.soft(theme.drawer.extensionReturn).toBe(true);
        expect.soft(theme.drawer.columnFocus).toBe(true); expect.soft(theme.drawer.columnClosed).toBe(true); expect.soft(theme.drawer.columnReturn).toBe(true);
      }
      if (sample.width >= 768) {
        expect.soft(theme.extension.beforeWidth).toBe("10px"); expect.soft(theme.column.beforeWidth).toBe("10px");
        expect.soft(theme.extension.beforeTransform).not.toBe("none"); expect.soft(theme.column.beforeTransform).not.toBe("none");
      }
      for (const panel of [theme.filter, theme.date]) {
        expect.soft(panel.engine).toBeNull(); expect.soft(panel.opaque, JSON.stringify(panel)).toBe(true);
        expect.soft(panel.ownBackdrop).toBe("none"); expect.soft(panel.beforeBackdrop).toBe("none"); expect.soft(panel.closed).toBe(true);
        expect.soft(panel.left).toBeGreaterThanOrEqual(-1); expect.soft(panel.right).toBeLessThanOrEqual(sample.width + 1);
        expect.soft(panel.top).toBeGreaterThanOrEqual(-1); expect.soft(panel.bottom).toBeLessThanOrEqual(sample.height + 1);
      }
      expect.soft(theme.filter.focus).toBe(true); expect.soft(theme.filter.committed).toBe("Sun");
      expect.soft(theme.date.focus).toBe(true); expect.soft(theme.date.committed).toBe("2035");
      expect.soft(sample.remaining).toBe(0);
    }
    for (const sample of [desktop, mobile]) for (const name of ["extension", "column", "drawer", "filter", "date"]) {
      expect.soft(sample.ink[name].host, name).not.toBe(sample.paper[name].host);
    }
  });
  it("uses opaque surfaces and releases filters in forced colors", () => {
    expect.soft(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) for (const panel of [theme.extension, theme.column, theme.drawer, theme.filter, theme.date]) {
      expect.soft(panel.engine).toBeNull(); expect.soft(panel.opaque, JSON.stringify(panel)).toBe(true); expect.soft(panel.ownBackdrop).toBe("none");
    }
    expect.soft(forced.remaining).toBe(0);
  });
});
