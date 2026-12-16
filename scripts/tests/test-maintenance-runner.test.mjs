import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import test from 'node:test';
import { buildGateCommand, buildVitestCommand, executeVitest, runVitestProcess } from '../test-maintenance/runner.mjs';
import { selectRecheckFiles } from '../test-maintenance/cli.mjs';
import { installHook } from '../test-maintenance/hook.mjs';
import { foldEvents } from '../test-maintenance/ledger.mjs';
import { legacyEvent } from '../test-maintenance/legacy.mjs';
import { testWorkerBudget } from '../../web/vitest.runtime.ts';

const root = resolve('.');

test('默认 worker 保留系统余量并受 CPU、内存上限约束', () => {
  const GiB = 1024 ** 3;
  assert.equal(testWorkerBudget({ cpus: 16, memoryBytes: 64 * GiB }), 12);
  assert.equal(testWorkerBudget({ cpus: 32, memoryBytes: 64 * GiB }), 12);
  assert.equal(testWorkerBudget({ cpus: 12, memoryBytes: 64 * GiB }), 9);
  assert.equal(testWorkerBudget({ cpus: 4, memoryBytes: 64 * GiB }), 2);
  assert.equal(testWorkerBudget({ cpus: 16, memoryBytes: 4 * GiB }), 2);
  assert.equal(testWorkerBudget({ cpus: 1, memoryBytes: GiB }), 1);
});

test('前端测试使用直接进程调用、禁用快照修改和监听浏览器测试', () => {
  const cmd = buildVitestCommand(root, { suite: 'web', mode: 'files', inputs: ['web/tests/a.test.ts'], report: 'C:/temp/result.json', workers: 2 });
  assert.equal(cmd.executable, process.execPath);
  assert.equal(cmd.cwd, join(root, 'web'));
  assert.ok(cmd.args.includes('--update=none'));
  assert.ok(cmd.args.includes('--no-allowOnly'));
  assert.ok(cmd.args.includes('--maxWorkers=2'));
  assert.ok(cmd.args.includes('tests/a.test.ts'));
  assert.equal(cmd.env.XUANYU_RUN_LISTENING_TESTS, '0');
  assert.ok(cmd.args.some(x => x.endsWith('progress-reporter.mjs')));
});

test('明确指定已合并文件时运行目标套件，多个旧路径不会重复执行', () => {
  const cmd = buildVitestCommand(root, { suite: 'web', mode: 'files',
    inputs: ['web/tests/archive-memo.test.ts', 'web/tests/archive-recovery.test.ts'], report: 'tmp' });
  assert.equal(cmd.args.filter(x => x === 'tests/archive-lifecycle-contracts.test.ts').length, 1);
  assert.ok(!cmd.args.includes('tests/archive-memo.test.ts'));
});

test('拒绝透传选项、仓库外路径和非 Web Vitest 范围', () => {
  for (const inputs of [['--update'], ['web/tests/../../other.test.ts'], ['web/tests/a.browser.test.ts']]) {
    assert.throws(() => buildVitestCommand(root, { suite: 'web', mode: 'files', inputs, report: 'tmp' }));
  }
  assert.throws(() => buildVitestCommand(root, { suite: 'cloud', mode: 'full', inputs: [], report: 'tmp' }));
  const cloud = buildGateCommand(root, 'cloud');
  assert.ok(cloud.args.includes('test'));
  assert.ok(cloud.args.some(arg => arg.endsWith('cloud-go')));
  const cloudVet = buildGateCommand(root, 'cloud-types-all');
  assert.ok(cloudVet.args.includes('vet'));
});

test('Rust 门禁复用仓库 target，关闭增量编译并在失败后继续其余目标', () => {
  const gate = buildGateCommand(root, 'rust');
  assert.ok(gate.args.includes('--workspace'));
  assert.ok(gate.args.includes('--no-fail-fast'));
  assert.equal(gate.env.CARGO_INCREMENTAL, '0');
  if (process.platform === 'win32') {
    assert.equal(gate.env.CARGO_TARGET_DIR, join(root, 'target', 'workspace-test-artifacts'));
    assert.equal(gate.env.CARGO_BUILD_BUILD_DIR, join(root, 'target'));
  } else {
    assert.equal(gate.env.CARGO_TARGET_DIR, join(root, 'target'));
  }
  assert.throws(() => buildGateCommand(root, 'unknown'));
  const python = buildGateCommand(root, 'tools-python');
  assert.equal(python.env.PYTHONUTF8, '1');
  assert.equal(python.env.PYTHONIOENCODING, 'utf-8');
});

test('自动复跑有时间上限，超时不会被当成成功', () => {
  const result = runVitestProcess({ executable: process.execPath, args: ['-e', 'setInterval(() => {}, 1000)'], cwd: root, env: process.env }, 500);
  assert.equal(result.status, null);
  assert.equal(result.error?.code, 'ETIMEDOUT');
});

test('提交提示真实执行测试，记录失败和空结果，通过也不能作为历史问题的复测证据', (t) => {
  const dir = mkdtempSync(join(realpathSync(tmpdir()), 'xuanyu-advisory-'));
  t.after(() => {
    assert.equal(realpathSync(dir), dir);
    assert.ok(!relative(realpathSync(tmpdir()), dir).startsWith('..'));
    rmSync(dir, { recursive: true });
  });
  const vitest = join(dir, 'web', 'node_modules', 'vitest');
  mkdirSync(vitest, { recursive: true });
  writeFileSync(join(vitest, 'vitest.mjs'), `
    import { copyFileSync } from 'node:fs';
    const output = process.argv.find(arg => arg.startsWith('--outputFile.json='));
    copyFileSync('fake-report.json', output.slice('--outputFile.json='.length));
  `);
  const file = 'web/tests/advisory.test.ts';
  const nextFile = 'web/tests/next.test.ts';
  const history = legacyEvent({ observedAt: '2026-11-14T00:00:00Z', source: '测试历史',
    files: [file, nextFile].map(file => ({ file, failedCases: 1 })) }, 'web');
  const captureInputs = () => assert.fail('提交提示不应采集整工作区指纹');
  for (const [testStatus, expectedStatus] of [['passed', 0], ['failed', 1], ['skipped', 1], ['empty', 1]]) {
    writeFileSync(join(dir, 'web', 'fake-report.json'), JSON.stringify({
      success: testStatus !== 'failed', numTotalTests: Number(testStatus !== 'empty'), numPassedTests: Number(testStatus === 'passed'),
      numFailedTests: Number(testStatus === 'failed'), numPendingTests: Number(testStatus === 'skipped'),
      testResults: testStatus === 'empty' ? [] : [
        { name: join(dir, file), status: testStatus, assertionResults: [{ fullName: '实际用例', status: testStatus }] },
      ],
    }));
    const { status, event } = executeVitest(dir, join(dir, 'records'), {
      suite: 'web', mode: 'files', inputs: [file], advisory: true, quiet: true,
    }, captureInputs);
    assert.equal(status, expectedStatus);
    if (testStatus === 'empty') {
      assert.deepEqual(event.observations.map(({ file, kind, status }) => ({ file, kind, status })), [
        { file, kind: 'suite', status: 'failed' }, { file: '(测试执行器)', kind: 'gate', status: 'failed' },
      ]);
      assert.equal(selectRecheckFiles(foldEvents([history, event]), new Set([file, nextFile]), { limit: 1 })[0].file, nextFile);
    } else assert.equal(event.observations[0].status, testStatus);
    assert.equal(event.context.source, 'hook');
    assert.equal(event.context.reliable, false);
    assert.equal(event.context.before, null);
    assert.equal(event.context.after, null);
  }
});

test('安装自己的钩子保持幂等，拒绝覆盖其他钩子并保留 LFS', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'xuanyu-hook-'));
  t.after(() => {
    assert.equal(realpathSync(dir), dir);
    assert.ok(!relative(realpathSync(tmpdir()), dir).startsWith('..'));
    rmSync(dir, { recursive: true });
  });
  const hooks = join(dir, 'hooks'); mkdirSync(hooks);
  writeFileSync(join(hooks, 'pre-push'), 'existing lfs hook');
  assert.equal(installHook(hooks), 'installed');
  assert.equal(installHook(hooks), 'already-installed');
  assert.equal(readFileSync(join(hooks, 'pre-push'), 'utf8'), 'existing lfs hook');
  const conflict = join(dir, 'other'); mkdirSync(conflict);
  writeFileSync(join(conflict, 'pre-commit'), 'do not replace');
  assert.throws(() => installHook(conflict), /已有|覆盖/);
  assert.equal(readFileSync(join(conflict, 'pre-commit'), 'utf8'), 'do not replace');
  assert.ok(existsSync(join(hooks, 'pre-commit')));
});
