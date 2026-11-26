import { createHash } from 'node:crypto';
import { closeSync, fstatSync, openSync, readFileSync, readdirSync, readSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { buildVitestCommand } from '../../test-maintenance/runner.mjs';
import { runProcess } from '../process.mjs';

const slash = value => value.replaceAll('\\', '/');
const validCount = value => Number.isSafeInteger(value) && value >= 0;

// Windows environment keys are case-insensitive. Refuse ambiguous overrides
// rather than silently selecting a different browser.
function environmentValue(base, name) {
  const entries = Object.entries(base ?? {}).filter(([key]) => key.toUpperCase() === name);
  if (!entries.length) return { present: false };
  const values = new Set(entries.map(([, value]) => value));
  return { present: true, value: values.size === 1 ? entries[0][1] : null };
}

function browserFileIdentity(file) {
  let fd;
  try {
    const executablePath = resolve(file);
    fd = openSync(executablePath, 'r');
    const before = fstatSync(fd);
    if (!before.isFile()) return null;
    const hash = createHash('sha256'), buffer = Buffer.allocUnsafe(1024 * 1024);
    let length, total = 0;
    while ((length = readSync(fd, buffer, 0, buffer.length, null)) > 0) {
      hash.update(buffer.subarray(0, length)); total += length;
    }
    const after = fstatSync(fd);
    if (total !== before.size || before.size !== after.size || before.mtimeMs !== after.mtimeMs ||
        before.ctimeMs !== after.ctimeMs || before.dev !== after.dev || before.ino !== after.ino) return null;
    return { executablePath, sha256: hash.digest('hex') };
  } catch { return null; }
  finally { if (fd !== undefined) closeSync(fd); }
}

export function resolveBrowserIdentity({ base = process.env, platform = process.platform, cwd = process.cwd() } = {}) {
  const explicit = environmentValue(base, 'CHROME_HEADLESS_SHELL');
  if (explicit.present) {
    return typeof explicit.value === 'string' && explicit.value.trim() ? browserFileIdentity(resolve(cwd, explicit.value)) : null;
  }
  const candidates = [];
  if (platform === 'win32') {
    const local = environmentValue(base, 'LOCALAPPDATA');
    if (typeof local.value === 'string' && local.value) {
      const cache = join(local.value, 'ms-playwright');
      try {
        candidates.push(...readdirSync(cache).filter(name => /^chromium_headless_shell-\d+$/.test(name)).sort().reverse()
          .map(name => join(cache, name, 'chrome-headless-shell-win64', 'chrome-headless-shell.exe')));
      } catch { /* The optional Playwright cache is absent or unreadable. */ }
    }
    candidates.push('C:/Program Files/Google/Chrome/Application/chrome.exe');
  } else if (platform === 'linux') candidates.push('/usr/bin/chromium-headless-shell');
  for (const candidate of candidates) {
    const identity = browserFileIdentity(candidate);
    if (identity) return identity;
  }
  return null;
}

export function browserExecutionEnvironment({ base = process.env, identity }) {
  const env = { ...base };
  for (const key of Object.keys(env)) {
    if (['CHROME_HEADLESS_SHELL', 'NODE_TEST_CONTEXT', 'HOROSA_RUN_LISTENING_TESTS', 'HOROSA_RUN_PG_TESTS'].includes(key.toUpperCase())) delete env[key];
  }
  env.CHROME_HEADLESS_SHELL = identity.executablePath;
  env.HOROSA_RUN_LISTENING_TESTS = '1';
  env.HOROSA_RUN_PG_TESTS = '0';
  return env;
}

export function normalizeBrowserResult(result, { before, after }) {
  const valid = value => typeof value?.executablePath === 'string' && isAbsolute(value.executablePath) && /^[a-f0-9]{64}$/.test(value.sha256 ?? '');
  const unchanged = valid(before) && valid(after) && before.executablePath === after.executablePath && before.sha256 === after.sha256;
  const browserIdentity = { before, after, unchanged };
  const diagnostics = [...(result.diagnostics ?? [])];
  if (!unchanged) {
    diagnostics.push('浏览器可执行文件在运行前后不一致或无法确认');
    return { ...result, status: 'invalid', executionStatus: result.status, browserIdentity, diagnostics };
  }
  if (result.status === 'passed' && (result.counts?.skipped || result.counts?.todo)) {
    diagnostics.push('必需的浏览器用例有跳过或待办');
    return { ...result, status: 'blocked', browserIdentity, diagnostics };
  }
  return { ...result, browserIdentity, diagnostics };
}

// Vitest 5 reports skipped tests as "skipped"; "pending" means the test
// was still queued or running when the report was written, so it is invalid.
export function normalizeVitestReport({ root, report, planned, process: execution }) {
  const cases = [], diagnostics = [], files = [];
  let counts = null, invalid = false, fileFailed = false;
  const issue = message => { diagnostics.push(message); invalid = true; };
  const toFile = value => {
    if (typeof value !== 'string' || !value) return null;
    const rel = relative(root, isAbsolute(value) ? value : resolve(root, value));
    return !rel || rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel) ? null : slash(rel);
  };
  const expected = Array.isArray(planned) ? planned.map(toFile) : [];
  if (!expected.length || expected.some(value => !value) || new Set(expected).size !== expected.length) issue('计划文件无效或为空');
  if (!report || typeof report.success !== 'boolean' || !Array.isArray(report.testResults)) issue('Vitest 报告缺失或不完整');
  for (const suite of Array.isArray(report?.testResults) ? report.testResults : []) {
    const file = toFile(suite?.name);
    if (!file || !Array.isArray(suite?.assertionResults) || !['passed', 'failed'].includes(suite?.status)) {
      issue('Vitest 文件结果无效'); continue;
    }
    files.push(file);
    if (suite.status === 'failed') {
      fileFailed = true;
      if (suite.message) diagnostics.push(`${file}: ${suite.message}`);
    }
    for (const item of suite.assertionResults) {
      if (typeof item?.fullName !== 'string' || !['passed', 'failed', 'skipped', 'todo'].includes(item?.status)) {
        issue(`Vitest 用例未完成或格式无效：${file}`); continue;
      }
      cases.push({ file, name: item.fullName, status: item.status,
        ...(item.status === 'failed' ? { error: (item.failureMessages ?? []).join('\n') } : {}) });
    }
  }
  if (new Set(files).size !== files.length || [...expected].sort().join('\0') !== [...files].sort().join('\0')) issue('计划文件与 Vitest 报告文件不一致');
  const keys = ['numTotalTests', 'numPassedTests', 'numFailedTests', 'numPendingTests'];
  if (keys.some(key => !validCount(report?.[key])) || (report?.numTodoTests !== undefined && !validCount(report.numTodoTests))) {
    issue('Vitest 汇总计数无效');
  } else {
    counts = { collected: report.numTotalTests, passed: report.numPassedTests, failed: report.numFailedTests,
      skipped: report.numPendingTests, todo: report.numTodoTests ?? 0, cancelled: 0 };
    const observed = status => cases.filter(item => item.status === status).length;
    if (cases.length !== counts.collected || counts.collected !== counts.passed + counts.failed + counts.skipped + counts.todo ||
        ['passed', 'failed', 'skipped', 'todo'].some(key => observed(key) !== counts[key])) issue('Vitest 明细与汇总计数不一致');
  }
  let status = execution?.timedOut ? 'timeout' : !execution?.finished ? 'invalid'
    : execution.exitCode !== 0 || report?.success === false || fileFailed || counts?.failed ? 'failed'
      : invalid || !counts || !counts.collected || !counts.passed ? 'invalid' : 'passed';
  if (status === 'passed' && execution.signal) status = 'invalid';
  return { status, counts, cases, files, diagnostics, process: execution };
}

// Use the existing project configuration and reporter; never invent a case
// count from a successful process. Each invocation gets its own report path.
export async function runVitestSuite({ root, outputDir, suite, files, timeoutMs, mode = 'full', workers }) {
  const report = join(outputDir, 'vitest.json');
  const command = buildVitestCommand(root, { suite, mode, report, workers,
    ...(mode === 'files' ? { inputs: files } : {}), progress: join(outputDir, 'progress.ndjson') });
  return runVitestCommand({ root, command, outputDir, files, timeoutMs });
}

export async function runVitestCommand({ root, toolRoot = root, command, outputDir, files, timeoutMs }) {
  const report = join(outputDir, 'vitest.json');
  const env = { ...command.env }; delete env.NODE_TEST_CONTEXT;
  const execution = await runProcess({ root: toolRoot, executable: command.executable, args: command.args, cwd: command.cwd,
    env, timeoutMs, outputDir });
  let data;
  try { data = JSON.parse(readFileSync(report, 'utf8')); }
  catch { /* normalize the missing or truncated report as invalid. */ }
  return { ...normalizeVitestReport({ root, report: data, planned: files, process: execution }), report, command: [command.executable, ...command.args] };
}

export async function runBrowserSuite({ root, outputDir, files, timeoutMs, browserEnvironment = process.env }) {
  if (!Array.isArray(files) || !files.length || files.some(path => !/^web\/tests\/.+(?:\.browser|-browser)\.test\.ts$/i.test(path))) {
    throw new Error('浏览器测试范围无效');
  }
  const cwd = join(root, 'web');
  const before = resolveBrowserIdentity({ base: browserEnvironment, cwd });
  if (!before) {
    const reason = '浏览器可执行文件不可用或无法确认';
    return { status: 'blocked', reason, counts: null, cases: [], files: [], diagnostics: [reason] };
  }
  const report = join(outputDir, 'vitest.json');
  const args = [join(cwd, 'node_modules/vitest/vitest.mjs'), 'run', '--reporter=dot', '--reporter=json',
    `--outputFile.json=${report}`, '--update=none', '--no-allowOnly', ...files.map(path => path.slice('web/'.length))];
  if (process.platform === 'win32' && args.reduce((sum, arg) => sum + arg.length + 3, 0) > 26000) throw new Error('浏览器测试路径超出 Windows 命令长度');
  const command = { executable: process.execPath, args, cwd,
    env: browserExecutionEnvironment({ base: browserEnvironment, identity: before }) };
  const result = await runVitestCommand({ root, command, outputDir, files, timeoutMs });
  const after = resolveBrowserIdentity({ base: { CHROME_HEADLESS_SHELL: before.executablePath } });
  return normalizeBrowserResult(result, { before, after });
}
