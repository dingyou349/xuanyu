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
let desktop: Record<string, any>, forced: Record<string, any>;

async function capture(flags: string[] = []) {
  const { stdout } = await run(browser!, ["--headless", "--disable-gpu", "--disable-background-networking",
    "--no-first-run", "--window-size=1000,800", "--dump-dom", ...flags, `${origin}/__glassy_card`],
    {timeout:60000, maxBuffer:2_000_000});
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("Glassy UI browser fixture did not finish: " + stdout.slice(-1500));
  const parsed = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw new Error(parsed.error);
  return parsed;
}

describe.skipIf(!browser)("Glassy UI card integration in Chromium", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".glassy-card-vite-"));
    server = await createServer({cacheDir:cacheDirectory, configFile:"vite.config.ts", logLevel:"error", clearScreen:false,
      optimizeDeps:{entries:["tests/fixtures/glassyui-card-browser.jsx"], include:["use-sync-external-store/shim"]},
      server:{host:"127.0.0.1", port:0, strictPort:false, hmr:false,watch:null},
      plugins:[{name:"glassy-card-fixture", configureServer(vite) {
        let pending: ServerResponse | undefined;
        vite.middlewares.use("/__glassy_card_done", (_req,res) => { pending?.end(); pending = undefined; res.end("ok"); });
        vite.middlewares.use("/__glassy_card", (_req,res) => {
          pending = res;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><body><div id="fixture"></div><output id="result"></output>
            <script>globalThis.addEventListener("error", e => globalThis["document"].getElementById("result").textContent=JSON.stringify({error:e.message}));
              globalThis.addEventListener("unhandledrejection", e => globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e.reason)}));
              const out=globalThis["document"].getElementById("result"); let sent=false;
              new MutationObserver(()=>{if(!sent && out.textContent){sent=true;fetch("/__glassy_card_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script>
            <script>import("/tests/fixtures/glassyui-card-browser.jsx").catch(e=>globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)}));</script></body></html>`);
        });
      }}],
    });
    await server.listen();
    await server.environments.client.transformRequest("/tests/fixtures/glassyui-card-browser.jsx");
    await server.environments.client.waitForRequestsIdle();
    const address = server.httpServer!.address();
    if (!address || typeof address === "string") throw new Error("Vite did not open a TCP port");
    origin = `http://127.0.0.1:${address.port}`;
    desktop = await capture();
    forced = await capture(["--force-high-contrast"]);
  }, 120000);
  afterAll(async () => {
    await server?.close();
    if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules")));
    const actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".glassy-card-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, {recursive:true});
  });

  it("keeps themed cards opaque with a solid edge and fixed descendants", () => {
    for (const card of [desktop.ink, desktop.paper]) {
      expect(card.engine).toBeNull();
      expect(card.opaque).toBe(true);
      expect(card.backdrop).toBe("none");
      expect(card.pseudoBackdrop).toBe("none");
      expect(card.shadow).not.toBe("none");
      expect([card.fixedLeft, card.fixedTop]).toEqual([23, 17]);
    }
    expect(desktop.ink.background).not.toBe(desktop.paper.background);
  });

  it("keeps scrolled and forced-color cards opaque without blur", () => {
    for (const card of [desktop.scrolled.first, desktop.scrolled.second, forced.ink, forced.paper, forced.scrolled.second]) {
      expect(card.engine).toBeNull();
      expect(card.opaque).toBe(true);
      expect(card.backdrop).toBe("none");
      expect(card.pseudoBackdrop).toBe("none");
    }
    expect(forced.forced).toBe(true);
  });

  it("keeps technique card surfaces solid and their selected tiles distinct", () => {
    for (const [tiles, cards] of [[desktop.inkTiles, desktop.inkTileCards], [desktop.paperTiles, desktop.paperTileCards]]) {
      for (const card of cards) {
        expect(card.opaque).toBe(true);
        expect(card.backdrop).toBe("none");
        expect(card.shadow).not.toBe("none");
      }
      expect(tiles[1].background).toBe(tiles[0].background);
      expect(cards[1].border).not.toBe(cards[0].border);
    }
  });

  it("does not replace an existing sticky positioning contract", () => {
    expect(desktop.sticky.position).toBe("sticky");
  });

  it("preserves positioning and disabled state when classes or controls change", () => {
    expect(desktop.dynamicSticky.position).toBe("sticky");
    expect(desktop.dynamicExcluded.position).toBe("sticky");
    expect(desktop.dynamicRestored.position).toBe("sticky");
    expect(desktop.buttonDisabled.disabled).toBe(true);
    expect(Number(desktop.buttonDisabled.opacity)).toBeLessThan(1);
    expect(desktop.buttonRestored.disabled).toBe(false);
  });

  it("keeps workbench buttons focusable and operable", () => {
    expect(desktop.focusedButton.focused).toBe(true);
    expect(desktop.focusedButton.shadow).not.toBe("none");
    expect(desktop.focusedButton.clicked).toBe("11");
    expect(forced.focusedButton.focused).toBe(true);
    expect(forced.focusedButton.outline).not.toBe("0px");
  });

  it("keeps the time editor opaque and preserves Escape", () => {
    expect(desktop.timeEditor.opaque).toBe(true);
    expect(desktop.timeEditor.backdrop).toBe("none");
    expect(desktop.timeEditor.shadow).not.toBe("none");
    expect(desktop.timeEditorClosed).toBe(true);
    expect(forced.timeEditor.opaque).toBe(true);
    expect(forced.timeEditor.backdrop).toBe("none");
  });
});
