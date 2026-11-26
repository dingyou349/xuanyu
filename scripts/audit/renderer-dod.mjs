#!/usr/bin/env node
// renderer-dod.mjs — 前端渲染链路 DoD 看板（40 kind × 参考组件 / 我方入口 / 取数通道 / 结论字段 / 降级文案 / 测试 / sha256 溯源）
//
// 行号全部运行时从源码正则解析（不写死）。用法：
//   node scripts/audit/renderer-dod.mjs            # 摘要 + 写 .artifacts/renderer-dod.json（任一门 FAIL 时 exit 1）
//   node scripts/audit/renderer-dod.mjs --check    # 8 条 frozen 门 + 校验看板未漂移（不一致 exit 1）
//   node scripts/audit/renderer-dod.mjs --write    # 生成/覆盖看板文档
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const REF_ROOT = process.env.RENDERER_DOD_REF_ROOT
  || "C:/Users/mi/Desktop/Horosa/Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-55c75c5b088252fbd718afeffa6d5bcb59254a0c/astrostudyui/src";
const RP_REL = "web/src/ResultPanel.tsx";
const MR_REL = "web/src/ModuleResults.tsx";
const HOOK_REL = "web/src/hooks/useTechniqueCalculation.ts";
const DECOR_REL = "web/src/renderers/degradeCopy.ts";
const DOC_REL = "docs/parity/2026-10-23-renderer-dod-board.md";
const JSON_REL = ".artifacts/renderer-dod.json";

const rel = (p) => path.relative(ROOT, p).split(path.sep).join("/");
const abs = (r) => path.join(ROOT, r);
const exists = (r) => fs.existsSync(abs(r));
const read = (r) => fs.readFileSync(abs(r), "utf8");
const lines = (r) => read(r).split("\n");
const lineOf = (r, re) => {
  const ls = lines(r);
  for (let i = 0; i < ls.length; i++) if (re.test(ls[i])) return i + 1;
  return 0;
};
function walk(dirAbs, acc = []) {
  if (!fs.existsSync(dirAbs)) return acc;
  for (const e of fs.readdirSync(dirAbs, { withFileTypes: true })) {
    const p = path.join(dirAbs, e.name);
    if (e.isDirectory()) walk(p, acc); else acc.push(p);
  }
  return acc;
}
const isTest = (f) => /\.(test|spec)\.(m?[tj]sx?)$/.test(f);

// ---------- 1. 契约：CATALOG 40 kind（rust 真值） ----------
function parseCatalog() {
  const src = read("rust/horosa-contract/src/lib.rs");
  const start = src.indexOf("static CATALOG: &[Module] = &[");
  const body = src.slice(start, src.indexOf("];", start));
  const out = [];
  const re = /module\(\s*"([a-z0-9-]+)"\s*,\s*(true|false)\s*,\s*"([^"]+)"/g;
  let m;
  while ((m = re.exec(body))) out.push({ kind: m[1], golden: m[2] === "true", path: m[3] });
  return out;
}

// ---------- 2. spec 结论字段 ----------
function specFields(kind, spec) {
  const e = spec[kind];
  if (!e) return [];
  if (Array.isArray(e)) return e;
  return [...(e.default || []), ...Object.values(e.groups || {}).flat()];
}

// ---------- 3. 我们侧：ResultPanel / ModuleResults 分发 ----------
function parseImports(fileRel) {
  const src = read(fileRel);
  const dir = path.dirname(abs(fileRel));
  const map = new Map();
  const re = /import\s+([^;]+?)\s+from\s+"([^"]+)";/g;
  let m;
  while ((m = re.exec(src))) {
    const clause = m[1], spec = m[2];
    if (!spec.startsWith(".")) continue;
    const base = path.resolve(dir, spec);
    let resolved = null;
    for (const cand of [base, base + ".tsx", base + ".ts", base + ".jsx", base + ".js",
      path.join(base, "index.tsx"), path.join(base, "index.ts")]) {
      if (fs.existsSync(cand) && fs.statSync(cand).isFile()) { resolved = cand; break; }
    }
    if (!resolved) continue;
    const clean = clause.replace(/^type\s+/, "").replace(/\{[\s\S]*\}/, "");
    const def = clean.split(",")[0].trim();
    if (def && /^[A-Za-z_$][\w$]*$/.test(def)) map.set(def, resolved);
    const named = clause.match(/\{([\s\S]*)\}/);
    if (named) for (const piece of named[1].split(",")) {
      const n = piece.trim().split(/\s+as\s+/).pop().replace(/^type\s+/, "").trim();
      if (/^[A-Za-z_$][\w$]*$/.test(n)) map.set(n, resolved);
    }
  }
  return map;
}

const KINDS_IN = (line) => {
  const out = [];
  const re = /chart\.kind\s*===\s*"([a-z0-9-]+)"/g;
  let m;
  while ((m = re.exec(line))) out.push(m[1]);
  return out;
};

// 从分支行向下找第一个组件标签；遇到下一个分支行即停（避免串到别的分支）
const TAG_RE = /<([A-Z][A-Za-z0-9]*)(?=[\s/>]|$)/;
// 通用容器组件：出现它们说明这一块是内联排版，不算专用面板
const GENERIC_COMPS = new Set(["LazyData", "Block", "ResultBlockGrid", "Sections", "CalendarAlmanacBoard"]);
// 外壳组件：结果页统一外壳（E12），真面板在它的 children 里，解析时必须跳过继续向下找
const SHELL_COMPS = new Set(["ResultShell", "ResultStates"]);

function forwardComp(fileRel, startIdx) {
  const ls = lines(fileRel);
  const limit = Math.min(ls.length, startIdx + 45);
  let firstTag = null;
  for (let i = startIdx; i < limit; i++) {
    if (/chart\.kind\s*===|includes\(\s*chart\.kind/.test(ls[i])) return null;
    const raw = ls[i].match(/<([a-zA-Z][A-Za-z0-9]*)(?=[\s/>]|$)/);
    if (raw && firstTag === null) {
      firstTag = raw[1];
      if (firstTag === "button") return null; // 首个标签就是按钮 → 抽屉/按钮触发块，不是面板
    }
    const m = ls[i].match(TAG_RE);
    if (m) {
      if (GENERIC_COMPS.has(m[1])) return null; // 内联通用容器
      if (SHELL_COMPS.has(m[1])) continue; // 统一外壳不算面板，继续找 children 里的真面板
      return { comp: m[1], line: i + 1 };
    }
  }
  return null;
}

function parseDispatch(fileRel) {
  const ls = lines(fileRel);
  const rows = [];
  for (let i = 0; i < ls.length; i++) {
    const line = ls[i];
    let kinds = KINDS_IN(line);
    const arr = line.match(/if\s*\(\s*\[([^\]]+)\]\.includes\(\s*chart\.kind\s*\)\s*\)/);
    if (arr) kinds = [...arr[1].matchAll(/"([a-z0-9-]+)"/g)].map((x) => x[1]);
    if (!kinds.length) continue;
    if (/className|[\x60]/.test(line)) continue; // 模板串/className 里的比较不是分发
    const t = line.trim();
    if (!/^(if\s*\(|\{|return\b|else if)/.test(t)) continue; // 只认分支起始行
    const tail = line.slice(line.indexOf("chart.kind"));
    const sameM = tail.match(TAG_RE);
    const isIfBranch = /^if\s*\(/.test(t) || /^else if/.test(t);
    const isReturn = /^return\b/.test(t) || /return\s+\(/.test(t);
    const isTernary = /\?\s*\(\s*$/.test(t) || /\s\?\s*\(/.test(t);
    let comp = sameM ? sameM[1] : null;
    let compLine = sameM ? i + 1 : 0;
    if (!comp) {
      // 分支体内第一个顶层组件即面板；抽屉/按钮触发块与通用容器由 forwardComp 内部排除
      const fw = forwardComp(fileRel, i + 1);
      if (fw) { comp = fw.comp; compLine = fw.line; }
    }
    for (const kind of kinds) rows.push({ kind, file: fileRel, line: i + 1, comp, compLine });
  }
  return rows;
}

function buildEntries(kinds) {
  const all = [...parseDispatch(RP_REL), ...parseDispatch(MR_REL)];
  const entries = {};
  for (const kind of kinds) {
    const cand = all.filter((r) => r.kind === kind);
    const dedicated = cand.filter((r) => !!r.comp);
    let primary = dedicated[0] || null;
    if (!primary && cand.length) primary = cand[0];
    entries[kind] = { kind, entries: cand, primary, dedicated: !!primary && !!primary.comp };
  }
  return entries;
}

function resolvePanel(entry) {
  if (!entry) return null;
  if (!entry.comp) return { file: entry.file, line: entry.line, comp: "（内联/兜底）", local: true };
  const imports = parseImports(entry.file);
  const file = imports.get(entry.comp);
  if (!file) {
    // 本地定义组件：优先取定义行（function/const/class），否则退化为 JSX 使用行
    const defLine = lineOf(entry.file, new RegExp("(function|const|class)\\s+" + entry.comp + "\\b"));
    return { file: entry.file, line: defLine || entry.compLine, comp: entry.comp, local: true };
  }
  const fileRel = rel(file);
  return {
    file: fileRel,
    line: lineOf(fileRel, new RegExp("<" + entry.comp + "(?=[\\s/>]|$)|export (function|const|class|default function) " + entry.comp + "\\b")),
    comp: entry.comp, local: fileRel === entry.file,
  };
}

// 面板组合展开：薄壳组件把结论下沉到子组件时，结论字段/通道判定要看一层子面板
function panelClosure(panel, expand) {
  if (!panel) return [];
  const seen = new Set([panel.file]);
  const out = [panel.file];
  if (!expand) return out; // 内联分支 / 兜底字段块 / 与分发同文件的本地组件：不展开 import，避免误借 SpaceChart 等通道
  try {
    const src = read(panel.file);
    const imports = parseImports(panel.file);
    for (const [name, file] of imports) {
      if (out.length >= 6) break;
      if (seen.has(rel(file))) continue;
      if (!new RegExp("<" + name + "(?=[\\s/>]|$)").test(src)) continue;
      seen.add(rel(file)); out.push(rel(file));
    }
  } catch { /* 面板文件不可读时只用自身 */ }
  return out;
}

// ---------- 4. 取数通道 / 结论字段 / 降级 / 测试 / sha256 ----------
const CHANNELS = [
  { tag: "calc-hook", re: /\/charts\/calculate/ },
  { tag: "native-rpc", re: /invokeUniversalBackendRpc|invokeRustBackend|predict\/native|chart-rpc/ },
  { tag: "direct-api", re: /publicApi\(|fetch\(\s*[\x60"'][^)]*\/api\/v1/ },
];
function channelOf(files) {
  if (!files || !files.length) return { tag: "none", ev: "" };
  for (const f of files) {
    const src = read(f);
    for (const c of CHANNELS) {
      if (!c.re.test(src)) continue;
      const ls = lines(f);
      const isNoise = (l) => /^\s*import\b/.test(l) || /^\s*(\/\/|\*|\/\*)/.test(l);
      let idx = ls.findIndex((l) => c.re.test(l) && !isNoise(l)) + 1; // 优先真实调用行（跳过 import/注释）
      if (!idx) idx = ls.findIndex((l) => c.re.test(l) && !/^\s*import\b/.test(l)) + 1;
      if (!idx) idx = ls.findIndex((l) => c.re.test(l)) + 1;
      return { tag: c.tag, ev: f + ":" + idx };
    }
  }
  for (const f of files) {
    const ls = lines(f);
    for (let i = 0; i < ls.length; i++) {
      if (/^\s*import\b/.test(ls[i])) continue; // 仅 import 不算自算
      // 只认本仓引擎函数调用：排除 obj.computeXxx( 这类第三方/图表对象方法（如 three 的 computeLineDistances）
      if (/platform\/[a-z0-9]+\/compute|(?<![.\w])compute[A-Z][A-Za-z0-9]*\s*\(/.test(ls[i])) return { tag: "frontend-calc", ev: f + ":" + (i + 1) };
    }
  }
  // 面板自身不取数：数据经 App 层 useTechniqueCalculation 打 /charts/calculate 后以 props 传入
  return { tag: "calc-hook", ev: HOOK_REL + ":" + lineOf(HOOK_REL, /"\/charts\/calculate"/) + "（面板只吃 props）" };
}

const SKIP_TOKENS = ["result", "chart", "params", "options", "request", "data", "raw"];
function fieldHits(files, paths) {
  if (!files || !files.length || !paths.length) return { hit: 0, total: paths.length, missing: paths.slice() };
  const srcs = files.map((f) => read(f));
  let hit = 0;
  const missing = [];
  for (const p of paths) {
    const toks = p.replace(/\[[^\]]*\]/g, "").split(".").filter((t) => !SKIP_TOKENS.includes(t));
    const leaf = toks[toks.length - 1] || p;
    if (srcs.some((s) => s.includes(leaf))) hit++; else missing.push(p);
  }
  return { hit, total: paths.length, missing };
}

function degradeOf(panelRel) {
  if (!panelRel) return { uses: false, counts: { notFetched: 0, fetchFailed: 0, notProvided: 0 } };
  const src = read(panelRel);
  const counts = {
    notFetched: (src.match(/未取数/g) || []).length,
    fetchFailed: (src.match(/取数失败/g) || []).length,
    notProvided: (src.match(/本版未提供/g) || []).length,
  };
  const uses = /notFetched|fetchFailed|notProvided|degradeCopy/.test(src);
  return { uses, counts };
}

let TEST_FILES = null;
const camelToKebab = (s) => s.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
function testsFor(kind, panel) {
  if (!TEST_FILES) {
    TEST_FILES = walk(abs("web/tests")).filter((f) => isTest(f)).map((f) => ({ rel: rel(f), body: fs.readFileSync(f, "utf8") }));
  }
  const kindRe = new RegExp("(^|[/_-])" + kind.replace(/-/g, "[-_]") + "([._-]|$)", "i");
  const panelBase = panel && panel.comp ? camelToKebab(panel.comp) : "";
  const panelPathTail = panel && panel.file ? panel.file.replace(/^web\/src\//, "").replace(/\.(tsx|ts|jsx|js)$/, "") : "";
  return TEST_FILES.filter((t) => {
    const base = path.basename(t.rel).toLowerCase();
    if (kindRe.test(base)) return true;
    if (panelBase && base.includes(panelBase)) return true;
    if (panelPathTail && t.body.includes(panelPathTail)) return true;
    return false;
  }).map((t) => t.rel);
}

const PLATFORM_FOR = {
  bazi: ["bazi"], ziwei: ["ziwei"], qimen: ["qimen"], lingqijing: ["qimen"], taiyi: ["taiyi"],
  shaozi: ["shusuan"], tieban: ["shusuan"], fendjing: ["shusuan"], beiji: ["shusuan"], nanji: ["shusuan"], chunzi: ["shusuan"],
  xianqin: ["yanqin"], qizhengkin: ["qizheng"], "liureng-gods": ["liureng"], germany: ["germany"],
  synastry: ["relative"], composite: ["relative"], nongli: ["calendar"], calendar: ["calendar"], chart3d: ["planetarium"],
  wangji: ["mundane"], analysis: ["relative"], harmonic: ["auxiliary"], draconic: ["auxiliary"], relocation: ["auxiliary"],
  secondary: ["auxiliary"], profection: ["auxiliary"], solararc: ["auxiliary"], solarreturn: ["auxiliary"],
  lunarreturn: ["auxiliary"], planetaryarc: ["auxiliary"], zodiacalrelease: ["auxiliary"],
};
function shaProvenance(kind) {
  const dirs = PLATFORM_FOR[kind] || [];
  const out = [];
  for (const d of dirs) {
    for (const f of walk(abs("web/src/platform/" + d))) {
      if (!/\.(js|ts|tsx)$/.test(f)) continue;
      const t = fs.readFileSync(f, "utf8");
      const m = t.match(/原版 sha256:\s*([0-9a-f]{64})/);
      if (m) out.push({ file: rel(f), line: lineOf(rel(f), /原版 sha256/), hash: m[1].slice(0, 12) + "…" });
    }
  }
  return out;
}

// ---------- 5. 参考侧映射（dir + 主组件文件；运行时校验存在） ----------
const REF_MAP = {
  astrology: { dir: "astro", main: "AstroChartMain.js" },
  bazi: { dir: "cntradition", main: "BaZi.js" },
  ziwei: { dir: "ziwei", main: "ZiWeiChart.js" },
  qimen: { dir: "dunjia", main: "DunJiaMain.js" },
  lingqijing: { dir: "lingqi", main: "LingQiMain.js" },
  taiyi: { dir: "taiyi", main: "TaiYiMain.js" },
  jinkou: { dir: "jinkou", main: "JinKouMain.js" },
  wangji: { dir: "huangji", main: "HuangJiMain.js" },
  wuzhao: { dir: "wuzhao", main: "WuZhaoMain.js" },
  taixuan: { dir: "taixuan", main: "TaiXuanMain.js" },
  jingjue: { dir: "jingjue", main: "JingJueMain.js" },
  shenyishu: { dir: "shenyishu", main: "ShenYiShuMain.js" },
  shaozi: { dir: "shusuan", main: "ShuSuanMain.js" },
  tieban: { dir: "shusuan", main: "ShuSuanMain.js" },
  fendjing: { dir: "shusuan", main: "ShuSuanMain.js" },
  beiji: { dir: "shusuan", main: "ShuSuanMain.js" },
  nanji: { dir: "shusuan", main: "ShuSuanMain.js" },
  chunzi: { dir: "shusuan", main: "ShuSuanMain.js" },
  xianqin: { dir: "yanqin", main: "YanQinChart.js" },
  qizhengkin: { dir: "guolao", main: "GuoLaoChartMain.js" },
  geomancy: { dir: "geomancy", main: "GeomancyMain.js" },
  "liureng-gods": { dir: "liureng", main: "LRChart.js" },
  india: { dir: "astro", main: "IndiaChartMain.js" },
  germany: { dir: "germany", main: "AstroGermany.js" },
  analysis: { dir: "astro", main: "AstroAnalysisLab.js" },
  harmonic: { dir: "auxchart", main: "AstroHarmonicLab.js" },
  draconic: { dir: "auxchart", main: "AstroDraconicLab.js" },
  relocation: { dir: "auxchart", main: "AstroRelocationLab.js" },
  secondary: { dir: "astro", main: "AstroProgressions.js" },
  synastry: { dir: "relative", main: "AstroSynastry.js" },
  composite: { dir: "relative", main: "AstroComposite.js" },
  profection: { dir: "astro", main: "AstroProfection.js" },
  solararc: { dir: "astro", main: "AstroSolarArc.js" },
  solarreturn: { dir: "astro", main: "AstroSolarReturn.js" },
  lunarreturn: { dir: "astro", main: "AstroLunarReturn.js" },
  planetaryarc: { dir: "astro", main: "AstroPlanetaryArc.js" },
  zodiacalrelease: { dir: "astro", main: "ZodiacalRelease.js" },
  nongli: { dir: "calendar", main: "NongLiMain.js" },
  calendar: { dir: "calendar", main: "RiziMain.js" },
  chart3d: { dir: "astro3d", main: "AstroChartMain3D.js" },
};
function refInfo(kind) {
  const m = REF_MAP[kind];
  if (!m) return { dir: "", count: 0, main: "", line: 0, ok: false };
  const dirAbs = path.join(REF_ROOT, "components", m.dir);
  const files = fs.existsSync(dirAbs) ? walk(dirAbs) : [];
  const mainAbs = path.join(dirAbs, m.main);
  let line = 0;
  if (fs.existsSync(mainAbs)) {
    const ls = fs.readFileSync(mainAbs, "utf8").split("\n");
    for (let i = 0; i < ls.length; i++) {
      if (/(export default (function|class)?|function |class )([A-Z][A-Za-z0-9]*)/.test(ls[i])) { line = i + 1; break; }
    }
  }
  const count = files.filter((f) => /\.(js|jsx)$/.test(f)).length;
  if (fs.existsSync(mainAbs)) {
    return { dir: "components/" + m.dir, count, main: "components/" + m.dir + "/" + m.main, line, ok: true, heuristic: false };
  }
  // 启发式回退：映射表主组件名不存在时，取目录内体量最大的非测试 .js（文档标注"启发式"）
  let best = "";
  for (const f of files) {
    if (!/\.jsx?$/.test(f) || /\.test\.js$/.test(f)) continue;
    if (!best || fs.statSync(f).size > fs.statSync(best).size) best = f;
  }
  if (!best) return { dir: "components/" + m.dir, count, main: "", line: 0, ok: false, heuristic: false };
  const bls = fs.readFileSync(best, "utf8").split("\n");
  let bl = 0;
  for (let i = 0; i < bls.length; i++) if (/(export default (function|class)?|function |class )([A-Z][A-Za-z0-9]*)/.test(bls[i])) { bl = i + 1; break; }
  return { dir: "components/" + m.dir, count, main: "components/" + m.dir + "/" + path.basename(best), line: bl, ok: true, heuristic: true };
}

// ---------- 6. 汇总 ----------
const FB_LINE = () => lineOf(MR_REL, /const fieldBlocks = fields/) || 0;

function analyse() {
  const catalog = parseCatalog();
  const kinds = catalog.map((c) => c.kind);
  const spec = JSON.parse(read("scripts/conclusion-assertions/spec.json"));
  const entries = buildEntries(kinds);
  const rows = [];
  for (const c of catalog) {
    const e = entries[c.kind];
    let primary = e.primary;
    let fallback = false;
    if (!primary) {
      // 无任何分支：落到 ModuleResults 通用字段块（adapters 映射 + ResultBlockGrid）
      primary = { kind: c.kind, file: MR_REL, line: FB_LINE(), comp: null, compLine: 0, fallback: true };
      fallback = true;
    }
    const panel = resolvePanel(primary);
    // 只有"专层面板且不与分发同文件"才展开一层子组件；内联分支/兜底/本地组件只看自身文件
    const expandClosure = Boolean(e.dedicated && panel && panel.comp && !panel.local);
    const panelFiles = panelClosure(panel, expandClosure);
    const paths = specFields(c.kind, spec);
    const hits = fieldHits(panelFiles, paths);
    const ch = channelOf(panelFiles);
    const deg = degradeOf(panel && panel.file);
    const tests = testsFor(c.kind, panel);
    const ref = refInfo(c.kind);
    const sha = shaProvenance(c.kind);
    let status = "PASS";
    if (!e.primary && !fallback) status = "MISSING";
    else if (panel && !panel.local && !exists(panel.file)) status = "MISSING";
    else if (hits.total && hits.hit === 0) status = "PARTIAL";
    else if (fallback || !e.dedicated) status = "PARTIAL";
    rows.push({
      kind: c.kind, golden: c.golden, apiPath: c.path, ref,
      entry: primary ? { file: primary.file, line: primary.line, comp: primary.comp, compLine: primary.compLine } : null,
      entryCount: e.entries.length,
      fallback,
      dedicated: e.dedicated,
      panel, panelFiles, channel: ch, fields: hits, degrade: deg, tests, sha, status,
    });
  }
  return { catalog, kinds, spec, entries, rows };
}

function gatesOf(a) {
  const rows = a.rows;
  const g = [];
  const add = (id, desc, ok, detail) => g.push({ id, desc, ok, detail });
  add("G1 kinds=40", "契约 CATALOG 解析出 40 kind", a.kinds.length === 40, "实际 " + a.kinds.length);
  const specKinds = Object.keys(a.spec);
  add("G2 spec=39 且 ⊂ CATALOG", "spec 39 kind 全部在 CATALOG 内", specKinds.length === 39 && specKinds.every((k) => a.kinds.includes(k)), "实际 " + specKinds.length);
  const noEntry = rows.filter((r) => !r.entry).map((r) => r.kind);
  const fb = rows.filter((r) => r.fallback).map((r) => r.kind);
  add("G3 每 kind 有渲染入口", "40 kind 均可达（专用分支或 ModuleResults 通用字段块兜底）", noEntry.length === 0, noEntry.length ? noEntry.join(",") : "40/40" + (fb.length ? "（兜底：" + fb.join("、") + "）" : ""));
  const badPanel = rows.filter((r) => r.panel && !r.panel.local && !exists(r.panel.file)).map((r) => r.kind);
  add("G4 面板文件存在", "解析出的面板源文件均在磁盘上", badPanel.length === 0, badPanel.join(",") || "ok");
  const dead = ["web/src/platform/calcBridge.ts", "web/src/runtime/CalculationGateway.ts"].filter((p) => exists(p));
  add("G5 死路径已删", "calcBridge.ts / CalculationGateway.ts 不存在 + hook 走 /charts/calculate", dead.length === 0 && /\/charts\/calculate/.test(read(HOOK_REL)), dead.join(",") || "ok");
  const legacy = ["未接线", "白名单缺口"].map((w) => ({
    w,
    n: walk(abs("web/src/renderers")).filter((f) => /\.(ts|tsx|js)$/.test(f))
      .reduce((s, f) => s + ((fs.readFileSync(f, "utf8").match(new RegExp(w, "g")) || []).length), 0),
  })).filter((x) => x.n > 0);
  add("G6 renderers 禁词清零", "renderers 内「未接线」「白名单缺口」=0", legacy.length === 0, legacy.map((x) => x.w + "=" + x.n).join(",") || "0");
  const decor = read(DECOR_REL);
  const decorOk = ["notFetched", "fetchFailed", "notProvided"].every((n) => new RegExp("export (function|const) " + n + "\\b").test(decor));
  add("G7 降级三分法唯一出口", "degradeCopy.ts 导出 notFetched/fetchFailed/notProvided", decorOk, decorOk ? "3/3" : "缺失");
  const covered = rows.filter((r) => r.tests.length > 0).length;
  const fieldCovered = rows.filter((r) => r.fields.hit > 0).length;
  add("G8 覆盖下限不降",
    "有专测文件的 kind 数、结论字段命中≥1 的 kind 数均 ≥ frozen 基线（只查不降）",
    covered >= FROZEN.minTestedKinds && fieldCovered >= FROZEN.minFieldHitKinds,
    "专测 " + covered + "/40（≥" + FROZEN.minTestedKinds + "），字段 " + fieldCovered + "/40（≥" + FROZEN.minFieldHitKinds + "）");
  return g;
}

// ---------- 7. frozen 基线（只允许上调，下调需在文档 §6 记原因） ----------
const FROZEN = {
  minTestedKinds: 40,   // 40 kind 中至少有专测文件的 kind 数（2026-10-23 PARTIAL 5 收口后实测 40/40，不留余量：少一个即回退）
  minFieldHitKinds: 39, // 结论字段至少命中 1 条的 kind 数（实测 39/40；lingqijing 的 spec 无结论路径，真值走 lingqi-original-oracle）
};

// ---------- 8. 表格行 / 文档渲染 ----------
const BT = String.fromCharCode(96);
const FENCE = BT + BT + BT;
const code = (s) => BT + s + BT;
const docLineCount = (doc) => doc.replace(/\n$/, "").split("\n").length;
const trimCell = (s, n) => { const t = String(s).replace(/\|/g, "\\|"); return t.length > n ? t.slice(0, n - 1) + "…" : t; };

const CATEGORY = [
  { name: "西方占星", kinds: ["astrology", "harmonic", "draconic", "relocation", "secondary", "synastry", "composite", "profection", "solararc", "solarreturn", "lunarreturn", "planetaryarc", "zodiacalrelease", "germany", "india", "analysis"] },
  { name: "星盘三维/历法", kinds: ["chart3d", "nongli", "calendar"] },
  { name: "中国术数·盘类", kinds: ["bazi", "ziwei", "qimen", "lingqijing", "taiyi", "jinkou", "liureng-gods", "qizhengkin"] },
  { name: "中国术数·占类", kinds: ["wangji", "wuzhao", "taixuan", "jingjue", "shenyishu"] },
  { name: "数术小宗", kinds: ["shaozi", "tieban", "fendjing", "beiji", "nanji", "chunzi", "xianqin"] },
  { name: "杂占/地理", kinds: ["geomancy"] },
];

function refCell(r) {
  if (!r.ref.dir) return "—";
  if (!r.ref.ok) return code(r.ref.dir) + "（主组件名待核）";
  const tail = r.ref.heuristic ? "（启发式：目录内最大 .js，映射名不存在）" : "";
  return code(r.ref.main) + " L" + r.ref.line + " · " + r.ref.count + " 文件" + tail;
}
function entryCell(r) {
  if (!r.entry) return "**MISSING**";
  if (r.fallback) return "无专用分支 → 通用字段块 " + code(r.entry.file) + ":" + r.entry.line;
  const comp = r.entry.comp ? code(r.entry.comp) : "（内联块）";
  return code(r.entry.file) + ":" + r.entry.line + " → " + comp;
}
function panelCell(r) {
  if (!r.panel) return "—";
  if (r.panel.local) return "同文件 " + code(r.panel.comp) + " :" + r.panel.line;
  return code(r.panel.file) + ":" + r.panel.line;
}
function fieldCell(r) {
  if (!r.fields.total) return "无 spec 字段";
  const pct = Math.round((r.fields.hit / r.fields.total) * 100);
  return r.fields.hit + "/" + r.fields.total + " (" + pct + "%)";
}
function degradeCell(r) {
  const d = r.degrade;
  if (!d.uses) return "未用三分法";
  return "取数失败 " + d.counts.fetchFailed + " / 未取数 " + d.counts.notFetched + " / 本版未提供 " + d.counts.notProvided;
}
function testCell(r) {
  if (!r.tests.length) return "**无专测**";
  const first = r.tests[0].replace(/^web\/tests\//, "");
  return code(first) + (r.tests.length > 1 ? " +" + (r.tests.length - 1) : "");
}
function shaCell(r) {
  if (!r.sha.length) return "—";
  const s = r.sha[0];
  return code(s.hash) + (r.sha.length > 1 ? " +" + (r.sha.length - 1) : "");
}

function rowLine(r) {
  return "| " + [
    code(r.kind),
    r.status,
    refCell(r),
    entryCell(r),
    panelCell(r),
    code(r.channel.tag) + (r.channel.ev ? " " + code(r.channel.ev) : ""),
    fieldCell(r),
    degradeCell(r),
    testCell(r),
    shaCell(r),
  ].join(" | ") + " |";
}

const GATE_META = {
  "G1": { detail: "=40", expect: "40" },
  "G2": { detail: "=39 且全在 CATALOG", expect: "39/39" },
  "G3": { detail: "每个 kind 至少 1 条分发", expect: "40/40" },
  "G4": { detail: "解析出的面板文件存在", expect: "0 缺失" },
  "G5": { detail: "死路径已删且 hook 走 /charts/calculate", expect: "全部满足" },
  "G6": { detail: "renderers 内两词 = 0", expect: "0 / 0" },
  "G7": { detail: "三分法三函数均导出", expect: "3/3" },
  "G8": { detail: "≥ minTestedKinds 且 ≥ minFieldHitKinds", expect: "≥ 基线" },
};
const gateDetail = (id) => (GATE_META[id.slice(0, 2)] || { detail: "—" }).detail;
const gateExpect = (id) => (GATE_META[id.slice(0, 2)] || { expect: "—" }).expect;

function renderDoc(a, gates) {
  const rows = a.rows;
  const out = [];
  const push = (...xs) => { for (const x of xs) out.push(x); };
  const pass = rows.filter((r) => r.status === "PASS").length;
  const partial = rows.filter((r) => r.status === "PARTIAL").length;
  const missing = rows.filter((r) => r.status === "MISSING").length;
  const tested = rows.filter((r) => r.tests.length > 0).length;
  const fieldKinds = rows.filter((r) => r.fields.hit > 0).length;
  const gatePass = gates.filter((g) => g.ok).length;

  push("# 前端渲染链路 DoD 看板（E9）",
    "",
    "> 本文件由 " + code("scripts/audit/renderer-dod.mjs") + " 程序化生成，**请勿手改**；改判定逻辑请改脚本后执行 " + code("node scripts/audit/renderer-dod.mjs --write") + "，再用 " + code("--check") + " 验证未漂移。",
    "> 所有行号均为脚本运行时从源码正则解析所得（不写死）。参考工程：" + code("Horosa-Web-App-comprehensively-improved-Windows/local/workspace/Horosa-Web-…/astrostudyui/src") + "。",
    "",
    "**总览**：40 kind 中 PASS " + pass + " / PARTIAL " + partial + " / MISSING " + missing
      + "；有专测文件 " + tested + "/40；结论字段至少命中 1 条 " + fieldKinds + "/40；frozen 门 " + gatePass + "/" + gates.length + " 通过。",
    "",
    "## 1. 口径",
    "",
    "| 判定 | 含义 |",
    "| --- | --- |",
    "| PASS | 有分发入口 + 面板源文件存在 + spec 结论字段至少命中 1 条 |",
    "| PARTIAL | 有入口与面板，但 spec 结论字段 0 命中（后端值未渲染） |",
    "| MISSING | 找不到分发入口，或入口组件解析到的文件不存在 |",
    "",
    "列说明：",
    "- **参考组件**：参考工程 " + code("components/<目录>") + " 下主组件与其首个顶层声明行号；后接该目录 js/jsx 文件数（广度参照）。",
    "- **我方入口**：" + code("ResultPanel.tsx") + " / " + code("ModuleResults.tsx") + " 里 " + code("chart.kind === / includes()") + " 的行号与目标组件。",
    "- **面板**：入口组件经 import 解析出的源文件及该组件首个定义/使用行。",
    "- **通道**：" + code("calc-hook") + "=面板只吃 props，数据由 " + code("useTechniqueCalculation") + " 打 " + code("/charts/calculate") + "；" + code("native-rpc") + "=面板直连 " + code("invokeUniversalBackendRpc/invokeRustBackend/predict/native") + "；" + code("direct-api") + "=面板自带 " + code("publicApi()/fetch") + "；" + code("frontend-calc") + "=面板内本地引擎计算；" + code("none") + "=面板文件不可解析。",
    "- **结论字段**：对 " + code("scripts/conclusion-assertions/spec.json") + " 的路径取叶子键，在面板源码里子串命中的条数占比（粗粒度门，非语义等价证明）。",
    "- **降级**：面板内三分法（取数失败 / 未取数 / 本版未提供）与 " + code("degradeCopy") + " 使用情况。",
    "- **测试**：filename/body 命中 kind 或面板名的 " + code("web/tests") + " 文件（最多列 2 个）。",
    "- **sha256**：面板所属 " + code("web/src/platform/**") + " 溯源注释里的原版哈希前缀（取首个）。",
    "",
    "## 2. frozen 门（--check 强制）",
    "",
    "| # | 门 | 判据 | 结果 | 期望 | 实测 |",
    "| --- | --- | --- | --- | --- | --- |");
  for (const g of gates) {
    push("| " + g.id.replace(/^G(\d+) /, "$1 ") + " | " + g.desc + " | " + gateDetail(g.id) + " | " + (g.ok ? "PASS" : "**FAIL**") + " | " + gateExpect(g.id) + " | " + trimCell(g.detail, 60) + " |");
  }
  push("",
    "## 3. 40 kind 主表",
    "",
    "| kind | 判定 | 参考组件 L/广度 | 我方分发入口 | 面板 | 通道 证据 | 结论字段 | 降级文案 | 测试 | sha256 |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const r of rows) push(rowLine(r));
  push("",
    "## 4. 按类型小结",
    "",
    "| 类型 | kind 数 | PASS | PARTIAL | MISSING | 有专测 | 结论字段命中≥1 |",
    "| --- | --- | --- | --- | --- | --- | --- |");
  for (const cat of CATEGORY) {
    const rs = rows.filter((r) => cat.kinds.includes(r.kind));
    if (!rs.length) continue;
    push("| " + cat.name + " | " + rs.length
      + " | " + rs.filter((r) => r.status === "PASS").length
      + " | " + rs.filter((r) => r.status === "PARTIAL").length
      + " | " + rs.filter((r) => r.status === "MISSING").length
      + " | " + rs.filter((r) => r.tests.length > 0).length
      + " | " + rs.filter((r) => r.fields.hit > 0).length + " |");
  }
  push("",
    "## 5. 下一步工单候选（按证据排序）",
    "",
    "### 5.1 结论字段 0 命中（先接线，禁前端重算）",
    "");
  const noField = rows.filter((r) => r.fields.total > 0 && r.fields.hit === 0);
  if (!noField.length) push("- 无");
  for (const r of noField) push("- " + code(r.kind) + "：面板 " + (r.panel ? code(r.panel.file) : "—") + "，spec 字段 " + r.fields.total + " 条 0 命中");
  push("",
    "### 5.2 无专测文件（先补失败测试）",
    "");
  const noTest = rows.filter((r) => r.tests.length === 0);
  if (!noTest.length) push("- 无");
  for (const r of noTest) push("- " + code(r.kind) + "：面板 " + (r.panel ? code(r.panel.file) : "—") + " → 建议新建 " + code("web/tests/renderer-" + r.kind + ".test.tsx"));
  push("",
    "### 5.3 MISSING / 入口异常",
    "");
  const miss = rows.filter((r) => r.status === "MISSING");
  if (!miss.length) push("- 无（40 kind 均有可达入口）");
  for (const r of miss) push("- " + code(r.kind) + "：入口未解析（ResultPanel/ModuleResults 均无命中）");
  const inlineOnly = rows.filter((r) => r.status === "PARTIAL" && r.dedicated === false && !r.fallback);
  if (inlineOnly.length) push("", "内联渲染（无独立面板组件，建议抽组件以便单测）：" + inlineOnly.map((r) => code(r.kind)).join("、"));
  push("",
    "### 5.4 参考主组件名待核（回退风险，非代码缺陷）",
    "");
  const badRef = rows.filter((r) => r.ref.dir && !r.ref.ok);
  const heur = rows.filter((r) => r.ref.heuristic);
  if (!badRef.length) push("- 无（映射表内主组件名均在参考工程存在）");
  for (const r of badRef) push("- " + code(r.kind) + "：" + code(r.ref.dir) + " 下未找到映射的主组件名，需人工核对参考工程文件名");
  if (heur.length) push("- 启发式命中（映射名不存在，回退目录内最大 .js，需人工确认主组件）：" + heur.map((r) => code(r.kind)).join("、"));
  push("",
    "### 5.5 上述工单的验收命令",
    "",
    FENCE + "bash",
    "# 5.1 / 5.2：先补失败测试（文件名按建议新建），再改面板",
    "cd web && npx vitest run tests/renderer-shenyishu.test.tsx tests/renderer-shaozi.test.tsx",
    "",
    "# 改完复跑看板：目标 kind 的结论字段命中与应用数上升；若要抬高基线须同步改脚本 FROZEN",
    "node scripts/audit/renderer-dod.mjs --write && node scripts/audit/renderer-dod.mjs --check",
    "",
    "# 5.3：内联 kind 抽成独立组件后，本表\"我方入口\"列应出现组件名（dedicated 生效）",
    "node scripts/audit/renderer-dod.mjs | head -2",
    FENCE);
  push("",
    "## 6. 复跑与基线",
    "",
    "验收命令（仓库根）：",
    "",
    FENCE + "bash",
    "node scripts/audit/renderer-dod.mjs           # 摘要 + 写 .artifacts/renderer-dod.json（任一门 FAIL 时 exit 1）",
    "node scripts/audit/renderer-dod.mjs --write   # 重新生成本文件",
    "node scripts/audit/renderer-dod.mjs --check   # 8 门 + 文档逐行比对（漂移或门 FAIL 时 exit 1）",
    FENCE,
    "",
    "frozen 基线（当前值，只允许上调；下调须在本节记原因）：" + code("minTestedKinds=" + FROZEN.minTestedKinds) + "、" + code("minFieldHitKinds=" + FROZEN.minFieldHitKinds) + "。",
    "",
    "已知口径限制：①结论字段用叶子键子串匹配（同名键可能误计；" + code("wangji") + "/" + code("analysis") + " 等内联/兜底 kind 的字段名来自运行时 key，静态匹配会低估）；②通道按「面板文件集合」里首个命中判定，非逐次调用统计；③" + code("calc-hook") + " 通道表示面板自身不取数、由上层传入；④MISSING 只说明前端分发缺口，不代表后端能力缺失；⑤参考主组件缺失时脚本会回退目录内最大 .js 并在表中标注" + code("启发式") + "；⑥" + code("sha256") + " 列仅当面板所属 platform/** 带原版溯源注释时才有值（40 行中 5 行），空值表示该族未做溯源，不代表无参考实现。",
    "");
  return out.join("\n");
}

// ---------- 9. main ----------
function summaryText(a, gates) {
  const rows = a.rows;
  const by = (s) => rows.filter((r) => r.status === s).length;
  const lines = [];
  lines.push("renderer-dod: " + rows.length + " kind | PASS " + by("PASS") + " PARTIAL " + by("PARTIAL") + " MISSING " + by("MISSING")
    + " | 有专测 " + rows.filter((r) => r.tests.length > 0).length + "/" + rows.length
    + " | 结论字段命中 " + rows.filter((r) => r.fields.hit > 0).length + "/" + rows.length);
  for (const g of gates) lines.push((g.ok ? "  [PASS] " : "  [FAIL] ") + g.id + " — " + g.desc + "（" + g.detail + "）");
  return lines.join("\n");
}

function main() {
  const args = process.argv.slice(2);
  const wantWrite = args.includes("--write");
  const wantCheck = args.includes("--check");
  // 参考工程是仓外只读兄弟检出（见 REF_ROOT），干净检出/CI 上通常不存在。
  // 与 d-phase 门禁同一口径：缺失时打印 SKIPPED 并 exit 0 —— SKIP 不算绿，不算 PASS；
  // 需要硬约束的机器设 RENDERER_DOD_REQUIRE_REF=1，缺失即 exit 2（m0.sh 用它区分）。
  if (!fs.existsSync(REF_ROOT)) {
    console.log("renderer-dod: SKIPPED（参考工程不存在：" + REF_ROOT + "）");
    console.log("  用 RENDERER_DOD_REF_ROOT=<...>/astrostudyui/src 指定参考树；SKIP 不计入 PASS。");
    process.exit(process.env.RENDERER_DOD_REQUIRE_REF === "1" ? 2 : 0);
  }
  const a = analyse();
  const gates = gatesOf(a);
  const doc = renderDoc(a, gates);
  fs.mkdirSync(path.dirname(abs(JSON_REL)), { recursive: true });
  fs.writeFileSync(abs(JSON_REL), JSON.stringify({
    generatedBy: "scripts/audit/renderer-dod.mjs",
    contract: { kinds: a.kinds.length, specKinds: Object.keys(a.spec).length },
    gates,
    rows: a.rows,
  }, null, 2) + "\n");
  console.log(summaryText(a, gates));
  const gateOk = gates.every((g) => g.ok);
  let exitCode = gateOk ? 0 : 1;

  if (wantWrite) {
    fs.mkdirSync(path.dirname(abs(DOC_REL)), { recursive: true });
    fs.writeFileSync(abs(DOC_REL), doc);
    console.log("wrote " + DOC_REL + " (" + docLineCount(doc) + " 行)");
  }
  if (wantCheck) {
    if (!exists(DOC_REL)) { console.error("CHECK FAIL: 文档不存在 " + DOC_REL); process.exit(1); }
    const onDisk = read(DOC_REL);
    if (onDisk !== doc) {
      const A = onDisk.split("\n"), B = doc.split("\n");
      const n = Math.max(A.length, B.length);
      console.error("CHECK FAIL: " + DOC_REL + " 与脚本输出不一致（磁盘 " + A.length + " 行 / 生成 " + B.length + " 行）");
      let shown = 0;
      for (let i = 0; i < n && shown < 6; i++) {
        if (A[i] !== B[i]) {
          console.error("  L" + (i + 1) + " 磁盘: " + String(A[i] === undefined ? "（缺失）" : A[i]).slice(0, 120));
          console.error("  L" + (i + 1) + " 生成: " + String(B[i] === undefined ? "（缺失）" : B[i]).slice(0, 120));
          shown++;
        }
      }
      process.exit(1);
    }
    console.log("CHECK OK: " + gates.length + " 门全通过，看板未漂移（" + docLineCount(doc) + " 行）");
  }
  process.exit(exitCode);
}

main();
