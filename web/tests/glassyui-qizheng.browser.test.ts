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
let deckMockResolved = false;

async function capture(flags: string[]) {
  const { stdout } = await run(browser!, ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run", "--dump-dom", "--timeout=75000", ...flags, `${origin}/__qizheng_glass`], {timeout:90000, maxBuffer:12_000_000});
  const data = stdout.match(/<output\b[^>]*\bid="result"[^>]*>([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error(`Qi Zheng fixture did not finish (${flags.join(", ")}) at ${stdout.match(/data-fixture-stage="([^"]+)"/)?.[1] ?? "module import"}`);
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

describe.skipIf(!browser)("Qi Zheng dialogs in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-qizheng-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-qizheng-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"qizheng-fixture", enforce:"pre",
        resolveId(source, importer) {
          if (source === "./QiZhengMoiraPanel" && importer?.replaceAll("\\", "/").includes("/qizheng/QiZhengStudio.tsx")) {
            deckMockResolved = true;
            return "\0qizheng-fixture-deck";
          }
        },
        load(id) { if (id === "\0qizheng-fixture-deck") return "export const QiZhengMoiraPanel = () => null;"; },
        configureServer(vite) { let pending: ServerResponse | undefined;
        vite.middlewares.use("/__qizheng_done", (_req, res) => {pending?.end(); pending = undefined; res.end("ok");});
        vite.middlewares.use("/__qizheng_glass", (_req, res) => {pending = res; res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__qizheng_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-qizheng-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
      }}]});
    await server.listen(); await server.environments.client.transformRequest("/tests/fixtures/glassyui-qizheng-browser.jsx"); await server.environments.client.waitForRequestsIdle();
    const addr = server.httpServer!.address(); if (!addr || typeof addr === "string") throw new Error("Vite did not open a TCP port"); origin = `http://127.0.0.1:${addr.port}`;
    desktop = await capture(["--window-size=1000,800"]); mobile = await capture(["--window-size=390,844"]); forced = await capture(["--window-size=390,844", "--force-high-contrast"]);
    expect(deckMockResolved).toBe(true);
  }, 240000);
  afterAll(async () => {
    await server?.close(); if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules"))), actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-qizheng-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  });

  it("themes quick reference, settings drawer and nested filter", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const panel of [theme.quick, theme.drawer, theme.filter]) {
        expect(panel.role).toBe("dialog"); expect(panel.name).toBeTruthy(); expect(panel.engine).toBeNull(); expect(panel.opaque).toBe(true);
        expect(panel.ownBackdrop).toBe("none"); expect(panel.pseudoBackdrop).toBe("none"); expect(panel.text).toBe(panel.textToken);
        expect(panel.focus).toBe(true); expect(panel.locked).toBe(true); expect(panel.scroll).toBe("auto"); expect(panel.horizontalOverflow, JSON.stringify({width:sample.width,name:panel.name,scrollWidth:panel.scrollWidth,clientWidth:panel.clientWidth})).toBe(false);
        expect(panel.left).toBeGreaterThanOrEqual(-1); expect(panel.right).toBeLessThanOrEqual(sample.width+1);
        expect(panel.top).toBeGreaterThanOrEqual(-1); expect(panel.bottom).toBeLessThanOrEqual(sample.height+1);
        expect(panel.closed).toBe(true); expect(panel.focusRestored).toBe(true);
      }
      if (sample.width<=767) { expect(theme.quick.detailsOpen).toBe(true); expect(theme.quick.detailsClosed).toBe(true); expect(theme.quick.detailsFocusRestored).toBe(true); }
      expect(theme.quick.title).toBe(theme.quick.textToken); expect(theme.quick.body).toBe(true); expect(theme.quick.cardText).toBe(theme.quick.secondaryToken);
      expect(theme.filter.groups).toEqual(["相位容许度", "本命神煞", "流年神煞"]); expect(theme.filter.checkboxName).toBe("劫杀"); expect(theme.filter.before).toBe("true"); expect(theme.filter.after).toBe("false"); expect(theme.filter.restored).toBe("true");
      expect(theme.filter.parentLocked).toBe(true); expect(theme.filter.parentOpen).toBe(true); expect(theme.drawer.unlocked).toBe(true);
    }
    expect(desktop.ink.quick.text).not.toBe(desktop.paper.quick.text);
    for (const sample of [desktop, mobile]) expect(sample.remaining).toBe(0);
  });
  it("uses opaque, operable surfaces in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) for (const panel of [theme.quick, theme.drawer, theme.filter]) {
      expect(panel.role).toBe("dialog"); expect(panel.name).toBeTruthy(); expect(panel.engine).toBeNull(); expect(panel.opaque).toBe(true);
      expect(panel.ownBackdrop).toBe("none"); expect(panel.pseudoBackdrop).toBe("none"); expect(panel.horizontalOverflow).toBe(false); expect(panel.closed).toBe(true);
    }
    expect(forced.remaining).toBe(0);
  });
});
