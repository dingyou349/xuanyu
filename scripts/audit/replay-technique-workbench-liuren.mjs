import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { captureOriginalLiuren, compareLiurenCasts, compareLiurenWorkbench, liurenCandidateFiles, liurenEvidenceFiles,
  validateLiurenWorkbenchReport } from './lib/technique-workbench-liuren.mjs';
import { workbenchChoiceFileHashes } from './lib/technique-workbench-choices.mjs';

const [phase, source, output] = process.argv.slice(2);
assert.ok(['capture', 'report'].includes(phase) && source && output);
const root = process.cwd(), directory = path.dirname(output);
const files = liurenEvidenceFiles;
const absolute = name => path.join(directory, name);
const read = name => JSON.parse(readFileSync(absolute(name)));
const candidateFiles = liurenCandidateFiles;

if (phase === 'capture') {
  const candidateSources = workbenchChoiceFileHashes(root, candidateFiles);
  const observation = await captureOriginalLiuren(root, source, 'http://127.0.0.1:19075', process.env.XUANYU_LIUREN_CAST_CASES === '1');
  writeFileSync(absolute(files[0]), JSON.stringify(observation), { flag: 'wx' });
  const web = path.join(root, 'web');
  const require = createRequire(path.join(web, 'package.json'));
  const vitest = path.join(path.dirname(require.resolve('vitest/package.json')), 'vitest.mjs');
  const child = spawnSync(process.execPath, [vitest, 'run', 'tests/liuren-workbench-live.integration.test.tsx', '--reporter=json',
    '--outputFile', absolute(files[2])], { cwd: web, env: process.env, stdio: 'inherit', timeout: 140_000 });
  if (child.error) throw child.error;
  assert.equal(child.status, 0, 'Candidate LiuRen workbench did not complete');
  assert.deepEqual(workbenchChoiceFileHashes(root, candidateFiles), candidateSources);
  writeFileSync(absolute('liuren-candidate-sources.json'), JSON.stringify(candidateSources), { flag: 'wx' });
  // Antd schedules background timers after unmount. Both recordings and the child have finished.
  process.exit(0);
} else {
  const original = read(files[0]), candidate = read(files[1]), processes = read(files[3]);
  const { casts, archive } = compareLiurenCasts(original, candidate);
  const cases = [...compareLiurenWorkbench(original, candidate), ...casts];
  const status = cases.every(row => row.equal) ? 'passed' : 'failed';
  const report = { schemaVersion: 1, collector: 'workbench-liuren', runId: processes.runId, referenceRoot: source,
    referenceRevision: processes.referenceProof.checkout.referenceRevision, status, cases,
    files: workbenchChoiceFileHashes(directory, files), ...(archive.length && { archive }) };
  await validateLiurenWorkbenchReport({ root, source: { path: source, referenceRevision: report.referenceRevision }, report, directory,
    runId: processes.runId, exitCode: Number(status !== 'passed'), candidateSha256: processes.candidate.sha256 });
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
  console.log(`${cases.filter(row => row.equal).length}/${cases.length} LiuRen workbench choices matched. ${output}`);
  if (archive.length) console.log(`${archive.filter(row => row.equal).length}/${archive.length} reopened LiuRen snapshots matched after export refresh.`);
  process.exitCode = Number(status !== 'passed');
}
