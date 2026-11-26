#!/usr/bin/env node
/**
 * 前端计算守卫（单向下行的棘轮）。
 *
 * 目标态：TS 只做渲染与调度，技法计算全部经 `platform/calcBridge` 落到 Rust。
 * 做法：
 *   1) baseline（scripts/audit/frontend-calc-baseline.json）记录「哪些前端算法模块目前仍被谁 import」；
 *   2) 每次检查：实际 importer 集合必须是 baseline 的子集（删除可以，新增导入即失败）；
 *   3) 某模块文件被整体删除后其条目自然失效，可 `--prune` 清理；
 *   4) `--update` 用于团队按域合并时显式登记新发现的算法模块（需在 PR 说明理由）。
 *
 * 用法:
 *   node scripts/audit/check-no-frontend-calc.mjs            # 检查（CI/提交前）
 *   node scripts/audit/check-no-frontend-calc.mjs --update   # 登记新模块/新 importer（棘轮上抬，慎用）
 *   node scripts/audit/check-no-frontend-calc.mjs --prune    # 清掉已不存在的模块与 importer
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : '.');
const BASELINE = path.join(ROOT, 'scripts/audit/frontend-calc-baseline.json');
const SRC = path.join(ROOT, 'web/src');
const EXTS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs']);
const flags = new Set(process.argv.slice(2).filter((a) => a.startsWith('--')));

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

const files = walk(SRC);
const importers = new Map(); // moduleRel -> Set(importerRel)

for (const file of files) {
  const body = fs.readFileSync(file, 'utf8');
  let m;
  IMPORT_RE.lastIndex = 0;
  while ((m = IMPORT_RE.exec(body))) {
    const spec = m[1];
    if (!spec.startsWith('.')) continue;
    const base = path.resolve(path.dirname(file), spec);
    const candidates = [base, ...['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.vue'].map((x) => base + x),
      ...['index.ts', 'index.tsx', 'index.js'].map((x) => path.join(base, x))];
    const target = candidates.find((c) => fs.existsSync(c) && fs.statSync(c).isFile());
    if (!target) continue;
    const t = rel(target);
    if (!importers.has(t)) importers.set(t, new Set());
    importers.get(t).add(rel(file));
  }
}

const baseline = fs.existsSync(BASELINE)
  ? JSON.parse(fs.readFileSync(BASELINE, 'utf8'))
  : { version: 1, note: '', modules: {} };

const mode = flags.has('--update') ? 'update' : flags.has('--prune') ? 'prune' : 'check';

if (mode === 'update') {
  for (const [mod, set] of importers) {
    if (!baseline.modules[mod]) continue; // 只登记已声明模块的新 importer
    baseline.modules[mod] = [...new Set([...(baseline.modules[mod] || []), ...set])].sort();
  }
  fs.writeFileSync(BASELINE, JSON.stringify(baseline, null, 2) + '\n');
  console.log(`baseline 已更新: ${Object.keys(baseline.modules).length} 个模块`);
  process.exit(0);
}

if (mode === 'prune') {
  let removed = 0;
  for (const [mod, arr] of Object.entries(baseline.modules)) {
    if (!fs.existsSync(path.join(ROOT, mod))) { delete baseline.modules[mod]; removed++; continue; }
    const actual = importers.get(mod) || new Set();
    const keep = arr.filter((i) => actual.has(i));
    if (keep.length !== arr.length) { baseline.modules[mod] = keep; removed += arr.length - keep.length; }
    if (!baseline.modules[mod].length) { delete baseline.modules[mod]; }
  }
  fs.writeFileSync(BASELINE, JSON.stringify(baseline, null, 2) + '\n');
  console.log(`prune 完成: 清理 ${removed} 条失效记录, 剩余 ${Object.keys(baseline.modules).length} 个模块`);
  process.exit(0);
}

const violations = [];
for (const [mod, allowed] of Object.entries(baseline.modules)) {
  const actual = importers.get(mod) || new Set();
  for (const imp of actual) if (!allowed.includes(imp)) violations.push({ module: mod, importer: imp });
}

const declared = Object.keys(baseline.modules).length;
const alive = Object.entries(baseline.modules).filter(([m]) => fs.existsSync(path.join(ROOT, m))).length;
const remainingEdges = Object.entries(baseline.modules).reduce((a, [mod, arr]) => a + (arr || []).filter((i) => (importers.get(mod) || new Set()).has(i)).length, 0);

fs.mkdirSync(path.join(ROOT, '.artifacts'), { recursive: true });
fs.writeFileSync(path.join(ROOT, '.artifacts/frontend-calc-guard.json'), JSON.stringify({
  generatedAt: new Date().toISOString(), mode, violations,
  declaredModules: declared, existingModules: alive, remainingEdges,
}, null, 2));

if (violations.length) {
  console.error(`✗ 前端计算守卫失败：${violations.length} 处新增/越界导入（应为 0）`);
  for (const v of violations) console.error(`  ${v.importer}  ->  ${v.module}`);
  console.error('\n修法：改为 import { calculateChart } from "platform/calcBridge" 并删除前端算法。');
  process.exit(1);
}

console.log(`✓ 前端计算守卫通过：已声明算法模块 ${declared}（现存 ${alive}），残留引用边 ${remainingEdges}，新增越界 0`);
console.log(`  基线: ${rel(BASELINE)}；报告: .artifacts/frontend-calc-guard.json`);
console.log('  进度提示：残留边只减不增；每删完一个域请 `--prune` 收缩基线。');
