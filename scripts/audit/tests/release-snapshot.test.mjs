import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assessReleaseSnapshot } from '../lib/release-snapshot.mjs';

const ready = () => ({ text: 'A real calculated result with enough content to distinguish it from a loading shell', hasResult: true, alerts: [], overflow: [], clipped: [], horizontalOverflow: false });
test('an empty or input-only page cannot pass result verification', () => {
  assert.deepEqual(assessReleaseSnapshot({ ...ready(), text: '', hasResult: false }, { resultRequired: true }).failures, ['empty-content', 'missing-result']);
});
test('a failed calculation cannot pass because a cached result is still visible', () => {
  assert.equal(assessReleaseSnapshot({ ...ready(), alerts: ['Calculation failed'] }, { resultRequired: true }).status, 'fail');
});
test('hidden overflow is a mobile content loss even when document width fits', () => {
  assert.deepEqual(assessReleaseSnapshot({ ...ready(), clipped: [{ text: 'unreachable cell' }] }, { mobile: true }).failures, ['clipped-content']);
});
test('a loaded error-free result without overflow passes', () => {
  assert.equal(assessReleaseSnapshot(ready(), { mobile: true, resultRequired: true }).status, 'pass');
});
