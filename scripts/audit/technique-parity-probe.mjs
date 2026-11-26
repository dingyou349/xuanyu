#!/usr/bin/env node
/**
 * 技法比对探针：同时驱动「参考端」与「重构端」，逐技法抽取
 *   标题 / 页内页签 / 设置面板控件与选项 / 盘式切换器 / 结果区段标题 / 正文指纹。
 * 只读观测，不改任何一端。
 *
 * 用法:
 *   node scripts/audit/technique-parity-probe.mjs --out .artifacts/technique-parity
 *        [--side refactor|reference|both] [--only <menuId,...>] [--headful]
 *
 * 输出:
 *   <out>/refactor.json   <out>/reference.json   <out>/summary.md
 *
 * 为什么用裸 CDP：仓库既有 ui-probe.mjs / xq-desktop-probe.mjs 就是这个模式，
 * 零 npm 依赖，避免为一次性比对引入 playwright/puppeteer。
 */
import { spawn } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

// ── 目标端 ────────────────────────────────────────────────────────────────
const REFACTOR_BASE = "http://127.0.0.1:5173";
const REFERENCE_URL =
  "http://127.0.0.1:8000/index.html" +
  "?srv=http%3A%2F%2F127.0.0.1%3A19099" +
  "&chartSrv=http%3A%2F%2F127.0.0.1%3A19089" +
  "&kentangSrv=http%3A%2F%2F127.0.0.1%3A19089";

/** 重构端 27 主菜单（web/src/design/techniqueMenu.ts 的 id，顺序一致）。 */
const REFACTOR_MENUS = [
  "astrochart", "direction", "bazi", "ziwei", "guolao", "indiachart",
  "auxchart", "relativechart", "shusuan", "mingother",
  "sanshiunited", "liureng", "dunjia", "guazhan", "taiyi",
  "jieqichart", "fengshui", "tarot", "cnyibu",
  "aianalysis", "planetarium", "calendar", "cntradition", "xuanshi",
  "astrochart3D", "astrodata", "zeri",
];

/** 参考端 27 主标签（astrostudyui/src/pages/index.js navigationPages 的 label，顺序一致）。 */
const REFERENCE_TABS = [
  "占星", "星运", "八字", "紫微", "七政", "印占",
  "辅盘", "合盘", "数算", "其他",
  "三式", "六壬", "遁甲", "六爻", "太乙",
  "分至", "风水", "塔罗", "其他",
  "AI分析", "天文馆", "黄历", "辅助", "玄学史",
  "3D星盘", "数据库", "择日",
];

// ── 参数 ─────────────────────────────────────────────────────────────────
function parseArgs(argv) {
  const out = { out: ".artifacts/technique-parity", side: "both", only: null, headful: false, wait: 4500 };
  for (let i = 2; i < argv.length; i++) {
    const k = argv[i];
    const v = argv[i + 1];
    if (!k.startsWith("--")) continue;
    const name = k.slice(2);
    if (name === "headful") { out.headful = true; continue; }
    if (v === undefined || v.startsWith("--")) { out[name] = true; continue; }
    out[name] = v; i++;
  }
  if (typeof out.only === "string") out.only = out.only.split(",").map((s) => s.trim()).filter(Boolean);
  return out;
}
const args = parseArgs(process.argv);
const OUT = path.resolve(args.out);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ── 浏览器（裸 CDP） ──────────────────────────────────────────────────────
const CHROME =
  process.env.HOROSA_CHROME || "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe";
const port = 9500 + Math.floor(Math.random() * 400);
const userDataDir = path.join(os.tmpdir(), `hrs-parity-${process.pid}-${Date.now()}`);

const chromeArgs = [
  "--disable-gpu", "--hide-scrollbars", "--no-first-run",
  "--no-default-browser-check", "--disable-background-networking",
  "--disable-sync", "--disable-extensions", "--mute-audio",
  "--window-size=1600,1000",
  `--remote-debugging-port=${port}`,
  `--user-data-dir=${userDataDir}`,
  "about:blank",
];
if (!args.headful) chromeArgs.unshift("--headless=new");

const chrome = spawn(CHROME, chromeArgs, { stdio: "ignore" });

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
      if (d.error) reject(new Error(d.error.message));
      else resolve(d.result);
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
async function goto(url) {
  await send("Page.navigate", { url });
  await sleep(1500);
}

// ── 页面内抽取脚本（注入到被测页面执行） ──────────────────────────────────
/**
 * 通用抽取：
 *  - headings: 可见的 h1-h4
 *  - tabs: role=tab / antd tab 的文本
 *  - selects: 原生 select 与 antd select 的「当前值」（选项列表由 host 侧另开下拉读取）
 *  - buttons: 可见按钮文本（截断，去重）
 *  - text: 正文归一化文本（用于指纹与关键值抓取）
 * 刻意保持通用：两端 DOM 结构完全不同，专用选择器会立刻失效。
 */
/** 展开页面上所有折叠区，避免只看到默认收起的面板（设置面板默认多为折叠）。 */
const EXPAND_ALL = `(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();
  const vis = (el) => { if(!el) return false; const r = el.getBoundingClientRect(); if(r.width<1||r.height<1) return false; const s=getComputedStyle(el); return s.visibility!=='hidden'&&s.display!=='none'; };
  let n = 0;
  // 只点「明确声明可展开且当前折叠」的元素，避免误触导航/提交按钮
  for (const el of [...document.querySelectorAll('[aria-expanded="false"]')].filter(vis)) {
    const t = norm(el.textContent);
    if (t.length > 40) continue;
    try { el.click(); n++; await sleep(120); } catch {}
  }
  await sleep(500);
  return n;
})()`;

const EXTRACT = `(() => {
  const vis = (el) => {
    if (!el) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const s = getComputedStyle(el);
    return s.visibility !== 'hidden' && s.display !== 'none' && s.opacity !== '0';
  };
  const norm = (s) => (s || '').replace(/\\s+/g, ' ').trim();

  const headings = [...document.querySelectorAll('h1,h2,h3,h4')].filter(vis).map(e => norm(e.textContent)).filter(Boolean);

  const tabs = [...document.querySelectorAll('[role=tab],.ant-tabs-tab,.xy-tab')].filter(vis)
    .map(e => norm(e.textContent)).filter(Boolean);

  const SEL = 'select, .ant-select, [aria-haspopup="listbox"], [role=combobox]';
  /**
   * 控件标签多级回退。此前只找「同容器内的 <label>」，参考端（antd）几乎全部落空 →
   * 报告里满屏「未标注#N」，进而把「时间步进」和「流派预设」错位配成一对来 diff。
   */
  const labelOf = (el) => {
    const al = norm(el.getAttribute('aria-label') || '');
    if (al) return al;
    const lb = el.getAttribute('aria-labelledby');
    if (lb) { const t = document.getElementById(lb); if (t && norm(t.textContent)) return norm(t.textContent); }
    // antd 表单项
    const item = el.closest('.ant-form-item, .ant-row');
    if (item) {
      const l = item.querySelector('.ant-form-item-label, label');
      if (l && norm(l.textContent)) return norm(l.textContent);
    }
    // 逐级向上找 <label>
    let box = el;
    for (let i = 0; i < 4 && box; i++) {
      const l = box.querySelector?.('label');
      if (l && norm(l.textContent)) return norm(l.textContent);
      box = box.parentElement;
    }
    // 前若干兄弟的短文本（antd 常把标题放在控件前面）
    let sib = el.previousElementSibling;
    for (let i = 0; i < 3 && sib; i++) {
      const t = norm(sib.textContent);
      if (t && t.length <= 16) return t;
      sib = sib.previousElementSibling;
    }
    // 同容器内的首个直接文本节点
    const parent = el.parentElement;
    if (parent) {
      const t = [...parent.childNodes]
        .filter((n) => n.nodeType === 3)
        .map((n) => norm(n.textContent))
        .filter(Boolean)[0];
      if (t && t.length <= 16) return t;
    }
    return norm(el.getAttribute('title') || '');
  };

  const selects = [...document.querySelectorAll(SEL)].filter(vis).map(s => {
    const tag = s.tagName.toLowerCase();
    let value = '';
    if (tag === 'select') value = norm(s.options[s.selectedIndex]?.textContent);
    else if (s.classList.contains('ant-select')) value = norm(s.querySelector('.ant-select-selection-item')?.textContent);
    else value = norm(s.textContent).replace(/[▾⌄\\s]+$/, '');
    return { kind: tag === 'select' ? 'native' : (s.classList.contains('ant-select') ? 'antd' : 'xq'), value, label: labelOf(s), count: tag === 'select' ? s.options.length : null };
  });
  // 去重：移动端抽屉/双栏镜像会把同一控件渲染两份，重复计数会让「仅本端有控件」虚增。
  {
    const seen = new Set();
    for (let i = selects.length - 1; i >= 0; i--) {
      const k = selects[i].label + '|' + selects[i].value + '|' + selects[i].kind;
      if (seen.has(k)) selects.splice(i, 1); else seen.add(k);
    }
  }

  const buttons = [...document.querySelectorAll('button,[role=button]')].filter(vis)
    .map(e => norm(e.textContent)).filter(t => t && t.length <= 24);
  const uniqButtons = [...new Set(buttons)];

  // 非下拉型设置：分段控件/单选组、开关。星运、辅盘、六爻等技法的设置不用下拉承载，
  // 只抽下拉会把这些技法的选项全部漏掉。
  const groups = [...document.querySelectorAll('[role=radiogroup],[role=tablist]')].filter(vis).map(g => {
    const box = g.parentElement || g;
    const label = norm(g.getAttribute('aria-label')
      || box.querySelector('label')?.textContent
      || box.previousElementSibling?.textContent
      || '');
    const opts = [...g.querySelectorAll('[role=radio],[role=tab]')].filter(vis)
      .map(r => norm(r.textContent)).filter(Boolean);
    return { label, options: [...new Set(opts)] };
  }).filter(g => g.options.length > 1);

  const switches = [...document.querySelectorAll('[role=switch],input[type=checkbox],[role=checkbox]')].filter(vis)
    .map(s => ({ label: norm(s.getAttribute('aria-label') || s.closest('label')?.textContent || ''), on: s.getAttribute('aria-checked') === 'true' || s.checked === true }))
    .filter(s => s.label);

  const text = norm(document.body.innerText || '');

  return { headings, tabs: [...new Set(tabs)], selects, buttons: uniqButtons, groups, switches, text, textLen: text.length };
})()`;

/** 打开页面上第 i 个下拉，读取其选项文本，然后关闭。antd 与自定义下拉分别处理。 */
const readDropdown = (i) => `(async () => {
  const sleep = (ms) => new Promise(r => setTimeout(r, ms));
  const vis = (el) => { if(!el) return false; const r = el.getBoundingClientRect(); if(r.width<1||r.height<1) return false; const s=getComputedStyle(el); return s.visibility!=='hidden'&&s.display!=='none'; };
  const norm = (s) => (s||'').replace(/\\s+/g,' ').trim();
  const nodes = [...document.querySelectorAll('select, .ant-select, [aria-haspopup="listbox"], [role=combobox]')].filter(vis);
  const el = nodes[${i}];
  if (!el) return null;
  const box = el.closest('.flex.flex-col') || el.parentElement?.parentElement || el.parentElement;
  const label = norm(box?.querySelector('label')?.textContent)
    || norm(el.getAttribute('title') || el.getAttribute('aria-label') || '');
  const trigger = el.querySelector('.ant-select-selector') || (el.tagName.toLowerCase() === 'select' ? el : (el.querySelector('button') || el));
  trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
  trigger.click();
  await sleep(450);
  let opts = [...document.querySelectorAll('.ant-select-item-option-content, [role=option], .xy-select-option')]
    .filter(vis).map(e => norm(e.textContent)).filter(Boolean);
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await sleep(200);
  document.body.click();
  await sleep(150);
  return { label, options: [...new Set(opts)] };
})()`;

/** 抓取「结果指纹」：五行/身强弱/格局/喜用等关键结论行，便于同参对拍。 */
const RESULT_KEYS = [
  "五行力量", "日主", "身强", "身弱", "同党", "格局", "喜用", "忌",
  "胎元", "命宫", "身宫", "串宫", "起运", "交运", "节气", "真太阳时",
  "月令司令", "神煞", "变格", "杂格", "化气", "空亡", "三围", "互容", "接纳",
];

// ── 采集：重构端 ─────────────────────────────────────────────────────────
/**
 * `--only` 同时接受两端的键：本端用英文 id（`dunjia`），参考端用中文标签（`遁甲`）。
 * 两个清单**同序**（REFACTOR_MENUS[i] ↔ REFERENCE_TABS[i]），故按下标配对翻译。
 * 此前两端各按自己的键过滤，`--only dunjia` 在参考端被过滤成空集、参考端整侧静默不出数据
 * （看起来像「参考端抓不到」）。
 */
const onlyHit = (index) => (only) => !only || only.includes(REFACTOR_MENUS[index]) || only.includes(REFERENCE_TABS[index]);

async function probeRefactor(only) {
  const ids = REFACTOR_MENUS.filter((_, i) => onlyHit(i)(only));
  const out = {};
  for (const id of ids) {
    const rec = { id, url: `${REFACTOR_BASE}/#chart/${id}` };
    try {
      await goto(rec.url);
      await sleep(args.wait);

      // 多数技法先停在输入态，设置面板与结果都要「开始排盘」之后才出现。
      const ran = await evalJs(`(async () => {
        const b=[...document.querySelectorAll('button')].find(x=>x.textContent.trim().includes('开始排盘'));
        if(!b) return false;
        b.click(); await new Promise(r=>setTimeout(r,8000)); return true;
      })()`);
      rec.autoRan = !!ran;
      if (ran) await sleep(1200);
      rec.expanded = await evalJs(EXPAND_ALL);

      const base = await evalJs(EXTRACT);
      rec.title = base.headings[0] || "";
      rec.tabs = base.tabs;
      rec.buttons = base.buttons;
      rec.selectCount = base.selects.length;
      rec.groups = base.groups || [];
      rec.switches = (base.switches || []).map((s) => s.label);
      rec.textLen = base.textLen;

      // 逐个下拉读选项（上限 24 个，避免巨型面板拖垮）
      const opts = [];
      const n = Math.min(base.selects.length, 24);
      for (let i = 0; i < n; i++) {
        try {
          const r = await evalJs(readDropdown(i));
          if (r && r.options && r.options.length) opts.push(r);
        } catch {}
      }
      rec.dropdowns = opts;

      const keys = await evalJs(`(() => {
        const t=(document.body.innerText||'');
        const keys=${JSON.stringify(RESULT_KEYS)};
        const out={};
        for(const k of keys){ const i=t.indexOf(k); if(i>=0) out[k]=t.slice(i, i+70).replace(/\\s+/g,' ').trim(); }
        return out;
      })()`);
      rec.resultKeys = keys;
    } catch (e) {
      rec.error = String(e.message || e).slice(0, 200);
    }
    out[id] = rec;
    console.log(`[refactor] ${id} ${rec.error ? "ERR " + rec.error : `dropdowns=${rec.dropdowns?.length ?? 0} tabs=${rec.tabs?.length ?? 0}`}`);
  }
  return out;
}

// ── 采集：参考端 ─────────────────────────────────────────────────────────
async function probeReference(only) {
  const labels = REFERENCE_TABS.filter((_, i) => onlyHit(i)(only));
  const out = {};
  await goto(REFERENCE_URL);
  await sleep(6000);

  for (const label of labels) {
    const rec = { label };
    try {
      // 点主标签：标签文本可能带图标/空白，用「包含」匹配并滚动可见后重试
      const clicked = await evalJs(`(async () => {
        const sleep=(ms)=>new Promise(r=>setTimeout(r,ms));
        const norm=(s)=>(s||'').replace(/\\s+/g,' ').trim();
        const want=${JSON.stringify(label)};
        for (let attempt=0; attempt<3; attempt++) {
          const tabs=[...document.querySelectorAll('.ant-tabs-tab')];
          const t=tabs.find(x=>norm(x.textContent)===want) || tabs.find(x=>norm(x.textContent).includes(want));
          if (t) {
            try { t.scrollIntoView({block:'nearest'}); } catch {}
            t.click();
            await sleep(${args.wait});
            return true;
          }
          await sleep(1200);
        }
        return false;
      })()`);
      if (!clicked) { rec.error = "tab not found"; out[label] = rec; console.log(`[reference] ${label} ERR tab not found`); continue; }

      rec.expanded = await evalJs(EXPAND_ALL);
      const base = await evalJs(EXTRACT);
      rec.title = base.headings[0] || "";
      rec.tabs = base.tabs;
      rec.buttons = base.buttons;
      rec.selectCount = base.selects.length;
      rec.groups = base.groups || [];
      rec.switches = (base.switches || []).map((s) => s.label);
      rec.textLen = base.textLen;

      const opts = [];
      const n = Math.min(base.selects.length, 24);
      for (let i = 0; i < n; i++) {
        try {
          const r = await evalJs(readDropdown(i));
          if (r && r.options && r.options.length) opts.push(r);
        } catch {}
      }
      rec.dropdowns = opts;

      const keys = await evalJs(`(() => {
        const t=(document.body.innerText||'');
        const keys=${JSON.stringify(RESULT_KEYS)};
        const out={};
        for(const k of keys){ const i=t.indexOf(k); if(i>=0) out[k]=t.slice(i, i+70).replace(/\\s+/g,' ').trim(); }
        return out;
      })()`);
      rec.resultKeys = keys;
    } catch (e) {
      rec.error = String(e.message || e).slice(0, 200);
    }
    out[label] = rec;
    console.log(`[reference] ${label} ${rec.error ? "ERR " + rec.error : `dropdowns=${rec.dropdowns?.length ?? 0} tabs=${rec.tabs?.length ?? 0}`}`);
  }
  return out;
}

// ── 主流程 ───────────────────────────────────────────────────────────────
async function main() {
  await mkdir(OUT, { recursive: true });
  await connect();
  const report = { generatedAt: new Date().toISOString(), refactor: null, reference: null };

  if (args.side === "both" || args.side === "refactor") {
    console.log("== refactor ==");
    report.refactor = await probeRefactor(args.only);
    await writeFile(path.join(OUT, "refactor.json"), JSON.stringify(report.refactor, null, 2));
  }
  if (args.side === "both" || args.side === "reference") {
    console.log("== reference ==");
    report.reference = await probeReference(args.only);
    await writeFile(path.join(OUT, "reference.json"), JSON.stringify(report.reference, null, 2));
  }

  await writeFile(path.join(OUT, "report.json"), JSON.stringify(report, null, 2));
  console.log(`\nwritten to ${OUT}`);
  try { chrome.kill(); } catch {}
  process.exit(0);
}

main().catch(async (e) => {
  console.error("probe failed:", e);
  try { chrome.kill(); } catch {}
  process.exit(1);
});
