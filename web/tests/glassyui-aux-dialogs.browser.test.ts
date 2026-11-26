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
  const { stdout } = await run(browser!, ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run", "--dump-dom", ...flags, `${origin}/__aux_dialog_glass`], {timeout:90000, maxBuffer:12_000_000});
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("Auxiliary dialog fixture did not finish: " + stdout.slice(-1000));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

describe.skipIf(!browser)("Auxiliary dialogs in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-aux-dialog-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-aux-dialogs-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"aux-dialog-fixture", enforce:"pre",
        resolveId(source, importer) {if (source === "../horary/HoraryPanel" && importer?.replaceAll("\\", "/").endsWith("/AuxiliaryHoraryPanel.tsx")) return "\0fixture-horary-panel";},
        load(id) {if (id === "\0fixture-horary-panel") return ['import R from', JSON.stringify('react'), `; export function HoraryPanel({displayControls,onCaseStateChange}) { R.useEffect(()=>onCaseStateChange({questionCategory:'general',horaryOverrides:{},chartFocus:false}),[onCaseStateChange]); return R.createElement('main',{'data-fixture-horary':'true'},displayControls); }`].join(' ');},
        configureServer(vite) { let pending: ServerResponse | undefined;
          vite.middlewares.use("/__aux_dialog_done", (_req, res) => {pending?.end(); pending = undefined; res.end("ok");});
          vite.middlewares.use("/__aux_dialog_glass", (_req, res) => {pending = res; res.setHeader("Content-Type", "text/html; charset=utf-8");
            res.write(`<!doctype html><html><head><style>*,*::before,*::after{transition:none!important;animation:none!important}</style></head><body><div id="fixture"></div><output id="result"></output>
              <script>globalThis.addEventListener("error",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__aux_dialog_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
              <script>import("/tests/fixtures/glassyui-aux-dialogs-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);});
        }}]});
    await server.listen(); await server.environments.client.transformRequest("/tests/fixtures/glassyui-aux-dialogs-browser.jsx"); await server.environments.client.waitForRequestsIdle();
    const addr = server.httpServer!.address(); if (!addr || typeof addr === "string") throw new Error("Vite did not open a TCP port"); origin = `http://127.0.0.1:${addr.port}`;
    desktop = await capture(["--window-size=1000,800"]); mobile = await capture(["--window-size=390,844"]); forced = await capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await server?.close(); if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules"))), actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-aux-dialog-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  });
  // DESIGN.md keeps dialog content opaque and theme-colored without a lens.
  it("keeps both dialogs themed, on top and keyboard-operable", () => {
    for (const sample of [desktop,mobile]) for (const theme of [sample.ink,sample.paper]) {
      for (const dialog of [theme.school,theme.event]) {
        expect(dialog.engine).toBeNull(); expect(dialog.role).toBe("dialog"); expect(dialog.opaque).toBe(true);
        expect(dialog.ownBackdrop).toBe("none"); expect(dialog.pseudoBackdrop).toBe("none"); expect(dialog.focus).toBe(true); expect(dialog.locked).toBe(true); expect(dialog.onTop).toBe(true);
        expect(dialog.left).toBeGreaterThanOrEqual(-1); expect(dialog.right).toBeLessThanOrEqual(sample.width+1);
        expect(dialog.top).toBeGreaterThanOrEqual(-1); expect(dialog.bottom).toBeLessThanOrEqual(sample.height+1);
        expect(dialog.closed).toBe(true); expect(dialog.focusRestored).toBe(true);
      }
      expect(theme.school.noApply).toBe(true); expect(theme.school.applied).toBe(true); expect(theme.school.confirmClosed).toBe(true); expect(theme.school.confirmFocusRestored).toBe(true);
      expect(theme.event.field).toBe(true); expect(theme.event.unlocked).toBe(true);
    }
    for (const sample of [desktop,mobile]) for (const name of ["school","event"]) expect(sample.ink[name].host).not.toBe(sample.paper[name].host);
    expect(desktop.remaining).toBe(0); expect(mobile.remaining).toBe(0);
  });
  it("keeps an opaque fallback in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const theme of [forced.ink,forced.paper]) for (const dialog of [theme.school,theme.event]) {
      expect(dialog.engine).toBeNull(); expect(dialog.opaque).toBe(true); expect(dialog.ownBackdrop).toBe("none");
      expect(dialog.pseudoBackdrop).toBe("none"); expect(dialog.closed).toBe(true);
    }
    expect(forced.remaining).toBe(0);
  });
});
