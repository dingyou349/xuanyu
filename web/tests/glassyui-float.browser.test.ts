import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import type { ServerResponse } from "node:http";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const cache = join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const shells = existsSync(cache) ? readdirSync(cache).filter(name => name.startsWith("chromium_headless_shell-"))
  .sort().reverse().map(name => join(cache, name, "chrome-headless-shell-win64", "chrome-headless-shell.exe")) : [];
const browser = [process.env.CHROME_HEADLESS_SHELL, ...shells, "/usr/bin/chromium-headless-shell"]
  .find((path): path is string => !!path && existsSync(path));
const run = promisify(execFile);
let server: ViteDevServer, origin = "", cacheDirectory = "";
let desktop: Record<string, any>, mobile: Record<string, any>, forced: Record<string, any>;

async function capture(flags: string[]) {
  const { stdout } = await run(browser!, ["--headless", "--disable-gpu", "--disable-background-networking",
    "--no-first-run", "--dump-dom", ...flags, `${origin}/__glassy_float`],
    {timeout:90000, maxBuffer:2_000_000});
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("Float fixture did not finish: " + stdout.slice(-1500));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

describe.skipIf(!browser)("Glassy UI floats and tracks in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-float-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-float-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"glassy-float-fixture", configureServer(vite) {
        let pending: ServerResponse | undefined;
        vite.middlewares.use("/__glassy_float_done", (_req,res) => { pending?.end(); pending = undefined; res.end("ok"); });
        vite.middlewares.use("/__glassy_float", (_req,res) => {
          pending = res;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after { transition:none!important; animation:none!important }</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error", e => globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));
              globalThis.addEventListener("unhandledrejection", e => globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));
              const out=globalThis["document"].getElementById("result"); let sent=false;
              new MutationObserver(()=>{if(!sent && out.textContent){sent=true;fetch("/__glassy_float_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-float-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);
        });
      }}],
    });
    await server.listen();
    await server.environments.client.transformRequest("/tests/fixtures/glassyui-float-browser.jsx");
    await server.environments.client.waitForRequestsIdle();
    const address = server.httpServer!.address();
    if (!address || typeof address === "string") throw new Error("Vite did not open a TCP port");
    origin = `http://127.0.0.1:${address.port}`;
    desktop = await capture(["--window-size=1000,800"]);
    mobile = await capture(["--window-size=390,844"]);
    forced = await capture(["--window-size=390,844", "--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    await server?.close();
    if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules")));
    const actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-float-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  });

  it("keeps tracks opaque and keyboard selection usable in both themes", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const track of [theme.segmented, theme.tabs]) {
        expect(track.opaque).toBe(true);
        expect(track.engine).toBeNull();
        expect(track.backdrop).toBe("none");
        expect(track.ownBackdrop).toBe("none");
      }
      expect(theme.segmented.shadow).not.toBe("none");
      expect(theme.tabs.borderWidth).toBe("1px");
      expect(theme.tabSelection.activeColor).not.toBe(theme.tabSelection.inactiveColor);
      expect(theme.tabSelection.indicatorVisible).toBe(true);
      expect(theme.tabSelection.indicatorUnderActive).toBe(true);
      expect(theme.tabSelection.indicatorBackground).not.toBe(theme.tabs.background);
      expect(theme.segmentSelected).toContain("乙");
    }
  });

  it("prioritizes open dialogs and menus, while keeping viewport-fixed content fixed", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const float of [theme.modal, theme.sheet, theme.drawer, theme.menu, theme.popover]) {
        expect(float, JSON.stringify(theme)).not.toBeNull();
        expect(float.opaque).toBe(true);
        expect(float.engine).toBeNull();
        expect(float.backdrop).toBe("none");
        expect(float.ownBackdrop).toBe("none");
        expect(float.shadow).not.toBe("none");
        expect(float.left).toBeGreaterThanOrEqual(-1);
        expect(float.right).toBeLessThanOrEqual(sample.width + 1);
      }
      expect(theme.probe).toEqual({left:23,top:17});
      expect(theme.closed).toBe(true);
    }
  });

  it("preserves typed zero, search and nested portal behavior", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      expect(theme.initial).toBe("0:0");
      expect(theme.nested).toBe(true);
      expect(theme.selectedZero).toContain("零");
      expect(theme.afterSelect).toBe("1:0");
      expect(theme.afterSearch).toBe("1:2");
      for (const float of [theme.selectFloat, theme.comboFloat]) {
        expect(float.opaque).toBe(true);
        expect(float.engine).toBeNull();
        expect(float.ownBackdrop).toBe("none");
      }
    }
  });

  it("keeps the About dialog readable and usable in each theme and viewport", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      const about = theme.about;
      expect(about.opaque).toBe(true);
      expect(about.engine).toBeNull();
      expect(about.shadow).not.toBe("none");
      expect(about.ownBackdrop).toBe("none");
      expect(about.titleColor).toBe(about.textToken);
      expect(about.introColor).toBe(about.secondaryToken);
      expect(about.scrollOverflow).toBe("auto");
      expect(about.horizontalOverflow).toBe(false);
      expect(about.focusInside).toBe(true);
      expect(about.closed).toBe(true);
      expect(about.focusRestored).toBe(true);
    }
    for (const theme of [forced.ink, forced.paper]) {
      expect(theme.about.opaque).toBe(true);
      expect(theme.about.engine).toBeNull();
      expect(theme.about.backdrop).toBe("none");
    }
  });

  it("keeps surfaces opaque and free of blur in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) {
      for (const float of [theme.segmented, theme.tabs, theme.modal, theme.sheet, theme.drawer, theme.menu, theme.popover, theme.selectFloat, theme.comboFloat]) {
        expect(float.opaque).toBe(true);
        expect(float.engine).toBeNull();
        expect(float.backdrop).toBe("none");
        expect(float.ownBackdrop).toBe("none");
      }
    }
  });
});
