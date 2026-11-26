/** Capability suite; original regression sections are tracked in scripts/test-maintenance/suite-migrations.json. */
import { afterEach, expect, it, vi, describe, beforeEach } from "vitest";
import { testCustomApiConnection, type CustomApiConfig, getDefaultCustomConfig, streamChatCompletion, listUpstreamModels } from "../src/aiModelService";
import { MODEL_ROUTING_KEY, applyModelProfile, clearActiveModelProfile, readModelRouting, saveModelProfile, updateModelRoute } from "../src/ai/modelRouting";
import { trialDeviceId } from "../src/ai/trialIdentity";
import { setSession } from "../src/api";
import { streamPiModel, type PiModelMessage, type PiToolDefinition } from "../src/ai/piModelTransport";

describe("ai-custom-fetch-receiver", () => {
afterEach(() => vi.unstubAllGlobals());

it('calls the browser fetch with the Window receiver', async () => {
  const fetcher = vi.fn(function (this: unknown) {
    if (this !== window) throw new TypeError('Illegal invocation');
    return Promise.resolve(Response.json({ choices: [{ message: { content: 'ok' } }] }));
  });
  vi.stubGlobal('fetch', fetcher);
  const config: CustomApiConfig = { providerPreset: 'custom', endpoint: 'https://example.test/v1', apiKey: 'fixture',
    model: 'fixture', temperature: 0.7, maxTokens: 64 };
  expect((await testCustomApiConnection(config)).ok).toBe(true);
  expect(fetcher).toHaveBeenCalledOnce();
});
});

describe("ai-custom-request-options", () => {
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

it("sends custom headers and provider-specific body fields without overriding core request data", async () => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n'));
  vi.stubGlobal("fetch", fetchMock);
  const config = { ...getDefaultCustomConfig(), apiKey: "example-key", model: "selected-model",
    extraHeadersJson: '{"x-tenant":"team-a"}', extraBodyJson: '{"stop":["END"],"frequency_penalty":0.3,"model":"ignored","stream":false}' };
  await streamChatCompletion({ mode: "custom", customConfig: config, messages: [{ role: "user", content: "question" }], onChunk: () => {} });
  const request = fetchMock.mock.calls[0][1]!;
  expect(request.headers).toMatchObject({ "x-tenant": "team-a", Authorization: "Bearer example-key" });
  expect(JSON.parse(String(request.body))).toMatchObject({ model: "selected-model", stream: true, stop: ["END"], frequency_penalty: 0.3 });
});

it("rejects malformed options and protected authorization headers before sending", async () => {
  const fetchMock = vi.fn(); vi.stubGlobal("fetch", fetchMock);
  const base = { mode: "custom" as const, messages: [{ role: "user" as const, content: "question" }], onChunk: () => {} };
  await expect(streamChatCompletion({ ...base, customConfig: { ...getDefaultCustomConfig(), extraBodyJson: "[1,2]" } })).rejects.toThrow(/请求体/);
  await expect(streamChatCompletion({ ...base, customConfig: { ...getDefaultCustomConfig(), extraHeadersJson: '{"authorization":"other"}' } })).rejects.toThrow(/请求头/);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("uses the same extra fields in a connection test", async () => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => Response.json({ choices: [] })); vi.stubGlobal("fetch", fetchMock);
  const config = { ...getDefaultCustomConfig(), extraHeadersJson: '{"x-tenant":"team-a"}', extraBodyJson: '{"seed":42}' };
  expect((await testCustomApiConnection(config)).ok).toBe(true);
  expect(fetchMock.mock.calls[0][1]!.headers).toMatchObject({ "x-tenant": "team-a" });
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]!.body))).toMatchObject({ seed: 42, stream: false });
});

it("stops waiting for connection headers when the configured timeout expires", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
    init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
  }));
  const task = streamChatCompletion({ mode: "custom", customConfig: { ...getDefaultCustomConfig(), requestTimeoutMs: 1000 },
    messages: [{ role: "user", content: "question" }], onChunk: () => {} });
  const assertion = expect(task).rejects.toThrow(/连接超时/);
  await vi.advanceTimersByTimeAsync(1000);
  await assertion;
});

it("stops a stalled stream without treating the partial answer as complete", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n'));
      init.signal!.addEventListener("abort", () => controller.error(new DOMException("aborted", "AbortError")));
    },
  })));
  const onChunk = vi.fn();
  const task = streamChatCompletion({ mode: "custom", customConfig: { ...getDefaultCustomConfig(), streamStallMs: 1000 },
    messages: [{ role: "user", content: "question" }], onChunk });
  const assertion = expect(task).rejects.toThrow(/长时间没有新内容/);
  await vi.advanceTimersByTimeAsync(1000);
  await assertion;
  expect(onChunk).toHaveBeenCalledWith("partial", "");
});

it("keeps an explicit user cancellation distinct from a timeout", async () => {
  const controller = new AbortController();
  vi.stubGlobal("fetch", (_url: string, init: RequestInit) => new Promise((_resolve, reject) => {
    init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
  }));
  const task = streamChatCompletion({ mode: "custom", customConfig: getDefaultCustomConfig(), signal: controller.signal,
    messages: [{ role: "user", content: "question" }], onChunk: () => {} });
  const assertion = expect(task).rejects.toMatchObject({ name: "AbortError" });
  controller.abort();
  await assertion;
});

it("applies turn-level stop sequences and penalties after interface-level fields", async () => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n'));
  vi.stubGlobal("fetch", fetchMock);
  await streamChatCompletion({ mode: "custom", customConfig: { ...getDefaultCustomConfig(), extraBodyJson: '{"stop":["OLD"],"frequency_penalty":1}' },
    sampling: { temperature: null, topP: null, stopSequences: ["END", "STOP"], frequencyPenalty: 0, presencePenalty: -0.2, jsonOutput: true },
    messages: [{ role: "user", content: "question" }], onChunk: () => {} });
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]!.body))).toMatchObject({ stop: ["END", "STOP"], frequency_penalty: 0, presence_penalty: -0.2, response_format: { type: "json_object" } });
});

it("uses compatible output and thinking parameters for an OpenAI reasoning model", async () => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n'));
  vi.stubGlobal("fetch", fetchMock);
  await streamChatCompletion({ mode: "custom", customConfig: { ...getDefaultCustomConfig(), providerPreset: "openai", model: "gpt-5.4", maxTokens: 2048,
    extraBodyJson: '{"temperature":0.5,"top_p":0.8,"max_tokens":42,"reasoning_effort":"low"}' },
    sampling: { temperature: 0.7, topP: 0.9, thinkingLevel: "high" },
    messages: [{ role: "user", content: "question" }], onChunk: () => {} });
  const body = JSON.parse(String(fetchMock.mock.calls[0][1]!.body));
  expect(body).toMatchObject({ model: "gpt-5.4", max_completion_tokens: 2048, reasoning_effort: "high", stream: true });
  expect(body).not.toHaveProperty("max_tokens");
  expect(body).not.toHaveProperty("temperature");
  expect(body).not.toHaveProperty("top_p");
});

it.each([
  ["gpt-5.2", "xhigh", "xhigh"],
  ["openai/gpt-5.4-2026-03-05", "max", "xhigh"],
  ["gpt-5.5", "xhigh", "xhigh"],
  ["gpt-5.6", "max", "max"],
  ["gpt-5.6-sol", "max", "max"],
  ["gpt-6.1-sol", "max", "max"],
  ["gpt-6.1-terra", "xhigh", "xhigh"],
  ["gpt-6-astra", "max", "max"],
  ["gpt-6-sol", "max", "max"],
  ["gpt-6-luna", "max", "max"],
  ["gpt-5.4-mini", "max", "xhigh"],
  ["gpt-5.4-nano", "xhigh", "xhigh"],
  ["gpt-5.4-unknown", "max", "high"],
  ["o3", "xhigh", "high"],
] as const)("sends the supported thinking level for %s", async (model, requested, expected) => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n'));
  vi.stubGlobal("fetch", fetchMock);
  await streamChatCompletion({ mode: "custom", customConfig: { ...getDefaultCustomConfig(), model },
    sampling: { temperature: null, topP: null, thinkingLevel: requested },
    messages: [{ role: "user", content: "question" }], onChunk: () => {} });
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]!.body)).reasoning_effort).toBe(expected);
});

it("leaves other providers and model-default effort unchanged, including connection tests", async () => {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => String(init?.body).includes('"stream":false')
    ? Response.json({ choices: [] }) : new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n'));
  vi.stubGlobal("fetch", fetchMock);
  const base = { mode: "custom" as const, messages: [{ role: "user" as const, content: "question" }], onChunk: () => {} };
  await streamChatCompletion({ ...base, customConfig: getDefaultCustomConfig(), sampling: { temperature: null, topP: null, thinkingLevel: "high" } });
  const ordinary = JSON.parse(String(fetchMock.mock.calls[0][1]!.body));
  expect(ordinary).toMatchObject({ temperature: 0.7, max_tokens: 4096 });
  expect(ordinary).not.toHaveProperty("reasoning_effort");
  const reasoning = { ...getDefaultCustomConfig(), providerPreset: "openai" as const, model: "o3" };
  expect((await testCustomApiConnection(reasoning)).ok).toBe(true);
  const ping = JSON.parse(String(fetchMock.mock.calls[1][1]!.body));
  expect(ping).toMatchObject({ max_completion_tokens: 5, stream: false });
  expect(ping).not.toHaveProperty("max_tokens");
  await streamChatCompletion({ ...base, customConfig: reasoning });
  expect(JSON.parse(String(fetchMock.mock.calls[2][1]!.body))).not.toHaveProperty("reasoning_effort");
});

it("does not send unsupported stop sequences to o3 or o4-mini", async () => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n'));
  vi.stubGlobal("fetch", fetchMock);
  for (const model of ["o3", "o4-mini"]) {
    await streamChatCompletion({ mode: "custom", customConfig: { ...getDefaultCustomConfig(), providerPreset: "openai", model, extraBodyJson: '{"stop":["OLD"]}' },
      sampling: { temperature: null, topP: null, stopSequences: ["END"] }, messages: [{ role: "user", content: "question" }], onChunk: () => {} });
  }
  for (const call of fetchMock.mock.calls) expect(JSON.parse(String(call[1]!.body))).not.toHaveProperty("stop");
});

it("does not mark a disconnected partial response as a completed answer", async () => {
  vi.stubGlobal("fetch", async () => new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n\n'));
  const onChunk = vi.fn();
  await expect(streamChatCompletion({ mode: "custom", customConfig: getDefaultCustomConfig(),
    messages: [{ role: "user", content: "question" }], onChunk })).rejects.toThrow(/中断/);
  expect(onChunk).toHaveBeenCalledWith("partial", "");
});

it("reports an error event after partial content and accepts an explicit finish reason", async () => {
  vi.stubGlobal("fetch", async () => new Response('data: {"choices":[{"delta":{"content":"partial"}}]}\n\nevent: error\ndata: {"error":{"message":"quota exhausted"}}\n\n'));
  const input = { mode: "custom" as const, customConfig: getDefaultCustomConfig(),
    messages: [{ role: "user" as const, content: "question" }], onChunk: () => {} };
  await expect(streamChatCompletion(input)).rejects.toThrow(/quota exhausted/);
  vi.stubGlobal("fetch", async () => new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"stop"}]}\n\n'));
  await expect(streamChatCompletion(input)).resolves.toBe("ok");
});

it.each([
  ["custom", "length"], ["server", "length"],
  ["custom", "content_filter"], ["server", "tool_calls"],
] as const)("keeps a %s response with finish reason %s incomplete", async (mode, reason) => {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => String(input).endsWith("/ai/mode")
    ? Response.json({ mode: "legacy", paused: false }) : new Response(
    `data: {"choices":[{"delta":{"content":"partial"}}]}\n\ndata: {"choices":[{"delta":{},"finish_reason":"${reason}"}]}\n\ndata: [DONE]\n\n`,
  ));
  const onChunk = vi.fn();
  await expect(streamChatCompletion({ mode, customConfig: getDefaultCustomConfig(), accessToken: "fixture-token",
    messages: [{ role: "user", content: "question" }], onChunk })).rejects.toThrow(/未完成|上限/);
  expect(onChunk).toHaveBeenCalledWith("partial", "");
});
});

describe("ai-native-providers", () => {
afterEach(() => vi.unstubAllGlobals());

function config(providerPreset: string): CustomApiConfig {
  return { ...getDefaultCustomConfig(), providerPreset, endpoint: providerPreset === 'anthropic' ? 'https://api.anthropic.com' : 'https://generativelanguage.googleapis.com/v1beta',
    apiKey: 'test-secret-key', model: providerPreset === 'anthropic' ? 'claude-sonnet-test' : 'gemini-test' } as CustomApiConfig;
}
const messages = [
  { role: 'system' as const, content: '系统上下文' },
  { role: 'user' as const, content: '问题' },
  { role: 'assistant' as const, content: '上一轮回答' },
  { role: 'user' as const, content: '继续' },
];

it('Anthropic 原生接口转换对话并正确读取文本和思考增量', async () => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response([
    'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"thinking_delta","thinking":"思考"}}\n\n',
    'event: content_block_delta\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"回答"}}\n\n',
    'event: message_delta\ndata: {"type":"message_delta","delta":{"stop_reason":"end_turn"}}\n\n',
    'event: message_stop\ndata: {"type":"message_stop"}\n\n',
  ].join('')));
  vi.stubGlobal('fetch', fetchMock);
  const onChunk = vi.fn();
  const cfg = { ...config('anthropic'), extraBodyJson: '{"temperature":0.5,"top_p":0.5,"system":"不能覆盖","metadata":{"user_id":"example"}}' };
  await expect(streamChatCompletion({ mode: 'custom', customConfig: cfg, messages, onChunk,
    sampling: { temperature: 0.2, topP: 0.8, stopSequences: ['END'], frequencyPenalty: 1, jsonOutput: true } })).resolves.toBe('回答');
  const [url, request] = fetchMock.mock.calls[0];
  expect(url).toBe('https://api.anthropic.com/v1/messages');
  expect(request!.headers).toMatchObject({ Authorization: 'Bearer test-secret-key', 'anthropic-version': '2026-10-21', 'anthropic-dangerous-direct-browser-access': 'true' });
  const body = JSON.parse(String(request!.body));
  expect(body).toMatchObject({ model: 'claude-sonnet-test', system: '系统上下文', max_tokens: 4096, stream: true,
    messages: messages.slice(1), stop_sequences: ['END'], metadata: { user_id: 'example' } });
  for (const key of ['temperature', 'top_p', 'top_k', 'frequency_penalty', 'response_format']) expect(body).not.toHaveProperty(key);
  expect(onChunk).toHaveBeenCalledWith('', '思考');
  expect(onChunk).toHaveBeenCalledWith('回答', '');
});

it('Gemini 原生接口使用 systemInstruction、文本角色和生成参数', async () => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response([
    'data: {\n',
    'data: "candidates":[{"content":{"parts":[{"text":"思路","thought":true},{"text":"答"}]}}]\n',
    'data: }\n\n',
    'data: {"candidates":[{"content":{"parts":[{"text":"案"}]},"finishReason":"STOP"}]}\n\n',
  ].join('')));
  vi.stubGlobal('fetch', fetchMock);
  const onChunk = vi.fn();
  const cfg = { ...config('gemini'), extraBodyJson: '{"generationConfig":{"candidateCount":1},"contents":[{"bad":true}]}' };
  await expect(streamChatCompletion({ mode: 'custom', customConfig: cfg, messages, onChunk,
    sampling: { temperature: 0.4, topP: 0.9, stopSequences: ['END'], jsonOutput: true } })).resolves.toBe('答案');
  const [url, request] = fetchMock.mock.calls[0];
  expect(url).toBe('https://generativelanguage.googleapis.com/v1beta/models/gemini-test:streamGenerateContent?alt=sse');
  expect(request!.headers).toMatchObject({ 'x-goog-api-key': 'test-secret-key' });
  expect(request!.headers).not.toHaveProperty('Authorization');
  const body = JSON.parse(String(request!.body));
  expect(body).toMatchObject({ systemInstruction: { parts: [{ text: '系统上下文' }] },
    contents: [{ role: 'user', parts: [{ text: '问题' }] }, { role: 'model', parts: [{ text: '上一轮回答' }] }, { role: 'user', parts: [{ text: '继续' }] }],
    generationConfig: { candidateCount: 1, maxOutputTokens: 4096, temperature: 0.4, topP: 0.9, stopSequences: ['END'], responseMimeType: 'application/json' } });
  expect(onChunk).toHaveBeenCalledWith('', '思路');
  expect(onChunk).toHaveBeenCalledWith('答', '');
  expect(onChunk).toHaveBeenCalledWith('案', '');
});

it.each([
  ['anthropic', 'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"片段"}}\n\ndata: {"type":"message_delta","delta":{"stop_reason":"max_tokens"}}\n\ndata: {"type":"message_stop"}\n\n'],
  ['gemini', 'data: {"candidates":[{"content":{"parts":[{"text":"片段"}]},"finishReason":"MAX_TOKENS"}]}\n\n'],
] as const)('%s 输出达到上限时保留片段并报告未完成', async (provider, sse) => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(sse)));
  const onChunk = vi.fn();
  await expect(streamChatCompletion({ mode: 'custom', customConfig: config(provider), messages, onChunk })).rejects.toThrow(/上限|未完成/);
  expect(onChunk).toHaveBeenCalledWith('片段', '');
});

it.each(['anthropic', 'gemini'])('%s 流断开时不把片段当成完整回答', async provider => {
  const sse = provider === 'anthropic'
    ? 'data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"片段"}}\n\n'
    : 'data: {"candidates":[{"content":{"parts":[{"text":"片段"}]}}]}\n\n';
  vi.stubGlobal('fetch', vi.fn(async () => new Response(sse)));
  const onChunk = vi.fn();
  await expect(streamChatCompletion({ mode: 'custom', customConfig: config(provider), messages, onChunk })).rejects.toThrow(/中断/);
  expect(onChunk).toHaveBeenCalledWith('片段', '');
});

it.each(['anthropic', 'gemini'])('%s 连接测试使用正确协议并验证真实回复', async provider => {
  const payload = provider === 'anthropic'
    ? { type: 'message', content: [{ type: 'text', text: 'pong' }], stop_reason: 'end_turn' }
    : { candidates: [{ content: { parts: [{ text: 'pong' }] }, finishReason: 'STOP' }] };
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => Response.json(payload));
  vi.stubGlobal('fetch', fetchMock);
  expect((await testCustomApiConnection(config(provider))).ok).toBe(true);
  expect(fetchMock.mock.calls[0][0]).toBe(provider === 'anthropic' ? 'https://api.anthropic.com/v1/messages'
    : 'https://generativelanguage.googleapis.com/v1beta/models/gemini-test:generateContent');
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({})));
  expect((await testCustomApiConnection(config(provider))).ok).toBe(false);
});

it('原生接口拒绝覆盖鉴权头和隐式启用工具', async () => {
  const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
  const base = { mode: 'custom' as const, messages, onChunk: () => {} };
  await expect(streamChatCompletion({ ...base, customConfig: { ...config('gemini'), extraHeadersJson: '{"X-Goog-Api-Key":"wrong"}' } })).rejects.toThrow(/请求头/);
  await expect(streamChatCompletion({ ...base, customConfig: { ...config('anthropic'), extraBodyJson: '{"tools":[{"name":"x"}]}' } })).rejects.toThrow(/工具/);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('Gemini 模型路径不能包含查询或路径片段', async () => {
  const fetchMock = vi.fn(); vi.stubGlobal('fetch', fetchMock);
  await expect(streamChatCompletion({ mode: 'custom', customConfig: { ...config('gemini'), model: 'gemini-test?key=secret' }, messages, onChunk: () => {} })).rejects.toThrow(/模型名称/);
  expect(fetchMock).not.toHaveBeenCalled();
});

it('Gemini 拦截或模型请求工具时不把部分回复当成完成', async () => {
  const fetchMock = vi.fn(async () => new Response('data: {"candidates":[{"content":{"parts":[{"text":"片段"}]},"finishReason":"SAFETY"}]}\n\n'));
  vi.stubGlobal('fetch', fetchMock);
  const onChunk = vi.fn();
  await expect(streamChatCompletion({ mode: 'custom', customConfig: config('gemini'), messages, onChunk })).rejects.toThrow(/未正常完成/);
  expect(onChunk).toHaveBeenCalledWith('片段', '');
  vi.stubGlobal('fetch', vi.fn(async () => new Response('data: {"candidates":[{"content":{"parts":[{"functionCall":{"name":"write"}}]},"finishReason":"STOP"}]}\n\n')));
  await expect(streamChatCompletion({ mode: 'custom', customConfig: config('gemini'), messages, onChunk })).rejects.toThrow(/工具/);
});

it('原生流支持分块 UTF-8 并能被用户停止', async () => {
  const controller = new AbortController();
  let firstChunk!: () => void;
  const received = new Promise<void>(resolve => { firstChunk = resolve; });
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => new Response(new ReadableStream({
    start(stream) {
      const bytes = new TextEncoder().encode('data: {"type":"content_block_delta","delta":{"type":"text_delta","text":"命盘"}}\n\n');
      const split = bytes.findIndex(value => value >= 0x80) + 1;
      stream.enqueue(bytes.slice(0, split));
      stream.enqueue(bytes.slice(split));
      init.signal!.addEventListener('abort', () => stream.error(new DOMException('取消', 'AbortError')), { once: true });
    },
  }))));
  const onChunk = vi.fn(() => firstChunk());
  const task = streamChatCompletion({ mode: 'custom', customConfig: config('anthropic'), messages, onChunk, signal: controller.signal });
  await received;
  const assertion = expect(task).rejects.toMatchObject({ name: 'AbortError' });
  controller.abort();
  await assertion;
  expect(onChunk).toHaveBeenCalledWith('命盘', '');
});

it('Gemini 多模型路由以本轮选择的模型和温度发送', async () => {
  const fetchMock = vi.fn(async (_url: string, _init?: RequestInit) => new Response('data: {"candidates":[{"content":{"parts":[{"text":"ok"}]},"finishReason":"STOP"}]}\n\n'));
  vi.stubGlobal('fetch', fetchMock);
  await streamChatCompletion({ mode: 'custom', customConfig: config('gemini'), messages, onChunk: () => {}, task: 'final',
    routeOverride: { model: 'gemini-routed', temperature: 1.1 }, sampling: { temperature: 0.3, topP: null } });
  expect(fetchMock.mock.calls[0][0]).toContain('/models/gemini-routed:streamGenerateContent');
  expect(JSON.parse(String(fetchMock.mock.calls[0][1]!.body)).generationConfig.temperature).toBe(1.1);
});

it('接口错误不会把密钥带到界面提示', async () => {
  const cfg = { ...config('anthropic'), extraHeadersJson: '{"x-workspace-secret":"workspace-token"}' };
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: { message: 'invalid test-secret-key workspace-token' } }, { status: 401 })));
  await expect(streamChatCompletion({ mode: 'custom', customConfig: cfg, messages, onChunk: () => {} })).rejects.toThrow('invalid [已隐藏] [已隐藏]');
  const message = (await testCustomApiConnection(cfg)).message;
  expect(message).not.toContain('test-secret-key');
  expect(message).not.toContain('workspace-token');
});
});

describe('Pi model tool streams', () => {
  const tools: PiToolDefinition[] = [{ name: 'read_chart', description: '读取命盘', parameters: { type: 'object' } }];
  const messages: PiModelMessage[] = [{ role: 'system', content: '背景' }, { role: 'user', content: '读取命盘' }];
  const options = { mode: 'custom' as const, tools, messages, onChunk: vi.fn() };
  const cfg = { ...getDefaultCustomConfig(), endpoint: 'https://model.example.test/v1', model: 'tool-test' };
  const signal = () => new AbortController().signal;
  const event = (value: unknown) => `data: ${JSON.stringify(value)}\n\n`;
  const delta = (value: unknown) => event({ choices: [{ delta: value }] });
  const finish = (reason: string) => event({ choices: [{ delta: {}, finish_reason: reason }] });
  const done = 'data: [DONE]\n\n';
  const call = { index: 0, id: 'call_a', type: 'function', function: { name: 'read_chart', arguments: '{}' } };

  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); options.onChunk.mockClear(); });

  it('assembles indexed OpenAI tool fragments and sends the corresponding tool results', async () => {
    const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response(
        delta({ tool_calls: [] }) + delta({ reasoning_content: '判断', tool_calls: [{ index: 1, id: 'call_', type: 'function', function: { name: 'read_', arguments: '{"id":' } }] }) +
        delta({ tool_calls: [call, { index: 1, id: 'b', function: { name: 'chart', arguments: '"子"}' } }] }) +
        finish('tool_calls') + done))
      .mockResolvedValueOnce(new Response(delta({ content: '完成' }) + finish('stop')));
    vi.stubGlobal('fetch', fetcher);
    const customConfig = { ...cfg, extraBodyJson: '{"tools":[{"ignored":true}],"tool_choice":"none","n":3}' };
    const response = await streamPiModel({ ...options, customConfig, signal: signal() });
    expect(options.onChunk).toHaveBeenCalledWith('', '判断');
    expect(response).toEqual({ text: '', toolCalls: [
      { id: 'call_a', name: 'read_chart', arguments: {} }, { id: 'call_b', name: 'read_chart', arguments: { id: '子' } },
    ] });
    const [url, request] = fetcher.mock.calls[0];
    expect(url).toBe('https://model.example.test/v1/chat/completions');
    const body = JSON.parse(String(request.body));
    expect(body.tools).toEqual([{ type: 'function', function: tools[0] }]);
    expect(body).not.toHaveProperty('tool_choice', 'none');
    expect(body.n ?? 1).toBe(1);
    const next = await streamPiModel({ ...options, customConfig, signal: signal(), messages: [
      ...messages, { role: 'assistant', content: '', toolCalls: response.toolCalls },
      { role: 'tool', content: '数据甲', name: 'read_chart', callId: 'call_a' },
      { role: 'tool', content: '数据乙', name: 'read_chart', callId: 'call_b' },
    ] });
    expect(JSON.parse(String(fetcher.mock.calls[1][1].body)).messages.slice(2)).toEqual([
      { role: 'assistant', content: '', tool_calls: response.toolCalls.map(tool => ({
        id: tool.id, type: 'function', function: { name: tool.name, arguments: JSON.stringify(tool.arguments) },
      })) },
      { role: 'tool', tool_call_id: 'call_a', content: '数据甲' }, { role: 'tool', tool_call_id: 'call_b', content: '数据乙' },
    ]);
    expect(next).toEqual({ text: '完成', toolCalls: [] });
  });

  it.each([
    ['invalid arguments', delta({ tool_calls: [{ ...call, function: { ...call.function, arguments: '{' } }] }) + finish('tool_calls') + done],
    ['missing tool finish', delta({ tool_calls: [call] }) + done],
    ['cut off stream', delta({ tool_calls: [call] })],
    ['unadvertised tool', delta({ tool_calls: [{ ...call, function: { ...call.function, name: 'delete_chart' } }] }) + finish('tool_calls') + done],
    ['duplicate ID', delta({ tool_calls: [call, { ...call, index: 1 }] }) + finish('tool_calls') + done],
    ['missing tool index', delta({ tool_calls: [{ ...call, index: 1 }] }) + finish('tool_calls') + done],
    ['legacy function call', delta({ function_call: call.function }) + finish('function_call') + done],
  ])('fails a Pi request after %s without replaying the POST', async (_reason, input) => {
    const fetcher = vi.fn(async () => new Response(input));
    vi.stubGlobal('fetch', fetcher);
    await expect(streamPiModel({ ...options, customConfig: cfg, signal: signal() })).rejects.toThrow();
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('redacts provider credentials before shortening stream failures and keeps the preceding text', async () => {
    const apiKey = 'fixture-api-secret';
    const header = 'fixture-header-secret';
    vi.stubGlobal('fetch', vi.fn(async () => new Response(delta({ content: '部分' }) + event({
      error: { message: `${'x'.repeat(494)}${apiKey} ${header}` },
    }))));
    const customConfig = { ...cfg, apiKey, extraHeadersJson: JSON.stringify({ 'x-fixture': header }) };
    await expect(streamPiModel({ ...options, customConfig, signal: signal() })).rejects.toThrow('xxxxx[已隐藏]');
    expect(options.onChunk).toHaveBeenCalledWith('部分', '');
  });

  it('passes prior tool-turn reasoning to the DeepSeek preset', async () => {
    const fetcher = vi.fn(async (_url: string, _init?: RequestInit) => new Response(delta({ content: '完成' }) + finish('stop')));
    vi.stubGlobal('fetch', fetcher);
    await streamPiModel({ ...options, customConfig: { ...cfg, providerPreset: 'deepseek' }, signal: signal(), messages: [
      ...messages, { role: 'assistant', content: '', reasoning: '分析', toolCalls: [{ id: 'call_a', name: 'read_chart', arguments: {} }] },
      { role: 'tool', callId: 'call_a', name: 'read_chart', content: '数据' },
    ] });
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body)).messages[2]).toMatchObject({ role: 'assistant', reasoning_content: '分析' });
  });

  it('returns Anthropic input deltas and retransmits signed thinking with the tool result', async () => {
    const anthropic = (type: string, item: Record<string, unknown> = {}) => `event: ${type}\n${event({ type, ...item })}`;
    const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response(
        anthropic('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '' } }) +
        anthropic('content_block_delta', { index: 0, delta: { type: 'thinking_delta', thinking: '思考' } }) +
        anthropic('content_block_delta', { index: 0, delta: { type: 'signature_delta', signature: 'signed-thinking' } }) +
        anthropic('content_block_stop', { index: 0 }) +
        anthropic('content_block_start', { index: 1, content_block: { type: 'tool_use', id: 'ant_id', name: 'read_chart', input: {} } }) +
        anthropic('content_block_delta', { index: 1, delta: { type: 'input_json_delta', partial_json: '{"id":' } }) +
        anthropic('content_block_delta', { index: 1, delta: { type: 'input_json_delta', partial_json: '"子"}' } }) +
        anthropic('content_block_stop', { index: 1 }) +
        anthropic('message_delta', { delta: { stop_reason: 'tool_use' } }) + anthropic('message_stop')))
      .mockResolvedValueOnce(new Response(anthropic('content_block_delta', { delta: { type: 'text_delta', text: '完成' } }) +
        anthropic('message_delta', { delta: { stop_reason: 'end_turn' } }) + anthropic('message_stop')));
    vi.stubGlobal('fetch', fetcher);
    const customConfig = { ...cfg, providerPreset: 'anthropic' as const };
    const { toolCalls } = await streamPiModel({ ...options, customConfig, signal: signal() });
    expect(toolCalls).toEqual([{ id: 'ant_id', name: 'read_chart', arguments: { id: '子' } }]);
    expect(JSON.parse(String(fetcher.mock.calls[0][1].body)).tools).toEqual([
      { name: 'read_chart', description: '读取命盘', input_schema: { type: 'object' } },
    ]);
    await streamPiModel({ ...options, customConfig, signal: signal(), messages: [
      ...messages, { role: 'assistant', content: '', toolCalls },
      { role: 'tool', content: '无数据', name: 'read_chart', callId: 'ant_id', isError: true },
    ] });
    expect(JSON.parse(String(fetcher.mock.calls[1][1].body)).messages.slice(1)).toEqual([
      { role: 'assistant', content: [{ type: 'thinking', thinking: '思考', signature: 'signed-thinking' },
        { type: 'tool_use', id: 'ant_id', name: 'read_chart', input: { id: '子' } }] },
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'ant_id', content: '无数据', is_error: true }] },
    ]);
  });

  it('retains Gemini function thought signatures and groups parallel function responses', async () => {
    const candidate = (parts: unknown[], finishReason?: string) => event({ candidates: [{ content: { parts }, finishReason }] });
    const fetcher = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(new Response(candidate([
        { functionCall: { id: 'gem_id', name: 'read_chart', args: { id: '子' } }, thoughtSignature: 'gemini-signature' },
        { functionCall: { name: 'read_chart', args: {} } },
      ]) + candidate([], 'STOP')))
      .mockResolvedValueOnce(new Response(candidate([{ text: '完成' }], 'STOP')));
    vi.stubGlobal('fetch', fetcher);
    const customConfig = { ...cfg, providerPreset: 'gemini' as const, endpoint: 'https://model.example.test/v1beta' };
    const { toolCalls } = await streamPiModel({ ...options, customConfig, signal: signal() });
    expect(toolCalls[0]).toEqual({ id: 'gem_id', name: 'read_chart', arguments: { id: '子' }, thoughtSignature: 'gemini-signature' });
    expect(toolCalls[1]).toMatchObject({ id: expect.any(String), name: 'read_chart', arguments: {} });
    expect(JSON.parse(String(fetcher.mock.calls[0][1].body)).tools).toEqual([
      { functionDeclarations: [{ name: 'read_chart', description: '读取命盘', parametersJsonSchema: { type: 'object' } }] },
    ]);
    await streamPiModel({ ...options, customConfig, signal: signal(), messages: [
      ...messages, { role: 'assistant', content: '', toolCalls },
      { role: 'tool', content: '数据', name: 'read_chart', callId: 'gem_id' },
      { role: 'tool', content: '无数据', name: 'read_chart', callId: toolCalls[1].id, isError: true },
    ] });
    expect(JSON.parse(String(fetcher.mock.calls[1][1].body)).contents.slice(1)).toEqual([
      { role: 'model', parts: [{ functionCall: { id: 'gem_id', name: 'read_chart', args: { id: '子' } }, thoughtSignature: 'gemini-signature' },
        { functionCall: { name: 'read_chart', args: {} } }] },
      { role: 'user', parts: [{ functionResponse: { id: 'gem_id', name: 'read_chart', response: { output: '数据' } } },
        { functionResponse: { name: 'read_chart', response: { error: '无数据' } } }] },
    ]);
  });
});

describe("ai-platform-local-engine", () => {
/**
 * 平台内置模式的诚实契约：
 * 它是本机规则引擎（离线生成），不是大模型，也不得请求不存在的后端通道。
 */
describe("平台内置模式 = 本机规则引擎（非大模型）", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("不向任何后端 AI 通道发起请求，直接以本机引擎生成文本", async () => {
    const fetchSpy = vi.fn(async () => {
      throw new Error("平台内置模式不应发起网络请求");
    });
    vi.stubGlobal("fetch", fetchSpy);

    const chunks: string[] = [];
    const text = await streamChatCompletion({
      mode: "platform",
      messages: [
        { role: "system", content: "你是四柱八字分析助手" },
        { role: "user", content: "我的八字是甲子 乙丑 丙寅 丁卯，请分析" },
      ],
      onChunk: (delta) => chunks.push(delta),
    });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(text.length).toBeGreaterThan(0);
    expect(chunks.join("")).toBe(text);
  });
});
});

describe("ai-model-routing", () => {
beforeEach(() => localStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('按任务用模型与具名方案', () => {
  it('保存、切换、修改和退出标记保留当前路由，不保存接口或凭据', () => {
    updateModelRoute('final', { model: 'main-a', temperature: 0.2 });
    updateModelRoute('review', { model: 'review-a', maxTokens: 500 });
    saveModelProfile('审慎');
    updateModelRoute('final', { model: 'main-b' });
    saveModelProfile('快速');
    expect(applyModelProfile('审慎')).toBe(true);
    expect(readModelRouting().state).toMatchObject({ active: '审慎', routes: { final: { model: 'main-a', temperature: 0.2 }, review: { model: 'review-a', maxTokens: 500 } } });
    expect(applyModelProfile('不存在')).toBe(false);
    clearActiveModelProfile();
    expect(readModelRouting().state).toMatchObject({ active: '', routes: { final: { model: 'main-a' } } });
    expect(localStorage.getItem(MODEL_ROUTING_KEY)).not.toMatch(/apiKey|endpoint|secret/);
  });

  it('数据损坏时不覆盖旧数据，并提示保存失败', () => {
    localStorage.setItem(MODEL_ROUTING_KEY, '{invalid');
    expect(readModelRouting().valid).toBe(false);
    expect(() => updateModelRoute('final', { model: 'another' })).toThrow(/损坏/);
    expect(localStorage.getItem(MODEL_ROUTING_KEY)).toBe('{invalid');
  });

  it('真实请求按任务使用选定模型和参数，服务端仍使用服务器自己的配置', async () => {
    const calls: Array<{ url: string; body: any }> = [];
    vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
      if(url.endsWith('/ai/mode')) return Response.json({mode:'legacy',paused:false});
      calls.push({ url, body: JSON.parse(String(init.body)) });
      return new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n');
    }));
    updateModelRoute('final', { model: 'final-a', temperature: 0.3, maxTokens: 333 });
    updateModelRoute('review', { model: 'review-a', temperature: 0.1, maxTokens: 444 });
    updateModelRoute('judge', { model: 'judge-a' });
    updateModelRoute('utility', { model: 'utility-a' });
    const config = { ...getDefaultCustomConfig(), model: 'main', utility: { model: 'legacy-utility' } };
    for (const task of ['final', 'review', 'judge', 'utility'] as const)
      await streamChatCompletion({ mode: 'custom', customConfig: config, task, sampling: { temperature: 0.8, topP: 0.9 }, messages: [{ role: 'user', content: 'test' }], onChunk: () => {} });
    expect(calls.map(call => call.body.model)).toEqual(['final-a', 'review-a', 'judge-a', 'utility-a']);
    expect(calls[0].body).toMatchObject({ temperature: 0.3, max_tokens: 333, top_p: 0.9 });
    expect(calls[1].body).toMatchObject({ temperature: 0.1, max_tokens: 444 });
    await streamChatCompletion({ mode: 'server', accessToken: 'test-token', task: 'review', customConfig: config, messages: [{ role: 'user', content: 'test' }], onChunk: () => {} });
    expect(calls[4].body).not.toHaveProperty('model');
  });

  it('编排开始后使用已确认的规划和子任务路由，即使设置中途变化', async () => {
    const bodies:any[]=[];
    vi.stubGlobal('fetch', vi.fn(async (_url:string,init:RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n');
    }));
    updateModelRoute('planner',{model:'planned-model',temperature:0.1});
    updateModelRoute('subagent',{model:'worker-model',maxTokens:512});
    const confirmed=readModelRouting().state.routes;
    updateModelRoute('planner',{model:'new-planner'});
    updateModelRoute('subagent',{model:'new-worker'});
    const config=getDefaultCustomConfig();
    for(const task of ['planner','subagent'] as const)
      await streamChatCompletion({mode:'custom',customConfig:config,task,routeOverride:confirmed[task],messages:[{role:'user',content:'test'}],onChunk:()=>{}});
    expect(bodies[0]).toMatchObject({model:'planned-model',temperature:0.1});
    expect(bodies[1]).toMatchObject({model:'worker-model',max_tokens:512});
  });

  it('各任务可以覆盖全局思考档，保存方案后恢复，默认档可明确覆盖全局设置', async () => {
    const bodies: any[] = [];
    vi.stubGlobal('fetch', vi.fn(async (_url: string, init: RequestInit) => {
      bodies.push(JSON.parse(String(init.body)));
      return new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n');
    }));
    updateModelRoute('final', { model: 'gpt-6.1-sol', thinkingLevel: 'xhigh' });
    updateModelRoute('review', { model: 'gpt-6.1-sol', thinkingLevel: 'default' });
    saveModelProfile('思考方案');
    updateModelRoute('final', { thinkingLevel: 'low' });
    applyModelProfile('思考方案');
    expect(readModelRouting().state.routes.final?.thinkingLevel).toBe('xhigh');
    expect(() => updateModelRoute('final', { thinkingLevel: 'invalid' })).toThrow(/思考档/);

    const config = getDefaultCustomConfig();
    const options = { mode: 'custom' as const, customConfig: config,
      sampling: { temperature: null, topP: null, thinkingLevel: 'medium' as const },
      messages: [{ role: 'user' as const, content: 'test' }], onChunk: () => {} };
    await streamChatCompletion({ ...options, task: 'final' });
    await streamChatCompletion({ ...options, task: 'review' });
    await streamChatCompletion({ ...options, task: 'judge', routeOverride: { model: 'gpt-6.1-sol' } });
    expect(bodies[0].reasoning_effort).toBe('xhigh');
    expect(bodies[1]).not.toHaveProperty('reasoning_effort');
    expect(bodies[2].reasoning_effort).toBe('medium');
  });
});
});

describe("ai-upstream-models", () => {
const config = { ...getDefaultCustomConfig(), providerPreset: 'custom' as const,
  endpoint: 'https://models.example.test/v1/', apiKey: 'fixture-secret', model: '' };

describe('上游模型列表', () => {
  it('读取 OpenAI 兼容接口、去重并使用当前接口的鉴权和额外请求头', async () => {
    const fetcher = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ data: [
      { id: 'provider/alpha' }, { id: 'beta' }, { id: 'provider/alpha' }, { id: '' }, { id: 'bad model' },
      { id: 'a'.repeat(161) }, { id: 'https://example.test' },
    ] }), { status: 200 }));
    const models = await listUpstreamModels({ ...config, extraHeadersJson: '{"x-tenant":"fixture"}' }, { fetcher });
    expect(models).toEqual(['provider/alpha', 'beta']);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(fetcher.mock.calls[0][0]).toBe('https://models.example.test/v1/models');
    const request = fetcher.mock.calls[0][1] as RequestInit;
    expect(request.method).toBe('GET');
    expect(new Headers(request.headers).get('authorization')).toBe('Bearer fixture-secret');
    expect(new Headers(request.headers).get('x-tenant')).toBe('fixture');
  });

  it('按 Gemini 的分页读取可生成内容的模型', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ models: [
        { name: 'models/gemini-a', supportedGenerationMethods: ['generateContent'] },
        { name: 'models/embed', supportedGenerationMethods: ['embedContent'] },
      ], nextPageToken: 'page + 2' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ models: [
        { name: 'models/gemini-b', supportedGenerationMethods: ['generateContent'] },
      ] })));
    const models = await listUpstreamModels({ ...config, providerPreset: 'gemini' }, { fetcher });
    expect(models).toEqual(['gemini-a', 'gemini-b']);
    expect(new Headers(fetcher.mock.calls[0][1].headers).get('x-goog-api-key')).toBe('fixture-secret');
    expect(new URL(fetcher.mock.calls[1][0]).searchParams.get('pageToken')).toBe('page + 2');
  });

  it('按 Anthropic 的游标读取后续页面', async () => {
    const fetcher = vi.fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ id: 'claude-a' }], has_more: true, last_id: 'claude-a' })))
      .mockResolvedValueOnce(new Response(JSON.stringify({ data: [{ id: 'claude-b' }], has_more: false })));
    const models = await listUpstreamModels({ ...config, providerPreset: 'anthropic', endpoint: 'https://models.example.test' }, { fetcher });
    expect(models).toEqual(['claude-a', 'claude-b']);
    expect(fetcher.mock.calls[0][0]).toBe('https://models.example.test/v1/models');
    expect(new Headers(fetcher.mock.calls[0][1].headers).get('anthropic-version')).toBeTruthy();
    expect(new URL(fetcher.mock.calls[1][0]).searchParams.get('after_id')).toBe('claude-a');
  });

  it('鉴权失败时不展示服务端可能回传的密钥', async () => {
    const fetcher = vi.fn(async () => new Response('{"error":"fixture-secret"}', { status: 401 }));
    await expect(listUpstreamModels(config, { fetcher })).rejects.toThrow(/401/);
    await expect(listUpstreamModels(config, { fetcher })).rejects.not.toThrow(/fixture-secret/);
  });

  it('拒绝带账号、查询参数或片段的地址，不发送凭据', async () => {
    const fetcher = vi.fn();
    for (const endpoint of ['https://user:pass@models.example.test/v1', 'https://models.example.test/v1?key=x', 'https://models.example.test/v1#x']) {
      await expect(listUpstreamModels({ ...config, endpoint }, { fetcher })).rejects.toThrow();
    }
    expect(fetcher).not.toHaveBeenCalled();
  });
});
});

describe("ai-trial", () => {
describe('anonymous AI trial', () => {
  beforeEach(() => { localStorage.clear(); vi.restoreAllMocks(); });

  it('persists a random device identifier and reuses it on later attempts', () => {
    const first = trialDeviceId();
    expect(first).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(trialDeviceId()).toBe(first);
  });

  it('does not silently use an ephemeral identifier if persistent storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('blocked'); });
    expect(() => trialDeviceId()).toThrow(/浏览器存储/);
  });

  it('sends the challenge only in an explicit anonymous request without a bearer token or model override', async () => {
    const acquire = vi.fn(async () => 'must-not-be-used');
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async input => {
      if (String(input).endsWith('/ai/mode')) return Response.json({ mode: 'legacy', paused: false });
      return new Response(
      'data: {"choices":[{"delta":{"content":"hello"}}]}\n\ndata: [DONE]\n\n',
      { headers: { 'content-type': 'text/event-stream' } });
    });
    const trial = { device: 'A'.repeat(43), token: 'one-use-challenge' };
    const result = await streamChatCompletion({ mode: 'server', trial, serverModel: 'ignored-model', acquireAccessToken: acquire,
      messages: [{ role: 'user', content: 'question' }], onChunk: () => undefined });
    expect(result).toBe('hello');
    expect(acquire).not.toHaveBeenCalled();
    const init = fetchMock.mock.calls.find(([input]) => String(input).endsWith('/ai/chat/stream'))?.[1];
    expect(new Headers(init?.headers).has('Authorization')).toBe(false);
    const body = JSON.parse(String(init?.body));
    expect(body.trial).toEqual(trial);
    expect(body.model).toBeUndefined();
  });
});
});

describe("ai-v2-stream-safety", () => {
const alice = {accessToken:'test-a',refreshToken:'refresh-a',expiresIn:900,user:{id:'user-a',email:'a@example.test',displayName:'甲',role:'USER' as const,status:'ACTIVE' as const}};
const bob = {...alice,accessToken:'test-b',refreshToken:'refresh-b',user:{...alice.user,id:'user-b'}};
const options = {mode:'server' as const,serverModel:'model-a',accessToken:'test-token',messages:[{role:'user' as const,content:'question'}],onChunk:()=>{}};

afterEach(() => { setSession(null); sessionStorage.clear(); vi.unstubAllGlobals(); });
function installStream(response: () => Response | Promise<Response>) {
  let attempts = 0;
  vi.stubGlobal('fetch', async (input:RequestInfo | URL) => {
    if (String(input).endsWith('/api/v2/ai/mode')) return Response.json({mode:'legacy',paused:false});
    attempts++;
    return response();
  });
  return () => attempts;
}

it('does not automatically repeat an interrupted server stream and marks settlement unknown', async () => {
  let partial = '';
  const attempts = installStream(() => new Response('data: {"choices":[{"delta":{"content":"部分内容"}}]}\n\n', {headers:{'content-type':'text/event-stream'}}));
  await expect(streamChatCompletion({...options,onChunk:chunk=>{partial += chunk;}})).rejects.toThrow(/结果.*未知/);
  expect(attempts()).toBe(1);
  expect(partial).toBe('部分内容');
});
it('does not automatically repeat a server request when the connection is lost before a response', async () => {
  const attempts = installStream(() => { throw new TypeError('network lost'); });
  await expect(streamChatCompletion(options)).rejects.toThrow(/结果.*未知/);
  expect(attempts()).toBe(1);
});
it('preserves a clear authenticated rejection instead of presenting it as completed output', async () => {
  installStream(() => Response.json({code:'UNAUTHORIZED',message:'请重新登录'}, {status:401}));
  await expect(streamChatCompletion(options)).rejects.toThrow('请重新登录');
});
it('reports an explicitly completed empty stream as empty rather than an unknown connection', async () => {
  installStream(() => new Response('data: [DONE]\n\n', {headers:{'content-type':'text/event-stream'}}));
  await expect(streamChatCompletion(options)).rejects.toThrow('模型没有返回正文');
});

it.each([
  ['new commerce mode', () => Response.json({mode:'commerce',paused:false})],
  ['paused', () => Response.json({mode:'commerce',paused:true})],
  ['legacy marked paused', () => Response.json({mode:'legacy',paused:true})],
  ['malformed mode', () => Response.json({mode:'legacy',paused:'false'})],
  ['storage failure', () => Response.json({code:'AI_NOT_CONFIGURED'}, {status:503})],
  ['network failure', () => { throw new TypeError('network lost'); }],
])('does not post legacy chat when mode is %s', async (_label, modeResponse) => {
  let posts = 0;
  vi.stubGlobal('fetch', async (input:RequestInfo | URL) => {
    if (String(input).endsWith('/api/v2/ai/mode')) return modeResponse();
    posts++;
    return new Response('data: [DONE]\n\n');
  });
  await expect(streamChatCompletion(options)).rejects.toThrow();
  expect(posts).toBe(0);
});
it('does not post a trial when the anonymous mode endpoint is unavailable', async () => {
  let posts = 0;
  vi.stubGlobal('fetch', async (input:RequestInfo | URL) => {
    if (String(input).endsWith('/api/v2/ai/mode')) return Response.json({code:'UNAUTHORIZED'}, {status:401});
    posts++; return new Response('data: [DONE]\n\n');
  });
  await expect(streamChatCompletion({...options,trial:{device:'test-device',token:'test-challenge'}})).rejects.toThrow();
  expect(posts).toBe(0);
});
it('does not post after the account changes while mode is being checked', async () => {
  setSession(alice); let resolve!: (response:Response) => void; let posts = 0;
  vi.stubGlobal('fetch', async (input:RequestInfo | URL) => {
    if (String(input).endsWith('/api/v2/ai/mode')) return new Promise<Response>(done => {resolve=done;});
    posts++; return new Response('data: [DONE]\n\n');
  });
  const work = streamChatCompletion(options);
  setSession(bob); resolve(Response.json({mode:'legacy',paused:false}));
  await expect(work).rejects.toThrow(/会话已变更/);
  expect(posts).toBe(0);
});
});
