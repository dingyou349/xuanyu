#!/usr/bin/env node
// 旧 Spring BFF 端点 ↔ 新 Rust 契约/桌面命令 的覆盖台账（只读分析）。
//
// 目的：回答「全功能完整迁移」里最容易漏的一问 —— **39 个金标 kind 之外，旧后端还有哪些端点？**
// 39 kind 是 BFF `/api/v1/charts/calculate` 的契约面，不等于旧后端全部功能面（55 个 Controller /
// 211 个端点）。本脚本把三张表对齐，给出每个旧端点的归宿：
//
//   GOLDEN   该端点路径命中契约 CATALOG，且该 kind 已在 bff_goldens::MIGRATED（金标 100%）
//   CONTRACT 命中 CATALOG 但 kind 尚未进 MIGRATED（有契约、金标未绿）
//   NATIVE   不在 CATALOG，但桌面端有同名 tauri 命令（`invokeRustBackend` 可直达）
//   MISSING  既无契约也无桌面命令（真缺口 / 或已被前端本地算法替代 —— 与「计算全下沉 Rust」冲突）
//   N/A      基础设施类（登录/用户/AI/语音/文件/健康检查），不算技法
//
// 自动分类只能看「路径是否命中 kind / 桌面路由表」，看不出三类真实归宿，故 D2b 加了人工判决层：
//   scripts/audit/endpoint-decisions.json —— 逐条 {path, status, destination, kinds, reason, evidence}
//   判决优先级高于自动分类；词表 COVERED / N/A / RETIRED / MISSING（见该文件的 vocabulary）。
//   本脚本只负责把判决应用到 rows（并附 decision 字段），判决本身的依据写在 docs/parity/ 里。

// 用法：
//   node scripts/audit/endpoint-coverage.mjs            # 打印摘要
//   node scripts/audit/endpoint-coverage.mjs --write     # 另写 .artifacts/endpoint-coverage.json

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const JAVA_ROOT = join(ROOT, '.data', 'pc-core-build-spike', 'source');
// 契约已从 rust/horosa-engine/src/contract/mod.rs 迁到独立 crate（2026-10-22 修正路径）。
const MOD_RS = join(ROOT, 'rust', 'horosa-contract', 'src', 'lib.rs');
const GOLDENS_RS = join(ROOT, 'rust', 'server-rs', 'tests', 'bff_goldens.rs');
const TAURI_LIB = join(ROOT, 'web', 'src-tauri', 'src', 'lib.rs');
const WRITE = process.argv.includes('--write');
const DECISIONS_FILE = join(ROOT, 'scripts', 'audit', 'endpoint-decisions.json');

/** 基础设施端点（非技法计算）：按路径前缀/关键字判定。 */
const INFRA = [
  /^\/(login|logout|register|user|users|account|auth|token|profile|setting|settings)\b/,
  /^\/(ai|chat|llm|openai|xunfei|tts|iat|speech|deeplearn|embeddings)\b/,
  /^\/(aianalysis|materials|websearch|webfetch)\b/,
  /^\/(file|files|upload|download|export|import|image|images|media|astromedia)\b/,
  /^\/(health|version|config|configs|help|feedback|pay|order|notice|banner|dict|log|logs)\b/,
  /^\/(cache|caches|db|admin|monitor|metrics|allowedcharts)\b/,
  // 直播/阅读器/门锁等业务支撑（与排盘算法无关）
  /^\/(live|rtmp|astroreader|reader|door)\b/,
  // 账号/运维/第三方接入/统计/备份/自测：与技法计算无关
  /^\/(bak|statis|clientapp|usermgmt|heartbeat|test|horosaIdentity|qry)\b/,
  /^\/$/,
  // SystemController / TokenController 的系统信息与短信·图片验证码接口
  /^\/common\/(time|tm|tmdetail|hostid|hid|hidmd5|ver|prevmonth|imageToken|imgToken|smsToken|delquerycaches|common)\b/,
];

function walk(dir, filter, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, filter, out);
    else if (filter(full)) out.push(full);
  }
  return out;
}

// ── 0) 人工判决层（D2b，可缺省） ───────────────────────────────────
const decisions = new Map();
let decisionsUpdatedAt = null;
if (existsSync(DECISIONS_FILE)) {
  const data = JSON.parse(readFileSync(DECISIONS_FILE, 'utf8'));
  decisionsUpdatedAt = data.updated ?? null;
  for (const d of data.decisions ?? []) decisions.set(d.path, d);
}

// ── 1) 旧 Java 端点 ────────────────────────────────────────────────
const endpoints = [];
if (existsSync(JAVA_ROOT)) {
  for (const file of walk(JAVA_ROOT, (f) => f.endsWith('Controller.java'))) {
    const text = readFileSync(file, 'utf8');
    // 类级 `@RequestMapping` 只在 `public class` 之前的那一处；方法级 mapping 在其后。
    // （旧实现把类级注解读成了端点，凭空多出 `/x/x` 这类假端点。）
    const classIdx = text.indexOf('public class');
    const head = classIdx >= 0 ? text.slice(0, classIdx) : text;
    const baseMatch = head.match(/@RequestMapping\(\s*(?:value\s*=\s*)?"([^"]+)"/);
    const base = baseMatch ? baseMatch[1] : '';
    const tail = classIdx >= 0 ? text.slice(classIdx) : text;
    for (const m of tail.matchAll(/@(?:Post|Get|Request)Mapping\(\s*(?:value\s*=\s*|path\s*=\s*)?"([^"]+)"/g)) {
      const path = (base.replace(/\/$/, '') + '/' + m[1].replace(/^\//, '')).replace(/\/{2,}/g, '/');
      endpoints.push({ controller: file.split(/[\\/]/).pop(), path });
    }
  }
}

// ── 2) 契约 CATALOG（kind / path） ─────────────────────────────────
const catalog = [];
{
  const text = readFileSync(MOD_RS, 'utf8');
  const start = text.indexOf('static CATALOG: &[Module] = &[');
  const body = text.slice(start, text.indexOf('];', start));
  for (const m of body.matchAll(/module\(\s*"([\w-]+)"\s*,\s*(true|false)\s*,\s*"([^"]+)"\s*,/g)) {
    catalog.push({ kind: m[1], python: m[2] === 'true', path: m[3] });
  }
}

// ── 3) 金标已验收 kind（bff_goldens::MIGRATED） ───────────────────
const migrated = new Set();
{
  const text = readFileSync(GOLDENS_RS, 'utf8');
  const start = text.indexOf('const MIGRATED: &[&str] = &[');
  const body = text.slice(start, text.indexOf('];', start));
  for (const m of body.matchAll(/"([\w-]+)"/g)) migrated.add(m[1]);
}

// ── 4) 桌面壳真实可用的「原生端点面」 ─────────────────────────────
// 以 `web/src-tauri/src/lib.rs` 的**路由表**为准（不是按模块名猜）：
//   · `universal_backend_rpc` 的 `clean == "…"` 字面量 + `clean.starts_with("…")` 前缀
//   · `chart_rpc` 的 match 臂（`charts/calculate`、`bazi/flow-*`、`shusuan/*` …）
//   · `astro_predictive_native` 的 method 名（`solar_lunar_return`/`pd_sky_geometry` …）——
//     这些 method 与旧 Java 端点路径**不是同名字面量**，只能按语义别名对齐，单独标记待核。
const tauriCommands = new Set();
{
  const text = readFileSync(TAURI_LIB, 'utf8');
  const start = text.indexOf('tauri::generate_handler![');
  if (start >= 0) {
    const body = text.slice(start, text.indexOf(']', start));
    for (const m of body.matchAll(/\b([a-z][a-z0-9_]{2,})\b/g)) tauriCommands.add(m[1]);
  }
}

function fnSeg(name) {
  const text = readFileSync(TAURI_LIB, 'utf8');
  const i = text.indexOf(name);
  if (i < 0) return '';
  const j = text.indexOf('#[tauri::command]', i + 10);
  return j < 0 ? text.slice(i) : text.slice(i, j);
}

const nativeRoutes = (() => {
  const u = fnSeg('fn universal_backend_rpc');
  const exact = new Set([...u.matchAll(/clean\s*==\s*"([^"]+)"/g)].map((m) => m[1]));
  const prefixes = [...u.matchAll(/clean\.starts_with\("([^"]+)"\)/g)].map((m) => m[1]);
  const chartRpc = new Set(
    [...fnSeg('fn chart_rpc').matchAll(/"([a-z0-9][a-z0-9/_.:-]*)"/g)].map((m) => m[1]),
  );
  const predictive = new Set(
    [...fnSeg('fn astro_predictive_native').matchAll(/"([a-z0-9_]{3,})"/g)].map((m) => m[1]),
  );
  return { exact, prefixes, chartRpc, predictive };
})();

/** 旧 Java 路径 → 桌面壳路由。返回 {route, alias} 或 null。 */
function nativeRouteOf(path) {
  const p = path.replace(/^\//, '');
  if (nativeRoutes.exact.has(p)) return { route: p, alias: false };
  if (nativeRoutes.chartRpc.has(p)) return { route: `chart_rpc:${p}`, alias: false };
  for (const pre of nativeRoutes.prefixes) {
    if (p.startsWith(pre) || path === `/${pre}`) return { route: `${pre}*`, alias: false };
  }
  // 语义别名（旧 Java 路径与 Rust 路由不同名，靠 method/token 对齐；需人工复核）
  const tokens = p.toLowerCase().split(/[^a-z0-9]+/).filter((s) => s.length >= 3);
  for (const meth of nativeRoutes.predictive) {
    const flat = meth.replace(/_/g, '');
    if (tokens.some((t) => flat.includes(t) || t.includes(flat))) {
      return { route: `astro_predictive_native:${meth}`, alias: true };
    }
  }
  return null;
}

// ── 5) 对齐与归类 ─────────────────────────────────────────────────
const byPath = new Map();
for (const c of catalog) {
  byPath.set(c.path, [...(byPath.get(c.path) ?? []), c]);
}

const rows = [];
for (const ep of endpoints) {
  const hits = byPath.get(ep.path) ?? [];
  let status;
  let kinds = hits.map((h) => h.kind);
  if (INFRA.some((re) => re.test(ep.path))) {
    status = 'N/A';
  } else if (hits.length) {
    status = hits.every((h) => migrated.has(h.kind)) ? 'GOLDEN' : 'CONTRACT';
  } else {
    // 无契约的端点：按桌面壳**路由表**判定是否已有原生入口（不再按模块名猜）。
    const hit = nativeRouteOf(ep.path);
    status = hit ? (hit.alias ? 'NATIVE-ALIAS' : 'NATIVE') : 'MISSING';
    kinds = hit ? [hit.route] : [];
  }
  const row = { ...ep, status, kinds };
  const decision = decisions.get(ep.path);
  if (decision) {
    row.status = decision.status;
    row.kinds = decision.kinds ?? kinds;
    row.decision = {
      destination: decision.destination,
      reason: decision.reason,
      evidence: decision.evidence ?? [],
    };
  }
  rows.push(row);
}

const applied = rows.filter((r) => r.decision).length;
const unmatched = [...decisions.keys()].filter((path) => !rows.some((r) => r.path === path));

const counts = rows.reduce((acc, r) => ((acc[r.status] = (acc[r.status] ?? 0) + 1), acc), {});
const result = {
  generatedAt: new Date().toISOString(),
  totals: {
    controllers: new Set(endpoints.map((e) => e.controller)).size,
    endpoints: endpoints.length,
    catalogKinds: catalog.length,
    migratedKinds: migrated.size,
    tauriCommands: tauriCommands.size,
  },
  counts,
  decisions: {
    file: existsSync(DECISIONS_FILE) ? relative(ROOT, DECISIONS_FILE).split('\\').join('/') : null,
    updated: decisionsUpdatedAt,
    total: decisions.size,
    applied,
    unmatched,
  },
  rows,
};

function printSummary() {
  console.log(JSON.stringify(result.totals, null, 2));
  console.log('status counts:', counts);
  console.log(
    `decisions: ${result.decisions.total} 条已判决（applied ${result.decisions.applied}）` +
      (result.decisions.unmatched.length ? `，未匹配旧端点 ${result.decisions.unmatched.length} 条：${result.decisions.unmatched.join(', ')}` : ''),
  );
  const missing = rows.filter((r) => r.status === 'MISSING' || r.status === 'CONTRACT');
  console.log(`\n未完成/缺口 ${missing.length} 条：`);
  for (const r of missing) {
    console.log(`  ${r.status.padEnd(8)} ${r.path}   (${r.controller})`);
    if (r.decision?.reason) console.log(`           理由：${r.decision.reason.split('。')[0]}。`);
  }
  const covered = rows.filter((r) => r.status === 'COVERED' || r.status === 'RETIRED');
  if (covered.length) {
    console.log(`\n已判决归宿 ${covered.length} 条：`);
    for (const r of covered) console.log(`  ${r.status.padEnd(8)} ${r.path} → ${r.decision?.destination ?? '(无)'}`);
  }
}

if (!WRITE) {
  printSummary();
  process.exit(0);
}

mkdirSync(join(ROOT, '.artifacts'), { recursive: true });
writeFileSync(join(ROOT, '.artifacts', 'endpoint-coverage.json'), JSON.stringify(result, null, 2) + '\n', 'utf8');
console.log(relative(ROOT, join(ROOT, '.artifacts', 'endpoint-coverage.json')));
printSummary();
