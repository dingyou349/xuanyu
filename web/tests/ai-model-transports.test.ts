import { afterEach, describe, expect, it, vi } from "vitest";
import { AiOutcomeUncertainError, AiPreDispatchError, getStoredAiMode, streamChatCompletion } from "../src/aiModelService";
import { setSession } from "../src/api";
import { streamPiModel } from "../src/ai/piModelTransport";
import { createPiRun } from "../src/ai/piAgentRuntime";
import { requestCustomModel } from "../src/ai/localModelTransport";
import type { User } from "../src/types";

const sse = (text: string) => new Response(new ReadableStream({
  start(controller) { controller.enqueue(new TextEncoder().encode(text)); controller.close(); },
}), { status: 200, headers: { "Content-Type": "text/event-stream" } });
const admission = () => Response.json({ mode: "legacy", paused: false });

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); setSession(null); });

describe("server-backed chat", () => {
  it("uses the authenticated same-origin endpoint and emits incremental text", async () => {
    localStorage.setItem("xuanyu.ai.mode", "server");
    expect(getStoredAiMode()).toBe("server");
    const fetcher = vi.fn(async (url: string) => url.endsWith('/ai/mode') ? admission() : sse(
      'data: {"choices":[{"delta":{"content":"你"}}]}\n\ndata: {"choices":[{"delta":{"content":"好","reasoning_content":"想"}}]}\n\ndata: [DONE]\n\n'));
    vi.stubGlobal("fetch", fetcher);
    const chunks: string[] = [];
    const content = await streamChatCompletion({ mode: "server", accessToken: "fixture-session", messages: [{ role: "user", content: "问" }], onChunk: part => chunks.push(part) });
    expect(content).toBe("你好");
    expect(chunks).toEqual(["你", "好"]);
    expect(fetcher).toHaveBeenCalledWith(expect.stringContaining("/api/v1/ai/chat/stream"), expect.objectContaining({
      headers: expect.objectContaining({ Authorization: "Bearer fixture-session" }),
    }));
  });

  it('sends signed-in Pi tools and matching results, and refuses an unsettled tool stream', async () => {
    const user: User = { id: 'owner', email: 'owner@example.test', displayName: 'Owner', role: 'USER', status: 'ACTIVE' };
    setSession({ accessToken: 'fixture-session', refreshToken: 'fixture-refresh', expiresIn: 900, user });
    let attempts = 0;
    const fetcher = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url.endsWith('/ai/mode')) return admission();
      if (url.endsWith('/me')) return Response.json(user);
      const fragment = 'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","type":"function","function":{"name":"read_chart","arguments":"{"}}]}}]}\n\n';
      const finish = 'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","function":{"arguments":"}"}}]},"finish_reason":"tool_calls"}]}\n\n';
      return sse(fragment + finish + (++attempts === 1 ? 'data: [DONE]\n\n' : ''));
    });
    vi.stubGlobal('fetch', fetcher);
    const messages = [{ role: 'user' as const, content: '读取命盘' }];
    const tools = [{ name: 'read_chart', description: '读取命盘', parameters: { type: 'object' } }];
    const options = { mode: 'server' as const, serverModel: 'server-model', tools, messages, signal: new AbortController().signal, onChunk: () => {} };
    const { toolCalls } = await streamPiModel(options);
    expect(toolCalls).toEqual([{ id: 'call_1', name: 'read_chart', arguments: {} }]);
    await expect(streamPiModel({ ...options, messages: [
      ...messages, { role: 'assistant', content: '', toolCalls, reasoning: '工具调用推理' }, { role: 'tool', name: 'read_chart', callId: 'call_1', content: '数据' },
    ] })).rejects.toBeInstanceOf(AiOutcomeUncertainError);
    const posts = fetcher.mock.calls.filter(([url]) => url.endsWith('/api/v1/ai/chat/stream'));
    expect(posts).toHaveLength(2);
    expect(posts[0][1]?.headers).toMatchObject({ Authorization: 'Bearer fixture-session' });
    expect(JSON.parse(String(posts[0][1]?.body))).toEqual({ agent: 'pi-v1', model: 'server-model', messages, tools: [{ type: 'function', function: tools[0] }] });
    expect(JSON.parse(String(posts[1][1]?.body)).messages.slice(1)).toEqual([
      { role: 'assistant', content: '', reasoning_content: '工具调用推理', tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'read_chart', arguments: '{}' } }] },
      { role: 'tool', tool_call_id: 'call_1', content: '数据' },
    ]);
  });

  it("revalidates Pi tool results after credential checks and keeps an undispatched supplement", async () => {
    const user: User = { id: "owner", email: "fixture@example.test", displayName: "Fixture", role: "USER", status: "ACTIVE" };
    setSession({ accessToken: "fixture-session", refreshToken: "fixture-refresh", expiresIn: 900, user });
    let releaseCredentials!: (value: Response) => void;
    let readCredentials = 0, posts = 0;
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith("/ai/mode")) return admission();
      if (url.endsWith("/me")) return ++readCredentials === 1 ? Response.json(user) : new Promise<Response>(resolve => { releaseCredentials = resolve; });
      posts++;
      return sse('data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"step","function":{"name":"read_chart","arguments":"{}"}}]},"finish_reason":"tool_calls"}]}\n\ndata: [DONE]\n\n');
    });
    vi.stubGlobal("fetch", fetcher);

    let current = true;
    const run = createPiRun({
      messages: [{ role: "user", content: "读盘" }],
      signal: new AbortController().signal,
      isCurrent: () => current,
      tools: [{ name: "read_chart", label: "命盘", description: "读取合成命盘", parameters: { type: "object" }, prepare: async () => { expect(run.steer("只看第一项")).toBe(true); return { content: "尚未发送的合成命盘正文" }; } }],
      generate: request => streamPiModel({ ...request, mode: "server", serverModel: "test-model" }),
    });
    await vi.waitFor(() => expect(releaseCredentials).toBeDefined());
    current = false;
    releaseCredentials(Response.json(user));

    await expect(run.answer).resolves.toMatchObject({
      status: "failed", unsentSteering: ["只看第一项"], steps: [expect.objectContaining({ state: "error", detail: "未发送" })],
    });
    expect(posts).toBe(1);
    expect(JSON.stringify(fetcher.mock.calls)).not.toContain("尚未发送的合成命盘正文");
  });

  it("sends explicit sampling settings for server and custom models", async () => {
    const fetcher = vi.fn((url: string, _init?: RequestInit) => Promise.resolve(url.endsWith('/ai/mode') ? admission() : sse('data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n')));
    vi.stubGlobal("fetch", fetcher);
    const messages = [{ role: "user" as const, content: "问" }];
    await streamChatCompletion({ mode: "server", accessToken: "session", messages, sampling: { temperature: 0, topP: 0.8 }, onChunk: () => {} });
    const serverCall = fetcher.mock.calls.find(([url]) => url.endsWith('/ai/chat/stream'));
    expect(JSON.parse(String(serverCall?.[1]?.body))).toMatchObject({ temperature: 0, top_p: 0.8 });
    await streamChatCompletion({ mode: "custom", messages, sampling: { temperature: 0.3, topP: 0.9 }, onChunk: () => {},
      customConfig: { providerPreset: "custom", endpoint: "https://example.test/v1", apiKey: "", model: "model", temperature: 0.7, maxTokens: 100 } });
    const customCall = fetcher.mock.calls.find(([url]) => url.endsWith('/chat/completions'));
    expect(JSON.parse(String(customCall?.[1]?.body))).toMatchObject({ temperature: 0.3, top_p: 0.9 });
  });

  it("reports an interrupted or failed provider stream rather than treating partial text as complete", async () => {
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith('/ai/mode') ? admission() : sse('data: {"choices":[{"delta":{"content":"部分"}}]}\n\nevent: error\ndata: AI_UNAVAILABLE\n\n')));
    const chunks: string[] = [];
    await expect(streamChatCompletion({ mode: "server", accessToken: "fixture-session", messages: [{ role: "user", content: "问" }], onChunk: part => chunks.push(part) })).rejects.toBeInstanceOf(AiOutcomeUncertainError);
    expect(chunks).toEqual(["部分"]);
  });

  it("requires a login and honors cancellation", async () => {
    const fetcher = vi.fn(async () => admission());
    vi.stubGlobal("fetch", fetcher);
    await expect(streamChatCompletion({ mode: "server", messages: [], onChunk: () => {} })).rejects.toThrow("登录");
    const controller = new AbortController(); controller.abort();
    fetcher.mockClear();
    await expect(streamChatCompletion({ mode: "server", accessToken: "fixture-session", signal: controller.signal, messages: [{ role: "user", content: "问" }], onChunk: () => {} })).rejects.toMatchObject({ failure: "cancelled" });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("refreshes an expired access token before opening the stream", async () => {
    const user: User = { id: "owner", email: "a@example.test", displayName: "A", role: "USER", status: "ACTIVE" };
    setSession({ accessToken: "old", refreshToken: "refresh", expiresIn: 900, user });
    const fetcher = vi.fn(async (url: string, init: RequestInit) => {
      if (url.endsWith('/ai/mode')) return admission();
      if (url.endsWith("/auth/refresh")) return Response.json({ accessToken: "fresh", refreshToken: "new-refresh", expiresIn: 900, user });
      if (url.endsWith("/me")) return (init.headers as Record<string, string>).Authorization === "Bearer old"
        ? Response.json({ message: "expired" }, { status: 401 }) : Response.json(user);
      return sse('data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n');
    });
    vi.stubGlobal("fetch", fetcher);
    await streamChatCompletion({ mode: "server", messages: [{ role: "user", content: "问" }], onChunk: () => {} });
    const chat = fetcher.mock.calls.find(([url]) => url.endsWith("/ai/chat/stream"));
    expect((chat?.[1].headers as Record<string, string>).Authorization).toBe("Bearer fresh");
  });

  it("does not send the prior conversation using a newly switched account", async () => {
    const first: User = { id: "first", email: "first@example.test", displayName: "First", role: "USER", status: "ACTIVE" };
    const second: User = { ...first, id: "second", email: "second@example.test", displayName: "Second" };
    setSession({ accessToken: "first-token", refreshToken: "first-refresh", expiresIn: 900, user: first });
    let switchOnRead = false, switched = false;
    const originalGetItem = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (this: Storage, key: string) {
      if (this === localStorage && key === "xuanyu.session" && switchOnRead && !switched) {
        switched = true;
        setSession({ accessToken: "second-token", refreshToken: "second-refresh", expiresIn: 900, user: second });
      }
      return originalGetItem.call(this, key);
    });
    const fetcher = vi.fn(async (url: string) => {
      if (url.endsWith('/ai/mode')) return admission();
      if (url.endsWith("/me")) {
        const response = Response.json(first);
        const json = response.json.bind(response);
        response.json = async () => { const value = await json(); switchOnRead = true; return value; };
        return response;
      }
      return sse('data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n');
    });
    vi.stubGlobal("fetch", fetcher);
    await expect(streamChatCompletion({ mode: "server", messages: [{ role: "user", content: "第一位用户的内容" }], onChunk: () => {} })).rejects.toThrow("会话已变更");
    expect(switched).toBe(true);
    expect(fetcher.mock.calls.some(([url]) => url.endsWith('/ai/chat/stream'))).toBe(false);
  });
});

describe("server model selection transport", () => {
  it("sends the chosen server model to the authenticated stream endpoint", async () => {
    let payload: Record<string, unknown> | undefined;
    vi.stubGlobal("fetch", vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      if (String(_input).endsWith("/ai/mode")) return admission();
      payload = JSON.parse(String(init?.body));
      return sse('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n');
    }));
    const result = await streamChatCompletion({ mode: "server", serverModel: "second-model", accessToken: "test-token", messages: [{ role: "user", content: "hello" }], onChunk: () => {} });
    expect(result).toBe("ok");
    expect(payload).toMatchObject({ model: "second-model" });
  });

  it("distinguishes deterministic pre-dispatch 503 codes from uncertain server outcomes", async () => {
    const runWith = async (response: Response) => {
      vi.stubGlobal("fetch", vi.fn(async (url: string) => (String(url).endsWith("/ai/mode") ? admission() : response)));
      return streamChatCompletion({
        mode: "server",
        serverModel: "deepseek-v4.1-flash-1214",
        accessToken: "test-token",
        messages: [{ role: "user", content: "hi" }],
        onChunk: () => {},
      });
    };

    await expect(
      runWith(Response.json({ code: "AI_MODEL_CATALOG_UNAVAILABLE", message: "模型目录暂不可用" }, { status: 503 })),
    ).rejects.toSatisfy((err: unknown) => err instanceof AiPreDispatchError && err.code === "AI_MODEL_CATALOG_UNAVAILABLE" && err.retryable === true);

    await expect(
      runWith(Response.json({ code: "AI_NOT_CONFIGURED", message: "尚未配置" }, { status: 503 })),
    ).rejects.toSatisfy((err: unknown) => err instanceof AiPreDispatchError && err.code === "AI_NOT_CONFIGURED" && err.retryable === false);

    // Opaque 502/503 or post-dispatch AI_UNAVAILABLE must remain AiOutcomeUncertainError.
    await expect(
      runWith(Response.json({ code: "AI_UNAVAILABLE", message: "服务暂不可用" }, { status: 503 })),
    ).rejects.toBeInstanceOf(AiOutcomeUncertainError);

    await expect(runWith(new Response("bad gateway", { status: 502 }))).rejects.toBeInstanceOf(AiOutcomeUncertainError);
  });
});

describe("local model transport", () => {
  const capability = () => Response.json({ service: "xuanyu-local-model-transport", version: 1 });
  const capabilityGet = () => Response.json({ service: "xuanyu-local-model-transport", version: 1, methods: ["POST", "GET"] });
  const pageOrigin = "http://127.0.0.1:5173";
  const upstream = "http://203.0.113.15:8090/v1/chat/completions";
  const init: RequestInit = { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer fixture-key" },
    body: JSON.stringify({ model: "fixture", messages: [{ role: "user", content: "synthetic" }], stream: true }) };

  it("uses the page API gateway rather than probing the Rust service port directly", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(capability()).mockResolvedValueOnce(new Response("ok"));
    await requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher });
    expect(fetcher.mock.calls[0][0]).toBe(`${pageOrigin}/api/v1/model-transport`);
    expect(fetcher.mock.calls[1][0]).toBe(`${pageOrigin}/api/v1/model-transport`);
  });

  it("forwards a model-list GET only when the local service advertises GET support", async () => {
    const url = "https://models.example.test/v1/models?after_id=alpha";
    const listInit: RequestInit = { method: "GET", headers: { Authorization: "Bearer fixture-key" } };
    const fetcher = vi.fn().mockResolvedValueOnce(capabilityGet()).mockResolvedValueOnce(Response.json({ data: [{ id: "alpha" }] }));
    await requestCustomModel(url, listInit, { pageOrigin, localServiceOrigin: null, fetcher });
    expect(fetcher.mock.calls[1][0]).toBe(`${pageOrigin}/api/v1/model-transport`);
    expect(JSON.parse(fetcher.mock.calls[1][1].body)).toEqual({ url, method: "GET", headers: { authorization: "Bearer fixture-key" } });
  });

  it("falls back directly if an older local service cannot forward a model-list GET", async () => {
    const url = "https://models.example.test/v1/models";
    const listInit: RequestInit = { method: "GET", headers: { Authorization: "Bearer fixture-key" } };
    const fetcher = vi.fn().mockResolvedValueOnce(capability()).mockResolvedValueOnce(Response.json({ data: [] }));
    await requestCustomModel(url, listInit, { pageOrigin, localServiceOrigin: null, fetcher });
    expect(fetcher.mock.calls[1]).toEqual([url, listInit]);
  });

  it("probes without credentials, then sends one request through the local service and returns the stream", async () => {
    const answer = sse("data: [DONE]\n\n");
    const fetcher = vi.fn().mockResolvedValueOnce(capability()).mockResolvedValueOnce(answer);
    const response = await requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher });
    expect(response).toBe(answer);
    expect(fetcher).toHaveBeenCalledTimes(2);
    const [probeUrl, probe] = fetcher.mock.calls[0];
    expect(probeUrl).toBe(`${pageOrigin}/api/v1/model-transport`);
    expect(probe.body).toBeUndefined();
    expect(probe.headers).toBeUndefined();
    const [requestUrl, request] = fetcher.mock.calls[1];
    expect(requestUrl).toBe(probeUrl);
    expect(request.headers).toMatchObject({ "Content-Type": "application/json", "X-Xuanyu-Model-Transport": "1" });
    expect(JSON.parse(String(request.body))).toEqual({ url: upstream, headers: { authorization: "Bearer fixture-key" }, body: JSON.parse(String(init.body)) });
    expect(await response.text()).toContain("[DONE]");
  });

  it("uses direct browser fetch when the local capability is unavailable, without sending credentials to the probe", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(new Response("", { status: 404 })).mockResolvedValueOnce(new Response("direct"));
    const response = await requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher });
    expect(await response.text()).toBe("direct");
    expect(fetcher.mock.calls[1]).toEqual([upstream, init]);
    expect(fetcher.mock.calls[0][1].headers).toBeUndefined();
  });

  it("does not use a non-local page or a non-local service as a credential-bearing proxy", async () => {
    for (const environment of [
      { pageOrigin: "https://remote.example", localServiceOrigin: null },
      { pageOrigin, localServiceOrigin: "https://attacker.example" },
      { pageOrigin, localServiceOrigin: "http://127.0.0.1:8090/other" },
    ]) {
      const fetcher = vi.fn().mockResolvedValue(new Response("direct"));
      await requestCustomModel(upstream, init, { ...environment, fetcher });
      expect(fetcher.mock.calls).toEqual([[upstream, init]]);
    }
  });

  it("never retries a model POST directly after the proxy might have sent it", async () => {
    const fetcher = vi.fn().mockResolvedValueOnce(capability()).mockRejectedValueOnce(new TypeError("connection lost"));
    await expect(requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher })).rejects.toThrow("connection lost");
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(fetcher.mock.calls.every(([url]) => url !== upstream)).toBe(true);
  });

  it("keeps direct connections available when the local service explicitly rejected the destination before dispatch", async () => {
    const blocked = new Response("", { status: 400, headers: { "X-Xuanyu-Transport-Not-Sent": "1" } });
    const fetcher = vi.fn().mockResolvedValueOnce(capability()).mockResolvedValueOnce(blocked).mockResolvedValueOnce(new Response("direct"));
    expect(await (await requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher })).text()).toBe("direct");
    expect(fetcher.mock.calls[2]).toEqual([upstream, init]);
  });

  it("surfaces actionable Fake-IP guidance when local relay rejects 198.18.0.0/15 and direct browser fetch fails CORS", async () => {
    const blocked = new Response("", { status: 400, headers: { "X-Xuanyu-Transport-Not-Sent": "1", "X-Xuanyu-Transport-Reason": "fake-ip-blocked" } });
    const clineUrl = "https://api.cline.bot/api/v1/ai/cline/recommended-models";
    const listInit: RequestInit = { method: "GET", headers: { Authorization: "Bearer fixture-key" } };
    const fetcher = vi.fn().mockResolvedValueOnce(capabilityGet()).mockResolvedValueOnce(blocked).mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(requestCustomModel(clineUrl, listInit, { pageOrigin, localServiceOrigin: null, fetcher }))
      .rejects.toThrow(/虚拟网卡.*127\.0\.0\.1 \/ localhost.*代理直连白名单/);
  });

  it("does not send a request after cancellation during the capability probe", async () => {
    const controller = new AbortController();
    const fetcher = vi.fn().mockImplementationOnce(() => { controller.abort(); return Promise.reject(new DOMException("cancelled", "AbortError")); });
    await expect(requestCustomModel(upstream, { ...init, signal: controller.signal }, { pageOrigin, localServiceOrigin: null, fetcher })).rejects.toMatchObject({ name: "AbortError" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("checks the send scope after the capability probe, before forwarding the payload", async () => {
    let active = true;
    const beforeDispatch = vi.fn(() => { if (!active) throw new Error("scope changed"); });
    const fetcher = vi.fn().mockImplementationOnce(async () => { active = false; return capability(); });
    await expect(requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher, beforeDispatch })).rejects.toThrow("scope changed");
    expect(beforeDispatch).toHaveBeenCalledOnce();
    expect(fetcher).toHaveBeenCalledOnce();
    expect(fetcher.mock.calls[0][1].body).toBeUndefined();
  });

  it("falls back promptly when the capability probe stalls", async () => {
    vi.useFakeTimers();
    try {
      const fetcher = vi.fn().mockImplementationOnce((_url, options: RequestInit) => new Promise((_resolve, reject) => {
        options.signal?.addEventListener("abort", () => reject(new DOMException("probe timed out", "AbortError")), { once: true });
      })).mockResolvedValueOnce(new Response("direct"));
      const pending = requestCustomModel(upstream, init, { pageOrigin, localServiceOrigin: null, fetcher });
      await vi.advanceTimersByTimeAsync(1500);
      expect(await (await pending).text()).toBe("direct");
      expect(fetcher.mock.calls[1]).toEqual([upstream, init]);
    } finally { vi.useRealTimers(); }
  });
});
