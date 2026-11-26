import { spawnSync } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { closeSync, existsSync, lstatSync, openSync, readFileSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, resolve } from 'node:path';
import { gitOutput as git } from '../lib/git.mjs';
import { appendEvent, issueKey, observationFromVitest } from './ledger.mjs';
import { gitFiles, inventory } from './discovery.mjs';
import { readSuiteMigrations, resolveMigratedFile } from './migrations.mjs';
import { createRunFiles, progressReport, readProgress } from './progress.mjs';

const slash = (p) => p.replaceAll('\\', '/');
const pathUnsafe = (p) => !p || p.startsWith('-') || isAbsolute(p) || p.split('/').some((part) => part === '..' || part === '.');

export function buildVitestCommand(root, options) {
  const { suite, mode, report, workers } = options;
  const inputs = (options.inputs ?? []).map(slash);
  if (!['web', 'cloud'].includes(suite) || !['full', 'files', 'related'].includes(mode) ||
      (suite === 'cloud' && mode === 'related') || !report || (mode !== 'full' && !inputs.length) || (mode === 'full' && inputs.length) ||
      (workers !== undefined && (!Number.isInteger(workers) || workers < 1 || workers > 64))) throw new Error('测试范围或 worker 参数无效。');
  const prefix = suite === 'web' ? 'web/' : 'backend/cloud-node/';
  for (const p of inputs) {
    if (pathUnsafe(p) || !p.startsWith(prefix)) throw new Error('测试路径必须位于对应工作区内，不能传入选项。');
    if (suite === 'web') {
      if (/(?:\.browser|-browser)\.test\.ts$/i.test(p)) throw new Error('监听端口浏览器测试不在默认运行范围。');
      if (mode === 'files' && !/^web\/(?:tests|src)\/.+\.test\.(?:ts|tsx)$/i.test(p)) throw new Error('指定的不是 Web 测试文件。');
      if (mode === 'related' && !/^web\/(?:src|tests)\/.+\.(?:[cm]?[jt]sx?)$/i.test(p)) throw new Error('关联输入必须是 Web 源码或测试代码。');
    } else {
      if (/\.integration\.test\.ts$/i.test(p)) throw new Error('数据库集成测试需要单独隔离并显式执行。');
      if (!/^backend\/cloud-node\/test\/.+\.test\.ts$/i.test(p)) throw new Error('指定的不是云端测试文件。');
    }
  }
  const cwd = resolve(root, prefix);
  const migrations = suite === 'web' && mode !== 'full' ? readSuiteMigrations(root) : new Map();
  const rel = [...new Set(inputs.map((p) => resolveMigratedFile(p, migrations).slice(prefix.length)))];
  if (process.platform === 'win32' && rel.reduce((n, p) => n + p.length + 3, 0) > 26000) {
    throw new Error('测试路径参数超出 Windows 长度限制；请明确选择全量或缩小范围。');
  }
  const args = [join(cwd, 'node_modules', 'vitest', 'vitest.mjs'), mode === 'related' ? 'related' : 'run'];
  if (mode === 'related') args.push(...rel, '--run');
  args.push('--reporter=dot', '--reporter=json', `--reporter=${join(root, 'scripts/test-maintenance/progress-reporter.mjs')}`,
    `--outputFile.json=${report}`, '--update=none', '--no-allowOnly');
  if (workers) args.push(`--maxWorkers=${workers}`);
  if (mode === 'files') args.push(...rel);
  return { executable: process.execPath, args, cwd,
    env: { ...process.env, HOROSA_RUN_LISTENING_TESTS: '0', HOROSA_RUN_PG_TESTS: '0',
      ...(options.progress ? { HOROSA_TEST_PROGRESS_FILE: options.progress } : {}) } };
}

export function buildGateCommand(root, gate) {
  const env = { ...process.env, HOROSA_RUN_LISTENING_TESTS: '0', HOROSA_RUN_PG_TESTS: '0', CARGO_INCREMENTAL: '0', CARGO_TARGET_DIR: join(root, 'target') };
  if (gate === 'web-types') return { suite: 'web', executable: process.execPath, args: [join(root, 'web/scripts/typecheck.mjs')], cwd: root, env };
  if (gate === 'cloud-types') return { suite: 'cloud', executable: process.execPath,
    args: [join(root, 'backend/cloud-node/node_modules/typescript/bin/tsc'), '-p', 'tsconfig.unit.json', '--incremental',
      '--tsBuildInfoFile', 'node_modules/.cache/horosa-cloud-unit.tsbuildinfo'], cwd: join(root, 'backend/cloud-node'), env };
  if (gate === 'cloud-types-all') return { suite: 'cloud', executable: process.execPath,
    args: [join(root, 'backend/cloud-node/node_modules/typescript/bin/tsc'), '-p', 'tsconfig.test.json', '--incremental',
      '--tsBuildInfoFile', 'node_modules/.cache/horosa-cloud-all.tsbuildinfo'], cwd: join(root, 'backend/cloud-node'), env };
  if (gate === 'tools-node') {
    const files = inventory(root, gitFiles(root)).items.filter((x) => x.suite === 'tools' && /\.(?:mjs|cjs)$/i.test(x.file)).map((x) => x.file);
    if (!files.length) throw new Error('未发现 Node 工具测试，不能报告通过。');
    return { suite: 'tools', executable: process.execPath, args: ['--test', ...files], cwd: root, env };
  }
  if (gate === 'tools-python') return { suite: 'tools', executable: process.platform === 'win32' ? 'python.exe' : 'python3',
    args: ['-m', 'unittest', 'discover', '-s', 'scripts/tests', '-p', 'test_*.py', '-v'], cwd: root,
    env: { ...env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' } };
  if (gate === 'rust') {
    if (process.platform === 'win32') {
      // Share Cargo's dependency/cache directory while keeping test outputs
      // away from the executables Windows locks for live development services.
      env.CARGO_BUILD_BUILD_DIR = env.CARGO_TARGET_DIR;
      env.CARGO_TARGET_DIR = join(root, 'target', 'workspace-test-artifacts');
    }
    return { suite: 'rust', executable: process.platform === 'win32' ? 'cargo.exe' : 'cargo',
      args: ['test', '--workspace', '--offline', '--no-fail-fast'], cwd: root, env };
  }
  throw new Error(`未知门禁：${gate}`);
}

function hashFile(hash, path, buffer) {
  const before = lstatSync(path, { bigint: true });
  if (!before.isFile()) throw new Error(`输入不是普通文件：${path}`);
  const fd = openSync(path, 'r');
  try {
    for (;;) {
      const n = readSync(fd, buffer, 0, buffer.length, null);
      if (!n) break;
      hash.update(buffer.subarray(0, n));
    }
  } finally { closeSync(fd); }
  const after = lstatSync(path, { bigint: true });
  if (before.size !== after.size || before.mtimeNs !== after.mtimeNs || before.ino !== after.ino) throw new Error(`读取期间输入发生变化：${path}`);
}

function fixtureFiles(root) {
  const base = join(root, 'web', 'tests', 'fixtures');
  if (!existsSync(base)) return [];
  const files = [], stack = [base];
  while (stack.length) {
    const dir = stack.pop();
    if (!lstatSync(dir).isDirectory()) throw new Error(`测试资料路径不是普通目录：${dir}`);
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) stack.push(path);
      else if (entry.isFile()) files.push(slash(relative(root, path)));
      else throw new Error(`测试资料包含链接或特殊文件：${path}`);
    }
  }
  return files;
}

export function snapshotInputs(root) {
  try {
    const head = git(root, ['rev-parse', '--verify', 'HEAD']).trim();
    const statusArgs = ['-c', 'status.renames=false', 'status', '--porcelain=v1', '--untracked-files=all', '-z'];
    const status = git(root, statusArgs);
    const changed = status.split('\0').filter(Boolean).map((row) => {
      if (row.length < 4 || row[2] !== ' ') throw new Error('Git 工作区状态无法解析。');
      return slash(row.slice(3));
    });
    const fixtures = fixtureFiles(root);
    const files = [...new Set([...changed, ...fixtures])].sort();
    const hash = createHash('sha256');
    const buffer = Buffer.allocUnsafe(1024 * 1024);
    hash.update(`head\0${head}\0status\0${status}\0node\0${process.version}\0platform\0${process.platform}\0`);
    for (const file of files) {
      if (pathUnsafe(file)) throw new Error(`无效的工作区路径：${file}`);
      hash.update(`file\0${file}\0`);
      const path = resolve(root, file);
      try { hashFile(hash, path, buffer); }
      catch (error) {
        if (error.code === 'ENOENT') hash.update('(deleted)');
        else throw error;
      }
      hash.update('\0');
    }
    if (git(root, statusArgs) !== status || git(root, ['rev-parse', '--verify', 'HEAD']).trim() !== head ||
        JSON.stringify(fixtureFiles(root).sort()) !== JSON.stringify(fixtures.sort())) throw new Error('采集期间工作区发生变化。');
    return { fingerprint: hash.digest('hex'), head, dirty: Boolean(status), problem: null };
  } catch (error) { return { fingerprint: null, head: null, dirty: null, problem: error.message }; }
}

const newId = () => `${Date.now()}-${randomUUID()}`;
const advisoryInputs = { fingerprint: null, head: null, dirty: null, problem: null };

function gateObservation(suite, selection, status, message) {
  const name = `(运行范围: ${selection})`, file = '(测试执行器)';
  return { id: issueKey(suite, file, name, 'gate'), kind: 'gate', file, name, status, ambiguous: false,
    ...(status === 'failed' ? { clue: '运行或覆盖范围未完成', message } : {}) };
}

export function runVitestProcess(cmd, timeoutMs, quiet = false) {
  if (timeoutMs !== undefined && (!Number.isInteger(timeoutMs) || timeoutMs < 1)) throw new Error('运行时间上限无效。');
  return spawnSync(cmd.executable, cmd.args, { cwd: cmd.cwd, env: cmd.env, stdio: quiet ? 'ignore' : 'inherit', windowsHide: true,
    ...(timeoutMs === undefined ? {} : { timeout: timeoutMs }) });
}

export function executeVitest(root, store, options, captureInputs = snapshotInputs) {
  const startedAt = new Date().toISOString();
  const selection = options.selection ?? `${options.mode}:${(options.inputs ?? []).join(',')}`;
  const advisory = options.advisory === true;
  const source = advisory ? 'hook' : 'runner';
  const artifacts = createRunFiles(store);
  const reportPath = artifacts.report;
  try {
    const cmd = buildVitestCommand(root, { ...options, report: reportPath, progress: artifacts.progress });
    if (!advisory) process.stdout.write('正在确认运行前的工作区输入…\n');
    const before = advisory ? advisoryInputs : captureInputs(root);
    writeFileSync(artifacts.metadata, JSON.stringify({ version: 1, startedAt, before, suite: options.suite, selection, source,
      command: [cmd.executable, ...cmd.args], node: process.version, platform: process.platform }, null, 2) + '\n', { flag: 'wx' });
    console.log(`运行 ${options.suite} · ${selection}`);
    const result = runVitestProcess(cmd, options.timeoutMs, options.quiet);
    const after = advisory ? advisoryInputs : captureInputs(root);
    const finishedAt = new Date().toISOString();
    const context = { suite: options.suite, root, source, exitCode: result.status, before: before.fingerprint,
      after: after.fingerprint, selection, head: before.head, dirty: before.dirty, startedAt, finishedAt,
      command: [cmd.executable, ...cmd.args.filter((x) => !x.startsWith('--outputFile.json='))] };
    let normalized, reportError;
    try { normalized = observationFromVitest(JSON.parse(readFileSync(reportPath, 'utf8')), context); }
    catch (error) {
      reportError = error.message;
      // Interrupted processes often never write Vitest's final JSON. Preserve
      // observed files with an untrusted context and a failed execution gate.
      try { normalized = observationFromVitest(progressReport(readProgress(artifacts.progress)), { ...context, exitCode: 1 }); }
      catch { /* Startup/collection failure can precede the progress header. */ }
    }
    if (!normalized) {
      normalized = { suite: options.suite, context: { ...context, root: undefined, completed: false, reliable: false },
        counts: { total: 0, passed: 0, failed: 0, skipped: 0, todo: 0 }, observations: [], suites: [] };
    }
    const passed = advisory ? normalized.context.completed : normalized.context.reliable;
    const failed = Boolean(reportError || result.error || result.status !== 0 || normalized.counts.failed || !passed);
    const message = result.error ? `进程错误：${result.error.message}`
      : reportError ? `报告缺失或无效：${reportError}`
      : result.status !== 0 ? `Vitest 未成功结束（${result.signal || result.status}）`
      : !passed ? `结果未确认：${before.problem || after.problem || (advisory ? '空结果或报告不一致' : '输入变化、空结果或报告不一致')}` : '';
    // Record an attempt for this file even if Vitest omitted it from the report.
    if (failed && options.mode === 'files' && options.inputs?.length === 1) {
      const file = slash(options.inputs[0]), name = '(文件执行)';
      const id = issueKey(options.suite, file, name, 'suite');
      const fileReported = normalized.suites.some((suite) => suite.file === file);
      if ((reportError || result.error || !fileReported) && !normalized.observations.some((item) => item.id === id && item.status === 'failed')) {
        normalized.observations.push({ id, kind: 'suite', file, name, status: 'failed', ambiguous: false,
          clue: '运行或覆盖范围未完成', message });
      }
    }
    normalized.observations.push(gateObservation(options.suite, selection, failed ? 'failed' : 'passed', message));
    const event = { version: 1, kind: 'run', id: newId(), at: finishedAt, ...normalized, artifacts,
      performance: { wallMs: Date.parse(finishedAt) - Date.parse(startedAt), files: normalized.suites.length } };
    const saved = appendEvent(store, event);
    console.log(`维护记录：${saved}`);
    if (before.problem || after.problem) console.log(`输入指纹不可确认：${before.problem || after.problem}`);
    return { status: failed ? 1 : 0, event, saved };
  } catch (error) {
    console.error(`运行证据保留于：${artifacts.directory}`);
    throw error;
  }
}

export function executeGate(root, store, gate) {
  const cmd = buildGateCommand(root, gate), startedAt = new Date().toISOString();
  process.stdout.write('正在确认运行前的工作区输入…\n');
  const before = snapshotInputs(root);
  console.log(`运行门禁 ${gate}`);
  const result = spawnSync(cmd.executable, cmd.args, { cwd: cmd.cwd, env: cmd.env, stdio: 'inherit', windowsHide: true });
  const after = snapshotInputs(root), finishedAt = new Date().toISOString();
  const reliable = result.status === 0 && before.fingerprint && before.fingerprint === after.fingerprint;
  const failed = !reliable;
  const message = result.error ? `进程错误：${result.error.message}`
    : result.status !== 0 ? `进程未成功结束（${result.signal || result.status}）`
    : !reliable ? `输入指纹不可确认：${before.problem || after.problem || '运行期间输入变化'}` : '';
  const observation = gateObservation(cmd.suite, gate, failed ? 'failed' : 'passed', message);
  const event = { version: 1, kind: 'run', id: newId(), at: finishedAt, suite: cmd.suite,
    context: { source: 'runner', selection: gate, command: [cmd.executable, ...cmd.args], exitCode: result.status,
      before: before.fingerprint, after: after.fingerprint, head: before.head, dirty: before.dirty,
      startedAt, finishedAt, reliable: Boolean(reliable), granularity: 'gate' },
    counts: { total: 1, passed: failed ? 0 : 1, failed: failed ? 1 : 0, skipped: 0, todo: 0 }, observations: [observation], suites: [] };
  const saved = appendEvent(store, event);
  console.log(`维护记录：${saved}`);
  return { status: failed ? 1 : 0, event, saved };
}
