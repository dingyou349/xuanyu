import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import path from 'node:path';
import * as techniqueHttp from '../audit/lib/technique-http.mjs';
import { compareDiceSourceResponse, compareFinalResponse } from '../reference-test-workflow/adapters/reference-final.mjs';
import { orderedTechniquePrefix, replayTechniqueCases, runTechniqueGate } from '../reference-test-workflow/adapters/technique-replay.mjs';
import { orderedCases, resolveCaptureSeed } from '../audit/lib/capture-technique-source-order.mjs';
import { compareSourcePair } from '../audit/compare-technique-source-order.mjs';

const sha = text => createHash('sha256').update(text).digest('hex');
const { postJson, recordBatch, validateUpstreamCase } = techniqueHttp;

test('source sequences preserve formal order and identify repeated case names by source and exact input', () => {
  const entry = (sourceId, ids) => ({ sourceId, referenceKind: 'python-direct', referenceEndpoint: '/',
    cases: ids.map(id => ({ id, recording: { id } })) });
  const coverage = { entries: [entry('b', ['2', '1']), entry('a', ['2'])] };
  assert.deepEqual(orderedCases(coverage).map(row => [row.fullIndex, row.sourceId, row.caseId]),
    [[0, 'b', '2'], [1, 'b', '1'], [2, 'a', '2']]);
  const picks = [{ sourceId: 'a', caseId: '2', requestSha256: 'x' }, { sourceId: 'b', caseId: '2', requestSha256: 'y' }];
  assert.deepEqual(orderedCases(coverage, picks).map(row => [row.fullIndex, row.selectedRequestSha256]), [[2, 'x'], [0, 'y']]);
  assert.throws(() => orderedCases(coverage, [{ sourceId: 'other', caseId: '2' }]));
  assert.throws(() => orderedCases({ entries: [entry('a', ['x', 'x'])] }));
  assert.throws(() => orderedCases({ entries: [entry('a', ['1']), entry('b', ['2']), entry('a', ['3'])] }));
});

test('new source seeds bind the exact request bytes without inventing an archived response', () => {
  const requestText = '{"search":"合成用例"}';
  const [row] = orderedCases({ entries: [{ sourceId: 'source', referenceKind: 'python-direct',
    referenceEndpoint: '/example', cases: [{ id: 'query', requestText, requestSha256: sha(requestText) }] }] });
  assert.equal(row.recording, null);
  assert.deepEqual(resolveCaptureSeed(row, () => assert.fail('read old response')), {
    requestText, requestSha256: sha(requestText), archived: null,
  });
  assert.throws(() => resolveCaptureSeed({ ...row, requestText: '{}\n' }, () => {}), /request digest/i);
});

test('Dianji keeps search result order and scores while checking elapsed time shape', () => {
  const comparison = { mode: 'full-json', referencePointer: '', candidatePointer: '', numericPolicy: 'exact',
    excludedPointers: [], arrayOrder: 'preserve', measurement: { kind: 'dianji-search-elapsed-ms', pointer: '/elapsedMs' } };
  const result = decodedText => ({ httpStatus: 200, decodedText });
  const original = result('{"hits":[2,1],"elapsedMs":3002}');
  const compare = candidate => compareSourcePair(original, result(candidate), comparison).release.ok;
  assert.equal(compare('{"hits":[2,1],"elapsedMs":2}'), true);
  for (const candidate of ['{"hits":[1,2],"elapsedMs":2}', '{"hits":[2,1],"elapsedMs":-1}', '{"hits":[2,1]}']) {
    assert.equal(compare(candidate), false);
  }
});

test('ordered diagnostics keep every preceding call and stop at the exact source case', () => {
  const entries = [
    { sourceId: 'java', cases: [{ id: 'first' }, { id: 'same' }] },
    { sourceId: 'python', cases: [{ id: 'same' }, { id: 'later' }] },
    { sourceId: 'another', cases: [{ id: 'last' }] },
  ];
  const coverage = { entries };
  const result = orderedTechniquePrefix(coverage, { sourceId: 'python', caseId: 'same' });
  assert.equal(result.count, 3);
  assert.equal(result.total, 5);
  assert.deepEqual(result.coverage.entries, [entries[0], { ...entries[1], cases: [{ id: 'same' }] }]);
  assert.equal(coverage.entries[1].cases.length, 2);
  assert.throws(() => orderedTechniquePrefix(coverage, { sourceId: 'java', caseId: 'later' }), /missing/i);
});

test('original-to-original replay keeps precise decimals, array order and status, and validates reviewed measurement fields', () => {
  const response = (body, httpStatus = 200) => ({ httpStatus, decodedText: body });
  const policy = { mode: 'full-json', referencePointer: '', candidatePointer: '/Result', numericPolicy: 'exact',
    excludedPointers: [], arrayOrder: 'preserve', measurement: { kind: 'india-rectify-elapsed-ms', pointer: '/elapsedMs' } };
  const original = response('{"elapsedMs":5,"v":[9007199254740993,2]}');
  const timing = compareSourcePair(original, response('{"v":[9007199254740993,2],"elapsedMs":7}'), policy);
  assert.equal(timing.strict.ok, false);
  assert.equal(timing.release.ok, true);
  for (const other of [response('{"elapsedMs":5,"v":[9007199254740992,2]}'), response('{"elapsedMs":5,"v":[2,9007199254740993]}'),
    response(original.decodedText, 400), response('{"elapsedMs":-1,"v":[9007199254740993,2]}')]) {
    assert.equal(compareSourcePair(original, other, policy).release.ok, false);
  }
});

test('full release gate rejects old inputs and partial selection before running a candidate', async t => {
  const directory = await mkdtemp(path.join(tmpdir(), 'xuanyu-technique-profile-'));
  const parent = await realpath(tmpdir());
  t.after(async () => {
    const resolved = await realpath(directory);
    assert.equal(path.dirname(resolved), parent);
    assert.ok(path.basename(resolved).startsWith('xuanyu-technique-profile-'));
    await rm(resolved, { recursive: true, force: true });
  });
  const config = path.join(directory, 'scripts', 'audit', 'manifests');
  await mkdir(config, { recursive: true });
  const revision = 'a'.repeat(40);
  const inventory = sha('inventory'), coverage = sha('coverage');
  await writeFile(path.join(config, 'backend-active-release.json'), JSON.stringify({
    referenceRevision: revision, techniqueReplay: { effectiveInputSha256: { inventory, coverage } },
  }));
  const plan = { version: 1, referenceRevision: revision, inventory: 'inventory.json', coverage: 'coverage.json',
    inventorySha256: inventory, coverageSha256: coverage };
  for (const changed of [{ coverageSha256: sha('old') }, { inventorySha256: sha('old') },
    { referenceRevision: 'b'.repeat(40) }, { sourceIds: ['one'] }, { referenceMode: 'recorded' },
    { formalOrder: true, formalThroughCase: { sourceId: 'one', caseId: 'first' } }]) {
    const result = await runTechniqueGate({ root: directory, outputDir: directory,
      plan: { ...plan, ...changed }, requireActiveRelease: true });
    assert.equal(result.status, 'invalid');
    assert.match(result.reason, /活动版本/);
  }
  const withoutPin = await runTechniqueGate({ root: directory, outputDir: directory,
    plan: { ...plan, formalThroughCase: { sourceId: 'one', caseId: 'first' } } });
  assert.equal(withoutPin.status, 'invalid');
});

test('a lost response or rejected worker lease invalidates the rest of a sequential replay', async () => {
  const comparison = { mode: 'full-json', numericPolicy: 'exact', referencePointer: '', candidatePointer: '',
    excludedPointers: [], arrayOrder: 'preserve' };
  const requestText = '{}', decodedText = '{"done":true}';
  const row = { id: 'r', endpoint: '/sample', requestText, requestSha256: sha(requestText), decodedText,
    decodedSha256: sha(decodedText), httpStatus: 200 };
  const bytes = Buffer.from(JSON.stringify({ cases: [row] }));
  const cases = ['first', 'second'].map(id => ({ id, comparison, recording: { path: 'r.json', index: 0, id: 'r', sha256: sha(bytes) } }));
  const coverage = { entries: [{ sourceId: 'method', candidate: { adapter: 'native-endpoint', endpoint: 'sample' }, cases }] };
  const audited = { issues: [], expectedCases: cases.map(({ id }) => ({ id, sourceId: 'method',
    requestSha256: row.requestSha256, referenceSha256: row.decodedSha256,
    comparisonSha256: sha(JSON.stringify(comparison, Object.keys(comparison).sort())) })) };
  for (const response of [null, { httpStatus: 429, decodedText: '{"code":"ENGINE_BUSY"}' }]) {
    let calls = 0;
    const result = await replayTechniqueCases({ coverage, audited, readFile: () => bytes, send: async () => {
      calls++; if (!response) throw new Error('request timed out'); return response;
    } });
    assert.equal(calls, 1);
    assert.equal(result.status, 'invalid');
    assert.equal(result.complete, false);
    assert.equal(result.counts.collected, 2);
    assert.equal(result.counts.failed, 1);
    assert.equal(result.cases[0].id, 'first');
    assert.equal(result.diagnostics[0].code, 'SEQUENCE_INTERRUPTED');
  }
});

test('recording rejects runtime artifacts drifted since the plan was generated', () => {
  const files = ['engine.py', 'controller.py'];
  const hashes = { 'engine.py': sha('engine'), 'controller.py': sha('controller') };
  const { runtimeArtifactHashes } = techniqueHttp;
  const hash = path => hashes[path];
  assert.deepEqual(runtimeArtifactHashes(files, hashes, hash), hashes);
  assert.deepEqual(runtimeArtifactHashes(files, undefined, hash), hashes);
  assert.throws(() => runtimeArtifactHashes(files, { ...hashes, 'engine.py': sha('changed') }, hash), /artifact changed.*engine\.py/i);
  assert.throws(() => runtimeArtifactHashes(files, { 'engine.py': hashes['engine.py'] }, hash), /artifact.*manifest/i);
});

test('Java rebuild evidence must cover the explicit JAR classpath and be pinned to the plan', () => {
  const boot = path.resolve('release', 'BOOT-INF');
  const revision = 'a'.repeat(40);
  const classes = path.join(boot, 'horosa-classes.jar');
  const modules = ['boundless', 'basecomm', 'image', 'astrostudy', 'astrostudycn', 'astrostudyboot'];
  const reports = Object.fromEntries(modules.map(name => [name, {
    jar: name === 'astrostudyboot' ? 'horosa-classes.jar' : 'lib/' + name + '.jar',
    sources: 1, classes: { exact: 2, reviewedDifferences: [] }, resources: { exact: 0, lineEndings: [] },
  }]));
  const library = path.join(boot, reports.astrostudy.jar);
  const jars = Object.fromEntries(Object.values(reports).map(module => [module.jar, sha(module.jar)]));
  const packaged = Object.fromEntries(Object.entries(jars).map(([file, digest]) => [path.join(boot, file), digest]));
  const report = { schemaVersion: 1, revision, bootInf: boot, matching: true, issues: [],
    compiler: { version: 'javac 17.0.10', sha256: sha('javac'), path: path.join(boot, 'javac') },
    jars, modules: reports };
  const verify = (evidence = report, inventory = packaged, paths = Object.keys(packaged),
    pinned = sha(JSON.stringify(evidence))) => techniqueHttp.verifyJavaPackageEvidence({
    bytes: Buffer.from(JSON.stringify(evidence)), proofSha256: pinned,
    revision, classes, artifacts: inventory, classpath: paths });
  assert.doesNotThrow(() => verify());
  assert.throws(() => verify(report, packaged, Object.keys(packaged), sha('old proof')), /java package evidence/i);
  assert.throws(() => verify({ ...report, modules: {} }), /java package evidence/i);
  assert.throws(() => verify({ ...report, compiler: undefined }), /java package evidence/i);
  assert.throws(() => verify({ ...report, revision: 'b'.repeat(40) }), /java package evidence/i);
  assert.throws(() => verify({ ...report, matching: false }), /java package evidence/i);
  assert.throws(() => verify(report, { ...packaged, [library]: sha('changed') }), /java package evidence/i);
  const extra = path.join(boot, 'lib', 'new.jar');
  assert.throws(() => verify(report, packaged, [...Object.keys(packaged), extra]), /java package evidence/i);
});

test('only diagnostic plans can record an instrumented reference or its Java forwarding route', () => {
  const { verifyReferenceCaptureMode } = techniqueHttp;
  const normal = { referencePythonProfile: 'Fast:Off:KeepSwiss' };
  const observed = { referencePythonProfile: 'Fast:Observe:KeepSwiss' };
  const reset = { referencePythonProfile: 'Fresh:ClearPhasis:ResetSwiss' };
  assert.doesNotThrow(() => verifyReferenceCaptureMode({ process: {} }));
  assert.doesNotThrow(() => verifyReferenceCaptureMode({ process: normal }));
  assert.doesNotThrow(() => verifyReferenceCaptureMode({ process: {}, pairedPython: normal }));
  for (const runtime of [{ process: observed }, { process: {}, pairedPython: reset }]) {
    assert.throws(() => verifyReferenceCaptureMode(runtime), /diagnostic plan/i);
    assert.throws(() => verifyReferenceCaptureMode(runtime, 'unreviewed'), /diagnostic plan/i);
    assert.doesNotThrow(() => verifyReferenceCaptureMode(runtime, 'repeated-reference-requests'));
  }
  for (const profile of ['Fast:Unknown:KeepSwiss', 'Fast:Off:ResetSwiss', '', null]) {
    assert.throws(() => verifyReferenceCaptureMode({ process: { referencePythonProfile: profile } },
      'repeated-reference-requests'), /invalid python launch profile/i);
  }
});

test('worker traces require a diagnostic plan and retain the real Swiss state', () => {
  const { verifyReferenceCaptureMode } = techniqueHttp;
  const python = { referencePythonProfile: 'Fast:TraceWorkers:KeepSwiss' };
  for (const runtime of [{ process: python }, { process: {}, pairedPython: python }]) {
    assert.doesNotThrow(() => verifyReferenceCaptureMode(runtime, 'repeated-reference-requests'));
    assert.throws(() => verifyReferenceCaptureMode(runtime), /diagnostic plan/i);
  }
  assert.throws(() => verifyReferenceCaptureMode({
    process: { referencePythonProfile: 'Fast:TraceWorkers:ResetSwiss' },
  }, 'repeated-reference-requests'), /invalid python launch profile/i);
});

test('diagnostic recorder derives the exact ordered requests from its fingerprinted parent plan', () => {
  const { materializeReferencePlan } = techniqueHttp;
  const first = { id: 'source::one', caseId: 'one', endpoint: '/', requestText: '{ "n":9007199254740993 }' };
  const second = { id: 'source::two', caseId: 'two', endpoint: '/', requestText: '{}' };
  const parent = { version: 1, referenceKind: 'python-direct', refresh: { anchors: [] },
    inputHashes: { 'reviewed.json': sha('archive contents') }, cases: [first, second] };
  const raw = JSON.stringify(parent);
  const selector = { version: 1, diagnostic: 'repeated-reference-requests',
    recordPlan: 'target/base.json', recordPlanSha256: sha(raw), caseIds: [second.id, first.id, second.id] };
  const readParent = name => { assert.equal(name, selector.recordPlan); return raw; };
  assert.equal(materializeReferencePlan(parent, () => assert.fail('ordinary plan opened another file')), parent);
  const result = materializeReferencePlan(selector, readParent);
  assert.equal(result.diagnostic, selector.diagnostic);
  assert.deepEqual(result.cases, [{ ...second, id: '01/two' }, { ...first, id: '02/one' }, { ...second, id: '03/two' }]);
  assert.deepEqual(result.inputHashes, { ...parent.inputHashes, [selector.recordPlan]: sha(raw) });
  assert.equal(Object.hasOwn(result, 'refresh'), false);
  assert.throws(() => materializeReferencePlan({ ...selector, cases: [{ ...first, requestText: '{"changed":true}' }] },
    readParent), /diagnostic selection/i);
  assert.throws(() => materializeReferencePlan(selector, () => raw + ' '), /reviewed parent plan changed/i);
  assert.throws(() => materializeReferencePlan({ ...selector, caseIds: ['invented'] }, readParent), /unknown or ambiguous/i);
});

function repeatCapture({ seed = 'one', request = '{}', endpoint = '/', status = 200,
  response = '{"chart":{"stars":[1,2]}}', version = 'a'.repeat(40), engine = 'c'.repeat(64) } = {}) {
  const snapshot = { sources: { 'web.py': 'b'.repeat(64) }, inputs: { plan: sha(seed) },
    runtime: { process: { sha256: 'd'.repeat(64) }, artifacts: { 'engine.py': engine } } };
  return { meta: { complete: true, faults: 0, planned: 1, caseCount: 1, source: 'python-direct',
    referenceRevision: version, sourceUnchanged: true, runtimeUnchanged: true, inputsUnchanged: true,
    snapshotBefore: snapshot, snapshotAfter: snapshot }, cases: [{ id: seed, endpoint,
    requestText: request, requestSha256: sha(request), httpStatus: status, decodedText: response,
    responseHeaders: { 'x-horosa-reference-phasis': 'Observe:0' },
    decodedSha256: sha(response), rawBodySha256: sha(response), rawBodyBase64: Buffer.from(response).toString('base64') }] };
}

test('reference repeatability compares identical HTTP inputs across capture sequences', async () => {
  const { compareReferenceRepeats } = await import('../audit/compare-reference-repeats.mjs');
  const a = repeatCapture({ response: '{"chart":{"stars":[9007199254740993,2]}}' });
  const b = repeatCapture({ seed: 'two', response: '{"chart":{"stars":[9007199254740992,2]}}' });
  const c = repeatCapture({ seed: 'three', response: '{ "chart": { "stars": [ 9.007199254740993e15, 2 ] } }' });
  const prelude = repeatCapture({ seed: 'prelude', request: '{ }' });
  b.cases.unshift(prelude.cases[0]);
  b.meta.planned = b.meta.caseCount = 2;
  const report = compareReferenceRepeats([a, b, c]);
  assert.equal(report.status, 'divergent');
  assert.equal(report.unpairedCount, 1);
  const [repeated] = report.groups;
  assert.equal(repeated.first.id, 'one');
  assert.equal(repeated.first.phasis, 'Observe:0');
  assert.equal(repeated.acrossCaptures, true);
  assert.equal(repeated.requestSha256, sha('{}'));
  assert.deepEqual(repeated.repetitions.map(row => [row.id, row.capture, row.index, row.differenceCount]),
    [['two', 1, 1, 1], ['three', 2, 0, 0]]);
  assert.deepEqual(repeated.repetitions[0].samplePaths, ['/chart/stars/0']);
  assert.equal(compareReferenceRepeats([a, c]).status, 'stable');
  assert.equal(compareReferenceRepeats([a, repeatCapture({ seed: 'order',
    response: '{"chart":{"stars":[2,9007199254740993]}}' })]).status, 'divergent');
  assert.equal(compareReferenceRepeats([a, repeatCapture({ seed: 'error', status: 500,
    response: a.cases[0].decodedText })]).groups[0].repetitions[0].samplePaths[0], '/$status');
  const sameCapture = { ...a, meta: { ...a.meta, planned: 2, caseCount: 2 }, cases: [a.cases[0], c.cases[0]] };
  assert.equal(compareReferenceRepeats([sameCapture]).groups[0].acrossCaptures, false);
  assert.throws(() => compareReferenceRepeats([a, prelude]), /no repeated/i);
});

test('reference repeatability rejects unbound responses and unlike sources before comparison', async () => {
  const { compareReferenceRepeats } = await import('../audit/compare-reference-repeats.mjs');
  const a = repeatCapture();
  for (const changed of [repeatCapture({ version: 'e'.repeat(40) }), repeatCapture({ engine: 'f'.repeat(64) })]) {
    assert.throws(() => compareReferenceRepeats([a, changed]), /same reference release and runtime/i);
  }
  const instrumented = repeatCapture({ seed: 'observed' });
  instrumented.meta.snapshotBefore.runtime.process.referencePythonProfile = 'Fast:Observe:KeepSwiss';
  assert.throws(() => compareReferenceRepeats([a, instrumented]), /requires a diagnostic plan/i);
  instrumented.meta.diagnostic = 'repeated-reference-requests';
  assert.equal(compareReferenceRepeats([a, instrumented]).status, 'stable');
  const b = repeatCapture({ seed: 'two' });
  b.cases[0].decodedText = '{"corrupt":true}';
  assert.throws(() => compareReferenceRepeats([a, b]), /response hash/i);
  b.cases[0].decodedSha256 = sha(b.cases[0].decodedText);
  assert.throws(() => compareReferenceRepeats([a, b]), /plaintext response/i);
  b.meta.snapshotAfter = { ...b.meta.snapshotBefore, runtime: { different: true } };
  assert.throws(() => compareReferenceRepeats([a, b]), /incomplete/i);
  assert.throws(() => compareReferenceRepeats([a, repeatCapture({ seed: 'duplicate',
    response: '{"same":1,"same":2}' })]), /invalid exact JSON/i);
});

test('identical reference inputs can verify exact variants without advancing the original replay', async () => {
  const { compareReferenceVariants } = await import('../audit/compare-reference-repeats.mjs');
  const original = repeatCapture({ response: '{"chart":{"stars":[9007199254740993,2]}}' }).cases[0];
  const changed = repeatCapture({ seed: 'warm', response: '{"chart":{"stars":[9007199254740992,2]}}' }).cases[0];
  const response = { ...changed, decodedText: '{"Result":{"chart":{"stars":[9007199254740992,2]}}}' };
  const comparison = { mode: 'full-json', arrayOrder: 'preserve', numericPolicy: 'exact',
    referencePointer: '', candidatePointer: '/Result', excludedPointers: [] };
  const result = compareReferenceVariants({ original, alternatives: [original, changed],
    candidates: [response, response], comparison });
  assert.equal(result.status, 'reference-variant');
  assert.equal(result.baselineMatch, false);
  assert.deepEqual(result.alternatives.map(row => [row.referenceDifferenceCount, row.candidateMatch]),
    [[0, false], [1, true]]);
  assert.equal(compareReferenceVariants({ original, alternatives: [original],
    candidates: [response, response], comparison }).status, 'unresolved');
  assert.equal(compareReferenceVariants({ original, alternatives: [changed],
    candidates: [response, { ...response, decodedText: '{"Result":{"chart":{"stars":[2,9007199254740992]}}}' }],
    comparison }).status, 'candidate-varies');
  assert.throws(() => compareReferenceVariants({ original, alternatives: [{ ...changed, requestText: '{ }' }],
    candidates: [response, response], comparison }), /reference input/i);
  assert.throws(() => compareReferenceVariants({ original, alternatives: [changed],
    candidates: [response, response], comparison: { ...comparison, excludedPointers: ['/coreVersion'] } }), /exact comparison/i);
  const errored = { ...original, httpStatus: 500, decodedText: '{"error":"original failure"}' };
  const failedReference = { ...changed, upstreamAssertionError: 'original test rejected the chart' };
  assert.equal(compareReferenceVariants({ original, alternatives: [failedReference],
    candidates: [response, response], comparison }).status, 'unresolved');
  const errorResult = compareReferenceVariants({ original, alternatives: [errored, changed],
    candidates: [response, response], comparison: { ...comparison, referencePointer: '/Result' } });
  assert.equal(errorResult.status, 'unresolved');
  assert.ok(errorResult.alternatives[0].candidateDifferenceCount > 0);
});

test('variant conditions count exact observations per original case and independently started Python processes', async () => {
  const { summarizeVariantConditions } = await import('../audit/compare-reference-repeats.mjs');
  const fast = 'Fast:Off:KeepSwiss', fresh = 'Fresh:Off:KeepSwiss';
  const python = (referencePythonProfile, pid, startTicks) => ({ referencePythonProfile, pid, startTicks, sha256: sha('python') });
  const first = python(fast, 7, '101');
  const captures = [
    { referenceProcess: { pid: 81 }, pairedPython: first },
    { referenceProcess: { pid: 82 }, pairedPython: first },
    { referenceProcess: python(fast, 7, '102') },
    { referenceProcess: python(fresh, 8, '103') },
  ];
  const hit = capture => ({ capture, candidateMatch: true });
  const observed = (sourceId, id, alternatives, overrides = {}) => ({
    sourceId, id, archivedCandidateMatches: true, candidateDifferenceCount: 0, alternatives, ...overrides,
  });
  const cases = [
    observed('java', 'shared', [hit(0), hit(1), hit(2), { capture: 3, candidateMatch: false }]),
    observed('python', 'shared', [hit(0), hit(1), hit(3)]),
    observed('java', 'assertion', [hit(0), { ...hit(2), upstreamAssertionError: 'reference test failed' }]),
    observed('java', 'unstable', [hit(2)], { candidateDifferenceCount: 1 }),
    observed('python', 'changed', [hit(2)], { archivedCandidateMatches: false }),
    { sourceId: 'python', id: 'failed', status: 'replay-error', alternatives: [{ capture: 3 }] },
  ];
  assert.deepEqual(summarizeVariantConditions(cases, captures), [
    { profile: fast, cases: 5, observations: 9, excludedObservations: 3, matchingObservations: 6,
      casesWithMatch: 3, casesAlwaysMatched: 2, casesAlwaysMatchedAcrossProcesses: 1 },
    { profile: fresh, cases: 3, observations: 3, excludedObservations: 1, matchingObservations: 1,
      casesWithMatch: 1, casesAlwaysMatched: 1, casesAlwaysMatchedAcrossProcesses: 0 },
  ]);
  for (const other of [python(fast, 99, undefined), python(undefined, 99, '104')]) {
    const rows = summarizeVariantConditions([observed('python', 'one', [hit(0), hit(1)])],
      [{ referenceProcess: first }, { referenceProcess: other }]);
    assert.equal(rows.reduce((total, row) => total + row.casesAlwaysMatchedAcrossProcesses, 0), 0);
  }
});

async function server(t, handler) {
  const app = http.createServer(handler);
  await new Promise(resolve => app.listen(0, '127.0.0.1', resolve));
  t.after(() => new Promise(resolve => app.close(resolve)));
  return `http://127.0.0.1:${app.address().port}`;
}

test('HTTP capture retains exact request bytes, failure status and decoded response', async t => {
  const input = '{ "n":9007199254740993,"label":"冬至" }';
  const output = '{"error":"invalid", "n":9007199254740993}';
  let received;
  const origin = await server(t, async (req, res) => {
    const chunks = []; for await (const chunk of req) chunks.push(chunk);
    received = Buffer.concat(chunks).toString('utf8');
    res.writeHead(422, { 'content-type': 'application/json', 'x-horosa-reference-phasis': 'Observe:0',
      'set-cookie': 'private=value' }); res.end(output);
  });
  const row = await postJson({ origin, endpoint: '/sample', requestText: input });
  assert.equal(received, input);
  assert.equal(row.httpStatus, 422);
  assert.equal(row.requestSha256, sha(input));
  assert.equal(row.decodedText, output);
  assert.equal(row.decodedSha256, sha(output));
  assert.equal(Buffer.from(row.rawBodyBase64, 'base64').toString(), output);
  assert.equal(row.rawBodySha256, sha(output));
  assert.equal(row.responseHeaders['x-horosa-reference-phasis'], 'Observe:0');
  assert.equal(row.responseHeaders['set-cookie'], undefined);
});

test('upstream frozen chart validates the exact body set, epoch and declared longitude tolerance', () => {
  const source = { id: 'epoch/geo', endpoint: '/chart3d/state',
    upstreamCase: { test: 'test_frozen_longitudes_all_centers', julianDay: 2451545, expectedLongitudes: { Sun: 280.123456 } } };
  const sample = { jd: 2451545, bodies: [{ id: 'Sun', lon: 280.1234565 }] };
  assert.doesNotThrow(() => validateUpstreamCase(source, { httpStatus: 200, decodedText: JSON.stringify(sample) }));
  for (const value of [{ ...sample, jd: 2451544 }, { ...sample, bodies: [] },
    { ...sample, bodies: [...sample.bodies, ...sample.bodies] },
    { ...sample, bodies: [{ id: 'Sun', lon: 280.123458 }] }]) {
    assert.throws(() => validateUpstreamCase(source, { httpStatus: 200, decodedText: JSON.stringify(value) }), /upstream frozen/i);
  }
  assert.throws(() => validateUpstreamCase(source, { httpStatus: 500, decodedText: JSON.stringify(sample) }), /upstream frozen/i);
});

test('raw encrypted bytes remain distinct from decoded JSON and redirects are not followed', async t => {
  let escaped = false;
  const origin = await server(t, (req, res) => {
    if (req.url === '/target') escaped = true;
    res.writeHead(302, { encrypted: '1', location: '/target' }); res.end('wire-data');
  });
  const row = await postJson({ origin, endpoint: '/source', requestText: '{}',
    decode: (text, headers) => headers.encrypted === '1' && text === 'wire-data' ? '{"ok":true}' : text });
  assert.equal(row.httpStatus, 302);
  assert.equal(escaped, false);
  assert.equal(row.rawBodySha256, sha('wire-data'));
  assert.equal(row.decodedText, '{"ok":true}');
});

test('capture refuses non-loopback origins and endpoint escapes before sending', async () => {
  for (const [origin, endpoint] of [['https://example.com', '/test'], ['http://127.0.0.1:80', '//example.com'],
    ['http://127.0.0.1:80', '/test?x=1'], ['http://127.0.0.1:80', '/a/../test']]) {
    await assert.rejects(postJson({ origin, endpoint, requestText: '{}' }), /loopback|endpoint/);
  }
});

test('recording does not mark non-JSON observations, interrupted calls or changed snapshots complete', async () => {
  const cases = [{ id: 'one', endpoint: '/test', requestText: '{}' }];
  const valid = { httpStatus: 200, decodedText: '{"value":1}' };
  const stable = { sources: { a: 'hash' }, runtime: { pid: 3 }, inputs: { b: 'hash' } };
  const ok = await recordBatch({ cases, capture: async () => valid, snapshot: async () => stable });
  assert.equal(ok.meta.complete, true);
  const broken = await recordBatch({ cases, capture: async () => ({ ...valid, decodedText: '<html>bad</html>' }), snapshot: async () => stable });
  assert.equal(broken.meta.complete, false);
  assert.equal(broken.meta.faults, 1);
  let snapshots = 0;
  const changed = await recordBatch({ cases, capture: async () => valid,
    snapshot: async () => ({ ...stable, inputs: { b: String(snapshots++) } }) });
  assert.equal(changed.meta.complete, false);
  assert.equal(changed.meta.inputsUnchanged, false);
  const failed = await recordBatch({ cases, capture: async () => { throw Error('connection lost'); }, snapshot: async () => stable });
  assert.equal(failed.meta.complete, false);
  assert.match(failed.cases[0].recordingError, /connection lost/);
});

test('the recorder timestamps every request window, including transport failures', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 0, 1) });
  const cases = ['ok', 'fails'].map(id => ({
    id, endpoint: '/test', requestText: '{}', startedUtc: 'from the plan', finishedUtc: 'from the plan',
  }));
  const recording = await recordBatch({ cases, snapshot: () => ({}), capture: async item => {
    t.mock.timers.tick(10);
    if (item.id === 'fails') throw Error('connection lost');
    return { httpStatus: 200, decodedText: '{}', startedUtc: 'from the response', finishedUtc: 'from the response' };
  } });
  assert.equal(recording.meta.caseTiming, 'utc-request-window-v1');
  assert.deepEqual(recording.cases.map(({ startedUtc, finishedUtc }) => [startedUtc, finishedUtc]), [
    ['2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.010Z'],
    ['2026-01-01T00:00:00.010Z', '2026-01-01T00:00:00.020Z'],
  ]);
  assert.match(recording.cases[1].recordingError, /connection lost/);
});

test('full subtree comparison preserves numeric tokens, order and missing fields', () => {
  const comparison = { referencePointer: '', candidatePointer: '/Result', excludedPointers: [] };
  const reference = { httpStatus: 200, decodedText: '{"n":9007199254740993,"list":[1,2]}' };
  const response = body => ({ httpStatus: 200, decodedText: body });
  assert.equal(compareFinalResponse({ reference, candidate: response('{"Result":{"n":9007199254740993,"list":[1,2]}}'), comparison }).ok, true);
  for (const body of ['{"Result":{"n":9007199254740992,"list":[1,2]}}',
    '{"Result":{"n":9007199254740993,"list":[2,1]}}', '{"Result":{"n":9007199254740993}}']) {
    assert.equal(compareFinalResponse({ reference, candidate: response(body), comparison }).ok, false);
  }
});

test('dice source equality permits only the two observed set order changes', () => {
  const endpoint = 'reference/python/predict/dice';
  const comparison = { referencePointer: '', candidatePointer: '/Result', excludedPointers: [] };
  const response = decodedText => ({ httpStatus: 200, decodedText });
  const source = '{"diceChart":{"chart":{"houses":[{"id":"House1","planets":["Sun","Moon","Moon"]}],"stars":[{"id":"Sun","stars":[[9007199254740993],[2]]},{"id":"Moon","stars":[]}]}}}';
  const changed = '{"diceChart":{"chart":{"houses":[{"id":"House1","planets":["Moon","Sun","Moon"]}],"stars":[{"id":"Moon","stars":[]},{"stars":[[9007199254740993],[2]],"id":"Sun"}]}}}';
  const args = body => ({ reference: response(source), candidate: response(`{"Result":${body}}`), comparison });
  assert.equal(compareFinalResponse(args(changed)).ok, false);
  assert.equal(compareDiceSourceResponse({ ...args(changed), endpoint }).ok, true);
  for (const body of [changed.replace('9007199254740993', '9007199254740992'),
    changed.replace('[9007199254740993],[2]', '[2],[9007199254740993]'),
    changed.replace('"Sun","Moon"', '"Sun"'),
    changed.replace('"Moon","Sun","Moon"', '"Moon","Sun","Moon","Sun"'),
    changed.replace('"Moon","Sun","Moon"', '"Sun","Sun","Moon"'),
    changed.replace('"id":"Moon","stars":[]', '"id":"Mars","stars":[]'),
    changed.replace('"id":"Moon","stars":[]', '"id":"Moon"')]) {
    assert.equal(compareDiceSourceResponse({ ...args(body), endpoint }).ok, false);
  }
  const statusMismatch = args(changed);
  statusMismatch.candidate.httpStatus = 500;
  assert.equal(compareDiceSourceResponse({ ...statusMismatch, endpoint }).ok, false);
  assert.throws(() => compareDiceSourceResponse({ ...args(changed), endpoint: 'reference/python/chart' }), /dice/i);
});

test('India rectification duration is validated before its measured value is omitted', () => {
  const reference = { httpStatus: 200, decodedText: '{"available":true,"elapsedMs":5.4,"samples":[{"score":1}]}' };
  const response = value => ({ httpStatus: 200, decodedText: '{"Result":'+value+'}' });
  const comparison = { mode: 'full-json', numericPolicy: 'exact', referencePointer: '',
    candidatePointer: '/Result', excludedPointers: [],
    measurement: { kind: 'india-rectify-elapsed-ms', pointer: '/elapsedMs' } };
  assert.equal(compareFinalResponse({ reference, candidate: response('{"available":true,"elapsedMs":0.2,"samples":[{"score":1}]}'), comparison }).ok, true);
  assert.equal(compareFinalResponse({ reference, candidate: response('{"available":true,"elapsedMs":0.2,"samples":[{"score":1}]}'),
    comparison: { ...comparison, measurement: undefined } }).ok, false);
  for (const value of ['null', '"5.4"', '-0.1', '1e400']) {
    assert.equal(compareFinalResponse({ reference, candidate: response('{"available":true,"elapsedMs":'+value+',"samples":[{"score":1}]}'), comparison }).ok, false);
  }
  for (const value of ['{"available":true,"samples":[{"score":1}]}',
    '{"available":true,"elapsedMs":0.2,"samples":[{"score":1.0000000000000001}]}',
    '{"available":true,"elapsedMs":0.2,"samples":[]}']) {
    assert.equal(compareFinalResponse({ reference, candidate: response(value), comparison }).ok, false);
  }
  assert.equal(compareFinalResponse({ reference: { ...reference, decodedText: '{"elapsedMs":null}' },
    candidate: response('{"elapsedMs":0.2}'), comparison }).ok, false);
  assert.equal(compareFinalResponse({ reference, candidate: response('{"available":true,"elapsedMs":5.4,"samples":[{"score":1}]}'),
    comparison: { ...comparison, measurement: { kind: 'india-rectify-elapsed-ms', pointer: '/samples' } } }).ok, false);
  const javaReference = { httpStatus: 200, decodedText: '{"ResultCode":0,"Result":{"elapsedMs":5.4,"available":true}}' };
  assert.equal(compareFinalResponse({ reference: javaReference,
    candidate: { httpStatus: 200, decodedText: '{"ResultCode":0,"Result":{"elapsedMs":0,"available":true}}' },
    comparison: { ...comparison, candidatePointer: '', measurement: { kind: 'india-rectify-elapsed-ms', pointer: '/Result/elapsedMs' } } }).ok, true);
});

test('technique replay sends the recorded request and binds both responses to the audited case', async t => {
  let received;
  const origin = await server(t, async (req, res) => {
    let text = ''; for await (const chunk of req) text += chunk;
    received = text;
    res.end('{"ResultCode":0,"Result":{"n":9007199254740993}}');
  });
  const requestText = '{"n":9007199254740993}', decodedText = '{"n":9007199254740993}';
  const comparison = { mode: 'full-json', numericPolicy: 'exact', referencePointer: '', candidatePointer: '/Result', excludedPointers: [] };
  const row = { id: 'recorded', endpoint: '/sample', requestText, requestSha256: sha(requestText), decodedText, decodedSha256: sha(decodedText), httpStatus: 200 };
  const bytes = Buffer.from(JSON.stringify({ cases: [row] }));
  const coverage = { entries: [{ sourceId: 'source', candidate: { adapter: 'native-endpoint', endpoint: 'sample' },
    cases: [{ id: 'case', comparison, recording: { path: 'source.json', sha256: sha(bytes), index: 0, id: 'recorded' } }] }] };
  const expected = { sourceId: 'source', id: 'case', requestSha256: sha(requestText), referenceSha256: sha(decodedText),
    comparisonSha256: sha(JSON.stringify(comparison, Object.keys(comparison).sort())) };
  const audited = { ok: true, issues: [], expectedCases: [expected] };
  const result = await replayTechniqueCases({ origin, coverage, audited, readFile: () => bytes });
  assert.equal(received, '{"endpoint":"sample","params":'+requestText+'}');
  assert.equal(result.cases[0].status, 'passed');
  assert.ok(Number.isFinite(result.cases[0].elapsedMs) && result.cases[0].elapsedMs >= 0);
  assert.equal(result.cases[0].requestSha256, sha(requestText));
  assert.equal(result.cases[0].referenceSha256, sha(decodedText));
  assert.equal(result.counts.passed, 1);
  let sent = false;
  const rejected = await replayTechniqueCases({ origin, coverage, audited, readFile: () => Buffer.from('{}'),
    send: async () => { sent = true; } });
  assert.equal(rejected.status, 'invalid');
  assert.equal(sent, false);
});

test('replay binds the complete nested duration policy before sending', async () => {
  const comparison = { mode: 'full-json', numericPolicy: 'exact', referencePointer: '',
    candidatePointer: '/Result', excludedPointers: [],
    measurement: { kind: 'india-rectify-elapsed-ms', pointer: '/elapsedMs' } };
  const row = { id: 'scan', endpoint: '/india/rectify', requestText: '{}',
    decodedText: '{"available":true,"elapsedMs":1}', httpStatus: 200 };
  const bytes = Buffer.from(JSON.stringify({ cases: [row] }));
  const coverage = { entries: [{ sourceId: 'IndiaAstroSrv.rectify',
    candidate: { adapter: 'native-endpoint', endpoint: 'reference/python/india/rectify' },
    cases: [{ id: 'scan', comparison, recording: { path: 'source.json', sha256: sha(bytes), index: 0, id: 'scan' } }] }] };
  const expected = { sourceId: 'IndiaAstroSrv.rectify', id: 'scan', requestSha256: sha(row.requestText),
    referenceSha256: sha(row.decodedText), comparisonSha256: sha(JSON.stringify({
      candidatePointer: '/Result', excludedPointers: [],
      measurement: { kind: 'india-rectify-elapsed-ms', pointer: '/elapsedMs' },
      mode: 'full-json', numericPolicy: 'exact', referencePointer: '',
    })) };
  let sent = 0;
  const send = async () => { sent++; return { httpStatus: 200, decodedText: '{"Result":{"available":true,"elapsedMs":2}}' }; };
  const args = { origin: 'http://127.0.0.1:8090', coverage,
    audited: { issues: [], expectedCases: [expected] }, readFile: () => bytes, send };
  assert.equal((await replayTechniqueCases(args)).status, 'passed');
  assert.equal(sent, 1);
  comparison.measurement.pointer = '/samples';
  assert.equal((await replayTechniqueCases(args)).status, 'invalid');
  assert.equal(sent, 1);
});

test('replay retains strict dice observations alongside the opt-in source-set result', async () => {
  const comparison = { mode: 'full-json', referencePointer: '', candidatePointer: '/Result',
    numericPolicy: 'exact', excludedPointers: [], sourceSets: 'predict-dice-v1' };
  const decodedText = '{"diceChart":{"chart":{"houses":[{"planets":["Sun","Moon"]}],"stars":[]}}}';
  const row = { id: 'source', endpoint: '/predict/dice', requestText: '{}', decodedText, httpStatus: 200 };
  const bytes = Buffer.from(JSON.stringify({ cases: [row] }));
  const candidate = { adapter: 'native-endpoint', endpoint: 'reference/python/predict/dice' };
  const coverage = { entries: [{ sourceId: 'dice', candidate,
    cases: [{ id: 'case', comparison, recording: { path: 'source.json', sha256: sha(bytes), index: 0, id: 'source' } }] }] };
  const expected = { sourceId: 'dice', id: 'case', requestSha256: sha(row.requestText),
    referenceSha256: sha(decodedText), comparisonSha256: sha(JSON.stringify(comparison, Object.keys(comparison).sort())) };
  const response = { httpStatus: 200, decodedText: '{"Result":' + decodedText.replace('"Sun","Moon"', '"Moon","Sun"') + '}' };
  let sent = 0, retained;
  const args = { origin: 'http://127.0.0.1:8090', coverage,
    audited: { issues: [], expectedCases: [expected] }, readFile: () => bytes,
    send: async () => { sent++; return response; }, onCandidate: evidence => { retained = evidence.response; } };
  const result = await replayTechniqueCases(args);
  assert.equal(result.status, 'passed');
  assert.equal(result.cases[0].strict.ok, false);
  assert.equal(result.cases[0].sourceSets.ok, true);
  assert.equal(result.cases[0].comparisonPolicy, 'predict-dice-v1');
  assert.deepEqual(retained, response);
  for (const policy of ['all-arrays', null, {}]) {
    comparison.sourceSets = policy;
    expected.comparisonSha256 = sha(JSON.stringify(comparison, Object.keys(comparison).sort()));
    assert.equal((await replayTechniqueCases(args)).status, 'invalid');
  }
  comparison.sourceSets = 'predict-dice-v1';
  expected.comparisonSha256 = sha(JSON.stringify(comparison, Object.keys(comparison).sort()));
  candidate.endpoint = 'reference/python/chart';
  const invalid = await replayTechniqueCases(args);
  assert.equal(invalid.status, 'invalid');
  assert.equal(sent, 1);
});

test('bounded replay rechecks the recording after preflight before sending its bytes', async () => {
  const comparison = { mode: 'full-json', numericPolicy: 'exact', referencePointer: '',
    candidatePointer: '/Result', excludedPointers: [] };
  const row = { id: 'source', endpoint: '/source', requestText: '{}', decodedText: '{"value":1}', httpStatus: 200 };
  const bytes = Buffer.from(JSON.stringify({ cases: [row] }));
  const coverage = { entries: [{ sourceId: 'one', candidate: { adapter: 'native-endpoint', endpoint: 'source' },
    cases: [{ id: 'source', comparison, recording: { path: 'source.json', sha256: sha(bytes), index: 0, id: 'source' } }] }] };
  const wanted = { sourceId: 'one', id: 'source', requestSha256: sha(row.requestText),
    referenceSha256: sha(row.decodedText), comparisonSha256: sha(JSON.stringify(comparison, Object.keys(comparison).sort())) };
  let reads = 0, sent = 0;
  const result = await replayTechniqueCases({ origin: 'http://127.0.0.1:8090', coverage,
    audited: { issues: [], expectedCases: [wanted] },
    readFile: () => ++reads === 1 ? bytes : Buffer.from('{}'),
    send: async () => { sent++; return { httpStatus: 200, decodedText: '{"Result":{"value":1}}' }; } });
  assert.equal(result.status, 'invalid');
  assert.equal(result.complete, false);
  assert.equal(sent, 0);
  assert.equal(result.diagnostics.at(-1).code, 'REPLAY_RECORDING_CHANGED');
});

test('bounded replay evicts prior shards and rejects a later invalid shard before all sends', async () => {
  const comparison = { mode: 'full-json', numericPolicy: 'exact', referencePointer: '',
    candidatePointer: '/Result', excludedPointers: [] };
  const rows = ['one', 'two'].map(id => ({ id, endpoint: '/source', requestText: '{}',
    decodedText: JSON.stringify({ id }), httpStatus: 200 }));
  const recordings = new Map(rows.map(row => [row.id + '.json', Buffer.from(JSON.stringify({ cases: [row] }))]));
  const coverage = { entries: rows.map(row => ({ sourceId: row.id,
    candidate: { adapter: 'native-endpoint', endpoint: 'source' },
    cases: [{ id: row.id, comparison, recording: { path: row.id + '.json',
      sha256: sha(recordings.get(row.id + '.json')), index: 0, id: row.id } }] })) };
  const audited = { issues: [], expectedCases: rows.map(row => ({ sourceId: row.id, id: row.id,
    requestSha256: sha(row.requestText), referenceSha256: sha(row.decodedText),
    comparisonSha256: sha(JSON.stringify(comparison, Object.keys(comparison).sort())) })) };
  const reads = [];
  let sends = 0;
  const args = { origin: 'http://127.0.0.1:8090', coverage, audited,
    readFile: name => { reads.push(name); return recordings.get(name); },
    send: async () => ({ httpStatus: 200, decodedText: '{"Result":' + rows[sends++].decodedText + '}' }) };
  assert.equal((await replayTechniqueCases(args)).status, 'passed');
  assert.deepEqual(reads, ['one.json', 'two.json', 'one.json', 'two.json']);
  assert.equal(sends, 2);
  sends = 0;
  const invalid = await replayTechniqueCases({ ...args,
    readFile: name => name === 'two.json' ? Buffer.from('{}') : recordings.get(name) });
  assert.equal(invalid.status, 'invalid');
  assert.equal(invalid.diagnostics.at(-1).code, 'REPLAY_PLAN_INVALID');
  assert.equal(sends, 0);
});

function parallelReplayFixture(groupCount = 6) {
  const comparison = { mode: 'full-json', numericPolicy: 'exact', referencePointer: '',
    candidatePointer: '/Result', excludedPointers: [] };
  const recordings = new Map(), expectedCases = [], entries = [];
  for (let group = 0; group < groupCount; group++) {
    const sourceId = `technique-${group}`, file = `${sourceId}.json`;
    const rows = [0, 1].map(index => ({ id: `${sourceId}/${index}`, endpoint: '/source',
      requestText: JSON.stringify({ id: `${sourceId}/${index}` }),
      decodedText: JSON.stringify({ id: `${sourceId}/${index}` }), httpStatus: 200 }));
    const bytes = Buffer.from(JSON.stringify({ cases: rows }));
    recordings.set(file, bytes);
    const cases = rows.map((row, index) => {
      expectedCases.push({ sourceId, id: row.id, requestSha256: sha(row.requestText),
        referenceSha256: sha(row.decodedText),
        comparisonSha256: sha(JSON.stringify(comparison, Object.keys(comparison).sort())) });
      return { id: row.id, comparison, recording: { path: file, sha256: sha(bytes), index, id: row.id } };
    });
    entries.push({ sourceId, candidate: { adapter: 'native-endpoint', endpoint: sourceId }, cases });
  }
  return { origin: 'http://127.0.0.1:8090', coverage: { entries },
    audited: { issues: [], expectedCases }, readFile: name => recordings.get(name), recordings };
}

test('parallel replay bounds active techniques, keeps each technique sequential and reports in plan order', async () => {
  const fixture = parallelReplayFixture(), pending = [], started = [], finished = [], evidence = [], reads = [];
  let active = 0, peak = 0;
  const run = replayTechniqueCases({ ...fixture, concurrency: 4,
    readFile: name => { reads.push(name); return fixture.readFile(name); },
    send: async ({ requestText }) => {
      const id = JSON.parse(requestText).params.id;
      const [source, index] = id.split('/');
      if (index === '1') assert.ok(finished.includes(`${source}/0`), 'same technique must be sequential');
      started.push(id); peak = Math.max(peak, ++active);
      await new Promise(resolve => pending.push({ id, resolve }));
      active--; finished.push(id);
      return { httpStatus: 200, decodedText: '{"Result":' + JSON.stringify({ id }) + '}' };
    },
    onCandidate: ({ wanted, response }) => { evidence.push(wanted.id); return { body: sha(response.decodedText) }; },
  });
  assert.deepEqual(started, [0, 1, 2, 3].map(index => `technique-${index}/0`));
  for (let completed = 0; completed < 12; completed++) {
    assert.ok(pending.length > 0);
    // Complete later groups first to ensure completion order differs.
    pending.pop().resolve();
    await new Promise(resolve => setImmediate(resolve));
  }
  const result = await run;
  assert.equal(peak, 4); assert.equal(active, 0);
  assert.equal(result.status, 'passed'); assert.equal(result.complete, true);
  assert.deepEqual(result.counts, { collected: 12, passed: 12, failed: 0, skipped: 0, todo: 0, cancelled: 0 });
  assert.deepEqual(result.cases.map(item => item.id), fixture.audited.expectedCases.map(item => item.id));
  assert.notDeepEqual(evidence, result.cases.map(item => item.id));
  assert.ok(result.cases.every(item => item.evidence.body === item.candidateResponseSha256));
  // One preflight read plus one worker read per shard, with no interleaving thrash.
  for (let index = 0; index < 6; index++) assert.equal(reads.filter(name => name === `technique-${index}.json`).length, 2);
});

test('parallel replay retains failed requests while completing the other techniques', async () => {
  const fixture = parallelReplayFixture();
  const result = await replayTechniqueCases({ ...fixture, concurrency: 4, send: async ({ requestText }) => {
    const id = JSON.parse(requestText).params.id;
    if (id === 'technique-1/0') throw Error('connection lost');
    return { httpStatus: 200, decodedText: '{"Result":' + JSON.stringify({ id }) + '}' };
  } });
  assert.equal(result.status, 'failed'); assert.equal(result.complete, true);
  assert.deepEqual(result.counts, { collected: 12, passed: 11, failed: 1, skipped: 0, todo: 0, cancelled: 0 });
  assert.equal(result.cases[2].id, 'technique-1/0');
  assert.match(result.cases[2].error, /connection lost/);
  assert.equal(result.cases[3].status, 'passed');
});

test('parallel replay validates every shard before any send and drains active calls after a recording changes', async () => {
  const fixture = parallelReplayFixture();
  let sends = 0;
  const invalid = await replayTechniqueCases({ ...fixture, concurrency: 4,
    readFile: name => name === 'technique-5.json' ? Buffer.from('{}') : fixture.readFile(name),
    send: async () => { sends++; },
  });
  assert.equal(invalid.status, 'invalid'); assert.equal(sends, 0);
  const reads = new Map(); let release;
  const run = replayTechniqueCases({ ...fixture, concurrency: 4,
    readFile: name => {
      reads.set(name, (reads.get(name) ?? 0) + 1);
      return name === 'technique-1.json' && reads.get(name) > 1 ? Buffer.from('{}') : fixture.readFile(name);
    },
    send: async ({ requestText }) => {
      sends++;
      await new Promise(resolve => { release = resolve; });
      return { httpStatus: 200, decodedText: '{"Result":' + JSON.stringify(JSON.parse(requestText).params) + '}' };
    },
  });
  assert.equal(sends, 1);
  release();
  const changed = await run;
  assert.equal(changed.status, 'invalid'); assert.equal(changed.complete, false);
  assert.equal(sends, 1); assert.equal(changed.cases.length, 1);
  assert.equal(changed.cases[0].status, 'passed');
  assert.equal(changed.diagnostics.at(-1).code, 'REPLAY_RECORDING_CHANGED');
});

test('technique concurrency rejects invalid limits before reading recordings or sending', async () => {
  for (const concurrency of [0, -1, 1.5, 17, '4', null]) {
    await assert.rejects(replayTechniqueCases({ concurrency,
      readFile: () => assert.fail('unexpected recording read'), send: () => assert.fail('unexpected request') }), /concurrency/);
  }
});

test('a failed upstream assertion preserves the HTTP recording and still fails exact replay', async () => {
  const requestText = '{}';
  const decodedText = '{"jd":2451545,"bodies":[{"id":"Sun","lon":280.5}]}';
  const item = { id: 'frozen', endpoint: '/chart3d/state', requestText,
    upstreamCase: { test: 'test_frozen_longitudes_all_centers', julianDay: 2451545, expectedLongitudes: { Sun: 280 } } };
  const observed = { httpStatus: 200, decodedText };
  const recording = await recordBatch({ cases: [item], capture: async () => observed, snapshot: async () => ({}) });
  assert.equal(recording.meta.complete, true);
  assert.equal(recording.meta.faults, 0);
  assert.deepEqual(recording.meta.upstreamAssertions, { passed: 0, failed: 1 });
  assert.match(recording.cases[0].upstreamAssertionError, /Sun/);
  assert.equal(recording.cases[0].recordingError, undefined);
  assert.equal(recording.cases[0].decodedText, decodedText);

  const bytes = Buffer.from(JSON.stringify(recording));
  const comparison = { referencePointer: '', candidatePointer: '/Result', excludedPointers: [] };
  const coverage = { entries: [{ sourceId: 'Chart3DSrv.state',
    candidate: { adapter: 'native-endpoint', endpoint: 'reference/python/chart3d/state' },
    cases: [{ id: 'case', comparison, recording: { path: 'source.json', sha256: sha(bytes), index: 0, id: 'frozen' } }] }] };
  const expected = { sourceId: 'Chart3DSrv.state', id: 'case', requestSha256: sha(requestText),
    referenceSha256: sha(decodedText), comparisonSha256: sha(JSON.stringify(comparison, Object.keys(comparison).sort())) };
  let candidate;
  const replay = await replayTechniqueCases({ origin: 'http://127.0.0.1:8090', coverage,
    audited: { issues: [], expectedCases: [expected] }, readFile: () => bytes,
    send: async () => ({ httpStatus: 200, decodedText: '{"Result":' + decodedText + '}' }),
    onCandidate: event => { candidate = event; } });
  assert.equal(replay.status, 'failed');
  assert.equal(replay.counts.failed, 1);
  assert.deepEqual(replay.cases[0].differences, []);
  assert.match(replay.cases[0].referenceAssertion.error, /Sun/);
  assert.equal(candidate.status, 'failed');
  assert.equal(candidate.index, 0);
});

test('upstream polar case rejects incomplete or unsuccessful Qizheng results', async () => {
  const cases = [{ id: 'polar', endpoint: '/qizhengkin/pan', requestText: '{}',
    upstreamCase: { test: 'test_polar_births_produce_a_full_chart', label: 'South polar circle' } }];
  const entries = Array.from({ length: 15 }, (_, i) => ['field' + i, i === 0 ? '星'.repeat(21000) : i]);
  const complete = Object.fromEntries(entries);
  const snapshot = async () => ({});
  for (const [code, result, passes] of [
    [0, complete, true], [0, { ...complete, field0: Array(7500).fill(1) }, true],
    [0, Object.fromEntries(entries.slice(0, 14)), false],
    [0, { ...complete, field0: 'short' }, false], [0, Array(15).fill(entries[0][1]), false],
    [-1, complete, false],
  ]) {
    const decodedText = JSON.stringify({ ResultCode: code, Result: result });
    const capture = async () => ({ httpStatus: 200, decodedText });
    const recording = await recordBatch({ cases, capture, snapshot });
    assert.equal(recording.meta.complete, true);
    assert.deepEqual(recording.meta.upstreamAssertions, { passed: Number(passes), failed: Number(!passes) });
    assert.equal(recording.cases[0].decodedText, decodedText);
  }
});

test('upstream Babylon input requires a successful HTTP response with all four tables', () => {
  const item = { endpoint: '/astroextra/babylontables',
    upstreamCase: { test: 'test_babylon_tables.py', functions: ['test_goal_year_rows'] } };
  const complete = { paths: [{}], ziqpu: { rows: [{}] }, goalYear: [{}], phenomena: [{}] };
  assert.doesNotThrow(() => validateUpstreamCase(item, { httpStatus: 200, decodedText: JSON.stringify(complete) }));
  for (const [httpStatus, body] of [[500, complete], [200, { ...complete, phenomena: [] }],
    [200, { ...complete, ziqpu: {} }], [200, { Result: complete }]]) {
    assert.throws(() => validateUpstreamCase(item, { httpStatus, decodedText: JSON.stringify(body) }), /all four tables/);
  }
});

test('signed solar offset checks the integer seconds inside the successful Java envelope', () => {
  const item = { endpoint: '/bazi/direct', upstreamCase: { test: 'RealSunTimeOffsetTest', offsetSeconds: [-372, -372] } };
  const body = seconds => ({ ResultCode: 0, Result: { bazi: { timeOffset: seconds } } });
  const check = (httpStatus, tree) => validateUpstreamCase(item, { httpStatus, decodedText: JSON.stringify(tree) });
  assert.doesNotThrow(() => check(200, body(-372)));
  for (const [status, tree] of [[500, body(-372)], [200, body(-371)], [200, body('-372')],
    [200, { ...body(-372), ResultCode: -1 }], [200, { bazi: { timeOffset: -372 } }]]) {
    assert.throws(() => check(status, tree), /solar offset bounds/);
  }
});
