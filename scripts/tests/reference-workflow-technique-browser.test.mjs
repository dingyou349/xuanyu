import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateBrowserComparison } from '../reference-test-workflow/adapters/technique-browser.mjs';

const origin = 'http://127.0.0.1:5194';
const oracleSha256 = 'a'.repeat(64);
const cases = { bazi: { fields: [{ label: '起运', expected: '6年' }] } };
const referenceChecks = [1440, 390].flatMap(width => ['first', 'revisit'].map(phase => ({
  kind: 'bazi', width, phase, sample: 1,
  fields: [{ field: '起运', expected: '6年', actual: '6年', passed: true }],
})));
const report = { version: 1, origin, oracleSha256, repetitions: 1, referenceChecks, failures: [] };

test('accepts exactly the recorded techniques, widths, stages and fields', () => {
  const result = evaluateBrowserComparison(report, { origin, oracleSha256, cases });
  assert.equal(result.passed, 4);
  assert.equal(result.failed, 0);
  assert.equal(result.collected, 4);
});

test('rejects missing, duplicate and differently sourced results', () => {
  for (const variant of [
    { referenceChecks: referenceChecks.slice(1) },
    { referenceChecks: [referenceChecks[1], ...referenceChecks.slice(1)] },
    { oracleSha256: 'b'.repeat(64) },
    { origin: 'http://127.0.0.1:5176' },
  ]) {
    assert.throws(() => evaluateBrowserComparison({ ...report, ...variant }, { origin, oracleSha256, cases }));
  }
});

test('compares the visible field even if the report labels a mismatch as passed', () => {
  const checks = structuredClone(referenceChecks);
  checks[0].fields[0].actual = '7年';
  const result = evaluateBrowserComparison({ ...report, referenceChecks: checks }, { origin, oracleSha256, cases });
  assert.equal(result.failed, 1);
});
