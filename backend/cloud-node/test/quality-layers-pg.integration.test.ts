import Fastify from 'fastify';
import pg from 'pg';
import { createHash, randomUUID } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import { registerQualityRoutes } from '../src/quality/routes.js';

const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const registry = {
  catalog: { revision: 'fixture-r1', techniques: [
    { id: 'natal/chart', label: 'Chart', group: 'Natal', parentId: null, source: 'menu' },
    { id: 'natal/aspect', label: 'Aspect', group: 'Natal', parentId: 'natal/chart', source: 'menu' },
    { id: 'india/assessment', label: 'India', group: 'Natal', parentId: null, source: 'menu' },
  ], sources: [
    { id: 'source-a', sourcePath: 'web/tests/a.test.ts', sha256: hash('a'), sourceKind: 'web-test', techniqueIds: ['natal/chart'], executable: true, blockers: [], mappingBasis: 'fixture' },
    { id: 'source-b', sourcePath: 'rust/tests/b.rs', sha256: hash('b'), sourceKind: 'rust-test', techniqueIds: ['natal/aspect'], executable: true, blockers: [], mappingBasis: 'fixture' },
  ], sourceCounts: { 'web-test': 1, 'rust-test': 1 }, note: 'fixture' },
  cases: [
    { id: 'web-a', label: 'Web A', testLayer: 'WEB', runner: 'vitest', techniqueIds: ['natal/chart'], sourcePaths: ['web/tests/a.test.ts'], sourcePath: 'web/tests/a.test.ts', sourceSha256: hash('a'), blockers: [], mappingBasis: 'fixture' },
    { id: 'rust-b', label: 'Rust B', testLayer: 'RUST', runner: 'cargo', techniqueIds: ['natal/aspect'], sourcePaths: ['rust/tests/b.rs'], sourcePath: 'rust/tests/b.rs', sourceSha256: hash('b'), target: { package: 'chart', targetKind: 'integration', target: 'b' }, blockers: [], mappingBasis: 'fixture' },
    { id: 'india-new', label: 'India', testLayer: 'ALGORITHM', runner: 'india-v1', techniqueIds: ['india/assessment'], sourcePaths: ['audit/india.js'], blockers: [], mappingBasis: 'fixture', input: { date: '2000-01-01' }, reference: { transport: 'java', path: '/india/chart', body: { x: 1 }, selector: ['Result'], successCode: { path: ['ResultCode'], equals: 0 } }, candidate: { path: '/calculate', body: { x: 2 }, selector: ['result'] } },
  ],
  suites: [{ id: 'workspace-all', name: 'Workspace all', module: 'all', revision: 'fixture-r1', environmentId: 'local-workspace', testLayer: 'MIXED', techniqueIds: ['natal/chart', 'natal/aspect'], caseIds: ['web-a', 'rust-b'], description: 'fixture', supportedStrategies: ['all'], blockers: [] }, { id: 'india-new-suite', name: 'India', module: 'india', revision: 'fixture-r1', environmentId: 'local-india', testLayer: 'ALGORITHM', techniqueIds: [], caseIds: ['india-new'], description: 'fixture', supportedStrategies: ['all'], blockers: [] }],
};

const suite = process.env.HOROSA_TEST_PG_URL ? describe : describe.skip;
suite('registered quality layers and environment isolation', () => {
  const actor = `layers-${randomUUID()}`, token = randomUUID(), india = `india-${randomUUID()}`, workspace = `workspace-${randomUUID()}`;
  const headers = { authorization: `Bearer ${token}` };
  const pool = new pg.Pool({ connectionString: process.env.HOROSA_TEST_PG_URL, user: process.env.HOROSA_TEST_PG_USER, password: process.env.HOROSA_TEST_PG_PASSWORD });
  const app = Fastify(); let dir = '';
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'horosa-quality-layers-'));
    await registerQualityRoutes(app, { driver: createNodePgDriver(pool), authorizeConsole: async () => ({ userId: actor }), workerCredentialHash: hash(token), evidenceDirectory: dir, artifactDirectory: dir, registry } as Parameters<typeof registerQualityRoutes>[1]);
    await app.ready();
  });
  afterAll(async () => {
    await app.close();
    await pool.query('DELETE FROM quality.stop_confirmations WHERE actor_id=$1', [actor]);
    await pool.query('DELETE FROM quality.command_events WHERE actor_id=$1', [actor]);
    await pool.query('DELETE FROM quality.commands WHERE actor_id=$1', [actor]);
    await pool.query('DELETE FROM quality.case_results WHERE run_id IN (SELECT id FROM quality.runs WHERE actor_id=$1)', [actor]);
    await pool.query('DELETE FROM quality.artifacts WHERE run_id IN (SELECT id FROM quality.runs WHERE actor_id=$1)', [actor]);
    await pool.query('DELETE FROM quality.attempts WHERE run_id IN (SELECT id FROM quality.runs WHERE actor_id=$1)', [actor]);
    await pool.query('UPDATE quality.runs SET retry_of=NULL WHERE actor_id=$1', [actor]);
    await pool.query('DELETE FROM quality.runs WHERE actor_id=$1', [actor]);
    await pool.query('DELETE FROM quality.workers WHERE id IN ($1,$2,$3)', [india, workspace, `${workspace}-new`]);
    await pool.end();
    await rm(dir, { recursive: true, force: true });
  });
  it('exposes registered sources and zero execution counts without claiming coverage', async () => {
    const catalog = await app.inject({ method: 'GET', url: '/api/v1/admin/quality/catalog' });
    expect(catalog.statusCode).toBe(200);
    expect(catalog.json()).toMatchObject({ revision: 'fixture-r1', caseCount: 3, suiteCount: 2 });
    expect(catalog.json().techniques).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'natal/chart', registered: 1, executed: 0, matched: 0 })]));
    const deferred = await app.inject({ method: 'GET', url: '/api/v1/admin/quality/catalog?matched=deferred' });
    expect(deferred.statusCode).toBe(200);
    expect(deferred.json().techniques).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'natal/chart', registered: 1, executed: 0, matched: null })]));
    const targeted = await app.inject({ method: 'GET', url: '/api/v1/admin/quality/catalog?matchedTechnique=natal%2Fchart' });
    expect(targeted.json().techniques).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: 'natal/chart', matched: 0 }),
      expect.objectContaining({ id: 'natal/aspect', matched: null }),
    ]));
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/quality/catalog?matched=unknown' })).statusCode).toBe(400);
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/quality/catalog?matchedTechnique=unknown' })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/quality/catalog?matched=deferred&matchedTechnique=natal%2Fchart' })).statusCode).toBe(400);
    const history = (await app.inject({ method: 'GET', url: '/api/v1/admin/quality/history' })).json();
    const summary = (await app.inject({ method: 'GET', url: '/api/v1/admin/quality/summary' })).json();
    expect(history).toEqual({ history: summary.history, coverage: summary.coverage });
    const sources = (await app.inject({ method: 'GET', url: '/api/v1/admin/quality/sources?techniqueId=natal%2Fchart&limit=1' })).json();
    expect(sources.items.map((x: { id: string }) => x.id)).toEqual(['source-a']);
    const cases = (await app.inject({ method: 'GET', url: '/api/v1/admin/quality/suites/workspace-all/cases?limit=1' })).json();
    expect(cases.items.map((x: { id: string }) => x.id)).toEqual(['web-a']);
    expect(cases.nextCursor).toBeTruthy();
    const page = (await app.inject({ method: 'GET', url: `/api/v1/admin/quality/suites/workspace-all/cases?limit=1&cursor=${encodeURIComponent(cases.nextCursor)}` })).json();
    expect(page.items.map((x: { id: string }) => x.id)).toEqual(['rust-b']);
    const emptyAssessment = await app.inject({ method: 'GET', url: '/api/v1/admin/quality/assessment?techniqueId=natal%2Fchart' });
    expect(emptyAssessment.statusCode).toBe(200);
    expect(emptyAssessment.json()).toMatchObject({ algorithm: { gate: 'NOT_REGISTERED' }, candidates: { web: { registered: 1 } }, comprehensive: { status: 'NOT_ASSESSED' } });
    const unrunAssessment = (await app.inject({ method: 'GET', url: '/api/v1/admin/quality/assessment?techniqueId=india%2Fassessment' })).json();
    expect(unrunAssessment.algorithm).toMatchObject({ gate: 'INCOMPLETE', planned: 1, completed: 0 });
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/quality/assessment?techniqueId=unknown' })).statusCode).toBe(404);
  });
  it('binds creation to an unchanged preflight and freezes the complete registered suite', async () => {
    const heartbeat = { workerId: workspace, environmentId: 'local-workspace', ready: true, referenceVersion: 'workspace-r1', candidateVersion: 'workspace-c1', capabilities: ['workspace-v1'], blockers: [] };
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: heartbeat })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { workerId: india, environmentId: 'local-india', ready: true, referenceVersion: 'ref', candidateVersion: 'candidate', capabilities: ['india-v1'], blockers: [] } })).statusCode).toBe(200);
    const draft = { suiteId: 'workspace-all', environmentId: 'local-workspace', catalogRevision: 'fixture-r1' };
    const stale = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs/preflight', payload: draft })).json();
    expect(stale.ready).toBe(false);
    heartbeat.capabilities.push('catalog-fixture-r1');
    await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: heartbeat });
    const preview = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs/preflight', payload: draft })).json();
    expect(preview.ready).toBe(true);
    expect(preview.caseCount).toBe(2);
    expect(preview.preflightHash).toMatch(/^[a-f0-9]{64}$/);
    expect(preview.manifest.caseSpecs.map((c: { id: string }) => c.id)).toEqual(['web-a', 'rust-b']);
    expect((await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': randomUUID() }, payload: draft })).statusCode).toBe(409);
    await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { ...heartbeat, candidateVersion: 'workspace-c2' } });
    expect((await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': randomUUID() }, payload: { ...draft, preflightHash: preview.preflightHash } })).statusCode).toBe(409);
    await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: heartbeat });
    const createKey = randomUUID(), createdBody = { ...draft, preflightHash: preview.preflightHash };
    const created = await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': createKey }, payload: createdBody });
    expect(created.statusCode).toBe(201);
    expect(created.json()).toMatchObject({ environmentId: 'local-workspace', testLayer: 'MIXED', catalogRevision: 'fixture-r1' });
    registry.catalog.revision = 'fixture-r2';
    const replay = await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': createKey }, payload: createdBody });
    expect(replay.statusCode).toBe(201);
    expect(replay.json().id).toBe(created.json().id);
    const conflict = await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': createKey }, payload: { ...createdBody, caseIds: ['web-a'] } });
    expect(conflict.statusCode).toBe(409); expect(conflict.json().code).toBe('IDEMPOTENCY_CONFLICT');
    registry.catalog.revision = 'fixture-r1';
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId: india, environmentId: 'local-india' } })).json()).toEqual({ run: null });
    const claim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId: workspace, environmentId: 'local-workspace' } })).json();
    expect(claim.run.id).toBe(created.json().id);
    expect(claim.run.manifest.caseSpecs).toHaveLength(2);
    const filtered = (await app.inject({ method: 'GET', url: '/api/v1/admin/quality/runs?suiteId=workspace-all&techniqueId=natal%2Fchart&testLayer=MIXED' })).json();
    expect(filtered.items.map((x: { id: string }) => x.id)).toContain(created.json().id);
    const web = (await app.inject({ method: 'GET', url: '/api/v1/admin/quality/runs?testLayer=WEB' })).json();
    expect(web.items.map((x: { id: string }) => x.id)).toContain(created.json().id);
    expect((await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs/preflight', payload: { ...draft, command: 'arbitrary' } })).statusCode).toBe(400);
    await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${claim.run.id}/finalize`, headers, payload: { workerId: workspace, attempt: claim.attempt, fence: claim.fence } });
  });
  it('lets a replacement worker claim a queued run only with the same versions and catalog', async () => {
    const replacement = `${workspace}-new`, draft = { suiteId: 'workspace-all', environmentId: 'local-workspace', caseIds: ['web-a'], catalogRevision: 'fixture-r1' };
    const preview = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs/preflight', payload: draft })).json();
    const created = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': randomUUID() }, payload: { ...draft, preflightHash: preview.preflightHash } })).json();
    const pending = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': randomUUID() }, payload: { ...draft, preflightHash: preview.preflightHash } })).json();
    await pool.query("UPDATE quality.workers SET last_seen_at=now()-interval '1 hour' WHERE id=$1", [workspace]);
    const heartbeat = { workerId: replacement, environmentId: 'local-workspace', ready: true, referenceVersion: 'workspace-r1', candidateVersion: 'workspace-c1', capabilities: ['workspace-v1'], blockers: [] };
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: heartbeat })).statusCode).toBe(200);
    const claim = () => app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId: replacement, environmentId: 'local-workspace' } });
    expect((await claim()).json()).toEqual({ run: null });
    await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { ...heartbeat, candidateVersion: 'changed', capabilities: ['workspace-v1', 'catalog-fixture-r1'] } });
    expect((await claim()).json()).toEqual({ run: null });
    await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { ...heartbeat, capabilities: ['workspace-v1', 'catalog-fixture-r1'] } });
    const acquired = (await claim()).json();
    expect(acquired.run.id).toBe(created.id);
    expect(acquired.run.manifest.workerId).toBe(workspace);
    expect((await claim()).json()).toEqual({ run: null });
    await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${created.id}/finalize`, headers, payload: { workerId: replacement, attempt: acquired.attempt, fence: acquired.fence } });
    expect((await app.inject({ method: 'POST', url: `/api/v1/admin/quality/runs/${pending.id}/cancel`, headers: { 'idempotency-key': randomUUID() }, payload: {} })).statusCode).toBe(200);
    await pool.query('DELETE FROM quality.workers WHERE id=$1', [replacement]);
  });
  it('verifies Web assertion reports and downgrades a pass if its raw artifact disappears', async () => {
    const digestJson = (value: unknown) => hash(JSON.stringify(value));
    const entries = [{ name: 'runner.js', sha256: hash('runner') }];
    const execution = { schema: 'quality-workspace-fingerprints-v1', adapter: 'workspace-v1', workspaceCommit: 'a'.repeat(40), workspaceDirty: true, sourceSnapshot: { sha256: hash('tree'), fileCount: 10 }, adapterBuild: { components: entries, sha256: digestJson(entries) }, versions: { node: 'v22.20.0', vitest: '3.2.7', rustc: 'rustc 1.90.0', cargo: 'cargo 1.90.0' } };
    const version = `sha256:${digestJson(execution)}`;
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { workerId: workspace, environmentId: 'local-workspace', ready: true, referenceVersion: version, candidateVersion: version, capabilities: ['workspace-v1', 'catalog-fixture-r1'], blockers: [] } })).statusCode).toBe(200);
    const draft = { suiteId: 'workspace-all', environmentId: 'local-workspace', caseIds: ['web-a'], catalogRevision: 'fixture-r1' };
    const preview = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs/preflight', payload: draft })).json();
    const created = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': randomUUID() }, payload: { ...draft, preflightHash: preview.preflightHash } })).json();
    const claim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId: workspace, environmentId: 'local-workspace' } })).json();
    expect(claim.run.id).toBe(created.id);
    const report = JSON.stringify({ success: true, numTotalTests: 1, numPassedTests: 1, numFailedTests: 0, numPendingTests: 0, numTodoTests: 0, testResults: [{ name: 'C:/project/web/tests/a.test.ts', status: 'passed', assertionResults: [{ title: 'one', fullName: 'suite one', status: 'passed' }] }] });
    const retryReport = JSON.stringify({ tests: [{ name: 'one', state: 'pass', retries: 0 }] });
    const stage = { name: 'vitest', exitCode: 0, termination: 'completed', cleanupConfirmed: true, ownerPid: 123, jobKey: 'test-job', stdout: '', stderr: '', hashes: { stdout: hash(''), stderr: hash('') } };
    const proof = { schema: 'quality-workspace-v1', layer: 'WEB', caseId: 'web-a', source: { path: 'web/tests/a.test.ts', sha256: hash('a'), afterSha256: hash('a') }, target: null, requiresListening: false, requiresBrowser: false, counts: { planned: 1, passed: 1, failed: 0, skipped: 0, todo: 0 }, versions: { node: execution.versions.node, platform: 'win32-x64', vitest: execution.versions.vitest }, comparisonRule: 'vitest-assertions-complete-v1', stages: [stage], report, retryReport, ownerPids: [123], execution, hashes: { report: hash(report), retryReport: hash(retryReport), stages: digestJson([stage]), execution: digestJson(execution) } };
    const auth = { workerId: workspace, attempt: claim.attempt, fence: claim.fence };
    const upload = async (name: string, value: unknown) => { const data = JSON.stringify(value); const response = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${created.id}/artifact`, headers, payload: { ...auth, name, sha256: hash(data), contentBase64: Buffer.from(data).toString('base64') } }); expect(response.statusCode).toBe(201); return { id: response.json().id as string, data }; };
    const stored = await upload('web-a.json', proof);
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${created.id}/result`, headers, payload: { ...auth, caseId: 'web-a', label: 'Web A', status: 'MATCH', durationMs: 2, comparisonProfile: 'assertions-v1', artifactId: stored.id } })).statusCode).toBe(201);
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/quality/catalog' })).json().techniques.find((item: { id: string }) => item.id === 'natal/chart')).toMatchObject({ executed: 1, matched: 0 });
    const final = await upload('environment-final.json', { execution, hashes: { execution: digestJson(execution) } });
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${created.id}/finalize`, headers, payload: { ...auth, finalArtifactId: final.id } })).json().gate).toBe('PASS');
    const detail = (await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${created.id}/cases/web-a` })).json();
    expect(detail).toMatchObject({ evidenceAvailable: true, testLayer: 'WEB', assertionCounts: { planned: 1, passed: 1, failed: 0, skipped: 0, todo: 0 }, sourcePaths: ['web/tests/a.test.ts'] });
    const assessmentUrl = '/api/v1/admin/quality/assessment?techniqueId=natal%2Fchart';
    const webAssessment = () => app.inject({ method: 'GET', url: assessmentUrl });
    expect((await webAssessment()).json().workspaceRuns).toMatchObject({ web: { run: { id: created.id, state: 'COMPLETED', finalVerified: true }, planned: 1, completed: 1, cases: [{ id: 'web-a', sourcePath: 'web/tests/a.test.ts', status: 'MATCH', evidenceVerified: true }] }, rust: null });
    registry.catalog.revision = 'fixture-r2';
    expect((await webAssessment()).json().workspaceRuns.web.cases[0].evidenceVerified).toBe(false);
    registry.catalog.revision = 'fixture-r1';
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/quality/catalog' })).json().techniques.find((item: { id: string }) => item.id === 'natal/chart')).toMatchObject({ executed: 1, matched: 1 });
    const selectedCatalog = () => app.inject({ method: 'GET', url: '/api/v1/admin/quality/catalog?matchedTechnique=natal%2Fchart' });
    expect((await selectedCatalog()).json().techniques.find((item: { id: string }) => item.id === 'natal/chart')).toMatchObject({ executed: 1, matched: 1 });
    expect((await selectedCatalog()).json().techniques.find((item: { id: string }) => item.id === 'natal/aspect').matched).toBeNull();
    await writeFile(join(dir, `${hash(stored.data)}.json`), 'tampered');
    expect((await selectedCatalog()).json().techniques.find((item: { id: string }) => item.id === 'natal/chart')).toMatchObject({ executed: 1, matched: 0 });
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/quality/catalog?matched=deferred' })).json().techniques.find((item: { id: string }) => item.id === 'natal/chart')).toMatchObject({ executed: 1, matched: null });
    expect((await webAssessment()).json().workspaceRuns.web.cases[0].evidenceVerified).toBe(false);
    expect((await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${created.id}` })).json().gate).toBe('INCOMPLETE');
    expect((await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${created.id}/cases/web-a` })).json().evidenceAvailable).toBe(false);
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/quality/catalog' })).json().techniques.find((item: { id: string }) => item.id === 'natal/chart')).toMatchObject({ executed: 1, matched: 0 });
    const preview2 = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs/preflight', payload: draft })).json();
    const next = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': randomUUID() }, payload: { ...draft, preflightHash: preview2.preflightHash } })).json();
    expect((await webAssessment()).json().workspaceRuns.web).toMatchObject({ run: { id: next.id, state: 'QUEUED', finalVerified: false }, planned: 1, completed: 0, cases: [{ id: 'web-a', status: null, evidenceVerified: false }] });
    const claim2 = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId: workspace, environmentId: 'local-workspace' } })).json();
    const auth2 = { workerId: workspace, attempt: claim2.attempt, fence: claim2.fence };
    const failedReport = JSON.stringify({ success: false, numTotalTests: 1, numPassedTests: 0, numFailedTests: 1, numPendingTests: 0, numTodoTests: 0, testResults: [{ name: 'C:/project/web/tests/a.test.ts', status: 'failed', assertionResults: [{ title: 'one', fullName: 'suite one', status: 'failed' }] }] });
    const failedRetry = JSON.stringify({ tests: [{ name: 'one', state: 'fail', retries: 0 }] }), failedStage = { ...stage, exitCode: 1 };
    const failedProof = { ...proof, counts: { planned: 1, passed: 0, failed: 1, skipped: 0, todo: 0 }, stages: [failedStage], report: failedReport, retryReport: failedRetry, hashes: { report: hash(failedReport), retryReport: hash(failedRetry), stages: digestJson([failedStage]), execution: digestJson(execution) } };
    const failedData = JSON.stringify(failedProof);
    const failedArtifact = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${next.id}/artifact`, headers, payload: { ...auth2, name: 'web-a.json', sha256: hash(failedData), contentBase64: Buffer.from(failedData).toString('base64') } });
    expect(failedArtifact.statusCode).toBe(201);
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${next.id}/result`, headers, payload: { ...auth2, caseId: 'web-a', label: 'Web A', status: 'MISMATCH', durationMs: 2, comparisonProfile: 'assertions-v1', artifactId: failedArtifact.json().id } })).statusCode).toBe(201);
    const finalData = JSON.stringify({ execution, hashes: { execution: digestJson(execution) } });
    const final2 = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${next.id}/artifact`, headers, payload: { ...auth2, name: 'environment-final.json', sha256: hash(finalData), contentBase64: Buffer.from(finalData).toString('base64') } });
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${next.id}/finalize`, headers, payload: { ...auth2, finalArtifactId: final2.json().id } })).json().gate).toBe('FAIL');
    expect((await webAssessment()).json().workspaceRuns.web.cases[0]).toMatchObject({ status: 'MISMATCH', evidenceVerified: true });
    await writeFile(join(dir, `${hash(failedData)}.json`), 'tampered');
    expect((await webAssessment()).json().workspaceRuns.web.cases[0].evidenceVerified).toBe(false);
    expect((await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${next.id}` })).json().gate).toBe('INCOMPLETE');
  });
  it('quarantines only the environment whose lease expired', async () => {
    const draft = { suiteId: 'workspace-all', environmentId: 'local-workspace', caseIds: ['web-a'], catalogRevision: 'fixture-r1' };
    const preview = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs/preflight', payload: draft })).json();
    const created = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': randomUUID() }, payload: { ...draft, preflightHash: preview.preflightHash } })).json();
    const pending = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': randomUUID() }, payload: { ...draft, preflightHash: preview.preflightHash } })).json();
    const claim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId: workspace, environmentId: 'local-workspace' } })).json();
    expect(claim.run.id).toBe(created.id);
    await pool.query("UPDATE quality.attempts SET lease_until=now()-interval '1 second' WHERE run_id=$1", [created.id]);
    const environments = (await app.inject({ method: 'GET', url: '/api/v1/admin/quality/environments' })).json();
    expect(environments.find((item: { id: string }) => item.id === 'local-workspace')).toMatchObject({ configured: false, blockers: expect.arrayContaining([expect.stringContaining('确认')]) });
    expect(environments.find((item: { id: string }) => item.id === 'local-india').configured).toBe(true);
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId: workspace, environmentId: 'local-workspace' } })).json()).toEqual({ run: null });
    expect((await app.inject({ method: 'POST', url: `/api/v1/admin/quality/runs/${pending.id}/cancel`, headers: { 'idempotency-key': randomUUID() }, payload: {} })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { workerId: india, environmentId: 'local-india', ready: true, referenceVersion: 'ref', candidateVersion: 'candidate', capabilities: ['india-v1'], blockers: [] } })).statusCode).toBe(200);
    await pool.query("UPDATE quality.workers SET last_seen_at=now()-interval '1 hour' WHERE id=$1", [india]);
    const switchEnvironment = await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { workerId: workspace, environmentId: 'local-india', ready: false, referenceVersion: 'ref', candidateVersion: 'candidate', capabilities: ['india-v1'], blockers: [] } });
    expect(switchEnvironment.statusCode).toBe(409);
    expect((await pool.query('SELECT environment_id FROM quality.workers WHERE id=$1', [workspace])).rows[0].environment_id).toBe('local-workspace');
  });
  it('accepts a frozen India case through the new algorithm adapter', async () => {
    const digestJson = (value: unknown) => hash(JSON.stringify(value));
    const components = (name: string) => { const items = [{ name, sha256: hash(name) }]; return { components: items, sha256: digestJson(items) }; };
    const execution = { schema: 'quality-fingerprints-v1', reference: { builds: components('reference.jar'), sourceTree: { sha256: hash('reference source'), fileCount: 3 }, ephemeris: components('ephemeris.se1') }, candidate: { builds: components('candidate.exe'), sourceTree: { sha256: hash('candidate source'), fileCount: 5 }, sourceLock: components('Cargo.lock'), workspaceCommit: 'a'.repeat(40), workspaceDirty: true, sourceScope: 'snapshot' }, runtime: { node: 'v22.20.0', platform: 'win32', arch: 'x64', adapter: 'algorithms-v1', adapterBuild: components('runner.js'), protocolBuild: components('constants.js'), processes: ['candidate', 'reference-java', 'reference-python'].map((role, i) => ({ role, pid: 1234 + i, port: 8000 + i, startedAt: '2026-11-12T04:10:42.000Z', executable: `${role}.exe`, executablePathSha256: hash(role) })) }, processAssociation: 'operator-confirmed' };
    const referenceVersion = `sha256:${digestJson({ reference: execution.reference.builds, referenceSource: execution.reference.sourceTree, ephemeris: execution.reference.ephemeris, runtime: execution.runtime })}`;
    const candidateVersion = `sha256:${digestJson({ candidate: execution.candidate.builds, candidateSource: execution.candidate.sourceTree, sourceLock: execution.candidate.sourceLock, commit: execution.candidate.workspaceCommit, dirty: execution.candidate.workspaceDirty, runtime: execution.runtime })}`;
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { workerId: india, environmentId: 'local-india', ready: true, referenceVersion, candidateVersion, capabilities: ['india-v1', 'algorithm-v1', 'catalog-fixture-r1'], blockers: [] } })).statusCode).toBe(200);
    const draft = { suiteId: 'india-new-suite', environmentId: 'local-india', catalogRevision: 'fixture-r1' };
    const preview = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs/preflight', payload: draft })).json();
    const created = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': randomUUID() }, payload: { ...draft, preflightHash: preview.preflightHash } })).json();
    const claim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId: india, environmentId: 'local-india' } })).json();
    expect(claim.run.id).toBe(created.id);
    const input = { date: '2000-01-01' }, requests = { reference: { transport: 'java', path: '/india/chart', body: { x: 1 } }, candidate: { path: '/calculate', body: { x: 2 } } }, responses = { reference: { httpStatus: 200, rawText: '{"ResultCode":0,"Result":[1]}' }, candidate: { httpStatus: 200, rawText: '{"result":[1]}' } };
    const evidence = { evidenceSchema: 'algorithm-evidence-v1', caseId: 'india-new', input, requests, responses, execution, comparisonProfile: 'strict-v1', strictDiffs: [], diffs: [], appliedRules: [], hashes: { input: digestJson(input), requests: digestJson(requests), responses: digestJson(responses), reference: digestJson([1]), candidate: digestJson([1]), execution: digestJson(execution) } };
    const data = JSON.stringify(evidence), auth = { workerId: india, attempt: claim.attempt, fence: claim.fence };
    const escapedSecret = JSON.stringify({ rawText: '{"pass\\u0077ord":"synthetic"}' });
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${created.id}/artifact`, headers, payload: { ...auth, name: 'unsafe.json', sha256: hash(escapedSecret), contentBase64: Buffer.from(escapedSecret).toString('base64') } })).statusCode).toBe(400);
    const connectionSecret = JSON.stringify({ database_url: 'postgresql://example.invalid/synthetic' });
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${created.id}/artifact`, headers, payload: { ...auth, name: 'unsafe-url.json', sha256: hash(connectionSecret), contentBase64: Buffer.from(connectionSecret).toString('base64') } })).statusCode).toBe(400);
    const artifact = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${created.id}/artifact`, headers, payload: { ...auth, name: 'india-new.json', sha256: hash(data), contentBase64: Buffer.from(data).toString('base64') } });
    expect(artifact.statusCode).toBe(201);
    const result = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${created.id}/result`, headers, payload: { ...auth, caseId: 'india-new', label: 'India', status: 'MATCH', durationMs: 1, comparisonProfile: 'strict-v1', artifactId: artifact.json().id } });
    expect(result.statusCode).toBe(201);
    expect((await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${created.id}/cases/india-new` })).json()).toMatchObject({ evidenceAvailable: true, reference: [1], candidate: [1], testLayer: 'ALGORITHM' });
    const finalBytes = JSON.stringify({ execution, hashes: { execution: digestJson(execution) } });
    const finalArtifact = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${created.id}/artifact`, headers, payload: { ...auth, name: 'environment-final.json', sha256: hash(finalBytes), contentBase64: Buffer.from(finalBytes).toString('base64') } });
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${created.id}/finalize`, headers, payload: { ...auth, finalArtifactId: finalArtifact.json().id } })).json().gate).toBe('PASS');
    const assessmentUrl = '/api/v1/admin/quality/assessment?techniqueId=india%2Fassessment';
    expect((await app.inject({ method: 'GET', url: assessmentUrl })).json()).toMatchObject({ comprehensive: { status: 'NOT_ASSESSED' }, algorithm: { gate: 'PASS', planned: 1, run: { id: created.id, finalVerified: true }, cases: [{ id: 'india-new', status: 'MATCH', evidenceVerified: true }] } });
    registry.catalog.revision = 'fixture-r2';
    expect((await app.inject({ method: 'GET', url: assessmentUrl })).json().algorithm.gate).toBe('INCOMPLETE');
    registry.catalog.revision = 'fixture-r1';
    await writeFile(join(dir, `${hash(data)}.json`), 'tampered');
    expect((await app.inject({ method: 'GET', url: assessmentUrl })).json().algorithm).toMatchObject({ gate: 'INCOMPLETE', cases: [{ evidenceVerified: false }] });
    await writeFile(join(dir, `${hash(data)}.json`), data);
    const preview2 = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs/preflight', payload: draft })).json();
    const next = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': randomUUID() }, payload: { ...draft, preflightHash: preview2.preflightHash } })).json();
    expect((await app.inject({ method: 'GET', url: assessmentUrl })).json().algorithm).toMatchObject({ gate: 'INCOMPLETE', run: { id: next.id, state: 'QUEUED' } });
    const nextClaim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId: india, environmentId: 'local-india' } })).json();
    const failedResponses = { ...responses, candidate: { httpStatus: 200, rawText: '{malformed' } };
    const failed = JSON.stringify({ ...evidence, responses: failedResponses, hashes: { ...evidence.hashes, responses: digestJson(failedResponses) } });
    const nextAuth = { workerId: india, attempt: nextClaim.attempt, fence: nextClaim.fence };
    const errorArtifact = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${next.id}/artifact`, headers, payload: { ...nextAuth, name: 'india-new.json', sha256: hash(failed), contentBase64: Buffer.from(failed).toString('base64') } });
    expect(errorArtifact.statusCode).toBe(201);
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${next.id}/result`, headers, payload: { ...nextAuth, caseId: 'india-new', label: 'India', status: 'ERROR', durationMs: 1, comparisonProfile: 'strict-v1', artifactId: errorArtifact.json().id } })).statusCode).toBe(201);
    expect((await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${next.id}/cases/india-new` })).json()).toMatchObject({ status: 'ERROR', evidenceAvailable: true, reference: [1], candidate: null, resultAvailability: { reference: 'AVAILABLE', candidate: 'INVALID' }, artifacts: [expect.objectContaining({ available: true })] });
    await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${next.id}/finalize`, headers, payload: nextAuth });
    for (const [rawText, expected] of [['{"other":1}', 'MISSING'], ['{"result":null}', 'AVAILABLE']] as const) {
      const plan = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs/preflight', payload: draft })).json();
      const run = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': randomUUID() }, payload: { ...draft, preflightHash: plan.preflightHash } })).json();
      const lease = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId: india, environmentId: 'local-india' } })).json();
      const runAuth = { workerId: india, attempt: lease.attempt, fence: lease.fence }, rawResponses = { ...responses, candidate: { httpStatus: 200, rawText } };
      const bytes = JSON.stringify({ ...evidence, responses: rawResponses, hashes: { ...evidence.hashes, responses: digestJson(rawResponses) } });
      const stored = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${run.id}/artifact`, headers, payload: { ...runAuth, name: 'india-new.json', sha256: hash(bytes), contentBase64: Buffer.from(bytes).toString('base64') } });
      await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${run.id}/result`, headers, payload: { ...runAuth, caseId: 'india-new', label: 'India', status: 'ERROR', durationMs: 1, comparisonProfile: 'strict-v1', artifactId: stored.json().id } });
      expect((await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${run.id}/cases/india-new` })).json()).toMatchObject({ reference: [1], candidate: null, resultAvailability: { reference: 'AVAILABLE', candidate: expected } });
      await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${run.id}/finalize`, headers, payload: runAuth });
    }
    const oldExecution = { ...execution, runtime: { ...execution.runtime, adapter: 'india-v1' } };
    const oldReferenceVersion = `sha256:${digestJson({ reference: oldExecution.reference.builds, referenceSource: oldExecution.reference.sourceTree, ephemeris: oldExecution.reference.ephemeris, runtime: oldExecution.runtime })}`;
    const oldCandidateVersion = `sha256:${digestJson({ candidate: oldExecution.candidate.builds, candidateSource: oldExecution.candidate.sourceTree, sourceLock: oldExecution.candidate.sourceLock, commit: oldExecution.candidate.workspaceCommit, dirty: oldExecution.candidate.workspaceDirty, runtime: oldExecution.runtime })}`;
    await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { workerId: india, environmentId: 'local-india', ready: true, referenceVersion: oldReferenceVersion, candidateVersion: oldCandidateVersion, capabilities: ['india-v1', 'catalog-fixture-r1'], blockers: [] } });
    const preview3 = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs/preflight', payload: draft })).json();
    const third = (await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': randomUUID() }, payload: { ...draft, preflightHash: preview3.preflightHash } })).json();
    const thirdClaim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId: india, environmentId: 'local-india' } })).json();
    const thirdAuth = { workerId: india, attempt: thirdClaim.attempt, fence: thirdClaim.fence };
    const legacy = JSON.stringify({ input, reference: { x: 1 }, candidate: { x: 1 }, requests: {}, responses: {}, execution: oldExecution, hashes: { execution: digestJson(oldExecution) }, comparisonProfile: 'strict-v1', strictDiffs: [], diffs: [] });
    const legacyArtifact = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${third.id}/artifact`, headers, payload: { ...thirdAuth, name: 'india-new.json', sha256: hash(legacy), contentBase64: Buffer.from(legacy).toString('base64') } });
    expect(legacyArtifact.statusCode).toBe(201);
    const invalid = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${third.id}/result`, headers, payload: { ...thirdAuth, caseId: 'india-new', label: 'India', status: 'MATCH', durationMs: 1, comparisonProfile: 'strict-v1', artifactId: legacyArtifact.json().id } });
    expect(invalid.statusCode).toBe(400);
  });
});
