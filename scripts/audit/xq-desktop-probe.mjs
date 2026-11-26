#!/usr/bin/env node
/**
 * 星阙桌面端（Electron 同款打包 UI）自动探针。
 *
 * 桌面端渲染器实际是 Umi 打包的静态站点：
 *   file:///<embedded-runtime>/rt/bundle/dist-file/index.html
 *     ?srv=http://127.0.0.1:9999&chartSrv=http://127.0.0.1:8899&kentangSrv=http://127.0.0.1:8899
 * 因此可以用无头 Chrome 直接打开它，并借助 CDP Network 域抓取「桌面端自己发出的
 * 计算请求 + 原始响应」，用于与 horosa-mobile 的算法/UI 逐功能比对。只读观测，不改桌面端。
 *
 * 用法：
 *   node scripts/audit/xq-desktop-probe.mjs --steps-file scripts/audit/xq-steps.json \
 *        --out .artifacts/xq-desktop/report.json --capture .artifacts/xq-desktop/network.json
 */
import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const DEFAULT_BUNDLE =
  "C:/Users/mi/AppData/Local/HorosaDesktop/embedded-runtime/2e01b672faf2cbee4145dba1e1bc4453d2a69eba/rt/bundle/dist-file/index.html";

function parseArgs(argv) {
  const out = { width: 1440, height: 900, wait: 2500, dsf: 1 };
  for (let i = 2; i < argv.length; i++) {
    const key = argv[i];
    const next = argv[i + 1];
    if (key.startsWith("--")) {
      const name = key.slice(2);
      if (next === undefined || next.startsWith("--")) out[name] = true;
      else {
        out[name] = next;
        i++;
      }
    }
  }
  return out;
}

const args = parseArgs(process.argv);
const width = Number(args.width);
const height = Number(args.height);
const waitMs = Number(args.wait);
const chromePath =
  args.chrome || process.env.HOROSA_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 9500 + Math.floor(Math.random() * 400);
const userDataDir = path.join(os.tmpdir(), `xq-desktop-probe-${process.pid}-${Date.now()}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const bundle = String(args.bundle || DEFAULT_BUNDLE);
const srv = String(args.srv || "http://127.0.0.1:9999");
const chartSrv = String(args["chart-srv"] || "http://127.0.0.1:8899");
const url =
  "file:///" +
  bundle +
  `?srv=${encodeURIComponent(srv)}&chartSrv=${encodeURIComponent(chartSrv)}&kentangSrv=${encodeURIComponent(chartSrv)}&v=${Date.now()}#/`;

const chrome = spawn(
  chromePath,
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
    "--allow-file-access-from-files",
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    `--window-size=${width},${height}`,
    "about:blank",
  ],
  { stdio: "ignore" },
);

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
    } catch {
      /* browser not up yet */
    }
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
      if (data.method === "Network.requestWillBeSent") onRequest(data.params);
      else if (data.method === "Network.loadingFinished") onFinished(data.params);
    }
  });
}

// ── 网络抓取：桌面端自己发出的计算请求 + 原始响应（只依赖 core 端口）──────────
const CORE_PORTS = /:(9999|8899)\//;
const requests = new Map(); // requestId -> {url, method, postData, ts}
const captured = [];
const MAX_BODY = 3_000_000;

function onRequest(p) {
  const req = p.request || {};
  if (!req.url || !CORE_PORTS.test(req.url)) return;
  requests.set(p.requestId, {
    requestId: p.requestId,
    url: req.url,
    method: req.method,
    postData: req.postData ? String(req.postData).slice(0, 200_000) : undefined,
    headers: req.headers,
    ts: Date.now(),
  });
}

async function onFinished(p) {
  const rec = requests.get(p.requestId);
  if (!rec) return;
  requests.delete(p.requestId);
  try {
    const body = await send("Network.getResponseBody", { requestId: p.requestId });
    const text = String(body.body || "");
    if (text.length > MAX_BODY) return;
    captured.push({ ...rec, status: p.status || null, responseText: text.slice(0, MAX_BODY) });
  } catch {
    captured.push({ ...rec, status: null, responseText: null });
  }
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

async function clickTextOnce(label) {
  return evalJs(`(() => {
    const needle = ${JSON.stringify(label)};
    const norm = (s) => (s || "").replace(/\\s+/g, "").trim();
    const visible = (n) => {
      const r = n.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return false;
      const s = getComputedStyle(n);
      return s.visibility !== "hidden" && s.display !== "none";
    };
    const nodes = [...document.querySelectorAll("button, [role=button], a, [role=tab], [role=option], li, span, div")];
    const scored = nodes.filter(visible).map((n) => {
      const r = n.getBoundingClientRect();
      const t = norm(n.innerText || n.textContent);
      let score = 9;
      if (t === needle) score = 0;
      else if (t.startsWith(needle) && t.length <= needle.length + 4) score = 1;
      else if (t.includes(needle)) score = 2;
      return { n, score, area: r.width * r.height, text: (n.innerText || n.textContent || "").replace(/\\s+/g, " ").trim().slice(0, 40) };
    }).filter((x) => x.score < 9);
    if (!scored.length) return { ok: false, reason: "not found", needle };
    scored.sort((a, b) => a.score - b.score || a.area - b.area);
    const pick = scored[0];
    const el = pick.n;
    el.scrollIntoView({ block: "center" });
    const r = el.getBoundingClientRect();
    const opts = { bubbles: true, cancelable: true, view: window, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
    for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup"]) {
      try { el.dispatchEvent(new MouseEvent(type, opts)); } catch (e) { /* noop */ }
    }
    el.click();
    return { ok: true, text: pick.text, tag: el.tagName, cls: String(el.className || "").slice(0, 80), score: pick.score };
  })()`);
}

async function clickSelectorOnce(selector) {
  return evalJs(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return { ok: false, reason: "not found", selector: ${JSON.stringify(selector)} };
    el.scrollIntoView({ block: "center" });
    el.click();
    return { ok: true };
  })()`);
}

async function screenshot(filePath, full = false) {
  const params = { format: "png", captureBeyondViewport: !!full };
  if (full) {
    const m = await send("Page.getLayoutMetrics");
    const size = m.cssContentSize || m.contentSize;
    params.clip = { x: 0, y: 0, width: Math.ceil(size.width), height: Math.ceil(size.height), scale: 1 };
  }
  const shot = await send("Page.captureScreenshot", params);
  const out = path.resolve(String(filePath));
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, Buffer.from(shot.data, "base64"));
  return out;
}

const SNAPSHOT_JS = `(() => {
  const text = (s) => (s || "").replace(/\\s+/g, " ").trim();
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
  };
  const tabs = [...document.querySelectorAll('[role=tab], .ant-tabs-tab, .ant-segmented-item')]
    .filter(visible).map((e) => text(e.innerText || e.textContent)).filter(Boolean);
  const buttons = [...document.querySelectorAll("button")].filter(visible)
    .map((e) => text(e.innerText || e.textContent)).filter(Boolean).slice(0, 80);
  const tables = [...document.querySelectorAll("table")].filter(visible).map((t) => {
    const rows = [...t.querySelectorAll("tr")].slice(0, 30).map((tr) =>
      [...tr.querySelectorAll("th,td")].map((c) => text(c.innerText || c.textContent)).join("|"));
    return rows;
  });
  const selects = [...document.querySelectorAll(".ant-select")].filter(visible).map((s) => text(s.innerText));
  return {
    title: document.title,
    hash: location.hash,
    bodyText: text(document.body.innerText).slice(0, 4000),
    tabs,
    buttons,
    selects,
    tables,
    svgCount: document.querySelectorAll("svg").length,
    canvasCount: document.querySelectorAll("canvas").length,
  };
})()`;

async function main() {
  await connect();
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable", { maxTotalBufferSize: 200_000_000 });
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: Number(args.dsf || 1),
    mobile: false,
    screenWidth: width,
    screenHeight: height,
  });
  const nav = await send("Page.navigate", { url });
  if (nav.errorText) throw new Error(`navigate failed: ${nav.errorText}`);
  await sleep(500);
  await evalJs(
    "new Promise((resolve)=>{ if(document.readyState==='complete') resolve(1); else window.addEventListener('load',()=>resolve(1),{once:true}); })",
  );
  await sleep(waitMs);

  const steps = args["steps-file"]
    ? JSON.parse(await readFile(path.resolve(String(args["steps-file"])), "utf8"))
    : [];
  const results = [];
  const boot = await evalJs(SNAPSHOT_JS);
  results.push({ name: "boot", snapshot: boot });
  if (args.shot) await screenshot(String(args.shot));

  for (const step of steps) {
    const entry = { name: step.name || null };
    try {
      if (step.wait) await sleep(Number(step.wait));
      if (step.clickText) entry.click = await clickTextOnce(String(step.clickText));
      if (step.click) entry.click = await clickSelectorOnce(String(step.click));
      if (step.clickTexts) {
        entry.clicks = [];
        for (const t of step.clickTexts) {
          entry.clicks.push(await clickTextOnce(String(t)));
          await sleep(Number(step.between || 400));
        }
      }
      if (step.eval) entry.value = await evalJs(String(step.eval));
      if (step.after) await sleep(Number(step.after));
      if (step.shot) entry.shot = await screenshot(String(step.shot), !!step.full);
      if (step.snapshot !== false) entry.snapshot = await evalJs(SNAPSHOT_JS);
    } catch (error) {
      entry.error = String(error && error.message ? error.message : error);
    }
    results.push(entry);
    process.stderr.write(`[xq] step ${step.name || ""} ${entry.error ? "ERROR: " + entry.error : "ok"}\n`);
  }

  const report = {
    url,
    bundle,
    srv,
    chartSrv,
    boot,
    steps: results,
    capturedRequests: captured.length,
    captured,
  };
  const out = path.resolve(String(args.out || ".artifacts/xq-desktop/report.json"));
  await mkdir(path.dirname(out), { recursive: true });
  await writeFile(out, JSON.stringify(report, null, 1), "utf8");
  if (args.capture) {
    const cap = path.resolve(String(args.capture));
    await mkdir(path.dirname(cap), { recursive: true });
    await writeFile(cap, JSON.stringify(captured, null, 1), "utf8");
  }
  process.stdout.write(JSON.stringify({ ok: true, out, captured: captured.length, steps: results.length }, null, 1) + "\n");
}

main()
  .catch((error) => {
    process.stderr.write(String(error && error.stack ? error.stack : error) + "\n");
    process.exitCode = 1;
  })
  .finally(() => {
    try {
      ws && ws.close();
    } catch {
      /* noop */
    }
    try {
      chrome.kill();
    } catch {
      /* noop */
    }
    setTimeout(() => process.exit(process.exitCode || 0), 100);
  });

