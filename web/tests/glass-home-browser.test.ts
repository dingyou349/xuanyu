import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import type { ServerResponse } from "node:http";
import { basename, dirname, join, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { contrastRatio } from "../../shared/design/tokens";

const browser = [process.env.CHROME_HEADLESS_SHELL, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/chromium-headless-shell"].find((path): path is string => !!path && existsSync(path));
const execFileAsync = promisify(execFile);
let server: ViteDevServer, origin = "";
let profile = "", cacheDirectory = "", ordinary: Record<string, any>, accessible: Record<string, any>, mobile: Record<string, any>;
const fixture = `<!doctype html><html><head><meta charset="utf-8"></head><body><div id="app" data-fixture-stage="loading"></div><output id="result"></output><script>import("/tests/fixtures/glass-home-browser.tsx").catch(error => { globalThis["document"].querySelector("#result").textContent = JSON.stringify({error: String(error)}); });</script></body></html>`;
const mobileFixture = readFileSync(resolve("tests/fixtures/glass-home-mobile.html"), "utf8");
async function capture(extra: string[] = [], width = 1280) {
  // Chromium can miss a fixture response during a cold Vite transform on a
  // heavily loaded machine. Retry only an empty fixture; assertion or runtime
  // errors are still reported immediately.
  let empty = "";
  for (let attempt = 0; attempt < 2; attempt++) {
    const { stdout, stderr } = await execFileAsync(browser!, ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run", "--no-default-browser-check", `--user-data-dir=${profile}`, `--window-size=${width},800`, "--dump-dom", "--timeout=45000", ...extra, `${origin}/${width === 320 ? "__glass_mobile" : "__glass_home"}`], { timeout: 60000, maxBuffer: 3_000_000 });
    const text = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
    if (!text) { empty = `stage: ${stdout.match(/data-fixture-stage="([^"]+)"/)?.[1]}, DOM: ${stdout.slice(-1500)}, stderr: ${stderr.slice(-2500)}`; continue; }
    const parsed = JSON.parse(text.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
    if (parsed.error) throw Error(parsed.error + " " + parsed.stack);
    return parsed;
  }
  throw Error("Browser fixture did not finish: " + empty);
}

function rgbToHex(color: string) {
  const channels = color.match(/^rgb\((\d+), (\d+), (\d+)\)$/)?.slice(1);
  if (!channels) throw new Error(`Expected an opaque RGB color, received ${color}`);
  return `#${channels.map(channel => Number(channel).toString(16).padStart(2, "0")).join("")}`;
}
describe.skipIf(!browser)("home glass in Chromium", () => {
  beforeAll(async () => {
    profile = mkdtempSync(join(tmpdir(), "horosa-glass-home-"));
    const cacheRoot = process.platform === "win32" ? realpathSync(resolve("node_modules")) : realpathSync(tmpdir());
    cacheDirectory = mkdtempSync(join(cacheRoot, "horosa-home-vite-"));
    server = await createServer({ cacheDir: cacheDirectory, configFile: "vite.config.ts", logLevel: "error", clearScreen: false,
      optimizeDeps: { entries: ["tests/fixtures/glass-home-browser.tsx"], include: ["lunar-javascript", "use-sync-external-store/shim"] }, server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
      plugins: [{ name: "glass-home-fixture", configureServer(vite) {
        const pending = new Map<string, ServerResponse>();
        vite.middlewares.use("/__glass_done", (req, res) => {
          const key = new URL(req.url || "", "http://localhost").searchParams.get("key") || "";
          pending.get(key)?.end(); pending.delete(key); res.end("ok");
        });
        const serve = (key: string, html: string, res: ServerResponse) => {
          pending.set(key, res);
          const finish = `<script>(() => { const output = globalThis["document"].querySelector("#result"); let sent = false;
            const signal = () => { if (!sent && output.textContent) { sent = true; fetch("/__glass_done?key=" + key); } };
            new MutationObserver(signal).observe(output, {childList:true, subtree:true, characterData:true}); signal(); })();</script>`;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(html.replace("</body>", finish.replace("+ key", "+ " + JSON.stringify(key)) + "</body>"));
        };
        vite.middlewares.use("/__glass_mobile", (_req, res) => serve("mobile", mobileFixture, res));
        vite.middlewares.use("/__glass_home", (_req, res) => serve("main", fixture, res));
      } }] });
    await server.listen();
    // The fixture imports the real shell and its CSS. Finish Vite's static
    // transforms before Chrome's virtual clock starts, including under load.
    await server.environments.client.transformRequest("/tests/fixtures/glass-home-browser.tsx");
    await server.environments.client.waitForRequestsIdle();
    const address = server.httpServer!.address();
    if (!address || typeof address === "string") throw Error("No test port");
    origin = `http://127.0.0.1:${address.port}`;
    ordinary = await capture();
    accessible = await capture(["--force-high-contrast"]);
    mobile = await capture([], 320);
  }, 180000);
  afterAll(async () => {
    const http = server?.httpServer;
    if (http && "closeAllConnections" in http) http.closeAllConnections();
    await server?.close();
    if (cacheDirectory && existsSync(cacheDirectory)) {
      const root = process.platform === "win32" ? realpathSync(resolve("node_modules")) : realpathSync(tmpdir());
      const actual = realpathSync(cacheDirectory);
      if (dirname(actual) !== root || !basename(actual).startsWith("horosa-home-vite-")) throw Error("Unexpected test cache: " + actual);
      rmSync(actual, { recursive: true, force: true });
    }
    if (profile) {
      const base = resolve(realpathSync(tmpdir()));
      const actual = resolve(realpathSync(profile));
      if (actual.startsWith(base + sep) && actual.slice(base.length + 1).startsWith("horosa-glass-home-")) rmSync(actual, { recursive: true, force: true });
    }
  }, 30000);
  it("uses distinct opaque surfaces with readable text and actions in all three appearances", () => {
    const themes = ["ink", "xuan", "snow"];
    for (const result of [ordinary, mobile]) {
      expect(new Set(themes.map(name => result[name].background)).size).toBe(3);
      for (const name of themes) {
        const hero = result[name];
        expect(hero.blur, name).toBe("none");
        expect(hero.canvases, name).toBe(0);
        expect(hero.rings[1].width, name).toBeGreaterThan(hero.rings[0].width);
        for (const ring of hero.rings) {
          expect(ring.border, name).toBe("solid");
          expect(ring.pointer, name).toBe("none");
        }
        for (const color of hero.textColors) for (const background of [hero.background, hero.gradientEnd]) {
          expect(contrastRatio(rgbToHex(color), rgbToHex(background)), name).toBeGreaterThanOrEqual(4.5);
        }
        for (const control of hero.controls) {
          expect(contrastRatio(rgbToHex(control.color), rgbToHex(control.background)), name).toBeGreaterThanOrEqual(4.5);
        }
        if (result === mobile) {
          for (const color of hero.almanac.colors) {
            expect(contrastRatio(rgbToHex(color), rgbToHex(hero.almanac.background)), name).toBeGreaterThanOrEqual(4.5);
          }
        }
      }
    }
  });
  it("keeps the title readable and controls within the hero across widths and themes", () => {
    expect(mobile.ink.viewport).toBe(320);
    for (const name of ["ink", "xuan", "snow"]) {
      expect(ordinary[name].titleLines, name).toEqual(["以星为镜，知时而行。"]);
      expect(mobile[name].titleLines.at(-1).length, name).toBeGreaterThan(2);
      expect(mobile[name].scrollWidth, name).toBeLessThanOrEqual(mobile[name].viewport);
      for (const control of mobile[name].controls) {
        expect(control.left).toBeGreaterThanOrEqual(mobile[name].hero.left - 1);
        expect(control.right).toBeLessThanOrEqual(mobile[name].hero.right + 1);
      }
    }
  });
  it("retains focus and actual click actions across viewport and accessibility settings", () => {
    for (const result of [ordinary, mobile, accessible]) {
      expect(result.focused).toBe(true);
      expect([result.browseCalls, result.quickCastCalls]).toEqual([1, 1]);
    }
  });
  it("falls back to an opaque reading surface with forced colors", () => {
    expect(accessible.highContrast).toBe(true);
    for (const name of ["ink", "xuan", "snow"]) {
      const hero = accessible[name];
      expect(hero.canvases, name).toBe(0);
      expect(hero.image, name).toBe("none");
      expect(hero.blur, name).toBe("none");
      expect(contrastRatio(rgbToHex(hero.titleColor), rgbToHex(hero.background)), name).toBeGreaterThanOrEqual(4.5);
    }
  });
});
