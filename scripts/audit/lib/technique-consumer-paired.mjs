import { readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync } from 'node:zlib';
import { isDeepStrictEqual } from 'node:util';
import { loadAllowedChartsDecoder } from './allowedcharts-decoder.mjs';
import { compareDiceSourceResponse, compareFinalResponse } from '../../reference-test-workflow/adapters/reference-final.mjs';
import { referenceRevision, root, sha } from './technique-consumer-cases.mjs';

export function consumerReplayOrder(cases) {
  return [...Map.groupBy(cases, item => item.recording.path).values()].flat();
}

export function consumerReplayPrefix(cases, caseId) {
  const order = consumerReplayOrder(cases);
  const index = order.findIndex(item => item.id === caseId);
  if (index < 0) throw Error('Unknown paired consumer case: ' + caseId);
  return { cases: order.slice(0, index + 1), total: order.length };
}

export function consumerSourceProjection(plan, lane) {
  return { schemaVersion: 1, lane, entries: consumerReplayOrder(plan.cases).map((item, index) => ({
    sourceId: item.sourceId + '#consumer:' + index,
    referenceKind: item.sourceKind,
    referenceEndpoint: item.referenceEndpoint,
    cases: [{ id: item.id, recording: item.recording }],
  })) };
}

// These receipts are for a specific browser/WASM request order. They cannot
// revise the independently maintained signed HTTP and per-scenario baselines.
export function validatePairedRunPin(report, checkout, proof, seedRevision = referenceRevision) {
  if (report.referenceRevision !== checkout.referenceRevision || !isDeepStrictEqual(report.checkout, checkout))
    throw Error('Paired source checkout or revision differs');
  if (checkout.referenceRevision === seedRevision && !proof) return;
  const snapshot = report.snapshotBefore;
  if (!proof || !isDeepStrictEqual(snapshot?.checkout, checkout) || snapshot.javaSourceBuildVerified !== true ||
      report.javaPackageProofSha256 !== proof.digest || snapshot.javaPackageProofSha256 !== proof.digest ||
      snapshot.javaBootInf !== proof.boot || snapshot.javaClassesSha256 !== proof.classesSha256)
    throw Error('Paired source Java package proof differs');
}

export async function openPairedConsumerSource(directory, plan, lane, checkout, { reportPins, javaProof } = {}) {
  if (checkout.referenceRevision !== referenceRevision &&
      (!javaProof || reportPins?.length !== 2 || reportPins.some(pin => !/^[0-9a-f]{64}$/.test(pin))))
    throw Error('A pending reference release requires a Java proof and two pinned capture reports');
  const target = realpathSync(path.join(root, 'target'));
  const folder = realpathSync(path.resolve(directory));
  if (!folder.startsWith(target + path.sep)) throw Error('Paired source directory must be in target');
  const expected = consumerReplayOrder(plan.cases);
  const file = relative => {
    const resolved = realpathSync(path.join(folder, relative));
    if (!resolved.startsWith(folder + path.sep)) throw Error('Paired source artifact is outside its run');
    return resolved;
  };
  const snapshot = {};
  const read = (relative, pinnedSha) => {
    const resolved = file(relative);
    const bytes = readFileSync(resolved), digest = sha(bytes);
    if (pinnedSha && digest !== pinnedSha) throw Error('Paired source evidence changed: ' + relative);
    snapshot[resolved] = digest;
    return bytes;
  };
  const coverageBytes = read('consumer-projection.json');
  const coverageSha = sha(coverageBytes), coverage = JSON.parse(coverageBytes);
  if (!isDeepStrictEqual(coverage, consumerSourceProjection(plan, lane))) throw Error('Paired source projection differs');
  const runs = [1, 2].map(repetition => {
    const name = 'repetition-' + repetition;
    const report = JSON.parse(read(name + '/report.json', reportPins?.[repetition - 1]));
    validatePairedRunPin(report, checkout, javaProof);
    if (report.complete !== true || report.faults !== 0 || report.total !== expected.length ||
        report.repetition !== repetition || report.sequence !== 'consumer-' + lane ||
        report.consumerCoverageSha256 !== coverageSha ||
        !isDeepStrictEqual(report.identityBefore, report.identityAfter) ||
        !isDeepStrictEqual(report.snapshotBefore, report.snapshotAfter) ||
        !/^[0-9a-f]{64}$/.test(report.observationsSha256) ||
        !/^[0-9a-f]{64}$/.test(report.pythonPackageSha256) || !/^[0-9a-f]{64}$/.test(report.javaPackageProofSha256) ||
        report.javaWarmup?.completedBeforeRequests !== true || report.released?.length !== 3) throw Error('Paired source run is incomplete: ' + name);
    for (const side of ['java', 'python']) {
      const process = report.identityBefore[side];
      if (!Number.isInteger(process.pid) || !/^\d+$/.test(process.startTicks) || !/^[0-9a-f]{64}$/.test(process.sha256) ||
          !report.released.includes(process.port) || process.listeners?.length !== 1 ||
          process.listeners[0].pid !== process.pid || process.listeners[0].address !== '127.0.0.1' ||
          process.listeners[0].port !== process.port) throw Error('Paired source process identity differs: ' + side);
    }
    if (report.identityBefore.python.referencePythonProfile !== 'Fast:Off:KeepSwiss')
      throw Error('Paired source used a different Python worker policy');
    if (javaProof) {
      const { java, python } = report.identityBefore;
      const snapshot = report.snapshotBefore;
      if (!/^[0-9a-f]{64}$/.test(java.javaLaunchSha256) || !/^[0-9a-f]{64}$/.test(python.pythonLaunchSha256) ||
          python.sha256 !== snapshot.pythonExecutableSha256 || python.referencePythonProject !== snapshot.pythonProject ||
          python.pythonBootstrapSha256 !== snapshot.toolHashes?.['scripts/audit/run-reference-python.py'] ||
          report.pythonPackageSha256 !== snapshot.pythonPackageSha256)
        throw Error('Paired source runtime launch differs from the package snapshot');
    }
    const rows = read(name + '/observations.jsonl', report.observationsSha256).toString('utf8').trimEnd().split('\n').map(JSON.parse);
    if (rows.length !== expected.length) throw Error('Paired source request ledger is incomplete');
    return { name, report, rows };
  });
  const [first, second] = runs;
  if (first.report.pythonPackageSha256 !== second.report.pythonPackageSha256 ||
      first.report.javaPackageProofSha256 !== second.report.javaPackageProofSha256 ||
      (javaProof && !isDeepStrictEqual(first.report.snapshotBefore, second.report.snapshotBefore)) ||
      ['java', 'python'].some(side => first.report.identityBefore[side].sha256 !== second.report.identityBefore[side].sha256 ||
        first.report.identityBefore[side].pid === second.report.identityBefore[side].pid &&
        first.report.identityBefore[side].startTicks === second.report.identityBefore[side].startTicks))
    throw Error('Paired source must identify two independent instances of the same release');
  const decrypt = await loadAllowedChartsDecoder(checkout.sourceRoot);
  const originals = new Map();
  for (const [index, item] of expected.entries()) {
    const rows = runs.map(({ name, rows }) => ({ name, row: rows[index] }));
    for (const { row } of rows) {
      if (row.index !== index || row.fullIndex !== index || row.sourceId !== coverage.entries[index].sourceId ||
          row.caseId !== item.id || row.kind !== item.sourceKind || row.endpoint !== item.referenceEndpoint ||
          !isDeepStrictEqual(row.recording, item.recording)) throw Error('Paired source request order differs at ' + item.id);
    }
    const before = rows[0].row, after = rows[1].row;
    if (before.httpStatus !== after.httpStatus || before.requestSha256 !== after.requestSha256 ||
        before.archivedDecodedSha256 !== after.archivedDecodedSha256 || before.encrypted !== after.encrypted)
      throw Error('Paired source input or status differs at ' + item.id);
    const loadResponse = ({ name, row }) => {
      if (!row.evidence && row.archiveComparison?.ok === true && row.archiveComparison.differences?.length === 0 &&
          row.httpStatus === row.archivedStatus) return null;
      if (!row.evidence || row.evidence !== 'responses/' + String(index).padStart(5, '0') + '.json.gz' ||
          !/^[0-9a-f]{64}$/.test(row.evidenceSha256)) throw Error('Paired source has no required raw response for ' + item.id);
      const relative = name + '/' + row.evidence;
      const original = JSON.parse(gunzipSync(read(relative, row.evidenceSha256)));
      const raw = Buffer.from(original.rawBodyBase64, 'base64');
      if (original.httpStatus !== row.httpStatus || original.requestSha256 !== row.requestSha256 ||
          original.caseId !== row.caseId || original.sourceId !== row.sourceId || original.endpoint !== row.endpoint ||
          original.decodedSha256 !== row.decodedSha256 || original.rawBodySha256 !== row.rawBodySha256 ||
          original.encrypted !== row.encrypted || sha(original.requestText) !== row.requestSha256 ||
          sha(original.decodedText) !== row.decodedSha256 || sha(raw) !== row.rawBodySha256 ||
          (row.encrypted ? decrypt(raw.toString('utf8')) : raw.toString('utf8')) !== original.decodedText)
        throw Error('Paired source original HTTP bytes changed at ' + item.id);
      return relative;
    };
    // Verify each actual response once, then keep its pinned location. Full
    // witnesses can contain gigabytes of raw and decoded response strings.
    const evidence = rows.map(loadResponse);
    originals.set(item.id, { before, after, evidence });
  }
  return { inputHashes: snapshot, identity: { coverageSha256: coverageSha, referenceRevision: checkout.referenceRevision,
    reportSha256: runs.map(({ name }) => snapshot[file(name + '/report.json')]) },
  reference(item, archived) {
    const { before, after, evidence } = originals.get(item.id);
    // Recheck the exact verified compressed bytes on demand. The original
    // decryption and response bindings were checked before replay began.
    const responses = evidence.map((relative, index) => relative === null ? null :
      JSON.parse(gunzipSync(read(relative, [before, after][index].evidenceSha256))));
    if (archived.requestSha256 !== before.requestSha256 || archived.decodedSha256 !== before.archivedDecodedSha256 ||
        archived.httpStatus !== before.archivedStatus ||
        responses.some(original => original && original.requestText !== archived.requestText))
      throw Error('Paired source input changed at ' + item.id);
    const [left, right] = responses.map(original => original ?? archived);
    let sourceDifferences = [];
    if (left.decodedSha256 !== right.decodedSha256) {
      const { sourceSets, ...comparison } = item.comparison;
      // Compare the same source representation twice. Consumer-only
      // envelope projection is added only for the candidate, below.
      comparison.candidatePointer = comparison.referencePointer;
      const argumentsForComparison = { reference: left, candidate: right, comparison };
      sourceDifferences = (sourceSets === 'predict-dice-v1'
        ? compareDiceSourceResponse({ ...argumentsForComparison, endpoint: item.entry })
        : compareFinalResponse(argumentsForComparison)).differences;
    }
    return { ...archived, ...left, responseHeaders: before.responseHeaders,
      sourceDifferences, archiveDecodedSha256: archived.decodedSha256,
      pairedDecodedSha256: [before.decodedSha256, after.decodedSha256],
      archiveEquivalentWitnesses: responses.map(original => original === null) };
  }, close() {
    for (const [path, digest] of Object.entries(snapshot)) if (sha(readFileSync(path)) !== digest) throw Error('Paired source changed during replay');
  } };
}
