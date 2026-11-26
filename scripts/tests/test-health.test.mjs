import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { clue } from '../test-health.mjs';

const repo = resolve(fileURLToPath(new URL('../..', import.meta.url)));
const script = join(repo, 'scripts', 'test-health.mjs');

function withReport(report, check, extraArgs = []) {
  const dir = mkdtempSync(join(tmpdir(), 'horosa-health-test-'));
  const file = join(dir, 'result.json');
  try {
    writeFileSync(file, typeof report === 'string' ? report : JSON.stringify(report));
    const result = spawnSync(process.execPath, [script, '--report', file, ...extraArgs], { cwd: repo, encoding: 'utf8' });
    check(result);
  } finally {
    unlinkSync(file);
    rmdirSync(dir);
  }
}

const emptyCounts = { numTotalTests: 0, numPassedTests: 0, numFailedTests: 0, numPendingTests: 0, numTodoTests: 0 };

test('不会把 runWithTimeout 等函数名误报成超时', () => {
  assert.equal(clue('AssertionError: expected hash A to be B\n at runWithTimeout (runner.ts:10:2)'), '断言不符');
  assert.equal(clue('AssertionError: expected 1 to be 2\n at case (web/tests/timeout.test.ts:10:2)'), '断言不符');
  assert.equal(clue('Error: Test timed out in 30000ms'), '超时或异步等待');
  assert.equal(clue('TimeoutError: waiting for response'), '超时或异步等待');
});

test('汇总失败线索但不把界面查找问题断言为过期测试', () => {
  const report = {
    ...emptyCounts, success: false, numTotalTests: 4, numPassedTests: 1, numFailedTests: 2, numPendingTests: 1,
    testResults: [
      { name: join(repo, 'web', 'tests', 'sample.test.tsx'), status: 'failed', message: '', assertionResults: [
        { fullName: '页面入口', status: 'failed', failureMessages: ['TestingLibraryElementError: Unable to find an element with the text: 旧标题'] },
        { fullName: '服务替身', status: 'failed', failureMessages: ['[vitest] No "isTauri" export is defined on the mock'] },
        { fullName: '正常用例', status: 'passed', failureMessages: [] },
        { fullName: '需要外部服务', status: 'pending', failureMessages: [] },
      ] },
      { name: join(repo, 'web', 'tests', 'load.test.ts'), status: 'failed', message: 'Failed to resolve import "./retired"', assertionResults: [] },
    ],
  };
  withReport(report, ({ status, stdout }) => {
    assert.equal(status, 1);
    assert.match(stdout, /范围：外部报告（范围由生成命令决定）/);
    assert.match(stdout, /通过 1.*失败 2.*跳过 1/);
    assert.match(stdout, /界面查找或状态/);
    assert.match(stdout, /测试替身不完整/);
    assert.match(stdout, /导入或依赖缺失/);
    assert.match(stdout, /线索，不是结论/);
    assert.match(stdout, /需要外部服务/);
  });
});

test('外部报告需提供进程退出码才能确认通过', () => {
  const report = { ...emptyCounts, success: true, numTotalTests: 1, numPassedTests: 1,
    testResults: [{ name: join(repo, 'web', 'tests', 'sample.test.ts'), status: 'passed', message: '',
      assertionResults: [{ fullName: '正常用例', status: 'passed', failureMessages: [] }] }],
  };
  withReport(report, ({ status, stdout }) => {
    assert.equal(status, 1);
    assert.match(stdout, /未提供.*退出码/);
  });
  withReport(report, ({ status, stdout }) => {
    assert.equal(status, 0);
    assert.match(stdout, /通过 1.*失败 0/);
  }, ['--exit-code', '0']);
  withReport(report, ({ status, stdout }) => {
    assert.equal(status, 1);
    assert.match(stdout, /进程未成功结束/);
  }, ['--exit-code', '1']);
});

test('测试框架失败或空结果不能显示为通过', () => {
  withReport({ ...emptyCounts, success: false, testResults: [] }, ({ status, stdout }) => {
    assert.equal(status, 1);
    assert.match(stdout, /没有可确认的测试用例|框架或未处理错误/);
  });
  withReport({ ...emptyCounts, success: true, testResults: [] }, ({ status, stdout }) => {
    assert.equal(status, 1);
    assert.match(stdout, /没有可确认的测试用例/);
  });
  withReport({ ...emptyCounts, success: true, numTotalTests: 1, numPendingTests: 1,
    testResults: [{ name: 'skipped.test.ts', status: 'passed', message: '',
      assertionResults: [{ fullName: '未执行的用例', status: 'pending', failureMessages: [] }] }],
  }, ({ status, stdout }) => {
    assert.equal(status, 1);
    assert.match(stdout, /没有可确认的测试用例/);
  });
  withReport({ ...emptyCounts, success: true, numTotalTests: 1, numPassedTests: 1, testResults: [] }, ({ status, stdout }) => {
    assert.equal(status, 1);
    assert.match(stdout, /用例明细与计数不一致/);
  }, ['--exit-code', '0']);
  withReport({ ...emptyCounts, success: true, numTotalTests: 2, numPassedTests: 1, numPendingTests: 1,
    testResults: [{ name: 'unfinished.test.ts', status: 'passed', assertionResults: [
      { fullName: '已通过', status: 'passed', failureMessages: [] },
      { fullName: '仍在运行', status: 'pending', failureMessages: [] },
    ] }],
  }, ({ status, stdout }) => {
    assert.equal(status, 1);
    assert.match(stdout, /未完成/);
  }, ['--exit-code', '0']);
});

test('报告损坏或字段不完整时以非零状态报错', () => {
  for (const report of ['not-json', { success: true, testResults: [] }]) {
    withReport(report, ({ status, stderr }) => {
      assert.notEqual(status, 0);
      assert.match(stderr, /报告.*无效|读取.*失败/);
    });
  }
});

test('不允许无意启动全量或传入更新快照等额外参数', () => {
  for (const args of [[], ['--full', '--update'], ['--', 'tests/sample.test.ts', '--update'], ['--full', '--exit-code', '0']]) {
    const result = spawnSync(process.execPath, [script, ...args], { cwd: repo, encoding: 'utf8' });
    assert.equal(result.status, 2);
  }
});

test('保存完整摘要并标明摘要生成时的工作区状态', () => {
  const dir = mkdtempSync(join(tmpdir(), 'horosa-health-save-'));
  const file = join(dir, 'report.json');
  const output = join(dir, 'summary.json');
  try {
    writeFileSync(file, JSON.stringify({ ...emptyCounts, success: false, numTotalTests: 2, numFailedTests: 1, numPendingTests: 1,
      testResults: [{ name: 'sample.test.ts', status: 'failed', message: '', assertionResults: [
        { fullName: '界面入口', status: 'failed', failureMessages: ['TestingLibraryElementError: Unable to find an element'] },
        { fullName: '暂未执行', status: 'skipped', failureMessages: [] },
      ] }],
    }));
    const result = spawnSync(process.execPath, [script, '--report', file, '--exit-code', '1', '--save', output], { cwd: repo, encoding: 'utf8' });
    assert.equal(result.status, 1);
    const saved = JSON.parse(readFileSync(output, 'utf8'));
    assert.equal(saved.counts.failed, 1);
    assert.equal(saved.failures[0].test, '界面入口');
    assert.equal(saved.notRun[0].test, '暂未执行');
    assert.equal(saved.vitestProcessStatus, 1);
    assert.ok(saved.generatedAt);
    assert.ok(Object.hasOwn(saved.summaryGitState, 'head'));
  } finally {
    unlinkSync(file);
    if (existsSync(output)) unlinkSync(output);
    rmdirSync(dir);
  }
});

test('保存摘要时不覆盖已有文件', () => {
  const dir = mkdtempSync(join(tmpdir(), 'horosa-health-save-'));
  const file = join(dir, 'report.json');
  const output = join(dir, 'existing.json');
  try {
    writeFileSync(file, JSON.stringify({ ...emptyCounts, success: true, numTotalTests: 1, numPassedTests: 1,
      testResults: [{ name: 'sample.test.ts', status: 'passed', message: '', assertionResults: [
        { fullName: '示例', status: 'passed', failureMessages: [] },
      ] }],
    }));
    writeFileSync(output, 'keep');
    const result = spawnSync(process.execPath, [script, '--report', file, '--save', output], { cwd: repo, encoding: 'utf8' });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /已存在|不能覆盖/);
    assert.equal(readFileSync(output, 'utf8'), 'keep');
  } finally {
    unlinkSync(file);
    unlinkSync(output);
    rmdirSync(dir);
  }
});
