#!/usr/bin/env node
/**
 * 控制台/网络探针：打开页面、执行点击、打印 console 与失败请求。
 * 用法：node scripts/audit/console-probe.mjs --url http://127.0.0.1:5173/ --click 星运 --wait 9000
 */
import { spawn } from "node:child_process";
import path from "node:path";
import os from "node:os";

const args = {};
for (let i = 2; i < process.argv.length; i++) {
  const k = process.argv[i];
  if (k.startsWith("--")) {
    args[k.slice(2)] = process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[++i] : true;
  }
}
const width = Number(args.width || 390);
const height = Number(args.height || 844);
const waitMs = Number(args.wait || 9000);
const chromePath = "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 9800 + Math.floor(Math.random() * 100);
const userDataDir = path.join(os.tmpdir(), `hrs-console-${process.pid}-${Date.now()}`);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(
  chromePath,
  ["--headless=new", "--disable-gpu", "--no-first-run", "--no-default-browser-check",
   `--remote-debugging-port=${port}`, `--user-data-dir=${userDataDir}`, `--window-size=${width},${height}`, "about:blank"],
  { stdio: "ignore" },
);

let ws;
let nextId = 1;
const pending = new Map();
const logs = [];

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
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === "page");
      if (target) break;
    } catch { /* retry */ }
    await sleep(120);
  }
  if (!target) throw new Error("no target");
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => { ws.addEventListener("open", res, { once: true }); ws.addEventListener("error", rej, { once: true }); });
  ws.addEventListener("message", (msg) => {
    const d = JSON.parse(msg.data);
    if (d.id && pending.has(d.id)) {
      const { resolve, reject } = pending.get(d.id);
      pending.delete(d.id);
      d.error ? reject(new Error(d.error.message)) : resolve(d.result);
    } else if (d.method === "Runtime.consoleAPICalled") {
      const text = (d.params.args || []).map((a) => a.value ?? a.description ?? a.type).join(" ");
      logs.push({ type: `console.${d.params.type}`, text: String(text).slice(0, 400) });
    } else if (d.method === "Runtime.exceptionThrown") {
      logs.push({ type: "exception", text: String(d.params.exceptionDetails?.exception?.description || d.params.exceptionDetails?.text).slice(0, 500) });
    } else if (d.method === "Log.entryAdded") {
      logs.push({ type: `log.${d.params.entry.level}`, text: String(d.params.entry.text).slice(0, 400) });
    } else if (d.method === "Network.responseReceived") {
      const r = d.params.response;
      if (r.url.includes("/api/v1/")) logs.push({ type: "net", text: `${r.status} ${r.url}` });
    } else if (d.method === "Network.loadingFailed") {
      logs.push({ type: "net.failed", text: String(d.params.errorText).slice(0, 200) });
    }
  });
}

async function evalJs(expression) {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " " + (r.exceptionDetails.exception?.description || ""));
  return r.result.value;
}

async function main() {
  await connect();
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Log.enable");
  await send("Network.enable");
  await send("Page.navigate", { url: args.url });
  await sleep(Number(args.boot || 6000));
  const clickOne = async (needle) => {
    const res = await evalJs(`(() => {
      const needle = ${JSON.stringify(needle)};
      const nodes = [...document.querySelectorAll("button, [role=button], a")];
      const el = nodes.find((n) => {
        const r = n.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (n.innerText || "").replace(/\\s+/g, "").includes(needle);
      });
      if (!el) return "not-found";
      el.click();
      return "clicked:" + (el.innerText || "").replace(/\\s+/g, " ").trim().slice(0, 30);
    })()`);
    process.stderr.write(`[probe] click ${needle} -> ${res}\n`);
    return res;
  };
  if (args.clicks) {
    for (const label of String(args.clicks).split(",").map((s) => s.trim()).filter(Boolean)) {
      await clickOne(label);
      await sleep(Number(args.between || 1800));
    }
  } else if (args.click) {
    await clickOne(String(args.click));
  }
  await sleep(waitMs);
  const summary = await evalJs(`(()=>{const t=document.body.innerText.replace(/\\s+/g,' ');return {len:t.length, chips:[...document.querySelectorAll('.radix-chip')].map(e=>e.innerText.trim()), msg:t.includes('没有真实出生星盘')}})()`);
  console.log(JSON.stringify({ summary, logs }, null, 1));
}

main().catch((e) => { console.error(e); process.exitCode = 1; }).finally(() => {
  try { ws && ws.close(); } catch {}
  try { chrome.kill(); } catch {}
  setTimeout(() => process.exit(process.exitCode || 0), 100);
});
