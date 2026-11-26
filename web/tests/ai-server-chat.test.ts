import { afterEach, describe, expect, it, vi } from "vitest";
import { AiOutcomeUncertainError, getStoredAiMode, streamChatCompletion } from "../src/aiModelService";
import { setSession } from "../src/api";
import { streamPiModel } from "../src/ai/piModelTransport";
import { createPiRun } from "../src/ai/piAgentRuntime";
import type { User } from "../src/types";

const stream = (text: string) => new Response(new ReadableStream({
  start(controller) { controller.enqueue(new TextEncoder().encode(text)); controller.close(); },
}), { status: 200, headers: { "Content-Type": "text/event-stream" } });
const admission = () => Response.json({ mode: "legacy", paused: false });

describe("server-backed chat", () => {
  afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); localStorage.clear(); setSession(null); });

  it("uses the authenticated same-origin endpoint and emits incremental text", async () => {
    localStorage.setItem("horosa.ai.mode", "server");
    expect(getStoredAiMode()).toBe("server");
    const fetcher = vi.fn(async (url: string) => url.endsWith('/ai/mode') ? admission() : stream(
      'data: {"choices":[{"delta":{"content":"你"}}]}\n\n' +
      'data: {"choices":[{"delta":{"content":"好","reasoning_content":"想"}}]}\n\n' +
      'data: [DONE]\n\n'));
    vi.stubGlobal("fetch", fetcher);
    const chunks: string[] = [];
    const content = await streamChatCompletion({ mode: "server", accessToken: "fixture-session",
      messages: [{ role: "user", content: "问" }], onChunk: (part) => chunks.push(part) });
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
      const fragment = 'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1","type":"function",' +
        '"function":{"name":"read_chart","arguments":"{"}}]}}]}\n\n';
      const finish = 'data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"call_1",' +
        '"function":{"arguments":"}"}}]},"finish_reason":"tool_calls"}]}\n\n';
      return stream(fragment + finish + (++attempts === 1 ? 'data: [DONE]\n\n' : ''));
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
    expect(JSON.parse(String(posts[0][1]?.body))).toEqual({
      agent: 'pi-v1', model: 'server-model', messages, tools: [{ type: 'function', function: tools[0] }],
    });
    expect(JSON.parse(String(posts[1][1]?.body)).messages.slice(1)).toEqual([
      { role: 'assistant', content: '', reasoning_content: '工具调用推理', tool_calls: [{ id: 'call_1', type: 'function', function: { name: 'read_chart', arguments: '{}' } }] },
      { role: 'tool', tool_call_id: 'call_1', content: '数据' },
    ]);
  });

  it("revalidates Pi tool results after credential checks and keeps an undispatched supplement", async () => {
    const user: User = { id: "owner", email: "fixture@example.test", displayName: "Fixture", role: "USER", status: "ACTIVE" };
    setSession({ accessToken: "fixture-session", refreshToken: "fixture-refresh", expiresIn: 900, user });
    let releaseCredentials!: (value: Response) => void;
    let readCredentials = 0;
    let posts = 0;
    const fetcher = vi.fn(async (url: string, _init?: RequestInit) => {
      if (url.endsWith("/ai/mode")) return admission();
      if (url.endsWith("/me")) {
        if (++readCredentials === 1) return Response.json(user);
        return new Promise<Response>(resolve => { releaseCredentials = resolve; });
      }
      posts++;
      return stream('data: {"choices":[{"delta":{"tool_calls":[{"index":0,"id":"step","function":{"name":"read_chart","arguments":"{}"}}]},"finish_reason":"tool_calls"}]}\n\ndata: [DONE]\n\n');
    });
    vi.stubGlobal("fetch", fetcher);

    let current = true;
    const signal = new AbortController().signal;
    const run = createPiRun({
      messages: [{ role: "user", content: "读盘" }],
      signal,
      isCurrent: () => current,
      tools: [{ name: "read_chart", label: "命盘", description: "读取合成命盘", parameters: { type: "object" },
        prepare: async () => {
          expect(run.steer("只看第一项")).toBe(true);
          return { content: "尚未发送的合成命盘正文" };
        } }],
      generate: request => streamPiModel({ ...request, mode: "server", serverModel: "test-model" }),
    });
    await vi.waitFor(() => expect(releaseCredentials).toBeDefined());
    current = false;
    releaseCredentials(Response.json(user));

    await expect(run.answer).resolves.toMatchObject({
      status: "failed", unsentSteering: ["只看第一项"],
      steps: [expect.objectContaining({ state: "error", detail: "未发送" })],
    });
    expect(posts).toBe(1);
    expect(JSON.stringify(fetcher.mock.calls)).not.toContain("尚未发送的合成命盘正文");
  });

  it("sends explicit sampling settings for server and custom models", async () => {
    const fetcher = vi.fn((url: string, _init?: RequestInit) => Promise.resolve(url.endsWith('/ai/mode') ? admission() : stream('data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n')));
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
    vi.stubGlobal("fetch", vi.fn(async (url: string) => url.endsWith('/ai/mode') ? admission() : stream(
      'data: {"choices":[{"delta":{"content":"部分"}}]}\n\nevent: error\ndata: AI_UNAVAILABLE\n\n')));
    const chunks: string[] = [];
    await expect(streamChatCompletion({ mode: "server", accessToken: "fixture-session",
      messages: [{ role: "user", content: "问" }], onChunk: (part) => chunks.push(part) })).rejects.toBeInstanceOf(AiOutcomeUncertainError);
    expect(chunks).toEqual(["部分"]);
  });

  it("requires a login and honors cancellation", async () => {
    const fetcher = vi.fn(async () => admission());
    vi.stubGlobal("fetch", fetcher);
    await expect(streamChatCompletion({ mode: "server", messages: [], onChunk: () => {} })).rejects.toThrow("登录");
    const controller = new AbortController(); controller.abort();
    fetcher.mockClear();
    await expect(streamChatCompletion({ mode: "server", accessToken: "fixture-session", signal: controller.signal,
      messages: [{ role: "user", content: "问" }], onChunk: () => {} })).rejects.toMatchObject({ failure: "cancelled" });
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
      return stream('data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n');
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
    let switchOnRead = false;
    let switched = false;
    const originalGetItem = Storage.prototype.getItem;
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(function (this: Storage, key: string) {
      if (this === sessionStorage && key === "horosa.session" && switchOnRead && !switched) {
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
      return stream('data: {"choices":[{"delta":{"content":"好"}}]}\n\ndata: [DONE]\n\n');
    });
    vi.stubGlobal("fetch", fetcher);
    await expect(streamChatCompletion({ mode: "server", messages: [{ role: "user", content: "第一位用户的内容" }], onChunk: () => {} }))
      .rejects.toThrow("会话已变更");
    expect(switched).toBe(true);
    expect(fetcher.mock.calls.some(([url]) => url.endsWith('/ai/chat/stream'))).toBe(false);
  });
});
