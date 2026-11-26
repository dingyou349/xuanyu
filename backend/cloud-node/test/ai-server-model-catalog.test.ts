import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/app.js";
import { createModelCatalog } from "../src/ai/modelCatalog.js";

const config = () => ({ endpoint: "https://fixture.example/v1/chat/completions", apiKey: "fixture-secret",
  model: "default-model", label: "Fixture", tokenField: "max_tokens" as const, timeoutMs: 5000 });

describe("server model catalogue", () => {
  it("lists the provider's permitted models and forwards a chosen permitted model without exposing credentials", async () => {
    const sent: unknown[] = [];
    const reserve = vi.fn(async () => {});
    const chatFetch: typeof fetch = async (input, init) => {
      if (String(input).endsWith("/models")) {
        expect(init?.headers).toMatchObject({ Authorization: "Bearer fixture-secret" });
        return Response.json({ data: [{ id: "default-model" }, { id: "second-model", secret: "private" },
          { id: "second-model" }, { id: "bad model" }] });
      }
      sent.push(JSON.parse(String(init?.body)));
      return new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n',
        { headers: { "content-type": "text/event-stream" } });
    };
    const app = await buildServer({ publicApi: true, chatConfig: config, chatFetch,
      chatQuota: { reserve }, authThrottle: { check: async () => {} } });
    try {
      expect((await app.inject({ url: "/api/v1/ai/status?includeModels=1" })).statusCode).toBe(401);
      const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
        { email: "model-catalog@example.test", password: "Synthetic-42!", displayName: "Test" } });
      const headers = { authorization: `Bearer ${registration.json().accessToken}` };
      const catalogue = await app.inject({ url: "/api/v1/ai/status?includeModels=1", headers });
      expect(catalogue.statusCode).toBe(200);
      expect(catalogue.json()).toMatchObject({ configured: true, model: "default-model", models: ["default-model", "second-model"] });
      expect(catalogue.body).not.toContain("fixture-secret");
      expect(catalogue.body).not.toContain("private");
      const body = { messages: [{ role: "user", content: "hello" }] };
      const denied = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", headers,
        payload: { ...body, model: "not-permitted" } });
      expect(denied.statusCode).toBe(400);
      expect(reserve).not.toHaveBeenCalled();
      const response = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", headers,
        payload: { ...body, model: "second-model" } });
      expect(response.statusCode).toBe(200);
      expect(response.body).toContain("[DONE]");
      expect(sent).toEqual([expect.objectContaining({ model: "second-model" })]);
      expect(reserve).toHaveBeenCalledTimes(1);
    } finally { await app.close(); }
  });

  it("fails closed for explicit models if the provider catalogue cannot be read", async () => {
    const reserve = vi.fn(async () => {});
    const chatFetch: typeof fetch = async () => new Response("private provider error", { status: 503 });
    const app = await buildServer({ chatConfig: config, chatFetch, chatQuota: { reserve } });
    try {
      const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
        { email: "model-catalog-offline@example.test", password: "Synthetic-42!", displayName: "Test" } });
      const headers = { authorization: `Bearer ${registration.json().accessToken}` };
      const catalogue = await app.inject({ url: "/api/v1/ai/status?includeModels=1", headers });
      expect(catalogue.statusCode).toBe(503);
      expect(catalogue.body).not.toContain("private provider error");
      const response = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", headers,
        payload: { messages: [{ role: "user", content: "hello" }], model: "second-model" } });
      expect(response.statusCode).toBe(503);
      expect(reserve).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });

  it("refreshes a cached catalogue after the short refresh interval", async () => {
    let now = 100_000;
    const clock = vi.spyOn(Date, "now").mockImplementation(() => now);
    let model = "first";
    const fetcher: typeof fetch = async () => Response.json({ data: [{ id: model }] });
    try {
      const catalogue = createModelCatalog(fetcher);
      expect(await catalogue.list(config())).toEqual(["first"]);
      model = "second";
      expect(await catalogue.list(config())).toEqual(["first"]);
      now += 6_000;
      expect(await catalogue.list(config(), true)).toEqual(["second"]);
    } finally { clock.mockRestore(); }
  });

  it("probes independently of the normal cache and its in-flight read", async () => {
    let release!: () => void, started!: () => void, requests = 0;
    const gate = new Promise<void>(resolve => { release = resolve; });
    const ready = new Promise<void>(resolve => { started = resolve; });
    const catalogue = createModelCatalog(async () => {
      requests++;
      if (requests === 1) { started(); await gate; return Response.json({ data: [{ id: "cached" }] }); }
      return Response.json({ data: [{ id: "fresh" }] });
    });
    const old = catalogue.list(config());
    await ready;
    try {
      expect(await catalogue.probe(config())).toEqual(["fresh"]);
      expect(requests).toBe(2);
    } finally { release(); }
    expect(await old).toEqual(["cached"]);
    expect(await catalogue.list(config(), true)).toEqual(["cached"]);
    expect(requests).toBe(2);
  });

  it("reads documented model metadata and drops malformed values and reflected credentials", async () => {
    const upstream = vi.fn<typeof fetch>(async () => Response.json({ data: [
      { id: 'analysis-model', name: 'Analysis model', description: 'Upstream description', context_length: 128000, max_output_tokens: 384,
        type: 'chat', pricing: { input: '123' } },
      { id: 'relay-model', name: 'prefix-fixture-secret', description: 'text\u0000value', context_length: -1,
        top_provider: { max_completion_tokens: 1536 }, type: 'bogus' },
      { id: 'plain-id' }, { id: 'echo-fixture-secret' },
      { id: 'analysis-model', name: 'Duplicate that must not replace the first' },
    ] }));
    const catalog = createModelCatalog(upstream);
    expect(await catalog.probeWithDetails(config())).toEqual({ models: ['analysis-model', 'relay-model', 'plain-id'], modelDetails: [
      { id: 'analysis-model', name: 'Analysis model', description: 'Upstream description', contextLength: 128000, maxOutputTokens: 384, type: 'chat' },
      { id: 'relay-model', maxOutputTokens: 1536 },
    ] });
    expect(String(upstream.mock.calls[0]?.[0])).toBe('https://fixture.example/v1/models');
    expect(String(upstream.mock.calls[1]?.[0])).toMatch(/\/models\?include=name,description,context_length,max_output_tokens,type$/);
    expect(upstream.mock.calls[1]?.[1]).toMatchObject({ method: 'GET', redirect: 'manual' });
  });

  it("keeps the standard catalog authoritative and adds extended fields by model ID", async () => {
    const upstream: typeof fetch = async input => Response.json({ data: String(input).includes('?include=') ? [
      { id: 'ordinary-model', name: 'Detailed name', context_length: 16384 }, { id: 'extension-only', name: 'Do not import' },
    ] : [
      { id: 'active-model' }, { id: 'ordinary-model', name: 'Boring name', max_output_tokens: 2000 },
    ] });
    expect(await createModelCatalog(upstream).probeWithDetails(config())).toEqual({
      models: ['active-model', 'ordinary-model'],
      modelDetails: [{ id: 'ordinary-model', name: 'Detailed name', contextLength: 16384, maxOutputTokens: 2000 }],
    });
  });

  it.each([
    ["unsupported", () => new Response(null, { status: 400 })],
    ["empty", () => Response.json({ data: [] })],
    ["unusable", () => Response.json({ data: [{ id: 'invalid id' }, { id: 'echo-fixture-secret' }] })],
  ])("falls back to the plain catalog when the extended response is %s", async (_, extended) => {
    const upstream = vi.fn<typeof fetch>(async input => String(input).includes('?include=')
      ? extended() : Response.json({ data: [{ id: 'plain-id' }] }));
    expect(await createModelCatalog(upstream).probeWithDetails(config())).toEqual({ models: ['plain-id'], modelDetails: [] });
    expect(upstream).toHaveBeenCalledTimes(2);
  });

  it("retains time for the plain catalog when optional metadata times out", async () => {
    vi.useFakeTimers();
    try {
      const upstream = vi.fn<typeof fetch>(async (input, init) => {
        if (!String(input).includes('?include=')) return Response.json({ data: [{ id: 'plain-id' }] });
        return new Promise((_, reject) => {
          const signal = init!.signal!;
          signal.addEventListener('abort', () => reject(signal.reason), { once: true });
        });
      });
      const listing = createModelCatalog(upstream).probeWithDetails(config()).catch(error => error);
      await vi.advanceTimersByTimeAsync(config().timeoutMs);
      expect(await listing).toEqual({ models: ['plain-id'], modelDetails: [] });
      expect(upstream).toHaveBeenCalledTimes(2);
    } finally { vi.useRealTimers(); }
  });

  it("drops model fields containing the outbound credential for stored keys with surrounding spaces", async () => {
    const listing = await createModelCatalog(async () => Response.json({ data: [
      { id: 'prefix-fixture-secret' },
      { id: 'safe-model', name: 'Safe model', description: 'Bearer fixture-secret' },
    ] })).probeWithDetails({ ...config(), apiKey: '  fixture-secret  ' });
    expect(listing).toEqual({ models: ['safe-model'], modelDetails: [{ id: 'safe-model', name: 'Safe model' }] });
  });
});
