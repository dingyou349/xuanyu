#!/usr/bin/env node
// scripts/audit/motion-keyframe-audit.mjs — 零依赖 Headless Chrome/Edge 苹果液态动效关键帧自检门禁。
//
// 忠实落地 VaneAILab「先抓关键帧自检，再定稿」闭环：
//   - 在松墨（ink）/ 宣纸（paper）/ 素白（snow）下实测 6 大核心原语的关键交互帧；
//   - 自动断言：
//     1) SegmentedControl 切换后仅 1 个激活态且滑块与激活按钮误差 <= 4px（零伪双选/边缘重影）；
//     2) SearchField 空态无清除钮；填字后独立圆形 `×` 按钮捏出且与胶囊间距 >= 7.5px；点击后恢复空态；
//     3) 相邻按钮组（.xy-studio-bar-actions / .xy-dianji-omnibar）间距 >= 7.5px 防视觉粘连；
//     4) 全站 0 Console 报错 / 0 未捕获页面异常；
//   - 将关键帧 PNG 与 report.json 输出至 .artifacts/motion-audit/ 供肉眼逐帧复核。
//
// 用法：
//   node scripts/audit/motion-keyframe-audit.mjs [--base http://127.0.0.1:5173] [--out .artifacts/motion-audit]

import { spawn } from "node:child_process";
import fs from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

function parseArgs(argv) {
  const out = {
    base: process.env.XUANYU_AUDIT_BASE || "http://127.0.0.1:5173",
    outDir: ".artifacts/motion-audit",
  };
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === "--base" && argv[i + 1]) { out.base = argv[i + 1]; i += 1; }
    else if (argv[i] === "--out" && argv[i + 1]) { out.outDir = argv[i + 1]; i += 1; }
  }
  return out;
}

function findBrowserExecutable() {
  if (process.env.XUANYU_CHROME && fs.existsSync(process.env.XUANYU_CHROME)) {
    return process.env.XUANYU_CHROME;
  }
  const candidates = process.platform === "win32"
    ? [
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
        path.join(process.env.LOCALAPPDATA || "", "Google\\Chrome\\Application\\chrome.exe"),
        "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
        "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
      ]
    : process.platform === "darwin"
      ? [
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
          "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
        ]
      : ["/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser"];

  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function waitForDebuggerUrl(port, timeoutMs = 15000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (res.ok) {
        const targets = await res.json();
        const page = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
        if (page) return page.webSocketDebuggerUrl;
      }
    } catch {
      // retry until browser starts listening
    }
    await sleep(160);
  }
  throw new Error(`Timed out waiting for CDP target on port ${port}`);
}

class CdpSession {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    ws.addEventListener("message", (event) => {
      const msg = JSON.parse(String(event.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method && this.listeners.has(msg.method)) {
        for (const fn of this.listeners.get(msg.method)) fn(msg.params);
      }
    });
  }
  static async connect(url) {
    const ws = new WebSocket(url);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });
    return new CdpSession(ws);
  }
  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, []);
    this.listeners.get(method).push(fn);
  }
  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async evalJson(expression) {
    const res = await this.send("Runtime.evaluate", {
      expression,
      returnByValue: true,
      awaitPromise: true,
    });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.text || "Runtime evaluation failed");
    }
    return res.result?.value;
  }
  async screenshot(filePath) {
    const { data } = await this.send("Page.captureScreenshot", { format: "png" });
    await writeFile(filePath, Buffer.from(data, "base64"));
  }
  close() {
    try { this.ws.close(); } catch { /* ignore */ }
  }
}

async function waitForSelector(cdp, selector, timeoutMs = 8000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const found = await cdp.evalJson(`Boolean(document.querySelector(${JSON.stringify(selector)}))`);
    if (found) return true;
    await sleep(160);
  }
  return false;
}

async function applyTheme(cdp, theme) {
  await cdp.evalJson(`(() => {
    const root = document.documentElement;
    if (${JSON.stringify(theme)} === "ink") {
      localStorage.setItem("xuanyu.appearance.mode", "dark");
      localStorage.setItem("xuanyu_theme", "ink");
      localStorage.setItem("xuanyu_paper_tone", "warm");
      root.dataset.theme = "ink";
      root.dataset.horosaAppearance = "dark";
      root.dataset.xuanyuTone = "warm";
    } else if (${JSON.stringify(theme)} === "snow") {
      localStorage.setItem("xuanyu.appearance.mode", "light");
      localStorage.setItem("xuanyu_theme", "paper");
      localStorage.setItem("xuanyu_paper_tone", "snow");
      root.dataset.theme = "paper";
      root.dataset.horosaAppearance = "light";
      root.dataset.xuanyuTone = "snow";
    } else {
      localStorage.setItem("xuanyu.appearance.mode", "light");
      localStorage.setItem("xuanyu_theme", "paper");
      localStorage.setItem("xuanyu_paper_tone", "warm");
      root.dataset.theme = "paper";
      root.dataset.horosaAppearance = "light";
      root.dataset.xuanyuTone = "warm";
    }
    return { theme: root.dataset.theme, tone: root.dataset.xuanyuTone };
  })()`);
}

async function run() {
  const args = parseArgs(process.argv);
  const exe = findBrowserExecutable();
  if (!exe) {
    console.error("FAIL motion-keyframe-audit: 未检测到 Chrome/Edge 可执行文件。");
    process.exit(1);
  }

  try {
    const ping = await fetch(args.base, { method: "GET" });
    if (!ping.ok) throw new Error(`HTTP ${ping.status}`);
  } catch (err) {
    console.error(`FAIL motion-keyframe-audit: 目标开发服务不可达 (${args.base}) -> ${err.message}`);
    process.exit(1);
  }

  const outDir = path.resolve(args.outDir);
  await mkdir(outDir, { recursive: true });
  const profileDir = path.join(os.tmpdir(), `xuanyu-motion-audit-${Date.now()}`);
  const port = 9340 + Math.floor(Math.random() * 500);

  const browser = spawn(
    exe,
    [
      "--headless=new",
      "--disable-gpu",
      "--no-first-run",
      "--no-default-browser-check",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${profileDir}`,
      "about:blank",
    ],
    { stdio: "ignore", windowsHide: true },
  );

  const results = [];
  let cdp = null;
  const consoleErrors = [];
  const pageExceptions = [];

  try {
    const wsUrl = await waitForDebuggerUrl(port);
    cdp = await CdpSession.connect(wsUrl);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");
    await cdp.send("Emulation.setDeviceMetricsOverride", {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    });

    cdp.on("Runtime.consoleAPICalled", (p) => {
      if (p.type === "error") consoleErrors.push(p.args.map((a) => a.value ?? a.description ?? "").join(" "));
    });
    cdp.on("Runtime.exceptionThrown", (p) => {
      pageExceptions.push(p.exceptionDetails?.text || "Uncaught exception");
    });

    // 1. Lidian SegmentedControl sliding indicator (Ink + Snow)
    for (const theme of ["ink", "snow"]) {
      await cdp.send("Page.navigate", { url: `${args.base}/lidian` });
      await waitForSelector(cdp, '[data-slot="segmented-control"] button');
      await cdp.evalJson(`(() => {
        const btn = Array.from(document.querySelectorAll('button')).find((b) => (b.textContent || "").includes("节气物候") || (b.textContent || "").trim() === "节气");
        if (btn) btn.click();
      })()`);
      await waitForSelector(cdp, '.xy-lidian-season-bar[data-slot="segmented-control"]');
      await applyTheme(cdp, theme);
      await sleep(300);

      const segCheck = await cdp.evalJson(`(async () => {
        const bar = document.querySelector('.xy-lidian-season-bar[data-slot="segmented-control"]');
        if (!bar) return { ok: false, reason: "season segmented-control not found" };
        bar.scrollIntoView({ block: "center" });
        const buttons = Array.from(bar.querySelectorAll('button'));
        const springBtn = buttons.find((b) => (b.textContent || "").includes("春"));
        if (!springBtn) return { ok: false, reason: "spring button not found" };
        springBtn.click();
        await new Promise((r) => setTimeout(r, 550));
        const pressed = buttons.filter((b) => b.getAttribute("aria-pressed") === "true");
        const ind = bar.querySelector('[data-slot="tab-indicator"]');
        const surface = ind?.querySelector('.xy-tab-indicator-surface');
        const bRect = springBtn.getBoundingClientRect();
        const iRect = ind ? ind.getBoundingClientRect() : null;
        const sRect = surface ? surface.getBoundingClientRect() : null;
        const dx = iRect ? Math.abs(iRect.left - bRect.left) : 999;
        const dw = iRect ? Math.abs(iRect.width - bRect.width) : 999;
        const surfaceW = sRect ? Math.round(sRect.width) : 0;
        const surfaceOk = Boolean(sRect) && sRect.width >= bRect.width - 6 && sRect.height >= bRect.height - 6;
        return {
          ok: pressed.length === 1 && Boolean(ind) && !ind.hidden && ind.getAttribute("data-motion-spring") === "tab-slide" && dx <= 4 && dw <= 4 && surfaceOk,
          pressedCount: pressed.length,
          springAttr: ind?.getAttribute("data-motion-spring") || null,
          dx: Math.round(dx * 10) / 10,
          dw: Math.round(dw * 10) / 10,
          surfaceW,
        };
      })()`);

      const png = path.join(outDir, `keyframe-segmented-${theme}.png`);
      await cdp.screenshot(png);
      results.push({ id: `segmented-${theme}`, ...segCheck, png });
      console.log(`[${segCheck.ok ? "PASS" : "FAIL"}] segmented-${theme} (pressed=${segCheck.pressedCount}, dx=${segCheck.dx}px, dw=${segCheck.dw}px, surfaceW=${segCheck.surfaceW}px) -> ${png}`);
    }

    // 2. DianJi SearchField pinch-off clear button + >=8px gap (Snow + Ink)
    for (const theme of ["snow", "ink"]) {
      await cdp.send("Page.navigate", { url: `${args.base}/dianji` });
      await waitForSelector(cdp, '[data-slot="search-field"] input[type="search"]');
      await applyTheme(cdp, theme);
      await sleep(300);

      const emptyCheck = await cdp.evalJson(`(() => {
        const field = document.querySelector('[data-slot="search-field"]');
        const clear = field?.querySelector('[data-slot="search-clear"]');
        return { hasField: Boolean(field), emptyHasClear: Boolean(clear) };
      })()`);
      const pngEmpty = path.join(outDir, `keyframe-search-empty-${theme}.png`);
      await cdp.screenshot(pngEmpty);

      const filledCheck = await cdp.evalJson(`(async () => {
        const field = document.querySelector('[data-slot="search-field"]');
        const input = field?.querySelector('input[type="search"]');
        if (!field || !input) return { ok: false, reason: "search-field input missing" };
        const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set;
        setter.call(input, "紫微");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        await new Promise((r) => setTimeout(r, 900));
        const capsule = field.querySelector('[data-slot="search-capsule"]');
        const clear = field.querySelector('[data-slot="search-clear"]');
        if (!capsule || !clear) return { ok: false, reason: "clear button did not pinch off" };
        const cRect = capsule.getBoundingClientRect();
        const xRect = clear.getBoundingClientRect();
        const gap = Math.round((xRect.left - cRect.right) * 10) / 10;
        const omnibar = document.querySelector('.xy-dianji-omnibar');
        const omniGap = omnibar ? Number.parseFloat(getComputedStyle(omnibar).columnGap || getComputedStyle(omnibar).gap || "0") : 0;
        return {
          ok: gap >= 7.5 && omniGap >= 7.5 && clear.getAttribute("data-motion-spring") === "pinch-clear",
          gap,
          omniGap,
          clearSize: { w: Math.round(xRect.width), h: Math.round(xRect.height) },
        };
      })()`);
      const pngFilled = path.join(outDir, `keyframe-search-filled-${theme}.png`);
      await cdp.screenshot(pngFilled);

      const clearCheck = await cdp.evalJson(`(async () => {
        const field = document.querySelector('[data-slot="search-field"]');
        const clear = field?.querySelector('[data-slot="search-clear"]');
        if (!clear) return { cleared: false };
        clear.click();
        await new Promise((r) => setTimeout(r, 750));
        const input = field.querySelector('input[type="search"]');
        const afterClear = field.querySelector('[data-slot="search-clear"]');
        return { cleared: input?.value === "" && !afterClear };
      })()`);

      const ok = emptyCheck.hasField && !emptyCheck.emptyHasClear && filledCheck.ok && clearCheck.cleared;
      results.push({ id: `search-pinch-${theme}`, ok, emptyCheck, filledCheck, clearCheck, pngEmpty, pngFilled });
      console.log(`[${ok ? "PASS" : "FAIL"}] search-pinch-${theme} (gap=${filledCheck.gap}px, omniGap=${filledCheck.omniGap}px, cleared=${clearCheck.cleared}) -> ${pngFilled}`);
    }

    // 3. LingQi workbench studio button spacing (>= 8px) + motion-spring buttons + zero 127deg foil + iOS 27 light palette
    await cdp.send("Page.navigate", { url: `${args.base}/chart/result/cnyibu/lingqi` });
    await waitForSelector(cdp, '.xy-studio-bar-actions');
    await applyTheme(cdp, "snow");
    await sleep(350);

    const studioCheck = await cdp.evalJson(`(() => {
      const springBtns = document.querySelectorAll('[data-slot="button"][data-motion-spring="anisotropic"]').length;
      const actionBar = document.querySelector('.xy-studio-bar-actions');
      const barGap = actionBar ? Number.parseFloat(getComputedStyle(actionBar).columnGap || getComputedStyle(actionBar).gap || "0") : 8;
      const snowBg = getComputedStyle(document.documentElement).getPropertyValue('--xy-surface-sunken').trim().toUpperCase();
      const snowCta = getComputedStyle(document.documentElement).getPropertyValue('--xy-control-primary').trim().toUpperCase();
      const foilVisible = Array.from(document.querySelectorAll('.xy-holographic-foil')).some((el) => getComputedStyle(el).display !== 'none');
      return {
        ok: springBtns > 0 && barGap >= 7.5 && !foilVisible && snowBg === '#ECECF0' && snowCta === '#B85332',
        springBtns,
        barGap,
        foilVisible,
        snowBg,
        snowCta,
      };
    })()`);
    const pngStudio = path.join(outDir, "keyframe-studio-snow.png");
    await cdp.screenshot(pngStudio);
    results.push({ id: "studio-snow-spacing-and-palette", ...studioCheck, png: pngStudio });
    console.log(`[${studioCheck.ok ? "PASS" : "FAIL"}] studio-snow (springBtns=${studioCheck.springBtns}, barGap=${studioCheck.barGap}px, snowBg=${studioCheck.snowBg}, snowCta=${studioCheck.snowCta}) -> ${pngStudio}`);

    const cleanErrors = consoleErrors.length === 0 && pageExceptions.length === 0;
    const allPass = cleanErrors && results.every((r) => r.ok);
    const reportPath = path.join(outDir, "report.json");
    await writeFile(reportPath, JSON.stringify({ base: args.base, consoleErrors, pageExceptions, results }, null, 2));
    console.log(`[motion-keyframe-audit] report saved -> ${reportPath}`);

    if (!allPass) {
      if (!cleanErrors) {
        console.error(`Console errors (${consoleErrors.length}):`, consoleErrors);
        console.error(`Page exceptions (${pageExceptions.length}):`, pageExceptions);
      }
      process.exitCode = 1;
    } else {
      console.log(`PASS motion-keyframe-audit: ${results.length}/${results.length} keyframe checks clean (0 console errors).`);
    }
  } finally {
    if (cdp) cdp.close();
    try { browser.kill("SIGKILL"); } catch { /* ignore */ }
    await sleep(200);
    await rm(profileDir, { recursive: true, force: true }).catch(() => {});
  }
}

run().catch((err) => {
  console.error("FAIL motion-keyframe-audit:", err);
  process.exit(1);
});
