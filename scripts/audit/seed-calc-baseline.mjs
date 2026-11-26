#!/usr/bin/env node
/**
 * 生成/刷新「前端算法模块」候选基线：scripts/audit/frontend-calc-baseline.json
 *
 * 判据：位于 web/src/(platform|direction|xuanshi) 且文件名带算法语义（Calc/Engine/Core/Rules/Tables/...），
 * 或位于其它目录但文件名明显是算法实现；排除 Bridge/Codec/storage/theme 等 IO 与视图层。
 * 基线建立后由各域负责人逐个删除并在删除完成后 `--prune` 收缩。
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('.');
const SRC = path.join(ROOT, 'web/src');
const EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);

function walk(dir, acc = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === 'dist') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, acc);
    else if (EXTS.has(path.extname(e.name))) acc.push(p);
  }
  return acc;
}
const rel = (p) => path.relative(ROOT, p).replace(/\\/g, '/');
const IMPORT_RE = /(?:import\s+(?:[\s\S]*?)\s+from\s*|import\s*\(\s*|require\s*\(\s*|export\s+[\s\S]*?\s+from\s*)['"]([^'"]+)['"]/g;

const importers = new Map();
for (const file of walk(SRC)) {
  const body = fs.readFileSync(file, 'utf8');
  let m;
  IMPORT_RE.lastIndex = 0;
  while ((m = IMPORT_RE.exec(body))) {
    const spec = m[1];
    if (!spec.startsWith('.')) continue;
    const base = path.resolve(path.dirname(file), spec);
    const target = [base, ...['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue'].map((x) => base + x),
      ...['index.ts', 'index.tsx', 'index.js'].map((x) => path.join(base, x))]
      .find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
    if (!target) continue;
    const t = rel(target);
    if (!importers.has(t)) importers.set(t, new Set());
    importers.get(t).add(rel(file));
  }
}

const CALC_NAME = /(Calc|Engine|Core|Rules|Tables|Original|Local|Oracle|Data|Source|Patterns|Stars|Gods|Plates|Pan|Interp|Conditions|Constants|Store|Types|Lunar|Jieqi)/i;
const KEEP_NAME = /(Bridge|Codec|storage|theme|Client|Hub|Capabilities|calcBridge)/i;
const CALC_DIRS = /^web\/src\/(platform|direction|xuanshi)\//;

const modules = {};
let edges = 0;
for (const [mod, set] of [...importers].sort()) {
  if (!mod.startsWith('web/src/')) continue;
  const stem = path.basename(mod).replace(/\.(ts|tsx|js|jsx|mjs|cjs)$/, '');
  if (KEEP_NAME.test(stem)) continue;
  const inCalcDir = CALC_DIRS.test(mod);
  const calcName = CALC_NAME.test(stem);
  if (!(inCalcDir && calcName) && !(!inCalcDir && /(Calc|Engine|Oracle)$/.test(stem))) continue;
  modules[mod] = [...set].sort();
  edges += set.size;
}

const out = {
  version: 1,
  note: '前端算法模块棘轮基线：实际 importer 必须为其子集（删可、增不可）。--prune 收缩，--update 登记新 importer，--add 声明新模块。',
  modules,
};
fs.writeFileSync(path.join(ROOT, 'scripts/audit/frontend-calc-baseline.json'), JSON.stringify(out, null, 2) + '\n');

const sizes = Object.keys(modules).map((m) => [m, fs.statSync(path.join(ROOT, m)).size / 1024]).sort((a, b) => b[1] - a[1]);
console.log(`基线已写入 scripts/audit/frontend-calc-baseline.json：${Object.keys(modules).length} 个算法模块 / ${edges} 条引用边`);
console.log(`模块总体积 ${(sizes.reduce((a, x) => a + x[1], 0) / 1024).toFixed(2)} MB`);
console.log('\n体积最大的 20 个（删除优先级最高）:');
for (const [m, kb] of sizes.slice(0, 20)) console.log(`  ${m.padEnd(66)} ${kb.toFixed(1).padStart(8)} KB`);
