import test from 'node:test';
import assert from 'node:assert/strict';

// libtest's stable output is paired with Cargo's ordered stderr target headers.
// The fixture deliberately includes a zero-test doctest target.
const targets = `     Running unittests src\\lib.rs (target\\debug\\deps\\demo-123.exe)
   Doc-tests demo
`;
const listing = `alpha::works: test
alpha::diagnostic: test

2 tests, 0 benchmarks
0 tests, 0 benchmarks
`;
const execution = `
running 2 tests
test alpha::works ... ok
test alpha::diagnostic ... ignored, 临时诊断

test result: ok. 1 passed; 0 failed; 1 ignored; 0 measured; 0 filtered out; finished in 0.01s

running 0 tests

test result: ok. 0 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.00s
`;

test('Rust result preserves test and doctest targets, real counts and ignored case reasons', async () => {
  const { analyzeCargoRuns } = await import('../reference-test-workflow/adapters/rust.mjs');
  const result = analyzeCargoRuns({
    list: { stdout: listing, stderr: targets, exitCode: 0, finished: true },
    run: { stdout: execution, stderr: targets, exitCode: 0, finished: true },
  });
  assert.equal(result.ok, true, JSON.stringify(result.issues));
  assert.deepEqual(result.counts, { collected: 2, passed: 1, failed: 0, skipped: 1, todo: 0, cancelled: 0 });
  assert.equal(result.targets.length, 2);
  assert.ok(result.cases.some(item => item.name === 'alpha::diagnostic' && item.status === 'skipped' && item.reason === '临时诊断'));
});

test('Rust listing and execution must contain the same targets and expanded cases', async () => {
  const { analyzeCargoRuns } = await import('../reference-test-workflow/adapters/rust.mjs');
  const validRun = { stdout: execution, stderr: targets, exitCode: 0, finished: true };
  for (const change of [
    { list: { stdout: listing, stderr: targets }, run: { ...validRun, stderr: targets.replace('   Doc-tests demo\n', '') } },
    { list: { stdout: listing.replace('alpha::works', 'alpha::different'), stderr: targets }, run: validRun },
    { list: { stdout: listing, stderr: targets }, run: { ...validRun, stdout: execution.slice(0, execution.lastIndexOf('test result:')) } },
  ]) {
    const result = analyzeCargoRuns({ list: { exitCode: 0, finished: true, ...change.list }, run: change.run });
    assert.equal(result.ok, false, JSON.stringify(result));
  }
});

test('all ignored tests, a failing exit code and an interrupted Cargo process cannot pass', async () => {
  const { analyzeCargoRuns } = await import('../reference-test-workflow/adapters/rust.mjs');
  const allIgnored = execution.replace('test alpha::works ... ok', 'test alpha::works ... ignored, reason')
    .replace('1 passed; 0 failed; 1 ignored;', '0 passed; 0 failed; 2 ignored;');
  for (const run of [
    { stdout: allIgnored, stderr: targets, exitCode: 0, finished: true },
    { stdout: execution, stderr: targets, exitCode: 1, finished: true },
    { stdout: execution, stderr: targets, exitCode: null, finished: false },
  ]) {
    const result = analyzeCargoRuns({ list: { stdout: listing, stderr: targets, exitCode: 0, finished: true }, run });
    assert.equal(result.ok, false);
  }
});

test('a completed failing Cargo run retains passed, failed and skipped case evidence', async () => {
  const { analyzeCargoRuns } = await import('../reference-test-workflow/adapters/rust.mjs');
  const failedExecution = execution.replace('test alpha::works ... ok', 'test alpha::works ... FAILED')
    .replace('test alpha::diagnostic ... ignored, 临时诊断', 'test alpha::diagnostic ... ok')
    .replace('test result: ok. 1 passed; 0 failed; 1 ignored;', 'test result: FAILED. 1 passed; 1 failed; 0 ignored;');
  const result = analyzeCargoRuns({ list: { stdout: listing, stderr: targets, exitCode: 0, finished: true },
    run: { stdout: failedExecution, stderr: targets, exitCode: 1, finished: true } });
  assert.equal(result.ok, false);
  assert.deepEqual(result.counts, { collected: 2, passed: 1, failed: 1, skipped: 0, todo: 0, cancelled: 0 });
  assert.ok(result.cases.some(item => item.name === 'alpha::works' && item.status === 'failed'));
  assert.ok(result.cases.some(item => item.name === 'alpha::diagnostic' && item.status === 'passed'));
  assert.equal(result.targets.length, 2);
});

test('an interrupted Cargo run preserves fully completed targets and marks the remaining run incomplete', async () => {
  const { analyzeCargoRuns } = await import('../reference-test-workflow/adapters/rust.mjs');
  const truncated = execution.slice(0, execution.lastIndexOf('test result:'));
  const result = analyzeCargoRuns({ list: { stdout: listing, stderr: targets, exitCode: 0, finished: true },
    run: { stdout: truncated, stderr: targets, exitCode: null, finished: false } });
  assert.equal(result.ok, false);
  assert.equal(result.incomplete, true);
  assert.deepEqual(result.counts, { collected: 2, passed: 1, failed: 0, skipped: 1, todo: 0, cancelled: 0 });
  assert.equal(result.targets.length, 1);
  assert.equal(result.cases.length, 2);
});

test('Cargo uses the existing target directory with incremental compilation off and tests serial', async () => {
  const { cargoExecutionEnvironment } = await import('../reference-test-workflow/adapters/rust.mjs');
  const env = cargoExecutionEnvironment({ root: process.cwd(), base: { RUST_TEST_THREADS: '8', CARGO_INCREMENTAL: '1' } });
  assert.equal(env.RUST_TEST_THREADS, '1');
  assert.equal(env.CARGO_INCREMENTAL, '0');
  assert.match(env.CARGO_TARGET_DIR, /[\\/]target$/);
});
