import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import test from 'node:test';
import ProgressReporter from '../test-maintenance/progress-reporter.mjs';
import { createRunFiles, readProgress } from '../test-maintenance/progress.mjs';
import * as progressApi from '../test-maintenance/progress.mjs';
import { foldEvents, observationFromVitest } from '../test-maintenance/ledger.mjs';

function owned(t) {
  const root = mkdtempSync(join(tmpdir(), 'horosa-progress-'));
  t.after(() => {
    assert.ok(!relative(realpathSync(tmpdir()), realpathSync(root)).startsWith('..'));
    rmSync(root, { recursive: true });
  });
  return root;
}

const spec = (moduleId, name = 'ui') => ({ moduleId, project: { name } });
function moduleResult(moduleId, state, cases, project = 'ui') {
  return { ...spec(moduleId, project), state: () => state, errors: () => [],
    diagnostic: () => ({ duration: 12, environmentSetupDuration: 5, collectDuration: 3, setupDuration: 2, prepareDuration: 1 }),
    children: { *allTests() { for (const [name, status] of cases) yield {
      id: name, fullName: name, options: { mode: status === 'todo' ? 'todo' : 'run' },
      name, parent: { type: 'module' },
      result: () => ({ state: status === 'todo' ? 'skipped' : status }), diagnostic: () => ({ duration: 4 }),
    }; } },
  };
}

test('完成的文件立即落盘，保留项目身份、失败、跳过与耗时', t => {
  const root = owned(t), files = createRunFiles(root, 'run-test');
  const reporter = new ProgressReporter({ file: files.progress, quiet: true });
  reporter.onTestRunStart([spec('/a.test.ts'), spec('/a.test.ts', 'unit')]);
  reporter.onTestModuleStart(spec('/a.test.ts'));
  reporter.onTestModuleEnd(moduleResult('/a.test.ts', 'failed', [['same name', 'failed'], ['later', 'todo']]));
  const partial = readProgress(files.progress);
  assert.equal(partial.planned, 2);
  assert.equal(partial.completed, 1);
  assert.equal(partial.failed, 1);
  assert.equal(partial.finished, false);
  assert.equal(partial.ok, false);
  assert.equal(partial.files[0].diagnostic.duration, 12);
  assert.equal(partial.files[0].cases[1].status, 'todo');
  assert.equal(partial.files[0].cases[0].durationMs, 4);
  assert.equal(partial.remaining[0].project, 'unit');
  reporter.onTestModuleEnd(moduleResult('/a.test.ts', 'passed', [['same name', 'passed']], 'unit'));
  reporter.onTestRunEnd([], [], 'failed');
  assert.equal(readProgress(files.progress).ok, false);
  assert.equal(readProgress(files.progress).finished, true);
});

test('中断回退与最终 JSON 的用例身份一致，合法大于号不会被替换', t => {
  const root = owned(t), files = createRunFiles(root, 'run-canonical');
  const file = join(root, 'web/tests/a.test.ts');
  const module = moduleResult(file, 'failed', []);
  const parent = { type: 'suite', name: 'suite > literal', parent: { type: 'module' } };
  module.children = { *allTests() { yield { name: 'case > literal', fullName: 'suite > literal > case > literal',
    parent, options: { mode: 'run' }, result: () => ({ state: 'failed', errors: [new Error('failure')] }),
    diagnostic: () => ({ duration: 4 }) }; } };
  const reporter = new ProgressReporter({ file: files.progress, quiet: true });
  reporter.onTestRunStart([spec(file)]); reporter.onTestModuleEnd(module); reporter.onTestRunEnd([], [], 'interrupted');
  const partialReport = progressApi.progressReport(readProgress(files.progress));
  const context = { suite: 'web', root, source: 'runner', exitCode: 1, before: 'same', after: 'same' };
  const partial = observationFromVitest(partialReport, context);
  const final = observationFromVitest({ success: true, numTotalTests: 1, numPassedTests: 1, numFailedTests: 0, numPendingTests: 0,
    testResults: [{ name: file, status: 'passed', assertionResults: [{ fullName: 'suite > literal case > literal', status: 'passed' }] }] },
  { ...context, exitCode: 0 });
  assert.equal(partial.observations[0].id, final.observations[0].id);
  assert.equal(partial.suites[0].durationMs, 12);
  const events = [partial, final].map((data, index) => ({ version: 1, kind: 'run', id: `run-${index}`,
    at: `2026-11-16T00:00:0${index}Z`, ...data }));
  assert.equal(foldEvents(events)[0].state, 'resolved');
});

test('watch 多轮生成独立记录，并重置完成数和旧失败数', t => {
  const root = owned(t), files = createRunFiles(root, 'run-watch'), logs = [];
  t.mock.method(console, 'log', (...args) => logs.push(args.join(' ')));
  const reporter = new ProgressReporter({ file: files.progress });
  reporter.onTestRunStart([spec('/a.test.ts')]);
  reporter.onTestModuleEnd(moduleResult('/a.test.ts', 'failed', [['a', 'failed']]));
  reporter.onTestRunEnd([], [], 'failed');
  reporter.onTestRunStart([spec('/b.test.ts')]);
  reporter.onTestModuleEnd(moduleResult('/b.test.ts', 'passed', [['b', 'passed']]));
  reporter.onTestRunEnd([], [], 'passed');
  assert.equal(readProgress(files.progress).failed, 1);
  assert.notEqual(reporter.file, files.progress);
  assert.equal(readProgress(reporter.file).ok, true);
  assert.match(logs.filter(line => /^\[/.test(line)).at(-1), /^\[1\/1\].*失败文件 0/);
});

test('尚无计划的准备阶段可读取，不能形成通过', t => {
  const files = createRunFiles(owned(t), 'run-preparing');
  assert.equal(typeof progressApi.readRunProgress, 'function');
  const preparing = progressApi.readRunProgress(files.directory);
  assert.equal(preparing.reason, 'preparing');
  assert.equal(preparing.ok, false);
});

test('pending 文件仍属于未完成范围', t => {
  const files = createRunFiles(owned(t), 'run-pending');
  const reporter = new ProgressReporter({ file: files.progress, quiet: true });
  reporter.onTestRunStart([spec('/a.test.ts')]);
  reporter.onTestModuleStart(spec('/a.test.ts'));
  reporter.onTestModuleEnd(moduleResult('/a.test.ts', 'pending', [['a', 'pending']]));
  reporter.onTestRunEnd([], [], 'interrupted');
  const progress = readProgress(files.progress);
  assert.equal(progress.completed, 0);
  assert.equal(progress.remaining.length, 1);
  assert.equal(progress.ok, false);
});

test('中断回退保留文件耗时，不伪造开始结束时间', t => {
  const root = owned(t), files = createRunFiles(root, 'run-durations');
  const file = join(root, 'web/tests/a.test.ts');
  const reporter = new ProgressReporter({ file: files.progress, quiet: true });
  reporter.onTestRunStart([spec(file)]);
  reporter.onTestModuleEnd(moduleResult(file, 'passed', [['a', 'passed']]));
  reporter.onTestRunEnd([], [], 'interrupted');
  const normalized = observationFromVitest(progressApi.progressReport(readProgress(files.progress)),
    { suite: 'web', root, source: 'runner', exitCode: 1 });
  assert.equal(normalized.suites[0].durationMs, 12);
  assert.equal(normalized.context.reliable, false);
});

test('中断和被截断的最后一行保留已完成结果，不能形成完整通过', t => {
  const files = createRunFiles(owned(t), 'run-cancelled');
  const reporter = new ProgressReporter({ file: files.progress, quiet: true });
  reporter.onTestRunStart([spec('/a.test.ts'), spec('/b.test.ts')]);
  reporter.onTestModuleEnd(moduleResult('/a.test.ts', 'passed', [['a', 'passed']]));
  reporter.onTestRunEnd([], [], 'interrupted');
  appendFileSync(files.progress, '{"type":"file"');
  const got = readProgress(files.progress);
  assert.equal(got.completed, 1);
  assert.equal(got.truncated, true);
  assert.equal(got.ok, false);
  assert.equal(got.remaining[0].file, '/b.test.ts');
  assert.match(readFileSync(files.progress, 'utf8'), /"status":"passed"/);
});

test('只有全部计划文件完成且无运行错误时才报告成功', t => {
  const files = createRunFiles(owned(t), 'run-complete');
  const reporter = new ProgressReporter({ file: files.progress, quiet: true });
  reporter.onTestRunStart([spec('/a.test.ts')]);
  reporter.onTestModuleEnd(moduleResult('/a.test.ts', 'passed', [['a', 'passed']]));
  reporter.onTestRunEnd([], [], 'passed');
  assert.equal(readProgress(files.progress).ok, true);
  assert.throws(() => createRunFiles(owned(t), '../outside'), /无效/);
  assert.throws(() => createRunFiles(files.store, 'run-complete'), /存在|EEXIST/);
});
