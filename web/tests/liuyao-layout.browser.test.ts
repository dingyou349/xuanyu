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

async function capture(size: string) {
  const { stdout } = await run(browser!, ["--headless", "--disable-gpu", "--disable-background-networking", "--no-first-run",
    `--window-size=${size}`, "--dump-dom", `${origin}/__liuyao_layout`], { timeout: 120000, maxBuffer: 12_000_000 });
  const data = stdout.match(/<output id="result">([^<]+)<\/output>/)?.[1];
  if (!data) throw new Error("六爻布局测试未完成: " + stdout.slice(-1000));
  const result = JSON.parse(data.replaceAll("&quot;", '"').replaceAll("&amp;", "&"));
  if (result.error) throw new Error(result.error);
  return result;
}

function expectCompleteBoard(result: {
  boardBottom: number;
  chartViewportBottom: number;
  stageVerticalOverflow: number;
  hexagrams: Array<{
    rows: number;
    left: number;
    top: number;
    right: number;
    bottom: number;
    bars: Array<{ left: number; width: number }>;
    badges: Array<{ left: number; width: number; label: string }>;
    textOverflow: number[];
  }>;
}) {
  const [ben, bian, fu, hu] = result.hexagrams;
  expect(result.hexagrams.map(card => card.rows)).toEqual([6, 6, 6, 6]);
  expect.soft(result.boardBottom).toBeLessThanOrEqual(result.chartViewportBottom + 1);
  expect.soft(result.stageVerticalOverflow).toBeLessThanOrEqual(1);
  expect(bian.top).toBeCloseTo(ben.top);
  expect(fu.top).toBeGreaterThan(ben.bottom);
  expect(hu.top).toBeCloseTo(fu.top);
  expect(fu.left).toBeCloseTo(ben.left);
  expect(hu.left).toBeCloseTo(bian.left);
  expect(bian.left).toBeGreaterThan(ben.right);
  for (const card of result.hexagrams) {
    const first = card.bars[0];
    expect.soft(first.width).toBeGreaterThanOrEqual(24);
    expect.soft(Math.max(...card.bars.map(bar => Math.abs(bar.left - first.left)))).toBeLessThanOrEqual(1);
    expect.soft(Math.max(...card.bars.map(bar => Math.abs(bar.width - first.width)))).toBeLessThanOrEqual(1);
    expect(card.badges.map(badge => badge.label).sort()).toEqual(["世", "应"]);
    expect.soft(Math.abs(card.badges[0].left - card.badges[1].left)).toBeLessThanOrEqual(1);
    expect.soft(Math.min(...card.badges.map(badge => badge.width))).toBeGreaterThanOrEqual(14);
    expect.soft(Math.max(...card.textOverflow)).toBeLessThanOrEqual(1);
  }
}

describe.skipIf(!browser)("六爻工作台在真实浏览器中", () => {
  beforeAll(async () => {
    cacheDirectory = mkdtempSync(join(resolve(process.cwd(), "node_modules"), ".liuyao-layout-vite-"));
    server = await createServer({ cacheDir: cacheDirectory, configFile: "vite.config.ts", logLevel: "error", clearScreen: false,
      server: { host: "127.0.0.1", port: 0, hmr: false, watch: null }, plugins: [{ name: "liuyao-layout-fixture", configureServer(vite) {
        let pending: ServerResponse | undefined;
        vite.middlewares.use("/api", (_req, res) => { res.statusCode = 503; res.end("Synthetic fixture: API unavailable"); });
        vite.middlewares.use("/__liuyao_layout_done", (_req, res) => { pending?.end(); pending = undefined; res.end("ok"); });
        vite.middlewares.use("/__liuyao_layout", (_req, res) => {
          pending = res;
          res.setHeader("Content-Type", "text/html; charset=utf-8");
          res.write(`<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><div id="root"></div><output id="result"></output>
            <script>const out=globalThis["document"].getElementById("result");let sent=false;new MutationObserver(()=>{if(!sent&&out.textContent){sent=true;fetch("/__liuyao_layout_done")}}).observe(out,{childList:true,subtree:true,characterData:true});globalThis.addEventListener("error",e=>out.textContent=JSON.stringify({error:e.message}));globalThis.addEventListener("unhandledrejection",e=>out.textContent=JSON.stringify({error:String(e.reason)}));</script>
            <script>import("/tests/fixtures/liuyao-layout-browser.tsx").catch(e=>out.textContent=JSON.stringify({error:String(e)}));</script></body></html>`);
        });
      }}] });
    await server.listen();
    const addr = server.httpServer!.address();
    if (!addr || typeof addr === "string") throw new Error("Vite did not open a TCP port");
    origin = `http://127.0.0.1:${addr.port}`;
  }, 30000);
  afterAll(async () => {
    await server?.close();
    if (!cacheDirectory || !existsSync(cacheDirectory)) return;
    const parent = resolve(realpathSync(resolve(process.cwd(), "node_modules"))), actual = resolve(realpathSync(cacheDirectory));
    if (dirname(actual) !== parent || !basename(actual).startsWith(".liuyao-layout-vite-")) throw new Error("Unexpected cache path: " + actual);
    rmSync(actual, { recursive: true });
  });

  it.each(["1024,768", "1280,720", "1460,884", "2200,1000"])("桌面 %s 四卦铺满中栏，页签不被内容遮挡", async size => {
    const result = await capture(size);
    expect(result.viewportWidth).toBe(Number(size.split(",")[0]));
    expect(result.headerPresent).toBe(false);
    expect(result.workspace.left - (result.main.left + result.mainPadding.left)).toBeLessThanOrEqual(12);
    expect(result.main.right - result.mainPadding.right - result.workspace.right).toBeLessThanOrEqual(12);
    expect(result.deck.right).toBeLessThanOrEqual(result.workspace.right + 1);
    expect(result.stageOverflow).toBeLessThanOrEqual(1);
    expectCompleteBoard(result);
    expect.soft(result.chartViewportBottom - result.boardBottom).toBeLessThanOrEqual(2);
    for (const card of result.hexagrams) {
      expect.soft(card.bottom - card.lastRowBottom).toBeLessThanOrEqual(16);
    }
    if (size === "2200,1000") {
      expect.soft(result.yaoFontSize).toBeGreaterThanOrEqual(13);
      expect.soft(result.hexagrams[0].bars[0].height).toBeGreaterThanOrEqual(9);
    }
    expect(result.railOverflow).toBeLessThanOrEqual(1);
    expect(result.castLabelOverflow).toHaveLength(9);
    expect(Math.max(...result.castLabelOverflow)).toBeLessThanOrEqual(1);
    expect(result.timeStep.width).toBeGreaterThanOrEqual(64);
    expect(result.coinButtons).toHaveLength(4);
    expect(Math.max(...result.coinButtons.map((button: { top: number }) => button.top)) -
      Math.min(...result.coinButtons.map((button: { top: number }) => button.top))).toBeLessThanOrEqual(1);
    expect(Math.max(...result.coinButtons.map((button: { height: number }) => button.height))).toBeLessThanOrEqual(36);
    expect(result.tabsOverflow).toBeLessThanOrEqual(1);
    expect(result.lastHit).toBe(true);
    expect(result.tabs.height).toBeGreaterThanOrEqual(34);
    expect(result.tabs.bottom).toBeLessThanOrEqual(result.panel.top + 1);
    expect(result.firstHit).toBe(true);
    expect(result.scrollDelta).toBeGreaterThan(0);
    expect(result.scrollOnTabChange).toBe(0);
    expect(result.railDelta).toBeGreaterThan(0);
    expect(result.deckAfterRail).toBe(0);
    expect(result.railAfterDeck).toBe(0);
    expect(result.globalScroll).toBe(0);
    expect(result.documentHeight).toBeLessThanOrEqual(result.viewportHeight + 1);
    expect(Math.abs(result.stageAfter.top - result.stageBefore.top)).toBeLessThanOrEqual(1);
    expect(result.cardBackdrop).toBe("none");
    expect(result.toolbarBackdrop).toBe("none");
    expect(result.frameBackground).toBe("none");
    for (const filter of result.filterSvgs) expect([filter.width, filter.height]).toEqual([0, 0]);
    expect(result.hitAfterScroll).toBe(true);
    expect(result.settingsHeight).toBeGreaterThan(300);
    expect(result.settingsControlHit).toBe(true);
    expect(Math.abs(result.tabAfterScroll.top - result.firstTab.top)).toBeLessThanOrEqual(1);
    expect(result.scriptureTabsStacked).toBe(true);
    expect(result.selected).toBe("true");
    expect(result.selectedPanel).toBe(true);
  }, 120000);

  it.each(["360,780", "390,844"])("手机 %s 一屏展示四卦，页签可切换", async size => {
    const result = await capture(size);
    expect(result.viewportWidth).toBe(Number(size.split(",")[0]));
    expect(result.headerPresent).toBe(false);
    expect(result.pageWidth).toBeLessThanOrEqual(result.viewportWidth + 1);
    expect(result.stageOverflow).toBeLessThanOrEqual(1);
    expectCompleteBoard(result);
    expect(result.phoneDialogOpen).toBe(true);
    expect(result.tabs.height).toBeGreaterThanOrEqual(44);
    expect(result.tabsOverflow).toBeLessThanOrEqual(1);
    expect(result.lastHit).toBe(true);
    expect(result.scrollDelta).toBeGreaterThan(0);
    expect(Math.abs(result.tabsAfterDetailsScroll.top - result.tabs.top)).toBeLessThanOrEqual(2);
    expect(result.hitAfterScroll).toBe(true);
    expect(result.scrollOnTabChange).toBe(0);
    expect(result.firstHit).toBe(true);
    expect(result.scriptureTabsStacked).toBe(true);
    expect(result.selected).toBe("true");
    expect(result.selectedPanel).toBe(true);
    expect(result.phoneDialogClosed).toBe(true);
    expect(result.phoneFocusRestored).toBe(true);
  }, 120000);
});
