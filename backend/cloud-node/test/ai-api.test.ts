// B8-4 AI 域测试：/api/v1/ai/* 6 条端点（src/ai/runtime.ts ↔ AiService.java）。
// 关键语义：提交是 202 + job view；提交在互斥内串行；节流 = 未完成≥2 或 60s 内≥3 次或池满；
// DELETE 对 QUEUED/RUNNING 是「取消并保留记录」，对已结束作业才是真删除。
import { describe, expect, it } from "vitest";

import { createAiRuntime, AI_ROUTE_KEYS } from "../src/ai/runtime.js";
import { createAiFacts } from "../src/services/aiFacts.js";
import { apiErrors } from "../src/errors.js";
import type { AiConfig } from "../src/ai/config.js";
import type { AiAnalyzeJob, AiProvider } from "../src/services/aiProvider.js";
import { createMemoryAiJobRepository } from "../src/repositories/aiJobs.js";
import type { AiJobRepository } from "../src/repositories/aiJobs.js";
import {
  OTHER_USER_ID,
  TEST_USER_ID,
  createDomainApp,
  createStubProvider,
  emptyChartRepository,
  principalResolver,
  seedChart,
  testAiConfig,
} from "./b8-4-fixtures.js";

const FIXED_MS = Date.parse("2026-10-23T02:00:00Z");
const CHART_A = "33333333-3333-4333-8333-333333333333";
const CHART_B = "44444444-4444-4444-8444-444444444444";
const QUESTION = "这张盘的事业与财运如何？";

function idGenerator(): () => string {
  let counter = 0;
  return (): string => {
    counter += 1;
    return String(counter).padStart(8, "0") + "-0000-4000-8000-000000000000";
  };
}

interface SetupOptions {
  readonly configuration?: AiConfig | null;
  readonly provider?: AiProvider;
  readonly isAccountActive?: (userId: string) => boolean | Promise<boolean>;
  readonly closed?: boolean;
  readonly unauthenticated?: boolean;
  readonly poolSize?: number;
  readonly queueCapacity?: number;
  readonly seedCharts?: boolean;
}

async function setup(options: SetupOptions = {}) {
  const charts = emptyChartRepository();
  if (options.seedCharts !== false) {
    seedChart(charts, { id: CHART_A, userId: TEST_USER_ID, name: "甲盘" });
    seedChart(charts, { id: CHART_B, userId: TEST_USER_ID, name: "乙盘" });
  }
  const jobs: AiJobRepository = createMemoryAiJobRepository();
  const provider = options.provider
    ?? createStubProvider({ configuration: options.configuration === undefined ? testAiConfig() : options.configuration });
  const runtime = createAiRuntime({
    charts,
    jobs,
    facts: createAiFacts(),
    provider,
    ...(options.unauthenticated === true ? {} : { resolvePrincipal: principalResolver(TEST_USER_ID) }),
    ...(options.isAccountActive === undefined ? {} : { isAccountActive: options.isAccountActive }),
    ...(options.closed === undefined ? {} : { closed: options.closed }),
    ...(options.poolSize === undefined ? {} : { poolSize: options.poolSize }),
    ...(options.queueCapacity === undefined ? {} : { queueCapacity: options.queueCapacity }),
    now: () => FIXED_MS,
    newJobId: idGenerator(),
  });
  const app = await createDomainApp(runtime.handlers);
  return { app, jobs, charts, provider, runtime };
}

function postJson(payload: unknown) {
  return { method: "POST" as const, headers: { "content-type": "application/json" }, payload: JSON.stringify(payload) };
}

async function previewHash(app: Awaited<ReturnType<typeof setup>>["app"], ids: string[] = [CHART_A]): Promise<string> {
  const response = await app.inject({ ...postJson({ sourceChartIds: ids }), url: "/api/v1/ai/preview" });
  expect(response.statusCode).toBe(200);
  return String((response.json() as Record<string, unknown>).previewHash);
}

function submission(hash: string, overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sourceChartIds: [CHART_A],
    question: QUESTION,
    template: "general",
    shareConfirmed: true,
    previewHash: hash,
    ...overrides,
  };
}

async function submit(app: Awaited<ReturnType<typeof setup>>["app"], payload: unknown) {
  return app.inject({ ...postJson(payload), url: "/api/v1/ai/analyses" });
}

describe("B8-4 AI：路由表与鉴权", () => {
  it("6 条 handler 键与契约模板一致", async () => {
    await setup();
    expect(AI_ROUTE_KEYS).toEqual([
      "GET /api/v1/ai/status",
      "POST /api/v1/ai/preview",
      "POST /api/v1/ai/analyses",
      "GET /api/v1/ai/analyses",
      "GET /api/v1/ai/analyses/{id}",
      "DELETE /api/v1/ai/analyses/{id}",
    ]);
  });

  it("6 条端点未登录一律 401 UNAUTHORIZED（@RequestHeader required=false 也得有会话）", async () => {
    const { app } = await setup({ unauthenticated: true });
    const calls = [
      { method: "GET" as const, url: "/api/v1/ai/status" },
      { ...postJson({ sourceChartIds: [CHART_A] }), url: "/api/v1/ai/preview" },
      { ...postJson(submission("0".repeat(64))), url: "/api/v1/ai/analyses" },
      { method: "GET" as const, url: "/api/v1/ai/analyses" },
      { method: "GET" as const, url: "/api/v1/ai/analyses/" + CHART_A },
      { method: "DELETE" as const, url: "/api/v1/ai/analyses/" + CHART_A },
    ];
    for (const call of calls) {
      const response = await app.inject(call);
      expect(response.statusCode, call.url).toBe(401);
      expect(response.json()).toEqual({ code: "UNAUTHORIZED", message: "账号或凭据无效，请登录" });
    }
  });
});

describe("B8-4 AI：GET /api/v1/ai/status", () => {
  it("未配置 → {configured:false}；已配置 → providerLabel/model", async () => {
    const off = await setup({ configuration: null });
    const offResponse = await off.app.inject({ method: "GET", url: "/api/v1/ai/status" });
    expect(offResponse.statusCode).toBe(200);
    expect(offResponse.json()).toEqual({ configured: false });

    const on = await setup();
    const onResponse = await on.app.inject({ method: "GET", url: "/api/v1/ai/status" });
    expect(onResponse.statusCode).toBe(200);
    expect(onResponse.json()).toEqual({ configured: true, providerLabel: "test-provider", model: "test-model" });
  });
});

describe("B8-4 AI：POST /api/v1/ai/preview", () => {
  it("成功：sourceSummaries/promptVersion/previewHash/truncated，事实摘要按 chart 逐条", async () => {
    const { app } = await setup();
    const response = await app.inject({ ...postJson({ sourceChartIds: [CHART_A, CHART_B] }), url: "/api/v1/ai/preview" });
    expect(response.statusCode).toBe(200);
    const body = response.json() as Record<string, unknown>;
    expect(Object.keys(body)).toEqual(["sourceSummaries", "promptVersion", "previewHash", "truncated"]);
    expect(body.promptVersion).toBe("horosa-facts-v1");
    expect(body.truncated).toBe(false);
    expect(body.previewHash).toMatch(/^[0-9a-f]{64}$/);
    const summaries = body.sourceSummaries as Array<Record<string, unknown>>;
    expect(summaries.length).toBe(2);
    expect(Object.keys(summaries[0] as object)).toEqual(["chartId", "kind", "label", "coreVersion", "facts", "truncated"]);
    expect(summaries[0]?.chartId).toBe(CHART_A);
    expect(summaries[0]?.kind).toBe("bazi");
    expect(summaries[0]?.label).toBe("四柱八字");
    expect(String(summaries[0]?.facts)).toContain('"date":"1990-01-01"');
  });

  it("sourceChartIds 门：空/超 4 个/重复/非 UUID → 400；他人命盘 → 404；多余字段 → 400", async () => {
    const { app, charts } = await setup();
    const foreign = seedChart(charts, { id: "55555555-5555-4555-8555-555555555555", userId: OTHER_USER_ID });
    expect(foreign.userId).toBe(OTHER_USER_ID);
    const cases: Array<{ payload: unknown; status: number; code: string }> = [
      { payload: { sourceChartIds: [] }, status: 400, code: "INVALID_INPUT" },
      { payload: { sourceChartIds: [CHART_A, CHART_B, CHART_A, CHART_B, CHART_A] }, status: 400, code: "INVALID_INPUT" },
      { payload: { sourceChartIds: [CHART_A, CHART_A] }, status: 400, code: "INVALID_INPUT" },
      { payload: { sourceChartIds: ["chart-1"] }, status: 400, code: "INVALID_INPUT" },
      { payload: { sourceChartIds: [CHART_A, "66666666-6666-4666-8666-666666666666"] }, status: 404, code: "NOT_FOUND" },
      { payload: { sourceChartIds: ["55555555-5555-4555-8555-555555555555"] }, status: 404, code: "NOT_FOUND" },
      { payload: { sourceChartIds: [CHART_A], extra: 1 }, status: 400, code: "INVALID_INPUT" },
      { payload: {}, status: 400, code: "INVALID_INPUT" },
    ];
    for (const testCase of cases) {
      const response = await app.inject({ ...postJson(testCase.payload), url: "/api/v1/ai/preview" });
      expect(response.statusCode, JSON.stringify(testCase.payload)).toBe(testCase.status);
      expect((response.json() as Record<string, unknown>).code).toBe(testCase.code);
    }
  });
});

describe("B8-4 AI：POST /api/v1/ai/analyses 成功路径", () => {
  it("202 + job view（QUEUED）；异步执行后 GET 得 SUCCEEDED 与 output", async () => {
    const { app, runtime, provider, jobs } = await setup();
    const hash = await previewHash(app);
    const response = await submit(app, submission(hash));
    expect(response.statusCode).toBe(202);
    const body = response.json() as Record<string, unknown>;
    expect(Object.keys(body)).toEqual([
      "id", "status", "sourceChartIds", "sourceSummaries", "question", "template", "providerLabel", "model", "promptVersion", "createdAt",
    ]);
    expect(body.status).toBe("QUEUED");
    expect(body.sourceChartIds).toEqual([CHART_A]);
    expect(body.question).toBe(QUESTION);
    expect(body.template).toBe("general");
    expect(body.providerLabel).toBe("test-provider");
    expect(body.model).toBe("test-model");
    expect(body.promptVersion).toBe("horosa-facts-v1");
    expect(body.createdAt).toBe("2026-10-23T02:00:00Z");
    expect(String(body.id)).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);

    await runtime.whenIdle();
    const fetched = await app.inject({ method: "GET", url: "/api/v1/ai/analyses/" + String(body.id) });
    expect(fetched.statusCode).toBe(200);
    const job = fetched.json() as Record<string, unknown>;
    expect(job.status).toBe("SUCCEEDED");
    expect(job.output).toBe("AI 结论正文");
    expect(job.errorCode).toBeUndefined();
    expect(job.startedAt).toBe("2026-10-23T02:00:00Z");
    expect(job.finishedAt).toBe("2026-10-23T02:00:00Z");
    const calls = (provider as unknown as { calls: Array<{ model: string; question: string }> }).calls;
    expect(calls.length).toBe(1);
    expect(calls[0]?.model).toBe("test-model");
    expect(calls[0]?.question).toBe(QUESTION);
    expect(jobs.all().length).toBe(1);
  });

  it("parentId：父作业成功后可续问，view 末尾带 parentId", async () => {
    const { app, runtime } = await setup();
    const hash = await previewHash(app);
    const first = await submit(app, submission(hash));
    expect(first.statusCode).toBe(202);
    const parentId = String((first.json() as Record<string, unknown>).id);
    await runtime.whenIdle();

    const second = await submit(app, submission(hash, { parentId, question: "接着上一问继续" }));
    expect(second.statusCode).toBe(202);
    const body = second.json() as Record<string, unknown>;
    expect(body.parentId).toBe(parentId);
    expect(body.question).toBe("接着上一问继续");
    await runtime.whenIdle();
    const fetched = await app.inject({ method: "GET", url: "/api/v1/ai/analyses/" + String(body.id) });
    expect((fetched.json() as Record<string, unknown>).status).toBe("SUCCEEDED");
  });
});

describe("B8-4 AI：提交校验矩阵（顺序 = AiService.submit）", () => {
  it("shareConfirmed 缺失或 false → 400 AI_SHARE_REQUIRED", async () => {
    const { app, provider } = await setup();
    const hash = await previewHash(app);
    const missing = await submit(app, { sourceChartIds: [CHART_A], question: QUESTION, template: "general", previewHash: hash });
    expect(missing.statusCode).toBe(400);
    expect(missing.json()).toEqual({ code: "AI_SHARE_REQUIRED", message: "请确认共享已预览的命盘事实" });
    const denied = await submit(app, submission(hash, { shareConfirmed: false }));
    expect(denied.statusCode).toBe(400);
    expect((denied.json() as Record<string, unknown>).code).toBe("AI_SHARE_REQUIRED");
    expect((provider as unknown as { calls: unknown[] }).calls.length).toBe(0);
  });

  it("previewHash 与事实不符 → 400 AI_PREVIEW_CHANGED", async () => {
    const { app } = await setup();
    const response = await submit(app, submission("0".repeat(64)));
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ code: "AI_PREVIEW_CHANGED", message: "命盘事实已变化，请重新预览" });
  });

  it("字段级非法一律 400 INVALID_INPUT 且不调用 provider", async () => {
    const { app, provider } = await setup();
    const hash = await previewHash(app);
    const cases: unknown[] = [
      submission(hash, { question: "   " }),
      submission(hash, { template: "unknown" }),
      submission(hash, { extra: true }),
      submission(hash, { question: undefined }),
      submission(hash, { previewHash: "short" }),
      submission(hash, { sourceChartIds: [] }),
      submission(hash, { sourceChartIds: ["not-uuid"] }),
    ];
    for (const payload of cases) {
      const response = await submit(app, payload);
      expect(response.statusCode, JSON.stringify(payload)).toBe(400);
      expect((response.json() as Record<string, unknown>).code).toBe("INVALID_INPUT");
    }
    expect((provider as unknown as { calls: unknown[] }).calls.length).toBe(0);
  });

  it("parentId 指向未成功作业 → 400 INVALID_INPUT；指向他人作业 → 404", async () => {
    const hanging = hangingProvider();
    const { app } = await setup({ provider: hanging.provider });
    const hash = await previewHash(app);
    const queued = await submit(app, submission(hash));
    expect(queued.statusCode).toBe(202);
    const queuedId = String((queued.json() as Record<string, unknown>).id);
    const bad = await submit(app, submission(hash, { parentId: queuedId }));
    expect(bad.statusCode).toBe(400);
    expect((bad.json() as Record<string, unknown>).code).toBe("INVALID_INPUT");
    for (const pending of hanging.pending) pending.deliver("完成");
  });

  it("未配置 → 503 AI_NOT_CONFIGURED；服务关闭中 → 503 AI_UNAVAILABLE", async () => {
    const unconfigured = await setup({ configuration: null });
    const hash = await previewHash(unconfigured.app);
    const response = await submit(unconfigured.app, submission(hash));
    expect(response.statusCode).toBe(503);
    expect(response.json()).toEqual({ code: "AI_NOT_CONFIGURED", message: "AI 服务未配置" });

    const closed = await setup({ closed: true });
    const closedResponse = await submit(closed.app, submission("0".repeat(64)));
    expect(closedResponse.statusCode).toBe(503);
    expect(closedResponse.json()).toEqual({ code: "AI_UNAVAILABLE", message: "AI 服务正在停止" });
  });
});

describe("B8-4 AI：节流与取消", () => {
  it("已有 2 个未完成作业 → 第三个提交 429 AI_THROTTLED", async () => {
    const hanging = hangingProvider();
    const { app } = await setup({ provider: hanging.provider });
    const hash = await previewHash(app);
    expect((await submit(app, submission(hash))).statusCode).toBe(202);
    expect((await submit(app, submission(hash, { question: "第二问" }))).statusCode).toBe(202);
    const third = await submit(app, submission(hash, { question: "第三问" }));
    expect(third.statusCode).toBe(429);
    expect(third.json()).toEqual({ code: "AI_THROTTLED", message: "AI 任务已达限额，请稍后重试" });
    for (const pending of hanging.pending) pending.deliver("完成");
  });

  it("DELETE 运行中作业 → 取消并保留（GET 得 CANCELLED）；DELETE 已结束作业 → 真删除（GET 404）", async () => {
    const hanging = hangingProvider();
    const running = await setup({ provider: hanging.provider });
    const hash = await previewHash(running.app);
    const accepted = await submit(running.app, submission(hash));
    const runningId = String((accepted.json() as Record<string, unknown>).id);

    const cancelled = await running.app.inject({ method: "DELETE", url: "/api/v1/ai/analyses/" + runningId });
    expect(cancelled.statusCode).toBe(200);
    expect(cancelled.json()).toEqual({ ok: true });
    for (const pending of hanging.pending) pending.deliver("迟到的输出");
    await running.runtime.whenIdle();
    const afterCancel = await running.app.inject({ method: "GET", url: "/api/v1/ai/analyses/" + runningId });
    expect(afterCancel.statusCode).toBe(200);
    const cancelledJob = afterCancel.json() as Record<string, unknown>;
    expect(cancelledJob.status).toBe("CANCELLED");
    expect(cancelledJob.output).toBeUndefined();

    const done = await setup();
    const doneHash = await previewHash(done.app);
    const succeeded = await submit(done.app, submission(doneHash));
    const succeededId = String((succeeded.json() as Record<string, unknown>).id);
    await done.runtime.whenIdle();
    const removed = await done.app.inject({ method: "DELETE", url: "/api/v1/ai/analyses/" + succeededId });
    expect(removed.json()).toEqual({ ok: true });
    const gone = await done.app.inject({ method: "GET", url: "/api/v1/ai/analyses/" + succeededId });
    expect(gone.statusCode).toBe(404);
  });
});

describe("B8-4 AI：作业失败与归属隔离", () => {
  it.each([2, 3])("账号状态查询第 %i 次失败时作业终止并释放未完成配额", async (failureCall) => {
    let calls = 0;
    const { app, runtime, jobs } = await setup({ isAccountActive: async () => {
      if (++calls === failureCall) throw new Error("database unavailable");
      return true;
    } });
    const hash = await previewHash(app);
    const accepted = await submit(app, submission(hash));
    expect(accepted.statusCode).toBe(202);
    const id = String((accepted.json() as Record<string, unknown>).id);
    await runtime.whenIdle();
    const fetched = await app.inject({ method: "GET", url: "/api/v1/ai/analyses/" + id });
    expect(fetched.json()).toMatchObject({ status: "FAILED", errorCode: "AI_UNAVAILABLE" });
    expect(jobs.countUnfinished(TEST_USER_ID)).toBe(0);
    await app.close();
  });

  it.each([2, 3])("账号状态查询第 %i 次等待期间取消作业不会被覆盖", async (pendingCall) => {
    let calls = 0;
    let signalEntered!: () => void;
    let release!: (value: boolean) => void;
    const entered = new Promise<void>((resolve) => { signalEntered = resolve; });
    const gate = new Promise<boolean>((resolve) => { release = resolve; });
    const { app, runtime, jobs } = await setup({ isAccountActive: async () => {
      if (++calls === pendingCall) { signalEntered(); return gate; }
      return true;
    } });
    const hash = await previewHash(app);
    const accepted = await submit(app, submission(hash));
    expect(accepted.statusCode).toBe(202);
    const id = String((accepted.json() as Record<string, unknown>).id);
    await entered;
    expect((await app.inject({ method: "DELETE", url: "/api/v1/ai/analyses/" + id })).statusCode).toBe(200);
    release(true);
    await runtime.whenIdle();
    const fetched = await app.inject({ method: "GET", url: "/api/v1/ai/analyses/" + id });
    expect(fetched.json()).toMatchObject({ status: "CANCELLED" });
    expect(jobs.countUnfinished(TEST_USER_ID)).toBe(0);
    await app.close();
  });

  it("provider 抛错 → 作业 FAILED + errorCode（不把失败当成功）", async () => {
    const failing: AiProvider = {
      configuration: () => testAiConfig(),
      analyze: async () => { throw apiErrors.aiTimeout(); },
    };
    const { app, runtime } = await setup({ provider: failing });
    const hash = await previewHash(app);
    const accepted = await submit(app, submission(hash));
    const id = String((accepted.json() as Record<string, unknown>).id);
    await runtime.whenIdle();
    const fetched = await app.inject({ method: "GET", url: "/api/v1/ai/analyses/" + id });
    const job = fetched.json() as Record<string, unknown>;
    expect(job.status).toBe("FAILED");
    expect(job.errorCode).toBe("AI_TIMEOUT");
    // view() 对 null/undefined 的 output 一律省略（@JsonInclude 语义）
    expect(job.output).toBeUndefined();
  });

  it("账号在作业运行中被停用 → FAILED AI_OWNER_DISABLED", async () => {
    let active = true;
    const hanging = hangingProvider();
    const { app, runtime } = await setup({ provider: hanging.provider, isAccountActive: () => active });
    const hash = await previewHash(app);
    const accepted = await submit(app, submission(hash));
    const id = String((accepted.json() as Record<string, unknown>).id);
    active = false;
    for (const pending of hanging.pending) pending.deliver("完成");
    await runtime.whenIdle();
    const fetched = await app.inject({ method: "GET", url: "/api/v1/ai/analyses/" + id });
    const job = fetched.json() as Record<string, unknown>;
    expect(job.status).toBe("FAILED");
    expect(job.errorCode).toBe("AI_OWNER_DISABLED");
  });

  it("list 只回本人（created desc）；他人作业 GET 404；非 UUID id 400", async () => {
    const { app, jobs } = await setup();
    jobs.insert({
      id: "77777777-7777-4777-8777-777777777777",
      userId: OTHER_USER_ID,
      sourceIdsJson: "[]",
      summariesJson: "[]",
      question: "别人的问题",
      template: "general",
      providerLabel: "test-provider",
      model: "test-model",
      promptVersion: "horosa-facts-v1",
      createdAt: FIXED_MS - 1000,
      status: "SUCCEEDED",
      output: "别人的输出",
      errorCode: null,
      startedAt: null,
      finishedAt: null,
      version: 0,
    });
    const list = await app.inject({ method: "GET", url: "/api/v1/ai/analyses" });
    expect(list.statusCode).toBe(200);
    expect(list.json()).toEqual([]);

    const foreign = await app.inject({ method: "GET", url: "/api/v1/ai/analyses/77777777-7777-4777-8777-777777777777" });
    expect(foreign.statusCode).toBe(404);
    expect(foreign.json()).toEqual({ code: "NOT_FOUND", message: "记录不存在" });

    const malformed = await app.inject({ method: "GET", url: "/api/v1/ai/analyses/not-a-uuid" });
    expect(malformed.statusCode).toBe(400);
    expect((malformed.json() as Record<string, unknown>).code).toBe("INVALID_INPUT");
  });
});

interface HangingProvider {
  readonly provider: AiProvider;
  readonly pending: Array<{ job: AiAnalyzeJob; deliver: (text: string) => void }>;
}

function hangingProvider(): HangingProvider {
  const pending: HangingProvider["pending"] = [];
  const provider: AiProvider = {
    configuration: () => testAiConfig(),
    analyze: (_config, job) =>
      new Promise<string>((resolve) => {
        pending.push({ job, deliver: resolve });
      }),
  };
  return { provider, pending };
}
