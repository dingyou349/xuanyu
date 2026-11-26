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
let desktop: Record<string, any>, mobile: Record<string, any>, small: Record<string, any>, forced: Record<string, any>;
const common = ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run"];

async function capture(flags: string[]) {
  const { stdout } = await run(browser!, [...common, "--dump-dom", ...flags, `${origin}/__meaning_glass`], {timeout:90000, maxBuffer:12_000_000});
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("Meaning fixture did not finish: " + stdout.slice(-1000));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}
async function screenshot(dir: string, name: string, theme: string, size: string) {
  const target=join(dir,name); if (existsSync(target)) throw new Error("Screenshot already exists: " + target);
  await run(browser!, [...common, `--window-size=${size}`, `--screenshot=${target}`, `${origin}/__meaning_glass?visual=${theme}`], {timeout:90000});
}

describe.skipIf(!browser)("Meaning tooltips in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-meaning-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-meaning-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"meaning-fixture", configureServer(vite) { let pending: ServerResponse | undefined;
        vite.middlewares.use("/__meaning_done", (_req, res) => {pending?.end(); pending = undefined; res.end("ok");});
        vite.middlewares.use("/__meaning_glass", (_req, res) => {pending = res; res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__meaning_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-meaning-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen(); await server.environments.client.transformRequest("/tests/fixtures/glassyui-meaning-browser.jsx"); await server.environments.client.waitForRequestsIdle();
    const addr = server.httpServer!.address(); if (!addr || typeof addr === "string") throw new Error("Vite did not open a TCP port"); origin = `http://127.0.0.1:${addr.port}`;
    desktop = await capture(["--window-size=1000,800"]); mobile = await capture(["--window-size=390,844"]); small = await capture(["--window-size=390,568"]); forced = await capture(["--window-size=390,844", "--force-high-contrast"]);
    if (process.env.HOROSA_MEANING_QA_DIR) {
      const dir=realpathSync(process.env.HOROSA_MEANING_QA_DIR);
      await screenshot(dir,"meaning-astro-desktop-paper-final-20261105.png","astro","1000,800");
      await screenshot(dir,"meaning-ziwei-mobile-ink-final-20261105.png","ziwei","390,844");
    }
  }, 300000);
  afterAll(async () => {
    await server?.close(); if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules"))), actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-meaning-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  });
  it("keeps both kinds readable and within the viewport in both themes", () => {
    for (const sample of [desktop,mobile,small]) for (const panel of [sample.ink,sample.paper]) {
      for (const tip of [panel.astro,panel.ziwei]) {
        expect(tip.engine).toBeNull(); expect(tip.opaque, JSON.stringify(tip)).toBe(true);
        expect(tip.ownBackdrop).toBe("none"); expect(tip.lens).toBe("none"); expect(tip.text).toBe(tip.textToken);
        expect(tip.left).toBeGreaterThanOrEqual(-1); expect(tip.right).toBeLessThanOrEqual(sample.width+1);
        expect(tip.top).toBeGreaterThanOrEqual(-1); expect(tip.bottom).toBeLessThanOrEqual(sample.height+1);
        expect(tip.content).toBe(true); expect(tip.closed).toBe(true);
      }
      expect(panel.astro.scroll).toBe("auto"); expect(panel.astro.scrollable).toBe(true); expect(panel.astro.scrollMoved).toBe(true);
      expect(panel.ziwei.desc).toBe(panel.ziwei.secondaryToken);
      expect(panel.ziwei.movedLeft).toBeCloseTo(26, 0);
      expect(panel.ziwei.movedTop).toBeGreaterThanOrEqual(14); expect(panel.ziwei.movedTop).toBeLessThanOrEqual(26);
      expect(panel.ziwei.categoryContrast).toBeGreaterThanOrEqual(4.5);
      expect(panel.ziwei.badgeContrasts).toHaveLength(4);
      for(const contrast of panel.ziwei.badgeContrasts) expect(contrast).toBeGreaterThanOrEqual(4.5);
      for (const tip of [panel.readouts.planet, panel.readouts.lens]) {
        expect(tip.engine).toBeNull(); expect(tip.opaque, JSON.stringify(tip)).toBe(true);
        expect(tip.ownBackdrop).toBe("none"); expect(tip.lens).toBe("none"); expect(tip.text).toBe(tip.textToken);
        expect(tip.left).toBeGreaterThanOrEqual(-1); expect(tip.right).toBeLessThanOrEqual(sample.width+1);
        expect(tip.top).toBeGreaterThanOrEqual(-1); expect(tip.bottom).toBeLessThanOrEqual(sample.height+1);
        expect(tip.content).toBe(true);
      }
      expect(panel.readouts.closed).toBe(true);
    }
    expect(small.ink.ziwei.scroll).toBe("auto"); expect(small.ink.ziwei.scrollable).toBe(true); expect(small.ink.ziwei.scrollMoved).toBe(true);
    expect(mobile.ink.astro.closeSize).toBeGreaterThanOrEqual(44);
    expect(desktop.ink.astro.closeShadow).toBe("none");
    expect(desktop.ink.astro.text).not.toBe(desktop.paper.astro.text);
    for (const name of ["astro", "ziwei"]) expect(desktop.ink[name].host).not.toBe(desktop.paper[name].host);
    for (const name of ["planet", "lens"]) expect(desktop.ink.readouts[name].host).not.toBe(desktop.paper.readouts[name].host);
    expect(desktop.remaining).toBe(0); expect(mobile.remaining).toBe(0); expect(small.remaining).toBe(0);
  });
  it("uses an opaque, operable fallback in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const panel of [forced.ink,forced.paper]) for(const tip of [panel.astro,panel.ziwei]) {
      expect(tip.engine).toBeNull(); expect(tip.opaque, JSON.stringify(tip)).toBe(true); expect(tip.ownBackdrop).toBe("none"); expect(tip.closed).toBe(true);
    }
    for (const panel of [forced.ink,forced.paper]) for (const tip of [panel.readouts.planet,panel.readouts.lens]) {
      expect(tip.engine).toBeNull(); expect(tip.opaque, JSON.stringify(tip)).toBe(true); expect(tip.ownBackdrop).toBe("none");
    }
    for (const { center } of forced.ziweiPalettes) expect(center.alpha).toBe(1);
    expect(forced.remaining).toBe(0);
  });
  it("keeps ZiWei stars and transformation badges readable in ink and paper", () => {
    for (const viewport of [desktop, mobile]) for (const palette of viewport.ziweiPalettes) {
      expect(palette.minStarContrast).toBeGreaterThanOrEqual(4.5);
      expect(palette.badgeContrasts).toHaveLength(4);
      for (const contrast of palette.badgeContrasts) expect(contrast).toBeGreaterThanOrEqual(4.5);
      expect(palette.lineMatchesBadge).toBe(true);
    }
  });
  it("shares the same palace layout across themes and shows flight lines through the center card", () => {
    for (const viewport of [desktop, mobile]) for (const { layout, center } of viewport.ziweiPalettes) {
      expect(layout).toEqual(viewport.ziweiPalettes[0].layout);
      expect(layout.footerDisplay).toBe("grid");
      expect(layout.markersAboveStars).toBe(true);
      expect(layout.foilVisibility).toBe("hidden");
      expect(center.alpha).toBeGreaterThan(0);
      expect(center.alpha).toBeLessThan(1);
      expect(center.raised).toBe(true);
      expect(center.backdrop).toBe("none");
      expect(center.innerFill).toBe(0);
      expect(center.minFlightContrast).toBeGreaterThanOrEqual(3);
      expect(center.textContrast).toBeGreaterThanOrEqual(4.5);
    }
  });
});
