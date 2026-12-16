#!/usr/bin/env node
/**
 * Horosa CSS Deep Deduplication & Bundle Progress Reporter.
 * Outputs source CSS line totals, TSX `unstyled` count, subsystem budgets,
 * `styles/entry.ts` eager import count, and compiled `web/dist/assets/*.css` payload sizes.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

function walk(dir, exts, out = []) {
  const full = path.join(root, dir);
  if (!fs.existsSync(full)) return out;
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') continue;
    const rel = `${dir}/${entry.name}`;
    if (entry.isDirectory()) walk(rel, exts, out);
    else if (exts.some(ext => entry.name.endsWith(ext))) out.push(rel);
  }
  return out;
}

function countLines(rel) {
  return fs.readFileSync(path.join(root, rel), 'utf8').split(/\r?\n/).length;
}

const cssFiles = walk('web/src', ['.css']);
const totalLines = cssFiles.reduce((sum, f) => sum + countLines(f), 0);

const aiCssFiles = cssFiles.filter(f => f.startsWith('web/src/ai/') || f.startsWith('web/src/styles/modules/ai/'));
const aiLines = aiCssFiles.reduce((sum, f) => sum + countLines(f), 0);

const legacyCompCss = cssFiles.filter(f => f.startsWith('web/src/styles/components/'));
const legacyCompLines = legacyCompCss.reduce((sum, f) => sum + countLines(f), 0);

const v2Css = cssFiles.filter(f => f.startsWith('web/src/styles/v2/'));
const v2Lines = v2Css.reduce((sum, f) => sum + countLines(f), 0);

const moduleCss = cssFiles.filter(f => f.startsWith('web/src/styles/modules/'));
const moduleLines = moduleCss.reduce((sum, f) => sum + countLines(f), 0);

const entrySource = fs.readFileSync(path.join(root, 'web/src/styles/entry.ts'), 'utf8');
const entryCssImports = [...entrySource.matchAll(/^\s*import\s+['"][^'"]+\.css['"]/gm)].length;

let unstyledCount = 0;
const tsxFiles = walk('web/src', ['.tsx', '.jsx']);
for (const f of tsxFiles) {
  const src = fs.readFileSync(path.join(root, f), 'utf8');
  const matches = src.match(/\bunstyled(?:\s*=\s*\{true\}|\b(?!\s*=\s*\{false\}|\s*[:?]))/g);
  if (matches) unstyledCount += matches.length;
}

const baselinePath = path.join(root, 'scripts/audit/ui-sharing-baseline.json');
let baselineUnstyled = 0;
if (fs.existsSync(baselinePath)) {
  const baseline = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  for (const [key, count] of Object.entries(baseline.counts || {})) {
    if (key.includes('|unstyled|')) baselineUnstyled += count;
  }
}

let builtCount = 0;
let builtTotalKb = 0;
let builtLargestKb = 0;
let builtLargestName = 'n/a';
const distAssets = path.join(root, 'web/dist/assets');
if (fs.existsSync(distAssets)) {
  const builtCss = fs.readdirSync(distAssets).filter(f => f.endsWith('.css'));
  builtCount = builtCss.length;
  for (const name of builtCss) {
    const kb = fs.statSync(path.join(distAssets, name)).size / 1024;
    builtTotalKb += kb;
    if (kb > builtLargestKb) {
      builtLargestKb = kb;
      builtLargestName = name;
    }
  }
}

console.log('=== Horosa CSS Deduplication & Bundle Report ===');
console.log(`web/src CSS total       : ${totalLines.toLocaleString()} lines (${cssFiles.length} files)`);
console.log(`  - styles/v2/*         : ${v2Lines.toLocaleString()} lines (${v2Css.length} files)`);
console.log(`  - styles/components/* : ${legacyCompLines.toLocaleString()} lines (${legacyCompCss.length} files)`);
console.log(`  - styles/modules/*    : ${moduleLines.toLocaleString()} lines (${moduleCss.length} files)`);
console.log(`  - AI cluster          : ${aiLines.toLocaleString()} lines (${aiCssFiles.length} files)`);
console.log(`entry.ts CSS imports    : ${entryCssImports}`);
console.log(`TSX unstyled (AST base) : ${baselineUnstyled} (regex scan: ${unstyledCount})`);
if (builtCount > 0) {
  console.log(`dist/assets/*.css       : ${builtCount} chunks, total ${builtTotalKb.toFixed(1)} KB, largest ${builtLargestKb.toFixed(1)} KB (${builtLargestName})`);
} else {
  console.log('dist/assets/*.css       : not built yet');
}
