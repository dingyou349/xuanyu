#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRunFiles } from './test-maintenance/progress.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const web = join(root, 'web');
const usage = `用法：
  pnpm test:health -- --full [--workers N] [--save 新文件路径]
  pnpm test:health -- [--workers N] [--save 新文件路径] -- tests/example.test.ts
  pnpm test:health -- --report Vitest报告.json [--exit-code N] [--save 新文件路径]
指定测试参数只接受文件过滤条件，不接受额外的 Vitest 选项。`;

function parseArgs(args) {
  let mode, report, save, workers, externalExitCode;
  const filters = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') {
      filters.push(...args.slice(i + 1));
      break;
    }
    if (arg === '--full' && !mode) { mode = 'full'; continue; }
    if (arg === '--report' && !mode && args[i + 1] && !args[i + 1].startsWith('-')) {
      mode = 'report'; report = args[++i]; continue;
    }
    if (arg === '--save' && !save && args[i + 1] && !args[i + 1].startsWith('-')) { save = args[++i]; continue; }
    if (arg === '--exit-code' && externalExitCode === undefined && /^(?:0|[1-9]\d*)$/.test(args[i + 1] ?? '') && Number(args[i + 1]) <= 255) {
      externalExitCode = Number(args[++i]); continue;
    }
    if (arg === '--workers' && !workers && /^[1-9]\d*$/.test(args[i + 1] ?? '') && Number(args[i + 1]) <= 64) {
      workers = Number(args[++i]); continue;
    }
    throw new Error('参数无效或重复。');
  }
  if ((!mode && filters.length === 0) || (mode && filters.length) || filters.some((x) => !x || x.startsWith('-')) ||
      (mode === 'report' && workers) || (mode !== 'report' && externalExitCode !== undefined)) {
    throw new Error('请选择全套、指定测试或外部报告中的一种范围。');
  }
  return { mode: mode ?? 'selected', report, save, workers, filters, externalExitCode };
}

export function validateReport(data) {
  const countKeys = ['numTotalTests', 'numPassedTests', 'numFailedTests', 'numPendingTests'];
  if (!data || typeof data !== 'object' || typeof data.success !== 'boolean' || !Array.isArray(data.testResults) ||
      countKeys.some((key) => !Number.isSafeInteger(data[key]) || data[key] < 0) ||
      (data.numTodoTests !== undefined && (!Number.isSafeInteger(data.numTodoTests) || data.numTodoTests < 0))) {
    throw new Error('报告字段不完整或无效。');
  }
  for (const suite of data.testResults) {
    if (!suite || typeof suite.name !== 'string' || typeof suite.status !== 'string' || !Array.isArray(suite.assertionResults) ||
        (suite.message !== undefined && typeof suite.message !== 'string') ||
        suite.assertionResults.some((item) => !item || typeof item.status !== 'string' || typeof item.fullName !== 'string' ||
          (item.failureMessages !== undefined && (!Array.isArray(item.failureMessages) || item.failureMessages.some((message) => typeof message !== 'string'))))) {
      throw new Error('报告中的测试结果无效。');
    }
  }
  return data;
}

export function clue(message) {
  if (/\[vitest\].*\bNo\b.*\bexport\b.*\bmock\b/is.test(message)) return '测试替身不完整';
  if (/Failed to resolve import|Cannot find module|Failed to load (?:url|module)|ERR_MODULE_NOT_FOUND/i.test(message)) return '导入或依赖缺失';
  if (/TestingLibraryElementError|Unable to find (?:an?|multiple)|Found multiple elements|not (?:be )?visible|toBeVisible/i.test(message)) return '界面查找或状态';
  // Stack frames can contain runWithTimeout or tests/timeout.test.ts even
  // when the error is a fast assertion. Classify the actual error text.
  const problem = message.split(/\r?\n\s*(?:at|❯)\s/, 1)[0];
  if (/AssertionError|expected .+ to /is.test(problem)) return '断言不符';
  if (/\b(?:timed?\s*out|timeout|TimeoutError|ETIMEDOUT)\b/i.test(problem)) return '超时或异步等待';
  return '其他失败，需查看原始输出';
}

function displayPath(name) {
  const rel = relative(root, name);
  return isAbsolute(name) && !rel.startsWith('..') && !isAbsolute(rel) ? rel.replaceAll('\\', '/') : name.replaceAll('\\', '/');
}

function analyze(data, scope, processStatus, external) {
  const failures = [];
  const notRun = [];
  let caseCount = 0, passedCases = 0, failedCasesCount = 0;
  for (const suite of data.testResults) {
    caseCount += suite.assertionResults.length;
    passedCases += suite.assertionResults.filter((item) => item.status === 'passed').length;
    failedCasesCount += suite.assertionResults.filter((item) => item.status === 'failed').length;
    const failedCases = suite.assertionResults.filter((item) => item.status === 'failed');
    for (const item of suite.assertionResults) {
      if (['skipped', 'pending', 'todo'].includes(item.status)) {
        notRun.push({ file: displayPath(suite.name), test: item.fullName, status: item.status });
      }
    }
    for (const item of failedCases) {
      const message = (item.failureMessages ?? []).join('\n') || suite.message || '';
      failures.push({ file: displayPath(suite.name), test: item.fullName, clue: clue(message) });
    }
    if (suite.status === 'failed' && failedCases.length === 0) {
      failures.push({ file: displayPath(suite.name), test: '测试文件加载或执行失败', clue: clue(suite.message ?? '') });
    }
  }
  const counts = {
    total: data.numTotalTests, passed: data.numPassedTests, failed: data.numFailedTests,
    skipped: data.numPendingTests, todo: data.numTodoTests ?? 0,
  };
  const warnings = [];
  if (counts.passed + counts.failed === 0) warnings.push('没有可确认的测试用例（可能为空或全部跳过）。');
  if (!data.success && failures.length === 0) warnings.push('测试框架或未处理错误：请查看原始输出。');
  // Vitest versions may count a todo as pending too, so do not add those two values.
  if ([counts.passed, counts.failed, counts.skipped, counts.todo, counts.passed + counts.failed].some((n) => n > counts.total)) {
    warnings.push('报告中的用例计数不一致，请核对原始结果。');
  }
  if (caseCount !== counts.total || passedCases !== counts.passed || failedCasesCount !== counts.failed) {
    warnings.push('报告中的用例明细与计数不一致，请核对原始结果。');
  }
  if (notRun.some((item) => item.status === 'pending')) warnings.push('报告中存在未完成的测试用例。');
  if (external && processStatus === null) warnings.push('外部报告未提供 Vitest 退出码，无法确认测试进程是否成功。');
  if (processStatus !== null && processStatus !== 0) warnings.push(`Vitest 进程未成功结束（状态：${processStatus}）。`);
  const ok = data.success && counts.failed === 0 && failures.length === 0 && warnings.length === 0;
  return { scope, counts, failures, notRun, warnings, ok };
}

function provenance() {
  const head = spawnSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', windowsHide: true });
  const status = spawnSync('git', ['status', '--porcelain', '--untracked-files=normal'], { cwd: root, encoding: 'utf8', windowsHide: true });
  return { head: head.status === 0 ? head.stdout.trim() : null, dirty: status.status === 0 ? Boolean(status.stdout.trim()) : null };
}

function printSummary(summary) {
  const { counts, failures, notRun, warnings } = summary;
  console.log(`\n范围：${summary.scope}`);
  console.log(`通过 ${counts.passed} · 失败 ${counts.failed} · 跳过 ${counts.skipped} · 待办 ${counts.todo} · 总计 ${counts.total}`);
  if (failures.length) {
    console.log('\n失败分类（线索，不是结论）：');
    const groups = new Map();
    for (const failure of failures) groups.set(failure.clue, [...(groups.get(failure.clue) ?? []), failure]);
    for (const [label, items] of groups) {
      console.log(`  ${label}：${items.length}`);
      for (const item of items.slice(0, 20)) console.log(`    ${item.file} · ${item.test}`);
      if (items.length > 20) console.log(`    另有 ${items.length - 20} 项；可用 --save 保存完整摘要。`);
    }
  }
  if (notRun.length) {
    console.log('\n未执行或未完成的用例：');
    for (const item of notRun.slice(0, 20)) console.log(`  ${item.file} · ${item.test} (${item.status})`);
    if (notRun.length > 20) console.log(`  另有 ${notRun.length - 20} 项；可用 --save 保存完整摘要。`);
  }
  for (const warning of warnings) console.log(`注意：${warning}`);
  console.log(`结果：${summary.ok ? '通过' : '未通过，需检查原始输出和业务契约'}`);
}

function main() {
  let options;
  try { options = parseArgs(process.argv.slice(2)); }
  catch (error) { console.error(`${error.message}\n${usage}`); return 2; }

  const savePath = options.save ? resolve(process.cwd(), options.save) : null;
  if (savePath && existsSync(savePath)) { console.error('保存路径已存在，不能覆盖。'); return 1; }
  let data, processStatus = options.externalExitCode ?? null;
  try {
    let source = options.report && resolve(process.cwd(), options.report);
    if (options.mode !== 'report') {
      const artifacts = createRunFiles(join(root, '.artifacts/test-maintenance'));
      source = artifacts.report;
      const args = [join(web, 'node_modules', 'vitest', 'vitest.mjs'), 'run', '--reporter=dot', '--reporter=json',
        `--reporter=${join(root, 'scripts/test-maintenance/progress-reporter.mjs')}`,
        `--outputFile.json=${source}`, '--update=none', '--no-allowOnly'];
      if (options.workers) args.push(`--maxWorkers=${options.workers}`);
      args.push(...options.filters);
      const result = spawnSync(process.execPath, args, {
        cwd: web, env: { ...process.env, XUANYU_RUN_LISTENING_TESTS: '0', XUANYU_TEST_PROGRESS_FILE: artifacts.progress }, stdio: 'inherit', windowsHide: true,
      });
      processStatus = result.status ?? (result.signal ? `signal ${result.signal}` : '启动失败');
      if (result.error) console.error(`启动 Vitest 失败：${result.error.message}`);
    }
    try { data = validateReport(JSON.parse(readFileSync(source, 'utf8'))); }
    catch (error) { throw new Error(`读取报告失败或报告无效：${error.message}`); }
    const scope = options.mode === 'full' ? '默认前端全套（不含监听端口浏览器测试）'
      : options.mode === 'selected' ? `指定测试：${options.filters.join('、')}` : '外部报告（范围由生成命令决定）';
    const summary = analyze(data, scope, processStatus, options.mode === 'report');
    printSummary(summary);
    if (savePath) {
      const saved = { generatedAt: new Date().toISOString(), summaryGitState: provenance(),
        reportStartedAt: Number.isFinite(data.startTime) && Math.abs(data.startTime) <= 8.64e15
          ? new Date(data.startTime).toISOString() : null,
        vitestProcessStatus: processStatus, ...summary };
      try { writeFileSync(savePath, `${JSON.stringify(saved, null, 2)}\n`, { flag: 'wx' }); }
      catch (error) {
        if (error.code === 'EEXIST') throw new Error('保存路径已存在，不能覆盖。');
        throw error;
      }
      console.log(`摘要已保存：${savePath}`);
    }
    return summary.ok ? 0 : 1;
  } catch (error) {
    console.error(error.message);
    return 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  process.exitCode = main();
}
