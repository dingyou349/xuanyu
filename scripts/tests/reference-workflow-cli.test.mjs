import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const toolRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
function fixture(t) {
  const root = mkdtempSync(join(tmpdir(), 'xuanyu-workflow-'));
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

test('full replay requires the stateful backend gate and an explicit candidate identity', async (t) => {
  const { parseArgs } = await import('../reference-test-workflow/cli.mjs');
  const { runWorkflow } = await import('../reference-test-workflow/run.mjs');
  const { readFileSync } = await import('node:fs');
  const id = 'reference-stateful';
  const manifest = JSON.parse(readFileSync(join(toolRoot, 'scripts/reference-test-workflow/manifest.json'), 'utf8'));
  const suite = manifest.suites.find(item => item.id === id);
  assert.deepEqual(suite?.profiles, ['full']);
  const sha256 = 'a'.repeat(64);
  const options = ['--stateful-candidate', 'target/debug/xuanyu-server.exe', '--stateful-candidate-sha256', sha256];
  assert.equal(parseArgs(['run', '--profile', 'full', ...options]).statefulCandidateSha256, sha256);
  assert.throws(() => parseArgs(['run', '--gate', id, ...options.slice(0, 2)]));
  assert.throws(() => parseArgs(['collect', ...options]));
  const { root } = fixture(t);
  const outputDir = join(root, 'stateful-output');
  mkdirSync(outputDir);
  const report = await runWorkflow({ root, toolRoot, manifest: { ...manifest, suites: [suite] }, profile: 'full', outputDir });
  assert.equal(report.exitCode, 1);
  assert.equal(report.gates[0].status, 'blocked');
  assert.match(report.gates[0].reason, /--stateful-candidate/);
});

test('archive replay requires every captured calculation and full candidate HTTP sequence', async () => {
  const { createHash } = await import('node:crypto');
  const { verifyArchiveReplay } = await import('../reference-test-workflow/adapters/reference-stateful.mjs');
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  const source = 'b'.repeat(40), stored = 'a'.repeat(64), binary = 'c'.repeat(64);
  const raw = Buffer.from('{"ResultCode":0}');
  const fixture = {
    sourceRevision: source, recordings: { 'archive.json.gz': stored },
    http: [['read', 200]], chartResponses: { 'archive/query': stored }, workbookSha256: stored,
  };
  const good = {
    sourceRevision: source, recordings: fixture.recordings,
    candidateIdentity: { sha256: binary },
    observations: [{ label: 'read', status: 200, responseSha256: hash(raw), rawResponseBase64: raw.toString('base64') }],
    archiveRecalculation: [{ label: 'archive/query', referenceSha256: stored, status: 'match', differences: [] }],
    workbook: { status: 'match', differences: [], reference: { sha256: stored } },
  };
  assert.deepEqual(verifyArchiveReplay(good, fixture, binary), { collected: 3, failed: 0 });
  for (const report of [
    { ...good, observations: [] },
    { ...good, observations: [{ ...good.observations[0], responseSha256: stored }] },
    { ...good, archiveRecalculation: [] },
    { ...good, candidateIdentity: { sha256: stored } },
    { ...good, workbook: { ...good.workbook, differences: [{ cell: 'A2' }] } },
  ]) assert.throws(() => verifyArchiveReplay(report, fixture, binary));
  const mismatch = { ...good, archiveRecalculation: [{
    ...good.archiveRecalculation[0], status: 'different', differences: ['/Result/chart/nongli'],
  }] };
  assert.deepEqual(verifyArchiveReplay(mismatch, fixture, binary), { collected: 3, failed: 1 });
});

test('archive backups compare stored data with StarQue across a real restart and both import routes', async () => {
  const { createHash } = await import('node:crypto');
  const { verifyBackupReplay } = await import('../reference-test-workflow/adapters/reference-archive-backups.mjs');
  const source = JSON.parse(fs.readFileSync(join(toolRoot, 'rust/xuanyu-service/test-data/archive-backup-source.json')));
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  const identity = { pid: 1, startTicks: '100', sha256: 'a'.repeat(64), executablePath: 'fixture.exe', port: 18901 };
  const after = { ...identity, pid: 2, startTicks: '200' };
  const paths = ['/api/v1/backups/import', '/api/v1/archives/import'];
  const rows = ['charts', 'cases'].flatMap(field => source[field].input[field].map(raw => {
    const chart = field === 'charts';
    return { id: raw.cid, recordType: chart ? 'chart' : 'case', name: raw[chart ? 'name' : 'event'],
      legacy: { format: source[field].input.format, raw }, settings: { pcInput: raw } };
  }));
  const payload = { format: 'xuanyu-archive', version: 2, records: rows };
  function observation(label, method, path, body, input) {
    const raw = Buffer.from(JSON.stringify(body));
    return { label, method, path, status: 200, responseSha256: hash(raw), rawResponseBase64: raw.toString('base64'),
      requestSha256: input === undefined ? null : hash(input) };
  }
  function exports(label, body = payload) {
    return observation(label, 'GET', '/api/v1/backups/export', body);
  }
  function imports(repeat) {
    return ['charts', 'cases'].map((field, i) => {
      const size = source[field].input[field].length;
      return observation(field, 'POST', paths[repeat ? 1 - i : i], { sourceFormat: source[field].input.format,
        imported: repeat ? 0 : size, skipped: repeat ? size : 0, conflicts: [], total: repeat || i ? rows.length : size },
      source[field].inputText);
    });
  }
  const report = { captureSha256: source.captureSha256, phases: [
    { identity, observations: [...imports(false), exports('stored')] },
    { identity: after, observations: [exports('reopened'), ...imports(true), exports('after-repeat')] },
  ] };
  const verify = value => verifyBackupReplay(value, source, identity);
  assert.deepEqual(verify(report), { collected: 7, differences: [] });
  for (const change of [
    value => { value.phases[1].identity = identity; }, value => { value.phases[1].observations.pop(); },
    value => { value.phases[1].observations[1].path = paths[0]; },
    value => { value.phases[0].observations[0].requestSha256 = hash('different input'); },
    value => { value.phases[1].observations[0].responseSha256 = hash('different output'); },
  ]) {
    const invalid = structuredClone(report); change(invalid);
    assert.throws(() => verify(invalid));
  }
  const changed = structuredClone(payload);
  delete changed.records.find(row => row.legacy.raw.future_v1_key).legacy.raw.future_v1_key;
  const mismatch = structuredClone(report);
  mismatch.phases[1].observations[0] = exports('reopened', changed);
  assert.deepEqual(verify(mismatch).differences, ['reopened']);
  const changedId = structuredClone(payload);
  changedId.records[0].id = 'replacement-after-restart';
  mismatch.phases[1].observations[0] = exports('reopened', changedId);
  assert.deepEqual(verify(mismatch).differences, ['reopened']);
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

test('input snapshots ignore scratch activity and detect changes in the declared scope', async (t) => {
  const { snapshotInputs } = await import('../reference-test-workflow/snapshot.mjs');
  const { root } = fixture(t);
  const application = join(root, 'scripts/tests/example.test.mjs');
  const scratch = join(root, '.scratch');
  mkdirSync(scratch);
  writeFileSync(application, '// Modified input\n');
  const options = { root, roots: ['scripts'] };
  const baseline = await snapshotInputs(options);
  assert.ok(baseline.sha256);

  let arriving = join(scratch, 'preview.log');
  const lstat = fs.lstatSync;
  const hook = t.mock.method(fs, 'lstatSync', (filename, ...params) => {
    if (filename === application) writeFileSync(arriving, 'created during snapshot\n');
    return lstat(filename, ...params);
  });
  syncBuiltinESMExports();
  try {
    assert.deepEqual(await snapshotInputs(options), baseline);
    arriving = join(root, 'Cargo.lock');
    const changed = await snapshotInputs(options);
    assert.equal(changed.sha256, null);
    assert.match(changed.problem, /Git 状态变化/);
  } finally {
    hook.mock.restore();
    syncBuiltinESMExports();
  }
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
