import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const testGate = (id, profiles = ['base', 'full']) => ({ id, kind: 'test', profiles });
const counts = (overrides = {}) => ({ collected: 1, passed: 1, failed: 0, skipped: 0, todo: 0, cancelled: 0, ...overrides });
const success = (id, count = counts()) => ({
  id, status: 'passed', counts: count, process: { exitCode: 0, signal: null, timedOut: false, finished: true },
});

test('base reports unselected integration doors, full cannot pass when one is blocked', async () => {
  const { summarizeProfile } = await import('../reference-test-workflow/report.mjs');
  const gates = [testGate('core'), testGate('postgres', ['full'])];
  const base = summarizeProfile({ profile: 'base', gates, results: [success('core')] });
  assert.equal(base.exitCode, 0);
  assert.equal(base.status, 'passed');
  assert.equal(base.gates.find(({ id }) => id === 'postgres').status, 'not_run');

  const full = summarizeProfile({ profile: 'full', gates, results: [
    success('core'), { id: 'postgres', status: 'blocked', reason: 'dedicated database unavailable', counts: null, process: null },
  ] });
  assert.notEqual(full.exitCode, 0);
  assert.equal(full.gates.find(({ id }) => id === 'core').status, 'passed');
  assert.equal(full.gates.find(({ id }) => id === 'postgres').status, 'blocked');
});

test('a success-shaped report cannot override empty, all-skipped, inconsistent or interrupted execution', async () => {
  const { summarizeProfile } = await import('../reference-test-workflow/report.mjs');
  const gates = [testGate('suite')];
  for (const result of [
    success('suite', counts({ collected: 0, passed: 0 })),
    success('suite', counts({ collected: 2, passed: 0, skipped: 2 })),
    success('suite', counts({ collected: 3, passed: 1, failed: 0, skipped: 0 })),
    { ...success('suite'), process: { exitCode: 9, signal: null, timedOut: false, finished: true } },
    { ...success('suite'), process: { exitCode: null, signal: 'SIGTERM', timedOut: true, finished: false } },
  ]) {
    const summary = summarizeProfile({ profile: 'full', gates, results: [result] });
    assert.notEqual(summary.exitCode, 0, JSON.stringify(result));
    assert.notEqual(summary.gates[0].status, 'passed', JSON.stringify(result));
  }
});

test('a missing required gate and a selected-only run cannot claim full verification', async () => {
  const { summarizeProfile } = await import('../reference-test-workflow/report.mjs');
  const gates = [testGate('a'), testGate('b')];
  const missing = summarizeProfile({ profile: 'full', gates, results: [success('a')] });
  assert.notEqual(missing.exitCode, 0);
  assert.notEqual(missing.gates.find(({ id }) => id === 'b').status, 'passed');

  const scoped = summarizeProfile({ profile: 'full', gates, results: [success('a')], selected: ['a'] });
  assert.equal(scoped.scope, 'scoped');
  assert.notEqual(scoped.status, 'full_passed');
});

test('static checks have no invented test counts and skips remain visible', async () => {
  const { summarizeProfile } = await import('../reference-test-workflow/report.mjs');
  const gates = [{ id: 'types', kind: 'check', profiles: ['base', 'full'] }, testGate('unit')];
  const check = { ...success('types'), counts: null };
  const unit = success('unit', counts({ collected: 2, passed: 1, skipped: 1 }));
  const base = summarizeProfile({ profile: 'base', gates, results: [check, unit] });
  assert.equal(base.gates.find(({ id }) => id === 'types').counts, null);
  assert.equal(base.gates.find(({ id }) => id === 'unit').counts.skipped, 1);
  const full = summarizeProfile({ profile: 'full', gates, results: [check, unit] });
  assert.notEqual(full.exitCode, 0);
});

test('full final-response coverage requires each registered source and case; scoped replay retains its own result', async () => {
  const { summarizeProfile } = await import('../reference-test-workflow/report.mjs');
  const requirements = [
    { sourceKind: 'java-direct', suite: 'jdn', id: 'D1' },
    { sourceKind: 'pc-bff', suite: 'pc-analysis-bff', id: 'factory-default' },
  ];
  const gates = [{ ...testGate('reference-final', ['full']), requiredCoverage: requirements }];
  const partial = { ...success('reference-final'), coverage: [{ ...requirements[0], status: 'passed' }] };
  const full = summarizeProfile({ profile: 'full', gates, results: [partial] });
  assert.equal(full.exitCode, 1);
  assert.equal(full.gates[0].status, 'blocked');
  assert.deepEqual(full.gates[0].missingCoverage, [requirements[1]]);
  const scoped = summarizeProfile({ profile: 'full', gates, results: [partial], selected: ['reference-final'] });
  assert.equal(scoped.scope, 'scoped');
  assert.equal(scoped.status, 'passed');
  const wrongSource = { ...partial, coverage: [...partial.coverage, { ...requirements[1], sourceKind: 'java-direct', status: 'passed' }] };
  assert.equal(summarizeProfile({ profile: 'full', gates, results: [wrongSource] }).exitCode, 1);
  const all = { ...partial, counts: counts({ collected: 2, passed: 2 }),
    coverage: requirements.map(item => ({ ...item, status: 'passed' })) };
  assert.equal(summarizeProfile({ profile: 'full', gates, results: [all] }).exitCode, 0);
});

test('the registered final coverage requires the 61 current Java observations, including every analysis case', async () => {
  const { summarizeProfile } = await import('../reference-test-workflow/report.mjs');
  const { validateFinalRecording } = await import('../reference-test-workflow/adapters/reference-final.mjs');
  const manifest = JSON.parse(readFileSync('scripts/reference-test-workflow/manifest.json', 'utf8'));
  const gate = manifest.suites.find(item => item.id === 'reference-final');
  assert.ok(gate);
  const requirements = gate.requiredCoverage;
  assert.equal(requirements.length, 61);
  const identity = item => `${item.sourceKind}\0${item.suite}\0${item.id}`;
  assert.equal(new Set(requirements.map(identity)).size, 61);
  const suites = [
    ['jdn', 13], ['astrology-old-input-to-java', 25],
    ['historical-astrology-old-input-to-java', 14], ['pc-analysis-original-params-to-java', 9],
  ];
  for (const [suite, total] of suites) {
    assert.equal(requirements.filter(item => item.suite === suite && item.sourceKind === 'java-direct').length, total, suite);
  }

  const mapping = JSON.parse(readFileSync('scripts/reference-test-workflow/mappings/pc-java-analysis.json', 'utf8'));
  assert.equal(mapping.length, 9);
  for (const item of mapping) {
    assert.equal(item.sourceKind, 'java-direct');
    assert.equal(item.suite, 'pc-analysis-original-params-to-java');
  }
  const expected = mapping.map(identity).sort();
  assert.equal(new Set(expected).size, 9);
  const analysis = requirements.filter(item => item.suite === 'pc-analysis-original-params-to-java');
  assert.deepEqual(analysis.map(identity).sort(), expected);
  const recording = validateFinalRecording({
    text: readFileSync('rust/xuanyu-contract/test-data/reference-final-jdn-pc-analysis-astrology.jsonl', 'utf8'),
    expectedSha256: '2c4beb72aaf8eefe87434f1ca1b66164aa0855a56e76ea3081e3f8fd04661701',
  });
  assert.equal(recording.ok, true, JSON.stringify(recording.issues));
  assert.deepEqual(recording.cases.filter(item => item.suite === 'pc-analysis-original-params-to-java').map(identity).sort(), expected);

  const coverage = requirements.map(item => ({ ...item, status: 'passed' }));
  const run = rows => summarizeProfile({ profile: 'full', gates: [gate], results: [
    { ...success('reference-final', counts({ collected: 61, passed: 61 })), coverage: rows },
  ] });
  assert.equal(run(coverage).exitCode, 0);
  for (const item of analysis) {
    const without = coverage.filter(row => identity(row) !== identity(item));
    for (const rows of [without, [...without, { ...item, sourceKind: 'pc-bff', suite: 'pc-analysis-bff', status: 'passed' }]]) {
      const result = run(rows);
      assert.equal(result.exitCode, 1, item.id);
      assert.deepEqual(result.gates[0].missingCoverage, [item]);
    }
  }
});

test('a selected technique source can pass locally and never certify a full profile', async () => {
  const { summarizeProfile } = await import('../reference-test-workflow/report.mjs');
  const results = [{ ...success('reference-techniques'), selection: ['Chart3DSrv.state'] }];
  const gates = [testGate('reference-techniques', ['full'])];
  const unrestricted = summarizeProfile({ profile: 'full', gates, results });
  assert.equal(unrestricted.exitCode, 1);
  assert.equal(unrestricted.gates[0].status, 'blocked');
  const scoped = summarizeProfile({ profile: 'full', gates, results, selected: ['reference-techniques'] });
  assert.equal(scoped.exitCode, 0);
  assert.equal(scoped.scope, 'scoped');
});
