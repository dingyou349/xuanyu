#!/usr/bin/env node
// R1「单一 Rust 计算库」搬迁计划生成器（只读分析，不改任何源文件）。
//
// 背景：crate `horosa`（= `web/src-tauri`，197 个 rs / 3.87MB）里混着两类东西：
//   - 壳（shell）：`#[tauri::command]`、`AppHandle`/`State<...>`、窗口/插件/文件系统；
//   - 算法（algo）：纯计算模块（astro*/bazi*/ziwei*/india*/qimen*/election*…）。
// `rust/xuanyu-engine` 反向 `path` 依赖 `horosa_lib = { package = "horosa" }`，
// 于是「算法装在壳里」，桌面端与 BFF 又各有一张分派表。
//
// 本脚本给搬迁排程：算出模块依赖图、判定壳/算法、按依赖闭包切成若干可独立编译的批次，
// 输出 `.artifacts/rust-move-plan.json` 与 `docs/architecture/2026-10-20-rust-core-split-plan.md`
// 的数据段（人写结论在 md 的另一段，脚本只覆盖 `<!-- BEGIN AUTO -->` 之间）。
//
// 用法：
//   node scripts/audit/rust-move-plan.mjs            # 生成计划
//   node scripts/audit/rust-move-plan.mjs --check    # 只打印摘要，不写文件

import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { join, dirname, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SHELL_SRC = join(ROOT, 'web', 'src-tauri', 'src');
const ARTIFACTS = join(ROOT, '.artifacts');
const PLAN_MD = join(ROOT, 'docs', 'architecture', '2026-10-20-rust-core-split-plan.md');
const CHECK = process.argv.includes('--check');

/** 递归列出 src 下的 .rs 文件（含子目录）。 */
function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) walk(full, out);
    else if (extname(full) === '.rs') out.push(full);
  }
  return out;
}

/** 顶层模块名：`src/a.rs` → `a`；`src/a/mod.rs` / `src/a/b.rs` → `a`。 */
function topModule(file) {
  const rel = relative(SHELL_SRC, file).split('\\').join('/');
  const parts = rel.split('/');
  if (parts.length === 1) return parts[0].replace(/\.rs$/, '');
  return parts[0];
}

/** 壳信号：出现任一条即视为依赖 Tauri 运行时，不能进计算库。 */
const SHELL_PATTERNS = [
  /#\[tauri::command\]/,
  /\btauri::(AppHandle|Manager|State|Window|WebviewWindow|Builder|Emitter|Listener|Wry)\b/,
  /\bAppHandle\b/,
  /\bState<'/,
  /\btauri::generate_handler\b/,
];

const files = walk(SHELL_SRC);
const modules = new Map(); // name -> {files, bytes, shell, text_len}

for (const file of files) {
  const name = topModule(file);
  const entry = modules.get(name) ?? { name, files: [], bytes: 0, shell: false };
  const text = readFileSync(file, 'utf8');
  entry.files.push(file);
  entry.bytes += Buffer.byteLength(text);
  if (SHELL_PATTERNS.some((re) => re.test(text))) entry.shell = true;
  modules.set(name, entry);
}

// 依赖边：模块文本里出现 `crate::<mod>` 或裸 `<mod>::` 即计一条边（本 crate 全部模块都是顶层
// 平铺文件，`mod x;` 之后直接 `x::f()` 调用，只认 `crate::` 会漏掉绝大多数边）。
// 再算一张“被引用次数”表，用于识别基础层（先搬）与叶子层（后搬）。
const names = [...modules.keys()].sort();
const edges = new Map(names.map((n) => [n, new Set()]));
const referencedBy = new Map(names.map((n) => [n, new Set()]));

for (const [name, entry] of modules) {
  const text = entry.files.map((f) => readFileSync(f, 'utf8')).join('\n');
  for (const other of names) {
    if (other === name) continue;
    const escaped = other.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(crate::${escaped}\\b|super::${escaped}\\b|self::${escaped}\\b|\\b${escaped}::)`);
    if (re.test(text)) {
      edges.get(name).add(other);
      referencedBy.get(other).add(name);
    }
  }
}

// 两类“隐形引用”必须补进图，否则会把活模块误判成僵尸：
//   1. `#[path = "x.rs"]` 把文件当另一模块体引入（如 `bazi_ui.rs:5` 引 `bazi_lunar_core.rs`）；
//   2. 兄弟 crate 通过 `xuanyu_lib::<mod>` 直接调用（如 `xuanyu-engine/src/contract/qimen.rs`
//      用 `xuanyu_lib::qimen_core_contract`，crate 内部引用数因此为 0）。
const pathIncludes = new Map(); // 目标模块名 -> Set(引用者)
for (const [name, entry] of modules) {
  for (const file of entry.files) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/#\[path\s*=\s*"([^"]+\.rs)"\]/g)) {
      const target = m[1].split('/').pop().replace(/\.rs$/, '');
      if (!pathIncludes.has(target)) pathIncludes.set(target, new Set());
      pathIncludes.get(target).add(name);
    }
  }
}
const externalRefs = new Map(); // 模块名 -> Set(兄弟 crate 文件)
const siblingRoots = [join(ROOT, 'rust', 'xuanyu-engine', 'src'), join(ROOT, 'rust', 'server-rs', 'src'), join(ROOT, 'rust', 'kinperchart', 'src'), join(ROOT, 'rust', 'astrostudycn', 'src')];
for (const root of siblingRoots) {
  if (!existsSync(root)) continue;
  for (const file of walk(root)) {
    const text = readFileSync(file, 'utf8');
    for (const m of text.matchAll(/xuanyu_lib::(\w+)/g)) {
      if (!externalRefs.has(m[1])) externalRefs.set(m[1], new Set());
      externalRefs.get(m[1]).add(relative(ROOT, file).split('\\').join('/'));
    }
  }
}
for (const [target, users] of pathIncludes) {
  if (!referencedBy.has(target)) continue;
  for (const u of users) referencedBy.get(target).add(u);
}
for (const [target, users] of externalRefs) {
  if (!referencedBy.has(target)) continue;
  for (const u of users) referencedBy.get(target).add(u);
}
// 测试专用模块：`lib.rs` 里 `#[cfg(test)]` 之后声明的 `mod x;`（含 `_goldens`/`_tests`/`_validation`
// 命名一族）。它们不进计算库（或随测试一起搬到 `xuanyu-core/tests`），搬迁时单独一列。
const libText = readFileSync(join(SHELL_SRC, 'lib.rs'), 'utf8');
const testOnly = new Set();
{
  const re = /#\[cfg\((?:any\()?test[^\]]*\)\]\s*(?:#\[[^\]]*\]\s*)*mod\s+(\w+)\s*;/g;
  let m;
  while ((m = re.exec(libText)) !== null) testOnly.add(m[1]);
}
for (const [name, entry] of modules) {
  if (/(_tests|_goldens|_validation|_test_support)$/.test(name)) testOnly.add(name);
  const first = entry.files[0] ? readFileSync(entry.files[0], 'utf8').slice(0, 4000) : '';
  if (/^#!\[cfg\(test\)\]/m.test(first)) testOnly.add(name);
}

// 搬迁批次：算法模块按「依赖只落在已搬批次 + 基础层」贪心分桶，保证每批都能独立 `cargo build`。
// 基础层 = 被 >= 3 个模块引用的算法模块，先搬；随后按依赖深度递增。
const algoNames = names.filter((n) => !modules.get(n).shell && !testOnly.has(n));
const shellNames = names.filter((n) => modules.get(n).shell);
const testOnlyNames = names.filter((n) => testOnly.has(n) && !modules.get(n).shell);
const depth = new Map();
function depthOf(n, seen = new Set()) {
  if (depth.has(n)) return depth.get(n);
  if (seen.has(n)) return 0; // 环：按 0 处理，批次后续人工调整
  seen.add(n);
  let d = 0;
  for (const dep of edges.get(n) ?? []) {
    if (!algoNames.includes(dep)) continue; // 壳/外部引用不计深度
    d = Math.max(d, depthOf(dep, seen) + 1);
  }
  seen.delete(n);
  depth.set(n, d);
  return d;
}
for (const n of algoNames) depthOf(n);

const sortedAlgo = [...algoNames].sort((a, b) => {
  const da = depth.get(a) ?? 0;
  const db = depth.get(b) ?? 0;
  if (da !== db) return da - db;
  return (referencedBy.get(b)?.size ?? 0) - (referencedBy.get(a)?.size ?? 0);
});

const BATCH_SIZE = 25;
const batches = [];
for (let i = 0; i < sortedAlgo.length; i += BATCH_SIZE) {
  const slice = sortedAlgo.slice(i, i + BATCH_SIZE);
  batches.push({
    index: batches.length + 1,
    depthRange: [Math.min(...slice.map((n) => depth.get(n) ?? 0)), Math.max(...slice.map((n) => depth.get(n) ?? 0))],
    modules: slice.map((n) => ({
      name: n,
      bytes: modules.get(n).bytes,
      files: modules.get(n).files.length,
      depth: depth.get(n) ?? 0,
      referencedBy: [...(referencedBy.get(n) ?? [])].filter((x) => algoNames.includes(x)).length,
      dependsOn: [...(edges.get(n) ?? [])].filter((x) => algoNames.includes(x)),
    })),
  });
}

const algoBytes = algoNames.reduce((s, n) => s + modules.get(n).bytes, 0);
const shellBytes = shellNames.reduce((s, n) => s + modules.get(n).bytes, 0);

const plan = {
  generatedAt: new Date().toISOString(),
  source: 'web/src-tauri/src',
  totals: {
    files: files.length,
    modules: names.length,
    bytes: algoBytes + shellBytes,
    algoModules: algoNames.length,
    algoBytes,
    shellModules: shellNames.length,
    shellBytes,
  },
  shellModules: shellNames.map((n) => ({ name: n, bytes: modules.get(n).bytes, files: modules.get(n).files.length })),
  testOnlyModules: testOnlyNames.map((n) => ({ name: n, bytes: modules.get(n).bytes })),
  batches,
  orphanAlgoModules: algoNames.filter((n) => (referencedBy.get(n)?.size ?? 0) === 0 && n !== 'lib'),
};

if (CHECK) {
  console.log(JSON.stringify(plan.totals, null, 2));
  console.log(`batches=${batches.length} orphanAlgo=${plan.orphanAlgoModules.length}`);
  process.exit(0);
}

mkdirSync(ARTIFACTS, { recursive: true });
writeFileSync(join(ARTIFACTS, 'rust-move-plan.json'), JSON.stringify(plan, null, 2) + '\n', 'utf8');

// 把机器可读的排程写进计划文档的 AUTO 段（人工结论写在同一 md 的其它段落，互不覆盖）。
const md = [
  '<!-- BEGIN AUTO (scripts/audit/rust-move-plan.mjs 生成，勿手改) -->',
  '',
  `- 源：\`web/src-tauri/src\`，${plan.totals.files} 个 .rs、${plan.totals.modules} 个顶层模块、${(plan.totals.bytes / 1024 / 1024).toFixed(2)} MB`,
  `- 算法模块：${plan.totals.algoModules} 个 / ${(plan.totals.algoBytes / 1024).toFixed(0)} KB`,
  `- 测试专用模块（\`#[cfg(test)]\` 声明或 \`*_tests/*_goldens/*_validation\` 命名）：${testOnlyNames.length} 个 / ${(testOnlyNames.reduce((s, n) => s + modules.get(n).bytes, 0) / 1024).toFixed(0)} KB —— 随测试迁 \`xuanyu-core/tests\` 或留在壳里`,
  `- 壳模块（含 \`#[tauri::command]\` / \`AppHandle\` / \`State<'\`）：${plan.totals.shellModules} 个 / ${(plan.totals.shellBytes / 1024).toFixed(0)} KB`,
  '',
  '| 批次 | 依赖深度 | 模块数 | 体积 KB | 模块 |',
  '|---|---|---|---|---|',
  ...batches.map((b) => `| B${b.index} | ${b.depthRange[0]}–${b.depthRange[1]} | ${b.modules.length} | ${(b.modules.reduce((s, m) => s + m.bytes, 0) / 1024).toFixed(0)} | ${b.modules.map((m) => '`' + m.name + '`').join(' ')} |`),
  '',
  `- 壳模块清单（留在 \`web/src-tauri\`）：${plan.shellModules.map((m) => '`' + m.name + '`').join(' ')}`,
  `- 零被引用的算法模块（搬迁时优先核对是否僵尸）：${plan.orphanAlgoModules.length ? plan.orphanAlgoModules.map((n) => '`' + n + '`').join(' ') : '（无）'}`,
  '',
  '<!-- END AUTO -->',
].join('\n');

let existing = '';
if (existsSync(PLAN_MD)) existing = readFileSync(PLAN_MD, 'utf8');
const BEGIN = '<!-- BEGIN AUTO';
const END = '<!-- END AUTO -->';
let next;
if (existing.includes(BEGIN) && existing.includes(END)) {
  const head = existing.slice(0, existing.indexOf(BEGIN));
  const tail = existing.slice(existing.indexOf(END) + END.length);
  next = head + md + tail;
} else {
  next = md + '\n' + existing;
}
mkdirSync(dirname(PLAN_MD), { recursive: true });
writeFileSync(PLAN_MD, next, 'utf8');

console.log(`plan -> .artifacts/rust-move-plan.json`);
console.log(`md   -> ${relative(ROOT, PLAN_MD)}`);
console.log(JSON.stringify(plan.totals, null, 2));
console.log(`batches=${batches.length} shellModules=${shellNames.length} orphanAlgo=${plan.orphanAlgoModules.length}`);
