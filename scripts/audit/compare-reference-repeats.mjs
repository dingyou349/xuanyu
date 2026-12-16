// Diagnose response changes across request sequences without rewriting any golden.
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { gunzipSync, gzipSync } from 'node:zlib';
import { compareFinalResponse } from '../reference-test-workflow/adapters/reference-final.mjs';
import { compareCandidateIdentity } from '../reference-test-workflow/adapters/identity.mjs';
import { comparisonPolicySha256, techniqueCandidateRequest } from '../reference-test-workflow/adapters/technique-replay.mjs';
import { postJson, verifyReferenceCaptureMode } from './lib/technique-http.mjs';

const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const isDigest = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const isDigestMap = value => !!value && typeof value === 'object' && !Array.isArray(value) &&
  Object.keys(value).length > 0 && Object.values(value).every(isDigest);

function recordingIdentity(recording, index) {
  const meta = recording?.meta;
  const rows = recording?.cases;
  const { sources, runtime, inputs } = meta?.snapshotBefore ?? {};
  if (!Array.isArray(rows) || !rows.length || meta?.complete !== true || meta.faults !== 0 ||
      meta.planned !== rows.length || meta.caseCount !== rows.length ||
      meta.sourceUnchanged !== true || meta.runtimeUnchanged !== true || meta.inputsUnchanged !== true ||
      !isDeepStrictEqual(meta.snapshotBefore, meta.snapshotAfter) ||
      !['java-direct', 'python-direct'].includes(meta.source) || !/^[a-f0-9]{40}$/.test(meta.referenceRevision) ||
      !isDigestMap(sources) || !isDigestMap(inputs) || !isDigestMap(runtime?.artifacts) ||
      !isDigest(runtime?.process?.sha256) || (meta.source === 'java-direct' && !isDigest(runtime?.pairedPython?.sha256))) {
    throw Error(`Incomplete or unbound reference recording ${index}`);
  }
  verifyReferenceCaptureMode(runtime, meta.diagnostic);
  return { protocol: meta.source, revision: meta.referenceRevision, sources,
    artifacts: runtime.artifacts, executableSha256: runtime.process.sha256,
    ...(runtime.pairedPython && { pairedPythonSha256: runtime.pairedPython.sha256 }) };
}

function validateRow(row, protocol, capture, index, seen) {
  if (typeof row?.id !== 'string' || !row.id || seen.has(row.id) || row.recordingError ||
      typeof row.endpoint !== 'string' || !/^\/(?!\/)[A-Za-z0-9_/-]*$/.test(row.endpoint) ||
      !Number.isSafeInteger(row.httpStatus) || row.httpStatus < 100 || row.httpStatus > 599 ||
      typeof row.requestText !== 'string' || sha(row.requestText) !== row.requestSha256) {
    throw Error(`Invalid reference input at ${capture}:${index}`);
  }
  seen.add(row.id);
  const response = Buffer.from(row.rawBodyBase64 ?? '', 'base64');
  if (typeof row.decodedText !== 'string' || sha(row.decodedText) !== row.decodedSha256 ||
      response.toString('base64') !== row.rawBodyBase64 || sha(response) !== row.rawBodySha256) {
    throw Error(`Reference response hash mismatch at ${capture}:${index}`);
  }
  if ((protocol === 'python-direct' || row.encrypted !== true) && !response.equals(Buffer.from(row.decodedText))) {
    throw Error(`Reference plaintext response differs from decoded JSON at ${capture}:${index}`);
  }
  JSON.parse(row.requestText);
  JSON.parse(row.decodedText);
}

function exactDifferences(args) {
  const { differences } = compareFinalResponse(args);
  const invalid = differences.find(change => /^(?:invalid (?:reference|candidate) JSON|invalid full comparison policy)/.test(change.reason));
  if (invalid) throw Error('Invalid exact JSON or projection: ' + invalid.reason);
  return differences;
}

export function compareReferenceRepeats(recordings) {
  const inputs = new Map();
  let identity;
  recordings.forEach((recording, capture) => {
    const current = recordingIdentity(recording, capture);
    identity ??= current;
    if (!isDeepStrictEqual(identity, current)) throw Error('Captures must use the same reference release and runtime files');
    const seen = new Set();
    recording.cases.forEach((row, index) => {
      validateRow(row, current.protocol, capture, index, seen);
      const key = JSON.stringify([row.endpoint, row.requestText]);
      if (!inputs.has(key)) inputs.set(key, []);
      inputs.get(key).push({ capture, index, row });
    });
  });

  const summarize = ({ capture, index, row }) => ({ capture, index, id: row.id,
    httpStatus: row.httpStatus, decodedSha256: row.decodedSha256,
    ...(row.responseHeaders?.['x-horosa-reference-phasis'] && { phasis: row.responseHeaders['x-horosa-reference-phasis'] }),
    ...(row.upstreamAssertionError && { upstreamAssertionError: row.upstreamAssertionError }) });
  const groups = [];
  let unstableCount = 0;
  for (const [first, ...rest] of inputs.values()) {
    if (!rest.length) continue;
    const repetitions = rest.map(item => {
      const differences = exactDifferences({ reference: first.row, candidate: item.row });
      return { ...summarize(item), differenceCount: differences.length,
        samplePaths: differences.slice(0, 8).map(change => change.path) };
    });
    if (repetitions.some(item => item.differenceCount)) unstableCount++;
    groups.push({ endpoint: first.row.endpoint, requestSha256: first.row.requestSha256,
      acrossCaptures: rest.some(item => item.capture !== first.capture), first: summarize(first), repetitions });
  }
  if (!groups.length) throw Error('No repeated reference request with the same endpoint and bytes');
  return { version: 1, status: unstableCount ? 'divergent' : 'stable', identity,
    unpairedCount: inputs.size - groups.length, unstableCount, groups };
}

// A divergent reference has no single passing golden. The result is diagnostic
// even when the candidate reproduces one complete, independently recorded tree.
export function compareReferenceVariants({ original, alternatives, candidates, comparison }) {
  if (comparison?.mode !== 'full-json' || comparison.numericPolicy !== 'exact' ||
      comparison.arrayOrder !== 'preserve' || comparison.excludedPointers?.length !== 0 ||
      comparison.sourceSets !== undefined || comparison.measurement !== undefined) {
    throw Error('Expected exact comparison with no excluded fields');
  }
  if (candidates.length !== 2) throw Error('Expected two candidate observations');
  if (alternatives.some(row => row.endpoint !== original.endpoint || row.requestText !== original.requestText)) {
    throw Error('The reference input must be identical in every observation');
  }
  const candidateDifferenceCount = exactDifferences({ reference: candidates[0], candidate: candidates[1] }).length;
  const againstCandidate = reference => exactDifferences({ reference, candidate: candidates[0], comparison });
  const baseline = againstCandidate(original);
  const variations = alternatives.map(row => {
    // Both sides here use the reference envelope. The candidate may use a
    // different envelope, so its projection cannot be used for this comparison.
    const source = exactDifferences({ reference: original, candidate: row });
    const candidate = againstCandidate(row);
    return { id: row.id, referenceDifferenceCount: source.length,
      referenceSamplePaths: source.slice(0, 8).map(change => change.path),
      candidateDifferenceCount: candidate.length, candidateMatch: candidate.length === 0,
      ...(row.upstreamAssertionError && { upstreamAssertionError: row.upstreamAssertionError }) };
  });
  const reviewed = variations.filter(row => !row.upstreamAssertionError);
  let status = 'unresolved';
  if (candidateDifferenceCount) status = 'candidate-varies';
  else if (!variations.length) status = 'unobserved';
  else if (reviewed.some(row => row.referenceDifferenceCount) &&
    (baseline.length === 0 || reviewed.some(row => row.candidateMatch))) status = 'reference-variant';
  else if (baseline.length === 0) status = 'baseline-match';
  return { status, baselineMatch: baseline.length === 0, baselineDifferenceCount: baseline.length,
    candidateDifferenceCount, alternatives: variations };
}

export function summarizeVariantConditions(cases, captures) {
  const profiles = new Map();
  for (const row of cases) {
    const byProfile = new Map();
    for (const observation of row.alternatives ?? []) {
      const capture = captures[observation.capture];
      const python = capture.pairedPython ?? capture.referenceProcess;
      const profile = python.referencePythonProfile ?? null;
      if (!byProfile.has(profile)) byProfile.set(profile, []);
      byProfile.get(profile).push({ observation, python });
    }
    for (const [profile, samples] of byProfile) {
      if (!profiles.has(profile)) profiles.set(profile, { profile, cases: 0, observations: 0,
        excludedObservations: 0, matchingObservations: 0, casesWithMatch: 0,
        casesAlwaysMatched: 0, casesAlwaysMatchedAcrossProcesses: 0 });
      const total = profiles.get(profile);
      total.cases++;
      total.observations += samples.length;
      const processes = new Set();
      let matches = 0;
      for (const { observation, python } of samples) {
        if (row.archivedCandidateMatches !== true || row.candidateDifferenceCount !== 0 ||
            observation.upstreamAssertionError || typeof observation.candidateMatch !== 'boolean') {
          total.excludedObservations++;
          continue;
        }
        if (!observation.candidateMatch) continue;
        matches++;
        if (profile && Number.isSafeInteger(python.pid) && python.pid > 0 && isDigest(python.sha256) &&
            typeof python.startTicks === 'string' && /^[1-9]\d*$/.test(python.startTicks)) {
          processes.add(JSON.stringify([python.sha256, python.pid, python.startTicks]));
        }
      }
      total.matchingObservations += matches;
      if (matches) total.casesWithMatch++;
      if (matches === samples.length) {
        total.casesAlwaysMatched++;
        if (processes.size >= 2) total.casesAlwaysMatchedAcrossProcesses++;
      }
    }
  }
  return [...profiles.values()];
}

const root = realpathSync(path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..'));

function workspacePath(name, { allowRoot = false } = {}) {
  if (typeof name !== 'string' || !name) throw Error('Missing evidence path');
  const target = realpathSync(path.resolve(root, name));
  const relative = path.relative(root, target);
  if ((!relative && !allowRoot) || path.isAbsolute(relative) || relative.startsWith('..') || relative.split(path.sep).includes('.data')) {
    throw Error('Evidence must be inside the workspace outside user data');
  }
  return target;
}

function pinnedEvidence({ path: file, sha256 }) {
  const bytes = readFileSync(workspacePath(file));
  if (!isDigest(sha256) || sha(bytes) !== sha256) throw Error('Evidence hash mismatch: ' + file);
  return JSON.parse(file.endsWith('.gz') ? gunzipSync(bytes) : bytes);
}

const caseKey = (sourceId, caseId) => JSON.stringify([sourceId, caseId]);
function requireSameReference(prior, latest) {
  const sharedSources = Object.entries(prior.sources).filter(([file]) => Object.hasOwn(latest.sources, file));
  const sharedArtifacts = Object.entries(prior.artifacts).filter(([file]) => Object.hasOwn(latest.artifacts, file));
  if (prior.protocol !== latest.protocol || prior.revision !== latest.revision ||
      prior.executableSha256 !== latest.executableSha256 || prior.pairedPythonSha256 !== latest.pairedPythonSha256 ||
      !sharedSources.length || !sharedArtifacts.length ||
      sharedSources.some(([file, hash]) => latest.sources[file] !== hash) ||
      sharedArtifacts.some(([file, hash]) => latest.artifacts[file] !== hash)) {
    throw Error('Reference release, executable or shared dependencies differ');
  }
}

function archivedFailure(baseline, failure, wanted, recording, requestText, workflows) {
  const file = baseline.workflowReports[failure.batch - 1];
  if (!file) throw Error('Original workflow batch is missing');
  if (!workflows.has(file.path)) {
    const summary = pinnedEvidence(file);
    const gates = summary.gates.filter(item => item.id === 'reference-techniques');
    const [gate] = gates;
    if (gates.length !== 1 || !summary.collection?.ok || summary.inputSnapshot?.unchanged !== true ||
        gate.complete !== true || gate.inputSnapshot?.unchanged !== true || gate.status !== 'failed' ||
        gate.referenceRevision !== baseline.referenceRevision ||
        [gate.identityBefore, gate.identityAfter].some(item => item?.ok !== true ||
          item.observed?.sha256 !== baseline.candidateSha256)) {
      throw Error('Original workflow identity or evidence is incomplete');
    }
    workflows.set(file.path, gate);
  }
  const gate = workflows.get(file.path);
  const matches = gate.cases.filter(row => row.sourceId === wanted.sourceId && row.id === wanted.id);
  const [row] = matches;
  if (matches.length !== 1 || row.status !== 'failed' ||
      row.differences?.length !== failure.differenceFields ||
      row.requestSha256 !== wanted.requestSha256 || row.referenceSha256 !== wanted.referenceSha256 ||
      row.comparisonSha256 !== wanted.comparisonSha256 ||
      gate.inputSnapshot.before?.[recording.path] !== recording.sha256 ||
      gate.inputSnapshot.after?.[recording.path] !== recording.sha256 ||
      row.candidateRequestSha256 !== sha(requestText) ||
      !readFileSync(workspacePath(row.evidence?.request)).equals(Buffer.from(requestText))) {
    throw Error('Original failed case is not bound to its recording and candidate request');
  }
  const raw = gunzipSync(readFileSync(workspacePath(row.evidence?.response)));
  if (sha(raw) !== row.candidateResponseSha256) throw Error('Archived candidate response hash mismatch');
  return { httpStatus: row.httpStatus, decodedSha256: row.candidateResponseSha256,
    decodedText: new TextDecoder('utf-8', { fatal: true }).decode(raw) };
}

async function replayVariants(plan) {
  if (plan?.version !== 1 || !Array.isArray(plan.captures) || !plan.captures.length ||
      new Set(plan.captures.map(item => item.sha256)).size !== plan.captures.length) {
    throw Error('Expected a pinned variant replay plan and distinct source captures');
  }
  const baseline = pinnedEvidence(plan.baselineAudit);
  const coverage = pinnedEvidence(plan.coverage);
  if (baseline.ok !== false || !isDigest(baseline.candidateSha256) ||
      !Array.isArray(baseline.workflowReports) || !baseline.workflowReports.length) {
    throw Error('Expected the original failed aggregate audit');
  }
  const failures = baseline.issues.filter(item => item.code === 'EXECUTION_DIFFERENCES');
  if (!failures.length || new Set(failures.map(row => caseKey(row.sourceId, row.id))).size !== failures.length) {
    throw Error('Expected uniquely identified original HTTP response differences');
  }
  const expected = new Map(baseline.expectedCases.map(item => [caseKey(item.sourceId, item.id), item]));
  const entries = new Map(coverage.entries.map(item => [item.sourceId, item]));
  const byCapture = new Map();
  for (const failure of failures) {
    const { sourceId, id } = failure;
    const wanted = expected.get(caseKey(sourceId, id));
    const entry = entries.get(sourceId), item = entry?.cases.find(row => row.id === id);
    if (!wanted || !item || !isDeepStrictEqual(wanted.candidateRoute, entry.candidate) ||
        comparisonPolicySha256(item.comparison) !== wanted.comparisonSha256) {
      throw Error('Original coverage no longer binds the audited request and comparison');
    }
    const file = item.recording.path;
    if (!byCapture.has(file)) byCapture.set(file, []);
    byCapture.get(file).push({ item, wanted, entry, failure });
  }

  const alternatives = new Map();
  const captures = plan.captures.map((file, captureIndex) => {
    const capture = pinnedEvidence(file);
    const identity = recordingIdentity(capture, captureIndex);
    const runtime = capture.meta.snapshotBefore.runtime;
    const referencePythonProfile = (runtime.pairedPython ?? runtime.process).referencePythonProfile;
    const seen = new Set();
    capture.cases.forEach((row, index) => {
      validateRow(row, identity.protocol, captureIndex, index, seen);
      const key = caseKey(row.sourceId, row.caseId);
      if (!alternatives.has(key)) alternatives.set(key, []);
      alternatives.get(key).push({ row, identity, captureIndex });
    });
    return { ...file, referencePythonProfile, referenceProcess: runtime.process,
      ...(runtime.pairedPython && { pairedPython: runtime.pairedPython }),
      diagnosticOnly: Boolean(capture.meta.diagnostic),
      pythonPackageChecked: runtime.pythonPackage?.matching === true,
      javaPackageChecked: Boolean(runtime.javaPackage) };
  });

  const requested = pinnedEvidence(plan.candidateIdentity);
  const origin = plan.candidateOrigin;
  const probe = () => {
    const script = workspacePath('scripts/reference-test-workflow/adapters/candidate-identity.ps1');
    const raw = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass',
      '-File', script, '-Port', String(requested.port), '-ProcessId', String(requested.pid)],
    { windowsHide: true, encoding: 'utf8', timeout: 30000 });
    const observed = JSON.parse(raw.replace(/^\uFEFF/, ''));
    const { ok } = compareCandidateIdentity({ expected: requested, observed, origin });
    if (!ok || observed.listeners.some(item => !['127.0.0.1', '::1'].includes(item.address) ||
        item.pid !== requested.pid || item.port !== requested.port)) {
      throw Error('Candidate executable or exclusive loopback listener changed');
    }
    return observed;
  };

  const pending = [], workflows = new Map();
  for (const [file, items] of byCapture) {
    const recording = pinnedEvidence({ path: file, sha256: items[0].item.recording.sha256 });
    const identity = recordingIdentity(recording, file), seen = new Set();
    if (identity.revision !== baseline.referenceRevision) throw Error('Original capture revision differs');
    for (const { item, wanted, entry, failure } of items) {
      const row = recording.cases[item.recording.index];
      validateRow(row, identity.protocol, file, item.recording.index, seen);
      if (item.recording.sha256 !== items[0].item.recording.sha256 || row.id !== item.recording.id ||
          row.endpoint !== entry.referenceEndpoint || identity.protocol !== entry.referenceKind ||
          row.requestSha256 !== wanted.requestSha256 || row.decodedSha256 !== wanted.referenceSha256) {
        throw Error('Original recording changed or does not match the audited observation');
      }
      const variants = alternatives.get(caseKey(wanted.sourceId, wanted.id)) ?? [];
      for (const next of variants) {
        requireSameReference(identity, next.identity);
        if (next.row.endpoint !== row.endpoint || next.row.requestText !== row.requestText) {
          throw Error('The reference input does not match the original audit');
        }
      }
      const wire = techniqueCandidateRequest(entry.candidate, row.requestText);
      const archived = archivedFailure(baseline, failure, wanted, item.recording, wire.requestText, workflows);
      pending.push({ wanted, item, row, variants, wire, archived });
    }
  }

  const before = probe(), cases = [];
  for (const { wanted, item, row, variants, wire, archived } of pending) {
    const candidates = [];
    const observations = variants.map(({ row, captureIndex }) => ({ capture: captureIndex, id: row.id,
      referenceSha256: row.decodedSha256, ...(row.upstreamAssertionError && { upstreamAssertionError: row.upstreamAssertionError }) }));
    const resolved = { sourceId: wanted.sourceId, id: wanted.id, endpoint: row.endpoint, requestSha256: row.requestSha256,
      baselineRecording: item.recording, baselineResponseSha256: row.decodedSha256,
      archivedCandidate: { httpStatus: archived.httpStatus, decodedSha256: archived.decodedSha256 }, candidates, alternatives: observations };
    try {
      candidates.push(await postJson({ origin, ...wire }));
      candidates.push(await postJson({ origin, ...wire }));
      const result = compareReferenceVariants({ original: row, alternatives: variants.map(item => item.row),
        candidates, comparison: item.comparison });
      const { alternatives: comparisons, ...rest } = result;
      const archivedCandidateMatches = candidates.every(value => exactDifferences({ reference: archived, candidate: value }).length === 0);
      const archivedCandidateBytesMatch = candidates.every(value =>
        value.httpStatus === archived.httpStatus && value.decodedSha256 === archived.decodedSha256);
      Object.assign(resolved, rest, { archivedCandidateMatches, archivedCandidateBytesMatch,
        ...(result.status === 'reference-variant' && !archivedCandidateMatches && { status: 'current-candidate-variant' }),
        alternatives: comparisons.map((item, index) => ({ ...observations[index], ...item })) });
    } catch (error) {
      Object.assign(resolved, { status: 'replay-error', message: error.message });
    }
    cases.push(resolved);
    console.log(`${wanted.id}: ${resolved.status}, original differences ${resolved.baselineDifferenceCount ?? 'unavailable'}`);
  }
  const after = probe();
  if (!isDeepStrictEqual(before, after)) throw Error('Candidate identity changed during variant replay');
  return { version: 1, diagnosticOnly: true, referenceRevision: baseline.referenceRevision,
    baselineAudit: plan.baselineAudit, baselineStatus: 'failed', baselineCandidateSha256: baseline.candidateSha256,
    sameCandidateBuild: baseline.candidateSha256 === before.sha256, coverage: plan.coverage, captures,
    candidateBefore: before, candidateAfter: after, conditions: summarizeVariantConditions(cases, captures), cases };
}

async function replayMain([flag, planFile, outputFlag, output]) {
  if (flag !== '--replay-plan' || outputFlag !== '--output' || !output?.endsWith('.json.gz')) {
    throw Error('Usage: --replay-plan PLAN.json --output NEW_REPORT.json.gz');
  }
  const target = path.join(workspacePath(path.dirname(path.resolve(root, output)), { allowRoot: true }), path.basename(output));
  const planBytes = readFileSync(workspacePath(planFile));
  const report = await replayVariants(JSON.parse(planBytes));
  report.planSha256 = sha(planBytes);
  const bytes = gzipSync(JSON.stringify(report) + '\n', { level: 9 });
  writeFileSync(target, bytes, { flag: 'wx' });
  console.log(`Diagnostic report ${sha(bytes)}, original acceptance remains failed`);
  return report.cases.every(item => ['reference-variant', 'baseline-match'].includes(item.status)) ? 0 : 1;
}

function main([outputFlag, output, ...captures]) {
  if (outputFlag !== '--output' || !output?.endsWith('.json') || !captures.length) {
    throw Error('Usage: --output NEW_REPORT.json CAPTURE.json.gz [CAPTURE.json.gz ...]');
  }
  const reportPath = path.join(realpathSync(path.dirname(path.resolve(root, output))), path.basename(output));
  const relative = path.relative(root, reportPath);
  if (!relative || path.isAbsolute(relative) || relative.startsWith('..') || relative.split(path.sep)[0] === '.data') {
    throw Error('Report must be inside the workspace outside user data');
  }
  const files = captures.map(name => {
    const raw = readFileSync(path.resolve(root, name));
    return { file: name, sha256: sha(raw), data: JSON.parse(name.endsWith('.gz') ? gunzipSync(raw) : raw) };
  });
  if (new Set(files.map(item => item.sha256)).size !== files.length) throw Error('Duplicate capture files');
  const report = compareReferenceRepeats(files.map(item => item.data));
  report.captures = files.map(({ file, sha256, data }) => {
    const { pairedPython, process } = data.meta.snapshotBefore.runtime;
    const profile = (pairedPython ?? process).referencePythonProfile;
    return { file, sha256, ...(profile && { referencePythonProfile: profile }) };
  });
  writeFileSync(reportPath, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  console.log(`${report.status}: ${report.unstableCount} of ${report.groups.length} repeated requests changed; ${report.unpairedCount} unpaired`);
  return report.status === 'stable' ? 0 : 1;
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  try {
    const args = process.argv.slice(2);
    if (args[0] === '--replay-plan' && args.length !== 4) throw Error('Invalid variant replay arguments');
    process.exitCode = args[0] === '--replay-plan' ? await replayMain(args) : main(args);
  }
  catch (error) { console.error(error.message); process.exitCode = 2; }
}
