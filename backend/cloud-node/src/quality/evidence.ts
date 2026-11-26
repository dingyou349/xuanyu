import { createHash } from 'node:crypto';

type ObjectValue = Record<string, unknown>;
const object = (value: unknown): value is ObjectValue => value !== null && typeof value === 'object' && !Array.isArray(value);
const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const sha256 = (value: unknown): value is string => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
function componentSet(value: unknown): value is ObjectValue {
  if (!object(value) || !sha256(value.sha256) || !Array.isArray(value.components) || !value.components.length || value.components.length > 500) return false;
  return value.components.every(component => object(component) && typeof component.name === 'string' && component.name.length > 0 && component.name.length <= 255 && !/[\\/]/.test(component.name) && sha256(component.sha256)) && digest(value.components) === value.sha256;
}
function sourceSnapshot(value: unknown): value is ObjectValue {
  return object(value) && sha256(value.sha256) && Number.isInteger(value.fileCount) && Number(value.fileCount) > 0 && Number(value.fileCount) <= 40_000;
}
function processSnapshot(value: unknown): boolean {
  if (!Array.isArray(value) || value.length !== 3) return false;
  const roles = ['candidate', 'reference-java', 'reference-python'];
  return new Set(value.map(item => object(item) ? item.role : null)).size === 3 && new Set(value.map(item => object(item) ? item.pid : null)).size === 3 && value.every(item => object(item) && roles.includes(String(item.role)) && Number.isInteger(item.pid) && Number(item.pid) > 0 && Number.isInteger(item.port) && Number(item.port) > 0 && Number(item.port) <= 65535 && typeof item.startedAt === 'string' && Number.isFinite(Date.parse(item.startedAt)) && typeof item.executable === 'string' && item.executable.length > 0 && item.executable.length <= 255 && !/[\\/]/.test(item.executable) && sha256(item.executablePathSha256));
}
/** Bind the evidence's full component/source manifest to the versions fixed before the run. */
export function verifyExecutionEvidence(evidence: ObjectValue, manifest: ObjectValue): boolean {
  const execution = evidence.execution, hashes = evidence.hashes;
  if (!object(execution) || !object(hashes) || execution.schema !== 'quality-fingerprints-v1' || hashes.execution !== digest(execution) || execution.processAssociation !== 'operator-confirmed' || !object(execution.reference) || !object(execution.candidate) || !object(execution.runtime)) return false;
  const reference = execution.reference, candidate = execution.candidate, runtime = execution.runtime;
  if (!componentSet(reference.builds) || !sourceSnapshot(reference.sourceTree) || !componentSet(reference.ephemeris) || !componentSet(candidate.builds) || !sourceSnapshot(candidate.sourceTree) || !componentSet(candidate.sourceLock) || typeof candidate.workspaceCommit !== 'string' || !/^[a-f0-9]{40,64}$/i.test(candidate.workspaceCommit) || typeof candidate.workspaceDirty !== 'boolean' || typeof candidate.sourceScope !== 'string' || !candidate.sourceScope || !['india-v1', 'algorithms-v1'].includes(String(runtime.adapter)) || !componentSet(runtime.adapterBuild) || !componentSet(runtime.protocolBuild) || !processSnapshot(runtime.processes) || typeof runtime.node !== 'string' || !runtime.node || typeof runtime.platform !== 'string' || !runtime.platform || typeof runtime.arch !== 'string' || !runtime.arch || manifest.comparisonProfile !== 'strict-v1') return false;
  const referenceVersion = `sha256:${digest({ reference: reference.builds, referenceSource: reference.sourceTree, ephemeris: reference.ephemeris, runtime })}`;
  const candidateVersion = `sha256:${digest({ candidate: candidate.builds, candidateSource: candidate.sourceTree, sourceLock: candidate.sourceLock, commit: candidate.workspaceCommit, dirty: candidate.workspaceDirty, runtime })}`;
  return manifest.referenceVersion === referenceVersion && manifest.candidateVersion === candidateVersion;
}

function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((item, index) => equal(item, b[index]));
  if (!object(a) || !object(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && equal(a[key], b[key]));
}
function select(value: unknown, path: unknown): { found: boolean; value: unknown } {
  if (!Array.isArray(path) || !path.every(key => typeof key === 'string')) return { found: false, value: undefined };
  let current = value;
  for (const key of path) {
    if (current === null || typeof current !== 'object' || !Object.hasOwn(current, key)) return { found: false, value: undefined };
    current = (current as ObjectValue)[key];
  }
  return { found: true, value: current };
}
function nonempty(value: unknown, allowEmpty: boolean): boolean {
  return allowEmpty || (Array.isArray(value) ? value.length > 0 : object(value) ? Object.keys(value).length > 0 : true);
}
function strictDiffs(left: unknown, right: unknown): ObjectValue[] {
  const diffs: ObjectValue[] = [];
  const kind = (value: unknown) => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value;
  const visit = (a: unknown, b: unknown, path: string): void => {
    const aKind = kind(a), bKind = kind(b);
    if (aKind !== bKind) { diffs.push({ path, kind: 'type', reference: a, candidate: b }); return; }
    if (aKind === 'object' || aKind === 'array') {
      const x = a as ObjectValue, y = b as ObjectValue;
      const keys = [...new Set([...Object.keys(x), ...Object.keys(y)])].sort((first, second) => aKind === 'array' ? Number(first) - Number(second) : first.localeCompare(second));
      for (const key of keys) {
        const next = `${path}/${key.replaceAll('~', '~0').replaceAll('/', '~1')}`;
        if (!Object.hasOwn(x, key) || !Object.hasOwn(y, key)) diffs.push({ path: next, kind: Object.hasOwn(x, key) ? 'missing-candidate' : 'missing-reference', reference: x[key], candidate: y[key] });
        else visit(x[key], y[key], next);
      }
      return;
    }
    if (a !== b) {
      const diff: ObjectValue = { path, kind: 'value', reference: a, candidate: b };
      if (aKind === 'number') diff.absoluteError = Math.abs((a as number) - (b as number));
      diffs.push(diff);
    }
  };
  visit(left, right, '');
  // JSON artifacts omit undefined properties in missing-key differences.
  return JSON.parse(JSON.stringify(diffs)) as ObjectValue[];
}

type ResultAvailability = 'AVAILABLE' | 'MISSING' | 'INVALID';
type DecodedSide = { value: unknown; availability: ResultAvailability };

/** Decode display values independently; these observations do not establish a passing comparison. */
export function decodeAlgorithmSides(evidence: ObjectValue, spec: ObjectValue): { reference: unknown; candidate: unknown; resultAvailability: { reference: ResultAvailability; candidate: ResultAvailability } } {
  const decode = (endpoint: unknown, response: unknown): DecodedSide => {
    if (response == null) return { value: null, availability: 'MISSING' };
    if (!object(endpoint) || !object(response) || response.httpStatus !== 200 || typeof response.rawText !== 'string') return { value: null, availability: 'INVALID' };
    let parsed: unknown;
    try { parsed = JSON.parse(response.rawText); } catch { return { value: null, availability: 'INVALID' }; }
    if (endpoint.successCode !== undefined) {
      if (!object(endpoint.successCode)) return { value: null, availability: 'INVALID' };
      const code = select(parsed, endpoint.successCode.path);
      if (!code.found || !equal(code.value, endpoint.successCode.equals)) return { value: null, availability: 'INVALID' };
    }
    const result = select(parsed, endpoint.selector);
    return result.found ? { value: result.value, availability: 'AVAILABLE' } : { value: null, availability: 'MISSING' };
  };
  const responses = object(evidence.responses) ? evidence.responses : {};
  const reference = decode(spec.reference, responses.reference), candidate = decode(spec.candidate, responses.candidate);
  return { reference: reference.value, candidate: candidate.value, resultAvailability: { reference: reference.availability, candidate: candidate.availability } };
}

/** Parse both complete responses; a missing selector is never equivalent to JSON null. */
export function decodeAlgorithmEvidence(evidence: ObjectValue, spec: ObjectValue): { reference: unknown; candidate: unknown } | null {
  if (!object(spec.reference) || !object(spec.candidate) || !object(evidence.responses)) return null;
  const endpoints = [spec.reference, spec.candidate], responses = [evidence.responses.reference, evidence.responses.candidate];
  const selected: unknown[] = [];
  for (let index = 0; index < 2; index++) {
    const endpoint = endpoints[index]!, response = responses[index];
    if (!object(response) || response.httpStatus !== 200 || typeof response.rawText !== 'string') return null;
    let parsed: unknown;
    try { parsed = JSON.parse(response.rawText); } catch { return null; }
    const result = select(parsed, endpoint.selector);
    if (!result.found || !nonempty(result.value, spec.allowEmptyResult === true)) return null;
    if (endpoint.successCode !== undefined) {
      if (!object(endpoint.successCode)) return null;
      const code = select(parsed, endpoint.successCode.path);
      if (!code.found || !equal(code.value, endpoint.successCode.equals)) return null;
    }
    selected.push(result.value);
  }
  return { reference: selected[0], candidate: selected[1] };
}

/** Validate the new live-algorithm evidence against the frozen case, never a worker-supplied recipe. */
export function verifyAlgorithmEvidence(evidence: ObjectValue, spec: ObjectValue, status: string, manifest: ObjectValue): boolean {
  if (evidence.evidenceSchema !== 'algorithm-evidence-v1' || evidence.caseId !== spec.id || !object(spec.reference) || !object(spec.candidate) || !object(evidence.requests) || !object(evidence.hashes) || !object(evidence.execution) || !object(evidence.execution.runtime) || evidence.execution.runtime.adapter !== 'algorithms-v1' || evidence.comparisonProfile !== 'strict-v1' || !Array.isArray(evidence.diffs) || !Array.isArray(evidence.strictDiffs) || !verifyExecutionEvidence(evidence, manifest)) return false;
  const reference = spec.reference, candidate = spec.candidate;
  const expectedRequests = { reference: { transport: reference.transport, path: reference.path, body: reference.body }, candidate: { path: candidate.path, body: candidate.body } };
  if (!equal(evidence.input, spec.input) || !equal(evidence.requests, expectedRequests)) return false;
  const selected = decodeAlgorithmEvidence(evidence, spec);
  if (!selected || evidence.hashes.input !== digest(evidence.input) || evidence.hashes.requests !== digest(evidence.requests) || evidence.hashes.responses !== digest(evidence.responses) || evidence.hashes.reference !== digest(selected.reference) || evidence.hashes.candidate !== digest(selected.candidate)) return false;
  let differences: ObjectValue[];
  try { differences = strictDiffs(selected.reference, selected.candidate); } catch { return false; }
  if (!equal(evidence.diffs, differences) || !equal(evidence.strictDiffs, differences) || !equal(evidence.appliedRules, [])) return false;
  return status === 'MATCH' ? differences.length === 0 : status === 'MISMATCH' ? differences.length > 0 : false;
}

type Counts = { planned: number; passed: number; failed: number; skipped: number; todo: number };
type AssertionAnalysis = { status: string; counts: Counts };
const rawDigest = (value: string) => createHash('sha256').update(value).digest('hex');
const normalized = (value: string) => {
  const path = value.replace(/\\/g, '/');
  return process.platform === 'win32' ? path.toLowerCase() : path;
};
const endsAt = (actual: unknown, relative: unknown) => typeof actual === 'string' && typeof relative === 'string' && normalized(actual).endsWith('/' + normalized(relative));
const skipMarker = (value: string) => /(?:\bSKIP(?:PED)?\b|跳过)/i.test(value);

export function verifyWorkspaceExecution(evidence: ObjectValue, manifest: ObjectValue): boolean {
  const execution = evidence.execution, hashes = evidence.hashes;
  if (!object(execution) || !object(hashes) || execution.schema !== 'quality-workspace-fingerprints-v1' || execution.adapter !== 'workspace-v1' || typeof execution.workspaceCommit !== 'string' || !/^[a-f0-9]{40,64}$/i.test(execution.workspaceCommit) || typeof execution.workspaceDirty !== 'boolean' || !sourceSnapshot(execution.sourceSnapshot) || !componentSet(execution.adapterBuild) || !object(execution.versions) || !['node', 'vitest', 'rustc', 'cargo'].every(key => typeof (execution.versions as ObjectValue)[key] === 'string' && !!(execution.versions as ObjectValue)[key]) || hashes.execution !== digest(execution) || manifest.comparisonProfile !== 'assertions-v1') return false;
  const version = `sha256:${digest(execution)}`;
  return manifest.referenceVersion === version && manifest.candidateVersion === version;
}

function vitestAnalysis(report: string, retryReport: string, stage: ObjectValue, spec: ObjectValue): AssertionAnalysis | null {
  let parsed: unknown, retries: unknown;
  try { parsed = JSON.parse(report); retries = JSON.parse(retryReport); } catch { return null; }
  if (!object(parsed) || !Array.isArray(parsed.testResults) || parsed.testResults.length !== 1 || !object(parsed.testResults[0]) || !endsAt(parsed.testResults[0].name, spec.sourcePath) || !Array.isArray(parsed.testResults[0].assertionResults) || !object(retries) || !Array.isArray(retries.tests)) return null;
  const suite = parsed.testResults[0], assertions = suite.assertionResults as unknown[];
  if (!assertions.length || retries.tests.length !== assertions.length) return null;
  const counts: Counts = { planned: assertions.length, passed: 0, failed: 0, skipped: 0, todo: 0 };
  let flaky = false;
  for (let index = 0; index < assertions.length; index++) {
    const assertion = assertions[index], retry = retries.tests[index];
    if (!object(assertion) || typeof assertion.fullName !== 'string' || !assertion.fullName || typeof assertion.title !== 'string' || !object(retry) || retry.name !== assertion.title || !Number.isInteger(retry.retries) || Number(retry.retries) < 0) return null;
    const status = assertion.status;
    if (!['passed', 'failed', 'skipped', 'todo'].includes(String(status))) return null;
    const key = status as 'passed' | 'failed' | 'skipped' | 'todo'; counts[key]++;
    const expected = { passed: 'pass', failed: 'fail', skipped: 'skip', todo: 'todo' }[key];
    if (retry.state !== expected && !(key === 'todo' && (retry.state === null || retry.state === 'skip'))) return null;
    if (key === 'passed' && Number(retry.retries) > 0) flaky = true;
  }
  if (parsed.numTotalTests !== counts.planned || parsed.numPassedTests !== counts.passed || parsed.numFailedTests !== counts.failed || parsed.numPendingTests !== counts.skipped || parsed.numTodoTests !== counts.todo) return null;
  if (counts.failed) return { status: 'MISMATCH', counts };
  if (stage.exitCode !== 0 || suite.status !== 'passed' || parsed.success !== true) return null;
  if (counts.skipped || counts.todo || skipMarker(String(stage.stdout) + '\n' + String(stage.stderr))) return { status: 'SKIPPED', counts };
  return { status: flaky ? 'FLAKY' : 'MATCH', counts };
}

function rustAnalysis(list: string, run: string, runError: string, exitCode: unknown): AssertionAnalysis | null {
  const names = [...list.matchAll(/^(.+): test\r?$/gm)].map(match => match[1]!);
  const summaryList = list.match(/^(\d+) tests?, (\d+) benchmarks?\r?$/m);
  if (!names.length || new Set(names).size !== names.length || !summaryList || Number(summaryList[1]) !== names.length || Number(summaryList[2]) !== 0) return null;
  const expected = new Set(names), outcomes = new Map<string, string>();
  let pending: string | null = null;
  for (const line of run.replace(/\r/g, '').split('\n')) {
    const start = line.match(/^test (.+) \.\.\.\s*(.*)$/);
    if (start) {
      if (pending || !expected.has(start[1]!) || outcomes.has(start[1]!)) return null;
      pending = start[1]!;
      const done = start[2]!.match(/^(ok|FAILED|ignored)(?:\s*,.*)?$/);
      if (done) { outcomes.set(pending, done[1]!); pending = null; }
    } else if (pending) {
      const done = line.match(/^(ok|FAILED|ignored)(?:\s*,.*)?$/);
      if (done) { outcomes.set(pending, done[1]!); pending = null; }
    }
  }
  const counts: Counts = { planned: names.length, passed: 0, failed: 0, skipped: 0, todo: 0 };
  for (const outcome of outcomes.values()) if (outcome === 'ok') counts.passed++; else if (outcome === 'FAILED') counts.failed++; else counts.skipped++;
  const summary = run.match(/^test result: (ok|FAILED)\. (\d+) passed; (\d+) failed; (\d+) ignored; (\d+) measured; (\d+) filtered out;/m), started = run.match(/^running (\d+) tests?\r?$/m);
  if (pending || outcomes.size !== names.length || !summary || !started || Number(started[1]) !== names.length || Number(summary[2]) !== counts.passed || Number(summary[3]) !== counts.failed || Number(summary[4]) !== counts.skipped || Number(summary[5]) !== 0 || Number(summary[6]) !== 0) return null;
  if (counts.failed) return { status: 'MISMATCH', counts };
  if (exitCode !== 0 || summary[1] !== 'ok') return null;
  return { status: counts.skipped || skipMarker(run + '\n' + runError) ? 'SKIPPED' : 'MATCH', counts };
}

/** Recompute assertions from untouched test-runner output and the frozen source/target. */
export function analyzeWorkspaceEvidence(evidence: ObjectValue, spec: ObjectValue, manifest: ObjectValue): AssertionAnalysis | null {
  if (evidence.schema !== 'quality-workspace-v1' || evidence.caseId !== spec.id || evidence.layer !== spec.testLayer || !verifyWorkspaceExecution(evidence, manifest) || !object(evidence.source) || !object(evidence.versions) || !object(evidence.hashes) || !Array.isArray(evidence.stages) || !Array.isArray(evidence.ownerPids) || evidence.ownerPids.length !== evidence.stages.length || !evidence.ownerPids.every(pid => Number.isInteger(pid) && Number(pid) > 0) || !equal(evidence.target, spec.target ?? null) || evidence.requiresListening !== (spec.requiresListening === true) || evidence.requiresBrowser !== (spec.requiresBrowser === true)) return null;
  const source = evidence.source, execution = evidence.execution as ObjectValue, versions = execution.versions as ObjectValue;
  if (source.path !== spec.sourcePath || source.sha256 !== spec.sourceSha256 || source.afterSha256 !== spec.sourceSha256 || evidence.versions.node !== versions.node || evidence.hashes.stages !== digest(evidence.stages)) return null;
  if (spec.targetSourcePath !== undefined && (source.targetSourcePath !== spec.targetSourcePath || source.targetSourceSha256 !== spec.targetSourceSha256 || source.targetSourceAfterSha256 !== spec.targetSourceSha256)) return null;
  if (spec.testSourceFiles !== undefined) {
    if (!Array.isArray(spec.testSourceFiles) || !Array.isArray(source.testSources) || source.testSources.length !== spec.testSourceFiles.length) return null;
    for (let i = 0; i < spec.testSourceFiles.length; i++) { const expected = spec.testSourceFiles[i], actual = source.testSources[i]; if (!object(expected) || !object(actual) || actual.path !== expected.path || actual.sha256 !== expected.sha256 || actual.afterSha256 !== expected.sha256) return null; }
  }
  const stages = evidence.stages;
  if (!stages.every((stage, index) => object(stage) && typeof stage.name === 'string' && stage.termination === 'completed' && stage.cleanupConfirmed === true && stage.ownerPid === (evidence.ownerPids as unknown[])[index] && typeof stage.jobKey === 'string' && stage.jobKey.length > 0 && typeof stage.stdout === 'string' && typeof stage.stderr === 'string' && object(stage.hashes) && stage.hashes.stdout === rawDigest(stage.stdout) && stage.hashes.stderr === rawDigest(stage.stderr) && (stage.exitCode === null || Number.isInteger(stage.exitCode)))) return null;
  if (new Set(stages.map(stage => (stage as ObjectValue).name)).size !== stages.length) return null;
  let analysis: AssertionAnalysis | null = null;
  if (spec.runner === 'vitest' && spec.testLayer === 'WEB') {
    const stage = stages[0];
    if (stages.length !== 1 || !object(stage) || stage.name !== 'vitest' || evidence.comparisonRule !== 'vitest-assertions-complete-v1' || evidence.versions.vitest !== versions.vitest || typeof evidence.report !== 'string' || typeof evidence.retryReport !== 'string' || evidence.hashes.report !== rawDigest(evidence.report) || evidence.hashes.retryReport !== rawDigest(evidence.retryReport)) return null;
    analysis = vitestAnalysis(evidence.report, evidence.retryReport, stage, spec);
  } else if (spec.runner === 'cargo' && spec.testLayer === 'RUST' && object(spec.target) && ['lib', 'integration'].includes(String(spec.target.targetKind))) {
    if (evidence.comparisonRule !== 'libtest-list-summary-complete-v1' || evidence.report !== null || evidence.retryReport !== null || evidence.hashes.report !== null || evidence.hashes.retryReport !== null || evidence.versions.cargo !== versions.cargo || stages.length !== 5 || stages.map(stage => (stage as ObjectValue).name).join(',') !== 'cargo-version,cargo-metadata,cargo-compile,libtest-list,libtest-run') return null;
    const [version, metadata, compile, list, run] = stages as ObjectValue[];
    if (version!.exitCode !== 0 || String(version!.stdout).trim() !== versions.cargo || metadata!.exitCode !== 0 || compile!.exitCode !== 0 || list!.exitCode !== 0) return null;
    let metadataValue: unknown;
    try { metadataValue = JSON.parse(String(metadata!.stdout)); } catch { return null; }
    if (!object(metadataValue) || !Array.isArray(metadataValue.packages) || typeof metadataValue.target_directory !== 'string') return null;
    const target = spec.target, pkg = metadataValue.packages.find(item => object(item) && item.name === target.package && endsAt(item.manifest_path, spec.sourcePath) && (!target.packageId || item.id === target.packageId));
    if (!object(pkg) || typeof pkg.id !== 'string' || !Array.isArray(pkg.targets) || !pkg.targets.some(item => object(item) && item.name === target.target && endsAt(item.src_path, spec.targetSourcePath) && Array.isArray(item.kind) && (target.targetKind === 'integration' ? item.kind.includes('test') : item.kind.some(kind => kind === 'lib' || kind === 'rlib')))) return null;
    const artifacts: string[] = [];
    for (const line of String(compile!.stdout).split(/\r?\n/)) try { const item: unknown = JSON.parse(line); if (object(item) && item.reason === 'compiler-artifact' && item.package_id === pkg.id && object(item.target) && item.target.name === target.target && object(item.profile) && item.profile.test === true && typeof item.executable === 'string') artifacts.push(item.executable); } catch { /* Cargo may print diagnostics. */ }
    const unique = [...new Set(artifacts)], targetDirectory = normalized(metadataValue.target_directory).replace(/\/$/, '');
    if (unique.length !== 1 || !normalized(unique[0]!).startsWith(targetDirectory + '/')) return null;
    analysis = rustAnalysis(String(list!.stdout), String(run!.stdout), String(run!.stderr), run!.exitCode);
  }
  return analysis && equal(analysis.counts, evidence.counts) ? analysis : null;
}

export function verifyWorkspaceEvidence(evidence: ObjectValue, spec: ObjectValue, status: string, manifest: ObjectValue): boolean {
  return analyzeWorkspaceEvidence(evidence, spec, manifest)?.status === status;
}
