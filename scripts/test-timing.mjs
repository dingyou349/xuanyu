#!/usr/bin/env node
/** Repeat an explicit Vitest selection and report wall time and slow cases. */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism, platform, release } from "node:os";
import { join, relative, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { fileURLToPath, pathToFileURL } from "node:url";
import { createRunFiles } from './test-maintenance/progress.mjs';

const repo = resolve(fileURLToPath(new URL("..", import.meta.url)));
const web = join(repo, "web");
const usage = "用法：node scripts/test-timing.mjs [--repeat 1..10] [--workers N] [--top N] -- tests/文件或筛选词 [Vitest 参数]";

export function parseTimingArgs(args) {
  const separator = args.indexOf("--");
  if (separator < 0) throw new Error(usage);
  const options = { repeat: 1, workers: undefined, top: 10 };
  for (let i = 0; i < separator; i++) {
    const option = args[i];
    const key = { "--repeat": "repeat", "--workers": "workers", "--top": "top" }[option];
    if (!key || i + 1 >= separator || !/^\d+$/.test(args[i + 1])) throw new Error(usage);
    const value = Number(args[++i]);
    if (!Number.isSafeInteger(value) || value < 1 || (key === "repeat" && value > 10) || (key === "top" && value > 100)) throw new Error(usage);
    options[key] = value;
  }
  const vitestArgs = args.slice(separator + 1);
  if (!vitestArgs.length || vitestArgs[0].startsWith("-") || vitestArgs.some((arg) =>
    /^(?:-w|-u|--no-run)$/.test(arg) || /^--(?:reporter|outputFile|maxWorkers|max-workers|watch|ui|mergeReports|standalone|retry|passWithNoTests|dangerouslyIgnoreUnhandledErrors|allowOnly|update)(?:=|$)/i.test(arg))) throw new Error(usage);
  return { ...options, vitestArgs };
}

export function summarizeReport(report) {
  if (!report || typeof report.success !== "boolean" || !Array.isArray(report.testResults) ||
      ![report.numTotalTests, report.numPassedTests, report.numFailedTests, report.numPendingTests].every(Number.isFinite)) {
    throw new Error("Vitest JSON 报告缺失或格式无效");
  }
  const files = [];
  const cases = [];
  for (const suite of report.testResults) {
    if (typeof suite.name !== "string" || !Array.isArray(suite.assertionResults)) throw new Error("Vitest 测试文件报告无效");
    if (Number.isFinite(suite.startTime) && Number.isFinite(suite.endTime) && suite.endTime >= suite.startTime) {
      files.push({ name: suite.name, durationMs: suite.endTime - suite.startTime, status: suite.status });
    }
    for (const item of suite.assertionResults) {
      if (typeof item.fullName === "string" && Number.isFinite(item.duration) && item.duration >= 0) {
        cases.push({ file: suite.name, name: item.fullName, durationMs: item.duration, status: item.status });
      }
    }
  }
  files.sort((a, b) => b.durationMs - a.durationMs);
  cases.sort((a, b) => b.durationMs - a.durationMs);
  return { success: report.success, total: report.numTotalTests, passed: report.numPassedTests,
    failed: report.numFailedTests, pending: report.numPendingTests, files, cases };
}

function run() {
  if (process.argv.length === 3 && process.argv[2] === "--help") { console.log(usage); return 0; }
  let options;
  try { options = parseTimingArgs(process.argv.slice(2)); }
  catch (error) { console.error(error.message); return 2; }
  const vitest = join(web, "node_modules", "vitest", "vitest.mjs");
  if (!existsSync(vitest)) { console.error("未找到 web 的 Vitest，请先安装项目依赖。"); return 1; }
  const elapsed = [];
  let exitCode = 0;
  console.log(`平台 ${platform()} ${release()} · Node ${process.version} · 可用 CPU ${availableParallelism()} · workers ${options.workers ?? "Vitest 默认"}`);
  console.log(`重复 ${options.repeat} 次；各次的系统和模块缓存状态可能不同。`);
  for (let i = 0; i < options.repeat; i++) {
    const artifacts = createRunFiles(join(repo, '.artifacts/test-maintenance'));
    const reportFile = artifacts.report;
    const args = [vitest, "run", ...options.vitestArgs, ...(options.workers ? [`--maxWorkers=${options.workers}`] : []),
      "--reporter=default", "--reporter=json", `--reporter=${join(repo, 'scripts/test-maintenance/progress-reporter.mjs')}`,
      `--outputFile.json=${reportFile}`, '--update=none', '--no-allowOnly'];
    console.log(`\n▸ 第 ${i + 1}/${options.repeat} 次`);
    const start = performance.now();
    const result = spawnSync(process.execPath, args, { cwd: web, stdio: "inherit", windowsHide: true,
      env: { ...process.env, HOROSA_TEST_PROGRESS_FILE: artifacts.progress } });
    const wall = performance.now() - start;
    elapsed.push(wall);
    if (result.error) console.error(`Vitest 启动失败：${result.error.message}`);
    if (result.status !== 0) exitCode = result.status || 1;
    try {
      const summary = summarizeReport(JSON.parse(readFileSync(reportFile, "utf8")));
      writeFileSync(join(artifacts.directory, 'timing.json'), JSON.stringify({ wallMs: wall, workers: options.workers,
        command: [process.execPath, ...args], exitCode: result.status, ...summary }, null, 2) + '\n', { flag: 'wx' });
      if (!summary.success || !summary.total) exitCode ||= 1;
      console.log(`\n耗时 ${wall.toFixed(0)} ms；通过 ${summary.passed}，失败 ${summary.failed}，跳过 ${summary.pending}，共 ${summary.total}。`);
      console.log(`最慢文件（报告区间；并行时不能相加）：`);
      for (const file of summary.files.slice(0, options.top)) console.log(`  ${file.durationMs.toFixed(0).padStart(7)} ms  ${relative(web, file.name)} [${file.status}]`);
      console.log(`最慢用例：`);
      for (const item of summary.cases.slice(0, options.top)) console.log(`  ${item.durationMs.toFixed(0).padStart(7)} ms  ${relative(web, item.file)} · ${item.name} [${item.status}]`);
    } catch (error) { console.error(`无法读取完整计时报告：${error.message}`); exitCode ||= 1; }
  }
  const sorted = [...elapsed].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  console.log(`\n墙钟时间：${elapsed.map((ms) => `${ms.toFixed(0)} ms`).join(" / ")}；中位数 ${median.toFixed(0)} ms。`);
  console.log("Vitest 上方的 Duration 分项用于观察 transform、setup、collect、tests、environment 等成本。");
  return exitCode;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) process.exitCode = run();
