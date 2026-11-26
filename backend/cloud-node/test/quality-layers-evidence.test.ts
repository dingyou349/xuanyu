import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { verifyExecutionEvidence } from '../src/quality/evidence.js';
import * as qualityEvidence from '../src/quality/evidence.js';

const digest = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const components = (name: string) => { const entries = [{ name, sha256: digest(name) }]; return { components: entries, sha256: digest(entries) }; };
const execution = {
  schema: 'quality-fingerprints-v1',
  reference: { builds: components('ref.jar'), sourceTree: { sha256: digest('reference'), fileCount: 3 }, ephemeris: components('ephemeris.se1') },
  candidate: { builds: components('candidate.exe'), sourceTree: { sha256: digest('candidate'), fileCount: 5 }, sourceLock: components('Cargo.lock'), workspaceCommit: 'a'.repeat(40), workspaceDirty: true, sourceScope: 'snapshot' },
  runtime: { adapter: 'algorithms-v1', adapterBuild: components('runner.js'), protocolBuild: components('protocol.js'), node: 'v22.20.0', platform: 'win32', arch: 'x64', processes: ['candidate', 'reference-java', 'reference-python'].map((role, index) => ({ role, pid: 1234 + index, port: 8000 + index, startedAt: '2026-11-12T04:10:42.000Z', executable: `${role}.exe`, executablePathSha256: digest(role) })) },
  processAssociation: 'operator-confirmed',
};
const manifest = {
  comparisonProfile: 'strict-v1',
  referenceVersion: `sha256:${digest({ reference: execution.reference.builds, referenceSource: execution.reference.sourceTree, ephemeris: execution.reference.ephemeris, runtime: execution.runtime })}`,
  candidateVersion: `sha256:${digest({ candidate: execution.candidate.builds, candidateSource: execution.candidate.sourceTree, sourceLock: execution.candidate.sourceLock, commit: execution.candidate.workspaceCommit, dirty: execution.candidate.workspaceDirty, runtime: execution.runtime })}`,
};

describe('algorithm execution fingerprint binding', () => {
  it('decodes each response independently and distinguishes JSON null from missing or invalid results', () => {
    const decode = (qualityEvidence as unknown as { decodeAlgorithmSides: (evidence: Record<string, unknown>, spec: Record<string, unknown>) => { reference: unknown; candidate: unknown; resultAvailability: { reference: string; candidate: string } } }).decodeAlgorithmSides;
    expect(typeof decode).toBe('function');
    const spec = { reference: { selector: ['Result'], successCode: { path: ['ResultCode'], equals: 0 } }, candidate: { selector: ['result'] } };
    const reference = { httpStatus: 200, rawText: '{"ResultCode":0,"Result":null}' };
    const check = (candidate: unknown, status: string, result: unknown = null) => {
      expect(decode({ responses: { reference, candidate } }, spec)).toEqual({ reference: null, candidate: result, resultAvailability: { reference: 'AVAILABLE', candidate: status } });
    };
    check(null, 'MISSING');
    check(undefined, 'MISSING');
    check({ httpStatus: 200, rawText: '{"other":1}' }, 'MISSING');
    check({ httpStatus: 200, rawText: '{"result":null}' }, 'AVAILABLE');
    check({ httpStatus: 200, rawText: '{"result":[]}' }, 'AVAILABLE', []);
    check({ httpStatus: 503, rawText: '{"result":[1]}' }, 'INVALID');
    check({ httpStatus: 200, rawText: '{malformed' }, 'INVALID');
    check({ httpStatus: 200 }, 'INVALID');
    expect(decode({ responses: { reference: { httpStatus: 200, rawText: '{"ResultCode":1,"Result":[1]}' }, candidate: null } }, spec).resultAvailability).toEqual({ reference: 'INVALID', candidate: 'MISSING' });
    expect(decode({ responses: { reference: { httpStatus: 200, rawText: '{"Result":[1]}' }, candidate: null } }, spec).resultAvailability).toEqual({ reference: 'INVALID', candidate: 'MISSING' });
  });
  it('accepts the registered algorithm adapter only with both frozen versions intact', () => {
    const proof = { execution, hashes: { execution: digest(execution) } };
    expect(verifyExecutionEvidence(proof, manifest)).toBe(true);
    expect(verifyExecutionEvidence(proof, { ...manifest, candidateVersion: 'sha256:changed' })).toBe(false);
  });
  it('binds selected values to both raw responses and frozen request bodies', () => {
    const verify = (qualityEvidence as unknown as { verifyAlgorithmEvidence?: (evidence: Record<string, unknown>, spec: Record<string, unknown>, status: string, manifest: Record<string, unknown>) => boolean }).verifyAlgorithmEvidence;
    expect(typeof verify).toBe('function');
    const spec = { id: 'case-a', input: { date: '2000-01-01' }, reference: { transport: 'java', path: '/ref', body: { x: 1 }, selector: ['Result', 'value'], successCode: { path: ['ResultCode'], equals: 0 } }, candidate: { path: '/candidate', body: { x: 2 }, selector: ['result', 'value'] } };
    const requests = { reference: { transport: 'java', path: '/ref', body: { x: 1 } }, candidate: { path: '/candidate', body: { x: 2 } } };
    const responses = { reference: { httpStatus: 200, rawText: '{"ResultCode":0,"Result":{"value":[1,2]}}' }, candidate: { httpStatus: 200, rawText: '{"result":{"value":[1,2]}}' } };
    const proof: Record<string, unknown> = { evidenceSchema: 'algorithm-evidence-v1', caseId: 'case-a', input: spec.input, requests, responses, execution, comparisonProfile: 'strict-v1', strictDiffs: [], diffs: [], appliedRules: [], hashes: { input: digest(spec.input), requests: digest(requests), responses: digest(responses), reference: digest([1, 2]), candidate: digest([1, 2]), execution: digest(execution) } };
    expect(verify!(proof, spec, 'MATCH', manifest)).toBe(true);
    expect(verify!({ ...proof, requests: { ...requests, candidate: { path: '/other', body: { x: 2 } } } }, spec, 'MATCH', manifest)).toBe(false);
    const missing = { ...responses, candidate: { httpStatus: 200, rawText: '{"result":{}}' } };
    expect(verify!({ ...proof, responses: missing, hashes: { ...(proof.hashes as object), responses: digest(missing), candidate: digest(null) } }, spec, 'MATCH', manifest)).toBe(false);
    const empty = { ...responses, candidate: { httpStatus: 200, rawText: '{"result":{"value":[]}}' } };
    expect(verify!({ ...proof, responses: empty, hashes: { ...(proof.hashes as object), responses: digest(empty), candidate: digest([]) } }, spec, 'MATCH', manifest)).toBe(false);
    const mismatch = { ...responses, candidate: { httpStatus: 200, rawText: '{"result":{"value":[1,3]}}' } };
    const badDiff = [{ path: '/bogus', kind: 'value', reference: 2, candidate: 3, absoluteError: 1 }];
    const mismatchProof = { ...proof, responses: mismatch, hashes: { ...(proof.hashes as object), responses: digest(mismatch), candidate: digest([1, 3]) }, diffs: badDiff, strictDiffs: badDiff };
    expect(verify!(mismatchProof, spec, 'MISMATCH', manifest)).toBe(false);
    const goodDiff = [{ path: '/1', kind: 'value', reference: 2, candidate: 3, absoluteError: 1 }];
    expect(verify!({ ...mismatchProof, diffs: goodDiff, strictDiffs: goodDiff }, spec, 'MISMATCH', manifest)).toBe(true);
  });
});

describe('workspace raw assertion evidence', () => {
  it('rejects skipped and incomplete reports despite a worker-reported MATCH', () => {
    const verify = (qualityEvidence as unknown as { verifyWorkspaceEvidence?: (evidence: Record<string, unknown>, spec: Record<string, unknown>, status: string, manifest: Record<string, unknown>) => boolean }).verifyWorkspaceEvidence;
    expect(typeof verify).toBe('function');
    const bytes = (text: string) => createHash('sha256').update(text).digest('hex');
    const sourceSha256 = bytes('file');
    const spec = { id: 'web-a', testLayer: 'WEB', runner: 'vitest', sourcePath: 'web/tests/a.test.ts', sourceSha256, blockers: [] };
    const snapshot = { schema: 'quality-workspace-fingerprints-v1', adapter: 'workspace-v1', workspaceCommit: 'a'.repeat(40), workspaceDirty: true, sourceSnapshot: { sha256: bytes('tree'), fileCount: 10 }, adapterBuild: components('runner.js'), versions: { node: 'v22.20.0', vitest: '3.2.7', rustc: 'rustc 1.90.0', cargo: 'cargo 1.90.0' } };
    const versions = { node: 'v22.20.0', platform: 'win32-x64', vitest: '3.2.7' };
    const reportFor = (status: string) => JSON.stringify({ success: true, numTotalTests: 1, numPassedTests: status === 'passed' ? 1 : 0, numFailedTests: 0, numPendingTests: status === 'skipped' ? 1 : 0, numTodoTests: 0, testResults: [{ name: 'C:/project/web/tests/a.test.ts', status: 'passed', assertionResults: [{ title: 'one', fullName: 'suite one', status }] }] });
    const retryFor = (state: string) => JSON.stringify({ tests: [{ name: 'one', state, retries: 0 }] });
    const stage = { name: 'vitest', exitCode: 0, termination: 'completed', cleanupConfirmed: true, ownerPid: 123, jobKey: 'test-key', stdout: '', stderr: '', hashes: { stdout: bytes(''), stderr: bytes('') } };
    const base = { schema: 'quality-workspace-v1', layer: 'WEB', caseId: 'web-a', source: { path: spec.sourcePath, sha256: sourceSha256, afterSha256: sourceSha256 }, target: null, requiresListening: false, requiresBrowser: false, versions, comparisonRule: 'vitest-assertions-complete-v1', stages: [stage], ownerPids: [123], execution: snapshot };
    const make = (status: string) => { const report = reportFor(status), retryReport = retryFor(status === 'passed' ? 'pass' : 'skip'); return { ...base, counts: { planned: 1, passed: status === 'passed' ? 1 : 0, failed: 0, skipped: status === 'skipped' ? 1 : 0, todo: 0 }, report, retryReport, hashes: { report: bytes(report), retryReport: bytes(retryReport), stages: digest([stage]), execution: digest(snapshot) } }; };
    const frozen = { comparisonProfile: 'assertions-v1', referenceVersion: `sha256:${digest(snapshot)}`, candidateVersion: `sha256:${digest(snapshot)}` };
    expect(verify!(make('passed'), spec, 'MATCH', frozen)).toBe(true);
    expect(verify!(make('skipped'), spec, 'MATCH', frozen)).toBe(false);
    expect(verify!({ ...make('passed'), report: '{' }, spec, 'MATCH', frozen)).toBe(false);
    expect(verify!({ ...make('passed'), source: { path: spec.sourcePath, sha256: sourceSha256, afterSha256: bytes('modified') } }, spec, 'MATCH', frozen)).toBe(false);
    const abandoned = [{ ...stage, cleanupConfirmed: false }];
    const good = make('passed');
    expect(verify!({ ...good, stages: abandoned, hashes: { ...good.hashes, stages: digest(abandoned) } }, spec, 'MATCH', frozen)).toBe(false);
  });
  it('requires Rust list, every outcome, source and Cargo target to agree', () => {
    const verify = (qualityEvidence as unknown as { verifyWorkspaceEvidence: (evidence: Record<string, unknown>, spec: Record<string, unknown>, status: string, manifest: Record<string, unknown>) => boolean }).verifyWorkspaceEvidence;
    const bytes = (value: string) => createHash('sha256').update(value).digest('hex');
    const sourceSha256 = bytes('manifest'), targetSourceSha256 = bytes('target');
    const spec = { id: 'rust-b', testLayer: 'RUST', runner: 'cargo', sourcePath: 'rust/chart/Cargo.toml', sourceSha256, targetSourcePath: 'rust/chart/tests/b.rs', targetSourceSha256, target: { package: 'chart', packageId: 'chart-package', targetKind: 'integration', target: 'b', sourcePath: 'rust/chart/tests/b.rs' }, testSourceFiles: [{ path: 'rust/chart/tests/b.rs', sha256: targetSourceSha256 }] };
    const snapshot = { schema: 'quality-workspace-fingerprints-v1', adapter: 'workspace-v1', workspaceCommit: 'a'.repeat(40), workspaceDirty: false, sourceSnapshot: { sha256: bytes('tree'), fileCount: 10 }, adapterBuild: components('runner.js'), versions: { node: 'v22.20.0', vitest: '3.2.7', rustc: 'rustc 1.90.0', cargo: 'cargo 1.90.0' } };
    const meta = JSON.stringify({ target_directory: 'C:/project/target', packages: [{ id: 'chart-package', name: 'chart', manifest_path: 'C:/project/rust/chart/Cargo.toml', targets: [{ name: 'b', src_path: 'C:/project/rust/chart/tests/b.rs', kind: ['test'] }] }] });
    const compile = JSON.stringify({ reason: 'compiler-artifact', package_id: 'chart-package', target: { name: 'b' }, profile: { test: true }, executable: 'C:/project/target/debug/deps/b.exe' });
    const list = 'alpha: test\nbeta: test\n\n2 tests, 0 benchmarks\n';
    const run = 'running 2 tests\ntest alpha ... ok\ntest beta ... ok\ntest result: ok. 2 passed; 0 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.01s\n';
    const makeStage = (name: string, stdout: string, index: number) => ({ name, exitCode: 0, termination: 'completed', cleanupConfirmed: true, ownerPid: 100 + index, jobKey: `job-${index}`, stdout, stderr: '', hashes: { stdout: bytes(stdout), stderr: bytes('') } });
    const stages = [makeStage('cargo-version', 'cargo 1.90.0\n', 0), makeStage('cargo-metadata', meta, 1), makeStage('cargo-compile', compile, 2), makeStage('libtest-list', list, 3), makeStage('libtest-run', run, 4)];
    const proof = { schema: 'quality-workspace-v1', layer: 'RUST', caseId: 'rust-b', source: { path: spec.sourcePath, sha256: sourceSha256, afterSha256: sourceSha256, targetSourcePath: spec.targetSourcePath, targetSourceSha256, targetSourceAfterSha256: targetSourceSha256, testSources: [{ path: spec.targetSourcePath, sha256: targetSourceSha256, afterSha256: targetSourceSha256 }] }, target: spec.target, requiresListening: false, requiresBrowser: false, counts: { planned: 2, passed: 2, failed: 0, skipped: 0, todo: 0 }, versions: { node: snapshot.versions.node, platform: 'win32-x64', cargo: snapshot.versions.cargo }, comparisonRule: 'libtest-list-summary-complete-v1', stages, report: null, retryReport: null, ownerPids: [100, 101, 102, 103, 104], execution: snapshot, hashes: { report: null, retryReport: null, stages: digest(stages), execution: digest(snapshot) } };
    const frozen = { comparisonProfile: 'assertions-v1', referenceVersion: `sha256:${digest(snapshot)}`, candidateVersion: `sha256:${digest(snapshot)}` };
    expect(verify(proof, spec, 'MATCH', frozen)).toBe(true);
    const withSkippedOutput = stages.map((item, index) => index === 4 ? makeStage('libtest-run', run + 'SKIP oracle unavailable\n', 4) : item);
    expect(verify({ ...proof, stages: withSkippedOutput, hashes: { ...proof.hashes, stages: digest(withSkippedOutput) } }, spec, 'MATCH', frozen)).toBe(false);
    const incomplete = stages.map((item, index) => index === 4 ? makeStage('libtest-run', run.replace('test beta ... ok\n', ''), 4) : item);
    expect(verify({ ...proof, stages: incomplete, hashes: { ...proof.hashes, stages: digest(incomplete) } }, spec, 'MATCH', frozen)).toBe(false);
    const otherTarget = stages.map((item, index) => index === 1 ? makeStage('cargo-metadata', meta.replace('rust/chart/tests/b.rs', 'rust/chart/tests/other.rs'), 1) : item);
    expect(verify({ ...proof, stages: otherTarget, hashes: { ...proof.hashes, stages: digest(otherTarget) } }, spec, 'MATCH', frozen)).toBe(false);
  });
});
