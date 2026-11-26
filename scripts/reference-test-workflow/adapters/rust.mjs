import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runProcess } from '../process.mjs';

function targetHeaders(stderr) {
  return stderr.split(/\r?\n/).map(line => line.trim()).filter(line => /^(?:Running .+|Doc-tests .+)$/.test(line));
}

function listingGroups(stdout) {
  const groups = [], names = [];
  for (const line of stdout.split(/\r?\n/)) {
    const summary = /^(\d+) tests?, (\d+) benchmarks?$/.exec(line.trim());
    if (summary) {
      if (Number(summary[1]) !== names.length || new Set(names).size !== names.length) throw new Error('Rust 收集数量不一致');
      groups.push([...names]); names.length = 0;
    } else if (line.endsWith(': test')) names.push(line.slice(0, -6));
    else if (line.trim() && !line.endsWith(': benchmark')) throw new Error(`无法解析 Rust 收集输出：${line.slice(0, 160)}`);
  }
  if (names.length) throw new Error('Rust 收集输出不完整');
  return groups;
}

function executionGroups(stdout) {
  const groups = [];
  let active = null;
  let error = null;
  try { for (const line of stdout.split(/\r?\n/)) {
    const running = /^running (\d+) tests?$/.exec(line.trim());
    if (running) {
      if (active) throw new Error('Rust 运行结果缺少上一个目标的汇总');
      active = { expected: Number(running[1]), cases: [] };
      continue;
    }
    if (!active) continue;
    const result = /^test (.+) \.\.\. (ok|FAILED|ignored)(?:, (.*))?$/.exec(line);
    if (result) {
      active.cases.push({ name: result[1], status: result[2] === 'ok' ? 'passed' : result[2] === 'FAILED' ? 'failed' : 'skipped',
        ...(result[3] ? { reason: result[3] } : {}) });
      continue;
    }
    const summary = /^test result: (ok|FAILED)\. (\d+) passed; (\d+) failed; (\d+) ignored; (\d+) measured; (\d+) filtered out; finished in .+$/.exec(line);
    if (summary) {
      const [, outcome, passed, failed, ignored, measured, filtered] = summary;
      const counts = { passed: Number(passed), failed: Number(failed), skipped: Number(ignored), measured: Number(measured), filtered: Number(filtered) };
      const count = name => active.cases.filter(item => item.status === name).length;
      if (counts.measured !== 0 || counts.filtered !== 0 || active.expected !== active.cases.length ||
          count('passed') !== counts.passed || count('failed') !== counts.failed || count('skipped') !== counts.skipped ||
          (outcome === 'ok') !== (counts.failed === 0)) throw new Error('Rust 目标测试计数与汇总不一致');
      groups.push({ cases: active.cases, counts });
      active = null;
    }
  }
  if (active) throw new Error('Rust 运行输出不完整');
  } catch (value) { error = value.message; }
  return { groups, error };
}

export function analyzeCargoRuns({ list, run }) {
  const issues = [], cases = [], targets = [];
  let counts = null, incomplete = false;
  try {
    if (!list?.finished || list.exitCode !== 0 || typeof list.stdout !== 'string' || typeof list.stderr !== 'string') throw new Error('Cargo 收集未成功结束');
    if (typeof run?.stdout !== 'string' || typeof run?.stderr !== 'string') throw new Error('Cargo 运行输出缺失');
    const listedTargets = targetHeaders(list.stderr), runTargets = targetHeaders(run.stderr);
    if (!listedTargets.length) throw new Error('Cargo 未收集到测试目标');
    const listed = listingGroups(list.stdout), parsed = executionGroups(run.stdout), results = parsed.groups;
    if (listed.length !== listedTargets.length) throw new Error('Cargo 收集目标与汇总不一致');
    if (runTargets.length > listedTargets.length || runTargets.some((item, index) => item !== listedTargets[index])) {
      throw new Error('Cargo 运行目标集合不一致');
    }
    const available = Math.min(listed.length, runTargets.length, results.length);
    if (available) counts = { collected: 0, passed: 0, failed: 0, skipped: 0, todo: 0, cancelled: 0 };
    for (let i = 0; i < available; i++) {
      const expected = [...listed[i]].sort(), actual = results[i].cases.map(item => item.name).sort();
      if (JSON.stringify(expected) !== JSON.stringify(actual)) throw new Error(`Cargo 测试身份不一致：${listedTargets[i]}`);
      const targetCases = results[i].cases.map(item => ({ ...item, target: listedTargets[i] }));
      cases.push(...targetCases);
      targets.push({ name: listedTargets[i], collected: expected.length, ...results[i].counts });
      counts.collected += expected.length;
      counts.passed += results[i].counts.passed;
      counts.failed += results[i].counts.failed;
      counts.skipped += results[i].counts.skipped;
    }
    incomplete = Boolean(parsed.error || !run.finished || available !== listed.length || runTargets.length !== listed.length || results.length !== listed.length);
    if (incomplete) issues.push({ code: 'RUST_INCOMPLETE', message: parsed.error ?? 'Cargo 运行未覆盖全部收集目标或未正常结束' });
    if (run.finished && run.exitCode !== 0) issues.push({ code: 'RUST_PROCESS_FAILED', message: `Cargo 退出码 ${run.exitCode}` });
    if (!counts?.collected || !counts.passed || counts.failed) issues.push({ code: 'RUST_TESTS_FAILED', message: 'Rust 套件为空、全忽略或含失败' });
  } catch (error) { incomplete = true; issues.push({ code: 'RUST_INCOMPLETE', message: error.message }); }
  return { ok: issues.length === 0, incomplete, counts, cases, targets, issues };
}

export function cargoExecutionEnvironment({ root, base = process.env }) {
  return { ...base, CARGO_INCREMENTAL: '0', CARGO_TARGET_DIR: join(root, 'target'), RUST_TEST_THREADS: '1', NO_COLOR: '1', CARGO_TERM_COLOR: 'never' };
}

export async function runCargoSuite({ root, outputDir, timeoutMs, cargo = process.platform === 'win32' ? 'cargo.exe' : 'cargo' }) {
  const { mkdirSync } = await import('node:fs');
  const listDir = join(outputDir, 'list'), runDir = join(outputDir, 'run');
  mkdirSync(listDir); mkdirSync(runDir);
  const base = ['test', '--workspace', '--offline', '--no-fail-fast'];
  const env = cargoExecutionEnvironment({ root });
  const listProcess = await runProcess({ root, executable: cargo, args: [...base, '--', '--list'], cwd: root, env, timeoutMs, outputDir: listDir });
  if (!listProcess.finished || listProcess.exitCode !== 0) return { status: listProcess.timedOut ? 'timeout' : 'failed', counts: null,
    cases: [], diagnostics: ['Cargo 收集未成功完成'], process: listProcess };
  const runProcessResult = await runProcess({ root, executable: cargo, args: base, cwd: root, env, timeoutMs, outputDir: runDir });
  const parsed = analyzeCargoRuns({ list: { ...listProcess, stdout: readFileSync(listProcess.stdout, 'utf8'), stderr: readFileSync(listProcess.stderr, 'utf8') },
    run: { ...runProcessResult, stdout: readFileSync(runProcessResult.stdout, 'utf8'), stderr: readFileSync(runProcessResult.stderr, 'utf8') } });
  return { status: runProcessResult.timedOut ? 'timeout' : parsed.ok ? 'passed' : runProcessResult.exitCode !== 0 ? 'failed' : 'invalid',
    counts: parsed.counts, cases: parsed.cases, targets: parsed.targets, diagnostics: parsed.issues, process: runProcessResult, listProcess };
}
