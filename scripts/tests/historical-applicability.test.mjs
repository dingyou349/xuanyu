import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { reviewHistoricalApplicability } from '../../acceptance/oracle/tools/historical-applicability.mjs';
import { buildObligations } from '../audit/technique-behavior-coverage.mjs';
import { applyRunEvidence } from '../audit/technique-behavior-coverage.evidence.mjs';

const item = { id: 'HB.DESTINY.BAZI.INPUT.CHART_STYLE', technique: 'bazi', status: 'not-applicable', coverageScope: 'presentation-only' };
const candidate = { routes: [], modules: [], capabilities: [], desktopKinds: [], serviceKinds: [], pilots: [] };

test('historical inventory status and retired exception approval cannot bypass evidence', () => {
  const reference = { status: 'current', routes: [], settings: [], archives: [] };
  const history = [{ technique: 'bazi', items: [item] }];
  const retiredExceptions = [{ behaviorId: item.id, excId: 'historical', currentStatus: 'not-applicable' }];
  const withoutProof = buildObligations({ candidate, reference, history, exceptions: [], retiredExceptions });
  assert.equal(withoutProof.historical.excluded, 0);
  assert.equal(withoutProof.historical.exceptions, 0);
  assert.equal(withoutProof.historical.retiredExceptions, 1);
  assert.ok(withoutProof.obligations.find(row => row.id === item.id && row.status === 'missing' && row.exceptionId === 'historical'));
});

const sha = value => createHash('sha256').update(value).digest('hex');
const canonical = value => JSON.stringify(value, (_key, entry) => entry && typeof entry === 'object' && !Array.isArray(entry)
  ? Object.fromEntries(Object.keys(entry).sort().map(key => [key, entry[key]])) : entry);

const root = path.resolve(import.meta.dirname, '../..');
const archive = readFileSync(path.join(root, 'acceptance/reports/technique-exceptions-v315.json.gz'));
const report = JSON.parse(gunzipSync(archive));

test('the v3.15 historical archive preserves its 52 cases and both recorded results', () => {
  assert.equal(sha(archive), '9fd1a230d21eeba95768d091512427a5c64e2df7bbc17e2e681051c7d15a4600');
  assert.equal(report.referenceRevision, 'b4c252f0d8aa7844c2983baf4bc727f72e2670fc');
  assert.equal(report.reference.commit, report.referenceRevision);
  assert.equal(report.candidateSha256, '2028cda1dbd86beda9f194457885ae1653e614f3ff756b852aa58902ee04e640');
  assert.deepEqual(report.candidateIdentity.before, report.candidateIdentity.after);
  assert.deepEqual(report.counts, { total: 52, passed: 52, failed: 0 });
  const plan = JSON.parse(execFileSync(process.execPath, ['acceptance/oracle/tools/diff-historical-exceptions.mjs', '--list'],
    { cwd: root, encoding: 'utf8', windowsHide: true, timeout: 30000 }));
  const cases = new Map(report.cases.map(row => [row.id, row]));
  assert.equal(cases.size, 52);
  assert.equal(plan.cases.length, cases.size);
  for (const definition of plan.cases) {
    const row = cases.get(definition.id);
    assert.ok(row, definition.id);
    assert.deepEqual({ id: row.id, behaviorIds: row.behaviorIds, scope: row.scope }, definition);
    assert.equal(row.status, 'pass');
    assert.equal(sha(canonical(row.input)), row.inputSha256);
    assert.equal(sha(canonical(row.expected)), row.expectedSha256);
    assert.equal(sha(canonical(row.actual)), row.actualSha256);
    assert.equal(row.expectedSha256, row.actualSha256);
  }
  const presentation = ['simple', 'fine', 'ancient'].map(style => cases.get(`bazi-style-${style}`));
  assert.ok(presentation.every(row => row.scope === 'partial' && row.actual.snapshot.length > 0));
  for (const row of presentation) assert.deepEqual(row.actual, presentation[0].actual);
});

test('the historical archive cannot certify a different candidate even with its authentic receipt', async () => {
  const source = { status: 'current', checkout: report.reference.root, version: report.reference.tag,
    referenceRevision: report.reference.commit, checkoutHead: report.reference.head };
  const temporary = mkdtempSync(path.join(os.tmpdir(), 'xuanyu-applicability-'));
  try {
    const evidence = path.join(temporary, 'index.json');
    const writeIndex = sha256 => writeFileSync(evidence, JSON.stringify({ schemaVersion: 1, runId: report.runId,
      referenceRevision: report.referenceRevision, candidateSha256: report.candidateSha256,
      reports: [{ collector: 'historical', path: 'historical.json.gz', sha256, exitCode: 0 }] }));
    writeFileSync(path.join(temporary, 'historical.json.gz'), archive);
    const run = { root, source, evidence, runId: report.runId };
    writeIndex(sha(archive));
    const obligation = { ...item, status: 'missing' };
    await assert.rejects(applyRunEvidence({ ...run, obligations: [obligation], candidateSha256: sha('new candidate') }), /candidate SHA-256/);
    assert.equal(obligation.status, 'missing');
    if (existsSync(source.checkout)) {
      writeIndex('a'.repeat(64));
      const rejected = reviewHistoricalApplicability({ ...run, history: [] });
      assert.equal(rejected.verified.size, 0);
      assert.match(rejected.review.reason, /evidence changed: historical\.json\.gz/);
    }
  } finally { rmSync(temporary, { recursive: true, force: true }); }
});
