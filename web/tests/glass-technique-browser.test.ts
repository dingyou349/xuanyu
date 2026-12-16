import { execFile } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import type { ServerResponse } from "node:http";
import { basename, dirname, join, resolve, sep } from "node:path";
import { promisify } from "node:util";
import { createServer, type ViteDevServer } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const browser = [process.env.CHROME_HEADLESS_SHELL, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/usr/bin/chromium-headless-shell"].find((path): path is string => !!path && existsSync(path));
const execFileAsync = promisify(execFile);
let server: ViteDevServer, origin = "", profile = "", cacheDirectory = "";
let desktop: Record<string, any>, mobile: Record<string, any>, accessible: Record<string, any>;
const fixture = `<!doctype html><html><head><meta charset="utf-8"></head><body><div id="app"></div><output id="result"></output><script>import("/tests/fixtures/glass-technique-browser.tsx").catch(error => { globalThis["document"].querySelector("#result").textContent = JSON.stringify({error: String(error)}); });</script></body></html>`;
const mobileFixture = readFileSync(resolve("tests/fixtures/glass-technique-mobile.html"), "utf8");
async function capture(extra: string[] = [], mobile = false) {
  const { stdout, stderr } = await execFileAsync(browser!, ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run", "--no-default-browser-check", `--user-data-dir=${profile}`, "--window-size=1280,800", "--dump-dom", ...extra, `${origin}/${mobile ? "__glass_technique_mobile" : "__glass_technique"}`], { timeout: 45000, maxBuffer: 3_000_000 });
  const text = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!text) throw Error("Browser fixture did not finish: " + stdout.slice(-1500) + " stderr: " + stderr.slice(-5000));
  const parsed = JSON.parse(text.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (parsed.error) throw Error(parsed.error + " " + parsed.stack);
  return parsed;
}
describe.skipIf(!browser)("technique glass in Chromium", () => {
  beforeAll(async () => {
    profile = mkdtempSync(join(tmpdir(), "xuanyu-glass-technique-"));
    const cacheRoot = process.platform === "win32" ? realpathSync(resolve("node_modules")) : realpathSync(tmpdir());
    cacheDirectory = mkdtempSync(join(cacheRoot, "xuanyu-technique-vite-"));
    server = await createServer({ cacheDir: cacheDirectory, configFile: "vite.config.ts", logLevel: "error", clearScreen: false,
      optimizeDeps: { entries: ["tests/fixtures/glass-technique-browser.tsx"], include: ["lunar-javascript", "use-sync-external-store/shim"] }, server: { host: "127.0.0.1", port: 0, hmr: false, watch: null },
      plugins: [{ name: "glass-technique-fixture", configureServer(vite) {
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
        vite.middlewares.use("/__glass_technique_mobile", (_req, res) => serve("mobile", mobileFixture, res));
        vite.middlewares.use("/__glass_technique", (_req, res) => serve("main", fixture, res));
      } }] });
    await server.listen();
    await server.environments.client.transformRequest("/tests/fixtures/glass-technique-browser.tsx");
    await server.environments.client.waitForRequestsIdle();
    const address = server.httpServer!.address();
    if (!address || typeof address === "string") throw Error("No test port");
    origin = `http://127.0.0.1:${address.port}`;
    desktop = await capture();
    mobile = await capture([], true);
    accessible = await capture(["--force-high-contrast"]);
  }, 240000);
  afterAll(async () => {
    const http = server?.httpServer;
    if (http && "closeAllConnections" in http) http.closeAllConnections();
    await server?.close();
    if (cacheDirectory && existsSync(cacheDirectory)) {
      const root = process.platform === "win32" ? realpathSync(resolve("node_modules")) : realpathSync(tmpdir());
      const actual = realpathSync(cacheDirectory);
      if (dirname(actual) !== root || !basename(actual).startsWith("xuanyu-technique-vite-")) throw Error("Unexpected test cache: " + actual);
      rmSync(actual, { recursive: true, force: true });
    }
    if (profile) {
      const base = resolve(realpathSync(tmpdir())), actual = resolve(realpathSync(profile));
      if (actual.startsWith(base + sep) && actual.slice(base.length + 1).startsWith("xuanyu-glass-technique-")) rmSync(actual, { recursive: true, force: true });
    }
  }, 30000);
  it("keeps input surfaces solid and theme-aware through scrolling and theme changes", () => {
    for (const result of [desktop, mobile]) {
      for (const state of [result.ink, result.scrolled, result.resumed, result.xuan, result.snow]) {
        expect(state.inputBackground, `${state.viewport}px`).toMatch(/^rgb\(/);
        expect(state.inputBackground).toBe(state.surface);
        expect(state.backdropFilter).toBe("none");
        expect(state.canvases).toBe(0);
      }
      expect(new Set([result.ink.inputBackground, result.xuan.inputBackground, result.snow.inputBackground]).size).toBe(3);
      expect(result.scrolled.form.top).toBeLessThan(result.ink.form.top);
      expect(result.offscreen.scroll).toBeGreaterThan(500);
      expect(result.offscreen.form.bottom).toBeLessThan(result.scrolled.form.top);
      expect(result.resumed.form.top).toBeCloseTo(result.ink.form.top, 0);
    }
  });
  it("preserves form controls and viewport-fixed descendants", () => {
    expect(mobile.ink.viewport).toBe(390);
    for (const result of [desktop, mobile]) {
      expect(result.focused).toBe(true);
      expect(result.popupState.open).toBe(true);
      expect(result.popupState.inForm).toBe(false);
      expect(result.escaped, JSON.stringify(result.escapeDetails)).toBe(true);
      expect(result.manualOpen).toBe(true);
      expect([result.profiles, result.dates, result.cities]).toEqual([1, 1, 1]);
      expect(result.submitted).toMatchObject({ latitude: "0", "option.secondLatitude": "12" });
      expect(result.ink.filter).toBe("none");
      expect(result.ink.backdropFilter).toBe("none");
      expect(result.ink.transform).toBe("none");
      expect(result.probeBefore.left).toBeCloseTo(15, 0);
      expect(result.probeBefore.top).toBeCloseTo(24, 0);
      expect(result.probeAfter.left).toBeCloseTo(result.probeBefore.left, 0);
      expect(result.probeAfter.top).toBeCloseTo(result.probeBefore.top, 0);
    }
    expect(mobile.actionBefore.position).toBe("fixed");
    expect(mobile.actionAfter.position).toBe("fixed");
    expect(mobile.actionAfter.rect.top).toBeCloseTo(mobile.actionBefore.rect.top, 0);
    expect(mobile.actionBefore.hit).toBe(true);
    expect(mobile.actionAfter.hit).toBe(true);
  });
  it("keeps the opaque form and native submission usable in forced colors", () => {
    expect(accessible.highContrast).toBe(true);
    expect(accessible.ink.inputBackground).toMatch(/^rgb\(/);
    expect(accessible.ink.backdropFilter).toBe("none");
    expect(accessible.ink.canvases).toBe(0);
    expect(accessible.submitted).toMatchObject({ latitude: "0", "option.secondLatitude": "12" });
  });
});
