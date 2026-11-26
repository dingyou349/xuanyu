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
    "--no-first-run", "--dump-dom", ...flags, `${origin}/__glassy_form`],
    {timeout:90000, maxBuffer:2_000_000});
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("Form fixture did not finish: " + stdout.slice(-1500));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

describe.skipIf(!browser)("Glassy UI form dialogs in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-form-vite-"));
    // This fixture exercises the optional cloud-save login path without sending a request.
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      define:{"import.meta.env.VITE_CLOUD_ARCHIVES_ENABLED":JSON.stringify("true")},
      optimizeDeps:{entries:["tests/fixtures/glassyui-form-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"glassy-relative-fixture-data", enforce:"pre", resolveId(source, importer) {
        if (importer?.replaceAll("\\", "/").endsWith("/src/renderers/relative/RelativePairFields.tsx") &&
            (source === "../../archive/repository" || source === "../../profile/profileManager")) {
          return resolve("tests/fixtures/glassyui-relative-mocks.js");
        }
      }}, {name:"glassy-form-fixture", configureServer(vite) {
        let pending: ServerResponse | undefined;
        vite.middlewares.use("/__glassy_form_done", (_req,res) => { pending?.end(); pending = undefined; res.end("ok"); });
        vite.middlewares.use("/__glassy_form", (_req,res) => {
          pending = res;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><style>*,*::before,*::after { transition:none!important; animation:none!important }</style></head><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error", e => globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));
              globalThis.addEventListener("unhandledrejection", e => globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));
              const out=globalThis["document"].getElementById("result"); let sent=false;
              new MutationObserver(()=>{if(!sent && out.textContent){sent=true;fetch("/__glassy_form_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-form-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);
        });
      }}],
    });
    await server.listen();
    await server.environments.client.transformRequest("/tests/fixtures/glassyui-form-browser.jsx");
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
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-form-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  });

  it("themes and contains focus in login and save dialogs", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      for (const form of [theme.auth, theme.save]) {
        expect(form.opaque).toBe(true);
        expect(form.engine).toBeNull();
        expect(form.shadow).not.toBe("none");
        expect(form.backdrop).toBe("none");
        expect(form.ownBackdrop).toBe("none");
        expect(form.textColor).toBe(form.textToken);
        expect(form.scrollOverflow).toBe("auto");
        expect(form.horizontalOverflow).toBe(false);
        expect(form.focusInside).toBe(true);
        expect(form.left).toBeGreaterThanOrEqual(-1);
        expect(form.right).toBeLessThanOrEqual(sample.width + 1);
        expect(form.closed).toBe(true);
        expect(form.focusRestored).toBe(true);
      }
      expect(theme.auth.primaryColor).toBe(theme.auth.primaryToken);
      expect(theme.auth.primaryBackground).toBe(theme.auth.primaryBackgroundToken);
      expect(theme.auth.register).toBe(true);
      expect(theme.save.hasControls).toBe(true);
      expect(theme.save.nestedOpened).toBe(true);
      expect(theme.save.nestedNotice).toBe(true);
      expect(theme.save.nestedClosed).toBe(true);
      expect(theme.save.remainsOpen).toBe(true);
      expect(theme.save.nestedFocusRestored).toBe(true);
      expect(theme.save.bodyStillLocked).toBe(true);
    }
    expect(desktop.ink.auth.textColor).not.toBe(desktop.paper.auth.textColor);
  });

  it("preserves profile drafts and nested picker focus", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      expect(theme.profile.opaque).toBe(true);
      expect(theme.profile.engine).toBeNull();
      expect(theme.profile.shadow).not.toBe("none");
      expect(theme.profile.backdrop).toBe("none");
      expect(theme.profile.ownBackdrop).toBe("none");
      expect(theme.profile.focusInside).toBe(true);
      expect(theme.profile.dateNative).toBe(true);
      expect(theme.profile.dateFocusable).toBe(true);
      expect(theme.profile.dateOpened).toBe(true);
      expect(theme.profile.dateClosed).toBe(true);
      expect(theme.profile.stillOpen).toBe(true);
      expect(theme.profile.draftPreserved).toBe(true);
      expect(theme.profile.nestedFocusRestored).toBe(true);
      expect(theme.profile.cityNative).toBe(true);
      expect(theme.profile.cityFocusable).toBe(true);
      expect(theme.profile.cityOpened).toBe(true);
      expect(theme.profile.cityClosed).toBe(true);
      expect(theme.profile.cityFocusRestored).toBe(true);
      expect(theme.profile.bodyStillLocked).toBe(true);
      expect(theme.profile.closed).toBe(true);
      expect(theme.profile.focusRestored).toBe(true);
    }
  });

  it("keeps quick profile selection and focus usable", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      expect(theme.quick.opaque).toBe(true);
      expect(theme.quick.engine).toBeNull();
      expect(theme.quick.shadow).not.toBe("none");
      expect(theme.quick.backdrop).toBe("none");
      expect(theme.quick.ownBackdrop).toBe("none");
      expect(theme.quick.focusInside).toBe(true);
      expect(theme.quick.bodyLocked).toBe(true);
      expect(theme.quick.presentation).toBe(sample.width <= 680 ? "drawer" : "dialog");
      if (sample.width <= 680) expect(theme.quick.closeHeight).toBeGreaterThanOrEqual(44);
      expect(theme.quick.categoryState).toBe(true);
      expect(theme.quick.filtered).toBe(true);
      expect(theme.quick.nativeChoice).toBe(true);
      expect(theme.quick.selected).toBe(true);
      expect(theme.quick.closedAfterSelect).toBe(true);
      expect(theme.quick.focusAfterSelect).toBe(true);
      expect(theme.quick.bodyUnlocked).toBe(true);
      expect(theme.quick.createOpened).toBe(true);
      expect(theme.quick.createClosed).toBe(true);
      expect(theme.quick.escapeClosed).toBe(true);
      expect(theme.quick.focusRestored).toBe(true);
    }
  });

  it("keeps relative selection a draft until recalculation", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      expect(theme.relative.opaque).toBe(true);
      expect(theme.relative.engine).toBeNull();
      expect(theme.relative.shadow).not.toBe("none");
      expect(theme.relative.backdrop).toBe("none");
      expect(theme.relative.ownBackdrop).toBe("none");
      expect(theme.relative.focusInside).toBe(true);
      expect(theme.relative.bodyLocked).toBe(true);
      expect(theme.relative.radioWidth).toBeGreaterThanOrEqual(14);
      expect(theme.relative.radioWidth).toBeLessThanOrEqual(24);
      expect(theme.relative.radioHeight).toBeGreaterThanOrEqual(14);
      expect(theme.relative.radioHeight).toBeLessThanOrEqual(48);
      expect(theme.relative.draftUpdated).toBe(true);
      expect(theme.relative.noRecalculate).toBe(true);
      expect(theme.relative.focusAfterConfirm).toBe(true);
      expect(theme.relative.bodyUnlocked).toBe(true);
      expect(theme.relative.escapeClosed).toBe(true);
      expect(theme.relative.focusRestored).toBe(true);
    }
  });

  it("uses opaque, unblurred surfaces in forced colors", () => {
    expect(forced.forced).toBe(true);
    for (const theme of [forced.ink, forced.paper]) expect(theme.quick.activeCategoryBackground).not.toBe(theme.quick.inactiveCategoryBackground);
    for (const theme of [forced.ink, forced.paper]) for (const form of [theme.auth, theme.save, theme.profile, theme.quick, theme.relative]) {
      expect(form.opaque).toBe(true);
      expect(form.engine).toBeNull();
      expect(form.backdrop).toBe("none");
      expect(form.ownBackdrop).toBe("none");
    }
  });
});
