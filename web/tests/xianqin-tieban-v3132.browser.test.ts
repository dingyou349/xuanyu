import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import type { ServerResponse } from "node:http";
import { promisify } from "node:util";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const cache = join(process.env.LOCALAPPDATA ?? "", "ms-playwright");
const shells = existsSync(cache) ? readdirSync(cache).filter((name) => name.startsWith("chromium_headless_shell-")).sort().reverse().map((name) => join(cache, name, "chrome-headless-shell-win64", "chrome-headless-shell.exe")) : [];
const browser = [process.env.CHROME_HEADLESS_SHELL, ...shells, "/usr/bin/chromium-headless-shell"].find((path): path is string => !!path && existsSync(path));
const run = promisify(execFile);
let server: ViteDevServer, origin = "", cacheDirectory = "";
let desktop: any, mobile: any;

async function capture(size: string) {
  const { stdout } = await run(browser!, ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run", `--window-size=${size}`, "--dump-dom", `${origin}/__v3132_fixture`], { timeout: 90000, maxBuffer: 12_000_000 });
  const raw = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!raw) throw new Error("Browser fixture did not complete: " + stdout.slice(-800));
  const value = JSON.parse(raw.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (value.error) throw new Error(value.error);
  return value;
}

describe.skipIf(!browser)("演禽和铁板页面在 Chromium 中显示新版结果", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".v3132-xq-tieban-vite-"));
    server = await createServer({ cacheDir: cacheDirectory, configFile: "vite.config.ts", logLevel: "error", clearScreen: false,
      optimizeDeps: { entries: ["tests/fixtures/xianqin-tieban-v3132-browser.jsx"] },
      server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
      plugins: [{ name: "v3132-fixture", configureServer(vite) {
        let pending: ServerResponse | undefined;
        vite.middlewares.use("/__v3132_done", (_req, res) => { pending?.end(); pending = undefined; res.end("ok"); });
        vite.middlewares.use("/__v3132_fixture", (_req, res) => {
          pending = res;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><body><div id="fixture"></div><output id="result"></output><script>const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__v3132_done")}}).observe(out,{childList:true,subtree:true,characterData:true});</script><script type="module" async src="/tests/fixtures/xianqin-tieban-v3132-browser.jsx"></script></body></html>`);
        });
      } }],
    });
    await server.listen();
    await server.environments.client.transformRequest("/tests/fixtures/xianqin-tieban-v3132-browser.jsx");
    await server.environments.client.waitForRequestsIdle();
    const addr = server.httpServer!.address();
    if (!addr || typeof addr === "string") throw new Error("Vite did not open a TCP port");
    origin = `http://127.0.0.1:${addr.port}`;
    desktop = await capture("1280,800"); mobile = await capture("390,844");
  }, 240000);
  afterAll(async () => {
    await server?.close();
    if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules"))), actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".v3132-xq-tieban-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, { recursive: true });
  });
  it("两种主题与桌面、手机布局均展示数据并传递真实输入", () => {
    for (const sample of [desktop, mobile]) for (const theme of [sample.ink, sample.paper]) {
      expect(theme.tieban.core).toBe(true); expect(theme.tieban.palace).toBe(true);
      expect(theme.tieban.recalculation.options.fatherBirthYear).toBe(1960);
      expect(theme.tieban.recalculation.gender).toBe("female");
      expect(theme.tieban.input.left).toBeGreaterThanOrEqual(-1); expect(theme.tieban.input.right).toBeLessThanOrEqual(sample.width + 1);
      expect(theme.tieban.bodyWidth).toBeLessThanOrEqual(sample.width + 1);
      expect(theme.xianqin.stars).toBe(true); expect(theme.xianqin.limits).toBe(true);
      expect(theme.xianqin.request.params.gender).toBe("female");
      expect(theme.xianqin.bodyWidth).toBeLessThanOrEqual(sample.width + 1);
    }
  });
  it("演禽十二宫铺满桌面中栏，手机默认盘面适合屏幕", () => {
    for (const theme of [desktop.ink, desktop.paper]) {
      const { board, middle, palaceCount, compact } = theme.palaceLayout;
      expect(palaceCount).toBe(12);
      expect(Math.abs(board.height - middle.height)).toBeLessThanOrEqual(1);
      expect(Math.abs(board.width - middle.width)).toBeLessThanOrEqual(1);
      expect(compact.heightDifference).toBeLessThanOrEqual(1);
      expect(compact.overwideFooters).toBe(0);
    }
    for (const theme of [mobile.ink, mobile.paper]) {
      expect(theme.palaceLayout.palaceCount).toBe(12);
      expect(theme.palaceLayout.board.width).toBeLessThanOrEqual(mobile.width + 1);
    }
  });
});
