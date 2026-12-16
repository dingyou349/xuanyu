import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { chartEntryHash, chartEntryObservation, chartEntryEndpoint, validateChartEntryReport } from '../audit/lib/technique-chart-entries.mjs';

test('chart entry binds the full original result, submitted parameters and collected candidate bytes', () => {
  const kind = 'nongli', id = 'example', targetId = `runtime:${kind}/service`;
  const request = { kind, name: 'test', params: { date: '1990-01-01' } };
  const requestText = '{"date":"1990-01-01"}';
  const decodedText = '{"ResultCode":0,"Result":{"day":7,"objects":[1,2]}}';
  const sample = { kind, id, targetId, request, reference: {
    pointer: '/Result', httpStatus: 200, requestText, decodedText,
    requestSha256: chartEntryHash(requestText), decodedSha256: chartEntryHash(decodedText),
  } };
  const root = path.resolve('.'), origins = { root, referenceProject: root, referenceRevision: 'r', coverageSha256: 'a', driverHashes: { driver: 'b' } };
  const plan = { ...origins, registered: [kind], cases: [sample], missingKinds: [] };
  const candidate = { httpStatus: 200, decodedText: JSON.stringify({ ...request, result: { day: 7, objects: [1, 2] },
    calculatedAt: '2026-12-03T00:00:00Z', coreVersion: 'rust-engine' }) };
  const identity = { pid: 42, port: 18957, startTicks: '12345', executablePath: root, sha256: 'a'.repeat(64),
    listeners: [{ address: '127.0.0.1', pid: 42, port: 18957 }] };
  const row = chartEntryObservation(sample, candidate);
  const report = { schemaVersion: 1, collector: 'chart-entries', endpoint: chartEntryEndpoint, referenceRoot: root,
    referenceRevision: 'r', coverageSha256: 'a', driverHashes: { driver: 'b' }, candidateSha256: identity.sha256,
    candidateIdentity: { before: identity, after: identity }, startedAt: '2026-12-03T00:00:00Z', completedAt: '2026-12-03T00:01:00Z',
    missingKinds: [], cases: [row], byKind: { [kind]: { cases: 1, passed: 1 } }, counts: { total: 1, passed: 1, failed: 0 } };
  assert.equal(validateChartEntryReport(plan, report, { exitCode: 0 })[0].equal, true);
  for (const changed of [
    { ...report, driverHashes: {} },
    { ...report, missingKinds: [kind] },
    { ...report, cases: [{ ...row, candidate: { ...row.candidate, decodedText: candidate.decodedText.replace('[1,2]', '[2,1]') } }] },
    { ...report, cases: [{ ...row, input: { ...request, params: {} } }] },
  ]) assert.throws(() => validateChartEntryReport(plan, changed, { exitCode: 0 }));
  const wrong = chartEntryObservation(sample, { ...candidate, decodedText: candidate.decodedText.replace('[1,2]', '[2,1]') });
  assert.equal(wrong.status, 'failed');
  assert.ok(wrong.differenceCount > 0);
});
