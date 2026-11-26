import { spawnSync } from 'node:child_process';
import { readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';
import { normalizeVitestReport } from './reference-test-workflow/adapters/vitest.mjs';
import { REFERENCE_WESTERN_RECHECKS } from './audit/lib/ai-mount-reference-derived.mjs';
import { REFERENCE_SAVED_CASE_KEYS, REFERENCE_SAVED_CASE_VARIANTS } from './audit/lib/ai-mount-reference-saved-cases.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const catalogue = JSON.parse(readFileSync(path.join(root, 'web/tests/fixtures/ai-technique-catalog-v314.json'), 'utf8'));
const testFile = 'web/tests/ai-catalog-live-v314.test.ts';
const out = path.join(root, 'target/reference-ai-mount');
const origin = new URL(process.env.HOROSA_MOUNT_TEST_URL || 'http://127.0.0.1:8092');
const flags = new Set(process.argv.slice(2).filter(option => option !== '--'));
if ([...flags].some(flag => !['--record', '--v315'].includes(flag))) throw Error('Usage: pnpm test:ai-mount [--v315] [--record]');
const v315 = flags.has('--v315');
const version = v315 ? 'v3.15.0' : 'v3.14.0';
const commit = v315 ? 'b4c252f0d8aa7844c2983baf4bc727f72e2670fc' : catalogue.source.commit;
const report = path.join(out, v315 ? 'vitest-v315.json' : 'vitest.json');
if (origin.protocol !== 'http:' || !['127.0.0.1', 'localhost'].includes(origin.hostname) ||
    origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) {
  throw Error('AI mount verification requires a loopback calculation gateway');
}
const record = flags.has('--record');
const input = record ? path.join(out, v315 ? 'bodies-v315.json.gz' : 'bodies.json.gz')
  : path.join(root, `web/tests/fixtures/ai-mount-bodies-${v315 ? 'v315' : 'v314'}.json.gz`);
const boundsPath = v315 && (record ? path.join(out, 'bodies-v315-boundaries.json.gz')
  : path.join(root, 'web/tests/fixtures/ai-mount-boundaries-v315.json.gz'));
if (record) {
  for (const args of v315 ? [[], ['--boundaries']] : [[]]) {
    const result = spawnSync(process.execPath, [path.join(root, 'scripts/audit/record-ai-mount-reference.mjs'), ...args],
      { cwd: root, stdio: 'inherit', timeout: 15 * 60_000,
        env: { ...process.env, HOROSA_AI_REFERENCE_VERSION: version } });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status || 1);
  }
}
const capture = JSON.parse(gunzipSync(readFileSync(input)).toString('utf8'));
const savedManual = new Set(REFERENCE_SAVED_CASE_KEYS.filter(key => key !== 'mundane'));
const expectedVariants = ['relative-sidereal-male-override', ...REFERENCE_SAVED_CASE_VARIANTS.map(row => row.id),
  ...catalogue.chart.filter(key => key !== 'relative').map(key => `alternate-profile-${key}`),
  ...catalogue.case.filter(key => !savedManual.has(key)).map(key => `late-zi-${key}`),
  ...REFERENCE_WESTERN_RECHECKS.map(row => row.id)];
if (capture.version !== 2 || capture.provenance.commit !== commit ||
    !/^[a-f0-9]{64}$/.test(capture.provenance.httpArchiveSha256) ||
    JSON.stringify(capture.variants.map(row => row.id)) !== JSON.stringify(expectedVariants)) {
  throw Error(`Missing required ${version} boundary recordings. Generate the pinned recording with --record.`);
}
const extra = boundsPath ? JSON.parse(gunzipSync(readFileSync(boundsPath)).toString('utf8')) : null;
const expectedBounds = ['huangji-lunar-december', 'huangji-before-lichun', 'taiyi-late-zi-before-lichun',
  'wuzhao-before-lichun', 'wuzhao-at-lichun-minute', 'shenyishu-at-lichun-minute', 'shenyishu-manual-hour',
  'guice-timepoint-baseline', 'guice-timepoint-late-zi', 'shaozi-civil-birth-year', 'suzhan-right-ascension-palaces', 'qimen-overlays'];
if (extra && (extra.version !== 2 || extra.provenance.commit !== commit || extra.bodies.length !== 0 ||
    JSON.stringify(extra.variants.map(row => row.id)) !== JSON.stringify(expectedBounds))) {
  throw Error('The v3.15 boundary recording does not contain the pinned set of new variants');
}
const health = await fetch(new URL('/health/ready', origin), { signal: AbortSignal.timeout(5000) })
  .then(response => response.json()).catch(() => null);
if (health?.services?.rust !== 'up') {
  throw Error(`The local gateway at ${origin.origin} must have its Rust calculation service ready. See scripts/start-backend-gateway.ps1 and scripts/start-rust-service.ps1.`);
}
const started = Date.now();
const web = path.join(root, 'web');
const run = spawnSync(process.execPath, [
  path.join(web, 'node_modules/vitest/vitest.mjs'), 'run', testFile.slice('web/'.length),
  '--maxWorkers=1', '--no-allowOnly', '--reporter=dot', '--reporter=json', `--outputFile.json=${report}`,
], { cwd: web, stdio: 'inherit', timeout: 15 * 60_000, env: { ...process.env, TZ: 'Asia/Shanghai',
  HOROSA_MOUNT_TEST_URL: origin.origin, HOROSA_AI_MOUNT_REFERENCE: input, HOROSA_AI_REFERENCE_VERSION: version,
  HOROSA_AI_MOUNT_BOUNDARIES: boundsPath || '', HOROSA_AI_MOUNT_REPORT: '1', HOROSA_AI_MOUNT_NO_REPORT: '' } });
if (run.error) throw run.error;
const data = (statSync(report, { throwIfNoEntry: false })?.mtimeMs ?? 0) >= started
  ? JSON.parse(readFileSync(report, 'utf8')) : null;
const result = normalizeVitestReport({ root, planned: [testFile], report: data,
  process: { finished: run.status !== null, exitCode: run.status, signal: run.signal } });
const required = catalogue.chart.length + catalogue.case.length + expectedVariants.length + (extra ? expectedBounds.length : 0);
console.log(JSON.stringify({ ...result.counts, required, status: result.status, report }));
if (result.status !== 'passed' || result.counts?.collected !== required ||
    result.counts?.passed !== required || result.counts.skipped || result.counts.todo) process.exitCode = 1;
