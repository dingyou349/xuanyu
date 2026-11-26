import { afterEach, describe, expect, it } from "vitest";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawn } from "node:child_process";
import type { FastifyInstance } from "fastify";
import { createExternalServer, type ExternalRequest } from "../src/external/server.js";

const recordId = "33333333-3333-4333-8333-333333333333";
const authorization = "Bearer user-a-token";
const admin = { authorization, "x-horosa-admin-token": "local-admin-secret" };
const servers: FastifyInstance[] = [];
const dirs: string[] = [];
afterEach(async () => { await Promise.all(servers.splice(0).map((s) => s.close())); await Promise.all(dirs.splice(0).map((d) => rm(d, { recursive: true, force: true }))); });
async function setup() {
  const dir = await mkdtemp(join(tmpdir(), "horosa-external-")); dirs.push(dir);
  const stateFile = join(dir, "state.json");
  let record = { id: recordId, name: "原名", notes: "原备注", revision: 1 };
  let patches = 0, runs = 0, rejectPatch = false, failBeforePatch = false, delayPatch = false;
  let delayedWrite: (() => void) | undefined;
  let pause: ((request: ExternalRequest) => Promise<void>) | undefined;
  const upstream = async (request: ExternalRequest) => {
    if (request.path === "/me") return { status: 200, body: { id: request.authorization.includes("user-b") ? "account-b" : "account-a" } };
    if (request.path === "/ai/status") return { status: 200, body: { configured: true } };
    if (request.path === "/charts/summaries") { if (pause) await pause(request); return { status: 200, body: [{ ...record }] }; }
    if (request.path === `/charts/${recordId}`) {
      if (request.method === "GET") { if (pause) await pause(request); return { status: 200, body: { ...record } }; }
      if (rejectPatch) return { status: 503, body: { code: "CLOUD_CHART_STORAGE_UNAVAILABLE", message: "云档案写入不可用" } };
      if (failBeforePatch) throw Error("connection lost before write");
      const body = request.body as Record<string, unknown>;
      if (delayPatch) {
        delayedWrite = () => { if (body.expectedRevision === record.revision) { patches++; record = { ...record, ...body, revision: record.revision + 1 } as typeof record; } };
        throw Error("connection lost while server is still processing the write");
      }
      if (body.expectedRevision !== record.revision) return { status: 409, body: { code: "CHART_CONFLICT" } };
      patches++; record = { ...record, ...body, revision: record.revision + 1 } as typeof record;
      if (pause) await pause(request);
      return { status: 200, body: { ...record } };
    }
    if (request.path === "/ai/analyses" && request.method === "POST") { runs++; if (pause) await pause(request); return { status: 200, body: { id: "job-1", status: "QUEUED" } }; }
    return { status: 404, body: { code: "NOT_FOUND" } };
  };
  const make = async () => { const app = await createExternalServer({ upstream, stateFile, adminToken: "local-admin-secret" }); servers.push(app); return app; };
  return { app: await make(), make, stateFile, getRecord: () => record, edit: (value: Partial<typeof record>) => { record = { ...record, ...value }; }, counts: () => ({ patches, runs }), pause: (fn: typeof pause) => { pause = fn; }, rejectWrites: (value: boolean) => { rejectPatch = value; }, failBeforeWrite: (value: boolean) => { failBeforePatch = value; }, delayWrites: () => { delayPatch = true; }, completeDelayedWrite: () => delayedWrite?.() };
}
const propose = (app: FastifyInstance, headers: Record<string, string> = { authorization }, extra = {}) => app.inject({ method: "POST", url: "/api/v1/tools/propose_record_edit", headers, payload: { recordId, reason: "校正姓名和备注", changes: { name: "新名", notes: "新备注" }, ...extra } });
describe("v3.12 staged edits and durable external operations", () => {
  it("allows only one live server per ledger and releases ownership on close", async () => {
    const s = await setup();
    await expect(s.make()).rejects.toMatchObject({ code: "EXTERNAL_STATE_LOCKED" });
    const staged = await propose(s.app);
    expect(staged.statusCode).toBe(200);
    await s.app.close();
    const restarted = await s.make();
    const list = await restarted.inject({ method: "GET", url: "/api/v1/admin/proposals", headers: admin });
    expect(list.json().data.proposals).toHaveLength(1);
  });
  it("never takes over an existing claim after an unclean shutdown", async () => {
    const s = await setup();
    await s.app.close();
    const claim = JSON.stringify({ token: "another-owner", pid: 999999, processStartedAt: "2026-01-01T00:00:00.000Z" });
    await writeFile(s.stateFile + ".lock", claim, { flag: "wx" });
    await expect(s.make()).rejects.toMatchObject({ code: "EXTERNAL_STATE_LOCKED" });
    expect(await readFile(s.stateFile + ".lock", "utf8")).toBe(claim);
  });
  it("excludes a separate process using the same ledger", async () => {
    const s = await setup();
    await s.app.close();
    const script = `const fs = require('node:fs'), ts = require('@typescript/typescript6');
      const source = fs.readFileSync('src/external/workflow.ts', 'utf8');
      const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
      import('data:text/javascript;base64,' + Buffer.from(js).toString('base64')).then(async ({ createWorkflow }) => {
        const workflow = await createWorkflow(async () => ({ status: 500, body: {} }), process.argv[1]);
        process.stdout.write('ready\\n'); process.stdin.resume();
        process.stdin.on('end', async () => { await workflow.close(); });
      }).catch(error => { console.error(error); process.exitCode = 1; });`;
    const child = spawn(process.execPath, ["-e", script, s.stateFile], { cwd: process.cwd(), stdio: ["pipe", "pipe", "pipe"] });
    const exited = new Promise<number | null>(resolve => child.once("exit", resolve));
    try {
      await new Promise<void>((resolve, reject) => {
        child.stdout.once("data", () => resolve());
        child.once("error", reject);
        child.once("exit", () => reject(Error("ledger owner exited before becoming ready")));
      });
      await expect(s.make()).rejects.toMatchObject({ code: "EXTERNAL_STATE_LOCKED" });
      child.stdin.end();
      expect(await exited).toBe(0);
      const restarted = await s.make();
      expect((await restarted.inject({ method: "GET", url: "/api/v1/admin/proposals", headers: admin })).statusCode).toBe(200);
    } finally {
      if (child.exitCode === null) child.kill();
      await exited;
    }
  });
  it("releases ownership if a corrupt ledger prevents initialization", async () => {
    const s = await setup();
    await s.app.close();
    await writeFile(s.stateFile, "not JSON");
    await expect(s.make()).rejects.toThrow();
    await writeFile(s.stateFile, JSON.stringify({ version: 1, proposals: [], actions: [], idempotency: {} }));
    const restarted = await s.make();
    expect((await restarted.inject({ method: "GET", url: "/api/v1/admin/proposals", headers: admin })).statusCode).toBe(200);
  });
  it("stages boolean field selection, applies only human-selected fields and restores after restart", async () => {
    const s = await setup(); const staged = await propose(s.app); expect(staged.statusCode).toBe(200);
    const proposal = staged.json().data.proposal;
    expect(proposal.status).toBe("pending"); expect(proposal.fields.map((f: any) => f.accepted)).toEqual([false, false]); expect(s.counts().patches).toBe(0);
    const accept = await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${proposal.id}/accept`, headers: admin, payload: { fields: ["notes"] } });
    expect(accept.statusCode).toBe(200); expect(s.getRecord()).toMatchObject({ name: "原名", notes: "新备注", revision: 2 });
    expect(accept.json().data.proposal.fields.map((f: any) => f.accepted)).toEqual([false, true]);
    await s.app.close(); const restarted = await s.make();
    const list = await restarted.inject({ method: "GET", url: "/api/v1/admin/actions", headers: admin }); expect(list.json().data.actions).toHaveLength(1);
    const undo = await restarted.inject({ method: "POST", url: `/api/v1/admin/actions/${accept.json().data.action.id}/undo`, headers: admin, payload: {} });
    expect(undo.statusCode).toBe(200); expect(undo.json().data.proposal.status).toBe("reverted"); expect(s.getRecord()).toMatchObject({ name: "原名", notes: "原备注", revision: 3 });
    expect(await readFile(s.stateFile, "utf8")).not.toContain("user-a-token");
  });
  it("requires independent admin credentials, isolates accounts and never exposes accept as a tool", async () => {
    const s = await setup(); const p = (await propose(s.app)).json().data?.proposal;
    expect(p).toBeTruthy();
    expect((await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${p.id}/accept`, headers: { authorization }, payload: { fields: ["name"] } })).statusCode).toBe(403);
    expect((await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${p.id}/accept`, headers: { ...admin, authorization: "Bearer user-b-token" }, payload: { fields: ["name"] } })).statusCode).toBe(404);
    expect((await s.app.inject({ method: "POST", url: "/api/v1/tools/accept_proposal", headers: admin, payload: { id: p.id } })).statusCode).toBe(404);
    expect((await propose(s.app, { authorization }, { changes: { birth: "2000-01-01" } })).statusCode).toBe(400);
  });
  it("preserves conflicting proposals and refuses undo after intervening edits", async () => {
    const s = await setup(); const p = (await propose(s.app)).json().data?.proposal; expect(p).toBeTruthy();
    s.edit({ revision: 2, name: "别人修改" });
    const conflict = await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${p.id}/accept`, headers: admin, payload: { fields: ["name"] } });
    expect(conflict.statusCode).toBe(409); expect(s.counts().patches).toBe(0);
    const list = await s.app.inject({ method: "GET", url: "/api/v1/admin/proposals", headers: admin }); expect(list.json().data.proposals[0].status).toBe("conflict");
    const p2 = (await propose(s.app)).json().data.proposal;
    const a = await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${p2.id}/accept`, headers: admin, payload: { fields: ["name"] } });
    s.edit({ revision: 4, name: "随后修改" });
    const undo = await s.app.inject({ method: "POST", url: `/api/v1/admin/actions/${a.json().data.action.id}/undo`, headers: admin, payload: {} });
    expect(undo.statusCode).toBe(409); expect(s.getRecord().name).toBe("随后修改");
  });
  it("records uncertain acceptance before the remote write and blocks replay after a lost response", async () => {
    const s = await setup();
    const proposal = (await propose(s.app)).json().data.proposal;
    s.pause(async request => {
      if (request.method !== "PATCH") return;
      const saved = JSON.parse(await readFile(s.stateFile, "utf8"));
      expect(saved.proposals[0]).toMatchObject({ status: "uncertain", operation: { kind: "accept", fields: ["notes"], expectedRevision: 1 } });
      throw Error("response lost after remote update");
    });
    const accept = await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${proposal.id}/accept`, headers: admin, payload: { fields: ["notes"] } });
    expect(accept.statusCode).toBe(409);
    expect(accept.json().error.code).toBe("OPERATION_UNCERTAIN");
    expect(s.getRecord()).toMatchObject({ notes: "新备注", revision: 2 });
    expect(s.counts().patches).toBe(1);
    await s.app.close(); s.pause(undefined);
    const restarted = await s.make();
    const list = await restarted.inject({ method: "GET", url: "/api/v1/admin/proposals", headers: admin });
    expect(list.json().data.proposals[0]).toMatchObject({ status: "uncertain", operation: { kind: "accept", fields: ["notes"] } });
    const check = await restarted.inject({ method: "POST", url: `/api/v1/admin/proposals/${proposal.id}/check`, headers: admin, payload: {} });
    expect(check.statusCode).toBe(200);
    expect(check.json().data).toMatchObject({ outcome: "needs_review", proposal: { status: "uncertain" } });
    const retry = await restarted.inject({ method: "POST", url: `/api/v1/admin/proposals/${proposal.id}/accept`, headers: admin, payload: { fields: ["notes"] } });
    expect(retry.statusCode).toBe(409);
    expect(s.counts().patches).toBe(1);
  });
  it("preserves an uncertain undo intent across restart when the response is lost", async () => {
    const s = await setup();
    const proposal = (await propose(s.app)).json().data.proposal;
    const accepted = await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${proposal.id}/accept`, headers: admin, payload: { fields: ["name"] } });
    const action = accepted.json().data.action;
    s.pause(async request => {
      if (request.method !== "PATCH") return;
      const saved = JSON.parse(await readFile(s.stateFile, "utf8"));
      expect(saved.proposals[0]).toMatchObject({ status: "uncertain", operation: { kind: "revert", fields: ["name"], expectedRevision: 2 } });
      expect(saved.actions[0]).toMatchObject({ status: "uncertain" });
      throw Error("response lost after undo");
    });
    const undo = await s.app.inject({ method: "POST", url: `/api/v1/admin/actions/${action.id}/undo`, headers: admin, payload: {} });
    expect(undo.statusCode).toBe(409);
    expect(undo.json().error.code).toBe("OPERATION_UNCERTAIN");
    expect(s.getRecord()).toMatchObject({ name: "原名", revision: 3 });
    await s.app.close(); s.pause(undefined);
    const restarted = await s.make();
    const list = await restarted.inject({ method: "GET", url: "/api/v1/admin/actions", headers: admin });
    expect(list.json().data.actions[0]).toMatchObject({ status: "uncertain" });
    const retry = await restarted.inject({ method: "POST", url: `/api/v1/admin/actions/${action.id}/undo`, headers: admin, payload: {} });
    expect(retry.statusCode).toBe(409);
    expect(s.counts().patches).toBe(2);
  });
  it("checks an interrupted acceptance without unlocking even if the record is unchanged", async () => {
    const s = await setup();
    const proposal = (await propose(s.app)).json().data.proposal;
    s.failBeforeWrite(true);
    const accept = await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${proposal.id}/accept`, headers: admin, payload: { fields: ["name"] } });
    expect(accept.json().error.code).toBe("OPERATION_UNCERTAIN");
    expect(s.counts().patches).toBe(0);
    await s.app.close(); s.failBeforeWrite(false);
    const restarted = await s.make();
    const route = `/api/v1/admin/proposals/${proposal.id}/check`;
    expect((await restarted.inject({ method: "POST", url: route, headers: { authorization }, payload: {} })).statusCode).toBe(403);
    expect((await restarted.inject({ method: "POST", url: route, headers: { ...admin, authorization: "Bearer user-b-token" }, payload: {} })).statusCode).toBe(404);
    const checked = await restarted.inject({ method: "POST", url: route, headers: admin, payload: {} });
    expect(checked.statusCode).toBe(200);
    expect(checked.json().data).toMatchObject({ outcome: "unchanged", proposal: { status: "uncertain" } });
    expect(s.counts().patches).toBe(0);
    const accepted = await restarted.inject({ method: "POST", url: `/api/v1/admin/proposals/${proposal.id}/accept`, headers: admin, payload: { fields: ["name"] } });
    expect(accepted.statusCode).toBe(409);
  });
  it("keeps an interrupted undo locked even if the record is unchanged", async () => {
    const s = await setup();
    const proposal = (await propose(s.app)).json().data.proposal;
    const accepted = await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${proposal.id}/accept`, headers: admin, payload: { fields: ["name"] } });
    const action = accepted.json().data.action;
    s.failBeforeWrite(true);
    expect((await s.app.inject({ method: "POST", url: `/api/v1/admin/actions/${action.id}/undo`, headers: admin, payload: {} })).json().error.code).toBe("OPERATION_UNCERTAIN");
    await s.app.close(); s.failBeforeWrite(false);
    const restarted = await s.make();
    const checked = await restarted.inject({ method: "POST", url: `/api/v1/admin/proposals/${proposal.id}/check`, headers: admin, payload: {} });
    expect(checked.json().data).toMatchObject({ outcome: "unchanged", proposal: { status: "uncertain" }, action: { status: "uncertain" } });
    expect(s.counts().patches).toBe(1);
    const undo = await restarted.inject({ method: "POST", url: `/api/v1/admin/actions/${action.id}/undo`, headers: admin, payload: {} });
    expect(undo.statusCode).toBe(409);
    expect(s.getRecord().name).toBe("新名");
  });
  it("keeps the intent locked when a disconnected server commits after the check", async () => {
    const s = await setup();
    const proposal = (await propose(s.app)).json().data.proposal;
    s.delayWrites();
    const result = await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${proposal.id}/accept`, headers: admin, payload: { fields: ["notes"] } });
    expect(result.json().error.code).toBe("OPERATION_UNCERTAIN");
    const checked = await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${proposal.id}/check`, headers: admin, payload: {} });
    expect(checked.json().data).toMatchObject({ outcome: "unchanged", proposal: { status: "uncertain" } });
    expect((await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${proposal.id}/reject`, headers: admin, payload: {} })).statusCode).toBe(409);
    s.completeDelayedWrite();
    expect(s.getRecord()).toMatchObject({ notes: "新备注", revision: 2 });
    expect((await s.app.inject({ method: "GET", url: "/api/v1/admin/proposals", headers: admin })).json().data.proposals[0].status).toBe("uncertain");
  });
  it("restores a pending proposal when the cloud service explicitly rejects writes before mutation", async () => {
    const s = await setup();
    const proposal = (await propose(s.app)).json().data.proposal;
    s.rejectWrites(true);
    const accept = await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${proposal.id}/accept`, headers: admin, payload: { fields: ["notes"] } });
    expect(accept.statusCode).toBe(503);
    expect(accept.json().error.code).toBe("CLOUD_CHART_STORAGE_UNAVAILABLE");
    expect(s.counts().patches).toBe(0);
    await s.app.close();
    const restarted = await s.make();
    const list = await restarted.inject({ method: "GET", url: "/api/v1/admin/proposals", headers: admin });
    expect(list.json().data.proposals[0]).toMatchObject({ status: "pending" });
    expect(list.json().data.proposals[0].operation).toBeUndefined();
  });
  it("coalesces concurrent idempotency keys, rejects changed arguments and replays after restart", async () => {
    const s = await setup();
    const headers = { authorization, "idempotency-key": "proposal-once", "x-horosa-client-id": "desktop" };
    const responses = await Promise.all([propose(s.app, headers), propose(s.app, headers)]);
    expect(responses.map((r) => r.statusCode)).toEqual([200, 200]); expect(responses[0]!.json()).toEqual(responses[1]!.json());
    const different = await propose(s.app, headers, { changes: { name: "不同" } }); expect(different.statusCode).toBe(409);
    await s.app.close(); const restarted = await s.make();
    expect((await propose(restarted, headers)).json()).toEqual(responses[0]!.json());
    const proposals = await restarted.inject({ method: "POST", url: "/api/v1/tools/list_proposals", headers: { authorization }, payload: {} }); expect(proposals.json().data.proposals).toHaveLength(1);
  });
  it("cancels account-scoped requests before proposal persistence", async () => {
    const s = await setup(); let started!: () => void; const ready = new Promise<void>((r) => { started = r; });
    s.pause(async (request) => { started(); await new Promise<void>((resolve, reject) => { request.signal?.addEventListener("abort", () => reject(request.signal?.reason), { once: true }); setTimeout(resolve, 500); }); });
    const pending = propose(s.app, { authorization, "x-request-id": "cancel-me" }); await ready;
    const foreign = await s.app.inject({ method: "POST", url: "/api/v1/requests/cancel-me/cancel", headers: { authorization: "Bearer user-b-token" }, payload: {} }); expect(foreign.statusCode).toBe(404);
    const cancelled = await s.app.inject({ method: "POST", url: "/api/v1/requests/cancel-me/cancel", headers: { authorization }, payload: {} }); expect(cancelled.statusCode).toBe(200);
    expect((await pending).json().error.code).toBe("REQUEST_CANCELLED");
    const listed = await s.app.inject({ method: "POST", url: "/api/v1/tools/list_proposals", headers: { authorization }, payload: {} }); expect(listed.json().data.proposals).toHaveLength(0);
  });
  it("streams progress with a terminal result and admits local admin headers in CORS", async () => {
    const s = await setup();
    const stream = await s.app.inject({ method: "POST", url: "/api/v1/tools/propose_record_edit?stream=1", headers: { authorization, accept: "text/event-stream" }, payload: { recordId, changes: { notes: "新备注" }, reason: "更正" } });
    expect(stream.headers["content-type"]).toContain("text/event-stream"); expect(stream.body).toContain("event: progress"); expect(stream.body).toContain("event: result"); expect(stream.body).toContain('"ok":true');
    const cors = await s.app.inject({ method: "OPTIONS", url: "/api/v1/admin/proposals", headers: { origin: "http://localhost:5173", "access-control-request-method": "GET", "access-control-request-headers": "authorization,x-horosa-admin-token" } });
    expect(cors.headers["access-control-allow-headers"]).toContain("X-Horosa-Admin-Token");
  });
  it("submits concurrent analysis once, replays across token rotation and isolates clients", async () => {
    const s = await setup();
    const payload = { sourceChartIds: [recordId], question: "事业", template: "general", previewHash: "a".repeat(64), shareConfirmed: true };
    const run = (app: FastifyInstance, token = authorization, client = "desktop") => app.inject({ method: "POST", url: "/api/v1/tools/run_analysis", headers: { authorization: token, "idempotency-key": "job-once", "x-horosa-client-id": client }, payload });
    const results = await Promise.all([run(s.app), run(s.app)]); expect(results[0]!.json()).toEqual(results[1]!.json()); expect(s.counts().runs).toBe(1);
    await s.app.close(); const restarted = await s.make(); expect((await run(restarted, "Bearer user-a-rotated")).statusCode).toBe(200); expect(s.counts().runs).toBe(1);
    expect((await run(restarted, authorization, "another-client")).statusCode).toBe(200); expect(s.counts().runs).toBe(2);
    expect((await run(restarted, "Bearer user-b-token")).statusCode).toBe(200); expect(s.counts().runs).toBe(3);
  });
  it("refuses a saved incomplete operation instead of submitting blindly after restart", async () => {
    const s = await setup(); const headers = { authorization, "idempotency-key": "pending-once" };
    expect((await propose(s.app, headers)).statusCode).toBe(200);
    await s.app.close();
    const saved = JSON.parse(await readFile(s.stateFile, "utf8")); delete saved.idempotency[Object.keys(saved.idempotency)[0]!].result; await writeFile(s.stateFile, JSON.stringify(saved));
    const restarted = await s.make(); const result = await propose(restarted, headers); expect(result.statusCode).toBe(409); expect(result.json().error.code).toBe("OPERATION_UNCERTAIN");
    expect((await restarted.inject({ method: "POST", url: "/api/v1/tools/list_proposals", headers: { authorization }, payload: {} })).json().data.proposals).toHaveLength(1);
  });
  it("uses MCP progress notifications and account-scoped notifications/cancelled", async () => {
    const s = await setup();
    const streamed = await s.app.inject({ method: "POST", url: "/mcp", headers: { authorization, accept: "text/event-stream" }, payload: { jsonrpc: "2.0", id: "mcp-progress", method: "tools/call", params: { name: "propose_record_edit", arguments: { recordId, changes: { notes: "MCP备注" }, reason: "校正" }, _meta: { progressToken: "progress-1" } } } });
    expect(streamed.body).toContain('"method":"notifications/progress"'); expect(streamed.body).toContain('"progressToken":"progress-1"'); expect(streamed.body).toContain('"isError":false');
    let started!: () => void; const ready = new Promise<void>((r) => { started = r; });
    s.pause(async (request) => { started(); await new Promise<void>((resolve, reject) => { request.signal?.addEventListener("abort", () => reject(request.signal?.reason), { once: true }); setTimeout(resolve, 500); }); });
    const pending = s.app.inject({ method: "POST", url: "/mcp", headers: { authorization }, payload: { jsonrpc: "2.0", id: "mcp-cancel", method: "tools/call", params: { name: "propose_record_edit", arguments: { recordId, changes: { name: "取消的名字" }, reason: "校正" } } } });
    const result = Promise.resolve(pending); await ready;
    expect((await s.app.inject({ method: "POST", url: "/mcp", headers: { authorization }, payload: { jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: "mcp-cancel", reason: "user" } } })).statusCode).toBe(202);
    expect((await result).json().result.structuredContent.error.code).toBe("REQUEST_CANCELLED");
  });
  it("can explicitly clear either editable string through the existing PATCH contract", async () => {
    const s = await setup(); const staged = await propose(s.app, { authorization }, { changes: { name: "", notes: "" } }); expect(staged.statusCode).toBe(200);
    const accepted = await s.app.inject({ method: "POST", url: `/api/v1/admin/proposals/${staged.json().data.proposal.id}/accept`, headers: admin, payload: { fields: ["name", "notes"] } });
    expect(accepted.statusCode).toBe(200); expect(s.getRecord()).toMatchObject({ name: "", notes: "", revision: 2 });
  });
  it("allows different MCP clients in the same account to reuse a concurrent JSON-RPC id", async () => {
    const s = await setup();
    let firstStarted!: () => void, bothStarted!: () => void, release!: () => void;
    const first = new Promise<void>((resolve) => { firstStarted = resolve; });
    const both = new Promise<void>((resolve) => { bothStarted = resolve; });
    const gate = new Promise<void>((resolve) => { release = resolve; }); let started = 0;
    s.pause(async () => { started++; firstStarted(); if (started === 2) bothStarted(); await gate; });
    const call = (client: string, meta: boolean) => Promise.resolve(s.app.inject({ method: "POST", url: "/mcp", headers: { authorization, ...(meta ? {} : { "x-horosa-client-id": client }) }, payload: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_records", arguments: {}, ...(meta ? { _meta: { clientId: client } } : {}) } } }));
    const a = call("client-a", true); await first;
    const b = call("client-b", false);
    await Promise.race([both, new Promise<void>((resolve) => setTimeout(resolve, 100))]); release();
    const results = await Promise.all([a, b]);
    expect(results.map((r) => r.json().result.isError)).toEqual([false, false]); expect(started).toBe(2);
  });
  it("does not let an MCP cancellation from another client abort a reused request id", async () => {
    const s = await setup(); let started!: () => void, signal: AbortSignal | undefined;
    const ready = new Promise<void>((resolve) => { started = resolve; });
    s.pause(async (request) => { signal = request.signal; started(); await new Promise<void>((resolve, reject) => { request.signal?.addEventListener("abort", () => reject(request.signal?.reason), { once: true }); setTimeout(resolve, 500); }); });
    const pending = Promise.resolve(s.app.inject({ method: "POST", url: "/mcp", headers: { authorization }, payload: { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_records", arguments: {}, _meta: { clientId: "client-a" } } } })); await ready;
    const cancel = (client: string, meta: boolean) => s.app.inject({ method: "POST", url: "/mcp", headers: { authorization, ...(meta ? {} : { "x-horosa-client-id": client }) }, payload: { jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: 1, ...(meta ? { _meta: { clientId: client } } : {}) } } });
    await cancel("client-b", true); const foreignAborted = signal?.aborted;
    await cancel("client-a", false); const result = await pending;
    expect(foreignAborted).toBe(false); expect(result.json().result.structuredContent.error.code).toBe("REQUEST_CANCELLED");
  });
  it("scopes the REST cancellation endpoint by the same client header as execution", async () => {
    const s = await setup(); let started!: () => void; const ready = new Promise<void>((resolve) => { started = resolve; });
    s.pause(async (request) => { started(); await new Promise<void>((resolve, reject) => { request.signal?.addEventListener("abort", () => reject(request.signal?.reason), { once: true }); setTimeout(resolve, 500); }); });
    const pending = propose(s.app, { authorization, "x-horosa-client-id": "client-a", "x-request-id": "shared-id" }); await ready;
    const foreign = await s.app.inject({ method: "POST", url: "/api/v1/requests/shared-id/cancel", headers: { authorization, "x-horosa-client-id": "client-b" }, payload: {} });
    const own = await s.app.inject({ method: "POST", url: "/api/v1/requests/shared-id/cancel", headers: { authorization, "x-horosa-client-id": "client-a" }, payload: {} });
    expect(foreign.statusCode).toBe(404); expect(own.statusCode).toBe(200); expect((await pending).json().error.code).toBe("REQUEST_CANCELLED");
  });
});
