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
    "--no-first-run", "--dump-dom", ...flags, `${origin}/__glassy_picker`],
    {timeout:90000, maxBuffer:2_000_000});
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("Picker fixture did not finish: " + stdout.slice(-1500));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

describe.skipIf(!browser)("Glassy UI date and city pickers in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-picker-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-picker-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"glassy-picker-fixture", configureServer(vite) {
        let pending: ServerResponse | undefined;
        vite.middlewares.use("/__glassy_picker_done", (_req,res) => { pending?.end(); pending = undefined; res.end("ok"); });
        vite.middlewares.use("/__glassy_picker", (_req,res) => {
          pending = res;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after { transition:none!important; animation:none!important }</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error", e => globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));
              globalThis.addEventListener("unhandledrejection", e => globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));
              const out=globalThis["document"].getElementById("result"); let sent=false;
              new MutationObserver(()=>{if(!sent && out.textContent){sent=true;fetch("/__glassy_picker_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-picker-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);
        });
      }}],
    });
    await server.listen();
    await server.environments.client.transformRequest("/tests/fixtures/glassyui-picker-browser.jsx");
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
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-picker-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  });

  it("themes both pickers and preserves selection and dialog behavior", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const picker of [theme.date, theme.city]) {
        expect(picker.opaque).toBe(true);
        expect(picker.engine).toBeNull();
        expect(picker.shadow).not.toBe("none");
        expect(picker.backdrop).toBe("none");
        expect(picker.ownBackdrop).toBe("none");
        expect(picker.textColor).toBe(picker.textToken);
        expect(picker.selectedColor).toBe(picker.textToken);
        expect(picker.scrollOverflow).toBe("auto");
        expect(picker.horizontalOverflow).toBe(false);
        expect(picker.focusInside).toBe(true);
        expect(picker.left).toBeGreaterThanOrEqual(-1);
        expect(picker.right).toBeLessThanOrEqual(sample.width + 1);
        expect(picker.closed).toBe(true);
        expect(picker.focusRestored).toBe(true);
      }
      expect(theme.date.lunarVisible).toBe(true);
      expect(theme.date.keyboard).toBe(true);
      expect(theme.city.keyboard).toBe(true);
      expect(theme.city.defaultCity).toBe(true);
      expect(theme.city.nestedSelect).toBe(true);
      expect(theme.city.nestedEscape).toBe(true);
      expect(theme.location.opaque).toBe(true);
      expect(theme.location.engine).toBeNull();
      expect(theme.location.shadow).not.toBe("none");
      expect(theme.location.backdrop).toBe("none");
      expect(theme.location.ownBackdrop).toBe("none");
      expect(theme.location.scrollOverflow).toBe("auto");
      expect(theme.location.horizontalOverflow).toBe(false);
      expect(theme.location.cityRowShadow).toBe("none");
      expect(theme.location.staged).toBe(true);
      expect(theme.location.zoneChoice).toBe(true);
      expect(theme.location.dragged).toBe(true);
      expect(theme.location.positionStableOnScroll).toBe(true);
      expect(theme.location.scrollReachable).toBe(true);
      expect(theme.location.confirmed).toBe(true);
      expect(theme.location.closed).toBe(true);
    }
    expect(desktop.ink.date.textColor).not.toBe(desktop.paper.date.textColor);
    expect(desktop.ink.city.textColor).not.toBe(desktop.paper.city.textColor);
  });

  it("uses opaque, unblurred surfaces in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) for (const picker of [theme.date, theme.city, theme.location]) {
      expect(picker.opaque).toBe(true);
      expect(picker.engine).toBeNull();
      expect(picker.backdrop).toBe("none");
      expect(picker.ownBackdrop).toBe("none");
    }
  });
});
