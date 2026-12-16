#!/usr/bin/env node
// check-public-assets.mjs — 前端静态资产与仓库卫生防回流门禁。
//
// 检查项：
//   1. web/public/astrodata/ 下不得出现嵌套重复静态子目录或根图标污染；
//   2. web/public/ 下不得存在已禁用的古董二进制杂项（*.swf）或字节完全重复的字体副本；
//   3. Git 索引中不得重新跟踪被 .gitignore 禁止的 artifacts/、.artifacts/、.scratch/、.superpowers/ 路径。
//
// 退出码：0 = 通过；1 = 存在违规项。
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const PUBLIC_DIR = path.join(ROOT, 'web', 'public');
const ASTRODATA_DIR = path.join(PUBLIC_DIR, 'astrodata');

const errors = [];

// 1. Guard web/public/astrodata/ against accidental nested copies of web/public/*
const FORBIDDEN_ASTRODATA_ENTRIES = [
  'data',
  'planetarium',
  'tarot-art',
  'fengshui',
  'fonts',
  'vendor/babylon',
  'apple-touch-icon.png',
  'favicon-32.png',
  'favicon.ico',
  'icon-192.png',
  'icon-512.png',
  'icon.svg',
  'manifest.webmanifest',
];
for (const rel of FORBIDDEN_ASTRODATA_ENTRIES) {
  if (fs.existsSync(path.join(ASTRODATA_DIR, rel))) {
    errors.push(`astrodata-pollution: web/public/astrodata/${rel} 不得嵌套复制公共资源目录`);
  }
}

// 2. Guard web/public/ against obsolete Flash artifacts (*.swf) and byte-duplicate fonts
function walkFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    if (entry.isDirectory()) walkFiles(abs, out);
    else if (entry.isFile()) out.push(abs);
  }
  return out;
}

for (const abs of walkFiles(PUBLIC_DIR)) {
  if (abs.toLowerCase().endsWith('.swf')) {
    errors.push(`obsolete-asset: ${path.relative(ROOT, abs).replace(/\\/g, '/')} 为已废弃 Flash 资源`);
  }
}

const fontHashes = new Map();
for (const abs of walkFiles(path.join(PUBLIC_DIR, 'fonts'))) {
  if (!/\.(woff2|woff|ttf|otf)$/i.test(abs)) continue;
  const sha = crypto.createHash('sha256').update(fs.readFileSync(abs)).digest('hex');
  const rel = path.relative(ROOT, abs).replace(/\\/g, '/');
  if (fontHashes.has(sha)) {
    errors.push(`duplicate-font: ${rel} 与 ${fontHashes.get(sha)} 字节完全相同，请共享 @font-face 源`);
  } else {
    fontHashes.set(sha, rel);
  }
}

// 3. Guard Git index against tracked files in forbidden artifact/scratch directories
const FORBIDDEN_TRACKED_PREFIXES = ['artifacts/', '.artifacts/', '.scratch/', '.superpowers/'];
const trackedForbidden = execFileSync('git', ['ls-files', '--', ...FORBIDDEN_TRACKED_PREFIXES], {
  cwd: ROOT,
  encoding: 'utf8',
})
  .split(/\r?\n/)
  .map((s) => s.trim())
  .filter(Boolean);

for (const rel of trackedForbidden) {
  errors.push(`tracked-ignored-path: ${rel} 不得进入 Git 索引`);
}

if (errors.length > 0) {
  console.error(`FAIL public-assets: ${errors.length} issue(s)`);
  for (const err of errors) console.error('  - ' + err);
  process.exit(1);
}

console.log('OK public-assets: 0 issues (astrodata clean, no .swf/duplicate fonts, 0 tracked artifacts/scratch)');
