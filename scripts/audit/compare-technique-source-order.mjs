import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { compareDiceSourceResponse, compareFinalResponse } from '../reference-test-workflow/adapters/reference-final.mjs';
import { loadAllowedChartsDecoder } from './lib/allowedcharts-decoder.mjs';
import { orderedCases } from './lib/capture-technique-source-order.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const artifacts = path.join(root, 'target/workspace-test-artifacts/backend-source-cases');
const sequenceManifest = path.join(root, 'scripts/audit/manifests/backend-source-sequences.v315.json');
const sha = value => createHash('sha256').update(value).digest('hex');
const same = () => ({ ok: true, differences: [] });
const exact = { mode: 'full-json', referencePointer: '', candidatePointer: '', numericPolicy: 'exact', excludedPointers: [], arrayOrder: 'preserve' };

function compareUnderReleasePolicy(reference, candidate, policy, route) {
  // Both responses have the original source envelope. Keep all other reviewed gate rules.
  const { sourceSets, ...comparison } = { ...policy, candidatePointer: policy.referencePointer };
  if (sourceSets !== undefined && sourceSets !== 'predict-dice-v1') throw Error('Unknown release source-set policy');
  const args = { reference, candidate, comparison };
  return sourceSets === undefined ? compareFinalResponse(args) : compareDiceSourceResponse({ ...args, endpoint: route });
}

export function compareSourcePair(left, right, policy, route) {
  return { strict: compareFinalResponse({ reference: left, candidate: right, comparison: exact }),
    release: compareUnderReleasePolicy(left, right, policy, route) };
}

function readCapture(directory) {
  const raw = readFileSync(path.join(directory, 'report.json'));
  const report = JSON.parse(raw);
  assert.equal(report.complete, true);
  assert.equal(report.faults, 0);
  assert.deepEqual(report.identityBefore, report.identityAfter);
  assert.deepEqual(report.snapshotBefore, report.snapshotAfter);
  assert.deepEqual(report.checkout, report.snapshotBefore.checkout);
  assert.equal(report.pythonPackageSha256, report.snapshotBefore.pythonPackageSha256);
  assert.equal(report.javaPackageProofSha256, report.snapshotBefore.javaPackageProofSha256);
  assert.equal(report.javaWarmup.completedBeforeRequests, true);
  assert.equal(report.javaWarmup.ledger.pid, report.identityBefore.java.pid);
  for (const [kind, identity] of Object.entries(report.identityBefore)) {
    assert.match(identity.startTicks, /^\d+$/);
    assert.deepEqual(identity.listeners, [{ address: '127.0.0.1', pid: identity.pid, port: identity.port }]);
    assert.ok(report.released.ports.includes(identity.port) && report.released.pids.includes(identity.pid));
    if (kind === 'python') {
      assert.equal(identity.referencePythonProfile, 'Fast:Off:KeepSwiss');
      assert.equal(identity.sha256, report.snapshotBefore.pythonExecutableSha256);
    }
  }
  const log = readFileSync(path.join(directory, 'observations.jsonl'));
  assert.equal(sha(log), report.observationsSha256);
  const rows = log.toString('utf8').trimEnd().split('\n').map(line => JSON.parse(line));
  assert.equal(rows.length, report.total);
  return { directory, report, rows, reportSha256: sha(raw) };
}

function readOriginal(capture, row, index, decrypt) {
  if (row.evidence === null) {
    assert.equal(row.archiveComparison.ok, true);
    return null;
  }
  assert.equal(row.evidence, `responses/${String(index).padStart(5, '0')}.json.gz`);
  const bytes = readFileSync(path.join(capture.directory, row.evidence));
  assert.equal(sha(bytes), row.evidenceSha256);
  const response = JSON.parse(gunzipSync(bytes));
  for (const key of ['index', 'fullIndex', 'kind', 'endpoint', 'sourceId', 'caseId', 'httpStatus', 'responseHeaders',
    'encrypted', 'requestSha256', 'rawBodySha256', 'decodedSha256', 'startedUtc', 'finishedUtc']) assert.deepEqual(response[key], row[key]);
  assert.equal(sha(response.requestText), row.requestSha256);
  const raw = Buffer.from(response.rawBodyBase64, 'base64');
  assert.equal(raw.toString('base64'), response.rawBodyBase64);
  assert.equal(sha(raw), row.rawBodySha256);
  const encrypted = response.responseHeaders.encrypted === '1';
  assert.equal(encrypted, row.encrypted);
  const decoded = encrypted ? decrypt(raw.toString('utf8')) : raw.toString('utf8');
  assert.equal(sha(decoded), row.decodedSha256);
  assert.equal(sha(response.decodedText), row.decodedSha256);
  return response;
}

function archivedReader(revision) {
  let cachedPath, data;
  return (entry, observation) => {
    const ref = entry.recording;
    const relative = path.relative(root, path.resolve(root, ref.path));
    assert.ok(relative && !relative.startsWith('..') && !path.isAbsolute(relative) && relative.split(path.sep)[0] !== '.data');
    if (ref.path !== cachedPath) {
      const bytes = readFileSync(path.join(root, relative));
      assert.equal(sha(bytes), ref.sha256);
      data = JSON.parse(ref.path.endsWith('.gz') ? gunzipSync(bytes) : bytes);
      assert.equal(data.meta.referenceRevision, revision);
      cachedPath = ref.path;
    }
    const archived = data.cases[ref.index];
    assert.equal(archived.id, ref.id);
    assert.equal(archived.endpoint, entry.endpoint);
    assert.equal(sha(archived.requestText), observation.requestSha256);
    assert.equal(sha(archived.decodedText), observation.archivedDecodedSha256);
    assert.equal(archived.httpStatus, observation.archivedStatus);
    return archived;
  };
}

function summarize(comparison) {
  return { ok: comparison.ok, differenceCount: comparison.differences.length,
    differences: comparison.differences.slice(0, 12) };
}

async function compare(sequence, first, second) {
  const orderBytes = readFileSync(sequenceManifest);
  const manifest = JSON.parse(orderBytes);
  assert.ok(sequence === 'full' || Object.hasOwn(manifest.sequences, sequence));
  if (![first, second].every(v => Number.isSafeInteger(v) && v >= 1) || first === second) throw Error('Select two distinct positive repetitions');
  const parent = path.join(artifacts, 'technique-source-order', sequence);
  const a = readCapture(path.join(parent, String(first))), b = readCapture(path.join(parent, String(second)));
  assert.deepEqual(a.report.snapshotBefore, b.report.snapshotBefore);
  for (const kind of ['java', 'python']) {
    const left = a.report.identityBefore[kind], right = b.report.identityBefore[kind];
    assert.ok(left.pid !== right.pid || left.startTicks !== right.startTicks, 'Repetitions must use fresh source processes');
    assert.equal(left.executablePath, right.executablePath);
    assert.equal(left.sha256, right.sha256);
  }
  for (const [capture, repetition] of [[a, first], [b, second]]) {
    assert.equal(capture.report.sequence, sequence);
    assert.equal(capture.report.repetition, repetition);
    assert.equal(capture.report.referenceRevision, manifest.referenceRevision);
    assert.equal(capture.report.orderManifestSha256, sha(orderBytes));
    assert.equal(capture.report.orderEvidenceSha256, manifest.orderEvidenceSha256);
    assert.equal(capture.report.checkout.referenceRevision, manifest.referenceRevision);
  }
  const coverageSha = a.report.coverageSha256;
  assert.equal(coverageSha, b.report.coverageSha256);
  assert.match(coverageSha, /^[a-f0-9]{64}$/);
  const bytes = readFileSync(path.join(artifacts, 'active-inputs', `coverage-${coverageSha}.json`));
  assert.equal(sha(bytes), coverageSha);
  const coverage = JSON.parse(bytes);
  const plan = orderedCases(coverage, manifest.sequences[sequence]);
  const policies = coverage.entries.flatMap(e => e.cases.map(item => ({ policy: item.comparison, route: e.candidate.endpoint })));
  const archived = archivedReader(manifest.referenceRevision);
  const decrypt = await loadAllowedChartsDecoder(a.report.checkout.sourceRoot);
  const focus = new Set(Object.values(manifest.sequences).flat().map(v => JSON.stringify([v.sourceId, v.caseId])));
  assert.equal(a.rows.length, plan.length);
  assert.equal(b.rows.length, plan.length);
  const counts = { total: plan.length, exactDecodedBytesAndStatus: 0, bothEqualStrictArchive: 0, comparedBodies: 0,
    strictPassed: 0, releasePassed: 0, retainedVerified: 0, releaseStableWithArchiveDifference: 0 };
  const differences = [], archiveDifferences = [];
  for (const [index, entry] of plan.entries()) {
    const left = a.rows[index], right = b.rows[index];
    for (const row of [left, right]) {
      assert.equal(row.index, index);
      for (const key of ['fullIndex', 'sourceId', 'caseId', 'kind', 'endpoint', 'recording']) assert.deepEqual(row[key], entry[key]);
      if (sequence !== 'full') { assert.equal(row.requestSha256, entry.selectedRequestSha256); assert.ok(row.evidence); }
    }
    for (const key of ['requestSha256', 'archivedStatus', 'archivedDecodedSha256']) assert.equal(left[key], right[key]);
    const l = readOriginal(a, left, index, decrypt), r = readOriginal(b, right, index, decrypt);
    if (focus.has(JSON.stringify([entry.sourceId, entry.caseId]))) assert.ok(l && r, 'Missing focused source response');
    counts.retainedVerified += Number(Boolean(l)) + Number(Boolean(r));
    let strict = same(), release = strict;
    const { policy, route } = policies[entry.fullIndex];
    const originalComparison = (observation, response) => {
      if (!response) {
        // Both recordings were already strictly equal. The duration policy additionally checks type and sign.
        if (policy.measurement === undefined) return { strict: same(), release: same() };
        const original = archived(entry, observation);
        return { strict: same(), release: compareUnderReleasePolicy(original, original, policy, route) };
      }
      const result = compareSourcePair(archived(entry, observation), response, policy, route);
      assert.deepEqual(result.strict, observation.archiveComparison);
      return result;
    };
    const originalLeft = originalComparison(left, l), originalRight = originalComparison(right, r);
    const sameBytes = left.httpStatus === right.httpStatus && left.decodedSha256 === right.decodedSha256;
    if (sameBytes) counts.exactDecodedBytesAndStatus++;
    if (!l && !r) {
      // Each capture strictly compared its actual response to this identical pinned full archive.
      if (!sameBytes) counts.bothEqualStrictArchive++;
      release = originalLeft.release;
    } else {
      ({ strict, release } = compareSourcePair(l ?? archived(entry, left), r ?? archived(entry, right), policy, route));
      counts.comparedBodies++;
    }
    if (strict.ok) counts.strictPassed++;
    if (release.ok) counts.releasePassed++;
    if (!strict.ok || !release.ok) differences.push({ index, fullIndex: entry.fullIndex, sourceId: entry.sourceId, caseId: entry.caseId,
      leftDecodedSha256: left.decodedSha256, rightDecodedSha256: right.decodedSha256, strict: summarize(strict), release: summarize(release) });
    if (!originalLeft.strict.ok || !originalRight.strict.ok || !originalLeft.release.ok || !originalRight.release.ok) {
      if (release.ok && (!originalLeft.release.ok || !originalRight.release.ok)) counts.releaseStableWithArchiveDifference++;
      archiveDifferences.push({ index, fullIndex: entry.fullIndex, sourceId: entry.sourceId, caseId: entry.caseId,
        oldRecording: entry.recording, archivedDecodedSha256: left.archivedDecodedSha256, referenceRepeatMatches: release.ok,
        policy, observations: [[left, originalLeft], [right, originalRight]].map(([observation, result]) => ({
          decodedSha256: observation.decodedSha256, evidence: observation.evidence,
          strict: summarize(result.strict), release: summarize(result.release) })) });
    }
  }
  const summary = { schemaVersion: 1, sequence, referenceRevision: manifest.referenceRevision, coverageSha256: coverageSha,
    captures: [a, b].map(v => ({ repetition: v.report.repetition, reportSha256: v.reportSha256,
      observationsSha256: v.report.observationsSha256, identity: v.report.identityBefore })), counts, differences, archiveDifferences };
  const output = path.join(parent, `comparison-${first}-${second}.json`);
  writeFileSync(output, JSON.stringify(summary, null, 2) + '\n');
  console.log(`${sequence}: strict ${counts.strictPassed}/${counts.total}, reviewed policy ${counts.releasePassed}/${counts.total}, ${counts.retainedVerified} independently decoded retained responses. ${output}`);
  return counts.releasePassed === counts.total;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  const [sequence, first = '1', second = '2'] = process.argv.slice(2);
  if (!await compare(sequence, Number(first), Number(second))) process.exitCode = 1;
}
