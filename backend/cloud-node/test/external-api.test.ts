import { afterEach, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createExternalServer, EXTERNAL_TOOLS } from "../src/external/server.js";
import { createAiRuntime } from "../src/ai/runtime.js";
import { createAuthRuntime } from "../src/auth/runtime.js";
import { createAiFacts } from "../src/services/aiFacts.js";
import { createMemoryAiJobRepository } from "../src/repositories/aiJobs.js";
import { createDomainApp, createStubProvider, emptyChartRepository, seedChart, testAiConfig } from "./b8-4-fixtures.js";

const A = "33333333-3333-4333-8333-333333333333";
const B = "44444444-4444-4444-8444-444444444444";
const servers: FastifyInstance[] = [];
const dirs: string[] = [];
afterEach(async () => { await Promise.all(servers.splice(0).map((server) => server.close())); await Promise.all(dirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true }))); });

async function setup() {
  const dir = await mkdtemp(join(tmpdir(), "horosa-external-api-")); dirs.push(dir);
  const auth = createAuthRuntime({ env: {}, bcryptCost: 4 });
  const account = await auth.service.register({ email: "external-user@example.test", password: "Synthetic-42!", displayName: "外部工具测试" });
  const authorization = `Bearer ${account.accessToken}`;
  const charts = emptyChartRepository();
  seedChart(charts, { id: A, userId: account.user.id, resultJson: '{"planets":{"Sun":{"lon":12}}}' });
  seedChart(charts, { id: B, userId: account.user.id, resultJson: '{"planets":{"Moon":{"lon":35}}}' });
  const runtime = createAiRuntime({ charts, jobs: createMemoryAiJobRepository(), facts: createAiFacts(), provider: createStubProvider({ configuration: testAiConfig() }), resolvePrincipal: auth.resolvePrincipal });
  const domain = await createDomainApp({ ...runtime.handlers, ...auth.handlers }); servers.push(domain);
  const sent: Array<{ path: string; method: string; body?: unknown; authorization: string }> = [];
  const external = await createExternalServer({ stateFile: join(dir, "state.json"), upstream: async (request) => {
    sent.push(request);
    const response = await domain.inject({ method: request.method as "GET" | "POST", url: `/api/v1${request.path}`, headers: { authorization: request.authorization, "content-type": "application/json" }, ...(request.body === undefined ? {} : { payload: JSON.stringify(request.body) }) });
    return { status: response.statusCode, body: response.json() };
  } });
  servers.push(external);
  return { external, runtime, sent, authorization };
}

describe("v3.12 external REST compatibility subset", () => {
  it("requires Bearer, lists only callable tools and rejects unknown or destructive tools", async () => {
    const { external, sent, authorization } = await setup();
    expect((await external.inject({ method: "GET", url: "/api/v1/tools" })).statusCode).toBe(401);
    expect((await external.inject({ method: "GET", url: "/api/v1/tools", headers: { authorization: "Bearer invalid" } })).statusCode).toBe(401);
    const list = await external.inject({ method: "GET", url: "/api/v1/tools", headers: { authorization } });
    expect(list.statusCode).toBe(200);
    expect(list.json().tools.map((tool: { name: string }) => tool.name)).toEqual(EXTERNAL_TOOLS.map((tool) => tool.name));
    expect(list.json().tools.every((tool: { inputSchema: unknown }) => tool.inputSchema)).toBe(true);
    const before = sent.length;
    expect((await external.inject({ method: "POST", url: "/api/v1/tools/delete_record", headers: { authorization }, payload: { id: A } })).statusCode).toBe(404);
    expect(sent).toHaveLength(before);
  });
  it("preserves source order, previewHash, share confirmation and asynchronous job results", async () => {
    const { external, sent, runtime, authorization } = await setup();
    const preview = await external.inject({ method: "POST", url: "/api/v1/tools/preview_analysis", headers: { authorization }, payload: { sourceChartIds: [B, A] } });
    expect(preview.statusCode).toBe(200);
    expect(preview.json().ok).toBe(true);
    expect(preview.json().data.sourceSummaries.map((item: { chartId: string }) => item.chartId)).toEqual([B, A]);
    const payload = { sourceChartIds: [B, A], question: "比较两人的事业", template: "general", previewHash: preview.json().data.previewHash, shareConfirmed: true };
    const submit = await external.inject({ method: "POST", url: "/api/v1/tools/run_analysis", headers: { authorization }, payload });
    expect(submit.statusCode).toBe(200);
    expect(submit.json().data.status).toBe("QUEUED");
    expect(sent.at(-1)?.body).toEqual(payload);
    expect(sent.at(-1)?.authorization).toBe(authorization);
    await runtime.whenIdle();
    const get = await external.inject({ method: "POST", url: "/api/v1/tools/get_analysis", headers: { authorization }, payload: { id: submit.json().data.id } });
    expect(get.json().data.status).toBe("SUCCEEDED");
    const noConsent = await external.inject({ method: "POST", url: "/api/v1/tools/run_analysis", headers: { authorization }, payload: { ...payload, shareConfirmed: false } });
    expect(noConsent.statusCode).toBe(422);
    expect(noConsent.json().error.code).toBe("AI_SHARE_REQUIRED");
  });
  it("preserves 404 and a string error code when an analysis does not exist", async () => {
    const { external, authorization } = await setup();
    const result = await external.inject({
      method: "POST",
      url: "/api/v1/tools/get_analysis",
      headers: { authorization },
      payload: { id: A },
    });
    expect(result.statusCode).toBe(404);
    expect(result.json()).toMatchObject({ ok: false, error: { code: expect.any(String) } });
  });
});
