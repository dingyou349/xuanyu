#!/usr/bin/env node
/**
 * app-probe —— 本仓 Web 应用的真实浏览器探针（零依赖，headless Chrome + CDP）。
 *
 * 与 `ui-probe.mjs` 的分工：
 *   - `ui-probe.mjs` 关注移动端布局缺陷（溢出/重叠/小热区）；
 *   - `app-probe.mjs` 关注「功能是否真的跑在 Rust 后端上」：截获**网络请求**（哪些打到了
 *     `/api/…`、打到哪个 host、状态码、耗时）与**控制台错误/警告**，并可脚本化点击、
 *     取任意 DOM/JS 值。用于逐技法验收「TS 只渲染与调度」。
 *
 * 用法：
 *   node scripts/audit/app-probe.mjs --url "http://127.0.0.1:5173/#chart/input" --wait 4000 \
 *        --steps steps.json --shot out.png --report .artifacts/app-probe.json
 *
 * steps.json 是数组，每项：
 *   { "name": "…", "wait": 800, "clickText": "排盘", "click": "css", "eval": "js expr",
 *     "after": 600, "shot": "a.png", "full": true }
 *
 * 输出（stdout JSON + 可选 --report 落盘）：
 *   { url, consoleErrors[], consoleWarnings[], requests[{method,url,status,ms}],
 *     apiCalls[…], failures[], steps[], shots[] }
 */
import { spawn } from "node:child_process";
import { mkdir, writeFile, readFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

function parseArgs(argv) {
  const out = { width: 430, height: 932, wait: 3000, settle: 400 };
  for (let i = 2; i < argv.length; i++) {
    const key = argv[i];
    const next = argv[i + 1];
    if (!key.startsWith("--")) continue;
    const name = key.slice(2);
    if (next === undefined || next.startsWith("--")) out[name] = true;
    else { out[name] = next; i++; }
  }
  return out;
}

const args = parseArgs(process.argv);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const chromePath = args.chrome || process.env.HOROSA_CHROME ||
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 9600 + Math.floor(Math.random() * 300);
const userDataDir = path.join(os.tmpdir(), `hrs-app-probe-${process.pid}-${Date.now()}`);

const chrome = spawn(chromePath, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
  "--no-default-browser-check", "--disable-background-networking", "--disable-sync",
  "--disable-extensions", "--mute-audio",
  `--remote-debugging-port=${port}`, `--user-data-dir=${userDataDir}`,
  `--window-size=${Number(args.width)},${Number(args.height)}`, "about:blank",
], { stdio: "ignore" });

let ws;
let nextId = 1;
const pending = new Map();
const consoleErrors = [];
const consoleWarnings = [];
const requests = new Map(); // requestId -> {method,url,t0,status,ms,type,failed}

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
    } catch { /* not up yet */ }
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
      if (data.error) reject(new Error(`${data.error.message}`));
      else resolve(data.result);
      return;
    }
    const { method, params } = data;
    if (method === "Runtime.consoleAPICalled") {
      const text = (params.args || []).map((a) => a.value ?? a.description ?? a.type).join(" ");
      if (params.type === "error") consoleErrors.push(text);
      else if (params.type === "warning") consoleWarnings.push(text);
    } else if (method === "Runtime.exceptionThrown") {
      const d = params.exceptionDetails || {};
      consoleErrors.push(`${d.text || "exception"} ${d.exception?.description || ""}`.trim());
    } else if (method === "Network.requestWillBeSent") {
      requests.set(params.requestId, {
        method: params.request.method, url: params.request.url,
        type: params.type, t0: Date.now(),
      });
    } else if (method === "Network.responseReceived") {
      const rec = requests.get(params.requestId);
      if (rec) { rec.status = params.response.status; rec.ms = Date.now() - rec.t0; }
    } else if (method === "Network.loadingFailed") {
      const rec = requests.get(params.requestId);
      if (rec) { rec.failed = params.errorText; rec.ms = Date.now() - rec.t0; }
    }
  });
}

async function evalJs(expression) {
  const result = await send("Runtime.evaluate", {
    expression, awaitPromise: true, returnByValue: true, userGesture: true,
  });
  if (result.exceptionDetails) {
    const d = result.exceptionDetails;
    throw new Error(`eval failed: ${d.text} ${d.exception?.description ?? ""}`);
  }
  return result.result.value;
}

async function screenshot(file, full) {
  const abs = path.resolve(file);
  await mkdir(path.dirname(abs), { recursive: true });
  let clip;
  if (full) {
    const m = await send("Page.getLayoutMetrics");
    const cs = m.cssContentSize || m.contentSize;
    clip = { x: 0, y: 0, width: Math.ceil(cs.width), height: Math.min(Math.ceil(cs.height), 20000), scale: 1 };
  }
  const shot = await send("Page.captureScreenshot", { format: "png", ...(clip ? { clip, captureBeyondViewport: true } : {}) });
  await writeFile(abs, Buffer.from(shot.data, "base64"));
  return abs;
}

/** 点击一个包含给定文本的可点击元素。 */
async function clickText(label) {
  return evalJs(`(() => {
    const needle = ${JSON.stringify(String(label))}.replace(/\\s+/g, "");
    const nodes = [...document.querySelectorAll("button, [role=button], a, summary, .mobile-vertical-technique-tile, .hover-technique-chip, li, div[tabindex]")];
    const el = nodes.find((n) => {
      const r = n.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      return ((n.innerText || n.textContent || "").replace(/\\s+/g, "")).includes(needle);
    });
    if (!el) return { ok: false, reason: "not-found", needle: ${JSON.stringify(String(label))} };
    el.scrollIntoView({ block: "center" });
    el.click();
    return { ok: true, text: (el.innerText || el.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 60) };
  })()`);
}

async function clickSelector(selector) {
  return evalJs(`(() => {
    const nodes = [...document.querySelectorAll(${JSON.stringify(String(selector))})];
    const el = nodes.find((n) => n.getBoundingClientRect().width > 0) || nodes[0];
    if (!el) return { ok: false, reason: "not-found", sel: ${JSON.stringify(String(selector))} };
    el.scrollIntoView({ block: "center" });
    el.click();
    return { ok: true, text: (el.innerText || el.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 60) };
  })()`);
}

const SUMMARY = `(() => ({
  hash: location.hash,
  title: document.title,
  text: (document.body.innerText || "").replace(/\\s+/g, " ").slice(0, 600),
  buttons: [...document.querySelectorAll("button, [role=button]")]
    .filter((b) => b.getBoundingClientRect().width > 0)
    .map((b) => (b.innerText || b.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 24))
    .filter(Boolean).slice(0, 60),
  counts: {
    canvases: document.querySelectorAll("canvas").length,
    svgs: document.querySelectorAll("svg").length,
    tables: document.querySelectorAll("table").length,
    inputs: document.querySelectorAll("input, select, textarea").length,
  },
}))()`;

function apiSummary() {
  const rows = [...requests.values()];
  const api = rows.filter((r) => /\/api\//.test(r.url));
  return {
    all: rows.length,
    apiCalls: api.map((r) => ({
      method: r.method,
      url: r.url.length > 160 ? `${r.url.slice(0, 160)}…` : r.url,
      status: r.status ?? null,
      ms: r.ms ?? null,
      failed: r.failed ?? null,
    })),
    failures: rows.filter((r) => r.failed || (r.status && r.status >= 400)).map((r) => ({
      url: r.url.length > 160 ? `${r.url.slice(0, 160)}…` : r.url,
      status: r.status ?? null,
      failed: r.failed ?? null,
    })),
  };
}

async function main() {
  await connect();
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Emulation.setDeviceMetricsOverride", {
    width: Number(args.width), height: Number(args.height), deviceScaleFactor: 2,
    mobile: args.desktop ? false : true,
    screenWidth: Number(args.width), screenHeight: Number(args.height),
  });
  if (!args.desktop) await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 5 });

  const nav = await send("Page.navigate", { url: args.url });
  if (nav.errorText) throw new Error(`navigate failed: ${nav.errorText}`);
  await sleep(300);
  await evalJs("new Promise((r)=>{ if(document.readyState==='complete') r(1); else window.addEventListener('load',()=>r(1),{once:true}); })");
  await sleep(Number(args.wait));

  const shots = [];
  const steps = [];
  const report = { url: args.url, initial: await evalJs(SUMMARY) };
  if (args.shot) shots.push(await screenshot(String(args.shot), !!args.full));

  if (args["steps-file"]) {
    const list = JSON.parse(await readFile(path.resolve(String(args["steps-file"])), "utf8"));
    for (const step of list) {
      const entry = { name: step.name ?? null };
      if (step.wait) await sleep(Number(step.wait));
      if (step.clickText) entry.click = await clickText(step.clickText);
      if (step.click) entry.click = await clickSelector(step.click);
      if (step.after) await sleep(Number(step.after));
      if (step.eval) entry.value = await evalJs(String(step.eval));
      if (step.summary) entry.summary = await evalJs(SUMMARY);
      if (step.shot) {
        const file = await screenshot(String(step.shot), !!step.full);
        shots.push(file);
        entry.shot = file;
      }
      steps.push(entry);
      process.stderr.write(`[app-probe] ${step.name ?? ""} ok\n`);
    }
  }

  const api = apiSummary();
  Object.assign(report, {
    final: await evalJs(SUMMARY),
    consoleErrors: consoleErrors.slice(0, 40),
    consoleWarnings: consoleWarnings.slice(0, 20),
    requests: { total: api.all, apiCalls: api.apiCalls, failures: api.failures },
    steps,
    shots,
  });
  if (args.report) {
    const abs = path.resolve(String(args.report));
    await mkdir(path.dirname(abs), { recursive: true });
    await writeFile(abs, JSON.stringify(report, null, 2) + "\n");
  }
  process.stdout.write(JSON.stringify(report, null, 2) + "\n");
  await send("Browser.close").catch(() => {});
  await sleep(200);
  chrome.kill();
  try { ws.close(); } catch { /* ignore */ }
  process.exit(0);
}

main().catch(async (error) => {
  process.stderr.write(String(error?.stack || error) + "\n");
  try { chrome.kill(); } catch { /* ignore */ }
  process.exit(1);
});
