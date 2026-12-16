import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { captureOriginalTongSheFa } from './lib/technique-workbench-original.mjs';
import { checkWorkbenchChoiceVitest, compareWorkbenchChoiceRows, tongSheFaPlan, validateWorkbenchChoiceReport,
  workbenchChoiceCandidateFiles, workbenchChoiceFileHashes, workbenchChoiceTest, workbenchChoiceVitestFile } from './lib/technique-workbench-choices.mjs';
import { loadReferenceCheckout } from './technique-behavior-coverage.sources.mjs';

const { values: args } = parseArgs({ options: {
  'reference-root': { type: 'string' }, 'reference-revision': { type: 'string' }, 'run-id': { type: 'string' }, output: { type: 'string' },
} });
const root = fileURLToPath(new URL('../../', import.meta.url));
const { output, 'reference-root': sourcePath, 'reference-revision': referenceRevision, 'run-id': runId } = args;
assert.ok(sourcePath && /^[0-9a-f]{40}$/.test(referenceRevision) && runId && output,
  'Usage: node scripts/audit/replay-technique-workbench-choices.mjs --reference-root <source-project> --reference-revision <commit> --run-id <id> --output <report.json>');
const referenceRoot = realpathSync(sourcePath);
const checkout = loadReferenceCheckout(root, referenceRevision);
assert.equal(realpathSync(checkout.sourceRoot), referenceRoot, 'The workbench must use the designated Windows source');
const source = { ...checkout, path: referenceRoot, status: 'current' };
const candidateSources = workbenchChoiceFileHashes(root, workbenchChoiceCandidateFiles);
const web = path.join(root, 'web');
const require = createRequire(path.join(web, 'package.json'));
const vitest = path.join(path.dirname(require.resolve('vitest/package.json')), 'vitest.mjs');
const outputDirectory = path.dirname(path.resolve(output));
mkdirSync(outputDirectory, { recursive: true });
const candidatePath = path.join(outputDirectory, 'workbench-choices-rows.json');
const testReportPath = path.join(outputDirectory, workbenchChoiceVitestFile);
assert.ok([output, candidatePath, testReportPath].every(file => !existsSync(file)), 'Workbench receipt files must start empty');
const original = await captureOriginalTongSheFa(root, referenceRoot);
const child = spawnSync(process.execPath, [vitest, 'run', workbenchChoiceTest.file, '-t', workbenchChoiceTest.name, '--reporter=json',
  '--outputFile', testReportPath], { cwd: web, env: { ...process.env, XUANYU_WORKBENCH_CHOICE_OUTPUT: candidatePath },
  stdio: 'inherit', timeout: 120_000 });
if (child.error) throw child.error;
assert.equal(child.status, 0, 'Candidate workbench test process failed');
assert.deepEqual(loadReferenceCheckout(root, referenceRevision), checkout, 'The original workbench source changed during the run');
const candidate = JSON.parse(readFileSync(candidatePath));
const cases = compareWorkbenchChoiceRows(tongSheFaPlan, original.rows, candidate);
const complete = cases.every(row => row.equal);
const report = { schemaVersion: 1, collector: 'workbench-choices', runId, referenceRoot, referenceRevision,
  referenceSources: original.sources, candidateSources, test: checkWorkbenchChoiceVitest(outputDirectory),
  original: original.rows, candidate, cases, status: complete ? 'passed' : 'failed' };
validateWorkbenchChoiceReport({ root, source, report, directory: outputDirectory, runId, exitCode: Number(!complete) });
writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(`${cases.filter(row => row.equal).length}/${cases.length} normal workbench choices matched. ${output}`);
process.exitCode = Number(!complete);
