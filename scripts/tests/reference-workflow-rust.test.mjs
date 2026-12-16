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

test('technique compilation selects only the requested library test artifact', async () => {
  const { selectTechniqueExecutable } = await import('../reference-test-workflow/adapters/rust-techniques.mjs');
  const artifact = { reason: 'compiler-artifact', target: { name: 'xuanyu_service', kind: ['lib'] },
    profile: { test: true }, executable: '/target/xuanyu-service-test' };
  const rows = [
    { ...artifact, profile: { test: false } },
    { ...artifact, target: { name: 'dependency', kind: ['lib'] } },
    { ...artifact, target: { name: 'xuanyu_service', kind: ['bin'] } }, artifact,
  ];
  assert.equal(selectTechniqueExecutable(rows.map(value => JSON.stringify(value)).join('\n'), 'xuanyu-service'), artifact.executable);
  assert.throws(() => selectTechniqueExecutable('', 'xuanyu-service'), /exactly one/);
  assert.throws(() => selectTechniqueExecutable([artifact, { ...artifact, executable: '/target/other' }]
    .map(value => JSON.stringify(value)).join('\n'), 'xuanyu-service'), /exactly one/);
});

test('parallel Rust techniques require the exact test and every expected final response', async () => {
  const { analyzeTechniqueProcess } = await import('../reference-test-workflow/adapters/rust-techniques.mjs');
  const group = { testName: 'reference::chart', action: 'chart', expectedCases: 2 };
  const process = { finished: true, exitCode: 0 };
  const stdout = 'running 1 test\ntest reference::chart ... ok\n' +
    'test result: ok. 1 passed; 0 failed; 0 ignored; 0 measured; 150 filtered out; finished in 1.2s\n';
  const stderr = 'Chart/predict chart: 0 differences / 4 responses in 1.2s\n';
  const args = { group, process, stdout, stderr };
  assert.equal(analyzeTechniqueProcess(args).status, 'passed');
  for (const change of [
    { stdout: stdout.replace('reference::chart', 'reference::other') },
    { stdout: stdout.replace('running 1 test', 'running 0 tests') },
    { stdout: stdout.replace(' ... ok', ' ... ignored').replace('1 passed; 0 failed; 0 ignored', '0 passed; 0 failed; 1 ignored') },
    { stderr: stderr.replace('4 responses', '2 responses') },
    { stderr: '' }, { stdout: stdout.slice(0, stdout.indexOf('test result:')) },
    { process: { finished: false, exitCode: 0 } }, { process: { finished: true, exitCode: 101 } },
  ]) assert.equal(analyzeTechniqueProcess({ ...args, ...change }).status, 'invalid');
  const failed = analyzeTechniqueProcess({ ...args,
    process: { finished: true, exitCode: 101 },
    stdout: stdout.replace(' ... ok', ' ... FAILED').replace('result: ok. 1 passed; 0 failed', 'result: FAILED. 0 passed; 1 failed'),
    stderr: stderr.replace('0 differences', '2 differences'),
  });
  assert.equal(failed.status, 'failed'); assert.equal(failed.complete, true);
  assert.equal(failed.responses, 4); assert.equal(failed.differences, 2);
});

test('Rust technique processes run concurrently within the bound and preserve failures and plan order', async () => {
  const { runBoundedTechniqueGroups } = await import('../reference-test-workflow/adapters/rust-techniques.mjs');
  const pending = [], started = [], groups = Array.from({ length: 7 }, (_, index) => ({ id: `group-${index}` }));
  let active = 0, peak = 0;
  const run = runBoundedTechniqueGroups(groups, 4, async group => {
    started.push(group.id); peak = Math.max(peak, ++active);
    await new Promise(resolve => pending.push(resolve)); active--;
    if (group.id === 'group-2') throw Error('process interrupted');
    return { ...group, status: group.id === 'group-3' ? 'failed' : 'passed', complete: true };
  });
  assert.deepEqual(started, groups.slice(0, 4).map(group => group.id));
  for (let index = 0; index < groups.length; index++) {
    assert.ok(pending.length); pending.pop()();
    await new Promise(resolve => setImmediate(resolve));
  }
  const results = await run;
  assert.equal(peak, 4); assert.equal(active, 0);
  assert.deepEqual(results.map(result => result.id), groups.map(group => group.id));
  assert.equal(results[2].status, 'invalid'); assert.match(results[2].error, /interrupted/);
  assert.equal(results[3].status, 'failed');
  assert.equal(results.at(-1).status, 'passed');
});

test('Rust technique plans reject duplicate identities and invalid concurrency before compilation', async () => {
  const { validateTechniquePlan } = await import('../reference-test-workflow/adapters/rust-techniques.mjs');
  const plan = { version: 1, package: 'xuanyu-service', concurrency: 4, timeoutMs: 300000,
    inputs: ['Cargo.lock'], groups: [{ id: 'chart', testName: 'reference::chart', action: 'chart', expectedCases: 2 }] };
  validateTechniquePlan(plan);
  validateTechniquePlan({ ...plan, groups: [{ ...plan.groups[0], action: 'predict/pd3d' }] });
  for (const change of [{ concurrency: 0 }, { concurrency: 17 }, { concurrency: 1.5 },
    { groups: [...plan.groups, ...plan.groups] }, { inputs: [] },
    { groups: [{ ...plan.groups[0], expectedCases: 0 }] }, { groups: [{ ...plan.groups[0], testName: '' }] }]) {
    assert.throws(() => validateTechniquePlan({ ...plan, ...change }), /Invalid|duplicate/);
  }
});

test('parallel Rust preparation preserves the Windows Path and its Python/Cargo search directories', async () => {
  const { rustTechniqueEnvironment } = await import('../reference-test-workflow/adapters/rust-techniques.mjs');
  for (const key of ['Path', 'PATH']) {
    const env = rustTechniqueEnvironment({ root: process.cwd(), base: { [key]: 'C:\\Python;C:\\Cargo' }, platform: 'win32' });
    assert.deepEqual(Object.keys(env).filter(name => name.toLowerCase() === 'path'), [key]);
    assert.ok(env[key].endsWith(';C:\\Python;C:\\Cargo'));
    assert.equal(env.CARGO_INCREMENTAL, '0');
  }
});
