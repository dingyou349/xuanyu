import { describe, expect, it, vi } from "vitest";
import { once } from "node:events";
import { buildServer } from "../src/app.js";
import { createChatHandlers } from "../src/ai/chatRoutes.js";
import { createDomainApp, principalResolver } from "./b8-4-fixtures.js";

const config = () => ({ endpoint: "https://fixture.example/chat/completions", apiKey: "fixture-secret",
  model: "fixture-model", label: "Fixture", tokenField: "max_tokens" as const, timeoutMs: 5000 });

const streamPath = "/api/v1/ai/chat/stream";
const userMessage = { role: "user", content: "Read the chart" };
const chartTool = {
  type: "function",
  function: {
    name: "lookup_chart",
    description: "Retrieve a chart available to the current user",
    parameters: { type: "object", properties: { subject: { type: "string" } }, required: ["subject"], additionalProperties: false },
  },
};
const piRequest = { agent: "pi-v1", tools: [chartTool], messages: [userMessage] };
const chartCall = { id: "call_a", type: "function", function: { name: "lookup_chart", arguments: '{"subject":"星盘"}' } };
const assistantMessage = { role: "assistant", content: "", tool_calls: [chartCall] };
const toolMessage = { role: "tool", content: '{"chart":"sample"}', tool_call_id: "call_a" };

async function piAccount(app: Awaited<ReturnType<typeof buildServer>>, email: string) {
  const response = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload: {
    email, password: "Synthetic-42!", displayName: "Test",
  } });
  expect(response.statusCode).toBe(200);
  const { accessToken, user } = response.json();
  return { headers: { authorization: `Bearer ${accessToken}` }, userId: user.id };
}

function providerStream(choices: Array<Record<string, unknown>>) {
  const data = choices.map((choice) => `data: ${JSON.stringify({ provider_private: "not public", choices: [choice] })}\r\n\r\n`).join("");
  const bytes = new TextEncoder().encode(`${data}data: [DONE]\r\n\r\n`);
  const body = new ReadableStream<Uint8Array>({ start(controller) {
    for (let offset = 0; offset < bytes.length; offset += 17) controller.enqueue(bytes.subarray(offset, offset + 17));
    controller.close();
  } });
  return new Response(body, { headers: { "content-type": "text/event-stream" } });
}

describe("Node chat streaming", () => {
  it('tests a model using actual streaming and keeps upstream response data private', async () => {
    const {createProviderChatProbe} = await import('../src/ai/providerChatStream.js');
    const sample = config();
    const fetcher = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(providerStream([{delta:{content:'synthetic upstream answer'},finish_reason:'stop'}]))
      .mockResolvedValueOnce(new Response('upstream may echo a credential', {status:429}))
      .mockResolvedValueOnce(new Response('data: {"choices":[{"delta":{"content":"unfinished"}}]}\n\n',
        {headers:{'content-type':'text/event-stream'}}))
      .mockResolvedValueOnce(providerStream([{delta:{},finish_reason:'stop'}]));
    const probe=createProviderChatProbe(fetcher);
    expect(await probe(sample)).toEqual({status:'ok',upstreamStatus:200,elapsedMs:expect.any(Number)});
    expect(await probe(sample)).toEqual({status:'rejected',upstreamStatus:429,elapsedMs:expect.any(Number)});
    expect(await probe(sample)).toMatchObject({status:'invalid_response'});
    expect(await probe(sample)).toMatchObject({status:'invalid_response'});
    const [url, init] = fetcher.mock.calls[0]!;
    expect(url).toBe(sample.endpoint);
    expect(init?.redirect).toBe('manual');
    expect(new Headers(init?.headers).get('authorization')).toBe(`Bearer ${sample.apiKey}`);
    expect(JSON.parse(String(init?.body))).toEqual({model:sample.model,stream:true,max_tokens:256,
      messages:[{role:'user',content:'Reply with OK.'}]});
  });
  it("registers conversation handlers through the contract and scopes storage to the signed-in account", async () => {
    const list = vi.fn(async (_owner: string) => [{ revision: 1, session: { id: "existing" } }]);
    const save = vi.fn(async (_owner: string, id: string, _input: unknown) => ({ revision: 2, session: { id } }));
    const app = await buildServer({ chatStore: { list, save } });
    try {
      const keys = new Set(app.horosa.routes.filter((route) => route.implemented).map((route) => `${route.method} ${route.path}`));
      expect(keys).toContain("GET /api/v1/ai/conversations");
      expect(keys).toContain("POST /api/v1/ai/conversations/{id}");
      expect(keys).toContain("POST /api/v1/ai/chat/stream");
      expect((await app.inject({ url: "/api/v1/ai/conversations" })).statusCode).toBe(401);
      const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
        { email: "contract-conversation@example.test", password: "Synthetic-42!", displayName: "Test" } });
      const { accessToken, user } = registration.json();
      const headers = { authorization: `Bearer ${accessToken}` };
      const listed = await app.inject({ url: "/api/v1/ai/conversations", headers });
      expect(listed.json()).toEqual([{ revision: 1, session: { id: "existing" } }]);
      expect(list).toHaveBeenCalledExactlyOnceWith(user.id);
      const payload = { expectedRevision: 1, session: { id: "test" } };
      const saved = await app.inject({ method: "POST", url: "/api/v1/ai/conversations/test", headers, payload });
      expect(saved.json()).toEqual({ revision: 2, session: { id: "test" } });
      expect(save).toHaveBeenCalledExactlyOnceWith(user.id, "test", payload);
    } finally { await app.close(); }
  });

  it("requires an account, rejects client endpoint overrides, and filters upstream fields", async () => {
    const bodies: Record<string, unknown>[] = [];
    const chatFetch: typeof fetch = async (_url, init) => {
      bodies.push(JSON.parse(String(init?.body)));
      return new Response('data: {"secret":"fixture-secret","choices":[{"delta":{"content":"ok","other":"private","tool_calls":[{"index":0,"id":"provider_call"}]}}]}\n\ndata: [DONE]\n\n',
        { headers: { "content-type": "text/event-stream" } });
    };
    const app = await buildServer({ chatConfig: config, chatFetch });
    try {
      const body = { messages: [{ role: "user", content: "hello" }] };
      expect((await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", payload: body })).statusCode).toBe(401);
      const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
        { email: "stream-test@example.test", password: "Synthetic-42!", displayName: "Test" } });
      const headers = { authorization: `Bearer ${registration.json().accessToken}` };
      expect((await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", headers,
        payload: { ...body, endpoint: "https://untrusted.example" } })).statusCode).toBe(400);
      const response = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", headers, payload: body });
      expect(response.statusCode).toBe(200);
      expect(response.body).toBe('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n');
      expect(bodies[0]).not.toHaveProperty("tools");
      expect(bodies[0]).not.toHaveProperty("temperature");
      expect(bodies[0]).not.toHaveProperty("top_p");
      const sampled = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", headers,
        payload: { ...body, temperature: 0, top_p: 0.8 } });
      expect(sampled.statusCode).toBe(200);
      expect(bodies[1]).toMatchObject({ temperature: 0, top_p: 0.8 });
      for (const invalid of [{ temperature: 2.1 }, { temperature: "0.5" }, { top_p: -0.1 }, { top_p: 1.1 }, { tools: [] },
        { messages: [userMessage, assistantMessage, toolMessage] }]) {
        expect((await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", headers, payload: { ...body, ...invalid } })).statusCode).toBe(400);
      }
      expect(bodies).toHaveLength(2);
    } finally { await app.close(); }
  });

  it("sends Pi tool declarations and streams only validated fields with interleaved arguments", async () => {
    const bodies: unknown[] = [];
    const reserve = vi.fn(async (_ownerId: string) => {});
    const chartArgumentsStart = '{"subject":"星';
    const chartArgumentsEnd = '盘"}';
    const chartArgumentsOther = '{"subject":"乙"}';
    const first = { index: 0, id: "call_a", type: "function", function: { name: "lookup_", arguments: chartArgumentsStart } };
    const firstContinuation = { index: 0, function: { name: "chart", arguments: chartArgumentsEnd } };
    const second = { index: 1, id: "call_b", type: "function", function: { name: "lookup_chart", arguments: chartArgumentsOther } };
    const chatFetch: typeof fetch = async (_url, init) => {
      bodies.push(JSON.parse(String(init?.body)));
      return providerStream([
        { delta: { content: "Checking", reasoning_content: "Chart lookup", role: "assistant", tool_calls: [
          { ...first, provider_private: "private call", function: { ...first.function, provider_private: "private function" } },
        ] } },
        { delta: { reasoning: "Chart lookup reasoning", tool_calls: [second, firstContinuation] } },
        { delta: {}, finish_reason: "tool_calls", provider_private: "private finish" },
      ]);
    };
    const app = await buildServer({ chatConfig: config, chatFetch, chatQuota: { reserve } });
    try {
      const { headers, userId } = await piAccount(app, "pi-stream@example.test");
      const response = await app.inject({ method: "POST", url: streamPath, headers, payload: piRequest });
      expect(response.statusCode).toBe(200);
      expect(bodies).toEqual([{ model: "fixture-model", stream: true, max_tokens: 2048,
        messages: [{ role: "user", content: "Read the chart" }], tools: [chartTool] }]);
      expect(reserve).toHaveBeenCalledExactlyOnceWith(userId);
      expect(response.body.split("\n\n")).toEqual([
        `data: ${JSON.stringify({ choices: [{ delta: { content: "Checking", reasoning_content: "Chart lookup", tool_calls: [first] } }] })}`,
        `data: ${JSON.stringify({ choices: [{ delta: { reasoning: "Chart lookup reasoning", tool_calls: [second, firstContinuation] } }] })}`,
        'data: {"choices":[{"delta":{},"finish_reason":"tool_calls"}]}',
        "data: [DONE]",
        "",
      ]);
    } finally { await app.close(); }
  });

  it("uses the registered provider transport and configured limits for Pi requests", async () => {
    const endpoint = "https://registered.example/v1/chat/completions";
    const resolve = vi.fn(async () => ({ mode: "managed" as const, models: ["registered-model"],
      config: { ...config(), endpoint, registered: true, model: "registered-model", tokenField: "max_completion_tokens" as const,
        modelSettings: { maxTokens: 1700, trialMaxTokens: 700, temperature: 0.4 } },
    }));
    const calls: unknown[] = [];
    const providerFetch: typeof fetch = async (url, init) => {
      calls.push({ url, redirect: init?.redirect, body: JSON.parse(String(init?.body)) });
      return providerStream([{ delta: { content: "Registered answer" }, finish_reason: "stop" }]);
    };
    const app = await createDomainApp(createChatHandlers({ resolvePrincipal: principalResolver(), configuration: () => null,
      providerRegistry: { resolve }, providerFetch }));
    try {
      const response = await app.inject({ method: "POST", url: streamPath, headers: { authorization: "Bearer synthetic" },
        payload: { ...piRequest, model: "registered-model" } });
      expect(response.statusCode).toBe(200);
      expect(response.body).toContain("Registered answer");
      expect(resolve).toHaveBeenCalledExactlyOnceWith({ model: "registered-model" });
      expect(calls).toEqual([{ url: endpoint, redirect: "manual", body: { model: "registered-model", stream: true,
        max_completion_tokens: 1700, temperature: 0.4, messages: [userMessage], tools: [chartTool] } }]);
    } finally { await app.close(); }
  });

  it("keeps completed Pi tool history when no tools are available to the follow-up turn", async () => {
    const bodies: unknown[] = [];
    const chatFetch: typeof fetch = async (_url, init) => {
      bodies.push(JSON.parse(String(init?.body)));
      return providerStream([{ delta: { content: "Chart retrieved", tool_calls: null }, finish_reason: "stop" }]);
    };
    const app = await buildServer({ chatConfig: config, chatFetch });
    try {
      const { headers } = await piAccount(app, "pi-follow-up@example.test");
      const messages = [userMessage, assistantMessage, toolMessage];
      const response = await app.inject({ method: "POST", url: streamPath, headers,
        payload: { agent: "pi-v1", tools: [], messages } });
      expect(response.statusCode).toBe(200);
      expect(response.body).toContain('"content":"Chart retrieved"');
      expect(response.body).toContain("[DONE]");
      expect(bodies).toEqual([{ model: "fixture-model", stream: true, max_tokens: 2048, messages }]);

      const newTool = { ...chartTool, function: { ...chartTool.function, name: "describe_chart" } };
      const nextUserMessage = { role: "user", content: "Describe the result" };
      const nextMessages = [...messages, nextUserMessage];
      const next = await app.inject({ method: "POST", url: streamPath, headers,
        payload: { agent: "pi-v1", tools: [newTool], messages: nextMessages } });
      expect(next.statusCode).toBe(200);
      expect(bodies[1]).toMatchObject({ messages: nextMessages, tools: [newTool] });
    } finally { await app.close(); }
  });

  it.each(["deepseek-reasoner", "fixture-model"])("limits Pi continuation reasoning to DeepSeek (%s)", async model => {
    const bodies: Array<{ messages: unknown[] }> = [];
    const chatFetch: typeof fetch = async (_url, init) => {
      bodies.push(JSON.parse(String(init?.body)));
      return providerStream([{ delta: { content: "Answer" }, finish_reason: "stop" }]);
    };
    const app = await buildServer({ chatConfig: () => ({ ...config(), model }), chatFetch });
    try {
      const { headers } = await piAccount(app, "pi-reasoning@example.test");
      const assistant = { ...assistantMessage, reasoning_content: "Model reasoning for the current tool round" };
      const response = await app.inject({ method: "POST", url: streamPath, headers, payload: {
        ...piRequest, messages: [userMessage, assistant, toolMessage],
      } });
      expect(response.statusCode).toBe(200);
      expect(bodies[0]?.messages[1]).toEqual(model === "deepseek-reasoner" ? assistant : assistantMessage);
    } finally { await app.close(); }
  });

  it("rejects unmatched, duplicate, unknown, or malformed Pi tool history before reserving quota", async () => {
    const reserve = vi.fn(async (_ownerId: string) => {});
    const chatFetch = vi.fn<typeof fetch>();
    const app = await buildServer({ chatConfig: config, chatFetch, chatQuota: { reserve } });
    try {
      const { headers } = await piAccount(app, "pi-invalid-history@example.test");
      const histories = [
        [userMessage, toolMessage],
        [userMessage, assistantMessage],
        [userMessage, assistantMessage, { ...toolMessage, tool_call_id: "call_other" }],
        [userMessage, assistantMessage, { ...toolMessage, name: "lookup_chart" }],
        [userMessage, assistantMessage, toolMessage, toolMessage],
        [userMessage, assistantMessage, toolMessage, assistantMessage, toolMessage],
        [userMessage, assistantMessage, userMessage, toolMessage],
        ...[
          { ...chartCall, id: "../bad" },
          { ...chartCall, function: { ...chartCall.function, name: "unknown_tool" } },
          { ...chartCall, function: { ...chartCall.function, arguments: '{"unfinished"' } },
          { ...chartCall, function: { ...chartCall.function, arguments: '[]' } },
        ].map((call) => [userMessage, { ...assistantMessage, tool_calls: [call] }, toolMessage]),
      ];
      for (const messages of histories) {
        const response = await app.inject({ method: "POST", url: streamPath, headers, payload: { ...piRequest, messages } });
        expect(response.statusCode).toBe(400);
        expect(response.json()).toMatchObject({ code: "INVALID_INPUT" });
      }
      expect(reserve).not.toHaveBeenCalled();
      expect(chatFetch).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });

  it("rejects unsafe declarations and bounds Pi payloads before the provider call", async () => {
    const chatFetch = vi.fn<typeof fetch>();
    const app = await buildServer({ chatConfig: config, chatFetch });
    try {
      const { headers } = await piAccount(app, "pi-invalid-declaration@example.test");
      const functionWith = (changes: Record<string, unknown>) => [{ ...chartTool, function: { ...chartTool.function, ...changes } }];
      let deep: unknown = { type: "string" };
      for (let depth = 0; depth < 18; depth += 1) deep = { type: "object", properties: { next: deep } };
      const bodies = [
        { ...piRequest, agent: "another-agent" },
        { ...piRequest, tools: [chartTool, chartTool] },
        { ...piRequest, tools: Array.from({ length: 13 }, (_, n) => functionWith({ name: `tool_${n}` })[0]) },
        { ...piRequest, tools: functionWith({ name: "web.fetch" }) },
        { ...piRequest, tools: functionWith({ description: "a".repeat(2049) }) },
        { ...piRequest, tools: functionWith({ parameters: { type: "array" } }) },
        { ...piRequest, tools: functionWith({ parameters: deep }) },
        { ...piRequest, tools: functionWith({ parameters: { type: "object", description: "a".repeat(16_384) } }) },
        { ...piRequest, messages: [{ role: "user", content: "星".repeat(171_000) }] },
      ];
      for (const payload of bodies) {
        const response = await app.inject({ method: "POST", url: streamPath, headers, payload });
        expect(response.statusCode).toBe(400);
        expect(response.json()).toMatchObject({ code: "INVALID_INPUT" });
      }
      expect(chatFetch).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });

  it("keeps Pi out of the anonymous trial and only reserves trial quota for a legacy request", async () => {
    const authorize = vi.fn(async () => {});
    const reserve = vi.fn(async (_ownerId: string) => {});
    const chatFetch = vi.fn<typeof fetch>(async () => providerStream([{ delta: { content: "Legacy trial" }, finish_reason: "stop" }]));
    const app = await buildServer({ chatConfig: config, chatFetch, chatQuota: { reserve }, trialGuard: { authorize } });
    try {
      const trial = { token: "synthetic-verification-token", device: "a".repeat(43) };
      const guest = await app.inject({ method: "POST", url: streamPath, payload: { ...piRequest, trial } });
      expect(guest.statusCode).toBe(401);
      const noTools = await app.inject({ method: "POST", url: streamPath, payload: { ...piRequest, tools: [], trial } });
      expect(noTools.statusCode).toBe(401);
      const { headers } = await piAccount(app, "pi-no-trial@example.test");
      const signed = await app.inject({ method: "POST", url: streamPath, headers, payload: { ...piRequest, trial } });
      expect(signed.statusCode).toBe(400);
      expect(authorize).not.toHaveBeenCalled();
      expect(reserve).not.toHaveBeenCalled();
      expect(chatFetch).not.toHaveBeenCalled();

      const legacy = await app.inject({ method: "POST", url: streamPath, payload: { messages: [userMessage], trial } });
      expect(legacy.statusCode).toBe(200);
      expect(legacy.body).toContain("Legacy trial");
      expect(authorize).toHaveBeenCalledExactlyOnceWith(expect.objectContaining(trial));
      expect(reserve).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });

  it("ends Pi streams with an SSE error when calls are incomplete or outside the declared tool set", async () => {
    const call = { index: 0, ...chartCall };
    const finish = { delta: {}, finish_reason: "tool_calls" };
    const streams = [
      [{ delta: { tool_calls: [{ ...call, function: { ...call.function, name: "unknown_provider_tool" } }] } }, finish],
      [{ delta: { tool_calls: [{ ...call, function: { ...call.function, name: "lookup_" } }] } }, finish],
      [{ delta: { tool_calls: [{ ...call, function: { ...call.function, arguments: '{"subject":' } }] } }, finish],
      [{ delta: { tool_calls: [{ ...call, index: -1 }] } }, finish],
      [{ delta: { tool_calls: [call, { ...call, index: 1 }] } }, finish],
      [{ delta: { tool_calls: [call] } }],
      [{ delta: { tool_calls: [call] } }, { delta: {}, finish_reason: "stop" }],
      [{ index: 1, delta: { tool_calls: [call] } }, finish],
      [finish],
    ];
    let events: Parameters<typeof providerStream>[0] = [];
    const chatFetch: typeof fetch = async () => providerStream(events);
    const app = await buildServer({ chatConfig: config, chatFetch });
    try {
      const { headers } = await piAccount(app, "pi-invalid-response@example.test");
      for (const stream of streams) {
        events = stream;
        const response = await app.inject({ method: "POST", url: streamPath, headers, payload: piRequest });
        expect(response.statusCode).toBe(200);
        expect(response.body).toContain("event: error\ndata: AI_UNAVAILABLE\n\n");
        expect(response.body).not.toContain("[DONE]");
        expect(response.body).not.toContain("unknown_provider_tool");
      }
    } finally { await app.close(); }
  });

  it("refuses malformed Pi frames and never combines alternative completions", async () => {
    let body = "";
    const app = await buildServer({ chatConfig: config, chatFetch: async () =>
      new Response(body, { headers: { "content-type": "text/event-stream" } }) });
    try {
      const { headers } = await piAccount(app, "pi-framing@example.test");
      const alternate = JSON.stringify({ choices: [{ delta: {} }, { delta: {} }] });
      for (const invalid of ["{broken", alternate]) {
        body = `data: ${invalid}\n\ndata: {"choices":[{"delta":{"content":"answer"},"finish_reason":"stop"}]}\n\ndata: [DONE]\n\n`;
        const response = await app.inject({ method: "POST", url: streamPath, headers, payload: piRequest });
        expect(response.statusCode).toBe(200);
        expect(response.body).toContain("event: error");
        expect(response.body).not.toContain("[DONE]");
      }
    } finally { await app.close(); }
  });

  it("forwards the completion status without exposing unknown provider details", async () => {
    let reason = "length";
    const chatFetch: typeof fetch = async () => new Response(
      `data: {"choices":[{"delta":{"content":"partial"}}]}\n\ndata: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: reason }] })}\n\ndata: [DONE]\n\n`,
      { headers: { "content-type": "text/event-stream" } },
    );
    const app = await buildServer({ chatConfig: config, chatFetch });
    try {
      const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
        { email: "finish-reason@example.test", password: "Synthetic-42!", displayName: "Test" } });
      const request = { method: "POST" as const, url: "/api/v1/ai/chat/stream",
        headers: { authorization: `Bearer ${registration.json().accessToken}` },
        payload: { messages: [{ role: "user", content: "hello" }] } };
      const limited = await app.inject(request);
      expect(limited.body).toContain('"finish_reason":"length"');
      expect(limited.body).toContain('"content":"partial"');
      reason = "private-provider-diagnostic";
      const unknown = await app.inject(request);
      expect(unknown.body).toContain('"finish_reason":"unknown"');
      expect(unknown.body).not.toContain("private-provider-diagnostic");
    } finally { await app.close(); }
  });

  it("cancels an in-flight provider request when the client stops reading", async () => {
    let upstreamAborted = false;
    const chatFetch: typeof fetch = async (_url, init) => {
      const body = new ReadableStream<Uint8Array>({ start(controller) {
        controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"first"}}]}\n\n'));
        init?.signal?.addEventListener("abort", () => { upstreamAborted = true; controller.error(new Error("cancelled")); }, { once: true });
      } });
      return new Response(body, { headers: { "content-type": "text/event-stream" } });
    };
    const app = await buildServer({ chatConfig: config, chatFetch });
    try {
      const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
        { email: "cancel-test@example.test", password: "Synthetic-42!", displayName: "Test" } });
      const response = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", payloadAsStream: true,
        headers: { authorization: `Bearer ${registration.json().accessToken}` },
        payload: { messages: [{ role: "user", content: "hello" }] } });
      const stream = response.stream();
      stream.on("error", () => {}); // The simulated client disconnect destroys the stream.
      const [first] = await once(stream, "data");
      expect(String(first)).toContain("first");
      response.raw.res.destroy();
      await vi.waitFor(() => expect(upstreamAborted).toBe(true), { timeout: 2000 });
    } finally { await app.close(); }
  });

  it("releases streaming capacity when a slow client never drains before timeout", async () => {
    const chatConfig = () => ({ ...config(), timeoutMs: 150 });
    const event = `data: ${JSON.stringify({ choices: [{ delta: { content: "a".repeat(20_000) } }] })}\n\n`;
    const chatFetch: typeof fetch = async () => new Response(event.repeat(20) + "data: [DONE]\n\n",
      { headers: { "content-type": "text/event-stream" } });
    const app = await buildServer({ chatConfig, chatFetch });
    const stalled: Awaited<ReturnType<typeof app.inject>>[] = [];
    try {
      const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
        { email: "stream-timeout@example.test", password: "Synthetic-42!", displayName: "Test" } });
      expect(registration.statusCode).toBe(200);
      const request = { method: "POST" as const, url: "/api/v1/ai/chat/stream",
        headers: { authorization: `Bearer ${registration.json().accessToken}` },
        payload: { messages: [{ role: "user", content: "hello" }] } };
      stalled.push(...await Promise.all(Array.from({ length: 4 }, () => app.inject({ ...request, payloadAsStream: true }))));
      for (const response of stalled) response.stream().on("error", () => {});
      expect(stalled.map((response) => response.statusCode)).toEqual([200, 200, 200, 200]);
      await vi.waitFor(async () => {
        const response = await app.inject(request);
        expect(response.statusCode).toBe(200);
        expect(response.body).toContain("[DONE]");
      }, { interval: 50, timeout: 2000 });
    } finally {
      for (const response of stalled) response.raw.res.destroy();
      await app.close();
    }
  });

  it("streams repeated large chunks without accumulating backpressure listeners", async () => {
    const warnings: Error[] = [];
    const onWarning = (warning: Error) => {
      if (warning.name === "MaxListenersExceededWarning" && /(?:close|error) listeners/.test(warning.message)) warnings.push(warning);
    };
    process.on("warning", onWarning);
    const event = `data: ${JSON.stringify({ choices: [{ delta: { content: "a".repeat(20_000) } }] })}\n\n`;
    const chatFetch: typeof fetch = async () => new Response(event.repeat(20) + "data: [DONE]\n\n",
      { headers: { "content-type": "text/event-stream" } });
    const app = await buildServer({ chatConfig: config, chatFetch });
    try {
      const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
        { email: "stream-drain@example.test", password: "Synthetic-42!", displayName: "Test" } });
      expect(registration.statusCode).toBe(200);
      const response = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream",
        headers: { authorization: `Bearer ${registration.json().accessToken}` },
        payload: { messages: [{ role: "user", content: "hello" }] } });
      expect(response.statusCode).toBe(200);
      expect(response.body.match(/"content"/g)).toHaveLength(20);
      expect(response.body).toContain("[DONE]");
      await new Promise<void>((resolve) => setImmediate(resolve));
      expect(warnings).toEqual([]);
    } finally {
      process.off("warning", onWarning);
      await app.close();
    }
  });
});
