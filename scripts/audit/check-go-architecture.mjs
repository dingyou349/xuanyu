#!/usr/bin/env node
/**
 * check-go-architecture.mjs — backend/cloud-go 架构守卫：
 * 1. 单文件行数硬上限 <= 450 行（覆盖所有非生成、非 vendor 的 .go 文件）。
 * 2. 禁止在 *_test.go 中硬编码生产库名 horosa（遵循隔离测试库 xuanyu_dev 约束）。
 * 3. 可选校验 gofmt 格式一致性（默认跳过以保持纯 Node 零外部耗时，--gofmt 开启）。
 *
 * 用法：
 *   node scripts/audit/check-go-architecture.mjs
 *   node scripts/audit/check-go-architecture.mjs --max-lines=450 --gofmt
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..", "..");
const GO_ROOT = path.join(ROOT, "backend", "cloud-go");
const IGNORED_DIRS = new Set(["vendor", "dist", ".git", "node_modules"]);
const GENERATED_HEADER_RE = /^\/\/ Code generated .* DO NOT EDIT\./m;
const PROD_DB_LITERAL_RE = /postgresql:\/\/[^\s"'`]+\/horosa(?:\b|[?"'`])/i;

function parseArgs(argv) {
  const opts = { maxLines: 450, gofmt: false };
  for (const arg of argv) {
    if (arg === "--gofmt") opts.gofmt = true;
    else if (arg.startsWith("--max-lines=")) {
      const n = Number.parseInt(arg.slice("--max-lines=".length), 10);
      if (Number.isFinite(n) && n > 0) opts.maxLines = n;
    }
  }
  return opts;
}

function collectGoFiles(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!IGNORED_DIRS.has(entry.name)) {
        collectGoFiles(path.join(dir, entry.name), out);
      }
    } else if (entry.isFile() && entry.name.endsWith(".go")) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

function countLines(text) {
  if (!text) return 0;
  const normalized = text.replace(/\r\n/g, "\n");
  return normalized.endsWith("\n")
    ? normalized.split("\n").length - 1
    : normalized.split("\n").length;
}

const opts = parseArgs(process.argv.slice(2));
const files = collectGoFiles(GO_ROOT).sort();
const violations = [];
let checked = 0;

for (const absPath of files) {
  const relPath = path.relative(ROOT, absPath).replace(/\\/g, "/");
  const content = fs.readFileSync(absPath, "utf8");
  if (GENERATED_HEADER_RE.test(content.slice(0, 512))) continue;
  checked += 1;

  const lines = countLines(content);
  if (lines > opts.maxLines) {
    violations.push(`${relPath}: ${lines} 行超出 Go 单文件硬上限 ${opts.maxLines} 行 — 请按领域内聚拆分。`);
  }

  if (relPath.endsWith("_test.go") && PROD_DB_LITERAL_RE.test(content)) {
    violations.push(`${relPath}: [isolated-test-db] 测试文件禁止硬编码生产库 horosa，仅允许隔离测试库 xuanyu_dev。`);
  }
}

if (opts.gofmt && checked > 0) {
  const res = spawnSync("gofmt", ["-l", "."], {
    cwd: GO_ROOT,
    encoding: "utf8",
    windowsHide: true,
  });
  if (res.status === 0) {
    const unformatted = (res.stdout || "")
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    for (const file of unformatted) {
      violations.push(`backend/cloud-go/${file.replace(/\\/g, "/")}: [gofmt] 未通过 gofmt 格式化检查。`);
    }
  }
}

if (violations.length > 0) {
  console.error(`Go 架构守卫：检查 ${checked} 份 Go 文件，违规 ${violations.length} 项。`);
  for (const item of violations) {
    console.error(`  - ${item}`);
  }
  process.exit(1);
}

console.log(`OK go-arch: 检查 ${checked} 份 Go 文件（上限 <= ${opts.maxLines} 行），违规 0 项。`);
