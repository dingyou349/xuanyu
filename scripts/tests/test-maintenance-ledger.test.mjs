import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import test from 'node:test';
import { appendEvent, effectiveIssues, foldEvents, observationFromVitest, readEvents } from '../test-maintenance/ledger.mjs';

const root = resolve('.');
const context = { suite: 'web', root, source: 'runner', exitCode: 0, before: 'sha-a', after: 'sha-a' };
function report(status, name = '核心行为', file = 'web/tests/a.test.ts') {
  const fail = status === 'failed';
  return { success: !fail, numTotalTests: 1, numPassedTests: fail ? 0 : 1, numFailedTests: fail ? 1 : 0,
    numPendingTests: 0, numTodoTests: 0, testResults: [{ name: join(root, file), status: fail ? 'failed' : 'passed', message: '',
      assertionResults: [{ fullName: name, status, failureMessages: fail ? ['TestingLibraryElementError: Unable to find an element'] : [] }] }] };
}
function event(id, time, data, ctx = context) {
  return { version: 1, kind: 'run', id, at: `2026-11-14T00:00:0${time}.000Z`, ...observationFromVitest(data, ctx) };
}

test('事件保留文件与用例的实际耗时，未知耗时不伪造为零', () => {
  const data = report('passed');
  Object.assign(data.testResults[0], { startTime: 1000, endTime: 1025 });
  data.testResults[0].assertionResults[0].duration = 12;
  const result = observationFromVitest(data, context);
  assert.equal(result.suites[0].durationMs, 25);
  assert.equal(result.observations[0].durationMs, 12);
  assert.equal(observationFromVitest(report('passed'), context).suites[0].durationMs, undefined);
});

test('失败形成待办；局部运行、跳过和缺失不会关闭它，可靠复跑才可关闭并可重新打开', () => {
  const failed = event('one', 1, report('failed'), { ...context, exitCode: 1 });
  const unrelated = event('two', 2, report('passed', '其他行为', 'web/tests/b.test.ts'));
  let rows = foldEvents([failed, unrelated]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].state, 'open');
  assert.equal(rows[0].clue, '界面查找或状态');
  const passed = event('three', 3, report('passed'));
  rows = foldEvents([failed, unrelated, passed]);
  assert.equal(rows[0].state, 'resolved');
  assert.equal(rows[0].lastPassRun, 'three');
  const failedAgain = event('four', 4, report('failed'), { ...context, exitCode: 1 });
  rows = foldEvents([failed, passed, failedAgain]);
  assert.equal(rows[0].state, 'open');
  assert.equal(rows[0].reopenCount, 1);
});

test('输入变动、进程异常或外部报告不能自动关闭问题', () => {
  const failed = event('one', 1, report('failed'), { ...context, exitCode: 1 });
  const drifting = event('two', 2, report('passed'), { ...context, after: 'different' });
  const imported = event('three', 3, report('passed'), { ...context, source: 'external' });
  const badExit = event('four', 4, report('passed'), { ...context, exitCode: 1 });
  assert.equal(foldEvents([failed, drifting, imported, badExit])[0].state, 'open');
});

test('不可信的通过仍记录复跑时间供轮转，但不能关闭历史问题', () => {
  const failed = event('one', 1, report('failed'), { ...context, exitCode: 1 });
  const drifting = event('two', 2, report('passed'), { ...context, after: 'different' });
  const [issue] = foldEvents([failed, drifting]);
  assert.equal(issue.state, 'open');
  assert.equal(issue.lastObservedAt, drifting.at);
});

test('通过后的工作区输入变化使旧结论重新进入待复查', () => {
  const failed = event('one', 1, report('failed'), { ...context, exitCode: 1 });
  const passed = event('two', 2, report('passed'));
  assert.equal(effectiveIssues([failed, passed], 'sha-a')[0].state, 'resolved');
  assert.equal(effectiveIssues([failed, passed], 'sha-b')[0].state, 'stale');
  assert.equal(effectiveIssues([failed, passed], null)[0].state, 'stale');
});

test('同文件同名用例存在歧义，不因其中一个通过而关闭', () => {
  const input = report('failed');
  input.numTotalTests = 2;
  input.numPassedTests = 1;
  input.testResults[0].assertionResults.push({ fullName: '核心行为', status: 'passed', failureMessages: [] });
  const failed = event('one', 1, input, { ...context, exitCode: 1 });
  const passed = event('two', 2, report('passed'));
  const [issue] = foldEvents([failed, passed]);
  assert.equal(issue.ambiguous, true);
  assert.equal(issue.state, 'open');
});

test('跳过的用例进入待复核，只有真实执行通过才关闭', () => {
  const input = report('passed');
  input.numPassedTests = 0;
  input.numPendingTests = 1;
  input.testResults[0].assertionResults[0].status = 'skipped';
  const skipped = event('one', 1, input);
  assert.equal(skipped.context.reliable, false, 'all-skipped runs cannot certify execution');
  let [issue] = foldEvents([skipped]);
  assert.equal(issue.state, 'open');
  assert.equal(issue.clue, '用例未执行');
  [issue] = foldEvents([skipped, event('two', 2, report('passed'))]);
  assert.equal(issue.state, 'resolved');
});

test('人工归因或明确退役追加依据，后续失败重新打开', () => {
  const failed = event('one', 1, report('failed'), { ...context, exitCode: 1 });
  const issue = foldEvents([failed])[0];
  const review = { version: 1, kind: 'review', id: 'review', at: '2026-11-14T00:00:02.000Z',
    issueId: issue.id, category: 'retired', evidence: '需求已移除，变更单 ABC-42' };
  assert.equal(foldEvents([failed, review])[0].state, 'retired');
  assert.equal(foldEvents([failed, review, event('three', 3, report('failed'), { ...context, exitCode: 1 })])[0].state, 'open');
});

test('盘点事件不会改变已有失败的状态', () => {
  const failed = event('one', 1, report('failed'), { ...context, exitCode: 1 });
  const scan = { version: 1, kind: 'scan', id: 'scan', at: '2026-11-14T00:00:02.000Z',
    inventory: { items: [], inaccessible: [] }, plan: { web: { mode: 'none' } }, staged: true };
  assert.equal(foldEvents([failed, scan])[0].state, 'open');
});

test('持久事件不可覆盖，损坏的事件必须报错', (t) => {
  const rootDir = mkdtempSync(join(tmpdir(), 'xuanyu-ledger-'));
  t.after(() => {
    assert.equal(realpathSync(rootDir), rootDir);
    assert.ok(!relative(realpathSync(tmpdir()), rootDir).startsWith('..'));
    rmSync(rootDir, { recursive: true });
  });
  const run = event('one', 1, report('failed'), { ...context, exitCode: 1 });
  appendEvent(rootDir, run);
  assert.equal(readEvents(rootDir).length, 1);
  assert.throws(() => appendEvent(rootDir, run), /EEXIST|存在/);
  writeFileSync(join(rootDir, 'events', 'event-corrupt.json'), 'not json');
  assert.throws(() => readEvents(rootDir), /损坏|无效/);
});
