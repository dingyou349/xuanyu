#!/usr/bin/env node
/**
 * Horosa JS/TS dead-code & unused-file gate wrapper around Knip.
 *
 * Usage:
 *   node scripts/audit/check-unused.mjs                 # full workspace check (CI / verify-all)
 *   node scripts/audit/check-unused.mjs --production    # production-reachability check
 *   node scripts/audit/check-unused.mjs --workspace web # single workspace
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');

function resolveKnipBin() {
  const pkgPath = path.join(ROOT, 'node_modules', 'knip', 'package.json');
  if (!fs.existsSync(pkgPath)) {
    console.error('FAIL unused-code: knip is not installed in root node_modules (run `pnpm install`).');
    process.exit(1);
  }
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const rel = typeof pkg.bin === 'string' ? pkg.bin : pkg.bin?.knip;
  if (!rel) {
    console.error('FAIL unused-code: unable to locate knip binary in node_modules/knip/package.json.');
    process.exit(1);
  }
  return path.join(ROOT, 'node_modules', 'knip', rel);
}

const args = process.argv.slice(2);
const knipBin = resolveKnipBin();
const isJson = args.includes('--reporter') && args[args.indexOf('--reporter') + 1] === 'json';
const isProd = args.includes('--production');

const res = spawnSync(process.execPath, [knipBin, '--config', 'knip.jsonc', ...args], {
  cwd: ROOT,
  encoding: 'utf8',
  windowsHide: true,
  maxBuffer: 64 * 1024 * 1024,
});

if (res.stdout) process.stdout.write(res.stdout);
if (res.stderr) process.stderr.write(res.stderr);

if (res.error) {
  console.error(`FAIL unused-code: ${res.error.message}`);
  process.exit(1);
}

if (res.status === 0) {
  if (!isJson) {
    const mode = isProd ? 'production' : 'workspace';
    console.log(`OK unused-code (${mode}): 0 issues`);
  }
  process.exit(0);
}

if (!isJson) {
  console.error(`FAIL unused-code: knip exited with code ${res.status}`);
}
process.exit(res.status ?? 1);
