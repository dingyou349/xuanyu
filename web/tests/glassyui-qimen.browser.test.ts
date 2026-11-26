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
  const { stdout } = await run(browser!, ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run", "--dump-dom", ...flags, `${origin}/__qimen_glass`], {timeout:90000, maxBuffer:12_000_000});
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("Qi Men fixture did not finish: " + stdout.slice(-1000));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

describe.skipIf(!browser)("Qi Men settings in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-qimen-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-qimen-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"qimen-fixture", configureServer(vite) { let pending: ServerResponse | undefined;
        vite.middlewares.use("/__qimen_done", (_req, res) => {pending?.end(); pending = undefined; res.end("ok");});
        vite.middlewares.use("/__qimen_glass", (_req, res) => {pending = res; res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__qimen_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-qimen-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen(); await server.environments.client.transformRequest("/tests/fixtures/glassyui-qimen-browser.jsx"); await server.environments.client.waitForRequestsIdle();
    const addr = server.httpServer!.address(); if (!addr || typeof addr === "string") throw new Error("Vite did not open a TCP port"); origin = `http://127.0.0.1:${addr.port}`;
    desktop = await capture(["--window-size=1000,800"]); mobile = await capture(["--window-size=390,844"]); forced = await capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await server?.close(); if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules"))), actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-qimen-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  });

  it("keeps the settings and nested select usable in both themes", () => {
    for (const sample of [desktop, mobile]) for (const form of [sample.ink, sample.paper]) {
      expect(form.role).toBe("dialog"); expect(form.name).toBeTruthy(); expect(form.engine).toBeNull(); expect(form.opaque).toBe(true);
      expect(form.backdrop).toBe("none"); expect(form.pseudoBackdrop).toBe("none"); expect(form.text).toBe(form.textToken); expect(form.title).toBe(form.textToken);
      expect(form.confirmText).toBe(form.confirmToken);
      expect(form.focus).toBe(true); expect(form.bodyLocked).toBe(true); expect(form.scroll).toBe("auto"); expect(form.horizontalOverflow).toBe(false);
      expect(form.left).toBeGreaterThanOrEqual(-1); expect(form.right).toBeLessThanOrEqual(sample.width+1);
      expect(form.top).toBeGreaterThanOrEqual(-1); expect(form.bottom).toBeLessThanOrEqual(sample.height+1);
      expect(form.optionVisible).toBe(true); expect(form.optionAccessible).toBe(true); expect(form.selected).toBe("1"); expect(form.stillOpen).toBe(true);
      expect(form.closed).toBe(true); expect(form.focusRestored).toBe(true); expect(form.bodyUnlocked).toBe(true);
      expect(form.backdropClosed).toBe(true); expect(form.confirmed).toBe(1); expect(form.confirmClosed).toBe(true);
    }
    expect(desktop.ink.text).not.toBe(desktop.paper.text);
    for (const sample of [desktop, mobile]) expect(sample.remaining).toBe(0);
  });
  it("uses an opaque, operable surface in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const form of [forced.ink, forced.paper]) {
      expect(form.role).toBe("dialog"); expect(form.name).toBeTruthy(); expect(form.engine).toBeNull(); expect(form.opaque).toBe(true);
      expect(form.backdrop).toBe("none"); expect(form.pseudoBackdrop).toBe("none");
      expect(form.optionVisible).toBe(true); expect(form.selected).toBe("1"); expect(form.confirmClosed).toBe(true);
    }
    expect(forced.remaining).toBe(0);
  });
});
