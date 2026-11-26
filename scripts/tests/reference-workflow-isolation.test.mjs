import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

test('PostgreSQL runs only with explicit opt-in, complete per-file addresses and verified ephemeral isolation', async () => {
  const { validatePostgresIsolation } = await import('../reference-test-workflow/adapters/postgres.mjs');
  const file = 'backend/cloud-node/test/example.integration.test.ts';
  const config = { version: 1, containerId: 'a'.repeat(64), createdAt: '2026-11-17T00:00:00Z',
    imageId: 'sha256:' + 'b'.repeat(64), fixtureToken: 'c'.repeat(32),
    files: { [file]: { HOROSA_TEST_PG_URL: 'postgresql://horosa_test@127.0.0.1:55435/horosa_test_example' } } };
  const inspected = { id: config.containerId, createdAt: config.createdAt, imageId: config.imageId, running: true,
    fixtureToken: config.fixtureToken, tmpfsData: true, persistentDataMount: false, ports: [{ host: '127.0.0.1', port: 55435 }] };
  const expectedEnvironment = { [file]: ['HOROSA_TEST_PG_URL'] };
  const verify = (input = {}) => validatePostgresIsolation({ optIn: true, config, inspected, files: [file], expectedEnvironment, ...input });
  assert.equal(verify().ok, true);
  for (const input of [
    { optIn: false }, { config: null }, { inspected: { ...inspected, id: 'd'.repeat(64) } },
    { inspected: { ...inspected, tmpfsData: false } }, { inspected: { ...inspected, persistentDataMount: true } },
    { config: { ...config, files: {} } },
    { config: { ...config, files: { [file]: { HOROSA_TEST_PG_URL: 'postgresql://horosa_test@127.0.0.1:55435/customer_data' } } } },
    { config: { ...config, files: { [file]: { HOROSA_TEST_PG_URL: 'postgresql://horosa_test:secret@127.0.0.1:55435/horosa_test_example' } } } },
    { inspected: { ...inspected, ports: [{ host: '0.0.0.0', port: 55435 }] } },
  ]) assert.equal(verify(input).ok, false, JSON.stringify(input));
});

test('PostgreSQL orchestration never connects without proof and dispatches every verified file separately', async () => {
  const { executePostgresPlan } = await import('../reference-test-workflow/adapters/postgres.mjs');
  const file = 'backend/cloud-node/test/example.integration.test.ts';
  const config = { version: 1, containerId: 'a'.repeat(64), createdAt: '2026-11-17T00:00:00Z', imageId: 'sha256:' + 'b'.repeat(64),
    fixtureToken: 'c'.repeat(32), files: { [file]: { HOROSA_TEST_PG_URL: 'postgresql://horosa_test@127.0.0.1:55435/horosa_test_example' } } };
  const inspected = { id: config.containerId, createdAt: config.createdAt, imageId: config.imageId, running: true,
    fixtureToken: config.fixtureToken, tmpfsData: true, persistentDataMount: false, ports: [{ host: '127.0.0.1', port: 55435 }] };
  const calls = [];
  const services = {
    inspect: async () => { calls.push('inspect'); return inspected; },
    probe: async () => { calls.push('probe'); return { ok: true, clusterId: '42' }; },
    executeFile: async (path, env) => { calls.push(['run', path, env.HOROSA_RUN_PG_TESTS]); return { status: 'passed',
      counts: { collected: 1, passed: 1, failed: 0, skipped: 0, todo: 0, cancelled: 0 }, cases: [{ name: 'ok', status: 'passed' }],
      process: { finished: true, exitCode: 0, signal: null, timedOut: false } }; },
  };
  const args = { files: [file], config, expectedEnvironment: { [file]: ['HOROSA_TEST_PG_URL'] }, services };
  assert.equal((await executePostgresPlan({ ...args, optIn: false })).status, 'blocked');
  assert.deepEqual(calls, []);
  const valid = await executePostgresPlan({ ...args, optIn: true });
  assert.equal(valid.status, 'passed', JSON.stringify(valid));
  assert.deepEqual(calls.filter(item => Array.isArray(item)), [['run', file, '1']]);
  assert.ok(calls.filter(item => item === 'inspect').length >= 2);
  assert.ok(calls.filter(item => item === 'probe').length >= 2);
  assert.equal(valid.counts.passed, 1);
  calls.length = 0;
  const rejected = await executePostgresPlan({ ...args, optIn: true, config: { ...config, files: {} } });
  assert.equal(rejected.status, 'blocked');
  assert.equal(calls.some(item => item === 'probe' || Array.isArray(item)), false);
});

test('fixed synthetic PostgreSQL endpoints require their reviewed source bytes and a matching isolated container port', async () => {
  const { validatePostgresIsolation } = await import('../reference-test-workflow/adapters/postgres.mjs');
  const file = 'backend/cloud-node/test/ai-trial-pg.integration.test.ts';
  const sha256 = createHash('sha256').update(readFileSync(join(root, file))).digest('hex');
  const config = { version: 1, containerId: 'a'.repeat(64), createdAt: '2026-11-17T00:00:00Z', imageId: 'sha256:' + 'b'.repeat(64),
    fixtureToken: 'c'.repeat(32), files: { [file]: { HOROSA_TEST_TRIAL_DB: '1' } } };
  const inspected = { id: config.containerId, createdAt: config.createdAt, imageId: config.imageId, running: true,
    fixtureToken: config.fixtureToken, tmpfsData: true, persistentDataMount: false, ports: [{ host: '127.0.0.1', port: 15433 }] };
  const args = { optIn: true, config, inspected, files: [file], expectedEnvironment: { [file]: { fixed: true, sourceSha256: sha256 } } };
  assert.equal(validatePostgresIsolation(args).ok, true);
  assert.equal(validatePostgresIsolation({ ...args, expectedEnvironment: { [file]: { fixed: true, sourceSha256: 'f'.repeat(64) } } }).ok, false);
  assert.equal(validatePostgresIsolation({ ...args, inspected: { ...inspected, ports: [{ host: '127.0.0.1', port: 15432 }] } }).ok, false);
  assert.equal(validatePostgresIsolation({ ...args, config: { ...config, files: { [file]: {} } } }).ok, false);
});

test('candidate identity requires the same loopback port, PID, process start, executable and file hash', async () => {
  const { compareCandidateIdentity } = await import('../reference-test-workflow/adapters/identity.mjs');
  const expected = { pid: 1234, port: 21999, startTicks: '638999000000000000', executablePath: 'C:/app/service.exe', sha256: 'a'.repeat(64) };
  const observed = { ...expected, listeners: [{ address: '127.0.0.1', pid: expected.pid, port: expected.port }] };
  const check = value => compareCandidateIdentity({ expected, observed: value, origin: 'http://127.0.0.1:21999' });
  assert.equal(check(observed).ok, true);
  for (const value of [{ ...observed, pid: 1235 }, { ...observed, startTicks: '638999000000000001' },
    { ...observed, executablePath: 'C:/app/other.exe' }, { ...observed, sha256: 'b'.repeat(64) },
    { ...observed, listeners: [{ address: '127.0.0.1', pid: 1235, port: 21999 }] },
  ]) assert.equal(check(value).ok, false);
  assert.equal(compareCandidateIdentity({ expected, observed, origin: 'http://127.0.0.1:22000' }).ok, false);
});

test('live Windows listener identity can be verified and a different executable hash is rejected',
  { skip: process.platform !== 'win32', timeout: 60000 }, async (t) => {
    const { inspectCandidateIdentity } = await import('../reference-test-workflow/adapters/identity.mjs');
    const directory = mkdtempSync(join(tmpdir(), 'horosa-reference-identity-'));
    t.after(() => rmSync(directory, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
    const server = createServer((_request, response) => response.end('{}'));
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    t.after(() => new Promise((resolvePromise, reject) => server.close(error => error ? reject(error) : resolvePromise())));
    const port = server.address().port;
    const tick = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `(Get-Process -Id ${process.pid}).StartTime.ToUniversalTime().Ticks.ToString()`], { encoding: 'utf8', windowsHide: true });
    assert.equal(tick.status, 0, tick.stderr);
    const expected = { pid: process.pid, port, startTicks: tick.stdout.trim(), executablePath: process.execPath,
      sha256: createHash('sha256').update(readFileSync(process.execPath)).digest('hex') };
    const origin = `http://127.0.0.1:${port}`;
    const first = join(directory, 'first'), second = join(directory, 'second'); mkdirSync(first); mkdirSync(second);
    const verified = await inspectCandidateIdentity({ root, origin, expected, outputDir: first, timeoutMs: 20000 });
    assert.equal(verified.ok, true, JSON.stringify(verified));
    const bad = await inspectCandidateIdentity({ root, origin, expected: { ...expected, sha256: 'f'.repeat(64) }, outputDir: second, timeoutMs: 20000 });
    assert.equal(bad.ok, false);
  });

test('a complete mapped replay passes only after live candidate identity is checked before and after',
  { skip: process.platform !== 'win32', timeout: 60000 }, async (t) => {
    const { runWorkflow } = await import('../reference-test-workflow/run.mjs');
    const directory = mkdtempSync(join(tmpdir(), 'horosa-reference-verified-replay-'));
    t.after(() => rmSync(directory, { recursive: true, force: true, maxRetries: 20, retryDelay: 100 }));
    mkdirSync(join(directory, 'src')); writeFileSync(join(directory, 'src/fixture.txt'), 'fixture');
    for (const args of [['init', '--quiet'], ['add', 'src/fixture.txt'],
      ['-c', 'user.name=Workflow Fixture', '-c', 'user.email=workflow@example.invalid', 'commit', '--quiet', '-m', 'fixture']]) {
      const result = spawnSync('git', args, { cwd: directory, encoding: 'utf8', windowsHide: true });
      assert.equal(result.status, 0, result.stderr);
    }
    let requests = 0;
    const server = createServer(async (request, response) => {
      for await (const _chunk of request) { /* Consume the complete test request. */ }
      requests++; response.writeHead(200, { 'content-type': 'application/json' }); response.end('{"Result":"ok"}');
    });
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    t.after(() => new Promise((resolvePromise, reject) => server.close(error => error ? reject(error) : resolvePromise())));
    const port = server.address().port, origin = `http://127.0.0.1:${port}`;
    const tick = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      `(Get-Process -Id ${process.pid}).StartTime.ToUniversalTime().Ticks.ToString()`], { encoding: 'utf8', windowsHide: true });
    assert.equal(tick.status, 0, tick.stderr);
    const identity = { pid: process.pid, port, startTicks: tick.stdout.trim(), executablePath: process.execPath,
      sha256: createHash('sha256').update(readFileSync(process.execPath)).digest('hex') };
    const sha256 = value => createHash('sha256').update(value).digest('hex');
    const raw = Buffer.from('fixture'), request = { method: 'POST', endpoint: '/jdn/date', body: {}, bodyText: '{}' };
    const snapshot = { head: 'a'.repeat(40), trackedChangesUnderReference: [], sourceHashes: {}, artifactHashes: {}, workspaceEvidenceHashes: {} };
    const events = [
      { event: 'manifest', format: 'horosa-reference-final-jsonl-v1', sourceBuildVerified: false, processArtifactIdentityVerified: false,
        referenceSnapshotBefore: snapshot, planned: { total: 1, jdn: 1, pcAnalysis: 0, astrology: 0 }, cases: [{ suite: 'jdn', id: 'D1', request }] },
      { event: 'request-start', suite: 'jdn', id: 'D1', request },
      { event: 'response', suite: 'jdn', id: 'D1', httpStatus: 200, rawBodyBase64: raw.toString('base64'), rawBodySha256: sha256(raw) },
      { event: 'decoded', suite: 'jdn', id: 'D1', decodeError: null, decodedText: '{"Result":"ok"}' },
      { event: 'completion', planned: 1, started: 1, responded: 1, decoded: 1, errors: 0, complete: true,
        referenceSnapshotAfter: snapshot, referenceSnapshotUnchanged: true, snapshotError: null },
    ];
    const bytes = Buffer.from(events.map(event => JSON.stringify(event)).join('\n') + '\n'), path = join(directory, 'record.jsonl');
    writeFileSync(path, bytes);
    const manifest = { version: 1, discoveryRoots: ['src'], suites: [
      { id: 'reference-final', owner: 'reference', layer: 'final-http', adapter: 'reference-final', kind: 'test', profiles: ['full'], timeoutMs: 30000, include: [] },
    ] };
    const reference = { path, fileSha256: sha256(bytes), contentSha256: sha256(bytes), origin, identity,
      mappings: [{ suite: 'jdn', id: 'D1', sourceKind: 'java-direct', method: 'POST', endpoint: '/jdn/date', candidateEndpoint: '/api/v1/jdn/date' }] };
    const output = join(directory, 'output'), rejectedOutput = join(directory, 'rejected'); mkdirSync(output); mkdirSync(rejectedOutput);
    const verified = await runWorkflow({ root: directory, toolRoot: root, manifest, profile: 'full', selected: 'reference-final', outputDir: output, reference });
    assert.equal(verified.status, 'passed', JSON.stringify(verified.gates));
    assert.equal(verified.scope, 'scoped');
    assert.equal(verified.gates[0].comparisonStatus, 'passed');
    assert.equal(verified.gates[0].identityBefore.ok, true);
    assert.equal(verified.gates[0].identityAfter.ok, true);
    assert.deepEqual(verified.gates[0].coverage.map(item => `${item.suite}/${item.id}`), ['jdn/D1']);
    assert.equal(requests, 1);
    const rejected = await runWorkflow({ root: directory, toolRoot: root, manifest, profile: 'full', selected: 'reference-final', outputDir: rejectedOutput,
      reference: { ...reference, identity: { ...identity, sha256: 'f'.repeat(64) } } });
    assert.notEqual(rejected.status, 'passed');
    assert.equal(requests, 1);

    // A second recording uses a distinct listener and an independently checked
    // identity. Both complete comparisons are required for the full profile.
    let secondRequests = 0;
    const secondServer = createServer(async (request, response) => {
      for await (const _chunk of request) { /* Consume the request. */ }
      secondRequests++; response.writeHead(200, { 'content-type': 'application/json' }); response.end('{"Result":"ok"}');
    });
    secondServer.listen(0, '127.0.0.1'); await once(secondServer, 'listening');
    t.after(() => new Promise((resolvePromise, reject) => secondServer.close(error => error ? reject(error) : resolvePromise())));
    const secondPort = secondServer.address().port, secondOrigin = `http://127.0.0.1:${secondPort}`;
    const secondEvents = events.map((event, index) => index === 0
      ? { ...event, cases: [{ ...event.cases[0], id: 'D2' }] }
      : [1, 2, 3].includes(index) ? { ...event, id: 'D2' } : event);
    const secondBytes = Buffer.from(secondEvents.map(event => JSON.stringify(event)).join('\n') + '\n');
    const secondPath = join(directory, 'record-2.jsonl'); writeFileSync(secondPath, secondBytes);
    const secondReference = { ...reference, path: secondPath, fileSha256: sha256(secondBytes), contentSha256: sha256(secondBytes),
      origin: secondOrigin, identity: { ...identity, port: secondPort }, mappings: [{ ...reference.mappings[0], id: 'D2' }] };
    manifest.suites[0].requiredCoverage = ['D1', 'D2'].map(id => ({ sourceKind: 'java-direct', suite: 'jdn', id }));
    const bothOutput = join(directory, 'both'); mkdirSync(bothOutput);
    const both = await runWorkflow({ root: directory, toolRoot: root, manifest, profile: 'full', outputDir: bothOutput,
      reference: [reference, secondReference] });
    assert.equal(both.status, 'passed', JSON.stringify(both.gates));
    const gate = both.gates[0];
    assert.deepEqual(gate.counts, { collected: 2, passed: 2, failed: 0, skipped: 0, todo: 0, cancelled: 0 });
    assert.deepEqual(gate.coverage.map(({ suite, id, sourceKind, status }) => ({ suite, id, sourceKind, status })),
      ['D1', 'D2'].map(id => ({ suite: 'jdn', id, sourceKind: 'java-direct', status: 'passed' })));
    assert.equal(gate.recordings.length, 2);
    assert.ok(gate.recordings.every(item => item.identityBefore.ok && item.identityAfter.ok));
    assert.deepEqual(gate.recordings.map(item => item.identityBefore.observed.port), [port, secondPort]);
    assert.equal(requests, 2); assert.equal(secondRequests, 1);
  });
