import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { constants } from 'node:fs';
import { lstat, mkdir, open, readFile, realpath } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { query, type PgDriver, type PgTransactionalDriver } from '../repos/pg/driver.js';
import { calculateGate, type CaseStatus } from './gate.js';
import { FIXED_BIRTH, parametersFor, SUITES, TRANSIT_DATE } from './spec.js';
import { analyzeWorkspaceEvidence, decodeAlgorithmSides, verifyAlgorithmEvidence, verifyExecutionEvidence, verifyWorkspaceEvidence, verifyWorkspaceExecution } from './evidence.js';
import { auditQualityCommand, CommandError, qualityCommand, type QualityCommand } from './commands.js';
import { defaultRegistry, type QualityRegistry, type RegisteredCase } from './registry.js';
import { assessTechnique, type AssessmentRun } from './assessment.js';

type Row = Record<string, unknown>;
type Body = Record<string, unknown>;
interface Options {
  driver: PgTransactionalDriver;
  authorizeConsole: (request: FastifyRequest) => Promise<{ userId: string }>;
  workerCredentialHash: string;
  evidenceDirectory: string;
  artifactDirectory: string;
  registry?: QualityRegistry;
}
class HttpError extends Error { constructor(readonly statusCode: number, readonly code: string, message: string) { super(message); } }
const fail = (status: number, code: string, message: string): never => { throw new HttpError(status, code, message); };
const sha = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const identifier = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,119}$/;
const expiredReason = '执行器租约已过期；重试前必须确认旧执行进程已停止。';
const interruptedReason = '请求已中断，参考端或候选端可能仍在计算；确认计算结束后方可继续。';
const bodyOf = (request: FastifyRequest): Body => request.body && typeof request.body === 'object' && !Array.isArray(request.body) ? request.body as Body : {};
const json = <T>(value: unknown): T => typeof value === 'string' ? JSON.parse(value) as T : value as T;
const str = (value: unknown) => String(value ?? '');
const date = (value: unknown): string | null => value == null ? null : new Date(str(value)).toISOString();
const object = (value: unknown): value is Body => value !== null && typeof value === 'object' && !Array.isArray(value);
const hashJson = (value: unknown) => sha(JSON.stringify(value));
function checkedId(value: unknown): string { if (typeof value !== 'string' || !identifier.test(value)) fail(400, 'INVALID_INPUT', 'Invalid identifier'); return value as string; }
function checkedUuid(value: unknown): string { if (typeof value !== 'string' || !uuid.test(value)) fail(400, 'INVALID_INPUT', 'Invalid run identifier'); return value as string; }
function keyOf(request: FastifyRequest): string { const key = request.headers['idempotency-key']; if (typeof key !== 'string' || key.length < 1 || key.length > 200) fail(400, 'IDEMPOTENCY_REQUIRED', 'Idempotency-Key is required'); return key as string; }
function validTree(value: unknown, depth = 0): boolean {
  if (depth > 200) return false;
  if (typeof value === 'string') {
    if (/\b(?:password|passwd|passphrase|token|secret|signature|sign(?:ing)?[_ -]?key|authorization|cookie|api[_ -]?key|access[_ -]?key|database[_ -]?url)\b(?:\\?["'])?\s*[:=]\s*(?:\\?["'])?\S/i.test(value)
      || /\bBearer\s+[A-Za-z0-9._~+\/-]{6,}/i.test(value)
      || /\bhc[ar]_[A-Za-z0-9._~-]{6,}/i.test(value)
      || /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/i.test(value)) return false;
    if (/^\s*[\[{]/.test(value)) {
      let parsed: unknown; try { parsed = JSON.parse(value); } catch { return true; }
      if (Array.isArray(parsed) || object(parsed)) return validTree(parsed, depth + 1);
    }
    return true;
  }
  if (value === null || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (Array.isArray(value)) return value.every(item => validTree(item, depth + 1));
  if (!object(value)) return false;
  return Object.entries(value).every(([key, item]) => !/password|passwd|passphrase|token|secret|signature|sign(?:ing)?[_ -]?key|authorization|cookie|api[_ -]?key|access[_ -]?key|database[_ -]?url/i.test(key) && validTree(item, depth + 1));
}
function strictEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (a === null || b === null || typeof a !== typeof b || typeof a !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => strictEqual(v, b[i]));
  const x = a as Body, y = b as Body; const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every(key => Object.hasOwn(y, key) && strictEqual(x[key], y[key]));
}
const db = async (driver: PgDriver, text: string, values: (string | number | boolean | null)[] = []): Promise<Row[]> => [...(await driver.query(query(text, values))).rows];
const one = async (driver: PgDriver, text: string, values: (string | number | boolean | null)[] = []) => (await db(driver, text, values))[0];

async function runRow(driver: PgDriver, id: string, lock = false): Promise<Row> {
  const row = await one(driver, `SELECT * FROM quality.runs WHERE id=$1${lock ? ' FOR UPDATE' : ''}`, [id]);
  return row ?? fail(404, 'NOT_FOUND', 'Run not found');
}
async function results(driver: PgDriver, row: Row): Promise<Row[]> {
  return db(driver, 'SELECT * FROM quality.case_results WHERE run_id=$1 AND attempt=$2 ORDER BY case_id', [str(row.id), Number(row.attempt)]);
}
function counts(row: Row, rows: Row[]) {
  const planned = json<string[]>(row.case_ids).length;
  const get = (status: string) => rows.filter(item => item.status === status).length;
  const cancelled = get('CANCELLED') + (row.state === 'CANCELLED' ? Math.max(0, planned - rows.length) : 0);
  return { planned, completed: rows.length, comparable: get('MATCH') + get('MISMATCH') + get('FLAKY'), match: get('MATCH'), mismatch: get('MISMATCH'), error: get('ERROR'), blocked: get('BLOCKED'), unsupported: get('UNSUPPORTED'), skipped: get('SKIPPED'), cancelled, flaky: get('FLAKY') };
}
async function renderRun(driver: PgDriver, row: Row, artifactRoot: string) {
  const rows = await results(driver, row);
  let gate = str(row.gate), reason = row.reason ?? null;
  if (gate === 'PASS' || gate === 'FAIL') {
    let available = rows.length === json<string[]>(row.case_ids).length && rows.length > 0;
    if (gate === 'PASS' && rows.some(item => item.status !== 'MATCH')) available = false;
    if (gate === 'FAIL' && !rows.some(item => item.status === 'MISMATCH')) available = false;
    const finalProof = await one(driver, `SELECT * FROM quality.artifacts WHERE run_id=$1 AND attempt=$2 AND name='environment-final.json'`, [str(row.id), Number(row.attempt)]);
    try { if (!finalProof || !verifyFinalEvidence(await readArtifact(artifactRoot, finalProof), json(row.manifest))) available = false; } catch { available = false; }
    for (const item of rows) {
      const artifact = item.artifact_id ? await one(driver, 'SELECT * FROM quality.artifacts WHERE id=$1', [str(item.artifact_id)]) : undefined;
      try {
        if (!artifact) { available = false; continue; }
        const evidence = await readArtifact(artifactRoot, artifact);
        const status = item.status === 'FLAKY' && evidence.schema !== 'quality-workspace-v1' ? 'MATCH' : str(item.status);
        if (!validEvidence(evidence, str(item.case_id), status, json(row.manifest))) available = false;
      }
      catch { available = false; }
    }
    if (!available) { gate = 'INCOMPLETE'; reason = '原始证据已缺失或校验失败。'; }
  }
  const manifest = json<Body>(row.manifest);
  return { id: str(row.id), suiteId: str(row.suite_id), suiteName: str(row.suite_name), environmentId: str(row.environment_id), state: str(row.state), gate, createdAt: date(row.created_at), startedAt: date(row.started_at), finishedAt: date(row.finished_at), counts: counts(row, rows), attempt: Number(row.attempt), referenceVersion: row.reference_version ?? null, candidateVersion: row.candidate_version ?? null, reason, testLayer: manifest.testLayer ?? 'ALGORITHM', techniqueIds: manifest.techniqueIds ?? [], catalogRevision: manifest.catalogRevision };
}
async function sweep(driver: PgTransactionalDriver): Promise<void> {
  for (const environment of ['local-india', 'local-workspace']) await driver.withTransaction(async tx => {
    await db(tx, `SELECT pg_advisory_xact_lock(hashtext('quality:' || $1))`, [environment]);
    await db(tx, `UPDATE quality.runs r SET state=CASE WHEN r.state='CANCELLING' THEN 'CANCELLED' ELSE 'BLOCKED' END, gate='INCOMPLETE', reason=$1, finished_at=now() FROM quality.attempts a WHERE a.run_id=r.id AND a.attempt=r.attempt AND a.state='RUNNING' AND a.lease_until < now() AND r.state IN ('RUNNING','CANCELLING') AND r.environment_id=$2`, [expiredReason, environment]);
    await db(tx, `UPDATE quality.attempts a SET state='EXPIRED', finished_at=now() FROM quality.runs r WHERE a.run_id=r.id AND r.environment_id=$1 AND a.state='RUNNING' AND a.lease_until < now()`, [environment]);
  });
}
async function workerState(driver: PgDriver, environment = 'local-india', required: readonly string[] = []) {
  const row = await one(driver, `SELECT *, (last_seen_at > now() - interval '45 seconds')::text AS online FROM quality.workers WHERE environment_id=$1 ORDER BY last_seen_at DESC LIMIT 1`, [environment]);
  const online = row?.online === 'true' || row?.online === 't';
  const supported = environment === 'local-india' ? ['india-v1', 'algorithm-v1'] : ['workspace-v1', 'vitest', 'cargo'];
  const capabilities = row ? json<string[]>(row.capabilities) : [];
  const missing = required.filter(capability => !capabilities.includes(capability) && !(environment === 'local-workspace' && capabilities.includes('workspace-v1') && ['vitest', 'cargo'].includes(capability)));
  const capable = supported.some(capability => capabilities.includes(capability)) && missing.length === 0;
  const ready = online && (row?.ready === 'true' || row?.ready === 't' || row?.ready === true) && capable && !!row?.reference_version && !!row?.candidate_version;
  const blockers = !row ? ['执行器尚未连接。'] : !online ? ['执行器离线。'] : !ready ? json<string[]>(row.blockers).concat(!row.reference_version || !row.candidate_version ? ['缺少可验证的构建指纹。'] : []).concat(!capable ? [`执行器缺少所需能力：${missing.length ? missing.join(', ') : supported.join(' / ')}。`] : []) : [];
  return { row, online: !!online, ready: !!ready, blockers };
}
function checkDraftShape(body: Body): void {
  if (Object.keys(body).some(key => !['suiteId', 'environmentId', 'caseIds', 'input', 'catalogRevision', 'preflightHash'].includes(key))) fail(400, 'INVALID_PLAN', 'Unknown plan field');
  checkedId(body.suiteId);
  if (!['local-india', 'local-workspace'].includes(str(body.environmentId))) fail(400, 'INVALID_PLAN', 'Unknown environment');
  if (body.input !== undefined && (!object(body.input) || Object.keys(body.input).length > 0)) fail(400, 'INVALID_PLAN', 'The registered suite uses fixed synthetic input');
  if (body.caseIds !== undefined && (!Array.isArray(body.caseIds) || !body.caseIds.length || body.caseIds.some(id => typeof id !== 'string' || !identifier.test(id)) || new Set(body.caseIds).size !== body.caseIds.length)) fail(400, 'INVALID_PLAN', 'Invalid case selection');
  if (body.catalogRevision !== undefined && (typeof body.catalogRevision !== 'string' || body.catalogRevision.length > 200)) fail(400, 'INVALID_PLAN', 'Invalid catalog revision');
  if (body.preflightHash !== undefined && (typeof body.preflightHash !== 'string' || !/^[a-f0-9]{64}$/.test(body.preflightHash))) fail(400, 'INVALID_PLAN', 'Invalid preflight hash');
}
function draftInfo(body: Body, registry: QualityRegistry) {
  checkDraftShape(body);
  const suite = registry.suites.find(value => value.id === body.suiteId);
  if (!suite || body.environmentId !== suite.environmentId || !['local-india', 'local-workspace'].includes(str(body.environmentId))) fail(400, 'INVALID_PLAN', 'Only registered suites and environments can run');
  if (body.catalogRevision !== undefined && body.catalogRevision !== registry.catalog.revision) fail(409, 'CATALOG_CHANGED', '登记目录已变化，请重新预检');
  const selected = body.caseIds === undefined ? [...suite!.caseIds] : body.caseIds;
  if (!Array.isArray(selected) || selected.length === 0 || selected.some(id => typeof id !== 'string' || !(suite!.caseIds as readonly string[]).includes(id)) || new Set(selected).size !== selected.length) fail(400, 'INVALID_PLAN', 'Select at least one registered case');
  const caseIds = selected as string[];
  const caseSpecs = caseIds.map(id => registry.cases.find(item => item.id === id));
  if (caseSpecs.some(item => !item)) fail(409, 'CATALOG_CHANGED', '套件包含未登记用例');
  return { suite: suite!, caseIds, caseSpecs: caseSpecs as RegisteredCase[] };
}
async function preflight(driver: PgDriver, body: Body, registry: QualityRegistry) {
  const { suite, caseIds, caseSpecs } = draftInfo(body, registry);
  const legacy = SUITES.some(item => item.id === suite.id) && body.catalogRevision === undefined;
  const catalogCapability = legacy ? null : `catalog-${registry.catalog.revision}`;
  const required = [...new Set([...caseSpecs.filter(item => !item.blockers.length).map(item => item.runner), ...(catalogCapability ? [catalogCapability] : [])])];
  const worker = await workerState(driver, suite.environmentId, required);
  const unresolved = await one(driver, `SELECT id FROM quality.runs r WHERE environment_id=$1 AND reason IN($2,$3)
    AND NOT EXISTS(SELECT 1 FROM quality.stop_confirmations s WHERE s.run_id=r.id) LIMIT 1`, [suite.environmentId, expiredReason,interruptedReason]);
  const techniqueIds = [...new Set(caseSpecs.flatMap(item => [...item.techniqueIds]))];
  const layers = [...new Set(caseSpecs.map(item => item.testLayer))];
  const manifest = { schemaVersion: 'quality-run-v1', suiteId: suite.id, suiteRevision: suite.revision, catalogRevision: registry.catalog.revision, catalogCapability, environmentId: suite.environmentId, caseIds, caseSpecs, techniqueIds, testLayer: layers.length === 1 ? layers[0] : 'MIXED', syntheticBirth: FIXED_BIRTH, transitDate: TRANSIT_DATE, comparisonProfile: suite.environmentId === 'local-india' ? 'strict-v1' : 'assertions-v1', comparisonRules: [], referenceVersion: worker.row?.reference_version ?? null, candidateVersion: worker.row?.candidate_version ?? null, workerId: worker.row?.id ?? null, workerCapabilities: worker.row ? json<string[]>(worker.row.capabilities) : [], referenceConcurrency: 1 };
  const blockers = [...suite.blockers, ...worker.blockers, ...(unresolved ? ['旧执行器租约过期；须确认旧进程停止后才能使用此环境。'] : [])];
  const ready = worker.ready && !unresolved && suite.blockers.length === 0;
  const preflightHash = hashJson({ manifest, ready, blockers });
  return { ready, caseCount: caseIds.length, estimatedRequests: suite.environmentId === 'local-india' ? caseIds.length * 2 : 0, blockers, manifest, catalogRevision: registry.catalog.revision, preflightHash };
}
async function lease(tx: PgDriver, runId: string, body: Body, allowedCancelling = false): Promise<Row> {
  const run = await runRow(tx, runId, true);
  const attempt = Number(body.attempt), workerId = checkedId(body.workerId), fence = checkedUuid(body.fence);
  if (!Number.isInteger(attempt) || attempt < 1 || attempt !== Number(run.attempt) || !(run.state === 'RUNNING' || (allowedCancelling && run.state === 'CANCELLING'))) fail(409, 'STALE_ATTEMPT', 'Attempt is no longer active');
  const row = await one(tx, `SELECT * FROM quality.attempts WHERE run_id=$1 AND attempt=$2 AND worker_id=$3 AND fence=$4 AND state='RUNNING' AND lease_until >= now() FOR UPDATE`, [runId, attempt, workerId, fence]);
  if (!row) fail(409, 'STALE_ATTEMPT', 'Attempt is no longer active');
  return run;
}
async function safeFile(root: string, digest: string): Promise<Buffer> {
  if (!/^[a-f0-9]{64}$/.test(digest)) throw new Error('Invalid content digest');
  const target = join(root, `${digest}.json`), stat = await lstat(target);
  if (!stat.isFile() || stat.isSymbolicLink() || stat.size < 1 || stat.size > 16_777_216) throw new Error('Invalid evidence file');
  const handle = await open(target, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  try { const opened = await handle.stat(); if (!opened.isFile() || opened.size < 1 || opened.size > 16_777_216) throw new Error('Invalid evidence file'); const data = await handle.readFile(); if (data.length !== opened.size || sha(data) !== digest) throw new Error('Evidence digest mismatch'); return data; } finally { await handle.close(); }
}
async function readArtifact(root: string, artifact: Row): Promise<Body> {
  const bytes = await safeFile(root, str(artifact.sha256));
  if (bytes.length !== Number(artifact.size_bytes)) throw new Error('Evidence size mismatch');
  const value: unknown = JSON.parse(bytes.toString('utf8'));
  if (!object(value) || !validTree(value)) throw new Error('Invalid evidence');
  if (value.evidenceSchema === undefined) return value; // Existing uncompressed evidence and final environment proof.
  if (value.evidenceSchema === 'algorithm-evidence-v1') {
    if (!object(value.responses)) throw new Error('Invalid algorithm responses');
    for (const response of [value.responses.reference, value.responses.candidate]) {
      if (!object(response) || typeof response.rawText !== 'string') continue; // Preserve incomplete observations for side-specific display.
      let parsed: unknown;
      try { parsed = JSON.parse(response.rawText); } catch { continue; } // Failed requests can retain their non-JSON raw body.
      if (!validTree(parsed)) throw new Error('Invalid algorithm response');
    }
    return value;
  }
  if (value.evidenceSchema !== 'quality-evidence-v2' || Object.hasOwn(value, 'reference') || Object.hasOwn(value, 'candidate') || !object(value.responses)) throw new Error('Invalid compact evidence');
  const decode = (entry: unknown): Body => {
    if (!object(entry) || Object.keys(entry).length !== 2 || typeof entry.httpStatus !== 'number' || typeof entry.rawText !== 'string') throw new Error('Invalid compact response');
    const data: unknown = JSON.parse(entry.rawText);
    if (!object(data) || !validTree(data)) throw new Error('Invalid compact response body');
    return { httpStatus: entry.httpStatus, data, rawText: entry.rawText };
  };
  if (Object.keys(value.responses).length !== 2) throw new Error('Invalid compact responses');
  const reference = decode(value.responses.reference), candidate = decode(value.responses.candidate);
  if (!object(reference.data) || !object(candidate.data) || !object(reference.data.Result) || !object(candidate.data.result)) throw new Error('Invalid compact result');
  return { ...value, reference: reference.data.Result, candidate: candidate.data.result, responses: { reference, candidate } };
}
function validEvidence(evidence: Body, caseId: string, status: string, manifest: Body): boolean {
  const spec = Array.isArray(manifest.caseSpecs) ? (manifest.caseSpecs as Body[]).find(item => item.id === caseId) : undefined;
  if (evidence.schema === 'quality-workspace-v1') {
    return !!spec && (verifyWorkspaceEvidence(evidence, spec, status, manifest) || (status === 'FLAKY' && verifyWorkspaceEvidence(evidence, spec, 'MATCH', manifest)));
  }
  if (evidence.evidenceSchema === 'algorithm-evidence-v1') {
    return !!spec && ['algorithm-v1', 'india-v1'].includes(str(spec.runner)) && verifyAlgorithmEvidence(evidence, spec, status, manifest);
  }
  if (spec && spec.runner !== 'india-v1') return false;
  if (!object(evidence.input) || !object(evidence.reference) || !Object.keys(evidence.reference).length || !object(evidence.candidate) || !Object.keys(evidence.candidate).length || !object(evidence.requests) || !object(evidence.responses) || !object(evidence.hashes) || evidence.comparisonProfile !== 'strict-v1' || !Array.isArray(evidence.strictDiffs) || !Array.isArray(evidence.diffs)) return false;
  if (!verifyExecutionEvidence(evidence, manifest)) return false;
  if (!object(evidence.execution) || !object(evidence.execution.runtime) || evidence.execution.runtime.adapter !== 'india-v1') return false;
  let input: Record<string, unknown>; try { input = parametersFor(caseId); } catch { return false; }
  if (!strictEqual(evidence.input, input)) return false;
  const options = input.options as Body;
  const coordinate = (value: number, latitude: boolean) => { const minutes = Math.round(Math.abs(value) * 60), direction = latitude ? value < 0 ? 's' : 'n' : value < 0 ? 'w' : 'e'; return `${Math.floor(minutes / 60)}${direction}${String(minutes % 60).padStart(2, '0')}`; };
  const referenceRequest = { date: input.date, time: input.time, zone: input.zone, lat: coordinate(input.latitude as number, true), lon: coordinate(input.longitude as number, false), gender: input.gender === 'male', hsys: input.hsys, zodiacal: input.zodiacal, ad: 1, ...options };
  const candidateRequest = { kind: 'india', name: '质量测试合成命例', params: input };
  if (!strictEqual(evidence.requests, { reference: referenceRequest, candidate: candidateRequest })) return false;
  const referenceResponse = evidence.responses.reference, candidateResponse = evidence.responses.candidate;
  if (!object(referenceResponse) || !object(candidateResponse) || referenceResponse.httpStatus !== 200 || candidateResponse.httpStatus !== 200 || !object(referenceResponse.data) || !object(candidateResponse.data) || String(referenceResponse.data.ResultCode) !== '0' || !strictEqual(referenceResponse.data.Result, evidence.reference) || !strictEqual(candidateResponse.data.result, evidence.candidate) || typeof referenceResponse.rawText !== 'string' || typeof candidateResponse.rawText !== 'string') return false;
  try { if (!strictEqual(JSON.parse(referenceResponse.rawText), referenceResponse.data) || !strictEqual(JSON.parse(candidateResponse.rawText), candidateResponse.data)) return false; } catch { return false; }
  if (evidence.hashes.input !== hashJson(evidence.input) || evidence.hashes.reference !== hashJson(evidence.reference) || evidence.hashes.candidate !== hashJson(evidence.candidate) || evidence.hashes.requests !== hashJson(evidence.requests) || evidence.hashes.responses !== hashJson(evidence.responses)) return false;
  const equal = strictEqual(evidence.reference, evidence.candidate);
  return status === 'MATCH' ? equal && evidence.diffs.length === 0 && evidence.strictDiffs.length === 0 : status === 'MISMATCH' ? !equal && evidence.diffs.length > 0 && evidence.strictDiffs.length > 0 : false;
}
function verifyFinalEvidence(evidence: Body, manifest: Body): boolean {
  return manifest.comparisonProfile === 'assertions-v1' ? verifyWorkspaceExecution(evidence, manifest) : verifyExecutionEvidence(evidence, manifest);
}

/** Separate admin and worker route boundaries; callers supply the existing server-side admin authorizer. */
export async function registerQualityRoutes(app: FastifyInstance, options: Options): Promise<void> {
  if (!/^[a-f0-9]{64}$/.test(options.workerCredentialHash)) throw new Error('Worker credential SHA-256 is required');
  await mkdir(resolve(options.artifactDirectory), { recursive: true });
  const artifactRoot = await realpath(resolve(options.artifactDirectory));
  const evidenceRoot = resolve(options.evidenceDirectory);
  const workerDigest = Buffer.from(options.workerCredentialHash, 'hex');
  const registry = options.registry ?? defaultRegistry();
  const publicRun = (driver: PgDriver, row: Row) => renderRun(driver, row, artifactRoot);
  type Handler = (request: FastifyRequest, reply: FastifyReply, actor: string) => Promise<unknown>;
  const wrap = (worker: boolean, handler: Handler) => async (request: FastifyRequest, reply: FastifyReply) => {
    try {
      let actor = '';
      if (worker) {
        const header = request.headers.authorization;
        const token = typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : '';
        if (!token || !timingSafeEqual(Buffer.from(sha(token), 'hex'), workerDigest)) fail(401, 'UNAUTHORIZED', 'Worker credential required');
      } else actor = (await options.authorizeConsole(request)).userId;
      return await handler(request, reply, actor);
    } catch (error) {
      if (error instanceof HttpError || error instanceof CommandError) return reply.code(error.statusCode).send({ code: error.code, message: error.message });
      const status = object(error) && typeof error.statusCode === 'number' ? error.statusCode : object(error) && typeof error.status === 'number' ? error.status : 500;
      return reply.code(status >= 400 && status < 500 ? status : 500).send({ code: status === 401 ? 'UNAUTHORIZED' : status === 403 ? 'FORBIDDEN' : 'QUALITY_ERROR', message: status === 401 ? 'Authentication required' : status === 403 ? 'Permission denied' : 'Quality operation failed' });
    }
  };
  const admin = (handler: Handler) => wrap(false, handler), worker = (handler: Handler) => wrap(true, handler);
  const prefix = '/api/v1/admin/quality';
  const page = <T extends { id: string }>(items: readonly T[], params: Record<string, unknown>) => {
    if (params.cursor !== undefined && (typeof params.cursor !== 'string' || params.cursor.length > 120)) fail(400, 'INVALID_QUERY', 'Invalid cursor');
    if (params.limit !== undefined && (typeof params.limit !== 'string' || !/^\d+$/.test(params.limit) || Number(params.limit) < 1 || Number(params.limit) > 100)) fail(400, 'INVALID_QUERY', 'Invalid page size');
    const limit = Number(params.limit ?? 50), index = params.cursor === undefined ? -1 : items.findIndex(item => item.id === params.cursor);
    if (params.cursor !== undefined && index < 0) fail(400, 'INVALID_QUERY', 'Invalid cursor');
    const selected = items.slice(index + 1, index + 1 + limit);
    return { items: selected, nextCursor: index + 1 + limit < items.length ? selected[selected.length - 1]?.id ?? null : null };
  };
  app.get(`${prefix}/catalog`, admin(async (request, reply) => {
    const params = request.query as Record<string, unknown>;
    if (Object.keys(params).some(key => !['matched', 'matchedTechnique'].includes(key)) ||
        (params.matched !== undefined && params.matched !== 'deferred') ||
        (params.matchedTechnique !== undefined && (typeof params.matchedTechnique !== 'string' || !params.matchedTechnique || params.matchedTechnique.length > 200)) ||
        (params.matched !== undefined && params.matchedTechnique !== undefined)) fail(400, 'INVALID_QUERY', 'Invalid catalog filter');
    const deferred = params.matched === 'deferred';
    const selected = params.matchedTechnique as string | undefined;
    if (selected && !registry.catalog.techniques.some(item => item.id === selected)) fail(404, 'NOT_FOUND', 'Technique not found');
    const [runs, records] = await Promise.all([
      db(options.driver, `SELECT r.id,r.state,r.manifest,f.sha256 AS final_sha256,f.size_bytes AS final_size_bytes FROM quality.runs r LEFT JOIN quality.artifacts f ON f.run_id=r.id AND f.attempt=r.attempt AND f.name='environment-final.json' WHERE EXISTS (SELECT 1 FROM quality.case_results c WHERE c.run_id=r.id AND c.attempt=r.attempt)`),
      db(options.driver, `SELECT c.run_id,c.case_id,c.status,c.artifact_id,a.sha256,a.size_bytes FROM quality.case_results c JOIN quality.runs r ON r.id=c.run_id AND r.attempt=c.attempt LEFT JOIN quality.artifacts a ON a.id=c.artifact_id`),
    ]);
    const runById = new Map(runs.map(run => [str(run.id), run]));
    const observed = new Map<string, { executed: number; matched: number; blocked: number }>();
    const finalProofs = new Map<string, boolean>();
    for (const record of records) {
      // A switched-away browser no longer needs large proof files read and parsed.
      if (request.raw.aborted || reply.raw.destroyed) return reply;
      const run = runById.get(str(record.run_id)); if (!run) continue;
      const manifest = json<Body>(run.manifest), specs = Array.isArray(manifest.caseSpecs) ? manifest.caseSpecs as RegisteredCase[] : registry.cases;
      const item = specs.find(value => value.id === record.case_id);
      if (!item) continue;
      let matched = false;
      if (!deferred && (!selected || item.techniqueIds.includes(selected)) && record.status === 'MATCH' && record.artifact_id && run.state === 'COMPLETED') {
        const runId = str(record.run_id);
        let finalVerified = finalProofs.get(runId);
        if (finalVerified === undefined) {
          try { finalVerified = !!run.final_sha256 && verifyFinalEvidence(await readArtifact(artifactRoot, { sha256: run.final_sha256, size_bytes: run.final_size_bytes }), manifest); } catch { finalVerified = false; }
          finalProofs.set(runId, finalVerified);
        }
        try { matched = finalVerified && validEvidence(await readArtifact(artifactRoot, record), str(record.case_id), 'MATCH', manifest); } catch { matched = false; }
      }
      for (const technique of item.techniqueIds) {
        const counts = observed.get(technique) ?? { executed: 0, matched: 0, blocked: 0 };
        if (['MATCH', 'MISMATCH', 'ERROR', 'FLAKY'].includes(str(record.status))) counts.executed++;
        if (matched) counts.matched++;
        if (['BLOCKED', 'UNSUPPORTED'].includes(str(record.status))) counts.blocked++;
        observed.set(technique, counts);
      }
    }
    const techniques = registry.catalog.techniques.map(technique => {
      const counts = observed.get(technique.id) ?? { executed: 0, matched: 0, blocked: 0 };
      return { ...technique, suiteIds: registry.suites.filter(suite => suite.techniqueIds.includes(technique.id)).map(suite => suite.id), registered: registry.cases.filter(item => item.techniqueIds.includes(technique.id)).length, ...counts, matched: deferred || (selected && selected !== technique.id) ? null : counts.matched, note: [typeof technique.note === 'string' ? technique.note : '', '已登记数量与实际执行结果分别统计；匹配数要求运行后指纹与原始证据仍可核验。'].filter(Boolean).join(' ') };
    });
    return { revision: registry.catalog.revision, techniques, sourceCounts: registry.catalog.sourceCounts, suiteCount: registry.suites.length, caseCount: registry.cases.length, note: registry.catalog.note };
  }));
  app.get(`${prefix}/assessment`, admin(async request => {
    const params = request.query as Record<string, unknown>;
    if (Object.keys(params).some(key => key !== 'techniqueId') || typeof params.techniqueId !== 'string' || !params.techniqueId || params.techniqueId.length > 200) fail(400, 'INVALID_QUERY', 'A registered technique is required');
    const techniqueId = params.techniqueId as string;
    if (!registry.catalog.techniques.some(item => item.id === techniqueId)) fail(404, 'NOT_FOUND', 'Technique not found');
    const required = registry.cases.filter(item => item.testLayer === 'ALGORITHM' && item.techniqueIds.includes(techniqueId));
    let latest: AssessmentRun | null = null;
    if (required.length) {
      // Use the latest related run even if it is partial or unfinished; never cherry-pick an older pass.
      const row = await one(options.driver, `SELECT * FROM quality.runs WHERE environment_id='local-india' AND case_ids ?| ARRAY(SELECT jsonb_array_elements_text($1::jsonb)) ORDER BY created_at DESC,id DESC LIMIT 1`, [JSON.stringify(required.map(item => item.id))]);
      if (row) {
        const manifest = json<Body>(row.manifest);
        const frozen = Array.isArray(manifest.caseSpecs) ? manifest.caseSpecs as Body[] : [];
        const specsMatch = required.every(item => frozen.some(spec => spec.id === item.id && strictEqual(spec, item)));
        const final = await one(options.driver, `SELECT * FROM quality.artifacts WHERE run_id=$1 AND attempt=$2 AND name='environment-final.json'`, [str(row.id), Number(row.attempt)]);
        let finalVerified = false;
        try { finalVerified = !!final && verifyFinalEvidence(await readArtifact(artifactRoot, final), manifest); } catch { /* missing or altered proof */ }
        const rows = await db(options.driver, `SELECT c.*,a.sha256,a.size_bytes FROM quality.case_results c LEFT JOIN quality.artifacts a ON a.id=c.artifact_id WHERE c.run_id=$1 AND c.attempt=$2`, [str(row.id), Number(row.attempt)]);
        const records: AssessmentRun['records'] = await Promise.all(rows.filter(item => required.some(test => test.id === item.case_id)).map(async item => {
          let evidenceVerified = false;
          if (item.artifact_id && ['MATCH', 'MISMATCH'].includes(str(item.status))) {
            try { evidenceVerified = validEvidence(await readArtifact(artifactRoot, item), str(item.case_id), str(item.status), manifest); } catch { /* missing or altered proof */ }
          }
          return { caseId: str(item.case_id), status: str(item.status) as CaseStatus, reason: item.reason == null ? null : str(item.reason), evidenceVerified };
        }));
        latest = { id: str(row.id), state: str(row.state), catalogRevision: typeof manifest.catalogRevision === 'string' ? manifest.catalogRevision : null,
          specsMatch, finalVerified, referenceVersion: row.reference_version == null ? null : str(row.reference_version), candidateVersion: row.candidate_version == null ? null : str(row.candidate_version),
          createdAt: date(row.created_at), finishedAt: date(row.finished_at), records };
      }
    }
    const workspaceRuns = await Promise.all((['WEB', 'RUST'] as const).map(async layer => {
      const candidates = registry.cases.filter(item => item.testLayer === layer && item.techniqueIds.includes(techniqueId));
      if (!candidates.length) return null;
      // The most recent related run may be partial, queued, cancelled, or stale; don't fall back to an older result.
      const row = await one(options.driver, `SELECT * FROM quality.runs WHERE environment_id='local-workspace' AND case_ids ?| ARRAY(SELECT jsonb_array_elements_text($1::jsonb)) ORDER BY created_at DESC,id DESC LIMIT 1`, [JSON.stringify(candidates.map(item => item.id))]);
      if (!row) return null;
      const manifest = json<Body>(row.manifest), frozen = Array.isArray(manifest.caseSpecs) ? manifest.caseSpecs as Body[] : [];
      const plannedIds = new Set(json<string[]>(row.case_ids));
      const planned = candidates.filter(item => plannedIds.has(item.id));
      const final = await one(options.driver, `SELECT * FROM quality.artifacts WHERE run_id=$1 AND attempt=$2 AND name='environment-final.json'`, [str(row.id), Number(row.attempt)]);
      let finalVerified = false;
      try { finalVerified = !!final && verifyFinalEvidence(await readArtifact(artifactRoot, final), manifest); } catch { /* missing or altered proof */ }
      const rows = await db(options.driver, `SELECT c.*,a.sha256,a.size_bytes FROM quality.case_results c LEFT JOIN quality.artifacts a ON a.id=c.artifact_id WHERE c.run_id=$1 AND c.attempt=$2`, [str(row.id), Number(row.attempt)]);
      const byId = new Map(rows.map(item => [str(item.case_id), item]));
      const cases = await Promise.all(planned.slice(0, 10).map(async item => {
        const record = byId.get(item.id); let evidenceVerified = false;
        if (record?.artifact_id && ['MATCH', 'MISMATCH'].includes(str(record.status)) && row.state === 'COMPLETED' && manifest.catalogRevision === registry.catalog.revision && finalVerified && frozen.some(spec => spec.id === item.id && strictEqual(spec, item))) {
          try { evidenceVerified = validEvidence(await readArtifact(artifactRoot, record), item.id, str(record.status), manifest); } catch { /* missing or altered proof */ }
        }
        return { id: item.id, label: item.label, sourcePath: item.sourcePath ?? item.sourcePaths[0] ?? '', status: record ? str(record.status) as CaseStatus : null, reason: record?.reason == null ? null : str(record.reason), evidenceVerified };
      }));
      return { run: { id: str(row.id), state: str(row.state), catalogRevision: typeof manifest.catalogRevision === 'string' ? manifest.catalogRevision : null, finalVerified, createdAt: date(row.created_at), finishedAt: date(row.finished_at) }, planned: planned.length, completed: planned.filter(item => byId.has(item.id)).length, cases };
    }));
    return { ...assessTechnique({ techniqueId, catalogRevision: registry.catalog.revision, cases: registry.cases, latest }), workspaceRuns: { web: workspaceRuns[0], rust: workspaceRuns[1] } };
  }));
  app.get(`${prefix}/suites`, admin(async () => registry.suites.map(({ caseIds, ...suite }) => ({ ...suite, caseCount: caseIds.length }))));
  app.get(`${prefix}/suites/:id/cases`, admin(async request => {
    const params = request.query as Record<string, unknown>, id = checkedId((request.params as { id: string }).id);
    if (Object.keys(params).some(key => !['cursor', 'limit', 'search'].includes(key)) || (params.search !== undefined && (typeof params.search !== 'string' || params.search.length > 120))) fail(400, 'INVALID_QUERY', 'Invalid case filter');
    const suite = registry.suites.find(item => item.id === id); if (!suite) fail(404, 'NOT_FOUND', 'Suite not found');
    const search = str(params.search).toLowerCase();
    const cases = suite!.caseIds.map(caseId => registry.cases.find(item => item.id === caseId)).filter((item): item is RegisteredCase => !!item && (!search || `${item.id} ${item.label} ${item.sourcePaths.join(' ')}`.toLowerCase().includes(search)));
    return page(cases.map(({ id: caseId, label, testLayer, techniqueIds, sourcePaths, blockers, mappingBasis }) => ({ id: caseId, label, testLayer, techniqueIds, sourcePaths, blockers, mappingBasis })), params);
  }));
  app.get(`${prefix}/sources`, admin(async request => {
    const params = request.query as Record<string, unknown>;
    if (Object.keys(params).some(key => !['cursor', 'limit', 'search', 'techniqueId', 'sourceKind'].includes(key)) || ['search', 'techniqueId', 'sourceKind'].some(key => params[key] !== undefined && (typeof params[key] !== 'string' || str(params[key]).length > 200))) fail(400, 'INVALID_QUERY', 'Invalid source filter');
    const search = str(params.search).toLowerCase();
    const items = registry.catalog.sources.filter(item => (!params.techniqueId || item.techniqueIds.includes(str(params.techniqueId))) && (!params.sourceKind || item.sourceKind === params.sourceKind) && (!search || `${item.id} ${item.sourcePath}`.toLowerCase().includes(search)));
    return page(items, params);
  }));
  app.get(`${prefix}/environments`, admin(async () => {
    await sweep(options.driver);
    return Promise.all([{ id: 'local-india', name: '本机双端算法' }, { id: 'local-workspace', name: '本机工作区' }].map(async environment => {
      const status = await workerState(options.driver, environment.id);
      const unresolved = await one(options.driver, `SELECT id FROM quality.runs r WHERE environment_id=$1 AND reason IN($2,$3) AND NOT EXISTS(SELECT 1 FROM quality.stop_confirmations s WHERE s.run_id=r.id) LIMIT 1`, [environment.id, expiredReason, interruptedReason]);
      return { ...environment, configured: status.ready && !unresolved, referenceVersion: status.row?.reference_version ?? null, candidateVersion: status.row?.candidate_version ?? null, blockers: unresolved ? [...status.blockers, '旧执行进程尚未确认停止。'] : status.blockers };
    }));
  }));
  const readHistory = async () => {
    let sha256 = '', caseCount = 0, subjectCount = 0, menuValueCount = 0;
    const groups = new Map<string, number>();
    const missingEvidence = ['历史原始参考响应', '历史原始候选响应', '历史构建与依赖指纹'];
    try {
      const bytes = await readFile(join(evidenceRoot, '2026-11-12-india-options-results.json'));
      const manifest = JSON.parse(await readFile(join(evidenceRoot, 'source-manifest.json'), 'utf8')) as { files: { file: string; sha256: string }[] };
      sha256 = sha(bytes); const entry = manifest.files.find(item => item.file === '2026-11-12-india-options-results.json');
      if (!entry || entry.sha256 !== sha256) throw new Error('Historical evidence hash mismatch');
      const report = JSON.parse(bytes.toString('utf8')) as { cases: number; rows: { group: string }[] };
      if (!Array.isArray(report.rows) || report.cases !== report.rows.length) throw new Error('Historical evidence incomplete');
      caseCount = report.cases; menuValueCount = report.rows.filter(item => item.group !== 'baseline').length;
      for (const row of report.rows) if (typeof row.group === 'string') groups.set(row.group, (groups.get(row.group) ?? 0) + 1);
      try {
        const name = '2026-11-12-india-options-current-reference-audit-zh.md', summary = await readFile(join(evidenceRoot, name));
        const source = manifest.files.find(item => item.file === name);
        if (!source || source.sha256 !== sha(summary) || !summary.toString('utf8').includes('一个命例')) throw new Error('Historical scope unavailable');
        subjectCount = caseCount > 0 ? 1 : 0;
      } catch { missingEvidence.push('历史范围报告缺失或来源哈希不匹配'); }
    } catch { missingEvidence.push('历史结果文件或来源哈希缺失/不匹配'); sha256 = ''; }
    const catalog: [string, string, number][] = [['baseline', '默认基准', 1], ['house', '分宫制', 0], ['ayanamsa', '岁差制', 0], ['varga', '默认分盘', 9], ['dasha', '大运体系', 4], ['seed', '大运起算点', 1], ['year', '年长', 0], ['variant', '大运流派细项', 1], ['node', '交点类型', 0], ['varga_variant', '分盘流派', 1], ['karaka', '卡拉卡', 0], ['yuddha', '星曜战', 0], ['composite', '组合参数样例', 1]];
    const coverage = catalog.map(([id, name, registered]) => ({ id, name, registered, historicalExecuted: groups.get(id) ?? 0, browserVerified: null, subjectCount: (groups.get(id) ?? 0) > 0 ? subjectCount : 0, note: '已登记为新套件样例数；历史数来自单一合成命例，缺少原始响应和构建指纹。' }));
    return { history: { source: '2026-11-12-india-options-results.json', caseCount, subjectCount, menuValueCount, importedAt: null, sha256, missingEvidence }, coverage };
  };
  app.get(`${prefix}/history`, admin(async () => readHistory()));
  app.get(`${prefix}/summary`, admin(async () => {
    await sweep(options.driver);
    const [history, status, latest] = await Promise.all([readHistory(), workerState(options.driver), db(options.driver, 'SELECT * FROM quality.runs ORDER BY created_at DESC, id DESC LIMIT 10')]);
    return { ...history, latestRuns: await Promise.all(latest.map(row => publicRun(options.driver, row))), worker: { id: status.row?.id ?? null, online: status.online, lastSeenAt: date(status.row?.last_seen_at), capabilities: status.row ? json<string[]>(status.row.capabilities) : [] } };
  }));
  app.post(`${prefix}/runs/preflight`, admin(async request => { await sweep(options.driver); return preflight(options.driver, bodyOf(request), registry); }));
  app.post(`${prefix}/runs`, admin(async (request, reply, actor) => {
    await sweep(options.driver);
    const key=keyOf(request),body=bodyOf(request); checkDraftShape(body);
    const prior=await one(options.driver,'SELECT case_ids FROM quality.runs WHERE actor_id=$1 AND idempotency_key=$2',[actor,key]);
    const caseIds = body.caseIds === undefined ? (prior ? json<string[]>(prior.case_ids) : [...(registry.suites.find(item => item.id === body.suiteId)?.caseIds ?? [])]) : body.caseIds as string[];
    const environmentId=str(body.environmentId), commandBody={suiteId:body.suiteId,environmentId,caseIds,catalogRevision:body.catalogRevision ?? null,preflightHash:body.preflightHash ?? null};
    const compatibilityBodies=body.catalogRevision === undefined && body.preflightHash === undefined ? [{suiteId:body.suiteId,environmentId,caseIds}] : [];
    const command:QualityCommand={actor,key,operation:'RUN_CREATE',target:environmentId,environmentId,body:commandBody,compatibilityBodies,requestId:request.id};
    const result=await qualityCommand(options.driver,command,async tx=>{
      const {suite}=draftInfo(body,registry);
      const legacy = SUITES.some(item => item.id === suite.id) && suite.environmentId === 'local-india' && body.catalogRevision === undefined && body.preflightHash === undefined;
      if (!legacy && (body.catalogRevision !== registry.catalog.revision || typeof body.preflightHash !== 'string')) fail(409, 'PREFLIGHT_REQUIRED', '请先按当前目录重新预检');
      const plan=await preflight(tx,body,registry);if(!legacy && body.preflightHash!==plan.preflightHash)fail(409,'PREFLIGHT_CHANGED','预检状态已变化，请重新预检');
      if(!plan.ready)fail(409,'PREFLIGHT_BLOCKED',plan.blockers.join(' '));
      const id=randomUUID(),requestHash=hashJson(command.body);
      await db(tx,`INSERT INTO quality.runs(id,suite_id,suite_name,environment_id,state,gate,manifest,case_ids,actor_id,idempotency_key,request_hash,reference_version,candidate_version) VALUES($1,$2,$3,$4,'QUEUED','INCOMPLETE',$5::jsonb,$6::jsonb,$7,$8,$9,$10,$11)`,[id,suite.id,suite.name,suite.environmentId,JSON.stringify({...plan.manifest,preflightHash:plan.preflightHash}),JSON.stringify(caseIds),actor,key,requestHash,str(plan.manifest.referenceVersion),str(plan.manifest.candidateVersion)]);
      const created=await publicRun(tx,await runRow(tx,id));
      await auditQualityCommand(tx,command,'RUN_CREATED',id,'管理员创建已登记的测试计划',null,created);
      return created;
    });
    reply.code(201);return result;
  }));
  app.get(`${prefix}/runs`, admin(async request => {
    await sweep(options.driver); const params = request.query as Record<string, unknown>;
    if (Object.keys(params).some(key => !['cursor', 'status', 'search', 'limit', 'suiteId', 'techniqueId', 'testLayer'].includes(key))) fail(400, 'INVALID_QUERY', 'Unsupported run filter');
    const values: (string | number | boolean | null)[] = [], conditions: string[] = [];
    if (params.cursor !== undefined) { values.push(checkedUuid(params.cursor)); conditions.push(`(created_at,id)<(SELECT created_at,id FROM quality.runs WHERE id=$${values.length})`); }
    if (params.status !== undefined) { if (typeof params.status !== 'string' || !['QUEUED','PREFLIGHT','RUNNING','CANCELLING','COMPLETED','CANCELLED','FAILED','BLOCKED'].includes(params.status)) fail(400, 'INVALID_QUERY', 'Invalid run status'); values.push(params.status as string); conditions.push(`state=$${values.length}`); }
    if (params.search !== undefined) { if (typeof params.search !== 'string' || params.search.length > 120) fail(400, 'INVALID_QUERY', 'Invalid search'); values.push(params.search as string); conditions.push(`(position(lower($${values.length}) in lower(suite_name))>0 OR position(lower($${values.length}) in lower(id::text))>0 OR position(lower($${values.length}) in lower(environment_id))>0)`); }
    if (params.suiteId !== undefined) { values.push(checkedId(params.suiteId)); conditions.push(`suite_id=$${values.length}`); }
    if (params.techniqueId !== undefined) { if (typeof params.techniqueId !== 'string' || params.techniqueId.length > 200) fail(400, 'INVALID_QUERY', 'Invalid technique'); values.push(params.techniqueId as string); conditions.push(`manifest->'techniqueIds' ? $${values.length}`); }
    if (params.testLayer !== undefined) { if (typeof params.testLayer !== 'string' || !['ALGORITHM','GOLDEN','WEB','RUST','MIXED'].includes(params.testLayer)) fail(400, 'INVALID_QUERY', 'Invalid test layer'); values.push(params.testLayer as string); conditions.push(`(COALESCE(manifest->>'testLayer','ALGORITHM')=$${values.length} OR EXISTS (SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(manifest->'caseSpecs')='array' THEN manifest->'caseSpecs' ELSE '[]'::jsonb END) AS item WHERE item->>'testLayer'=$${values.length}))`); }
    let limit = 50;
    if (params.limit !== undefined) { if (typeof params.limit !== 'string' || !/^\d+$/.test(params.limit) || Number(params.limit) < 1 || Number(params.limit) > 100) fail(400, 'INVALID_QUERY', 'Invalid page size'); limit = Number(params.limit); }
    values.push(limit + 1); const rows = await db(options.driver, `SELECT * FROM quality.runs ${conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''} ORDER BY created_at DESC,id DESC LIMIT $${values.length}`, values);
    return { items: await Promise.all(rows.slice(0, limit).map(row => publicRun(options.driver, row))), nextCursor: rows.length > limit ? str(rows[limit - 1]?.id) : null };
  }));
  app.get(`${prefix}/runs/:id`, admin(async request => {
    await sweep(options.driver); const run = await runRow(options.driver, checkedUuid((request.params as { id: string }).id)), rows = await results(options.driver, run);
    const cases = rows.map(row => ({ caseId: str(row.case_id), label: str(row.label), status: str(row.status), reason: row.reason, durationMs: Number(row.duration_ms) }));
    if (run.state === 'CANCELLED') for (const caseId of json<string[]>(run.case_ids)) if (!rows.some(row => row.case_id === caseId)) cases.push({ caseId, label: caseId, status: 'CANCELLED', reason: '运行取消前未执行', durationMs: 0 });
    const finalArtifact = await one(options.driver, `SELECT id,name,sha256,size_bytes FROM quality.artifacts WHERE run_id=$1 AND attempt=$2 AND name='environment-final.json'`, [str(run.id), Number(run.attempt)]);
    return { ...await publicRun(options.driver, run), cases, manifest: { ...json<Body>(run.manifest), finalEvidence: finalArtifact ? { id: finalArtifact.id, name: finalArtifact.name, sha256: finalArtifact.sha256, sizeBytes: Number(finalArtifact.size_bytes) } : null } };
  }));
  app.get(`${prefix}/runs/:id/cases/:caseId`, admin(async request => {
    const params = request.params as { id: string; caseId: string }, run = await runRow(options.driver, checkedUuid(params.id)); checkedId(params.caseId);
    const item = await one(options.driver, 'SELECT * FROM quality.case_results WHERE run_id=$1 AND attempt=$2 AND case_id=$3', [str(run.id), Number(run.attempt), params.caseId]);
    if (!item) {
      if (run.state === 'CANCELLED' && json<string[]>(run.case_ids).includes(params.caseId)) return { caseId: params.caseId, label: params.caseId, status: 'CANCELLED', reason: '运行取消前未执行', input: null, reference: null, candidate: null, diffs: [], strictDiffs: [], artifacts: [], durationMs: 0, comparisonProfile: 'strict-v1' };
      fail(404, 'NOT_FOUND', 'Case result not found');
    }
    const artifact = item!.artifact_id ? await one(options.driver, 'SELECT * FROM quality.artifacts WHERE id=$1', [str(item!.artifact_id)]) : undefined;
    let evidence: Body | null = null; if (artifact) try { evidence = await readArtifact(artifactRoot, artifact); } catch { /* Report missing evidence; never invent it. */ }
    const manifest = json<Body>(run.manifest), spec = Array.isArray(manifest.caseSpecs) ? (manifest.caseSpecs as Body[]).find(value => value.id === params.caseId) : undefined;
    const decoded = evidence?.evidenceSchema === 'algorithm-evidence-v1' && spec ? decodeAlgorithmSides(evidence, spec) : null;
    const assertions = evidence && spec && evidence.schema === 'quality-workspace-v1' ? analyzeWorkspaceEvidence(evidence, spec, manifest) : null;
    return { caseId: item!.case_id, label: item!.label, status: item!.status, reason: item!.reason, input: evidence?.input ?? null, reference: decoded ? decoded.reference : evidence?.reference ?? null, candidate: decoded ? decoded.candidate : evidence?.candidate ?? null, ...(decoded ? { resultAvailability: decoded.resultAvailability } : {}), diffs: evidence?.diffs ?? [], strictDiffs: evidence?.strictDiffs ?? [], artifacts: artifact ? [{ id: artifact.id, name: artifact.name, mediaType: artifact.media_type, sha256: artifact.sha256, sizeBytes: Number(artifact.size_bytes), available: evidence !== null }] : [], evidenceAvailable: evidence !== null, testLayer: spec?.testLayer ?? 'ALGORITHM', assertionCounts: assertions?.counts, sourcePaths: spec?.sourcePaths ?? [], durationMs: Number(item!.duration_ms), comparisonProfile: item!.comparison_profile };
  }));
  app.get(`${prefix}/runs/:id/artifacts/:artifactId`, admin(async (request, reply) => {
    const params = request.params as { id: string; artifactId: string }, id = checkedUuid(params.id), artifactId = checkedUuid(params.artifactId);
    const artifact = await one(options.driver, 'SELECT * FROM quality.artifacts WHERE id=$1 AND run_id=$2', [artifactId, id]);
    if (!artifact) fail(404, 'NOT_FOUND', 'Evidence not found');
    let data: Buffer; try { data = await safeFile(artifactRoot, str(artifact!.sha256)); if (data.length !== Number(artifact!.size_bytes)) throw new Error('Size mismatch'); } catch { fail(404, 'EVIDENCE_UNAVAILABLE', 'Evidence is missing or failed verification'); }
    reply.header('Content-Disposition', 'attachment; filename="evidence.json"').header('X-Content-Type-Options', 'nosniff').header('X-Content-SHA256', str(artifact!.sha256)).header('Access-Control-Expose-Headers', 'X-Content-SHA256, Content-Disposition').type('application/json');
    return reply.send(data!);
  }));
  app.post(`${prefix}/runs/:id/cancel`, admin(async (request,_reply,actor) => {
    const key=keyOf(request),id=checkedUuid((request.params as {id:string}).id),body=bodyOf(request);
    if(Object.keys(body).length)fail(400,'INVALID_INPUT','取消操作不接受额外参数');
    const environmentId=str((await runRow(options.driver,id)).environment_id);
    const command:QualityCommand={actor,key,operation:'RUN_CANCEL',target:id,body:{},requestId:request.id,environmentId};
    return qualityCommand(options.driver,command,async tx=>{
      const run=await runRow(tx,id,true),before={state:run.state,gate:run.gate,reason:run.reason};
      if(run.state==='QUEUED'||run.state==='PREFLIGHT')await db(tx,`UPDATE quality.runs SET state='CANCELLED',gate='INCOMPLETE',reason='管理员已取消',finished_at=now() WHERE id=$1`,[id]);
      else if(run.state==='RUNNING')await db(tx,`UPDATE quality.runs SET state='CANCELLING',gate='INCOMPLETE',reason='正在取消' WHERE id=$1`,[id]);
      const after=await publicRun(tx,await runRow(tx,id));
      await auditQualityCommand(tx,command,'RUN_CANCELLED',id,'管理员请求取消测试；完成结果保留，未完成结果不计为通过',before,after);
      return after;
    });
  }));
  app.post(`${prefix}/runs/:id/retry`, admin(async (request, reply, actor) => {
    await sweep(options.driver);
    const id=checkedUuid((request.params as {id:string}).id),key=keyOf(request),body=bodyOf(request);
    if(Object.keys(body).some(name=>name!=='confirmedStopped')||(body.confirmedStopped!==undefined&&typeof body.confirmedStopped!=='boolean'))fail(400,'INVALID_INPUT','重试参数无效');
    const environmentId=str((await runRow(options.driver,id)).environment_id);
    const command:QualityCommand={actor,key,operation:'RUN_RETRY',target:id,body:{confirmedStopped:body.confirmedStopped===true},requestId:request.id,environmentId};
    const result=await qualityCommand(options.driver,command,async tx=>{
      const prior=await runRow(tx,id,true);
      if(['QUEUED','PREFLIGHT','RUNNING','CANCELLING'].includes(str(prior.state)))fail(409,'RUN_ACTIVE','原运行尚未结束');
      const isolated=prior.reason===expiredReason||prior.reason===interruptedReason;
      const confirmed=await one(tx,'SELECT run_id FROM quality.stop_confirmations WHERE run_id=$1',[id]);
      if(isolated&&!confirmed){
        if(body.confirmedStopped!==true)fail(409,'STOP_CONFIRMATION_REQUIRED','请确认旧执行器及参考端、候选端的先前计算均已结束');
        const reason='管理员确认旧执行器已停止，参考端与候选端先前计算均已结束';
        await db(tx,'INSERT INTO quality.stop_confirmations(run_id,actor_id,request_id,reason) VALUES($1,$2,$3,$4)',[id,actor,request.id,reason]);
        await auditQualityCommand(tx,command,'EXECUTION_STOP_CONFIRMED',id,reason,{state:prior.state,gate:prior.gate,reason:prior.reason},{confirmedStopped:true});
      }
      const priorManifest=json<Body>(prior.manifest);
      if(priorManifest.catalogRevision && priorManifest.catalogRevision!==registry.catalog.revision)return {blocked:{code:'CATALOG_CHANGED',message:'目录已变化；请创建新的运行'}};
      const plan=await preflight(tx,{suiteId:prior.suite_id,environmentId:prior.environment_id,caseIds:json(prior.case_ids),...(priorManifest.catalogCapability ? {catalogRevision:registry.catalog.revision} : {})},registry);
      if(!plan.ready)return {blocked:{code:'PREFLIGHT_BLOCKED',message:plan.blockers.join(' ')}};
      if(prior.reference_version!==plan.manifest.referenceVersion||prior.candidate_version!==plan.manifest.candidateVersion)return {blocked:{code:'BLOCKED_VERSION',message:'原版本不可用；请为不同版本创建新运行'}};
      if(priorManifest.caseSpecs && !strictEqual(priorManifest.caseSpecs,plan.manifest.caseSpecs))return {blocked:{code:'CATALOG_CHANGED',message:'冻结用例已变化；请创建新的运行'}};
      const next=randomUUID(),requestHash=hashJson({retryOf:id,confirmedStopped:body.confirmedStopped===true});
      await db(tx,`INSERT INTO quality.runs(id,suite_id,suite_name,environment_id,state,gate,manifest,case_ids,actor_id,idempotency_key,request_hash,retry_of,reference_version,candidate_version) VALUES($1,$2,$3,$4,'QUEUED','INCOMPLETE',$5::jsonb,$6::jsonb,$7,$8,$9,$10,$11,$12)`,[next,str(prior.suite_id),str(prior.suite_name),str(prior.environment_id),JSON.stringify({...plan.manifest,retryOf:id}),JSON.stringify(json(prior.case_ids)),actor,key,requestHash,id,str(plan.manifest.referenceVersion),str(plan.manifest.candidateVersion)]);
      const created=await publicRun(tx,await runRow(tx,next));
      await auditQualityCommand(tx,command,'RUN_RETRIED',next,'管理员按冻结计划重试；原始运行证据保持不变',{retryOf:id},created);
      return created;
    },result=>!('blocked' in result));
    if('blocked' in result&&result.blocked)fail(409,result.blocked.code,result.blocked.message);
    reply.code(201);return result;
  }));

  const agent = '/api/v1/quality-agent';
  app.post(`${agent}/heartbeat`, worker(async request => {
    const body = bodyOf(request), id = checkedId(body.workerId);
    if (!['local-india', 'local-workspace'].includes(str(body.environmentId)) || typeof body.ready !== 'boolean' || !Array.isArray(body.capabilities) || !body.capabilities.every(v => typeof v === 'string' && identifier.test(v)) || !Array.isArray(body.blockers) || !body.blockers.every(v => typeof v === 'string' && v.length <= 200) || (body.referenceVersion !== null && typeof body.referenceVersion !== 'string') || (body.candidateVersion !== null && typeof body.candidateVersion !== 'string')) fail(400, 'INVALID_INPUT', 'Invalid worker heartbeat');
    if ((typeof body.referenceVersion === 'string' && body.referenceVersion.length > 200) || (typeof body.candidateVersion === 'string' && body.candidateVersion.length > 200)) fail(400, 'INVALID_INPUT', 'Invalid build fingerprint');
    await sweep(options.driver);
    await options.driver.withTransaction(async tx => {
      const environment = str(body.environmentId);
      await db(tx, `SELECT pg_advisory_xact_lock(hashtext('quality:' || $1))`, [environment]);
      const other = await one(tx, `SELECT id FROM quality.workers WHERE environment_id=$1 AND id<>$2 AND last_seen_at > now()-interval '45 seconds' LIMIT 1`, [environment, id]);
      const active = await one(tx, `SELECT a.run_id FROM quality.attempts a JOIN quality.runs r ON r.id=a.run_id WHERE r.environment_id=$1 AND a.state='RUNNING' AND a.worker_id<>$2 LIMIT 1`, [environment, id]);
      const unresolved = await one(tx, `SELECT id FROM quality.runs r WHERE environment_id=$1 AND reason IN($2,$3) AND NOT EXISTS(SELECT 1 FROM quality.stop_confirmations s WHERE s.run_id=r.id) LIMIT 1`, [environment, expiredReason, interruptedReason]);
      if (other || active || (unresolved && body.ready === true)) fail(409, 'ENVIRONMENT_BUSY', 'Another or unconfirmed worker owns this environment');
      const saved = await db(tx, `INSERT INTO quality.workers(id,environment_id,last_seen_at,ready,reference_version,candidate_version,capabilities,blockers) VALUES($1,$2,now(),$3,$4,$5,$6::jsonb,$7::jsonb) ON CONFLICT(id) DO UPDATE SET last_seen_at=now(),ready=EXCLUDED.ready,reference_version=EXCLUDED.reference_version,candidate_version=EXCLUDED.candidate_version,capabilities=EXCLUDED.capabilities,blockers=EXCLUDED.blockers WHERE quality.workers.environment_id=EXCLUDED.environment_id RETURNING id`, [id, environment, body.ready as boolean, body.referenceVersion as string | null, body.candidateVersion as string | null, JSON.stringify(body.capabilities), JSON.stringify(body.blockers)]);
      if (!saved.length) fail(409, 'WORKER_ENVIRONMENT_CONFLICT', 'Worker identity belongs to another environment');
    });
    return { ok: true };
  }));
  app.post(`${agent}/claim`, worker(async request => {
    await sweep(options.driver); const body = bodyOf(request), workerId = checkedId(body.workerId);
    if (!['local-india', 'local-workspace'].includes(str(body.environmentId))) fail(400, 'INVALID_INPUT', 'Unknown environment');
    return options.driver.withTransaction(async tx => {
      const environment = str(body.environmentId);
      await db(tx, `SELECT pg_advisory_xact_lock(hashtext('quality:' || $1))`, [environment]);
      const unresolved = await one(tx, `SELECT id FROM quality.runs r WHERE environment_id=$1 AND reason IN($2,$3) AND NOT EXISTS(SELECT 1 FROM quality.stop_confirmations s WHERE s.run_id=r.id) LIMIT 1`, [environment, expiredReason, interruptedReason]);
      if (unresolved) return { run: null };
      const registration = await one(tx, `SELECT * FROM quality.workers WHERE id=$1 AND environment_id=$2 AND ready=true AND last_seen_at > now()-interval '45 seconds' FOR UPDATE`, [workerId, environment]);
      if (!registration) return { run: null };
      const active = await one(tx, `SELECT a.run_id FROM quality.attempts a JOIN quality.runs r ON r.id=a.run_id WHERE r.environment_id=$1 AND a.state='RUNNING'`, [environment]);
      if (active) return { run: null };
      const queued = await db(tx, `SELECT * FROM quality.runs WHERE state='QUEUED' AND environment_id=$1 AND reference_version=$2 AND candidate_version=$3 ORDER BY created_at,id FOR UPDATE SKIP LOCKED`, [environment, str(registration.reference_version), str(registration.candidate_version)]);
      const capabilities = json<string[]>(registration.capabilities);
      const run = queued.find(item => { const manifest = json<Body>(item.manifest); const specs = Array.isArray(manifest.caseSpecs) ? manifest.caseSpecs as RegisteredCase[] : []; return (!manifest.catalogCapability || capabilities.includes(str(manifest.catalogCapability))) && specs.every(test => test.blockers.length > 0 || capabilities.includes(test.runner) || (environment === 'local-workspace' && capabilities.includes('workspace-v1') && ['vitest', 'cargo'].includes(test.runner))); });
      if (!run) return { run: null };
      const attempt = Number(run.attempt) + 1, fence = randomUUID();
      await db(tx, `INSERT INTO quality.attempts(run_id,attempt,worker_id,fence,lease_until,state) VALUES($1,$2,$3,$4,now()+interval '45 seconds','RUNNING')`, [str(run.id), attempt, workerId, fence]);
      await db(tx, `UPDATE quality.runs SET state='RUNNING',attempt=$2,started_at=COALESCE(started_at,now()) WHERE id=$1`, [str(run.id), attempt]);
      return { run: { id: str(run.id), manifest: json(run.manifest) }, attempt, fence };
    });
  }));
  app.post(`${agent}/runs/:id/heartbeat`, worker(async request => {
    const id = checkedUuid((request.params as { id: string }).id), body = bodyOf(request);
    return options.driver.withTransaction(async tx => { const run = await lease(tx, id, body, true); await db(tx, `UPDATE quality.attempts SET lease_until=now()+interval '45 seconds' WHERE run_id=$1 AND attempt=$2`, [id, Number(body.attempt)]); await db(tx, 'UPDATE quality.workers SET last_seen_at=now() WHERE id=$1', [checkedId(body.workerId)]); return { cancel: run.state === 'CANCELLING' }; });
  }));
  app.post(`${agent}/runs/:id/artifact`, { bodyLimit: 23_000_000 }, worker(async (request, reply) => {
    const id = checkedUuid((request.params as { id: string }).id), body = bodyOf(request), name = checkedId(body.name);
    if (typeof body.contentBase64 !== 'string' || typeof body.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(body.sha256)) fail(400, 'INVALID_ARTIFACT', 'Invalid evidence envelope');
    const bytes = Buffer.from(body.contentBase64 as string, 'base64');
    if (!bytes.length || bytes.length > 16_777_216 || bytes.toString('base64') !== body.contentBase64 || sha(bytes) !== body.sha256) fail(400, 'INVALID_ARTIFACT', 'Evidence hash or size invalid');
    let parsed: unknown; try { parsed = JSON.parse(bytes.toString('utf8')); } catch { fail(400, 'INVALID_ARTIFACT', 'Evidence must be JSON'); }
    if (!object(parsed) || !validTree(parsed)) fail(400, 'INVALID_ARTIFACT', 'Evidence contains invalid or sensitive fields');
    await options.driver.withTransaction(async tx => { await lease(tx, id, body); });
    const target = join(artifactRoot, `${body.sha256}.json`);
    try { const handle = await open(target, constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY | (constants.O_NOFOLLOW ?? 0), 0o600); try { await handle.writeFile(bytes); await handle.sync(); } finally { await handle.close(); } }
    catch (error) { if (!(object(error) && error.code === 'EEXIST')) throw error; const existing = await safeFile(artifactRoot, body.sha256 as string); if (!existing.equals(bytes)) fail(409, 'ARTIFACT_CONFLICT', 'Evidence hash conflict'); }
    return options.driver.withTransaction(async tx => {
      await lease(tx, id, body); const existing = await one(tx, 'SELECT * FROM quality.artifacts WHERE run_id=$1 AND attempt=$2 AND name=$3', [id, Number(body.attempt), name]);
      if (existing) { if (existing.sha256 !== body.sha256) fail(409, 'ARTIFACT_CONFLICT', 'Evidence name is immutable'); return { id: existing.id, sha256: existing.sha256 }; }
      const artifactId = randomUUID(); await db(tx, `INSERT INTO quality.artifacts(id,run_id,attempt,name,media_type,sha256,size_bytes) VALUES($1,$2,$3,$4,'application/json',$5,$6)`, [artifactId, id, Number(body.attempt), name, body.sha256 as string, bytes.length]); reply.code(201); return { id: artifactId, sha256: body.sha256 };
    });
  }));
  app.post(`${agent}/runs/:id/result`, worker(async (request, reply) => {
    const id = checkedUuid((request.params as { id: string }).id), body = bodyOf(request), caseId = checkedId(body.caseId), status = str(body.status);
    if (!['MATCH','MISMATCH','ERROR','BLOCKED','UNSUPPORTED','SKIPPED','CANCELLED','FLAKY'].includes(status) || typeof body.label !== 'string' || body.label.length > 200 || (body.reason !== undefined && body.reason !== null && (typeof body.reason !== 'string' || body.reason.length > 500)) || !Number.isInteger(body.durationMs) || Number(body.durationMs) < 0 || Number(body.durationMs) > 2_147_483_647 || !['strict-v1','assertions-v1'].includes(str(body.comparisonProfile))) fail(400, 'INVALID_RESULT', 'Invalid result');
    return options.driver.withTransaction(async tx => {
      const run = await lease(tx, id, body); if (!json<string[]>(run.case_ids).includes(caseId)) fail(400, 'INVALID_RESULT', 'Case not in run');
      const manifest = json<Body>(run.manifest);
      if (body.comparisonProfile !== manifest.comparisonProfile || (status === 'FLAKY' && manifest.comparisonProfile !== 'assertions-v1')) fail(400, 'INVALID_RESULT', 'Result profile does not match the frozen plan');
      let artifactId: string | null = null;
      if (body.artifactId != null) { artifactId = checkedUuid(body.artifactId); const artifact = await one(tx, 'SELECT * FROM quality.artifacts WHERE id=$1 AND run_id=$2 AND attempt=$3 AND name=$4', [artifactId, id, Number(body.attempt), `${caseId}.json`]); if (!artifact) fail(400, 'INVALID_RESULT', 'Evidence does not belong to this case'); if (['MATCH','MISMATCH','FLAKY'].includes(status)) { let evidence: Body; try { evidence = await readArtifact(artifactRoot, artifact!); } catch { fail(400, 'INVALID_RESULT', 'Evidence is unavailable'); } if (!validEvidence(evidence!, caseId, status, manifest)) fail(400, 'INVALID_RESULT', 'Evidence does not substantiate result'); } }
      if (['MATCH','MISMATCH','FLAKY'].includes(status) && !artifactId) fail(400, 'INVALID_RESULT', 'Comparable result requires evidence');
      let finalStatus = status;
      if (status === 'MATCH' && run.retry_of) { const previous = await one(tx, `SELECT c.status FROM quality.case_results c JOIN quality.runs r ON r.id=c.run_id AND r.attempt=c.attempt WHERE c.run_id=$1 AND c.case_id=$2`, [str(run.retry_of), caseId]); if (previous && previous.status !== 'MATCH') finalStatus = 'FLAKY'; }
      try { await db(tx, `INSERT INTO quality.case_results(run_id,attempt,case_id,label,status,reason,duration_ms,comparison_profile,artifact_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [id, Number(body.attempt), caseId, body.label as string, finalStatus, body.reason as string | null ?? null, Number(body.durationMs), str(body.comparisonProfile), artifactId]); }
      catch (error) { if (object(error) && error.code === '23505') fail(409, 'RESULT_IMMUTABLE', 'Case result already exists'); throw error; }
      reply.code(201); return { status: finalStatus };
    });
  }));
  app.post(`${agent}/runs/:id/finalize`, worker(async request => {
    const id = checkedUuid((request.params as { id: string }).id), body = bodyOf(request);
    if (body.environmentUncertain !== undefined && typeof body.environmentUncertain !== 'boolean') fail(400, 'INVALID_INPUT', 'Invalid environment state');
    const environment = str((await runRow(options.driver, id)).environment_id);
    return options.driver.withTransaction(async tx => {
      await db(tx, `SELECT pg_advisory_xact_lock(hashtext('quality:' || $1))`, [environment]);
      const run = await lease(tx, id, body, true), rows = await results(tx, run), evaluated: { status: CaseStatus; evidenceComplete: boolean }[] = [];
      for (const row of rows) {
        const artifact = row.artifact_id ? await one(tx, 'SELECT * FROM quality.artifacts WHERE id=$1', [str(row.artifact_id)]) : undefined;
        let complete = false; if (artifact) try { const evidence = await readArtifact(artifactRoot, artifact); complete = validEvidence(evidence, str(row.case_id), row.status === 'FLAKY' && evidence.schema !== 'quality-workspace-v1' ? 'MATCH' : str(row.status), json(run.manifest)); } catch { /* missing evidence remains incomplete */ }
        evaluated.push({ status: row.status as CaseStatus, evidenceComplete: complete });
      }
      let finalVerified = false;
      if (body.finalArtifactId != null) {
        const artifactId = checkedUuid(body.finalArtifactId), artifact = await one(tx, `SELECT * FROM quality.artifacts WHERE id=$1 AND run_id=$2 AND attempt=$3 AND name='environment-final.json'`, [artifactId, id, Number(body.attempt)]);
        if (artifact) try { finalVerified = verifyFinalEvidence(await readArtifact(artifactRoot, artifact), json(run.manifest)); } catch { /* missing final proof stays incomplete */ }
      }
      const gate = run.state === 'CANCELLING' || !finalVerified || body.environmentChanged === true || body.environmentUncertain === true ? 'INCOMPLETE' : calculateGate(json<string[]>(run.case_ids).length, evaluated);
      const state = run.state === 'CANCELLING' ? 'CANCELLED' : !finalVerified || body.environmentChanged === true || body.environmentUncertain === true ? 'BLOCKED' : 'COMPLETED';
      await db(tx, `UPDATE quality.attempts SET state=$3,finished_at=now() WHERE run_id=$1 AND attempt=$2`, [id, Number(body.attempt), state === 'CANCELLED' ? 'CANCELLED' : 'COMPLETED']);
      await db(tx, `UPDATE quality.runs SET state=$2,gate=$3,finished_at=now(),reason=$4 WHERE id=$1`, [id, state, gate, body.environmentUncertain === true ? interruptedReason : state === 'CANCELLED' ? '管理员已取消' : state === 'BLOCKED' ? '运行后环境指纹缺失、不可验证或已变化。' : gate === 'INCOMPLETE' ? '运行或证据不完整' : null]);
      return publicRun(tx, await runRow(tx, id));
    });
  }));
}
