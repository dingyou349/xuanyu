import Fastify from 'fastify';
import pg from 'pg';
import { createHash, randomUUID } from 'node:crypto';
import { copyFile, mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { resolveConsoleProjectRoot } from '../src/console/config.js';
import { createNodePgDriver } from '../src/repos/pg/nodeDriver.js';
import { registerQualityRoutes } from '../src/quality/routes.js';

const suite = process.env.HOROSA_TEST_PG_URL ? describe : describe.skip;
suite('quality PostgreSQL fencing and evidence', () => {
  const actor = `quality-test-${randomUUID()}`, workerId = `worker-${randomUUID()}`, token = randomUUID();
  const evidenceDirectory = join(resolveConsoleProjectRoot({}, join(process.cwd(), '../../..')), 'docs/design/evidence');
  const hash = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
  const components = (name: string) => { const items = [{ name, sha256: hash(name) }]; return { components: items, sha256: hash(JSON.stringify(items)) }; };
  const execution = { schema: 'quality-fingerprints-v1', reference: { builds: components('reference.jar'), sourceTree: { sha256: hash('reference source'), fileCount: 3 }, ephemeris: components('ephemeris.se1') }, candidate: { builds: components('candidate.exe'), sourceTree: { sha256: hash('candidate source'), fileCount: 5 }, sourceLock: components('Cargo.lock'), workspaceCommit: 'a'.repeat(40), workspaceDirty: true, sourceScope: 'current rust source snapshot; binary-to-source relation unverified' }, runtime: { node: 'v22.20.0', platform: 'win32', arch: 'x64', adapter: 'india-v1', adapterBuild: components('runner.js'), protocolBuild: components('constants.js'), processes: ['candidate', 'reference-java', 'reference-python'].map((role, i) => ({ role, pid: 1234 + i, port: 8000 + i, startedAt: '2026-11-12T04:10:42.000Z', executable: `${role}.exe`, executablePathSha256: hash(role) })) }, processAssociation: 'operator-confirmed' };
  const referenceVersion = `sha256:${hash(JSON.stringify({ reference: execution.reference.builds, referenceSource: execution.reference.sourceTree, ephemeris: execution.reference.ephemeris, runtime: execution.runtime }))}`;
  const candidateVersion = `sha256:${hash(JSON.stringify({ candidate: execution.candidate.builds, candidateSource: execution.candidate.sourceTree, sourceLock: execution.candidate.sourceLock, commit: execution.candidate.workspaceCommit, dirty: execution.candidate.workspaceDirty, runtime: execution.runtime }))}`;
  const goodEvidence = () => {
    const input = { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male', hsys: 0, zodiacal: 0, options: { transitDate: '2026-11-12' } }, reference = { x: 1 }, candidate = { x: 1 };
    const requests = { reference: { date: '1990-01-01', time: '12:00:00', zone: '+08:00', lat: '39n54', lon: '116e24', gender: true, hsys: 0, zodiacal: 0, ad: 1, transitDate: '2026-11-12' }, candidate: { kind: 'india', name: '质量测试合成命例', params: input } };
    const refData = { ResultCode: '0', Result: reference }, candidateData = { result: candidate };
    const responses = { reference: { httpStatus: 200, data: refData, rawText: JSON.stringify(refData) }, candidate: { httpStatus: 200, data: candidateData, rawText: JSON.stringify(candidateData) } };
    return { input, reference, candidate, requests, responses, execution: structuredClone(execution), hashes: { input: hash(JSON.stringify(input)), reference: hash(JSON.stringify(reference)), candidate: hash(JSON.stringify(candidate)), requests: hash(JSON.stringify(requests)), responses: hash(JSON.stringify(responses)), execution: hash(JSON.stringify(execution)) }, strictDiffs: [], diffs: [], appliedRules: [], comparisonProfile: 'strict-v1' };
  };
  const database = new URL(process.env.HOROSA_TEST_PG_URL ?? 'postgresql://127.0.0.1/test');
  const pool = new pg.Pool({ host: database.hostname, port: Number(database.port || 5432), database: database.pathname.slice(1),
    user: process.env.HOROSA_TEST_PG_USER ?? database.username, password: process.env.HOROSA_TEST_PG_PASSWORD ?? '' });
  const app = Fastify({ bodyLimit: 1_048_576 });
  let dir: string;
  const headers = { authorization: `Bearer ${token}` };
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'horosa-quality-test-'));
    await registerQualityRoutes(app, { driver: createNodePgDriver(pool), authorizeConsole: async () => ({ userId: actor }), workerCredentialHash: hash(token), evidenceDirectory, artifactDirectory: dir });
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
    await pool.query('DELETE FROM quality.workers WHERE id=$1 OR id=$2', [workerId, `${workerId}-b`]);
    await pool.end();
    if (dir) await rm(dir, { recursive: true, force: true });
  });
  it('rejects stale workers and duplicate claims, stores immutable evidence, and requires it for PASS', async () => {
    const heartbeat = { workerId, environmentId: 'local-india', ready: true, referenceVersion, candidateVersion, capabilities: ['india-v1'], blockers: [] };
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: heartbeat })).statusCode).toBe(200);
    const draft = { suiteId: 'india-smoke-v1', environmentId: 'local-india' };
    const create = () => app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': actor }, payload: draft });
    const first = await create(); expect(first.statusCode).toBe(201);
    const run = first.json(); expect((await create()).json().id).toBe(run.id);
    const claim = await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId, environmentId: 'local-india' } });
    expect(claim.statusCode).toBe(200); const lease = claim.json();
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId, environmentId: 'local-india' } })).json()).toEqual({ run: null });
    const caseId = 'd1-default';
    const data = Buffer.from(JSON.stringify(goodEvidence()));
    const upload = (fence: string, content = data) => app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${run.id}/artifact`, headers, payload: { workerId, attempt: lease.attempt, fence, name: `${caseId}.json`, sha256: hash(content), contentBase64: content.toString('base64') } });
    expect((await upload(randomUUID())).statusCode).toBe(409);
    const stored = await upload(lease.fence); expect(stored.statusCode).toBe(201);
    expect((await upload(lease.fence, Buffer.from('{}'))).statusCode).toBe(409);
    const result = { workerId, attempt: lease.attempt, fence: lease.fence, caseId, label: 'D1 默认', status: 'MATCH', durationMs: 1, comparisonProfile: 'strict-v1', artifactId: stored.json().id };
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${run.id}/result`, headers, payload: { ...result, fence: randomUUID() } })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${run.id}/result`, headers, payload: result })).statusCode).toBe(201);
    const finalData = Buffer.from(JSON.stringify({ execution, hashes: { execution: hash(JSON.stringify(execution)) } }));
    const finalArtifact = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${run.id}/artifact`, headers, payload: { workerId, attempt: lease.attempt, fence: lease.fence, name: 'environment-final.json', sha256: hash(finalData), contentBase64: finalData.toString('base64') } });
    const done = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${run.id}/finalize`, headers, payload: { workerId, attempt: lease.attempt, fence: lease.fence, finalArtifactId: finalArtifact.json().id } });
    expect(done.statusCode).toBe(200); expect(done.json().gate).toBe('PASS');
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${run.id}/result`, headers, payload: result })).statusCode).toBe(409);
    const detail = await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${run.id}/cases/${caseId}` });
    expect(detail.json().reference).toEqual({ x: 1 });
    const download = await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${run.id}/artifacts/${stored.json().id}` });
    expect(download.statusCode).toBe(200); expect(download.headers['content-disposition']).toContain('attachment'); expect(download.headers['x-content-sha256']).toBe(hash(data)); expect(download.headers['content-length']).toBe(String(data.length));
    expect(download.json().reference).toEqual({ x: 1 });
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers: { authorization: 'Bearer wrong' }, payload: { workerId, environmentId: 'local-india' } })).statusCode).toBe(401);
    await writeFile(join(dir, `${hash(data)}.json`), 'tampered');
    const corrupted = await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${run.id}` });
    expect(corrupted.json().gate).toBe('INCOMPLETE');
    await writeFile(join(dir, `${hash(data)}.json`), data);
  });
  it('rejects a match when actual two-sided requests and response envelopes are missing', async () => {
    const create = await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': `${actor}-missing-envelope` }, payload: { suiteId: 'india-smoke-v1', environmentId: 'local-india' } });
    const id = create.json().id;
    const claim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId, environmentId: 'local-india' } })).json();
    const input = { date: '1990-01-01', time: '12:00:00', zone: '+08:00', latitude: 39.9, longitude: 116.4, gender: 'male', hsys: 0, zodiacal: 0, options: { transitDate: '2026-11-12' } }, reference = { x: 1 }, candidate = { x: 1 };
    const data = Buffer.from(JSON.stringify({ input, reference, candidate, hashes: { input: hash(JSON.stringify(input)), reference: hash(JSON.stringify(reference)), candidate: hash(JSON.stringify(candidate)) }, strictDiffs: [], diffs: [], comparisonProfile: 'strict-v1' }));
    const auth = { workerId, attempt: claim.attempt, fence: claim.fence };
    const uploaded = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/artifact`, headers, payload: { ...auth, name: 'd1-default.json', sha256: hash(data), contentBase64: data.toString('base64') } });
    const result = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/result`, headers, payload: { ...auth, caseId: 'd1-default', label: 'D1 默认', status: 'MATCH', durationMs: 1, comparisonProfile: 'strict-v1', artifactId: uploaded.json().id } });
    expect(result.statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/finalize`, headers, payload: auth })).json().gate).toBe('INCOMPLETE');
  });
  it('verifies and reconstructs complete v2 raw responses without duplicated parsed values', async () => {
    for (const mode of ['valid', 'modified', 'invalid-json'] as const) {
      const create = await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': `${actor}-v2-${mode}` }, payload: { suiteId: 'india-smoke-v1', environmentId: 'local-india' } });
      const id = create.json().id, claim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId, environmentId: 'local-india' } })).json();
      const legacy = goodEvidence(), { reference: _ref, candidate: _candidate, responses, ...rest } = legacy;
      const compact = { ...rest, evidenceSchema: 'quality-evidence-v2', responses: { reference: { httpStatus: responses.reference.httpStatus, rawText: responses.reference.rawText }, candidate: { httpStatus: responses.candidate.httpStatus, rawText: responses.candidate.rawText } } };
      if (mode === 'modified') compact.responses.reference.rawText = JSON.stringify({ ResultCode: '0', Result: { x: 2 } });
      if (mode === 'invalid-json') compact.responses.reference.rawText = '{';
      const data = Buffer.from(JSON.stringify(compact)), auth = { workerId, attempt: claim.attempt, fence: claim.fence };
      const uploaded = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/artifact`, headers, payload: { ...auth, name: 'd1-default.json', sha256: hash(data), contentBase64: data.toString('base64') } });
      expect(uploaded.statusCode).toBe(201);
      const result = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/result`, headers, payload: { ...auth, caseId: 'd1-default', label: 'D1 默认', status: 'MATCH', durationMs: 1, comparisonProfile: 'strict-v1', artifactId: uploaded.json().id } });
      expect(result.statusCode).toBe(mode === 'valid' ? 201 : 400);
      if (mode === 'valid') {
        const detail = await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${id}/cases/d1-default` });
        expect(detail.json().reference).toEqual({ x: 1 }); expect(detail.json().candidate).toEqual({ x: 1 });
        const download = await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${id}/artifacts/${uploaded.json().id}` });
        expect(download.rawPayload.equals(data)).toBe(true); expect(download.json().evidenceSchema).toBe('quality-evidence-v2');
      }
      await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/finalize`, headers, payload: auth });
    }
  });
  it('rejects absent or mismatched execution fingerprints even when both payloads match', async () => {
    for (const mode of ['missing', 'changed', 'missing-protocol', 'changed-protocol', 'changed-process'] as const) {
      const create = await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': `${actor}-${mode}` }, payload: { suiteId: 'india-smoke-v1', environmentId: 'local-india' } });
      const id = create.json().id, claim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId, environmentId: 'local-india' } })).json();
      const proof: Record<string, unknown> = goodEvidence();
      if (mode === 'missing') delete proof.execution;
      else if (mode === 'missing-protocol') { const altered = structuredClone(execution) as Record<string, any>; delete altered.runtime.protocolBuild; proof.execution = altered; (proof.hashes as { execution: string }).execution = hash(JSON.stringify(altered)); }
      else if (mode === 'changed-process') { const altered = structuredClone(execution); altered.runtime.processes[0]!.pid++; proof.execution = altered; (proof.hashes as { execution: string }).execution = hash(JSON.stringify(altered)); }
      else { const altered = structuredClone(execution); const components = mode === 'changed' ? altered.candidate.builds : altered.runtime.protocolBuild; components.components[0]!.sha256 = hash('other'); components.sha256 = hash(JSON.stringify(components.components)); proof.execution = altered; (proof.hashes as { execution: string }).execution = hash(JSON.stringify(altered)); }
      const data = Buffer.from(JSON.stringify(proof)), auth = { workerId, attempt: claim.attempt, fence: claim.fence };
      const stored = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/artifact`, headers, payload: { ...auth, name: 'd1-default.json', sha256: hash(data), contentBase64: data.toString('base64') } });
      const result = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/result`, headers, payload: { ...auth, caseId: 'd1-default', label: 'D1 默认', status: 'MATCH', durationMs: 1, comparisonProfile: 'strict-v1', artifactId: stored.json().id } });
      expect(result.statusCode).toBe(400);
      expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/finalize`, headers, payload: auth })).json().gate).toBe('INCOMPLETE');
    }
  });
  it('never passes matching cases without a verified post-run environment snapshot', async () => {
    for (const mode of ['missing', 'drift'] as const) {
      const create = await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': `${actor}-final-${mode}` }, payload: { suiteId: 'india-smoke-v1', environmentId: 'local-india' } });
      const id = create.json().id, claim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId, environmentId: 'local-india' } })).json();
      const auth = { workerId, attempt: claim.attempt, fence: claim.fence }, data = Buffer.from(JSON.stringify(goodEvidence()));
      const stored = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/artifact`, headers, payload: { ...auth, name: 'd1-default.json', sha256: hash(data), contentBase64: data.toString('base64') } });
      expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/result`, headers, payload: { ...auth, caseId: 'd1-default', label: 'D1 默认', status: 'MATCH', durationMs: 1, comparisonProfile: 'strict-v1', artifactId: stored.json().id } })).statusCode).toBe(201);
      let finalArtifactId: string | undefined;
      if (mode === 'drift') {
        const altered = structuredClone(execution); altered.candidate.sourceTree.sha256 = hash('changed source');
        const proof = Buffer.from(JSON.stringify({ execution: altered, hashes: { execution: hash(JSON.stringify(altered)) } }));
        finalArtifactId = (await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/artifact`, headers, payload: { ...auth, name: 'environment-final.json', sha256: hash(proof), contentBase64: proof.toString('base64') } })).json().id;
      }
      const final = (await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/finalize`, headers, payload: { ...auth, finalArtifactId, environmentChanged: mode === 'drift' } })).json();
      expect(final.gate).toBe('INCOMPLETE'); if (mode === 'drift') expect(final.state).toBe('BLOCKED');
    }
  });
  it('rejects artifact strings carrying synthetic credentials before writing them', async () => {
    const create = await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': `${actor}-secret-strings` }, payload: { suiteId: 'india-smoke-v1', environmentId: 'local-india' } });
    const id = create.json().id;
    const claim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId, environmentId: 'local-india' } })).json();
    const auth = { workerId, attempt: claim.attempt, fence: claim.fence };
    for (const text of ['password=SYNTHETIC_PASSWORD', 'Bearer SYNTHETIC_TOKEN_123', 'hcr_SYNTHETIC_TOKEN_123', 'signing_key: SYNTHETIC_KEY']) {
      const data = Buffer.from(JSON.stringify({ text }));
      const upload = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/artifact`, headers, payload: { ...auth, name: 'unsafe.json', sha256: hash(data), contentBase64: data.toString('base64') } });
      expect(upload.statusCode).toBe(400);
    }
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/finalize`, headers, payload: auth })).json().gate).toBe('INCOMPLETE');
  });
  it('accepts legitimate evidence above the ordinary 1 MiB request limit', async () => {
    const create = await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': `${actor}-large-evidence` }, payload: { suiteId: 'india-smoke-v1', environmentId: 'local-india' } });
    const id = create.json().id, claim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId, environmentId: 'local-india' } })).json();
    const auth = { workerId, attempt: claim.attempt, fence: claim.fence };
    const data = Buffer.from(JSON.stringify({ result: 'x'.repeat(900_000) }));
    const payload = JSON.stringify({ ...auth, name: 'large.json', sha256: hash(data), contentBase64: data.toString('base64') });
    expect(Buffer.byteLength(payload)).toBeGreaterThan(1_048_576);
    const stored = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/artifact`, headers: { ...headers, 'content-type': 'application/json', 'content-length': String(Buffer.byteLength(payload)) }, payload });
    expect(stored.statusCode).toBe(201);
    const downloaded = await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${id}/artifacts/${stored.json().id}` });
    expect(downloaded.statusCode).toBe(200); expect(downloaded.headers['content-length']).toBe(String(data.length)); expect(downloaded.rawPayload.equals(data)).toBe(true);
    await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/finalize`, headers, payload: auth });
  });
  it('quarantines an interrupted reference computation until an explicit stop confirmation', async () => {
    const created = await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': `${actor}-interrupted` }, payload: { suiteId: 'india-smoke-v1', environmentId: 'local-india' } });
    const id = created.json().id;
    const claim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId, environmentId: 'local-india' } })).json();
    expect(claim.run.id).toBe(id);
    await app.inject({ method: 'POST', url: `/api/v1/admin/quality/runs/${id}/cancel`, headers: { 'idempotency-key': `${actor}-interrupted-cancel` } });
    const finalized = await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${id}/finalize`, headers, payload: { workerId, attempt: claim.attempt, fence: claim.fence, environmentUncertain: true } });
    expect(finalized.statusCode).toBe(200); expect(finalized.json().state).toBe('CANCELLED'); expect(finalized.json().gate).toBe('INCOMPLETE');
    expect(finalized.json().reason).toContain('可能仍在计算');
    expect((await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs/preflight', payload: { suiteId: 'india-smoke-v1', environmentId: 'local-india' } })).json().ready).toBe(false);
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId, environmentId: 'local-india' } })).json()).toEqual({ run: null });
    const heartbeat = { workerId, environmentId: 'local-india', referenceVersion, candidateVersion, capabilities: ['india-v1'], blockers: [] };
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { ...heartbeat, ready: true } })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { ...heartbeat, ready: false } })).statusCode).toBe(200);
    expect((await app.inject({ method: 'POST', url: `/api/v1/admin/quality/runs/${id}/retry`, headers: { 'idempotency-key': `${actor}-interrupted-retry` }, payload: {} })).statusCode).toBe(409);
    // Simulate a fresh worker heartbeat after a separate operator stop confirmation.
    await pool.query('INSERT INTO quality.stop_confirmations(run_id,actor_id,request_id,reason) VALUES($1,$2,$3,$4)', [id, actor, 'test-confirm', 'both computations ended']);
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { ...heartbeat, ready: true } })).statusCode).toBe(200);
    const retried = await app.inject({ method: 'POST', url: `/api/v1/admin/quality/runs/${id}/retry`, headers: { 'idempotency-key': `${actor}-interrupted-confirmed` }, payload: { confirmedStopped: true } });
    expect(retried.statusCode).toBe(201);
    expect((await pool.query('SELECT actor_id FROM quality.stop_confirmations WHERE run_id=$1', [id])).rows[0].actor_id).toBe(actor);
    expect((await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${id}` })).json().reason).toContain('可能仍在计算');
    const next = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId, environmentId: 'local-india' } })).json();
    expect(next.run.id).toBe(retried.json().id);
    await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${next.run.id}/finalize`, headers, payload: { workerId, attempt: next.attempt, fence: next.fence } });
  });
  it('blocks an expired lease instead of executing it again until the operator confirms it stopped', async () => {
    await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { workerId, environmentId: 'local-india', ready: true, referenceVersion, candidateVersion, capabilities: ['india-v1'], blockers: [] } });
    const created = await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': `${actor}-expiry` }, payload: { suiteId: 'india-smoke-v1', environmentId: 'local-india' } });
    const runId = created.json().id;
    const claim = (await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId, environmentId: 'local-india' } })).json();
    expect(claim.run.id).toBe(runId);
    const queued = await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': `${actor}-queued-before-expiry` }, payload: { suiteId: 'india-smoke-v1', environmentId: 'local-india' } });
    expect(queued.statusCode).toBe(201);
    await pool.query("UPDATE quality.attempts SET lease_until=now()-interval '1 second' WHERE run_id=$1", [runId]);
    const after = (await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${runId}` })).json();
    expect(after.state).toBe('BLOCKED'); expect(after.gate).toBe('INCOMPLETE');
    expect((await app.inject({ method: 'POST', url: `/api/v1/quality-agent/runs/${runId}/heartbeat`, headers, payload: { workerId, attempt: claim.attempt, fence: claim.fence } })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId, environmentId: 'local-india' } })).json()).toEqual({ run: null });
    expect((await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs/preflight', payload: { suiteId: 'india-smoke-v1', environmentId: 'local-india' } })).json().ready).toBe(false);
    expect((await app.inject({ method: 'POST', url: `/api/v1/admin/quality/runs/${runId}/retry`, headers: { 'idempotency-key': `${actor}-retry` }, payload: {} })).statusCode).toBe(409);
    expect((await app.inject({ method: 'POST', url: `/api/v1/admin/quality/runs/${runId}/retry`, headers: { 'idempotency-key': `${actor}-retry` }, payload: { confirmedStopped: true } })).statusCode).toBe(201);
  });
  it('keeps a queued cancellation incomplete and shows every unexecuted case as cancelled', async () => {
    const create = await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': `${actor}-cancel` }, payload: { suiteId: 'india-smoke-v1', environmentId: 'local-india' } });
    const id = create.json().id;
    await app.inject({ method: 'POST', url: `/api/v1/admin/quality/runs/${id}/cancel`, headers: { 'idempotency-key': `${actor}-cancel-action` } });
    const detail = (await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${id}` })).json();
    expect(detail.gate).toBe('INCOMPLETE'); expect(detail.counts.cancelled).toBe(1); expect(detail.cases[0].status).toBe('CANCELLED');
    expect((await app.inject({ method: 'GET', url: `/api/v1/admin/quality/runs/${id}/cases/d1-default` })).json().status).toBe('CANCELLED');
    const filtered = (await app.inject({ method: 'GET', url: '/api/v1/admin/quality/runs?status=CANCELLED&limit=1&search=印度' })).json();
    expect(filtered.items).toHaveLength(1); expect(filtered.items[0].state).toBe('CANCELLED');
    expect((await app.inject({ method: 'GET', url: '/api/v1/admin/quality/runs?userId=irrelevant' })).statusCode).toBe(400);
  });
  it('does not infer the historical subject count without its verified source report', async () => {
    const evidence = join(dir, 'partial-evidence'); await mkdir(evidence);
    const source = evidenceDirectory;
    await copyFile(join(source, 'source-manifest.json'), join(evidence, 'source-manifest.json'));
    await copyFile(join(source, '2026-11-12-india-options-results.json'), join(evidence, '2026-11-12-india-options-results.json'));
    const partial = Fastify();
    await registerQualityRoutes(partial, { driver: createNodePgDriver(pool), authorizeConsole: async () => ({ userId: actor }), workerCredentialHash: hash(token), evidenceDirectory: evidence, artifactDirectory: dir });
    const response = (await partial.inject({ method: 'GET', url: '/api/v1/admin/quality/summary' })).json();
    expect(response.history.caseCount).toBe(209); expect(response.history.subjectCount).toBe(0);
    expect(response.history.missingEvidence).toContain('历史范围报告缺失或来源哈希不匹配');
    expect(response.coverage.find((group: { id: string }) => group.id === 'house').historicalExecuted).toBe(24);
    expect(response.coverage.reduce((sum: number, group: { registered: number }) => sum + group.registered, 0)).toBe(18);
    await partial.close();
  });
  it('preserves 401 and 403 from the server-side console authorizer', async () => {
    for (const status of [401, 403]) {
      const denied = Fastify();
      await registerQualityRoutes(denied, { driver: createNodePgDriver(pool), authorizeConsole: async () => { throw Object.assign(new Error('denied'), { status }); }, workerCredentialHash: hash(token), evidenceDirectory: dir, artifactDirectory: dir });
      expect((await denied.inject({ method: 'GET', url: '/api/v1/admin/quality/suites' })).statusCode).toBe(status);
      await denied.close();
    }
  });
  it('allows only one India execution in the same environment under concurrent claims', async () => {
    const other = `${workerId}-b`;
    expect((await app.inject({ method: 'POST', url: '/api/v1/quality-agent/heartbeat', headers, payload: { workerId: other, environmentId: 'local-india', ready: true, referenceVersion, candidateVersion, capabilities: ['india-v1'], blockers: [] } })).statusCode).toBe(409);
    await app.inject({ method: 'POST', url: '/api/v1/admin/quality/runs', headers: { 'idempotency-key': `${actor}-parallel` }, payload: { suiteId: 'india-smoke-v1', environmentId: 'local-india' } });
    const claims = await Promise.all([workerId, other].map(id => app.inject({ method: 'POST', url: '/api/v1/quality-agent/claim', headers, payload: { workerId: id, environmentId: 'local-india' } })));
    expect(claims.filter(response => response.json().run !== null)).toHaveLength(1);
    await pool.query('DELETE FROM quality.workers WHERE id=$1', [other]);
  });
});
