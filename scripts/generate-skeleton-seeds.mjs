#!/usr/bin/env node
/**
 * Generate or verify pre-seeded v2 DOM geometry blueprints (`skeletonSeedBlueprints.json`)
 * by visiting core pages & techniques in headless Chromium and invoking the exact
 * production zero-privacy extractor (`window.__XY_CAPTURE_SKELETON__`).
 *
 * Usage:
 *   pnpm skeleton:seed
 *   pnpm skeleton:check
 *   pnpm skeleton:seed -- --check --url http://127.0.0.1:5173
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "..");
const OUTPUT_PATH = join(ROOT, "web", "src", "components", "workbench", "skeletonSeedBlueprints.json");

const CHECK_MODE = process.argv.includes("--check");
const urlFlagIdx = process.argv.indexOf("--url");
const BASE_URL = (urlFlagIdx !== -1 && process.argv[urlFlagIdx + 1]
  ? process.argv[urlFlagIdx + 1]
  : process.env.SKELETON_SEED_URL || "http://127.0.0.1:5173").replace(/\/$/, "");

function findChromiumBinary() {
  const candidates = [];
  if (process.env.CHROME_PATH) candidates.push(process.env.CHROME_PATH);
  if (process.env.CHROME_HEADLESS_SHELL) candidates.push(process.env.CHROME_HEADLESS_SHELL);

  const localAppData = process.env.LOCALAPPDATA || "";
  const playwrightDir = join(localAppData, "ms-playwright");
  if (existsSync(playwrightDir)) {
    const entries = readdirSync(playwrightDir).sort().reverse();
    for (const entry of entries) {
      if (entry.startsWith("chromium-")) {
        candidates.push(join(playwrightDir, entry, "chrome-win64", "chrome.exe"));
      }
      if (entry.startsWith("chromium_headless_shell-")) {
        candidates.push(join(playwrightDir, entry, "chrome-headless-shell-win64", "chrome-headless-shell.exe"));
      }
    }
  }

  candidates.push(
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/usr/bin/google-chrome",
  );

  return candidates.find((p) => p && existsSync(p)) || null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launchChromium(binaryPath) {
  const profileDir = mkdtempSync(join(tmpdir(), "xy-skeleton-seed-"));
  const args = [
    "--headless=new",
    "--disable-gpu",
    "--no-first-run",
    "--no-default-browser-check",
    "--disable-background-networking",
    "--remote-debugging-port=0",
    `--user-data-dir=${profileDir}`,
    "--window-size=1440,900",
    "about:blank",
  ];

  const proc = spawn(binaryPath, args, { stdio: ["ignore", "pipe", "pipe"] });
  let stderrBuf = "";

  const wsUrl = await new Promise((resolveUrl, rejectUrl) => {
    const timeout = setTimeout(() => {
      rejectUrl(new Error(`Timed out waiting for DevTools WebSocket.\nstderr:\n${stderrBuf}`));
    }, 15000);

    proc.stderr.on("data", (chunk) => {
      stderrBuf += chunk.toString("utf8");
      const match = /DevTools listening on (ws:\/\/[^\s]+)/.exec(stderrBuf);
      if (match) {
        clearTimeout(timeout);
        resolveUrl(match[1]);
      }
    });
    proc.on("error", (err) => {
      clearTimeout(timeout);
      rejectUrl(err);
    });
    proc.on("exit", (code) => {
      clearTimeout(timeout);
      rejectUrl(new Error(`Chromium exited early (${code}).\nstderr:\n${stderrBuf}`));
    });
  });

  const portMatch = /ws:\/\/[^:]+:(\d+)/.exec(wsUrl);
  if (!portMatch) throw new Error(`Could not parse debugging port from ${wsUrl}`);
  const port = portMatch[1];

  let pageWs = null;
  for (let i = 0; i < 20; i += 1) {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`);
    const targets = await res.json();
    const pageTarget = targets.find((t) => t.type === "page" && t.webSocketDebuggerUrl);
    if (pageTarget) {
      pageWs = pageTarget.webSocketDebuggerUrl;
      break;
    }
    await sleep(150);
  }
  if (!pageWs) throw new Error("No page target exposed by Chromium DevTools.");

  const cleanup = () => {
    try { proc.kill(); } catch { /* ignore */ }
    setTimeout(() => {
      try { rmSync(profileDir, { recursive: true, force: true }); } catch { /* ignore */ }
    }, 400);
  };

  return { pageWs, cleanup };
}

async function createCdpClient(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolveOpen, rejectOpen) => {
    ws.addEventListener("open", resolveOpen, { once: true });
    ws.addEventListener("error", rejectOpen, { once: true });
  });

  let nextId = 1;
  const pending = new Map();

  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(String(event.data));
    if (msg.id && pending.has(msg.id)) {
      const { resolve: res, reject: rej } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) rej(new Error(msg.error.message || JSON.stringify(msg.error)));
      else res(msg.result);
    }
  });

  const send = (method, params = {}) => new Promise((res, rej) => {
    const id = nextId++;
    pending.set(id, { resolve: res, reject: rej });
    ws.send(JSON.stringify({ id, method, params }));
  });

  const evaluate = async (expression) => {
    const result = await send("Runtime.evaluate", {
      expression,
      awaitPromise: true,
      returnByValue: true,
    });
    if (result.exceptionDetails) {
      throw new Error(result.exceptionDetails.text || "Runtime evaluation failed");
    }
    return result.result?.value;
  };

  await send("Page.enable");
  await send("Runtime.enable");

  return {
    send,
    evaluate,
    close: () => { try { ws.close(); } catch { /* ignore */ } },
  };
}

async function setViewport(cdp, width, height, mobile) {
  await cdp.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: mobile ? 2 : 1,
    mobile,
  });
}

async function waitForBlueprint(cdp, expectedKey, timeoutMs = 12000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    const bp = await cdp.evaluate(`(() => {
      const fn = window.__XY_CAPTURE_SKELETON__;
      if (typeof fn !== "function") return null;
      const targets = Array.from(document.querySelectorAll('[data-auto-skeleton-key="${expectedKey}"]'));
      const target = targets.find((el) => {
        if (el.closest('.xy-observatory-chart-preview')) return false;
        const r = el.getBoundingClientRect();
        return r.width >= 160 && r.height >= 160;
      });
      if (!target) return null;
      if (target.querySelector('[data-testid="technique-skeleton"], [data-xy-skeleton="true"], [aria-busy="true"]')) return null;
      return fn(target);
    })()`);
    if (bp && Array.isArray(bp.nodes) && bp.nodes.length >= 4) {
      return bp;
    }
    await sleep(300);
  }
  return null;
}

async function navigateAndCapture(cdp, target) {
  if (target.type === "page") {
    await cdp.send("Page.navigate", { url: `${BASE_URL}/#${target.hash}` });
    await sleep(950);
    return waitForBlueprint(cdp, target.key, 10000);
  }

  if (target.type === "chart") {
    await cdp.send("Page.navigate", { url: `${BASE_URL}/#chart/input/${target.menu}` });
    const started = Date.now();
    let clicked = false;
    while (Date.now() - started < 5500) {
      const state = await cdp.evaluate(`(() => {
        const target = Array.from(document.querySelectorAll('[data-auto-skeleton-key="${target.key}"]'))
          .find((el) => !el.closest('.xy-observatory-chart-preview') && el.getBoundingClientRect().height >= 160);
        if (target) return "already-mounted";
        const btns = Array.from(document.querySelectorAll('button'));
        const tempTab = btns.find((b) => (b.textContent || '').trim() === '临时排盘' && b.getAttribute('aria-pressed') !== 'true');
        const submit = document.querySelector('form button[type="submit"]')
          || btns.find((b) => /开始排盘|开始起局|开始起课|立即起局|立即起课/.test((b.textContent || '').trim()));
        if (submit && !submit.disabled) {
          submit.click();
          return "clicked";
        }
        if (submit && submit.disabled && tempTab) {
          tempTab.click();
          return "switched-temp";
        }
        return "waiting";
      })()`);
      if (state === "already-mounted" || state === "clicked") {
        clicked = true;
        break;
      }
      await sleep(300);
    }
    if (!clicked) {
      const diag = await cdp.evaluate(`({
        hash: location.hash,
        keys: Array.from(document.querySelectorAll('[data-auto-skeleton-key]')).map((e) => e.getAttribute('data-auto-skeleton-key')),
        buttons: Array.from(document.querySelectorAll('button')).slice(0, 10).map((b) => (b.textContent || '').trim()),
      })`);
      console.log(`    [diag] ${target.key}: submit not clicked`, JSON.stringify(diag));
    }
    await sleep(1000);
    return waitForBlueprint(cdp, target.key, 12000);
  }

  return null;
}

function rectIoU(a, b) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  if (x2 <= x1 || y2 <= y1) return 0;
  const inter = (x2 - x1) * (y2 - y1);
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

/** Structural similarity comparison resilient to benign daily date/text width jitter. */
function evaluateDrift(existing, live) {
  if (!existing) return { status: "MISSING", reason: "absent from seed manifest" };
  if (existing.v !== live.v) return { status: "DRIFT", reason: `version ${existing.v} -> ${live.v}` };
  if (existing.sig === live.sig && Math.abs(existing.h - live.h) <= 48) {
    return { status: "OK", reason: "exact match" };
  }

  const heightDelta = Math.abs(existing.h - live.h);
  if (heightDelta > 64) {
    return { status: "DRIFT", reason: `height ${existing.h}px -> ${live.h}px (Δ${heightDelta}px)` };
  }

  const exSurfaces = existing.nodes.filter((n) => n.k === "surface");
  const liveSurfaces = live.nodes.filter((n) => n.k === "surface");
  if (Math.abs(exSurfaces.length - liveSurfaces.length) > 2) {
    return { status: "DRIFT", reason: `surfaces ${exSurfaces.length} -> ${liveSurfaces.length}` };
  }

  const nodeDelta = Math.abs(existing.nodes.length - live.nodes.length);
  const nodeLimit = Math.max(6, Math.round(existing.nodes.length * 0.2));
  if (nodeDelta > nodeLimit) {
    return { status: "DRIFT", reason: `nodes ${existing.nodes.length} -> ${live.nodes.length}` };
  }

  const pool = exSurfaces.length >= 2 && liveSurfaces.length >= 2
    ? [exSurfaces, liveSurfaces]
    : [existing.nodes, live.nodes];
  let matched = 0;
  for (const node of pool[1]) {
    const best = pool[0].reduce((max, item) => Math.max(max, item.k === node.k ? rectIoU(item, node) : 0), 0);
    if (best >= 0.55) matched += 1;
  }
  const overlap = pool[1].length > 0 ? matched / pool[1].length : 1;
  if (overlap < 0.7) {
    return { status: "DRIFT", reason: `structural overlap ${(overlap * 100).toFixed(0)}% < 70%` };
  }

  return { status: "OK", reason: `structurally aligned (${(overlap * 100).toFixed(0)}% overlap)` };
}

function formatManifestCompact(sorted) {
  const lines = ["{"];
  const entries = Object.entries(sorted);
  entries.forEach(([slot, bp], idx) => {
    const comma = idx < entries.length - 1 ? "," : "";
    lines.push(`  ${JSON.stringify(slot)}: {`);
    lines.push(`    "v": ${bp.v}, "h": ${bp.h}, "sig": ${JSON.stringify(bp.sig)}, "ts": 0,`);
    lines.push(`    "nodes": [`);
    bp.nodes.forEach((node, nIdx) => {
      const nComma = nIdx < bp.nodes.length - 1 ? "," : "";
      lines.push(`      ${JSON.stringify(node)}${nComma}`);
    });
    lines.push(`    ]`);
    lines.push(`  }${comma}`);
  });
  lines.push("}");
  return `${lines.join("\n")}\n`;
}

const TARGETS = [
  { key: "page:techniques", type: "page", hash: "techniques" },
  { key: "page:lidian", type: "page", hash: "lidian" },
  { key: "page:xuanshi", type: "page", hash: "xuanshi" },
  { key: "page:dianji", type: "page", hash: "dianji" },
  { key: "page:verify", type: "page", hash: "verify" },
  { key: "page:ai", type: "page", hash: "ai" },
  { key: "page:history", type: "page", hash: "history" },
  { key: "page:profile", type: "page", hash: "profile" },
  { key: "kind:astrology", type: "chart", menu: "astrochart" },
  { key: "kind:bazi", type: "chart", menu: "bazi" },
  { key: "kind:ziwei", type: "chart", menu: "ziwei" },
  { key: "kind:qimen", type: "chart", menu: "dunjia" },
];

const VIEWPORTS = [
  { bucket: "desktop", width: 1440, height: 900, mobile: false },
  { bucket: "mobile", width: 390, height: 844, mobile: true },
];

async function main() {
  try {
    const res = await fetch(BASE_URL);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch (err) {
    console.error(`[skeleton:seed] Cannot reach ${BASE_URL}. Start the local web dev server first (e.g. pnpm dev).`);
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }

  const binary = findChromiumBinary();
  if (!binary) {
    console.error("[skeleton:seed] No Chromium / Chrome / Edge binary found. Set CHROME_PATH and retry.");
    process.exit(1);
  }
  console.log(`[skeleton:${CHECK_MODE ? "check" : "seed"}] Using browser: ${binary}`);
  console.log(`[skeleton:${CHECK_MODE ? "check" : "seed"}] Target origin: ${BASE_URL}`);

  const { pageWs, cleanup } = await launchChromium(binary);
  const cdp = await createCdpClient(pageWs);
  const manifest = {};

  try {
    await setViewport(cdp, 1440, 900, false);
    await cdp.send("Page.navigate", { url: `${BASE_URL}/#techniques` });
    await sleep(1400);
    await cdp.evaluate(`localStorage.removeItem("xuanyu.auto_skeleton.v1"); localStorage.removeItem("xuanyu.auto_skeleton.v2");`);

    for (const vp of VIEWPORTS) {
      await setViewport(cdp, vp.width, vp.height, vp.mobile);
      await sleep(300);

      for (const target of TARGETS) {
        const slot = `${target.key}@${vp.bucket}`;
        const bp = await navigateAndCapture(cdp, target);
        if (bp) {
          await sleep(500);
          const settled = await waitForBlueprint(cdp, target.key, 3000) || bp;
          settled.ts = 0;
          manifest[slot] = settled;
          const surfaces = settled.nodes.filter((n) => n.k === "surface").length;
          const leaves = settled.nodes.length - surfaces;
          console.log(`  [cap]  ${slot.padEnd(28)} h=${String(settled.h).padStart(3)}px  surfaces=${String(surfaces).padStart(2)}  leaves=${String(leaves).padStart(2)}  sig=${settled.sig}`);
        } else {
          console.log(`  [skip] ${slot.padEnd(28)} (not mounted or below node threshold)`);
        }
      }
    }
  } finally {
    cdp.close();
    cleanup();
  }

  const sorted = Object.fromEntries(
    Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)),
  );

  if (CHECK_MODE) {
    if (!existsSync(OUTPUT_PATH)) {
      console.error(`\n[skeleton:check] Seed manifest missing: ${OUTPUT_PATH}`);
      process.exit(1);
    }
    const existing = JSON.parse(readFileSync(OUTPUT_PATH, "utf8"));
    let driftCount = 0;
    console.log("\n[skeleton:check] Structural drift summary:");
    for (const [slot, live] of Object.entries(sorted)) {
      const verdict = evaluateDrift(existing[slot], live);
      const tag = verdict.status === "OK" ? "OK   " : verdict.status.padEnd(5);
      console.log(`  [${tag}] ${slot.padEnd(28)} ${verdict.reason}`);
      if (verdict.status !== "OK") driftCount += 1;
    }
    if (driftCount > 0) {
      console.error(`\n[skeleton:check] ${driftCount} blueprint(s) drifted or missing. Run \`pnpm skeleton:seed\` to refresh.`);
      process.exit(1);
    }
    console.log(`\n[skeleton:check] All ${Object.keys(sorted).length} blueprints are fresh (0 drift).`);
    return;
  }

  const json = formatManifestCompact(sorted);
  writeFileSync(OUTPUT_PATH, json, "utf8");

  const kb = (Buffer.byteLength(json, "utf8") / 1024).toFixed(2);
  console.log(`\n[skeleton:seed] Wrote ${Object.keys(sorted).length} v2 blueprints (${kb} KB) -> ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error(`[skeleton:${CHECK_MODE ? "check" : "seed"}] Fatal:`, err);
  process.exit(1);
});
