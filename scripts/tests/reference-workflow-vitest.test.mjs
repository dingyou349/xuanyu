import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const root = process.cwd();
const webFile = join(root, 'web/tests/calendar.test.ts');
const base = () => ({ success: true, numTotalTests: 3, numPassedTests: 2, numFailedTests: 0, numPendingTests: 1, numTodoTests: 0,
  testResults: [{ name: webFile, status: 'passed', assertionResults: [
    { fullName: 'matrix 1', status: 'passed' }, { fullName: 'matrix 2', status: 'passed' },
    { fullName: 'not available', status: 'skipped' },
  ] }] });

test('Vitest counts expanded cases and exposes skipped tests, not just files', async () => {
  const { normalizeVitestReport } = await import('../reference-test-workflow/adapters/vitest.mjs');
  const result = normalizeVitestReport({ root, report: base(), planned: ['web/tests/calendar.test.ts'], process: { exitCode: 0, finished: true } });
  assert.equal(result.status, 'passed');
  assert.deepEqual(result.counts, { collected: 3, passed: 2, failed: 0, skipped: 1, todo: 0, cancelled: 0 });
  assert.ok(result.cases.some(item => item.name === 'not available' && item.status === 'skipped'));
});

test('Vitest missing files, all skips, invalid counts and process failure are not green', async () => {
  const { normalizeVitestReport } = await import('../reference-test-workflow/adapters/vitest.mjs');
  for (const input of [
    { report: base(), planned: ['web/tests/calendar.test.ts', 'web/tests/missing.test.ts'], process: { exitCode: 0, finished: true } },
    { report: { ...base(), numPassedTests: 0, numPendingTests: 3, testResults: [{ ...base().testResults[0], assertionResults: base().testResults[0].assertionResults.map(x => ({ ...x, status: 'skipped' })) }] }, planned: ['web/tests/calendar.test.ts'], process: { exitCode: 0, finished: true } },
    { report: { ...base(), testResults: [{ ...base().testResults[0], assertionResults: base().testResults[0].assertionResults.map(x => x.status === 'skipped' ? { ...x, status: 'pending' } : x) }] }, planned: ['web/tests/calendar.test.ts'], process: { exitCode: 0, finished: true } },
    { report: { ...base(), numTotalTests: 4 }, planned: ['web/tests/calendar.test.ts'], process: { exitCode: 0, finished: true } },
    { report: base(), planned: ['web/tests/calendar.test.ts'], process: { exitCode: 9, finished: true } },
    { report: base(), planned: ['web/tests/calendar.test.ts'], process: { exitCode: null, finished: false, timedOut: true } },
  ]) {
    const result = normalizeVitestReport({ root, ...input });
    assert.notEqual(result.status, 'passed');
  }
});

test('Vitest file loading failures remain failures even when there are no case records', async () => {
  const { normalizeVitestReport } = await import('../reference-test-workflow/adapters/vitest.mjs');
  const report = { success: false, numTotalTests: 0, numPassedTests: 0, numFailedTests: 0, numPendingTests: 0,
    testResults: [{ name: webFile, status: 'failed', message: 'module not found', assertionResults: [] }] };
  const result = normalizeVitestReport({ root, report, planned: ['web/tests/calendar.test.ts'], process: { exitCode: 1, finished: true } });
  assert.equal(result.status, 'failed');
  assert.ok(result.diagnostics.some(item => String(item).includes('module not found')));
});

test('a real Vitest subprocess reports parameterized cases, skip and all-skipped suites', async (t) => {
  const { runVitestCommand } = await import('../reference-test-workflow/adapters/vitest.mjs');
  const cwd = mkdtempSync(join(tmpdir(), 'horosa-reference-vitest-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  const run = (name, body) => {
    const file = `${name}.test.ts`, outputDir = join(cwd, name); mkdirSync(outputDir);
    writeFileSync(join(cwd, file), body);
    const command = { executable: process.execPath, cwd,
      args: [join(root, 'web/node_modules/vitest/vitest.mjs'), 'run', '--globals', '--reporter=json',
        `--outputFile.json=${join(outputDir, 'vitest.json')}`, '--no-allowOnly', file],
      env: { ...process.env, NODE_TEST_CONTEXT: '' } };
    return runVitestCommand({ root: cwd, toolRoot: root, command, outputDir, files: [file], timeoutMs: 60000 });
  };
  const result = await run('matrix', 'test.each([1, 2])("case %s", n => expect(n).toBeGreaterThan(0)); test.skip("later", () => {});');
  assert.equal(result.status, 'passed', JSON.stringify(result.diagnostics));
  assert.deepEqual(result.counts, { collected: 3, passed: 2, failed: 0, skipped: 1, todo: 0, cancelled: 0 });
  const skipped = await run('skip', 'test.skip("not available", () => {});');
  assert.notEqual(skipped.status, 'passed');
  assert.equal(skipped.counts?.skipped, 1);
});
