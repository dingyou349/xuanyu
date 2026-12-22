#!/usr/bin/env node
/**
 * Local helper for exporting and optionally publishing the Open-Source Community
 * Edition to the `github` remote (`dingyou349/xuanyu`).
 *
 * Defaults to `--dry-run`: exports cleanly into `.artifacts/oss-preview/` and runs
 * leak + structure audits without touching any Git remote. Pass `--push` only when
 * you explicitly intend to push to GitHub.
 *
 * Usage:
 *   node scripts/oss/publish-github-oss.mjs [--rev HEAD] [--out .artifacts/oss-preview]
 *   node scripts/oss/publish-github-oss.mjs --push --version 0.6.0 [--tag]
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function parseArgs(argv) {
  const opts = {
    rev: "HEAD",
    outDir: path.join(ROOT, ".artifacts/oss-preview"),
    push: false,
    tag: false,
    version: "",
    remote: "https://github.com/dingyou349/xuanyu.git",
    branch: "main",
  };
  for (let i = 2; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--rev" && argv[i + 1]) opts.rev = argv[++i];
    else if (arg === "--out" && argv[i + 1]) opts.outDir = path.resolve(argv[++i]);
    else if (arg === "--version" && argv[i + 1]) opts.version = argv[++i];
    else if (arg === "--remote" && argv[i + 1]) opts.remote = argv[++i];
    else if (arg === "--branch" && argv[i + 1]) opts.branch = argv[++i];
    else if (arg === "--push") opts.push = true;
    else if (arg === "--tag") opts.tag = true;
  }
  return opts;
}

function run(cmd, args, cwd = ROOT) {
  return execFileSync(cmd, args, { cwd, stdio: "inherit" });
}

function main() {
  const opts = parseArgs(process.argv);
  const exporter = path.join(ROOT, "scripts/oss/export-community.mjs");

  console.log(`[OSS Publish] Exporting ${opts.rev} -> ${opts.outDir}`);
  run(process.execPath, [exporter, "--out", opts.outDir, "--rev", opts.rev], ROOT);

  const summary = {
    exportedTo: opts.outDir,
    sourceRev: opts.rev,
    hasCosmeticsUnlocked: fs.existsSync(path.join(opts.outDir, "shared/cosmetics/cosmetic-catalog.mjs")),
    hasAndroidShell: fs.existsSync(path.join(opts.outDir, "apps/android/app/build.gradle.kts")),
    hasAndroidPaymentsStripped: !fs.existsSync(
      path.join(opts.outDir, "apps/android/app/src/main/java/app/xuanyu/client/NativePayments.kt"),
    ),
    hasOssUpdatePreparer: fs.existsSync(path.join(opts.outDir, "scripts/release/prepare-oss-update.py")),
    hasOfflineAssetFetcher: fs.existsSync(path.join(opts.outDir, "scripts/oss/fetch-offline-assets.mjs")),
    hasReleaseWorkflow: fs.existsSync(path.join(opts.outDir, ".github/workflows/release-oss.yml")),
    hasMcpServer: fs.existsSync(path.join(opts.outDir, "rust/xuanyu-mcp/Cargo.toml")),
  };
  console.log("[OSS Publish] Export audit summary:");
  console.log(JSON.stringify(summary, null, 2));

  for (const [key, val] of Object.entries(summary)) {
    if (key.startsWith("has") && val !== true) {
      throw new Error(`Export verification failed: ${key} is false`);
    }
  }

  if (!opts.push) {
    console.log("[OSS Publish] Dry-run complete. Inspect the exported directory before running with --push.");
    return;
  }
  if (!opts.version) {
    throw new Error("--version <semver> is required when using --push");
  }

  const gitDir = path.join(opts.outDir, ".git");
  if (!fs.existsSync(gitDir)) {
    run("git", ["init", "-b", opts.branch], opts.outDir);
    run("git", ["remote", "add", "origin", opts.remote], opts.outDir);
    try {
      run("git", ["fetch", "origin", opts.branch, "--depth=1"], opts.outDir);
      run("git", ["reset", "--soft", `origin/${opts.branch}`], opts.outDir);
    } catch {
      console.warn("[OSS Publish] Remote branch not fetched; creating initial commit.");
    }
  }

  run("git", ["add", "-A"], opts.outDir);
  run(
    "git",
    ["commit", "-m", `Release Xuanyu ${opts.version} Open-Source Offline Edition`],
    opts.outDir,
  );
  run("git", ["push", "origin", `HEAD:${opts.branch}`], opts.outDir);

  if (opts.tag) {
    const tagName = `v${opts.version.replace(/^v/, "")}`;
    run("git", ["tag", "-f", tagName], opts.outDir);
    run("git", ["push", "origin", tagName], opts.outDir);
  }
}

main();
