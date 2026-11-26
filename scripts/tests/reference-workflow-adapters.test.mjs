import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), 'horosa-reference-process-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
  mkdirSync(join(cwd, 'report'));
  return { cwd, outputDir: join(cwd, 'report'), file(name, content) { writeFileSync(join(cwd, name), content); return name; } };
}

test('Node reporter counts real nested tests, a failure and a skip without counting the suite twice', async (t) => {
  const f = fixture(t);
  const file = f.file('node.test.mjs', `import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
describe('nested', () => {
  test('passes', () => assert.equal(1, 1));
  test('fails', () => assert.equal(1, 2));
  test.skip('not available', () => {});
});\n`);
  const { runNodeSuite } = await import('../reference-test-workflow/adapters/node.mjs');
  const result = await runNodeSuite({ root, ...f, files: [file], timeoutMs: 15000 });
  assert.notEqual(result.status, 'passed');
  assert.deepEqual(result.counts, { collected: 3, passed: 1, failed: 1, skipped: 1, todo: 0, cancelled: 0 }, JSON.stringify(result.diagnostics));
  assert.notEqual(result.process.exitCode, 0);
  assert.ok(result.cases.some(({ name, status }) => name === 'fails' && status === 'failed'));
});

test('a real all-skipped Node suite is not a successful gate', async (t) => {
  const f = fixture(t);
  const file = f.file('skip.test.mjs', `import { test } from 'node:test'; test.skip('one', () => {}); test.skip('two', () => {});\n`);
  const { runNodeSuite } = await import('../reference-test-workflow/adapters/node.mjs');
  const result = await runNodeSuite({ root, ...f, files: [file], timeoutMs: 15000 });
  assert.notEqual(result.status, 'passed');
  assert.equal(result.counts?.collected, 2, JSON.stringify(result.diagnostics));
  assert.equal(result.counts.skipped, 2);
  assert.equal(result.process.exitCode, 0);
});

test('Node timeout remains a timeout even without a final reporter event', { timeout: 12000 }, async (t) => {
  const f = fixture(t);
  const file = f.file('hang.test.mjs', `import { test } from 'node:test'; test('hangs', async () => { setInterval(() => {}, 100); await new Promise(() => {}); });\n`);
  const { runNodeSuite } = await import('../reference-test-workflow/adapters/node.mjs');
  const result = await runNodeSuite({ root, ...f, files: [file], timeoutMs: 800 });
  assert.notEqual(result.status, 'passed');
  assert.equal(result.process.timedOut, true, JSON.stringify(result.diagnostics));
  if (process.platform === 'win32') {
    assert.equal(result.process.cleanupConfirmed, true, result.process.cleanupError);
    assert.throws(() => process.kill(result.process.supervisorPid, 0), { code: 'ESRCH' });
  }
});

test('Python unittest records real success, failure and skip with UTF-8 diagnostics', async (t) => {
  const f = fixture(t);
  const file = f.file('test_case.py', `import unittest
class Cases(unittest.TestCase):
    def test_ok(self): self.assertEqual(1, 1)
    def test_fail(self): self.assertEqual('实测', '其他')
    @unittest.skip('not available')
    def test_skip(self): pass
`);
  const { runPythonSuite } = await import('../reference-test-workflow/adapters/python.mjs');
  const result = await runPythonSuite({ root, ...f, files: [file], timeoutMs: 15000 });
  assert.notEqual(result.status, 'passed');
  assert.deepEqual(result.counts, { collected: 3, passed: 1, failed: 1, skipped: 1, todo: 0, cancelled: 0 });
  assert.notEqual(result.process.exitCode, 0);
  assert.ok(result.cases.some(({ name, status }) => name.includes('test_fail') && status === 'failed'));
});

test('a real all-skipped Python suite cannot pass and a loader error is retained', async (t) => {
  const f = fixture(t);
  const skipped = f.file('test_skip.py', `import unittest
class Cases(unittest.TestCase):
    @unittest.skip('not available')
    def test_one(self): pass
    @unittest.skip('not available')
    def test_two(self): pass
`);
  const { runPythonSuite } = await import('../reference-test-workflow/adapters/python.mjs');
  const result = await runPythonSuite({ root, ...f, files: [skipped], timeoutMs: 15000 });
  assert.notEqual(result.status, 'passed');
  assert.equal(result.counts.collected, 2);
  assert.equal(result.counts.skipped, 2);
  assert.equal(result.process.exitCode, 0);

  const broken = f.file('test_broken.py', 'import module_that_does_not_exist_for_horosa_test\n');
  mkdirSync(join(f.cwd, 'report-broken'));
  const error = await runPythonSuite({ root, cwd: f.cwd, outputDir: join(f.cwd, 'report-broken'), files: [broken], timeoutMs: 15000 });
  assert.notEqual(error.status, 'passed');
  assert.ok(error.diagnostics.some((item) => String(item).includes('module_that_does_not_exist_for_horosa_test')));
});
