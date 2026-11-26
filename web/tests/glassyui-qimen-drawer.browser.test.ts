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
  const { stdout } = await run(browser!, ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run", "--dump-dom", ...flags, `${origin}/__qimen-drawer_glass`], {timeout:90000, maxBuffer:12_000_000});
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("Qi Men drawer fixture did not finish: " + stdout.slice(-1000));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

describe.skipIf(!browser)("Qi Men drawer dialogs in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-qimen-drawer-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-qimen-drawer-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"qimen-drawer-fixture", configureServer(vite) { let pending: ServerResponse | undefined;
        vite.middlewares.use("/__qimen-drawer_done", (_req, res) => {pending?.end(); pending = undefined; res.end("ok");});
        vite.middlewares.use("/__qimen-drawer_glass", (_req, res) => {pending = res; res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__qimen-drawer_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-qimen-drawer-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen(); await server.environments.client.transformRequest("/tests/fixtures/glassyui-qimen-drawer-browser.jsx"); await server.environments.client.waitForRequestsIdle();
    const addr = server.httpServer!.address(); if (!addr || typeof addr === "string") throw new Error("Vite did not open a TCP port"); origin = `http://127.0.0.1:${addr.port}`;
    desktop = await capture(["--window-size=1000,800"]); mobile = await capture(["--window-size=390,844"]); forced = await capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await server?.close(); if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules"))), actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-qimen-drawer-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  });

  it("themes the drawer and keeps its select and nested dialog above it", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const panel of [theme.drawer, theme.nested]) {
        expect(panel.role).toBe("dialog"); expect(panel.name).toBeTruthy(); expect(panel.engine).toBeNull(); expect(panel.opaque).toBe(true);
        expect(panel.ownBackdrop).toBe("none"); expect(panel.pseudoBackdrop).toBe("none"); expect(panel.text).toBe(panel.textToken);
        expect(panel.focus).toBe(true); expect(panel.locked).toBe(true); expect(panel.scroll).toBe("auto"); expect(panel.horizontalOverflow).toBe(false);
        expect(panel.left).toBeGreaterThanOrEqual(-1); expect(panel.right).toBeLessThanOrEqual(sample.width+1);
        expect(panel.top).toBeGreaterThanOrEqual(-1); expect(panel.bottom).toBeLessThanOrEqual(sample.height+1);
        expect(panel.closed).toBe(true); expect(panel.focusRestored).toBe(true);
      }
      expect(theme.drawer.innerBackground).toBe("rgba(0, 0, 0, 0)"); expect(theme.drawer.selectOnTop).toBe(true);
      expect(theme.drawer.selectAccessible).toBe(true); expect(theme.drawer.selectClosed).toBe(true); expect(theme.drawer.unlocked).toBe(true); expect(theme.drawer.recalculated).toBe(0);
      expect(theme.nested.onTop).toBe(true); expect(theme.nested.accessible).toBe(true); expect(theme.nested.parentOpen).toBe(true); expect(theme.nested.parentLocked).toBe(true);
    }
    expect(desktop.ink.drawer.text).not.toBe(desktop.paper.drawer.text);
    for (const theme of [mobile.ink, mobile.paper]) {
      expect(theme.drawer.dockHidden).toBe(true);
      expect(theme.drawer.dockRestored).toBe(true);
    }
    for (const sample of [desktop, mobile]) expect(sample.remaining).toBe(0);
  });
  it("falls back to opaque surfaces in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) for (const panel of [theme.drawer, theme.nested]) {
      expect(panel.role).toBe("dialog"); expect(panel.name).toBeTruthy(); expect(panel.engine).toBeNull(); expect(panel.opaque).toBe(true);
      expect(panel.ownBackdrop).toBe("none"); expect(panel.pseudoBackdrop).toBe("none"); expect(panel.closed).toBe(true);
    }
    expect(forced.remaining).toBe(0);
  });
});
