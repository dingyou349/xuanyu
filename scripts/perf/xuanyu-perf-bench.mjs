#!/usr/bin/env node
/**
 * 玄语前端性能 CDP 基准采样探针（零依赖，仅使用 Node 26 内置 WebSocket + 本地 Chromium）
 * 用法：
 *   node scripts/perf/xuanyu-perf-bench.mjs [--url http://127.0.0.1:5173] [--out path/to/out.json]
 */

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

const args = process.argv.slice(2);
function getArg(flag, fallback) {
  const idx = args.indexOf(flag);
  return idx >= 0 && args[idx + 1] ? args[idx + 1] : fallback;
}

const BASE_URL = getArg("--url", "http://127.0.0.1:5173").replace(/\/$/, "");
const OUT_FILE = getArg("--out", "");

function findChrome() {
  const localAppData = process.env.LOCALAPPDATA || "";
  const candidates = [
    process.env.XUANYU_CHROME_PATH,
    join(localAppData, "ms-playwright", "chromium-1255", "chrome-win64", "chrome.exe"),
    join(localAppData, "ms-playwright", "chromium-1243", "chrome-win64", "chrome.exe"),
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  ].filter(Boolean);
  for (const p of candidates) {
    if (existsSync(p)) return p;
  }
  throw new Error("未找到可用的 Chromium / Chrome 可执行文件，可通过 XUANYU_CHROME_PATH 指定。");
}

function launchChrome(chromePath) {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      chromePath,
      [
        "--headless=new",
        "--remote-debugging-port=0",
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-background-timer-throttling",
        "--disable-renderer-backgrounding",
        "--disable-backgrounding-occluded-windows",
        "--enable-precise-memory-info",
        "--window-size=1440,900",
        "about:blank",
      ],
      { stdio: ["ignore", "pipe", "pipe"] },
    );

    let stderr = "";
    const timer = setTimeout(() => {
      proc.kill();
      reject(new Error(`Chromium 启动超时:\n${stderr}`));
    }, 15000);

    proc.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve({ proc, wsUrl: m[1] });
      }
    });

    proc.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Chromium 意外退出 (code=${code}):\n${stderr}`));
    });
  });
}

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener("open", resolve, { once: true });
      this.ws.addEventListener("error", reject, { once: true });
    });
    this.ws.addEventListener("message", (ev) => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      }
    });
  }
  send(method, params = {}, sessionId) {
    const id = this.nextId++;
    const payload = { id, method, params };
    if (sessionId) payload.sessionId = sessionId;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }
  close() {
    try {
      this.ws?.close();
    } catch {
      // noop
    }
  }
}

async function evalInPage(cdp, sessionId, expression) {
  const res = await cdp.send(
    "Runtime.evaluate",
    { expression, awaitPromise: true, returnByValue: true },
    sessionId,
  );
  if (res.exceptionDetails) {
    throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text || "JS 异常");
  }
  return res.result?.value;
}

const ROUTES = [
  {
    id: "xuanshi_micro",
    path: "/xuanshi/micro",
    readySelector: ".xuanshi-evrow",
    clickText: "日食",
  },
  {
    id: "xuanshi_celestial",
    path: "/xuanshi/celestial",
    readySelector: ".xuanshi-cel-records button, .xuanshi-cel-item",
    clickText: "分布图表",
  },
  {
    id: "xuanshi_persons",
    path: "/xuanshi/persons",
    readySelector: ".xuanshi-person-canvas",
    clickText: "核心网络",
  },
  {
    id: "xuanshi_events",
    path: "/xuanshi/events",
    readySelector: ".xuanshi-evrow",
    clickText: "唐",
  },
  {
    id: "techniques",
    path: "/techniques",
    readySelector: "[data-slot='card'], .xy-ios-glass-card",
    clickText: null,
  },
];

async function profileRoute(cdp, route) {
  const { targetId } = await cdp.send("Target.createTarget", { url: "about:blank" });
  const { sessionId } = await cdp.send("Target.attachToTarget", { targetId, flatten: true });
  try {
    await cdp.send("Page.enable", {}, sessionId);
    await cdp.send("Runtime.enable", {}, sessionId);
    await cdp.send(
      "Emulation.setDeviceMetricsOverride",
      { width: 1440, height: 900, deviceScaleFactor: 2, mobile: false },
      sessionId,
    );

    // 提前注入 LongTask 观测器
    await cdp.send(
      "Page.addScriptToEvaluateOnNewDocument",
      {
        source: `
          window.__xyPerf = { loadLongTasks: [], interactionLongTasks: [], phase: 'load' };
          try {
            new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) {
                const rec = { start: Math.round(entry.startTime), duration: Math.round(entry.duration * 10) / 10 };
                if (window.__xyPerf.phase === 'load') window.__xyPerf.loadLongTasks.push(rec);
                else window.__xyPerf.interactionLongTasks.push(rec);
              }
            }).observe({ type: 'longtask', buffered: true });
          } catch {}
        `,
      },
      sessionId,
    );

    const t0 = Date.now();
    await cdp.send("Page.navigate", { url: `${BASE_URL}${route.path}` }, sessionId);

    // 等待页面稳定且内容渲染完毕
    await evalInPage(
      cdp,
      sessionId,
      `(async () => {
        const deadline = performance.now() + 18000;
        while (performance.now() < deadline) {
          const textLen = (document.body?.innerText || '').trim().length;
          const readyEl = document.querySelector(${JSON.stringify(route.readySelector)});
          if (document.readyState === 'complete' && textLen > 120 && readyEl) break;
          await new Promise(r => setTimeout(r, 150));
        }
        await new Promise(r => setTimeout(r, 900));
      })()`,
    );
    const loadWallMs = Date.now() - t0;

    // 切换到交互监测阶段，采集静态指标 + 滚动帧率 + 交互延迟
    const metrics = await evalInPage(
      cdp,
      sessionId,
      `(async () => {
        const all = document.querySelectorAll('*');
        let backdropCount = 0;
        let svgLensCount = 0;
        let cardBackdropCount = 0;
        for (const el of all) {
          const cs = getComputedStyle(el);
          const bf = cs.backdropFilter || cs.webkitBackdropFilter || 'none';
          if (bf && bf !== 'none') {
            backdropCount++;
            if (bf.includes('url(')) svgLensCount++;
            if (el.classList.contains('xy-ios-glass-card') || el.getAttribute('data-slot') === 'card') {
              cardBackdropCount++;
            }
          }
        }
        const domNodes = all.length;
        const svgLensAttr = document.documentElement.getAttribute('data-ios-svg-lens');
        const hasWebglAmbient = Boolean(document.querySelector('canvas[data-slot="liquid-glass-ambient"]'));
        const canvasCount = document.querySelectorAll('canvas').length;
        const buttonCount = document.querySelectorAll('button').length;
        const heapMB = performance.memory ? Math.round((performance.memory.usedJSHeapSize / 1048576) * 10) / 10 : null;

        // 切至交互监测
        window.__xyPerf.phase = 'interaction';
        window.__xyPerf.interactionLongTasks = [];

        // 查找真实滚动容器
        const findScroller = () => {
          const candidates = [
            document.querySelector('[data-slot="virtual-scroll"]'),
            document.querySelector('.xs-stage-scroll'),
            document.querySelector('main'),
            document.scrollingElement,
          ].filter(Boolean);
          let best = document.scrollingElement;
          let bestDelta = 0;
          for (const el of [...candidates, ...document.querySelectorAll('div, section, main')]) {
            const delta = el.scrollHeight - el.clientHeight;
            if (delta > bestDelta && getComputedStyle(el).overflowY !== 'hidden') {
              best = el;
              bestDelta = delta;
            }
          }
          return { el: best, maxScroll: bestDelta };
        };

        // 仅在数据就绪后测滚动
        const scroller = findScroller();
        const scrollFrameDeltas = [];
        let lastTs = performance.now();
        const startTop = scroller.el ? scroller.el.scrollTop : 0;
        const stepPx = Math.max(24, Math.min(80, Math.floor((scroller.maxScroll || 800) / 36)));

        await new Promise((resolve) => {
          let frame = 0;
          const tick = (now) => {
            if (frame > 0) scrollFrameDeltas.push(now - lastTs);
            lastTs = now;
            if (scroller.el && scroller.maxScroll > 20) {
              scroller.el.scrollTop = Math.min(scroller.maxScroll, startTop + frame * stepPx);
            }
            frame++;
            if (frame <= 40) requestAnimationFrame(tick);
            else resolve();
          };
          requestAnimationFrame(tick);
        });
        if (scroller.el) scroller.el.scrollTop = startTop;

        const scrollLongTasks = [...window.__xyPerf.interactionLongTasks];
        const sorted = [...scrollFrameDeltas].sort((a, b) => a - b);
        const avgFrameMs = sorted.length ? sorted.reduce((a, b) => a + b, 0) / sorted.length : 16.7;
        const p95FrameMs = sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] : 16.7;
        const maxFrameMs = sorted.length ? sorted[sorted.length - 1] : 16.7;
        const avgFps = Math.round((1000 / Math.max(avgFrameMs, 1)) * 10) / 10;

        // 交互延迟采样（点击一个筛选或切换按钮，量测到下一帧绘制完毕）
        window.__xyPerf.interactionLongTasks = [];
        let clickLatencyMs = null;
        let domNodesAfterClick = domNodes;
        const clickTargetText = ${JSON.stringify(route.clickText)};
        if (clickTargetText) {
          const btn = Array.from(document.querySelectorAll('button')).find(
            (b) => b.offsetParent !== null && (b.innerText || '').trim().includes(clickTargetText)
          );
          if (btn) {
            const c0 = performance.now();
            btn.click();
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
            clickLatencyMs = Math.round((performance.now() - c0) * 10) / 10;
            await new Promise((r) => setTimeout(r, 450));
            domNodesAfterClick = document.querySelectorAll('*').length;
          }
        }

        const loadLts = window.__xyPerf.loadLongTasks;
        const clickLts = window.__xyPerf.interactionLongTasks;
        return {
          domNodes,
          domNodesAfterClick,
          buttonCount,
          canvasCount,
          hasWebglAmbient,
          svgLensAttr,
          backdropCount,
          cardBackdropCount,
          svgLensCount,
          heapMB,
          scrollAvgFps: avgFps,
          scrollP95FrameMs: Math.round(p95FrameMs * 10) / 10,
          scrollMaxFrameMs: Math.round(maxFrameMs * 10) / 10,
          scrollLongTaskCount: scrollLongTasks.length,
          clickLatencyMs,
          loadLongTaskCount: loadLts.length,
          loadMaxLongTaskMs: loadLts.reduce((m, x) => Math.max(m, x.duration), 0),
          clickLongTaskCount: clickLts.length,
          clickMaxLongTaskMs: clickLts.reduce((m, x) => Math.max(m, x.duration), 0),
        };
      })()`,
    );

    return { id: route.id, path: route.path, loadWallMs, ...metrics };
  } finally {
    try {
      await cdp.send("Target.closeTarget", { targetId });
    } catch {
      // noop
    }
  }
}

async function main() {
  const chromePath = findChrome();
  const { proc, wsUrl } = await launchChrome(chromePath);
  const cdp = new CdpClient(wsUrl);
  try {
    await cdp.connect();
    const results = [];
    for (const route of ROUTES) {
      results.push(await profileRoute(cdp, route));
    }
    const report = {
      timestamp: new Date().toISOString(),
      baseUrl: BASE_URL,
      routes: results,
    };
    if (OUT_FILE) {
      mkdirSync(dirname(OUT_FILE), { recursive: true });
      writeFileSync(OUT_FILE, JSON.stringify(report, null, 2), "utf8");
    }
    console.log(JSON.stringify(report, null, 2));
  } finally {
    cdp.close();
    try {
      proc.kill();
    } catch {
      // noop
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
