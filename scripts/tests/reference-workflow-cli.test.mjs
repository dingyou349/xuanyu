import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const toolRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'horosa-workflow-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, 'scripts/tests'), { recursive: true });
  writeFileSync(join(root, 'scripts/tests/example.test.mjs'), "import { test } from 'node:test'; test('works', () => {});\n");
  const init = spawnSync('git', ['init', '--quiet'], { cwd: root, windowsHide: true, encoding: 'utf8' });
  assert.equal(init.status, 0, init.stderr);
  const add = spawnSync('git', ['add', 'scripts/tests/example.test.mjs'], { cwd: root, windowsHide: true, encoding: 'utf8' });
  assert.equal(add.status, 0, add.stderr);
  const commit = spawnSync('git', ['-c', 'user.name=Workflow Fixture', '-c', 'user.email=workflow@example.invalid', 'commit', '--quiet', '-m', 'fixture'],
    { cwd: root, windowsHide: true, encoding: 'utf8' });
  assert.equal(commit.status, 0, commit.stderr);
  const manifest = { version: 1, discoveryRoots: ['scripts'], suites: [
    { id: 'node', owner: 'tools', layer: 'unit', adapter: 'node', kind: 'test', profiles: ['base', 'full'], timeoutMs: 15000, cwd: '.', include: ['scripts/tests/**/*.test.mjs'] },
    { id: 'external', owner: 'runtime', layer: 'integration', adapter: 'manual', kind: 'check', profiles: ['full'], timeoutMs: 15000, include: [], reason: 'external runtime required' },
  ] };
  return { root, manifest };
}

test('orchestration executes a real Node subprocess and reports unavailable full gates', async (t) => {
  const { runWorkflow } = await import('../reference-test-workflow/run.mjs');
  const { root, manifest } = fixture(t);
  const baseDir = join(root, 'base-output'), fullDir = join(root, 'full-output');
  mkdirSync(baseDir); mkdirSync(fullDir);
  const base = await runWorkflow({ root, toolRoot, manifest, profile: 'base', outputDir: baseDir });
  assert.equal(base.status, 'passed', JSON.stringify(base));
  assert.equal(base.gates.find(item => item.id === 'node').counts.passed, 1);
  assert.equal(base.gates.find(item => item.id === 'external').status, 'not_run');
  const full = await runWorkflow({ root, toolRoot, manifest, profile: 'full', outputDir: fullDir });
  assert.equal(full.status, 'incomplete');
  assert.equal(full.exitCode, 1);
  assert.equal(full.gates.find(item => item.id === 'external').status, 'blocked');
  assert.equal(full.gates.find(item => item.id === 'node').counts.passed, 1);
});

test('CLI accepts only named profiles and gate options', async () => {
  const { parseArgs } = await import('../reference-test-workflow/cli.mjs');
  assert.deepEqual(parseArgs(['run', '--profile', 'full', '--gate', 'node']), { command: 'run', profile: 'full', gate: 'node', json: null });
  for (const args of [['run', '--profile', 'everything'], ['run', '--extra'], ['collect', '--gate', 'node'], ['run', '--gate']]) {
    assert.throws(() => parseArgs(args));
  }
});

test('full workflow requires the per-technique gate in addition to the original final observations', async () => {
  const { readFileSync } = await import('node:fs');
  const { summarizeProfile } = await import('../reference-test-workflow/report.mjs');
  const manifest = JSON.parse(readFileSync(join(toolRoot, 'scripts/reference-test-workflow/manifest.json'), 'utf8'));
  const results = manifest.suites.filter(suite => suite.id !== 'reference-techniques').map(suite => ({
    id: suite.id, status: 'passed', counts: suite.kind === 'test' ? { collected: 1, passed: 1, failed: 0, skipped: 0, todo: 0, cancelled: 0 } : null,
    process: { exitCode: 0, finished: true, timedOut: false, signal: null },
    coverage: suite.requiredCoverage?.map(item => ({ ...item, status: 'passed' })),
  }));
  const summary = summarizeProfile({ profile: 'full', gates: manifest.suites, results });
  assert.equal(summary.exitCode, 1, '61 old observations cannot stand in for all techniques');
  assert.notEqual(summary.gates.find(item => item.id === 'reference-techniques')?.status, 'passed');
});

test('CLI takes a separate reviewed per-technique execution plan', async () => {
  const { parseArgs } = await import('../reference-test-workflow/cli.mjs');
  const parsed = parseArgs(['run', '--profile', 'full', '--technique-plan', 'techniques.json']);
  assert.equal(parsed.techniquePlan, 'techniques.json');
  assert.throws(() => parseArgs(['collect', '--technique-plan', 'techniques.json']));
});

test('CLI routes a local browser preview to the visible-result gate', async () => {
  const { parseArgs } = await import('../reference-test-workflow/cli.mjs');
  const origin = 'http://127.0.0.1:5194';
  assert.equal(parseArgs(['run', '--gate', 'reference-technique-browser', '--browser-origin', origin]).browserOrigin, origin);
  assert.throws(() => parseArgs(['collect', '--browser-origin', origin]));
});

test('CLI requires a pinned Windows diagnostic executable to run the WebView gate', async () => {
  const { parseArgs } = await import('../reference-test-workflow/cli.mjs');
  const sha256 = 'a'.repeat(64);
  assert.equal(parseArgs(['run', '--gate', 'webview-ipc', '--desktop-webview-sha256', sha256]).desktopWebviewSha256, sha256);
  assert.throws(() => parseArgs(['run', '--gate', 'webview-ipc', '--desktop-webview-sha256', 'unverified']));
  assert.throws(() => parseArgs(['collect', '--desktop-webview-sha256', sha256]));
});

test('the native package check is selected explicitly and requires a release plan', async (t) => {
  const { parseArgs } = await import('../reference-test-workflow/cli.mjs');
  const { runWorkflow } = await import('../reference-test-workflow/run.mjs');
  const { readFileSync } = await import('node:fs');
  const { root } = fixture(t);
  const id = 'native-package-assets';
  const manifest = JSON.parse(readFileSync(join(toolRoot, 'scripts/reference-test-workflow/manifest.json'), 'utf8'));
  const suite = manifest.suites.find(item => item.id === id);
  assert.deepEqual(suite?.profiles, []);
  assert.equal(suite.kind, 'check');
  assert.equal(parseArgs(['run', '--gate', id, '--native-package-plan', 'packages.json']).nativePackagePlan, 'packages.json');
  assert.throws(() => parseArgs(['collect', '--native-package-plan', 'packages.json']));
  assert.throws(() => parseArgs(['run', '--gate', 'webview-ipc', '--native-package-plan', 'packages.json']));
  const outputDir = join(root, 'native-package-output');
  mkdirSync(outputDir);
  const report = await runWorkflow({ root, toolRoot, manifest: { ...manifest, suites: [suite] }, selected: id, outputDir });
  assert.equal(report.exitCode, 1);
  assert.equal(report.gates[0].status, 'blocked');
  assert.match(report.gates[0].reason, /--native-package-plan/);
});

test('native package receipts must match the requested platform, package and Web release', async () => {
  const { normalizeNativePackagePlan, validateNativePackageReceipt } = await import('../reference-test-workflow/adapters/native-package.mjs');
  const webManifestSha256 = 'a'.repeat(64), sha256 = 'b'.repeat(64);
  const data = { version: 1, webRoot: 'web-dist', webManifestSha256,
    android: { file: 'release.apk', sha256 }, harmony: { file: 'release.hap', sha256: 'c'.repeat(64) } };
  const plan = normalizeNativePackagePlan(data, toolRoot);
  assert.equal(plan.webRoot, join(toolRoot, 'web-dist'));
  assert.equal(plan.android.file, join(toolRoot, 'release.apk'));
  for (const invalid of [
    { ...data, version: 2 }, { ...data, webManifestSha256: 'latest' },
    { ...data, android: { file: 'release.hap', sha256 } },
    { ...data, android: { file: 'C:release.apk', sha256 } },
    { ...data, harmony: { file: 'release.hap', sha256: 'latest' } },
  ]) assert.throws(() => normalizeNativePackagePlan(invalid, toolRoot));

  const webRelease = 'd'.repeat(24);
  const web = { version: webRelease, count: 13, candidate: false, manifestSha256: { web: webManifestSha256 } };
  const receipt = { platform: 'android', appVersion: '0.3.0', webRelease, webManifestSha256, webFiles: 17,
    packages: [{ name: 'release.apk', size: 123, sha256 }] };
  const log = (head = web, last = receipt) => JSON.stringify(head) + '\n' + JSON.stringify(last) + '\n';
  assert.deepEqual(validateNativePackageReceipt(log(), 'android', plan), receipt);
  for (const invalid of [
    log({ ...web, candidate: true }),
    log({ ...web, manifestSha256: { web: 'f'.repeat(64) } }),
    log(web, { ...receipt, platform: 'harmony' }),
    log(web, { ...receipt, webRelease: 'e'.repeat(24) }),
    log(web, { ...receipt, webFiles: 16 }),
    log(web, { ...receipt, packages: [{ name: 'different.apk', size: 123, sha256 }] }),
    log(web, { ...receipt, packages: [{ name: 'release.apk', size: 123, sha256: 'c'.repeat(64) }] }),
    JSON.stringify(receipt),
  ]) assert.throws(() => validateNativePackageReceipt(invalid, 'android', plan));
});

test('reference workflow fingerprints changes to the public Web verifier', async (t) => {
  const { snapshotInputs } = await import('../reference-test-workflow/snapshot.mjs');
  const { readFileSync } = await import('node:fs');
  const { root } = fixture(t);
  const { discoveryRoots: roots } = JSON.parse(readFileSync(join(toolRoot, 'scripts/reference-test-workflow/manifest.json'), 'utf8'));
  const verifier = join(root, 'deploy/public-web/verify-release.mjs');
  mkdirSync(dirname(verifier), { recursive: true });
  writeFileSync(verifier, 'export const verifier = 1;\n');
  const before = await snapshotInputs({ root, roots });
  writeFileSync(verifier, 'export const verifier = 2;\n');
  const after = await snapshotInputs({ root, roots });
  assert.ok(before.sha256 && after.sha256);
  assert.notEqual(before.sha256, after.sha256);
});

test('CLI requires an explicit PostgreSQL reset opt-in and a complete multi-recording plan', async () => {
  const { parseArgs } = await import('../reference-test-workflow/cli.mjs');
  const parsed = parseArgs(['run', '--profile', 'full', '--reference-plan', 'reference-plan.json',
    '--allow-postgres-reset', '--postgres-config', 'postgres.json']);
  assert.equal(parsed.referencePlan, 'reference-plan.json');
  assert.equal(parsed.allowPostgresReset, true);
  assert.equal(parsed.postgresConfig, 'postgres.json');
  for (const args of [
    ['run', '--allow-postgres-reset'], ['run', '--postgres-config', 'postgres.json'],
    ['collect', '--reference-plan', 'plan.json'],
    ['run', '--reference-plan', 'plan.json', '--reference-file', 'one.jsonl'],
  ]) assert.throws(() => parseArgs(args));
});
