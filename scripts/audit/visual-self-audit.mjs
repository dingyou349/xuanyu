#!/usr/bin/env node
// scripts/audit/visual-self-audit.mjs — 零依赖 Headless Chrome/Edge CDP 渲染自审闭环。
//
// 按 VaneAILab 第 6 条「交付前强制渲染图自审」构建：
//   - 自动探测本机 Chrome / Edge，通过 CDP 渲染桌面 1440×900 与移动 390×844 @2x；
//   - 自动校验：0 控制台报错 / 0 页面未捕获异常 / 0 白屏 / 0 横向溢出 / 0 伪专业微文案泄漏；
//   - 输出高清 PNG 截图与 report.json 至 .artifacts/visual-audit/（已 gitignore）供逐帧读图复审。
//
// 用法：
//   node scripts/audit/visual-self-audit.mjs [--base http://127.0.0.1:5173] [--out .artifacts/visual-audit]

import { spawn } from "node:child_process";
import fs from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

const FORBIDDEN_COPY = [
  "STATISTICAL VERIFICATION",
  "CLASSICAL CODEX",
  "CHINESE METAPHYSICS HISTORY",
  "COSMIC RESONANCE",
  "VOL.01",
  "VOL.02",
  "VOL.03",
  "VOL.04",
  "VOL.05",
  "VOL.06",
  "三栏证明台",
];

const AUDIT_CASES = [
  { id: "home-ink-1440", hash: "#home", theme: "ink", width: 1440, height: 900, dpr: 1 },
  { id: "home-snow-1440", hash: "#home", theme: "snow", width: 1440, height: 900, dpr: 1 },
  { id: "home-ink-390", hash: "#home", theme: "ink", width: 390, height: 844, dpr: 2 },
  { id: "techniques-ink-1440", hash: "#techniques", theme: "ink", width: 1440, height: 900, dpr: 1 },
  { id: "lidian-ink-1440", hash: "#lidian", theme: "ink", width: 1440, height: 900, dpr: 1 },
  { id: "lidian-snow-390", hash: "#lidian", theme: "snow", width: 390, height: 844, dpr: 2 },
  { id: "verify-ink-1440", hash: "#verify", theme: "ink", width: 1440, height: 900, dpr: 1 },
  { id: "dianji-ink-1440", hash: "#dianji", theme: "ink", width: 1440, height: 900, dpr: 1 },
];

function parseArgs(argv) {
  const out = {
    base: process.env.XUANYU_AUDIT_BASE || "http://127.0.0.1:5173",
    outDir: ".artifacts/visual-audit",
    waitMs: 1800,
  };
  for (let i = 2; i < argv.length; i += 1) {
    const k = argv[i];
    const v = argv[i + 1];
    if (k === "--base" && v) { out.base = v; i += 1; }
    else if (k === "--out" && v) { out.outDir = v; i += 1; }
    else if (k === "--wait" && v) { out.waitMs = Number(v) || 1800; i += 1; }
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
        const pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
        if (pageTarget) return pageTarget.webSocketDebuggerUrl;
      }
    } catch {
      // retry until browser binds CDP port
    }
    await sleep(180);
  }
  throw new Error(`Timed out waiting for headless browser CDP on port ${port}`);
}

class CdpSession {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.consoleErrors = [];
    this.pageErrors = [];
    ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method === "Runtime.exceptionThrown") {
        this.pageErrors.push(msg.params?.exceptionDetails?.text || "Runtime exception");
      } else if (msg.method === "Runtime.consoleAPICalled" && msg.params?.type === "error") {
        const txt = (msg.params.args || []).map((a) => a.value || a.description || "").join(" ");
        this.consoleErrors.push(txt || "console.error");
      }
    });
  }

  send(method, params = {}) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  resetErrors() {
    this.consoleErrors = [];
    this.pageErrors = [];
  }
}

async function main() {
  const args = parseArgs(process.argv);
  const browserBin = findBrowserExecutable();
  if (!browserBin) {
    console.error("FAIL visual-self-audit: 未找到本机 Chrome 或 Edge，请设置 XUANYU_CHROME 环境变量。");
    process.exit(1);
  }

  const outDir = path.resolve(process.cwd(), args.outDir);
  await mkdir(outDir, { recursive: true });

  const port = 9420 + Math.floor(Math.random() * 350);
  const userDataDir = path.join(os.tmpdir(), `xuanyu-visual-audit-${process.pid}-${Date.now()}`);
  const child = spawn(
    browserBin,
    [
      "--headless=new",
      "--disable-gpu",
      "--hide-scrollbars",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-background-networking",
      "--disable-sync",
      "--disable-extensions",
      "--mute-audio",
      `--remote-debugging-port=${port}`,
      `--user-data-dir=${userDataDir}`,
      "--window-size=1440,900",
      "about:blank",
    ],
    { stdio: "ignore" },
  );

  const report = {
    generatedAt: new Date().toISOString(),
    baseUrl: args.base,
    browser: browserBin,
    cases: [],
    failures: [],
  };

  try {
    const wsUrl = await waitForDebuggerUrl(port);
    const ws = new WebSocket(wsUrl);
    await new Promise((resolve, reject) => {
      ws.addEventListener("open", resolve, { once: true });
      ws.addEventListener("error", reject, { once: true });
    });
    const cdp = new CdpSession(ws);
    await cdp.send("Page.enable");
    await cdp.send("Runtime.enable");

    for (const tc of AUDIT_CASES) {
      cdp.resetErrors();
      await cdp.send("Emulation.setDeviceMetricsOverride", {
        width: tc.width,
        height: tc.height,
        deviceScaleFactor: tc.dpr,
        mobile: tc.width <= 480,
      });

      const sep = args.base.includes("?") ? "&" : "?";
      const targetUrl = `${args.base.replace(/\/$/, "")}/${sep}theme=${tc.theme}${tc.hash}`;
      await cdp.send("Page.navigate", { url: targetUrl });
      await sleep(args.waitMs);

      // Dismiss onboarding dialog if shown so audit inspects the real workspace
      await cdp.send("Runtime.evaluate", {
        expression: `(() => {
          try {
            localStorage.setItem('xuanyu.onboarding.v1', 'done');
            const root = document.documentElement;
            if ('${tc.theme}' === 'ink') {
              root.setAttribute('data-theme', 'ink');
              root.removeAttribute('data-xuanyu-tone');
            } else {
              root.setAttribute('data-theme', 'paper');
              root.setAttribute('data-xuanyu-tone', 'snow');
            }
          } catch {}
          const btns = Array.from(document.querySelectorAll('button'));
          const skip = btns.find((b) => /直接进入|跳过|我知道了/.test(b.textContent || ''));
          if (skip) skip.click();
        })()`,
      });
      await sleep(450);

      const evalRes = await cdp.send("Runtime.evaluate", {
        returnByValue: true,
        expression: `(() => {
          const text = (document.body.innerText || '').trim();
          const forbidden = ${JSON.stringify(FORBIDDEN_COPY)}.filter((s) => text.includes(s));
          const overflow = document.documentElement.scrollWidth - window.innerWidth;
          const accentFill = getComputedStyle(document.documentElement).getPropertyValue('--xy-accent-fill').trim();
          return {
            textLength: text.length,
            overflow,
            forbidden,
            accentFill,
            theme: document.documentElement.getAttribute('data-theme') || '',
            tone: document.documentElement.getAttribute('data-xuanyu-tone') || '',
          };
        })()`,
      });

      const metrics = evalRes.result?.value || {};
      const shotRes = await cdp.send("Page.captureScreenshot", { format: "png" });
      const shotPath = path.join(outDir, `${tc.id}.png`);
      await writeFile(shotPath, Buffer.from(shotRes.data, "base64"));

      const caseErrors = [];
      if (cdp.pageErrors.length > 0) caseErrors.push(`pageErrors=${cdp.pageErrors.join("; ")}`);
      if (cdp.consoleErrors.length > 0) caseErrors.push(`consoleErrors=${cdp.consoleErrors.join("; ")}`);
      if ((metrics.textLength || 0) < 40) caseErrors.push(`blank-screen(textLength=${metrics.textLength || 0})`);
      if ((metrics.overflow || 0) > 2) caseErrors.push(`horizontal-overflow(+${metrics.overflow}px)`);
      if ((metrics.forbidden || []).length > 0) caseErrors.push(`forbidden-copy=${metrics.forbidden.join(",")}`);

      const entry = {
        id: tc.id,
        url: targetUrl,
        viewport: `${tc.width}x${tc.height}@${tc.dpr}x`,
        screenshot: shotPath,
        metrics,
        errors: caseErrors,
      };
      report.cases.push(entry);
      if (caseErrors.length > 0) {
        report.failures.push({ id: tc.id, errors: caseErrors });
        console.error(`[FAIL] ${tc.id}: ${caseErrors.join(" | ")}`);
      } else {
        console.log(`[PASS] ${tc.id} (${tc.width}x${tc.height}@${tc.dpr}x, overflow=${metrics.overflow}px, len=${metrics.textLength}) -> ${shotPath}`);
      }
    }

    ws.close();
  } finally {
    child.kill();
    await sleep(250);
    await rm(userDataDir, { recursive: true, force: true }).catch(() => {});
  }

  const reportPath = path.join(outDir, "report.json");
  await writeFile(reportPath, JSON.stringify(report, null, 2), "utf8");
  console.log(`[visual-self-audit] report saved -> ${reportPath}`);

  if (report.failures.length > 0) {
    console.error(`FAIL visual-self-audit: ${report.failures.length} case(s) failed.`);
    process.exit(1);
  }
  console.log(`PASS visual-self-audit: ${report.cases.length}/${report.cases.length} views clean.`);
}

main().catch((err) => {
  console.error("FAIL visual-self-audit:", err?.message || err);
  process.exit(1);
});
