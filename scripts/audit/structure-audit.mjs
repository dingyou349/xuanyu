#!/usr/bin/env node
// 项目结构审计：入度图 / 僵尸文件 / 目录职责画像
// 用法: node scripts/audit/structure-audit.mjs [--root .] [--out .artifacts/structure-audit.json]
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const getArg = (n, d) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : d; };
const ROOT = path.resolve(getArg('--root', '.'));
const OUT = path.resolve(ROOT, getArg('--out', '.artifacts/structure-audit.json'));
const CODE_EXT = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue', '.rs']);
const SCAN_DIRS = ['web/src', 'web/src-tauri/src', 'rust', 'scripts', 'pc-ui', 'apps', 'pc-contract', 'backend'];

function walk(dir, acc = []) {
  let ent;
  try { ent = fs.readdirSync(dir, { withFileTypes: true }); } catch { return acc; }
  for (const e of ent) {
    if (e.name === 'node_modules' || e.name === 'target' || e.name === '.git' || e.name === 'dist') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (e.isFile() && CODE_EXT.has(path.extname(e.name))) acc.push(p);
  }
  return acc;
}

const files = [];
for (const d of SCAN_DIRS) {
  const abs = path.join(ROOT, d);
  if (fs.existsSync(abs)) files.push(...walk(abs));
}

const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');
const byPath = new Map();
const textCache = new Map();
function text(p) {
  if (!textCache.has(p)) {
    let t = '';
    try { t = fs.readFileSync(p, 'utf8'); } catch { /* ignore */ }
    textCache.set(p, t);
  }
  return textCache.get(p);
}

const IMPORT_RE = /(?:import\s+(?:[\s\S]*?)\s+from\s*|import\s*\(|require\s*\(\s*|export\s+(?:[\s\S]*?)\s+from\s*)['"]([^'"]+)['"]/g;

function resolveSpec(fromFile, spec) {
  if (!spec.startsWith('.')) return null; // 只解析相对路径
  const base = path.resolve(path.dirname(fromFile), spec);
  const cands = [base, base + '.ts', base + '.tsx', base + '.js', base + '.jsx', base + '.vue',
    path.join(base, 'index.ts'), path.join(base, 'index.tsx'), path.join(base, 'index.js')];
  for (const c of cands) if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  // 无扩展名的 TS ESM 风格：./x -> ./x.ts 已在上面覆盖；再试 .mjs
  for (const c of [base + '.mjs', base + '.cjs']) if (fs.existsSync(c)) return c;
  return null;
}

for (const f of files) {
  const t = text(f);
  const imports = [];
  let m;
  IMPORT_RE.lastIndex = 0;
  while ((m = IMPORT_RE.exec(t))) {
    const r = resolveSpec(f, m[1]);
    if (r) imports.push(rel(r)); else imports.push('~' + m[1]); // ~ = 外部包或未解析
  }
  byPath.set(rel(f), { path: rel(f), bytes: fs.statSync(f).size, imports, importers: [], ext: path.extname(f) });
}

for (const [p, info] of byPath) for (const i of info.imports) {
  if (i.startsWith('~')) continue;
  const tgt = byPath.get(i);
  if (tgt) tgt.importers.push(p);
}

// 轻量交叉引用：其他文件正文出现该文件 basename（应对 glob 动态导入/字符串引用）
const names = [...byPath.keys()].filter((p) => /\.(ts|tsx|js|jsx|mjs|vue)$/.test(p));
const all = names.map((p) => ({ p, body: text(path.join(ROOT, p)) }));
for (const [p, info] of byPath) {
  if (!/\.(ts|tsx|js|jsx|mjs|vue)$/.test(p)) continue;
  const base = path.basename(p);
  let hits = 0;
  for (const o of all) { if (o.p !== p && o.body.includes(base)) hits++; }
  info.nameHits = hits;
}

const ENTRY_HINT = /(^|\/)(main|index|App|boot|entry|setup)\.(ts|tsx|js|jsx|vue)$|\.config\.|vite\.config|tauri\.conf/;
const jsZombies = [...byPath.values()]
  .filter((i) => !i.path.endsWith('.rs'))
  .filter((i) => i.importers.length === 0 && !(i.nameHits > 0) && !ENTRY_HINT.test(i.path))
  .map((i) => ({
    path: i.path,
    kb: +(i.bytes / 1024).toFixed(1),
    lang: 'js',
    // apps/ 下的入口常由原生侧(module.json5/AndroidManifest)引用，静态图看不到
    confidence: i.path.startsWith('apps/') ? 'low' : 'high',
  }));

// ---- Rust mod 图：'.rs' 的引用关系只能靠 `mod x;` / `#[path]` 还原 ----
const RS_MOD_SEMI = /^[ \t]*(?:pub(?:\([^)]*\))?\s+)?mod\s+([A-Za-z0-9_]+)\s*;/gm;
const RS_MOD_PATH = /#\[path\s*=\s*"([^"]+)"\s*\]\s*(?:pub(?:\([^)]*\))?\s+)?mod\s+([A-Za-z0-9_]+)\s*;/g;
const rsFiles = [...byPath.keys()].filter((p) => p.endsWith('.rs'));
const rsEdges = new Map(rsFiles.map((p) => [p, []]));
const tryFile = (p) => (byPath.has(p) ? p : null);
for (const p of rsFiles) {
  const t = text(path.join(ROOT, p));
  const dir = path.posix.dirname(p);
  const outs = [];
  const pathTargets = new Set();
  let m;
  RS_MOD_PATH.lastIndex = 0;
  while ((m = RS_MOD_PATH.exec(t))) {
    const raw = path.posix.normalize(path.posix.join(dir, m[1]));
    const hit = tryFile(raw);
    if (hit) { outs.push(hit); pathTargets.add(m[2]); }
  }
  RS_MOD_SEMI.lastIndex = 0;
  while ((m = RS_MOD_SEMI.exec(t))) {
    const name = m[1];
    if (pathTargets.has(name)) continue; // 已由 #[path] 指定
    const hit = tryFile(`${dir}/${name}.rs`) || tryFile(`${dir}/${name}/mod.rs`);
    if (hit) outs.push(hit);
  }
  rsEdges.set(p, outs);
}
// crate 根：*/src/lib.rs、*/src/main.rs、*/src/bin/*.rs（含 rust/<crate>/src、web/src-tauri/src）
const rsRoots = rsFiles.filter(
  (p) => /\/src\/(lib|main)\.rs$/.test(p)
    || /\/src\/bin\/[^/]+\.rs$/.test(p)
    // 集成测试 / 示例 / 基准各自是独立 crate 根，不参与 lib 的 mod 链
    || /\/tests\/[^/]+\.rs$/.test(p)
    || /\/examples\/[^/]+\.rs$/.test(p)
    || /\/benches\/[^/]+\.rs$/.test(p),
);
const reachable = new Set();
const queue = [...rsRoots];
while (queue.length) {
  const cur = queue.pop();
  if (reachable.has(cur)) continue;
  reachable.add(cur);
  for (const nxt of rsEdges.get(cur) || []) if (!reachable.has(nxt)) queue.push(nxt);
}
const rustZombies = rsFiles
  .filter((p) => !reachable.has(p))
  .map((p) => ({
    path: p,
    kb: +(byPath.get(p).bytes / 1024).toFixed(1),
    lang: 'rust',
    confidence: 'high', // 不可达 = 无 mod 链能到，编译期都不会被展开
  }));

const zombies = [...jsZombies, ...rustZombies].sort((a, b) => b.kb - a.kb);

// 目录画像
const dirStats = new Map();
for (const [p, info] of byPath) {
  const d = p.includes('/') ? p.split('/').slice(0, 2).join('/') : '.';
  const s = dirStats.get(d) || { files: 0, kb: 0 };
  s.files++; s.kb += info.bytes / 1024;
  dirStats.set(d, s);
}

const out = {
  generatedAt: new Date().toISOString(),
  scannedDirs: SCAN_DIRS,
  totals: { files: byPath.size, kb: +([...byPath.values()].reduce((a, i) => a + i.bytes, 0) / 1024).toFixed(0) },
  dirStats: Object.fromEntries([...dirStats.entries()].sort((a, b) => b[1].kb - a[1].kb)),
  zombies,
  files: Object.fromEntries([...byPath.entries()].map(([k, v]) => [k, { kb: +(v.bytes / 1024).toFixed(1), imports: v.imports.length, importers: v.importers.length, nameHits: v.nameHits || 0 }])),
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out, null, 1));

console.log(`扫描 ${out.totals.files} 个代码文件, ${out.totals.kb} KB -> ${rel(OUT)}`);
console.log('\n== 目录画像 ==');
for (const [d, s] of Object.entries(out.dirStats).slice(0, 30)) console.log(`${d.padEnd(34)} ${String(s.files).padStart(5)} 文件 ${(s.kb / 1024).toFixed(1).padStart(8)} MB`);
console.log(`\n== 僵尸候选（无静态引用且无同名引用）: ${zombies.length} ==`);
for (const z of zombies.slice(0, 60)) console.log(`${z.path.padEnd(72)} ${z.kb} KB`);
console.log(`\n全量见 ${rel(OUT)} 的 files[].importers/nameHits，importers=0 即零静态入度。`);
