#!/usr/bin/env node
/**
 * oxfmt-changed.mjs — 渐进式 Oxfmt 门禁与格式化脚本。
 *
 * 仅作用于传入路径或当前工作区/暂存区新增与改动的前端源码（web/src、web/tests、site/src、site/scripts、shared），
 * 严格遵循 .oxfmtignore 与 .oxfmtrc.json，绝不触碰 SHA-256 原版锁定目录、.data/ 或外部生成物。
 *
 * 用法：
 *   node scripts/oxfmt-changed.mjs --check [paths...]
 *   node scripts/oxfmt-changed.mjs --write [paths...]
 *   node scripts/oxfmt-changed.mjs --check --staged
 */
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const argv = process.argv.slice(2);

let mode = "--check";
let stagedOnly = false;
const explicitTargets = [];

for (const arg of argv) {
  if (arg === "--write" || arg === "--check" || arg === "--list-different") {
    mode = arg;
  } else if (arg === "--staged") {
    stagedOnly = true;
  } else if (!arg.startsWith("-")) {
    explicitTargets.push(arg);
  }
}

const ALLOWED_PREFIX_RE = /^(?:web\/(?:src|tests)|site\/(?:src|scripts)|shared)\//;
const ALLOWED_EXT_RE = /\.(?:ts|tsx|mts|mjs|js|jsx)$/;

function gitLines(args) {
  const res = spawnSync("git", args, { cwd: root, encoding: "utf8", windowsHide: true });
  if (res.status !== 0) return [];
  return (res.stdout || "")
    .split(/\r?\n/)
    .map((line) => line.trim().replace(/\\/g, "/"))
    .filter(Boolean);
}

function collectCandidateFiles() {
  if (explicitTargets.length > 0) {
    return explicitTargets
      .map((p) => path.relative(root, path.resolve(root, p)).replace(/\\/g, "/"))
      .filter((rel) => fs.existsSync(path.join(root, rel)));
  }

  const set = new Set();
  if (stagedOnly) {
    for (const file of gitLines(["diff", "--cached", "--name-only", "--diff-filter=ACMR"])) {
      set.add(file);
    }
  } else {
    for (const file of gitLines(["diff", "--name-only", "--diff-filter=ACMR", "HEAD"])) {
      set.add(file);
    }
    for (const file of gitLines([
      "ls-files",
      "--others",
      "--exclude-standard",
      "--",
      "web/src",
      "web/tests",
      "site/src",
      "site/scripts",
      "shared",
    ])) {
      set.add(file);
    }
  }

  return [...set]
    .filter((rel) => ALLOWED_PREFIX_RE.test(rel) && ALLOWED_EXT_RE.test(rel))
    .filter((rel) => fs.existsSync(path.join(root, rel)))
    .sort((a, b) => a.localeCompare(b));
}

const targets = collectCandidateFiles();
if (targets.length === 0) {
  console.log("oxfmt-changed: 没有需要校验或格式化的前端改动文件。");
  process.exit(0);
}

const oxfmtBin = path.join(root, "node_modules", ".bin", process.platform === "win32" ? "oxfmt.cmd" : "oxfmt");
const res = spawnSync(
  oxfmtBin,
  [
    mode,
    "-c",
    ".oxfmtrc.json",
    "--ignore-path=.oxfmtignore",
    "--no-error-on-unmatched-pattern",
    ...targets,
  ],
  {
    cwd: root,
    stdio: "inherit",
    shell: process.platform === "win32",
    windowsHide: true,
  },
);

process.exit(res.status ?? 1);
