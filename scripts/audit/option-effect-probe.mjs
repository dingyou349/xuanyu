#!/usr/bin/env node
/**
 * 选项效果探针：验证「切换设置面板里的每个选项，计算结果确实随之变化」。
 *
 * 动机：技法页的设置面板可能渲染了选项却没接线 —— 选项存在 ≠ 生效。
 * 本探针逐个选项切换并采集结果区指纹，同一控件下指纹数 == 1 即该控件对所有选项无效果（可疑）。
 *
 * 用法:
 *   node scripts/audit/option-effect-probe.mjs --technique guolao \
 *        [--controls "星盘样式,宿度制,命度法"] [--max-options 6] [--out .artifacts/option-effect]
 *
 * 输出: <out>/<technique>.json + 控制台摘要。只读观测，不改应用。
 */
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const BASE = "http://127.0.0.1:5173";

function parseArgs(argv) {
  const out = { technique: null, controls: null, maxOptions: 6, out: ".artifacts/option-effect", wait: 4200 };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i]; const v = argv[i + 1];
    if (!k.startsWith("--")) continue;
    const name = k.slice(2);
    if (v === undefined || v.startsWith("--")) { out[name] = true; continue; }
    out[name] = name === "maxOptions" ? Number(v) : v; i++;
  }
  if (typeof out.controls === "string") out.controls = out.controls.split(",").map((s) => s.trim()).filter(Boolean);
  return out;
}
const args = parseArgs(process.argv);
if (!args.technique) { console.error("--technique required"); process.exit(2); }
const OUT = path.resolve(args.out);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── 裸 CDP ────────────────────────────────────────────────────────────────
const CHROME = process.env.HOROSA_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 9900 + Math.floor(Math.random() * 300);
const userDataDir = path.join(os.tmpdir(), `hrs-opteff-${process.pid}-${Date.now()}`);
const chrome = spawn(CHROME, [
  "--headless=new", "--disable-gpu", "--hide-scrollbars", "--no-first-run",
  "--no-default-browser-check", "--disable-background-networking", "--disable-sync",
  "--disable-extensions", "--mute-audio", "--window-size=1600,1000",
  `--remote-debugging-port=${port}`, `--user-data-dir=${userDataDir}`, "about:blank",
], { stdio: "ignore" });

let ws, nextId = 1;
const pending = new Map();
function send(method, params = {}) {
  const id = nextId++;
  ws.send(JSON.stringify({ id, method, params }));
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }));
}
async function connect() {
  const deadline = Date.now() + 25000;
  let target = null;
  while (Date.now() < deadline) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      target = list.find((t) => t.type === "page");
      if (target) break;
    } catch {}
    await sleep(150);
  }
  if (!target) throw new Error("chrome devtools target not found");
  ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((res, rej) => {
    ws.addEventListener("open", res, { once: true });
    ws.addEventListener("error", rej, { once: true });
  });
  ws.addEventListener("message", (msg) => {
    const d = JSON.parse(msg.data);
    if (d.id && pending.has(d.id)) {
      const { resolve, reject } = pending.get(d.id);
      pending.delete(d.id);
      if (d.error) reject(new Error(d.error.message)); else resolve(d.result);
    }
  });
  await send("Page.enable");
  await send("Runtime.enable");
}
async function evalJs(expression) {
  const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result.value;
}
async function goto(url) { await send("Page.navigate", { url }); await sleep(5200); }

// ── 页面内脚本 ────────────────────────────────────────────────────────────
/** 结果区指纹：取结果容器的归一化文本的简易 hash + 长度，用于判断「选项是否影响结果」。 */
const FINGERPRINT = `(() => {
  const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
  // 结果区：优先已知容器，退回主区域
  const root = document.querySelector('[data-testid="result-shell"], .result-shell, main') || document.body;
  const t = norm(root.innerText || '');
  let h = 5381;
  for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0;
  return { hash: h.toString(16), len: t.length, head: t.slice(0, 160) };
})()`;

/** 点「开始排盘」进入结果态。刻意不遍历 aria-expanded=false —— 那会连导航类折叠钮一起点到，
 *  实测会把页面点离技法页；而排盘后设置面板本身就是展开的。 */
const PREPARE = `(async () => {
  const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
  const norm=(s)=>(s||'').replace(/\\s+/g,' ').trim();
  const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().includes('开始排盘'));
  if(b){ b.click(); await sleep(9000); await sleep(800); return { clicked: true, url: location.hash }; }
  await sleep(1500);
  return {
    clicked: false,
    url: location.hash,
    buttons: [...document.querySelectorAll('button')].map(x=>norm(x.textContent)).filter(t=>t&&t.length<=16).slice(0,40),
    textHead: norm(document.body.innerText||'').slice(0, 300),
  };
})()`;

/** 列出可切换的下拉及其标签。 */
const LIST_CONTROLS = `(() => {
  const vis=(el)=>{if(!el)return false;const r=el.getBoundingClientRect();if(r.width<1||r.height<1)return false;const s=getComputedStyle(el);return s.visibility!=='hidden'&&s.display!=='none';};
  const norm=(s)=>(s||'').replace(/\\s+/g,' ').trim();
  return [...document.querySelectorAll('[aria-haspopup="listbox"]')].filter(vis).map((el, i) => {
    const box = el.closest('.flex.flex-col') || el.parentElement?.parentElement || el.parentElement;
    return { i, label: norm(box?.querySelector('label')?.textContent) || norm(el.getAttribute('aria-label')||el.getAttribute('title')||'') };
  });
})()`;

/** 关闭可能残留的浮层（下拉/弹窗）。
 *  必要性：某些选项本身会打开编辑器弹窗（如「自定义…（编辑十干四化并存入本机）」），
 *  弹窗留在页面上会污染后续控件的 [role=option] 查询，制造假阳性。 */
const DISMISS = `(async () => {
  const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
  for (let i=0;i<3;i++){
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape', keyCode:27, bubbles:true }));
    document.activeElement?.dispatchEvent?.(new KeyboardEvent('keydown', { key:'Escape', keyCode:27, bubbles:true }));
    await sleep(180);
  }
  // 点右上角空白（避开任何控件）
  try { document.elementFromPoint(4, 4)?.click(); } catch {}
  await sleep(300);
  return true;
})()`;

/** 打开指定标签的下拉，返回选项文本。
 *  必须按「标签」而非下标定位：切换前面的控件会改变 DOM 顺序，下标会错位到别的控件
 *  （实测过：给「星曜庙旺体系」抽到了「十干四化流派」的选项，制造假阳性）。 */
const openControl = (label) => `(async () => {
  const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
  const vis=(el)=>{if(!el)return false;const r=el.getBoundingClientRect();if(r.width<1||r.height<1)return false;const s=getComputedStyle(el);return s.visibility!=='hidden'&&s.display!=='none';};
  const norm=(s)=>(s||'').replace(/\\s+/g,' ').trim();
  const want=${JSON.stringify(label)};
  const trig=()=>[...document.querySelectorAll('[aria-haspopup="listbox"]')].filter(vis).find(el=>{
    const box=el.closest('.flex.flex-col')||el.parentElement?.parentElement;
    return norm(box?.querySelector('label')?.textContent)===want;
  });
  const el=trig();
  if(!el) return null;
  el.click(); await sleep(420);
  const opts=[...document.querySelectorAll('[role=option]')].filter(vis).map(e=>norm(e.textContent));
  return { options: [...new Set(opts)] };
})()`;

/** 点选指定标签的下拉里文本匹配 option 的项，并回读控件当前值。 */
const pickOption = (label, option) => `(async () => {
  const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
  const vis=(el)=>{if(!el)return false;const r=el.getBoundingClientRect();if(r.width<1||r.height<1)return false;const s=getComputedStyle(el);return s.visibility!=='hidden'&&s.display!=='none';};
  const norm=(s)=>(s||'').replace(/\\s+/g,' ').trim();
  const want=${JSON.stringify(label)};
  const opt=${JSON.stringify(option)};
  const trig=()=>[...document.querySelectorAll('[aria-haspopup="listbox"]')].filter(vis).find(el=>{
    const box=el.closest('.flex.flex-col')||el.parentElement?.parentElement;
    return norm(box?.querySelector('label')?.textContent)===want;
  });
  // 下拉若未打开则先打开
  let opts=[...document.querySelectorAll('[role=option]')].filter(vis);
  if(!opts.length){
    const el=trig();
    if(!el) return {ok:false, why:'trigger missing'};
    el.click(); await sleep(420);
    opts=[...document.querySelectorAll('[role=option]')].filter(vis);
  }
  const hit=opts.find(e=>norm(e.textContent)===opt) || opts.find(e=>norm(e.textContent).includes(opt));
  if(!hit) return {ok:false, why:'option missing', have:opts.map(e=>norm(e.textContent)).slice(0,8)};
  hit.click();
  await sleep(${args.wait});
  // 回读控件当前值：点击若没被采纳（下拉被遮挡/动画未完成），必须识别出来，
  // 否则会把它记成「选项无差异」，产生假阳性。
  const t=trig();
  return {ok:true, value: t ? norm(t.textContent) : ''};
})()`;

// ── 主流程 ───────────────────────────────────────────────────────────────
async function main() {
  await mkdir(OUT, { recursive: true });
  await connect();
  await goto(`${BASE}/#chart/${args.technique}`);
  const prep = await evalJs(PREPARE);
  console.log(`[${args.technique}] PREPARE: ` + JSON.stringify(prep));

  const controls = await evalJs(LIST_CONTROLS);
  console.log(`[${args.technique}] 发现下拉控件 ${controls.length} 个: ${controls.map((c) => c.label || `#${c.i}`).join(" | ") || "(无)"}`);
  const wanted = args.controls ? controls.filter((c) => args.controls.some((w) => c.label.includes(w))) : controls;
  const report = { technique: args.technique, at: new Date().toISOString(), controls: [] };

  for (const c of wanted) {
    // 无标签控件无法稳定定位（切换其它控件后 DOM 顺序会变），跳过而不是冒险错位。
    if (!c.label) { console.log(`[${args.technique}] 跳过无标签控件 #${c.i}`); continue; }
    const rec = { index: c.i, label: c.label, options: [], fingerprints: {}, baseline: null };
    await evalJs(DISMISS);
    const opened = await evalJs(openControl(c.label));
    if (!opened || !opened.options.length) { rec.note = "no options"; report.controls.push(rec); continue; }
    rec.options = opened.options.slice(0, args.maxOptions);

    // 基线：先记录当前值下的结果
    rec.baseline = await evalJs(FINGERPRINT);

    for (const opt of rec.options) {
      const r = await evalJs(pickOption(c.label, opt));
      if (!r?.ok) { rec.fingerprints[opt] = `SKIP(${r?.why || "?"})`; continue; }
      // 校验选中是否被采纳：触发器文本应含该选项标签。未采纳 → SKIP，不计入差异判定。
      const shown = String(r.value || "").replace(/▾\s*$/, "").trim();
      if (!shown || !(shown.includes(opt) || opt.includes(shown))) {
        rec.fingerprints[opt] = `SKIP(未采纳: 控件显示「${shown || "?"}」)`;
        continue;
      }
      const fp = await evalJs(FINGERPRINT);
      rec.fingerprints[opt] = `${fp.hash}/${fp.len}`;
    }
    const distinct = new Set(Object.values(rec.fingerprints).filter((v) => !String(v).startsWith("SKIP")));
    rec.distinctResults = distinct.size;
    rec.effective = distinct.size > 1;
    report.controls.push(rec);
    console.log(`[${args.technique}] ${rec.label || "(未标注)"} → 选项 ${rec.options.length}，不同结果 ${distinct.size} ${rec.effective ? "✓ 生效" : "✗ 无差异（可疑）"}`);
  }

  await writeFile(path.join(OUT, `${args.technique}.json`), JSON.stringify(report, null, 2));
  const bad = report.controls.filter((c) => c.options.length && c.effective === false);
  console.log(`\n${args.technique}: ${report.controls.length} 个控件，其中无差异 ${bad.length} 个`);
  if (bad.length) console.log("可疑控件：" + bad.map((b) => b.label || `#${b.index}`).join("、"));
  try { chrome.kill(); } catch {}
  process.exit(0);
}

main().catch((e) => { console.error("probe failed:", e); try { chrome.kill(); } catch {} process.exit(1); });
