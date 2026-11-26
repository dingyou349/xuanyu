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

async function capture(flags: string[]) {
  const { stdout } = await run(browser!, ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run", "--dump-dom", ...flags, `${origin}/__vedic_glass`], {timeout:90000, maxBuffer:12_000_000});
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("Vedic fixture did not finish: " + stdout.slice(-1000));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

describe.skipIf(!browser)("Vedic dialogs in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-vedic-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-vedic-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"vedic-fixture", configureServer(vite) { let pending: ServerResponse | undefined;
        vite.middlewares.use("/__vedic_done", (_req, res) => {pending?.end(); pending = undefined; res.end("ok");});
        vite.middlewares.use("/__vedic_glass", (_req, res) => {pending = res; res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__vedic_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-vedic-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen(); await server.environments.client.transformRequest("/tests/fixtures/glassyui-vedic-browser.jsx"); await server.environments.client.waitForRequestsIdle();
    const addr = server.httpServer!.address(); if (!addr || typeof addr === "string") throw new Error("Vite did not open a TCP port"); origin = `http://127.0.0.1:${addr.port}`;
    desktop = await capture(["--window-size=1000,800"]); mobile = await capture(["--window-size=390,844"]); forced = await capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await server?.close(); if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules"))), actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-vedic-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  });

  it("themes the current Vedic settings and location dialogs and keeps actions working", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      expect.soft(theme.quickBarHidden).toBe(true);
      expect.soft(theme.switched).toBe(true);
      const panels = sample === mobile ? [theme.settings, theme.geo] : [theme.geo];
      for (const panel of panels) {
        expect.soft(panel.engine).toBeNull(); expect.soft(panel.opaque, JSON.stringify(panel)).toBe(true);
        expect.soft(panel.ownBackdrop).toBe("none"); expect.soft(panel.lens).toBe("none"); expect.soft(panel.text).toBe(panel.textToken); expect.soft(panel.title).toBe(panel.textToken);
        expect.soft(panel.focus).toBe(true); expect.soft(panel.locked).toBe(true); expect.soft(panel.scroll).toBe("auto"); expect.soft(panel.horizontalOverflow).toBe(false);
        expect.soft(panel.left).toBeGreaterThanOrEqual(-1); expect.soft(panel.right).toBeLessThanOrEqual(sample.width+1);
        expect.soft(panel.top).toBeGreaterThanOrEqual(-1); expect.soft(panel.bottom).toBeLessThanOrEqual(sample.height+1);
        expect.soft(panel.closed).toBe(true); expect.soft(panel.focusRestored).toBe(true);
      }
      expect.soft(theme.geo.labelCount).toBe(3); expect.soft(theme.geo.manualApplied).toBe(true); expect.soft(theme.geo.staged).toBe(true);
      expect.soft(theme.geo.saved).toEqual({cityName:"北京", longitude:116.4074, latitude:39.9042, zone:"+08:00"}); expect.soft(theme.geo.unlocked).toBe(true);
    }
    expect.soft(desktop.ink.geo.text).not.toBe(desktop.paper.geo.text);
    expect.soft(desktop.ink.geo.host).not.toBe(desktop.paper.geo.host);
    expect.soft(mobile.ink.settings.host).not.toBe(mobile.paper.settings.host);
    for (const sample of [desktop, mobile]) expect.soft(sample.remaining).toBe(0);
  });
  it("uses opaque surfaces and releases filters in forced colors", () => {
    expect.soft(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) for (const panel of [theme.settings, theme.geo]) {
      expect.soft(panel.engine).toBeNull(); expect.soft(panel.opaque, JSON.stringify(panel)).toBe(true); expect.soft(panel.ownBackdrop).toBe("none"); expect.soft(panel.closed).toBe(true);
    }
    expect.soft(forced.remaining).toBe(0);
  });
});
