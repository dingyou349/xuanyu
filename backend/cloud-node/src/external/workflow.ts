import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { mkdir, open, readFile, realpath, rename, unlink, writeFile } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import type { ExternalRequest, ExternalResponse } from "./server.js";

export type EditableField = "name" | "notes";
export interface ProposalField { key: EditableField; label: string; before: string; after: string; accepted: boolean }
export interface PendingOperation { kind: "accept" | "revert"; fields: EditableField[]; expectedRevision: number; startedAt: string }
export interface Proposal {
  id: string; accountId: string; status: "pending" | "accepted" | "rejected" | "conflict" | "reverted" | "uncertain";
  recordId: string; recordName: string; reason: string; createdAt: string; beforeRevision: number;
  fields: ProposalField[]; acceptedFields: EditableField[]; actionId?: string; appliedRevision?: number; rejectionNote?: string; operation?: PendingOperation;
}
export interface Action { id: string; accountId: string; proposalId: string; recordId: string; recordName: string; createdAt: string; status: "applied" | "reverted" | "uncertain"; fields: ProposalField[]; revision: number }
interface IdempotencyEntry { hash: string; expiresAt: number; result?: ExternalResponse }
interface State { version: 1; proposals: Proposal[]; actions: Action[]; idempotency: Record<string, IdempotencyEntry> }
export class ExternalError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) { super(message); }
}
export const cancelled = () => new ExternalError(409, "REQUEST_CANCELLED", "请求已取消");
const uncertain = () => new ExternalError(409, "OPERATION_UNCERTAIN", "档案操作结果未确认，请先核对档案和操作记录，勿重复执行。");
const storageRejectedWrite = (error: unknown): error is ExternalError => error instanceof ExternalError && error.status === 503 && error.code === "CLOUD_CHART_STORAGE_UNAVAILABLE";
export function checkCancelled(signal?: AbortSignal) { if (signal?.aborted) throw cancelled(); }
const record = (value: unknown): Record<string, unknown> => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
export const publicValue = <T extends { accountId: string }>(value: T) => { const { accountId: _accountId, ...rest } = value; return structuredClone(rest); };
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(",")}}`;
  return JSON.stringify(value);
}
export const defaultStateFile = () => resolve(process.env.HOROSA_EXTERNAL_STATE_FILE || ".data/external-v312-state.json");
export async function readAdminToken(stateFile = defaultStateFile()): Promise<string> {
  const path = stateFile + ".admin-token";
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  try { return (await readFile(path, "utf8")).trim(); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  const token = randomBytes(32).toString("base64url");
  try { await writeFile(path, token + "\n", { flag: "wx", mode: 0o600 }); return token; }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error; return (await readFile(path, "utf8")).trim(); }
}
export function sameSecret(expected: string, supplied: string) {
  const a = createHash("sha256").update(expected).digest(), b = createHash("sha256").update(supplied).digest();
  return Boolean(expected && supplied) && timingSafeEqual(a, b);
}

// A ledger belongs to exactly one live server. A crash leaves the claim in
// place: never guess that another process is dead and silently steal it.
async function claimStateFile(requested: string) {
  const absolute = resolve(requested);
  await mkdir(dirname(absolute), { recursive: true, mode: 0o700 });
  let stateFile = join(await realpath(dirname(absolute)), basename(absolute));
  try { stateFile = await realpath(stateFile); }
  catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  const path = stateFile + ".lock", token = randomUUID();
  let handle;
  try { handle = await open(path, "wx", 0o600); }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new ExternalError(503, "EXTERNAL_STATE_LOCKED", `外部账本已被占用：${path}。若服务异常退出，请先核对锁文件中的进程已结束，再手动移除锁文件。`);
    throw error;
  }
  try {
    await handle.writeFile(JSON.stringify({ token, pid: process.pid, processStartedAt: new Date(Date.now() - process.uptime() * 1000).toISOString(), claimedAt: new Date().toISOString() }));
    await handle.sync();
  } catch (error) {
    await handle.close();
    await unlink(path).catch(() => undefined);
    throw error;
  }
  await handle.close();
  return { stateFile, async release() {
    try {
      const saved = JSON.parse(await readFile(path, "utf8")) as { token?: string };
      if (saved.token === token) await unlink(path);
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
  } };
}

export async function createWorkflow(upstream: (request: ExternalRequest) => Promise<ExternalResponse>, stateFile: string) {
  const ownership = await claimStateFile(stateFile);
  stateFile = ownership.stateFile;
  let state: State = { version: 1, proposals: [], actions: [], idempotency: {} };
  try {
    const parsed = JSON.parse(await readFile(stateFile, "utf8")) as State;
    if (parsed.version !== 1 || !Array.isArray(parsed.proposals) || !Array.isArray(parsed.actions) || !parsed.idempotency || typeof parsed.idempotency !== "object") throw Error("invalid external state");
    state = parsed;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") { await ownership.release(); throw error; }
  }
  let queue: Promise<unknown> = Promise.resolve();
  function serial<T>(fn: () => Promise<T>): Promise<T> { const next = queue.then(fn); queue = next.catch(() => undefined); return next; }
  async function save() {
    await mkdir(dirname(stateFile), { recursive: true, mode: 0o700 });
    const temp = `${stateFile}.${randomUUID()}.tmp`;
    const handle = await open(temp, "wx", 0o600);
    try { await handle.writeFile(JSON.stringify(state)); await handle.sync(); }
    catch (error) { await handle.close(); await unlink(temp).catch(() => undefined); throw error; }
    await handle.close();
    try { await rename(temp, stateFile); }
    catch (error) { await unlink(temp).catch(() => undefined); throw error; }
  }
  // Publish in-memory mutations only when their durable snapshot was written.
  async function durable(change: () => void) {
    const previous = structuredClone(state);
    try { change(); await save(); } catch (error) { state = previous; throw error; }
  }
  async function checked(request: ExternalRequest): Promise<Record<string, unknown>> {
    checkCancelled(request.signal);
    const response = await upstream(request);
    if (response.status >= 400) {
      const body = record(response.body), detail = record(body.error || body);
      throw new ExternalError(response.status, String(detail.code || "UPSTREAM_ERROR"), String(detail.message || "服务端操作失败"));
    }
    return record(response.body);
  }
  async function identity(authorization: string, signal?: AbortSignal): Promise<string> {
    const me = await checked({ path: "/me", method: "GET", authorization, signal });
    if (typeof me.id !== "string" || !me.id) throw new ExternalError(401, "UNAUTHORIZED", "服务端未返回已验证的账号身份");
    return me.id;
  }
  async function chart(recordId: string, authorization: string, signal?: AbortSignal) {
    const value = await checked({ path: `/charts/${encodeURIComponent(recordId)}`, method: "GET", authorization, signal });
    if (value.id !== recordId || typeof value.name !== "string" || !Number.isSafeInteger(value.revision) || Number(value.revision) < 0) throw new ExternalError(422, "RECORD_UNSUPPORTED", "档案缺少可核对的版本信息");
    return { name: value.name, notes: typeof value.notes === "string" ? value.notes : "", revision: Number(value.revision) };
  }
  async function stage(accountId: string, authorization: string, args: Record<string, unknown>, signal?: AbortSignal) {
    const current = await chart(String(args.recordId), authorization, signal);
    checkCancelled(signal);
    const changes = record(args.changes);
    const fields: ProposalField[] = (["name", "notes"] as const).filter((key) => key in changes && changes[key] !== current[key]).map((key) => ({ key, label: key === "name" ? "姓名" : "备注", before: current[key], after: String(changes[key]), accepted: false }));
    if (!fields.length) throw new ExternalError(422, "NO_CHANGES", "提案没有产生字段变更");
    return serial(async () => {
      checkCancelled(signal);
      const proposal: Proposal = { id: randomUUID(), accountId, recordId: String(args.recordId), recordName: current.name, reason: String(args.reason), createdAt: new Date().toISOString(), beforeRevision: current.revision, fields, acceptedFields: [], status: "pending" };
      await durable(() => { state.proposals.push(proposal); }); return { proposal: publicValue(proposal) };
    });
  }
  const listProposals = (accountId: string) => ({ proposals: state.proposals.filter((p) => p.accountId === accountId).map(publicValue) });
  const listActions = (accountId: string) => ({ actions: state.actions.filter((a) => a.accountId === accountId).map(publicValue) });
  function proposalById(accountId: string, id: string) {
    const proposal = state.proposals.find((p) => p.accountId === accountId && p.id === id);
    if (!proposal) throw new ExternalError(404, "NOT_FOUND", "未找到当前账号的提案");
    return proposal;
  }
  async function accept(accountId: string, authorization: string, id: string, fields: EditableField[]) {
    return serial(async () => {
      const proposal = proposalById(accountId, id);
      if (proposal.status !== "pending") throw new ExternalError(409, "PROPOSAL_CONFLICT", "提案已处理或存在冲突");
      if (!fields.length || new Set(fields).size !== fields.length || fields.some((key) => !proposal.fields.some((f) => f.key === key))) throw new ExternalError(400, "INVALID_PARAMS", "请选择提案中的字段");
      const current = await chart(proposal.recordId, authorization);
      if (current.revision !== proposal.beforeRevision || proposal.fields.some((f) => current[f.key] !== f.before)) {
        await durable(() => { proposal.status = "conflict"; }); throw new ExternalError(409, "PROPOSAL_CONFLICT", "档案已变化，请重新读取并提出提案");
      }
      const selected = proposal.fields.filter((f) => fields.includes(f.key));
      // Persist an intent before issuing the remote write. A crash or lost reply
      // must never turn an already-applied mutation back into a pending proposal.
      await durable(() => {
        proposal.status = "uncertain";
        proposal.operation = { kind: "accept", fields: [...fields], expectedRevision: current.revision, startedAt: new Date().toISOString() };
      });
      let applied: Record<string, unknown>;
      try { applied = await checked({ method: "PATCH", path: `/charts/${proposal.recordId}`, authorization, body: { ...Object.fromEntries(selected.map((f) => [f.key, f.after])), expectedRevision: current.revision } }); }
      catch (error) {
        if (error instanceof ExternalError && error.status === 409 && error.code === "CHART_CONFLICT") {
          try { await durable(() => { proposal.status = "conflict"; delete proposal.operation; }); } catch { throw uncertain(); }
          throw error;
        }
        if (storageRejectedWrite(error)) {
          try { await durable(() => { proposal.status = "pending"; delete proposal.operation; }); } catch { throw uncertain(); }
          throw error;
        }
        throw uncertain();
      }
      if (applied.id !== proposal.recordId || !Number.isSafeInteger(current.revision + 1) || applied.revision !== current.revision + 1 || selected.some(f => applied[f.key] !== f.after)) throw uncertain();
      const action: Action = { id: randomUUID(), accountId, proposalId: proposal.id, recordId: proposal.recordId, recordName: proposal.recordName, createdAt: new Date().toISOString(), status: "applied", fields: structuredClone(selected).map((f) => ({ ...f, accepted: true })), revision: Number(applied.revision) };
      try { await durable(() => {
        proposal.fields.forEach((f) => { f.accepted = fields.includes(f.key); });
        proposal.status = "accepted"; proposal.acceptedFields = [...fields]; proposal.actionId = action.id; proposal.appliedRevision = action.revision;
        delete proposal.operation; state.actions.push(action);
      }); } catch { throw uncertain(); }
      return { proposal: publicValue(proposal), action: publicValue(action) };
    });
  }
  async function reject(accountId: string, id: string, note?: string) {
    return serial(async () => {
      const proposal = proposalById(accountId, id);
      if (!["pending", "conflict"].includes(proposal.status)) throw new ExternalError(409, "PROPOSAL_CONFLICT", "提案已处理");
      await durable(() => { proposal.status = "rejected"; if (note) proposal.rejectionNote = note; });
      return { proposal: publicValue(proposal) };
    });
  }
  async function revert(accountId: string, authorization: string, id: string, actionId = false) {
    return serial(async () => {
      const action = state.actions.find((a) => a.accountId === accountId && (actionId ? a.id === id : a.proposalId === id));
      if (!action) throw new ExternalError(404, "NOT_FOUND", "未找到当前账号的操作");
      const proposal = proposalById(accountId, action.proposalId);
      if (action.status !== "applied") throw new ExternalError(409, "REVISION_CONFLICT", "操作已经撤销");
      const current = await chart(action.recordId, authorization);
      if (current.revision !== action.revision || action.fields.some((f) => current[f.key] !== f.after)) throw new ExternalError(409, "REVISION_CONFLICT", "档案已有后续修改，不能覆盖撤销");
      await durable(() => {
        action.status = "uncertain"; proposal.status = "uncertain";
        proposal.operation = { kind: "revert", fields: action.fields.map(f => f.key), expectedRevision: current.revision, startedAt: new Date().toISOString() };
      });
      let restored: Record<string, unknown>;
      try { restored = await checked({ method: "PATCH", path: `/charts/${action.recordId}`, authorization, body: { ...Object.fromEntries(action.fields.map((f) => [f.key, f.before])), expectedRevision: action.revision } }); }
      catch (error) {
        if (error instanceof ExternalError && error.status === 409 && error.code === "CHART_CONFLICT") {
          try { await durable(() => { action.status = "applied"; proposal.status = "accepted"; delete proposal.operation; }); } catch { throw uncertain(); }
          throw error;
        }
        if (storageRejectedWrite(error)) {
          try { await durable(() => { action.status = "applied"; proposal.status = "accepted"; delete proposal.operation; }); } catch { throw uncertain(); }
          throw error;
        }
        throw uncertain();
      }
      if (restored.id !== action.recordId || !Number.isSafeInteger(current.revision + 1) || restored.revision !== current.revision + 1 || action.fields.some(f => restored[f.key] !== f.before)) throw uncertain();
      try { await durable(() => { action.status = "reverted"; proposal.status = "reverted"; delete proposal.operation; }); } catch { throw uncertain(); }
      return { proposal: publicValue(proposal), action: publicValue(action) };
    });
  }
  /** A snapshot cannot prove that a disconnected write will not finish later. */
  async function check(accountId: string, authorization: string, id: string) {
    return serial(async () => {
      const proposal = proposalById(accountId, id), operation = proposal.operation;
      if (proposal.status !== "uncertain" || !operation || !["accept", "revert"].includes(operation.kind) ||
          !Number.isSafeInteger(operation.expectedRevision) || operation.expectedRevision < 0 || !Array.isArray(operation.fields) ||
          !operation.fields.length || new Set(operation.fields).size !== operation.fields.length ||
          operation.fields.some(key => !proposal.fields.some(field => field.key === key))) throw uncertain();
      const action = operation.kind === "revert" ? state.actions.find(item => item.id === proposal.actionId && item.accountId === accountId && item.proposalId === proposal.id) : undefined;
      if (operation.kind === "accept" && operation.expectedRevision !== proposal.beforeRevision ||
          operation.kind === "revert" && (!action || action.status !== "uncertain" || action.revision !== operation.expectedRevision ||
            action.fields.length !== operation.fields.length || action.fields.some(field => !operation.fields.includes(field.key)))) throw uncertain();
      const current = await chart(proposal.recordId, authorization);
      const unchanged = current.revision === operation.expectedRevision && (operation.kind === "accept"
        ? proposal.fields.every(field => current[field.key] === field.before)
        : action!.fields.every(field => current[field.key] === field.after));
      return { outcome: unchanged ? "unchanged" : "needs_review", proposal: publicValue(proposal), ...(action ? { action: publicValue(action) } : {}) };
    });
  }
  const inflight = new Map<string, { hash: string; promise: Promise<ExternalResponse> }>();
  async function once(accountId: string, client: string, tool: string, key: string, args: unknown, operation: () => Promise<ExternalResponse>) {
    const scope = createHash("sha256").update(canonical([accountId, client, tool, key])).digest("hex");
    const hash = createHash("sha256").update(canonical(args)).digest("hex");
    const active = inflight.get(scope);
    if (active) { if (active.hash !== hash) throw new ExternalError(409, "IDEMPOTENCY_CONFLICT", "同一幂等键的参数不同"); return active.promise; }
    // Register synchronously before the first await so concurrent callers join this promise.
    const promise = serial(async () => {
      const prior = state.idempotency[scope];
      if (prior && prior.expiresAt > Date.now()) {
        if (prior.hash !== hash) throw new ExternalError(409, "IDEMPOTENCY_CONFLICT", "同一幂等键的参数不同");
        if (prior.result) return { replay: prior.result };
        throw new ExternalError(409, "OPERATION_UNCERTAIN", "上次操作未记录完成，需先核对服务端状态");
      }
      await durable(() => {
        for (const [id, value] of Object.entries(state.idempotency)) if (value.expiresAt <= Date.now()) delete state.idempotency[id];
        state.idempotency[scope] = { hash, expiresAt: Date.now() + 30 * 60 * 1000 };
      }); return {};
    }).then(async (started) => {
      if (started.replay) return started.replay;
      let result: ExternalResponse;
      try { result = await operation(); }
      catch (error) {
        if (error instanceof ExternalError) result = { status: error.status, body: { ok: false, error: { code: error.code, message: error.message } } };
        else throw error; // Unknown remote completion is deliberately not retried after restart.
      }
      await serial(async () => { await durable(() => { state.idempotency[scope]!.result = result; }); }); return result;
    });
    inflight.set(scope, { hash, promise });
    try { return await promise; } finally { inflight.delete(scope); }
  }
  return { identity, stage, listProposals, listActions, accept, reject, revert, check, once,
    async close() { await queue; await ownership.release(); } };
}
