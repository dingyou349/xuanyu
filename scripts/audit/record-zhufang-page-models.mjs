import { readFileSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { zhufangPagePlan } from './technique-behavior-coverage.models.mjs';
import { zhufangPageSourceIdentities } from './lib/zhufang-page-evidence.mjs';

const planPath = process.argv[2];
const runtime = JSON.parse(readFileSync(planPath, 'utf8'));
const plan = { ...zhufangPagePlan(), ...runtime,
  referenceOutput: path.join(runtime.state, 'reference.json'), candidateOutput: path.join(runtime.state, 'candidate.json') };
const planBytes = Buffer.from(JSON.stringify(plan));
writeFileSync(planPath, planBytes);
const before = zhufangPageSourceIdentities(process.cwd(), plan.referenceProject);

async function collect(label, script, args, options) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [script, ...args], {
      cwd: options.cwd, env: options.env, windowsHide: true, stdio: [options.input ? 'pipe' : 'ignore', 'inherit', 'inherit'],
    });
    if (options.input) child.stdin.end(options.input);
    child.once('error', reject);
    child.once('exit', (code, signal) => {
      if (code === 0) resolve();
      else reject(Error(`${label} exited with ${code ?? signal}`));
    });
  });
}

const measurements = await Promise.allSettled([
  collect('Original Zhufang page', 'scripts/audit/lib/zhufang-page-reference.mjs', [], { input: planBytes }),
  collect('Candidate Zhufang Web page', 'node_modules/vitest/vitest.mjs', ['run', 'tests/arts-page-live.integration.test.tsx', '--reporter=dot'],
    { cwd: path.resolve('web'), env: { ...process.env, XUANYU_ZHUFANG_PAGE_PLAN: planPath } }),
]);
for (const row of measurements) if (row.status === 'rejected') throw row.reason;
if (!isDeepStrictEqual(before, zhufangPageSourceIdentities(process.cwd(), plan.referenceProject))) {
  throw Error('Zhufang page sources or capture code changed during measurements');
}
writeFileSync(path.join(runtime.state, 'measurements.json'), JSON.stringify({ sources: before,
  original: JSON.parse(readFileSync(plan.referenceOutput, 'utf8')), candidate: JSON.parse(readFileSync(plan.candidateOutput, 'utf8')) }), { flag: 'wx' });
