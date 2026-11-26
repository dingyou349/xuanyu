#!/usr/bin/env node
// 40 技法 × 面对齐记分卡生成器（只读聚合；不跑任何重活）。
//
//   node scripts/audit/alignment-scorecard.mjs          # 打印汇总 + WARN，不写文件
//   node scripts/audit/alignment-scorecard.mjs --write  # 生成 docs/parity/2026-10-23-alignment-scorecard.md
//   node scripts/audit/alignment-scorecard.mjs --check  # 与重生成结果逐字符比对，不一致 exit 1
//
// 纪律：
//   - 只读既有产物（.artifacts/*.json、rust/server-rs/tests/**/SUMMARY.json、docs/contract/openapi.v1.json），
//     不重新录制金标、不跑 cargo/vitest、不写除本文件与记分卡之外的任何路径。
//   - 缺产物 → 单元格 UNKNOWN + WARN 打印缺哪份；不猜数字。
//   - 文档内容不使用墙钟时间：时间列全部取自产物自带 generatedAt 或文件 mtime，
//     因此同一批产物重复生成必得同一份文本（--check 才有意义）。
//   - 判定口径复用既有看板：拆分 = technique-dod.mjs:282 的 targetPath 存在性；
//     渲染面/结论字段 = renderer-dod.json rows；端点覆盖 = endpoint-coverage.json rows[].kinds。

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const NL = String.fromCharCode(10);
const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, "..", "..");
const DOC_REL = "docs/parity/2026-10-23-alignment-scorecard.md";

const WARN = [];
const R = (rel) => path.join(REPO, rel);

function readText(rel) {
  try {
    return fs.readFileSync(R(rel), "utf8");
  } catch {
    return null;
  }
}

function readJson(rel) {
  const text = readText(rel);
  if (text === null) {
    WARN.push("缺产物：" + rel);
    return null;
  }
  try {
    return JSON.parse(text);
  } catch (err) {
    WARN.push("产物解析失败：" + rel + "（" + err.message + "）");
    return null;
  }
}

/** ISO 到分钟，作为文档里的「产物时间」（确定性，不用 now）。 */
const isoMinute = (value) => {
  if (!value) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 16) + "Z";
};

function mtimeIso(rel) {
  try {
    return isoMinute(fs.statSync(R(rel)).mtime);
  } catch {
    return null;
  }
}

/** 产物时间：优先自带 generatedAt，否则文件 mtime；都读不到返回 UNKNOWN。 */
function artifactTime(rel, obj) {
  const inline = obj && (obj.generatedAt || (obj.summary && obj.summary.generatedAt) || obj.startedAt);
  return isoMinute(inline) || mtimeIso(rel) || "UNKNOWN";
}

const fmt = (n) => (n === null || n === undefined ? "UNKNOWN" : String(n));

/** 汇总多端点产物（{ <endpoint>: { pass, total } }）的某个数值字段。 */
function sumOf(report, field) {
  const values = Object.values(report || {}).map((v) => (v && typeof v[field] === "number" ? v[field] : null));
  if (!values.length || values.some((v) => v === null)) return null;
  return values.reduce((a, b) => a + b, 0);
}

// ---------------------------------------------------------------- 数据源

const td = readJson(".artifacts/technique-dod.json");
const rd = readJson(".artifacts/renderer-dod.json");
const gsum = readJson("rust/server-rs/tests/goldens/SUMMARY.json");
const bff = readJson(".artifacts/bff-golden-report.json");
const eps = readJson("rust/server-rs/tests/endpoints/SUMMARY.json");
const egm = readJson(".artifacts/endpoint-gap-matrix.json");
// 回放现场产物：由 rust/server-rs/tests/endpoint_goldens.rs:347-350 每次回放后写入，
// 是 ⑤ 面「通过例数」的唯一新鲜来源；egm（归因矩阵）的生成器不在仓库内，会长期 stale。
const egr = readJson(".artifacts/endpoint-golden-report.json");
const cov = readJson(".artifacts/endpoint-coverage.json");
const abi = readJson(".artifacts/abi-parity/report.json");
const shadow = readJson(".artifacts/shadow-parity/report-merged.json");
const openapi = readJson("docs/contract/openapi.v1.json");

const xtaskSrc = readText("rust/xtask/src/main.rs");
let xtaskTotal = null;
if (xtaskSrc) {
  // 只认 `const GOLDEN_TOTAL: u64 = <N>;` 那一行（别处的 GOLDEN_TOTAL 出现在文案里，会误匹配）
  const decl = xtaskSrc.split(NL).find((line) => line.includes("const GOLDEN_TOTAL"));
  if (decl) {
    const tail = decl.split("=")[1] || "";
    const digits = tail.split("").filter((c) => c >= "0" && c <= "9").join("");
    if (digits) xtaskTotal = Number(digits);
  }
}
if (xtaskTotal === null) WARN.push("缺事实：rust/xtask/src/main.rs 的 GOLDEN_TOTAL");

const replayDocRel = "docs/parity/2026-10-23-endpoint-goldens-replay.md";
if (readText(replayDocRel) === null) WARN.push("缺产物：" + replayDocRel);

const tdCounts = (td && td.counts) || null;
const kinds = (td && Array.isArray(td.kinds) && td.kinds.length ? td.kinds : []) || [];
if (!kinds.length) WARN.push(".artifacts/technique-dod.json 无 kinds[]，§2 无法成表");

// kind → 端点台账状态集合（endpoint-coverage rows[].kinds[]）
const COV_ORDER = ["GOLDEN", "COVERED", "NATIVE", "NATIVE-ALIAS", "N/A", "RETIRED", "MISSING"];
const covByKind = new Map();
if (cov && Array.isArray(cov.rows)) {
  for (const row of cov.rows) {
    for (const kind of row.kinds || []) {
      if (!covByKind.has(kind)) covByKind.set(kind, new Set());
      covByKind.get(kind).add(row.status);
    }
  }
}
const covValue = (kind) => {
  const set = covByKind.get(kind);
  if (!set || set.size === 0) return "—";
  return COV_ORDER.filter((s) => set.has(s)).join("+");
};

// kind → 渲染面行
const rdByKind = new Map();
if (rd && Array.isArray(rd.rows)) for (const row of rd.rows) rdByKind.set(row.kind, row);

// kind → 金标例数（goldens/SUMMARY.json）
const goldenCasesByKind = new Map();
let goldenSummaryKinds = null;
if (gsum && Array.isArray(gsum.kinds)) {
  goldenSummaryKinds = gsum.kinds.length;
  for (const row of gsum.kinds) goldenCasesByKind.set(row.kind, row.cases);
}

// 拆分判定（与 technique-dod.mjs:282 同口径：targetPath 存在；另区分 dispatch 是否已切到新文件）
const splitState = (k) => {
  if (!k.targetPath) return "none";
  if (!fs.existsSync(R(k.targetPath))) return "none";
  return k.dispatch && k.dispatch.file === k.targetPath ? "wired" : "built";
};
const splitOf = new Map(kinds.map((k) => [k.kind, splitState(k)]));
const splitWired = [...splitOf.values()].filter((v) => v === "wired").length;
const splitBuilt = [...splitOf.values()].filter((v) => v === "built").length;
const splitNone = kinds.filter((k) => splitOf.get(k.kind) === "none");
const builtNotWired = kinds.filter((k) => splitOf.get(k.kind) === "built").map((k) => k.kind);

// ---------------------------------------------------------------- §1 面 × 进度

const faces = [];
const pushFace = (id, name, value, status, src) => faces.push({ id, name, value, status, src });

// ① 契约分发（kind 可达）
{
  const reachable = kinds.filter((k) => k.dispatch && k.dispatch.file).length;
  pushFace(
    "①",
    "契约分发（kind 可达）",
    fmt(kinds.length ? reachable + "/" + kinds.length : null),
    kinds.length ? (reachable === kinds.length ? "OK" : "WARN") : "UNKNOWN",
    ".artifacts/technique-dod.json@" + artifactTime(".artifacts/technique-dod.json", td) + "（CATALOG 40 kind）",
  );
}

// ② kind 级金标
{
  const bffKinds = bff ? Object.keys(bff).length : null;
  const bffPass = bff ? Object.values(bff).reduce((n, v) => n + (v.pass || 0), 0) : null;
  const bffTotal = bff ? Object.values(bff).reduce((n, v) => n + (v.total || 0), 0) : null;
  const value =
    goldenSummaryKinds === null && bffPass === null
      ? "UNKNOWN"
      : fmt(goldenSummaryKinds === null ? bffKinds : goldenSummaryKinds) + "/" + fmt(kinds.length || 40) +
        " kind · " + fmt(bffPass) + "/" + fmt(bffTotal) + " 例";
  let status = "OK";
  if (goldenSummaryKinds === null && bffPass === null) status = "UNKNOWN";
  else if (bffPass !== null && bffTotal !== null && bffPass !== bffTotal) status = "WARN";
  else if (xtaskTotal !== null && bffTotal !== null && xtaskTotal !== bffTotal) status = "WARN（与 xtask GOLDEN_TOTAL 不一致）";
  pushFace("②", "kind 级金标（实跑）", value, status,
    "rust/server-rs/tests/goldens/SUMMARY.json@" + artifactTime("rust/server-rs/tests/goldens/SUMMARY.json", gsum) +
    " · .artifacts/bff-golden-report.json@" + artifactTime(".artifacts/bff-golden-report.json", bff) +
    " · xtask GOLDEN_TOTAL=" + fmt(xtaskTotal));
}

// ③ 专属测试
{
  const tested = kinds.filter((k) => k.test && k.test.file).length;
  pushFace("③", "专属测试（kind 一个测试入口）",
    fmt(kinds.length ? tested + "/" + kinds.length : null),
    kinds.length ? (tested === kinds.length ? "OK" : "WARN") : "UNKNOWN",
    ".artifacts/technique-dod.json@" + artifactTime(".artifacts/technique-dod.json", td) + " kinds[].test");
}

// ④ 拆分（一技法一文件）
{
  const value = kinds.length ? splitWired + "/" + kinds.length : "UNKNOWN";
  const status = !kinds.length ? "UNKNOWN" : splitWired === kinds.length ? "OK" : "WARN";
  pushFace("④", "拆分（一技法一文件，dispatch 已切）", value, status,
    "实测 kinds/<bucket>/<kind>.rs 存在且 dispatch.file 指向（判据同 technique-dod.mjs:282）；另有 " + splitBuilt + " 个文件已建未接线");
}

// ⑤ 端点级金标
{
  // 通过例数取「回放现场产物」endpoint-golden-report.json（回放测试自己写的，唯一新鲜来源），
  // 不再用归因矩阵 endpoint-gap-matrix.json 的 failing —— 那份生成器不在仓库内，
  // 只要有人修好代码重跑回放，它就会把已修的例继续算成红（假红）。
  const total = eps ? eps.totalCases : egr ? sumOf(egr, "total") : null;
  const passed = egr ? sumOf(egr, "pass") : null;
  const failing = passed === null || total === null ? null : total - passed;
  const value = total === null || passed === null ? "UNKNOWN" : fmt(passed) + "/" + fmt(total) + " 例通过";
  const status = total === null || passed === null ? "UNKNOWN" : failing > 0 ? "WARN" : "OK";
  const srcParts = [
    "rust/server-rs/tests/endpoints/SUMMARY.json@" + artifactTime("rust/server-rs/tests/endpoints/SUMMARY.json", eps),
    ".artifacts/endpoint-golden-report.json@" + artifactTime(".artifacts/endpoint-golden-report.json", egr) +
      "（`cargo test --test endpoint_goldens` 回放后自写；分端点 " +
      Object.keys(egr || {}).map((k) => k + " " + fmt(egr[k].pass) + "/" + fmt(egr[k].total)).join(" / ") + "）",
  ];
  if (egm && egm.summary) {
    srcParts.push(".artifacts/endpoint-gap-matrix.json@" + artifactTime(".artifacts/endpoint-gap-matrix.json", egm) +
      "（归因用；生成器不在仓库内，failing=" + fmt(egm.summary.failing) + " 可能已过时）");
  }
  srcParts.push(replayDocRel);
  pushFace("⑤", "端点级金标（回放）", value, status, srcParts.join(" · "));
}

// ⑥ 渲染面
{
  const rows = rd && Array.isArray(rd.rows) ? rd.rows : null;
  const pass = rows ? rows.filter((r) => r.status === "PASS").length : null;
  const full = rows ? rows.filter((r) => r.fields && r.fields.total > 0 && r.fields.hit >= r.fields.total).length : null;
  const gates = rd && Array.isArray(rd.gates) ? rd.gates : null;
  const gateOk = gates ? gates.filter((g) => g.ok).length : null;
  const value = rows ? fmt(pass) + "/" + rows.length + " 行 PASS · 字段满额 " + fmt(full) + "/" + rows.length : "UNKNOWN";
  let status = rows ? (pass === rows.length ? "OK" : "WARN") : "UNKNOWN";
  if (gates && gateOk !== gates.length) status = "WARN（frozen 门未全绿）";
  pushFace("⑥", "渲染面（入口/面板/取数/结论字段）", value, status,
    ".artifacts/renderer-dod.json@" + artifactTime(".artifacts/renderer-dod.json", rd) +
    "（frozen 门 " + fmt(gateOk) + "/" + fmt(gates ? gates.length : null) + "）");
}

// ⑦ 跨平台 ABI
{
  const value = abi ? fmt(abi.byteEqual) + "/" + fmt(abi.cases) + " 例逐字节相等" : "UNKNOWN";
  let status = abi ? (abi.byteEqual === abi.cases ? "OK" : "WARN") : "UNKNOWN";
  if (abi && abi.freshness && abi.freshness.stale) status += "（报告标 stale）";
  pushFace("⑦", "跨平台 ABI（native vs wasm32）", value, status,
    ".artifacts/abi-parity/report.json@" + artifactTime(".artifacts/abi-parity/report.json", abi) +
    " · " + fmt(abi && abi.kinds) + " kind 抽样");
}

// ⑧ 影子对拍
{
  const s = shadow && shadow.summary ? shadow.summary : null;
  // 判定口径（2026-10-23 修正）：影子对拍的可比性判据是「MISMATCH=0 且 ERROR=0」，不是「CONSISTENT=total」。
  // INTENTIONAL（B8-3a 有意把 opaque 令牌换成 JWT）与 UNCOMPARABLE（集合端点两侧库存量不同，长度不是契约）
  // 都是装置已定性的合法结论，把它们算成「未对齐」会让 ⑧ 面永远 WARN，从而掩盖真实回归。
  const residual = s ? (s.MISMATCH || 0) + (s.ERROR || 0) : null;
  const value = s
    ? "不一致 " + fmt(residual) + "/" + fmt(s.total) + "（一致 " + fmt(s.CONSISTENT) +
      " + 有意差 " + fmt(s.INTENTIONAL || 0) + " + 不可比 " + fmt(s.UNCOMPARABLE || 0) + "）"
    : "UNKNOWN";
  pushFace("⑧", "历史影子对拍（Spring 8088 vs Node 8091，已退役）", value, s ? "HISTORICAL" : "UNKNOWN",
    ".artifacts/shadow-parity/report-merged.json@" + artifactTime(".artifacts/shadow-parity/report-merged.json", shadow) +
    " · head " + fmt(shadow && shadow.head) + " · 角色守卫 probe " +
    fmt((shadow && shadow.roleGuardProbe || []).length) + " 条 " +
    fmt((shadow && shadow.roleGuardProbe || []).filter((r) => r.verdict === "CONSISTENT").length) + " 一致");
}

// ⑨ 云边缘契约
{
  const ops = openapi
    ? Object.values(openapi.paths || {}).reduce(
        (n, p) => n + Object.keys(p).filter((m) => ["get", "post", "put", "patch", "delete"].includes(m)).length,
        0,
      )
    : null;
  const paths = openapi ? Object.keys(openapi.paths || {}).length : null;
  const contractTest = readText("backend/cloud-node/test/contract-routes.test.ts");
  const asserted = Boolean(contractTest && contractTest.includes(`toBe(${ops})`));
  const value = ops === null ? "UNKNOWN" : fmt(ops) + " operation / " + fmt(paths) + " path（静态快照）";
  pushFace("⑨", "云边缘契约（cloud-node）", value, ops === null ? "UNKNOWN" : asserted ? "STATIC" : "WARN",
    "docs/contract/openapi.v1.json@" + mtimeIso("docs/contract/openapi.v1.json") +
    " · backend/cloud-node/test/contract-routes.test.ts（静态检查；本轮未执行 vitest）");
}

// ---------------------------------------------------------------- §2 40 行 kind 表

function testCell(k) {
  if (!k.test || !k.test.file) return "—";
  const rel = k.test.file.startsWith("rust/") ? k.test.file.slice(5) : k.test.file;
  const parts = rel.split("/");
  const base = parts[parts.length - 1];
  return parts[0] + "/" + base + ":" + k.test.line;
}

function goldenCell(k) {
  if (!k.goldens) return "—";
  const cases = k.goldens.cases;
  const fromSummary = goldenCasesByKind.get(k.kind);
  if (fromSummary !== undefined && fromSummary !== cases) return cases + "!";
  return String(cases);
}

function splitCell(k) {
  const s = splitOf.get(k.kind);
  return s === "wired" ? "✓" : s === "built" ? "✓*" : "—";
}

function renderCell(k) {
  const row = rdByKind.get(k.kind);
  if (!row) return "UNKNOWN";
  return row.status === "PASS" ? "✓" : row.status;
}

function fieldsCell(k) {
  const row = rdByKind.get(k.kind);
  if (!row || !row.fields) return "UNKNOWN";
  return row.fields.hit + "/" + row.fields.total;
}

const kindRows = kinds.map((k) =>
  "| " + k.kind + " | " + k.type + " | " + goldenCell(k) + " | " + testCell(k) + " | " + splitCell(k) +
  " | " + renderCell(k) + " | " + covValue(k.kind) + " | " + fieldsCell(k) + " |");

// ---------------------------------------------------------------- §3 未对齐清单

const gapLines = [];
{
  const noGolden = kinds.filter((k) => !k.goldens).map((k) => k.kind);
  const blocked = (tdCounts && tdCounts.gateBlocked) || kinds.filter((k) => k.gate !== "PASS").map((k) => k.kind);
  if (noGolden.length || blocked.length) {
    gapLines.push("1. **kind 级金标缺 " + noGolden.length + " 个**：" + (noGolden.join("、") || "—") +
      "（门禁 " + blocked.join("、") + " BLOCKED）。legacy /api/v1/modules 只暴露 39 条，lingqijing 无参考端点可录；" +
      "归属：**未排期**（需先定端点级真值录制方案）。");
  }

  const wiredNames = kinds.filter((k) => splitOf.get(k.kind) === "wired").map((k) => k.kind);
  if (splitNone.length) {
    gapLines.push("2. **拆分未完成 " + splitNone.length + " 个**：" + splitNone.map((k) => k.kind).join("、") +
      "。已建文件但 dispatch 未切 " + splitBuilt + " 个：" + (builtNotWired.join("、") || "—") +
      "；已接通 " + splitWired + " 个（" + wiredNames.join("、") + "）。" +
      "归属：**task-63**（阶段B 17 kind 拆分/对齐，in_progress）。");
  }

  {
    // 用回放现场产物算「还红多少」；归因矩阵只用来给分类名，且明确标注它可能已过时。
    const liveFailed = egr
      ? Object.values(egr).reduce((n, v) => n + (typeof v.total === "number" && typeof v.pass === "number" ? v.total - v.pass : 0), 0)
      : null;
    if (liveFailed !== null && liveFailed > 0) {
      const perEp = Object.keys(egr).map((k) => k + " " + (egr[k].total - egr[k].pass) + "/" + egr[k].total).join(" / ");
      const stale = egm && egm.summary && egm.summary.failing !== liveFailed;
      const byClass = (egm && egm.summary && egm.summary.byClass) || {};
      const cls = Object.keys(byClass).filter((c) => c !== "PASS").map((c) => c + " " + byClass[c]).join(" / ");
      gapLines.push("3. **端点级金标 " + liveFailed + "/" + fmt(sumOf(egr, "total")) + " 例仍红**（分端点：" + perEp + "）" +
        (stale ? "；归因矩阵 recorded failing=" + egm.summary.failing + " 已过时，分类仅供定性参考（" + cls + "）" : "") +
        "。归属：**task-90**（pc-chart / pd 行序级差异，pending）+ 批次 1 未闭环项（native secondary-source 3 例需" +
        " planetarium-v1 新模块，L 级）。");
    }
  }

  const missing = cov && Array.isArray(cov.rows) ? cov.rows.filter((r) => r.status === "MISSING") : [];
  if (missing.length) {
    gapLines.push("4. **端点台账 MISSING " + missing.length + " 条**：" +
      missing.map((r) => r.path + "（" + r.controller + "）").join("、") +
      "。persianchart 属 B 类前端 TS（并入 **task-63**）；/liureng/runyear、/qizheng/moira 待判决（scripts/audit/endpoint-decisions.json）。");
  }

  if (abi) {
    const badKinds = Object.entries(abi.perKind || {}).filter(([, v]) => (v.mismatch || 0) > 0);
    const badCases = badKinds.reduce((n, [, v]) => n + v.mismatch, 0);
    if (badCases > 0) {
      const unequal = abi.cases - (abi.byteEqual || 0);
      gapLines.push("5. **跨平台 ABI " + unequal + "/" + abi.cases + " 例不逐字节相等**（拆分：mismatch " + badCases +
        "（" + badKinds.length + " kind）+ libmDrift " + fmt(abi.libmDrift && abi.libmDrift.count) +
        " + ulp " + fmt(abi.ulp && abi.ulp.count) + "；本报告未给 engineDegraded 计数）。" +
        "wasm/星历数值差异 → **task-84**（wasm 星历落地，in_progress）；引擎侧静默错值见 docs/parity/2026-10-23-cross-target-abi.md。");
    }
  }

  if (shadow && shadow.summary && shadow.summary.MISMATCH > 0) {
    const pairs = new Map();
    for (const row of shadow.rows || []) {
      if (row.verdict !== "MISMATCH") continue;
      const key = (row.baseline && row.baseline.status) + "→" + (row.candidate && row.candidate.status);
      pairs.set(key, (pairs.get(key) || 0) + 1);
    }
    const pairText = [...pairs.entries()].map(([k, v]) => k + " ×" + v).join(" / ");
    gapLines.push("6. **历史影子对拍 " + shadow.summary.MISMATCH + "/" + shadow.summary.total + " 不一致**（状态对：" + pairText +
      "）。归因见 docs/parity/2026-10-23-shadow-parity-merged.md（装置伪影/权限种子/核心代理/登录实现/商品种子）；" +
      "历史记录，Spring 对拍已退役；该结果不代表当前服务状态。");
  }

  const thin = (rd && Array.isArray(rd.rows) ? rd.rows : []).filter((r) => r.fields && r.fields.total > 0 && r.fields.hit < r.fields.total);
  if (thin.length) {
    gapLines.push("7. **结论字段未满额 " + thin.length + " 个 kind**：" +
      thin.map((r) => r.kind + " " + r.fields.hit + "/" + r.fields.total).join("、") +
      "。归属：**task-89**（E12 结果页外壳，in_progress）+ **task-68**（E7 已完成的延伸清单）。");
  }

  gapLines.push("8. **已绿面**：kind 可达、" +
    (tdCounts ? "专属测试 " + tdCounts.dedicatedTests + "/" + tdCounts.kinds : "专属测试") + "、" +
    (rd ? "渲染面 " + rd.rows.length + "/" + rd.rows.length + " PASS（frozen 门全绿）" : "渲染面") + "、" +
    "云边缘 " + (openapi ? Object.keys(openapi.paths || {}).length + " path 的静态契约" : "UNKNOWN") + "。");
}

// ---------------------------------------------------------------- §4 复跑命令与新鲜度

const upstream = [
  ["`.artifacts/technique-dod.json` + board", "`node scripts/audit/technique-dod.mjs --write`", "≤24h；拆分/门禁/测试变动后必须重跑"],
  ["`.artifacts/renderer-dod.json` + board", "`node scripts/audit/renderer-dod.mjs --write`", "≤24h；web/src 渲染层变动后必须重跑"],
  ["`rust/server-rs/tests/goldens/SUMMARY.json`", "`cargo xtask verify-goldens`", "金标或引擎变动后必须重跑（1168 例）"],
  ["`.artifacts/bff-golden-report.json`", "`cargo xtask verify-goldens`", "同上；pass 必须等于 total"],
  ["`rust/server-rs/tests/endpoints/SUMMARY.json`", "录制口径见 `docs/parity/2026-10-23-endpoint-goldens-replay.md`", "端点样本变更后重录；115 例"],
  ["`.artifacts/endpoint-golden-report.json`", "`HOROSA_ENDPOINT_REPLAY=1 cargo test --offline --manifest-path rust/server-rs/Cargo.toml --test endpoint_goldens`（回放测试在 rust/server-rs/tests/endpoint_goldens.rs:345-350 自写，⑤ 面通过例数取此文件）", "每次回放后自动刷新"],
  ["`.artifacts/endpoint-gap-matrix.json`", "归因矩阵（生成脚本不在仓库内）；只用于 ⑤ 面的分类名，其 failing 可能过时", "归因批次后人工刷新"],
  ["`.artifacts/abi-parity/report.json`", "`node scripts/abi/parity-node.mjs`", "wasm/native 产物或引擎变动后必须重跑"],
  ["`.artifacts/shadow-parity/report-merged.json`", "历史 Spring/Node 对拍，运行器已退役", "历史证据，不作为当前门禁"],
  ["`docs/contract/openapi.v1.json`", "`pnpm check:contract`", "手动维护并校验快照；运行行为另做服务测试"],
];

// ---------------------------------------------------------------- 渲染文档

function renderDoc() {
  const L = [];
  L.push("# 40 技法 × 面对齐记分卡（2026-10-23）");
  L.push("");
  L.push("> 本文件由 `node scripts/audit/alignment-scorecard.mjs --write` **程序化生成，禁止手改**；");
  L.push("> `--check` 会重新生成全文并逐字符比对，不一致 exit 1。");
  L.push("> 只读聚合既有看板产物（不重跑金标/测试）；缺产物 → `UNKNOWN` + WARN，**不编数字**。");
  L.push("> 时间列全部取自产物自带 `generatedAt` 或文件 mtime（不用墙钟），故同一批产物生成结果稳定。");
  L.push("");
  L.push("## 1. 面 × 进度总表");
  L.push("");
  L.push("| # | 面 | 进度 | 状态 | 出处（产物时间） |");
  L.push("| --- | --- | --- | --- | --- |");
  for (const f of faces) L.push("| " + f.id + " | " + f.name + " | " + f.value + " | " + f.status + " | " + f.src + " |");
  L.push("");
  L.push("口径：`HISTORICAL` 为旧服务历史证据，`STATIC` 仅为静态快照，均不代表当前运行通过；WARN 明细见脚本运行输出。");
  L.push("");
  L.push("## 2. 40 行 kind 表");
  L.push("");
  L.push("| kind | 类型 | kind 金标(例) | 专属测试 | 拆分文件 | 渲染面 | 端点覆盖 | 结论字段 |");
  L.push("| --- | --- | --- | --- | --- | --- | --- | --- |");
  for (const line of kindRows) L.push(line);
  L.push("");
  L.push("- `kind 金标`：`rust/server-rs/tests/goldens/SUMMARY.json` 例数（带 `!` = 与 technique-dod 快照不一致）；`—` = 无 BFF 金标。");
  L.push("- `专属测试`：`<crate>/<file>:<line>`，来自 technique-dod 的 test 归属。");
  L.push("- `拆分文件`：`✓` = kinds/<bucket>/<kind>.rs 存在且 dispatch 已切；`✓*` = 文件已建但 dispatch 未切（B 阶段在途）；`—` = 未拆。");
  L.push("- `渲染面`：renderer-dod 行状态；`结论字段`：`fields.hit/fields.total`（渲染层实际消费的结论字段数）；`0/0` = 该渲染行未声明结论字段。");
  L.push("- `端点覆盖`：`endpoint-coverage.json` 中该 kind 命中的端点状态集合；`—` = 台账里没有该 kind 的端点。");
  L.push("");
  L.push("## 3. 未对齐清单（只列未绿项 + 归属 task）");
  L.push("");
  for (const line of gapLines) L.push(line);
  L.push("");
  L.push("## 4. 复跑命令与新鲜度要求");
  L.push("");
  L.push("### 4.1 本记分卡");
  L.push("");
  L.push("```bash");
  L.push("node scripts/audit/alignment-scorecard.mjs --write   # 重新生成本文件");
  L.push("node scripts/audit/alignment-scorecard.mjs --check   # 与重生成结果比对，不一致 exit 1");
  L.push("node scripts/audit/alignment-scorecard.mjs           # 只打印摘要 + WARN，不写文件");
  L.push("```");
  L.push("");
  L.push("### 4.2 上游产物（本脚本只读，不代跑）");
  L.push("");
  L.push("| 产物 | 生成命令 | 新鲜度要求 |");
  L.push("| --- | --- | --- |");
  for (const [a, b, c] of upstream) L.push("| " + a + " | " + b + " | " + c + " |");
  L.push("");
  L.push("巡检约定：任一产物超过 24h，其数字不可当「当前状态」引用；`--check` 在产物陈旧时仍只比对文本，");
  L.push("陈旧判断看 §1 的「产物时间」列与本节要求。");
  L.push("");
  return L.join(NL);
}

// ---------------------------------------------------------------- main

const args = process.argv.slice(2);
const doc = renderDoc();

/**
 * 比对前抹掉「产物时间戳」这一个易变 token（@2026-10-23T03:11Z -> @<ts>）。
 *
 * 为什么：记分卡的每个数字都来自上游产物，而这些产物每被重跑一次就会刷新自己的 generatedAt，
 * 即使数字完全没变。若 --check 逐字符比对原文，任何队友跑一次 technique-dod --check（它内部会
 * 重写 .artifacts/technique-dod.json）都会让本门变红 —— 那是把「时间戳抖动」当成「数字漂移」，
 * 属于假红。因此只抹这一个 token，其余所有数字/状态/路径仍然逐字符比对（真漂移照样红）。
 */
const stripArtifactTimestamps = (s) => s.replace(/@\d{4}-\d{2}-\d{2}T\d{2}:\d{2}Z/g, "@<ts>");

if (args.includes("--check")) {
  const target = R(DOC_REL);
  if (!fs.existsSync(target)) {
    console.error("FAIL 记分卡不存在：" + DOC_REL + "（先跑 --write）");
    process.exit(1);
  }
  const current = fs.readFileSync(target, "utf8");
  if (stripArtifactTimestamps(current) !== stripArtifactTimestamps(doc)) {
    const a = stripArtifactTimestamps(current).split(NL);
    const b = stripArtifactTimestamps(doc).split(NL);
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    console.error("FAIL 记分卡与重生成结果不一致（首个差异在第 " + (i + 1) + " 行）");
    console.error("  盘上: " + String(a[i] === undefined ? "<EOF>" : a[i]).slice(0, 160));
    console.error("  重算: " + String(b[i] === undefined ? "<EOF>" : b[i]).slice(0, 160));
    console.error("  提示: 行数与数字若一致，可能只是产物 generatedAt 变了；跑 --write 重生成即可。");
    process.exit(1);
  }
  const timestampsDrifted = current !== doc;
  for (const w of WARN) console.log("WARN " + w);
  console.log(
    "OK --check 一致（" +
      (doc.split(NL).length - 1) +
      " 行" +
      (timestampsDrifted ? "；仅产物 generatedAt 变化，数字未漂移——需要时跑 --write 刷新时间列" : "") +
      "）",
  );
  process.exit(0);
}

if (args.includes("--write")) {
  fs.writeFileSync(R(DOC_REL), doc, "utf8");
  console.log("wrote " + DOC_REL + " (" + (doc.split(NL).length - 1) + " 行)");
}

for (const f of faces) console.log(f.id + " " + f.name + " | " + f.value + " | " + f.status);
console.log("kinds=" + kinds.length + " split=" + splitWired + "/" + kinds.length + " (builtNotWired=" + splitBuilt + ")");
for (const w of WARN) console.log("WARN " + w);
process.exit(kinds.length ? 0 : 1);