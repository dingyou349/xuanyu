import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import type { ServerResponse } from "node:http";
import { basename, dirname, join, resolve } from "node:path";
import { promisify } from "node:util";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const directory = join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const shells = existsSync(directory) ? readdirSync(directory).filter((name) => name.startsWith("chromium_headless_shell-"))
  .sort().reverse().map((name) => join(directory, name, "chrome-headless-shell-win64", "chrome-headless-shell.exe")) : [];
const browser = [process.env.CHROME_HEADLESS_SHELL, ...shells, "/usr/bin/chromium-headless-shell"]
  .find((path): path is string => !!path && existsSync(path));
const execFileAsync = promisify(execFile);
let server: ViteDevServer, cacheDirectory = "", origin = "";
const fixture = `<!doctype html><html><head><meta charset="utf-8"></head><body>
<div id="square" style="width:300px"></div><div id="north" style="width:300px"></div><div id="medieval" style="width:300px"></div>
<div id="bounded" style="width:760px;height:360px;display:flex;flex-direction:column"></div>
<div id="narrow-wheel" style="width:220px;position:relative"></div><output id="result"></output>
<script>import("/tests/fixtures/geomancy-house-fit-browser.jsx").catch(e=>{globalThis["document"].getElementById("result").textContent=JSON.stringify({error:String(e)});});</script></body></html>`;

describe.skipIf(!browser)("地占宫盘适配容器", () => {
  beforeAll(async () => {
    const root = process.platform === "win32" ? realpathSync(resolve("node_modules")) : realpathSync(tmpdir());
    cacheDirectory = mkdtempSync(join(root, "xuanyu-geo-fit-vite-"));
    server = await createServer({ cacheDir: cacheDirectory, configFile: "vite.config.ts", logLevel: "error",
      optimizeDeps: { entries: ["tests/fixtures/geomancy-house-fit-browser.jsx"] }, server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
      plugins: [{ name: "geo-fit-fixture", configureServer(vite) {
        let pending: ServerResponse | undefined;
        vite.middlewares.use("/__geo_fit_done", (_req, res) => { pending?.end(); pending = undefined; res.end("ok"); });
        vite.middlewares.use("/__geo_fit", (_req, res) => {
          pending = res;
          const finish = `<script>(()=>{const out=globalThis["document"].getElementById("result");let sent=false;
            const signal=()=>{if(!sent&&out.textContent){sent=true;fetch("/__geo_fit_done");}};
            new MutationObserver(signal).observe(out,{childList:true,subtree:true,characterData:true});signal();})();</script>`;
          res.setHeader("Content-Type", "text/html; charset=utf-8"); res.write(fixture.replace("</body>", finish + "</body>"));
        });
      } }] });
    await server.listen();
    await server.environments.client.transformRequest("/tests/fixtures/geomancy-house-fit-browser.jsx");
    await server.environments.client.waitForRequestsIdle();
    const address = server.httpServer!.address();
    if (!address || typeof address === "string") throw new Error("Vite did not open a TCP port");
    origin = `http://127.0.0.1:${address.port}`;
  }, 60000);
  afterAll(async () => {
    await server?.close();
    if (cacheDirectory && existsSync(cacheDirectory)) {
      const root = process.platform === "win32" ? realpathSync(resolve("node_modules")) : realpathSync(tmpdir());
      const actual = realpathSync(cacheDirectory);
      if (dirname(actual) !== root || !basename(actual).startsWith("xuanyu-geo-fit-vite-")) throw new Error("Unexpected cache path: " + actual);
      rmSync(actual, { recursive: true, force: true });
    }
  });
  it("缩放随栏宽和可用高度变化，原尺寸与适配模式可往返切换", async () => {
    const { stdout } = await execFileAsync(browser!, ["--headless", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
      "--window-size=900,900", "--dump-dom", `${origin}/__geo_fit`], { timeout: 120000, maxBuffer: 5_000_000 });
    const value = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
    if (!value) throw new Error("Chromium did not finish fixture: " + stdout.slice(-1000));
    const result = JSON.parse(value);
    if (result.error) throw new Error(result.error);
    expect(result.button).toBe(true);
    for (const item of [result.initial.square, result.initial.north, result.initial.medieval, result.fitted, result.resized]) {
      expect(item.board).toBeLessThanOrEqual(item.region + 1);
      expect(item.left).toBeGreaterThanOrEqual(-1);
      expect(item.right).toBeGreaterThanOrEqual(-1);
      expect(item.bottom).toBeGreaterThanOrEqual(-1);
    }
    expect(result.resized.board).toBeGreaterThan(result.fitted.board + 100);
    expect(result.outside).toEqual([]);
    expect(result.full.scroll).toBeGreaterThan(result.full.client + 100);
    expect(result.bounded.board).toBeLessThan(416);
    expect(result.taller.board).toBeGreaterThan(480);
    for (const item of [result.bounded, result.taller, result.restored]) {
      expect(item.board).toBeLessThanOrEqual(item.region + 1);
      expect(Math.abs(item.boardHeight - item.regionHeight)).toBeLessThanOrEqual(1);
    }
    expect(result.boundedFull.board).toBe(416);
    expect(result.boundedFull.boardHeight).toBe(416);
    expect(result.boundedFull.regionHeight).toBeLessThan(result.boundedFull.boardHeight);
    expect(result.narrowWheel.tableRows).toBe(12);
    expect(result.narrowWheel.horizontalOverflow).toBeLessThanOrEqual(1);
  }, 130000);
});
