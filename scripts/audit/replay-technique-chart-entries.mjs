import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { gzipSync } from 'node:zlib';
import { compareCandidateIdentity } from '../reference-test-workflow/adapters/identity.mjs';
import { chartEntryCollector, chartEntryEndpoint, chartEntryObservation, loadChartEntryPlan } from './lib/technique-chart-entries.mjs';

const root = fileURLToPath(new URL('../../', import.meta.url));
const { values: args } = parseArgs({ options: { list: { type: 'boolean' }, 'candidate-origin': { type: 'string' },
  'candidate-identity': { type: 'string' }, 'run-id': { type: 'string' }, output: { type: 'string' } } });
const plan = await loadChartEntryPlan(root);
const summary = Object.fromEntries(plan.registered.map(kind => [kind, { cases: plan.cases.filter(row => row.kind === kind).length }]));
if (args.list) {
  console.log(JSON.stringify({ referenceRevision: plan.referenceRevision, coverageSha256: plan.coverageSha256, driverHashes: plan.driverHashes, missingKinds: plan.missingKinds,
    byKind: summary, cases: plan.cases.map(({ id, kind, targetId }) => ({ id, kind, targetId })) }));
  process.exit(0);
}

assert.ok(args.output && args['run-id'] && args['candidate-origin'] && args['candidate-identity'],
  'Supply --output, --run-id, --candidate-origin and --candidate-identity');
const output = path.resolve(root, args.output);
assert.ok(!existsSync(output) && output.endsWith('.json.gz'), 'Use a new gzip JSON evidence path');
const origin = new URL(args['candidate-origin']);
assert.ok(origin.protocol === 'http:' && origin.hostname === '127.0.0.1' && origin.port && origin.pathname === '/' &&
  !origin.username && !origin.password && !origin.search && !origin.hash, 'Use an explicitly isolated loopback service');
const expected = JSON.parse(readFileSync(args['candidate-identity'], 'utf8').replace(/^\uFEFF/, ''));
function candidateIdentity() {
  const file = path.join(root, 'scripts/reference-test-workflow/adapters/candidate-identity.ps1');
  const raw = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', file,
    '-ProcessId', String(expected.pid), '-Port', String(expected.port)], { encoding: 'utf8', windowsHide: true, timeout: 120000 });
  const identity = JSON.parse(raw.replace(/^\uFEFF/, ''));
  const check = compareCandidateIdentity({ expected, observed: identity, origin: origin.origin });
  assert.ok(check.ok, check.issues.join(', '));
  return identity;
}

const startedAt = new Date().toISOString();
const before = candidateIdentity();
const observed = [];
for (const sample of plan.cases) {
  let actual;
  try {
    const response = await fetch(new URL(chartEntryEndpoint, origin), { method: 'POST', redirect: 'error',
      headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sample.request), signal: AbortSignal.timeout(120000) });
    actual = { httpStatus: response.status, decodedText: await response.text() };
  } catch (error) {
    actual = { httpStatus: null, decodedText: 'null', transportError: String(error) };
  }
  const row = chartEntryObservation(sample, actual);
  observed.push(row);
  summary[sample.kind][row.status] = (summary[sample.kind][row.status] ?? 0) + 1;
  if (row.status === 'failed' && summary[sample.kind].failed === 1) console.error(sample.kind, sample.reference.caseId, JSON.stringify(row.differences[0]));
}
const after = candidateIdentity();
assert.deepEqual(before, after);
const passed = observed.filter(row => row.status === 'passed').length;
const counts = { total: observed.length, passed, failed: observed.length - passed };
const report = { schemaVersion: 1, collector: chartEntryCollector, runId: args['run-id'], startedAt, completedAt: new Date().toISOString(),
  referenceRoot: plan.referenceProject, referenceRevision: plan.referenceRevision, coverageSha256: plan.coverageSha256, driverHashes: plan.driverHashes,
  candidateSha256: before.sha256, candidateIdentity: { before, after }, endpoint: chartEntryEndpoint,
  missingKinds: plan.missingKinds, byKind: summary, counts, cases: observed };
writeFileSync(output, gzipSync(JSON.stringify(report), { level: 3 }), { flag: 'wx' });
console.log(JSON.stringify({ counts, missingKinds: plan.missingKinds, byKind: summary }));
process.exitCode = Number(Boolean(counts.failed || plan.missingKinds.length));
