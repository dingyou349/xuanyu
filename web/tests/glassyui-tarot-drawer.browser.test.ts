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
const common = ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run"];

async function capture(flags: string[]) {
  const { stdout } = await run(browser!, [...common, "--dump-dom", ...flags, `${origin}/__tarot_glass`], {timeout:90000, maxBuffer:12_000_000});
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("Tarot drawer fixture did not finish: " + stdout.slice(-1000));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}
async function screenshot(dir: string, name: string, theme: string, size: string) {
  const target=join(dir,name); if (existsSync(target)) throw new Error("Screenshot already exists: " + target);
  await run(browser!, [...common, `--window-size=${size}`, `--screenshot=${target}`, `${origin}/__tarot_glass?visual=${theme}`], {timeout:90000});
}

describe.skipIf(!browser)("Tarot detail drawer in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-tarot-drawer-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-tarot-drawer-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"tarot-drawer-fixture", configureServer(vite) { let pending: ServerResponse | undefined;
        vite.middlewares.use("/__tarot_done", (_req, res) => {pending?.end(); pending = undefined; res.end("ok");});
        vite.middlewares.use("/__tarot_glass", (_req, res) => {pending = res; res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__tarot_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-tarot-drawer-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen(); await server.environments.client.transformRequest("/tests/fixtures/glassyui-tarot-drawer-browser.jsx"); await server.environments.client.waitForRequestsIdle();
    const addr = server.httpServer!.address(); if (!addr || typeof addr === "string") throw new Error("Vite did not open a TCP port"); origin = `http://127.0.0.1:${addr.port}`;
    desktop = await capture(["--window-size=1000,800"]); mobile = await capture(["--window-size=390,844"]); forced = await capture(["--window-size=390,844", "--force-high-contrast"]);
    if (process.env.HOROSA_TAROT_QA_DIR) {
      const dir=realpathSync(process.env.HOROSA_TAROT_QA_DIR);
      await screenshot(dir,"tarot-glass-desktop-paper-20261105.png","paper","1000,800");
      await screenshot(dir,"tarot-glass-mobile-ink-20261105.png","ink","390,844");
    }
  }, 300000);
  afterAll(async () => {
    await server?.close(); if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules"))), actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-tarot-drawer-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  });
  it("keeps reading, navigation and focus usable in both themes and sizes", () => {
    for (const sample of [desktop,mobile]) for (const panel of [sample.ink,sample.paper]) {
      expect(panel.material).toBe("pane"); expect(panel.host).toBe(panel.surfaceToken); expect(panel.hostAlpha).toBe(255);
      expect(panel.ownBackdrop).toBe("none"); expect(panel.shadow).not.toBe("none");
      expect(panel.text).toBe(panel.textToken); expect(panel.title).toBe(panel.titleToken); expect(panel.inputText).toBe(panel.textToken);
      expect(panel.focus).toBe(true); expect(panel.locked).toBe(true); expect(panel.scroll).toBe("auto"); expect(panel.scrollable).toBe(true); expect(panel.horizontalOverflow).toBe(false);
      expect(panel.left).toBeGreaterThanOrEqual(-1); expect(panel.right).toBeLessThanOrEqual(sample.width+1);
      expect(panel.top).toBeGreaterThanOrEqual(-1); expect(panel.bottom).toBeLessThanOrEqual(sample.height+1);
      expect(panel.navigated).toBe(true); expect(panel.closed).toBe(true); expect(panel.focusRestored).toBe(true); expect(panel.unlocked).toBe(true); expect(panel.backdropClosed).toBe(true);
    }
    expect(mobile.ink.closeSize).toBeGreaterThanOrEqual(44); expect(desktop.ink.text).not.toBe(desktop.paper.text);
    expect(desktop.remaining).toBe(0); expect(mobile.remaining).toBe(0);
  });
  it("keeps an opaque fallback in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const panel of [forced.ink,forced.paper]) {expect(panel.hostAlpha).toBe(255); expect(panel.closed).toBe(true);}
    expect(forced.remaining).toBe(0);
  });
});
