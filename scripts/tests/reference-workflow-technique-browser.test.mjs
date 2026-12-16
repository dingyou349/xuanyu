import assert from 'node:assert/strict';
import test from 'node:test';
import { evaluateBrowserComparison } from '../reference-test-workflow/adapters/technique-browser.mjs';
import { compareConsumerObservation, expectedConsumerRequest } from '../audit/lib/technique-consumer-cases.mjs';
import { parseSourceParameters } from '../audit/lib/technique-consumer-json.mjs';
import { consumerReplayPrefix, validatePairedRunPin } from '../audit/lib/technique-consumer-paired.mjs';

test('pins the target witness independently from the active request seed and links its Java proof', () => {
  const seedRevision = 'a'.repeat(40), targetRevision = 'b'.repeat(40);
  const digest = 'c'.repeat(64), boot = 'target/rebuilt/BOOT-INF', packageDigest = 'd'.repeat(64);
  const checkout = { sourceRoot: 'original', referenceRevision: targetRevision, checkoutHead: targetRevision };
  const proof = { digest, boot, classesSha256: packageDigest };
  const report = { referenceRevision: targetRevision, checkout, javaPackageProofSha256: digest,
    snapshotBefore: { checkout, javaPackageProofSha256: digest, javaBootInf: boot, javaSourceBuildVerified: true,
      javaClassesSha256: packageDigest } };
  assert.doesNotThrow(() => validatePairedRunPin(report, checkout, proof, seedRevision));
  assert.throws(() => validatePairedRunPin({ ...report, referenceRevision: seedRevision }, checkout, proof, seedRevision), /revision/i);
  assert.throws(() => validatePairedRunPin(report, checkout, { ...proof, boot: 'another/BOOT-INF' }, seedRevision), /proof/i);
  assert.throws(() => validatePairedRunPin(report, checkout, undefined, seedRevision), /proof/i);
});

const origin = 'http://127.0.0.1:5194';
const oracleSha256 = 'a'.repeat(64);
const cases = { bazi: { fields: [{ label: '起运', expected: '6年' }] } };
const referenceChecks = [1440, 390].flatMap(width => ['first', 'revisit'].map(phase => ({
  kind: 'bazi', width, phase, sample: 1,
  fields: [{ field: '起运', expected: '6年', actual: '6年', passed: true }],
})));
const report = { version: 1, origin, oracleSha256, repetitions: 1, referenceChecks, failures: [] };

test('a paired diagnostic keeps every request through its target in replay order', () => {
  const [first, second, third, last] = [['a', 'one'], ['b', 'two'], ['c', 'one'], ['d', 'two']]
    .map(([id, path]) => ({ id, recording: { path } }));
  const cases = [first, second, third, last];
  assert.deepEqual(consumerReplayPrefix(cases, 'b'), { cases: [first, third, second], total: 4 });
  assert.throws(() => consumerReplayPrefix(cases, 'missing'), /Unknown paired consumer case/);
});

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

const rpc = { api: 'rpc', entry: 'reference/java/chart',
  comparison: { mode: 'full-json', referencePointer: '', candidatePointer: '', excludedPointers: [] } };

test('preserves source numeric lexemes through the ordinary reference payload serializer', () => {
  const source = '{"coordType":0.0,"params":[9007199254740993,-0,3e0,42,0.5],"method":"raw","value":"0.0"}';
  const params = parseSourceParameters(source);
  assert.equal(params.method, 'raw');
  assert.equal(params.params[3], 42);
  assert.equal(params.params[4], 0.5);
  assert.equal(JSON.stringify({ endpoint: 'calc/python/azimuth', params }),
    '{"endpoint":"calc/python/azimuth","params":' + source + '}');
});

test('checks both the bytes the real Web bridge sent and the result the caller received', () => {
  const row = { requestText: '{"n":9007199254740993,"method":"raw"}', httpStatus: 200, decodedText: '{"v":9007199254740993}' };
  const requestText = expectedConsumerRequest('browser', rpc, row.requestText);
  const observed = { requestText, httpStatus: 200, decodedText: row.decodedText, consumer: { value: row.decodedText } };
  assert.deepEqual(compareConsumerObservation({ lane: 'browser', item: rpc, row, observed }), []);
  observed.requestText = requestText.replace('9007199254740993', '9007199254740992');
  observed.consumer.value = '{"v":9007199254740992}';
  assert.deepEqual(compareConsumerObservation({ lane: 'browser', item: rpc, row, observed }).map(d => d.path),
    ['/$request/params/n', '/$consumer/v']);
});

test('uses ECMAScript number equality for a parsed fractional response without weakening source parity', () => {
  const row = { requestText: '{}', httpStatus: 200, decodedText: '{"v":5.6843418860808015e-14}' };
  const requestText = expectedConsumerRequest('browser', rpc, row.requestText);
  const consumer = { value: JSON.stringify(JSON.parse(row.decodedText)) };
  assert.notEqual(consumer.value, row.decodedText);
  const observe = decodedText => compareConsumerObservation({ lane: 'browser', item: rpc, row,
    observed: { requestText, httpStatus: 200, decodedText, consumer } });
  assert.deepEqual(observe(row.decodedText), []);
  assert.deepEqual(observe(consumer.value).map(d => d.path), ['/v']);
  consumer.value = '{"v":5.6843418860808006e-14}';
  assert.deepEqual(observe(row.decodedText).map(d => d.path), ['/$consumer/v']);
});

test('uses the Python inverse-JDN result inside the public PC envelope and validates the input echo', () => {
  const item = { ...rpc, api: 'pc', entry: 'calendar.jdn-num', sourceKind: 'python-direct' };
  const row = { requestText: '{"date":"2000/01/01","time":"12:00:00","zone":"+00:00"}', httpStatus: 200, decodedText: '{"jdn":2451545}' };
  const body = { version: 1, operation: item.entry, input: JSON.parse(row.requestText), response: { ResultCode: 0, Result: { jdn: 2451545 } },
    coreVersion: 'xuanyu-rust-pc-0.3', receivedAt: '2026-11-27T04:00:00Z' };
  const observe = () => ({ httpStatus: 200, requestText: expectedConsumerRequest('wasm', item, row.requestText), decodedText: JSON.stringify(body) });
  assert.deepEqual(compareConsumerObservation({ lane: 'wasm', item, row, observed: observe() }), []);
  body.input.date = '2000-01-02';
  assert.equal(compareConsumerObservation({ lane: 'wasm', item, row, observed: observe() })[0].path, '/input/date');
});
