import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import { postJson } from '../../audit/lib/technique-http.mjs';
import { compareFinalResponse } from './reference-final.mjs';
import { inspectCandidateIdentity } from './identity.mjs';
import { runProcess } from '../process.mjs';

const sha = value => createHash('sha256').update(value).digest('hex');
const canonical = value => JSON.stringify(value, (_key, item) =>
  item !== null && typeof item === 'object' && !Array.isArray(item)
    ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);

export async function replayTechniqueCases({ origin, coverage, audited, readFile = readFileSync, send = postJson, onCandidate = () => {} }) {
  const cases = [], diagnostics = [...audited.issues];
  const counts = { collected: audited.expectedCases.length, passed: 0, failed: 0, skipped: 0, todo: 0, cancelled: 0 };
  // Missing other source entries remain visible, but do not prevent diagnosis of
  // reviewed entries. Any invalid recording or comparison prevents all sends.
  if (diagnostics.some(item => item.code !== 'SOURCE_COVERAGE_MISSING')) return { status: 'invalid', counts, cases, diagnostics };
  const expected = new Map(audited.expectedCases.map(item => [item.sourceId + '\n' + item.id, item]));
  const cache = new Map(), prepared = [];
  try {
    for (const entry of coverage.entries) for (const item of entry.cases) {
      const wanted = expected.get(entry.sourceId + '\n' + item.id);
      if (!wanted) throw Error('Case is absent from the audited plan');
      const ref = item.recording;
      if (!cache.has(ref.path)) {
        const raw = readFile(ref.path);
        cache.set(ref.path, { hash: sha(raw), data: JSON.parse(ref.path.endsWith('.gz') ? gunzipSync(raw) : raw) });
      }
      const recording = cache.get(ref.path), row = recording.data.cases[ref.index];
      if (recording.hash !== ref.sha256 || row.id !== ref.id || sha(row.requestText) !== wanted.requestSha256 ||
          sha(row.decodedText) !== wanted.referenceSha256 || sha(canonical(item.comparison)) !== wanted.comparisonSha256) throw Error('Audited recording changed');
      let endpoint, requestText;
      if (entry.candidate.adapter === 'native-endpoint') {
        endpoint = '/api/v1/predict/native';
        requestText = '{"endpoint":' + JSON.stringify(entry.candidate.endpoint) + ',"params":' + row.requestText + '}';
      } else if (entry.candidate.adapter === 'direct-http') {
        endpoint = entry.candidate.endpoint; requestText = row.requestText;
      } else throw Error('Unimplemented technique candidate adapter: ' + entry.candidate.adapter);
      prepared.push({ wanted, entry, item, row, endpoint, requestText });
    }
  } catch (error) { return { status: 'invalid', counts, cases, diagnostics: [...diagnostics, { code: 'REPLAY_PLAN_INVALID', message: error.message }] }; }
  for (const { wanted, item, row, endpoint, requestText } of prepared) {
    let result;
    try {
      const start = performance.now();
      const response = await send({ origin, endpoint, requestText });
      const elapsedMs = Math.round((performance.now() - start) * 100) / 100;
      const comparison = compareFinalResponse({ reference: row, candidate: response, comparison: item.comparison });
      const evidence = onCandidate({ wanted, requestText, response });
      result = { ...wanted, status: comparison.ok ? 'passed' : 'failed', httpStatus: response.httpStatus, elapsedMs,
        candidateRequestSha256: sha(requestText), candidateResponseSha256: sha(response.decodedText),
        differences: comparison.differences, evidence };
    } catch (error) { result = { ...wanted, status: 'failed', error: error.message }; }
    cases.push(result); counts[result.status]++;
  }
  return { status: counts.failed ? 'failed' : diagnostics.length ? 'incomplete' : 'passed', complete: prepared.length === cases.length,
    counts, cases, diagnostics };
}

export async function runTechniqueGate({ root, outputDir, plan = null }) {
  if (!plan) return { status: 'blocked', counts: null, reason: '逐技法重放需要覆盖清单、回环地址和候选进程身份' };
  const resolve = name => {
    const target = path.resolve(root, name), relative = path.relative(root, target);
    if (!relative || relative.startsWith('..') || path.isAbsolute(relative) || relative.split(path.sep)[0] === '.data') throw Error('Technique evidence path escapes workspace');
    return target;
  };
  const coveragePath = resolve(plan.coverage), inventoryPath = resolve(plan.inventory);
  const coverageBytes = readFileSync(coveragePath), inventoryBytes = readFileSync(inventoryPath);
  if (sha(coverageBytes) !== plan.coverageSha256 || sha(inventoryBytes) !== plan.inventorySha256) throw Error('Technique plan file hash mismatch');
  const coverage = JSON.parse(coverageBytes);
  const files = new Set([coveragePath, inventoryPath,
    ...['scripts/audit/reference-technique-coverage.py', 'scripts/reference-test-workflow/adapters/technique-replay.mjs',
      'scripts/reference-test-workflow/adapters/reference-final.mjs', 'scripts/reference-test-workflow/adapters/identity.mjs',
      'scripts/reference-test-workflow/adapters/candidate-identity.ps1', 'scripts/audit/lib/technique-http.mjs'].map(resolve),
    ...coverage.entries.flatMap(entry => entry.cases.map(item => resolve(item.recording.path)))]);
  const snapshot = () => Object.fromEntries([...files].sort().map(name => [path.relative(root, name).replaceAll('\\', '/'), sha(readFileSync(name))]));
  const before = snapshot(), auditDir = path.join(outputDir, 'audit'); mkdirSync(auditDir);
  const auditPath = path.join(auditDir, 'coverage.json');
  const process = await runProcess({ root, executable: 'python', args: ['-X', 'utf8', 'scripts/audit/reference-technique-coverage.py',
    '--inventory', inventoryPath, '--coverage', coveragePath, '--json', auditPath], cwd: root, env: { ...globalThis.process.env },
    outputDir: auditDir, timeoutMs: 120000 });
  if (!process.finished || ![0, 1].includes(process.exitCode)) return { status: 'invalid', counts: null, process, reason: '逐技法来源审计未完成' };
  const audited = JSON.parse(readFileSync(auditPath, 'utf8'));
  const beforeDir = path.join(outputDir, 'identity-before'); mkdirSync(beforeDir);
  const identityBefore = await inspectCandidateIdentity({ root, origin: plan.origin, expected: plan.identity, outputDir: beforeDir, timeoutMs: 30000 });
  if (!identityBefore.ok) return { status: 'blocked', counts: null, process, identityBefore, reason: '候选进程身份无法确认' };
  const responseDir = path.join(outputDir, 'responses'), requestDir = path.join(outputDir, 'requests'); mkdirSync(responseDir); mkdirSync(requestDir);
  let index = 0;
  const replay = await replayTechniqueCases({ origin: plan.origin, coverage, audited, readFile: name => readFileSync(resolve(name)),
    onCandidate: ({ requestText, response }) => {
      const name = String(++index).padStart(4, '0') + '.json';
      const request = path.join(requestDir, name), result = path.join(responseDir, name + '.gz');
      writeFileSync(request, requestText, { flag: 'wx' });
      writeFileSync(result, gzipSync(response.decodedText, { level: 1 }), { flag: 'wx' });
      return { request, response: result };
    } });
  const afterDir = path.join(outputDir, 'identity-after'); mkdirSync(afterDir);
  const identityAfter = await inspectCandidateIdentity({ root, origin: plan.origin, expected: plan.identity, outputDir: afterDir, timeoutMs: 30000 });
  const after = snapshot(), unchanged = JSON.stringify(before) === JSON.stringify(after);
  return { ...replay, status: !unchanged || !identityAfter.ok ? 'invalid' : replay.status, process,
    candidateIdentity: { beforeVerified: identityBefore.ok, afterVerified: identityAfter.ok }, identityBefore, identityAfter,
    inputSnapshot: { before, after, unchanged }, limitations: [...audited.limitations, 'candidateDependenciesAndRuntimeDataNotFingerprintVerified'] };
}
