#!/usr/bin/env node
// UI probe: headless Chrome + CDP. Measures mobile layout defects (overflow/overlap),
// performs scripted clicks, and captures screenshots. No npm dependencies.
//
// Usage:
//   node scripts/audit/ui-probe.mjs --url "http://127.0.0.1:5173/" --width 390 --height 844 \
//        --shot out.png --eval-file script.js --click "selector" --wait 2500
//
// Prints a JSON report to stdout.

import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

function parseArgs(argv) {
  const out = { width: 390, height: 844, wait: 2500, settle: 300 };
  for (let i = 2; i < argv.length; i++) {
    const key = argv[i];
    const next = argv[i + 1];
    if (key.startsWith("--")) {
      const name = key.slice(2);
      if (next === undefined || next.startsWith("--")) out[name] = true;
      else { out[name] = next; i++; }
    }
  }
  return out;
}

const args = parseArgs(process.argv);
const width = Number(args.width);
const height = Number(args.height);
const waitMs = Number(args.wait);
const chromePath = args.chrome || process.env.XUANYU_CHROME ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 9400 + Math.floor(Math.random() * 400);
const userDataDir = path.join(os.tmpdir(), `hrs-probe-${process.pid}-${Date.now()}`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(chromePath, [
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
  `--window-size=${width},${height}`,
  "about:blank",
], { stdio: "ignore" });

let ws;
let nextId = 1;
const pending = new Map();
const events = [];

function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}

async function connect() {
  const deadline = Date.now() + 20000;
  let target = null;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/json/list`);
      const list = await res.json();
      target = list.find((t) => t.type === "page");
      if (target) break;
    } catch { /* browser not up yet */ }
    await sleep(150);
  }
  if (!target) throw new Error("chrome devtools target not found");
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true });
    ws.addEventListener("error", reject, { once: true });
  });
  ws.addEventListener("message", (msg) => {
    const data = JSON.parse(msg.data);
    if (data.id && pending.has(data.id)) {
      const { resolve, reject } = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) reject(new Error(`${data.error.message} ${JSON.stringify(data.error.data ?? "")}`));
      else resolve(data.result);
    } else if (data.method) {
      events.push(data);
    }
  });
}

async function evalJs(expression) {
  const result = await send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  });
  if (result.exceptionDetails) {
    const d = result.exceptionDetails;
    throw new Error(`eval failed: ${d.text} ${d.exception?.description ?? ""}`);
  }
  return result.result.value;
}

const DEFAULT_MEASURE = String.raw`
(() => {
  const doc = document.documentElement;
  const vw = doc.clientWidth; // layout viewport; innerWidth can be inflated by overflow
  const vh = window.innerHeight;
  const sel = (el) => {
    if (!el || el.nodeType !== 1) return "?";
    const parts = [el.tagName.toLowerCase()];
    if (el.id) parts.push("#" + el.id);
    const cls = (el.className && typeof el.className === "string") ? el.className.trim().split(/\s+/).slice(0, 4) : [];
    if (cls.length) parts.push("." + cls.join("."));
    return parts.join("");
  };
  const text = (el) => (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 40);
  const isInsideScroller = (el) => {
    let p = el.parentElement;
    while (p && p !== document.body) {
      const s = getComputedStyle(p);
      if ((s.overflowX === "auto" || s.overflowX === "scroll" || s.overflowX === "hidden") && p.getBoundingClientRect().right <= vw + 1) return sel(p);
      p = p.parentElement;
    }
    return null;
  };
  const offenders = [];
  const seen = new Set();
  const all = document.querySelectorAll("body *");
  for (const el of all) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    const s = getComputedStyle(el);
    if (s.position === "fixed" && r.right > vw + 1) { /* fixed overlays still count */ }
    if (s.visibility === "hidden" || s.display === "none") continue;
    if (r.right > vw + 1 || r.left < -1) {
      const key = sel(el) + "|" + Math.round(r.left) + "," + Math.round(r.right);
      if (seen.has(key)) continue;
      seen.add(key);
      offenders.push({
        sel: sel(el),
        tag: el.tagName.toLowerCase(),
        left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width),
        top: Math.round(r.top + window.scrollY),
        overflowX: s.overflowX,
        position: s.position,
        scroller: isInsideScroller(el),
        text: text(el),
      });
    }
  }
  // bottom navigation / fixed bars: report geometry
  const fixedBars = [];
  for (const el of document.querySelectorAll("body *")) {
    const s = getComputedStyle(el);
    if (s.position !== "fixed" && s.position !== "sticky") continue;
    const r = el.getBoundingClientRect();
    if (r.height === 0 || r.width === 0) continue;
    if (r.height > 24 && (r.bottom > window.innerHeight - 4 || r.top < 4)) {
      fixedBars.push({ sel: sel(el), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height), w: Math.round(r.width) });
    }
  }
  const smallTargets = [];
  for (const el of document.querySelectorAll("button, [role=button], a, input[type=checkbox], select")) {
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (getComputedStyle(el).visibility === "hidden") continue;
    if (r.width < 32 || r.height < 32) {
      smallTargets.push({ sel: sel(el), w: Math.round(r.width), h: Math.round(r.height), text: text(el) });
    }
  }
  return {
    url: location.hash || location.href,
    viewport: { w: vw, h: window.innerHeight },
    docScrollWidth: doc.scrollWidth,
    bodyScrollWidth: document.body.scrollWidth,
    horizontalOverflow: doc.scrollWidth > vw + 1,
    scrollWidthDelta: doc.scrollWidth - vw,
    offenders: offenders.slice(0, 60),
    offenderCount: offenders.length,
    fixedBars: fixedBars.slice(0, 12),
    smallTargets: smallTargets.slice(0, 25),
    smallTargetCount: smallTargets.length,
    title: document.title,
    bodyText: (document.body.innerText || "").replace(/\s+/g, " ").slice(0, 200),
  };
})()
`;

async function main() {
  await connect();
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: Number(args.dsf || 2),
    mobile: args.desktop ? false : true,
    screenWidth: width, screenHeight: height,
  });
  if (!args.desktop) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });
  if (args["init-file"]) {
    const initCode = await readFile(path.resolve(String(args["init-file"])), "utf8");
    await send("Page.addScriptToEvaluateOnNewDocument", { source: initCode });
  }
  const nav = await send("Page.navigate", { url: args.url });
  if (nav.errorText) throw new Error(`navigate failed: ${nav.errorText}`);
  await sleep(400);
  await evalJs("new Promise((resolve)=>{ if(document.readyState==='complete') resolve(1); else window.addEventListener('load',()=>resolve(1),{once:true}); })");
  await sleep(waitMs);

  async function clickTextOnce(label) {
    const tried = await evalJs(`(() => {
      const needle = ${JSON.stringify(label)};
      const nodes = [...document.querySelectorAll("button, [role=button], a, .mobile-vertical-technique-tile, .hover-technique-chip, summary")];
      const el = nodes.find((n) => {
        const r = n.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) return false;
        return ((n.innerText || n.textContent || "").replace(/\\s+/g, "")).includes(needle.replace(/\\s+/g, ""));
      });
      if (!el) return { ok:false, reason:"not found", needle };
      el.scrollIntoView({ block: "center" });
      el.click();
      return { ok:true, text:(el.innerText||el.textContent||"").replace(/\\s+/g," ").trim().slice(0,40) };
    })()`);
    if (!tried.ok) process.stderr.write(`[probe] click-text miss: ${label}\n`);
    return tried;
  }

  async function clickSelectorOnce(selector) {
    const tried = await evalJs(`(() => {
      const sel = ${JSON.stringify(selector)};
      const nodes = [...document.querySelectorAll(sel)];
      const el = nodes.find(n => n.getBoundingClientRect().width > 0) || nodes[0];
      if (!el) return { ok:false, reason:"not found", sel };
      el.scrollIntoView({block:"center"});
      el.click();
      return { ok:true, text:(el.innerText||el.textContent||"").replace(/\\s+/g," ").trim().slice(0,40) };
    })()`);
    if (!tried.ok) process.stderr.write(`[probe] click miss: ${selector}\n`);
    return tried;
  }

  async function measure() {
    return evalJs(DEFAULT_MEASURE);
  }

  async function screenshot(shotPath, full) {
    const abs = path.resolve(shotPath);
    await mkdir(path.dirname(abs), { recursive: true });
    let clip;
    if (full) {
      const metrics = await send("Page.getLayoutMetrics");
      const cs = metrics.cssContentSize || metrics.contentSize;
      clip = { x: 0, y: 0, width: Math.ceil(cs.width), height: Math.min(Math.ceil(cs.height), 12000), scale: 1 };
    }
    const shot = await send("Page.captureScreenshot", {
      format: "png",
      ...(clip ? { clip, captureBeyondViewport: true } : {}),
    });
    await writeFile(abs, Buffer.from(shot.data, "base64"));
    return abs;
  }

  if (args["steps-file"]) {
    const steps = JSON.parse(await readFile(path.resolve(String(args["steps-file"])), "utf8"));
    const results = [];
    for (const step of steps) {
      const entry = { name: step.name || null, action: Object.keys(step).filter((k) => k !== "name" && k !== "shot" && k !== "full") };
      if (step.wait) await sleep(Number(step.wait));
      if (step.clickText) entry.click = await clickTextOnce(String(step.clickText));
      if (step.click) entry.click = await clickSelectorOnce(String(step.click));
      if (step.eval) entry.value = await evalJs(String(step.eval));
      if (step.measure !== false && (step.shot || step.measure)) entry.measure = await measure();
      if (step.shot) entry.shot = await screenshot(String(step.shot), step.full);
      if (step.after) await sleep(Number(step.after));
      results.push(entry);
      process.stderr.write(`[probe] step ${step.name || ""} -> overflow=${entry.measure ? entry.measure.horizontalOverflow : "n/a"}\n`);
    }
    process.stdout.write(JSON.stringify({ steps: results }, null, 2) + "\n");
    await send("Browser.close").catch(() => {});
    await sleep(200);
    chrome.kill();
    return;
  }

  const clicks = args.click ? String(args.click).split("||") : [];
  const textClicks = args["click-text"] ? String(args["click-text"]).split("||") : [];
  for (const label of textClicks) {
    await clickTextOnce(label);
    await sleep(Number(args.clickWait || 800));
  }
  for (const selector of clicks) {
    await clickSelectorOnce(selector);
    await sleep(Number(args.clickWait || 600));
  }
  await sleep(Number(args.settle || 300));

  let report;
  if (args["eval-file"]) {
    const code = await readFile(path.resolve(args["eval-file"]), "utf8");
    report = await evalJs(code);
  } else if (args.eval) {
    report = await evalJs(String(args.eval));
  } else {
    report = await evalJs(DEFAULT_MEASURE);
  }

  if (typeof report !== "object" || report === null) report = { value: report };
  if (args.shot) {
    report.screenshot = await screenshot(String(args.shot), !!args.full);
  }

  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  await send("Browser.close").catch(() => {});
  await sleep(200);
  chrome.kill();
  try { ws.close(); } catch { /* ignore */ }
  process.exit(0);
}

main().catch(async (error) => {
  process.stderr.write(String(error && error.stack ? error.stack : error) + "\n");
  try { chrome.kill(); } catch { /* ignore */ }
  process.exit(1);
});
