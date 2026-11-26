import type { PrincipalResolver } from "../auth/principal.js";
import { ApiError, apiErrors } from "../errors.js";
import type { RouteHandler } from "../routes/contract.js";
import type { AiConfig } from "./config.js";
import type { ConversationStore } from "./conversations.js";
import type { ChatQuota } from "./chatQuota.js";
import type { TrialGuard } from "./trial.js";
import { createModelCatalog, validServerModel, type ModelCatalog } from "./modelCatalog.js";
import type { ManagedModelPolicy } from './managedModelPolicy.js';
import type { ProviderRegistry } from './providerRegistry.js';
import { createProviderNetwork } from './providerNetwork.js';
import { isProviderChatStream, providerChatData, requestProviderChatStream } from './providerChatStream.js';
import { createPiToolStream, isChatRecord as record, parsePiChatInput, PI_CHAT_MODE, piMessagesForProvider } from "./chatToolProtocol.js";

const invalid = () => apiErrors.invalidInput();

function validateChatBody(body: unknown, piMode: boolean): asserts body is Record<string, unknown> & { messages: unknown[] } {
  const fields = ["messages", "temperature", "top_p", "model", ...(piMode ? ["agent", "tools"] : ["trial"])];
  if (!record(body) || Object.keys(body).some((key) => !fields.includes(key)) ||
      !Array.isArray(body.messages) || body.messages.length === 0 || body.messages.length > 100) throw invalid();
  if ("model" in body && !validServerModel(body.model)) throw invalid();
  for (const [key, max] of [["temperature", 2], ["top_p", 1]] as const) {
    if (key in body && (typeof body[key] !== "number" || !Number.isFinite(body[key]) || body[key] < 0 || body[key] > max)) throw invalid();
  }
}

function messagesOf(messages: unknown[]): Array<{ role: string; content: string }> {
  let total = 0;
  return messages.map((message) => {
    if (!record(message) || Object.keys(message).some((key) => key !== "role" && key !== "content") ||
        typeof message.role !== "string" || !["system", "user", "assistant"].includes(message.role) ||
        typeof message.content !== "string") throw invalid();
    total += message.content.length;
    if (total > 512_000) throw invalid();
    return { role: message.role, content: message.content };
  });
}

export interface ChatRouteOptions {
  readonly resolvePrincipal: PrincipalResolver;
  readonly store?: ConversationStore;
  readonly quota?: ChatQuota;
  readonly trialGuard?: TrialGuard;
  readonly configuration: () => AiConfig | null;
  readonly modelCatalog?: ModelCatalog;
  readonly modelPolicy?: ManagedModelPolicy;
  readonly fetch?: typeof fetch;
  readonly providerRegistry?: Pick<ProviderRegistry, 'resolve'>;
  readonly providerFetch?: typeof fetch;
  readonly providerCatalog?: ModelCatalog;
}

/** Implement the versioned chat contract without exposing provider credentials. */
export function createChatHandlers(options: ChatRouteOptions): Readonly<Record<string, RouteHandler>> {
  const registeredFetch: typeof fetch = options.providerFetch ?? createProviderNetwork().fetch;
  const registeredCatalog = options.providerCatalog ?? createModelCatalog(registeredFetch);
  let active = 0;
  let activeTrial = 0;
  return {
  "GET /api/v1/ai/conversations": async (request, reply) => {
    const owner = await options.resolvePrincipal(request);
    if (!options.store) throw new ApiError(503, "AI_HISTORY_UNAVAILABLE", "对话同步服务未配置");
    reply.send(await options.store.list(owner.userId));
  },
  "POST /api/v1/ai/conversations/{id}": async (request, reply) => {
    const owner = await options.resolvePrincipal(request);
    if (!options.store) throw new ApiError(503, "AI_HISTORY_UNAVAILABLE", "对话同步服务未配置");
    const params = request.params as { id: string };
    reply.send(await options.store.save(owner.userId, params.id, request.body));
  },
  "POST /api/v1/ai/chat/stream": async (request, reply) => {
    const body = request.body;
    const piMode = record(body) && body.agent === PI_CHAT_MODE;
    const isTrial = !piMode && !request.headers.authorization && record(body) && "trial" in body;
    // An invalid or expired bearer credential must never silently become a trial.
    const owner = isTrial ? undefined : await options.resolvePrincipal(request);
    validateChatBody(body, piMode);
    const pi = piMode ? parsePiChatInput(body) : undefined;
    const messages = pi ? pi.messages : messagesOf(body.messages);
    let trial: { device: string; token: string } | undefined;
    if (isTrial) {
      if ("model" in body || !record(body.trial) || Object.keys(body.trial).some((key) => key !== "device" && key !== "token") ||
          typeof body.trial.device !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(body.trial.device) ||
          typeof body.trial.token !== "string" || body.trial.token.length < 1 || body.trial.token.length > 2048) throw invalid();
      trial = { device: body.trial.device, token: body.trial.token };
      if (!options.trialGuard) throw new ApiError(503, "AI_TRIAL_UNAVAILABLE", "试用服务暂不可用，请稍后重试");
      if (messages.reduce((length, message) => length + message.content.length, 0) > 64_000)
        throw new ApiError(400, "INVALID_INPUT", "试用单次发送内容不能超过 64000 个字符，请缩短上下文后重试");
    } else if ("trial" in body) throw invalid();
    const requestModel = typeof body.model === 'string' ? { model: body.model } : {};
    const registered = options.providerRegistry ? await options.providerRegistry.resolve(requestModel) : undefined;
    const config = registered?.config ?? options.configuration();
    if (!config) throw apiErrors.aiNotConfigured();
    const resolved = registered ?? (options.modelPolicy ? await options.modelPolicy.resolve(config, requestModel) : undefined);
    const selectedConfig = resolved?.config ?? config;
    const model = resolved?.mode === 'managed' ? resolved.config.model :
      (typeof body.model === "string" ? body.model : selectedConfig.model);
    if (typeof body.model === "string" && (!resolved || resolved.mode === 'legacy')) {
      const catalog = selectedConfig.registered ? registeredCatalog : options.modelCatalog;
      if (!catalog || !(await catalog.list(selectedConfig)).includes(model))
        throw new ApiError(400, "AI_MODEL_NOT_ALLOWED", "所选模型当前不可用，请刷新模型列表");
    }
    if (active >= 4 || (trial && activeTrial >= 1)) throw apiErrors.aiThrottled();
    active += 1;
    if (trial) activeTrial += 1;
    const controller = new AbortController();
    let started = false;
    let finished = false;
    const onClose = () => { if (!finished) controller.abort(); };
    reply.raw.on("close", onClose);
    request.raw.on("aborted", onClose);
    const timeout = setTimeout(() => controller.abort(), selectedConfig.timeoutMs);
    try {
      if (trial) {
        try {
          const admission = await options.trialGuard!.authorize({ ...trial, ip: request.ip, signal: controller.signal });
          // An enabled trial must use its selected, pinned delivery route. Until
          // that delivery is wired, never fall back to the old config/provider.
          if (admission?.mode === 'commerce') throw new ApiError(503, 'AI_TRIAL_UNAVAILABLE', '试用服务暂不可用，请稍后重试');
        }
        catch (error) {
          if (error instanceof ApiError && ["AI_TRIAL_VERIFICATION_FAILED", "AI_TRIAL_LIMIT_EXCEEDED", "AI_DAILY_QUOTA_EXCEEDED", "AI_TRIAL_UNAVAILABLE"].includes(error.code)) throw error;
          throw new ApiError(503, "AI_TRIAL_UNAVAILABLE", "试用服务暂不可用，请稍后重试");
        }
      } else if (options.quota && owner) {
        try {
          await options.quota.reserve(owner.userId);
        } catch (error) {
          if (error instanceof ApiError && error.code === "AI_DAILY_QUOTA_EXCEEDED") throw error;
          throw new ApiError(503, "AI_QUOTA_UNAVAILABLE", "模型额度服务暂不可用，请稍后重试");
        }
      }
      if (controller.signal.aborted) throw apiErrors.aiUnavailable();
      const fetchImpl = selectedConfig.registered ? registeredFetch : options.fetch ?? fetch;
      const temperature = body.temperature ?? selectedConfig.modelSettings?.temperature;
      const topP = body.top_p ?? selectedConfig.modelSettings?.topP;
      const upstream = await requestProviderChatStream(fetchImpl, selectedConfig, controller.signal, {
        model, [selectedConfig.tokenField]: trial ? selectedConfig.modelSettings?.trialMaxTokens ?? 1024 : selectedConfig.modelSettings?.maxTokens ?? 2048,
        messages: pi ? piMessagesForProvider(pi.messages, model, selectedConfig.endpoint) : messages,
        ...(pi?.tools.length ? { tools: pi.tools } : {}),
        ...(temperature !== undefined ? { temperature } : {}),
        ...(topP !== undefined ? { top_p: topP } : {}),
      });
      if (!isProviderChatStream(upstream)) {
        void upstream.body?.cancel().catch(() => undefined);
        throw apiErrors.aiUnavailable();
      }
      if (controller.signal.aborted) throw apiErrors.aiUnavailable();
      reply.hijack();
      started = true;
      for (const [name, value] of Object.entries(reply.getHeaders())) {
        if (value !== undefined) reply.raw.setHeader(name, value);
      }
      reply.raw.writeHead(200, { "Content-Type": "text/event-stream; charset=utf-8", "Cache-Control": "no-store", "X-Accel-Buffering": "no" });
      const tools = pi ? createPiToolStream(pi.toolNames, pi.callIds) : undefined;
      let done = false;
      const write = async (value: string) => {
        if (controller.signal.aborted || reply.raw.destroyed) throw apiErrors.aiUnavailable();
        if (!reply.raw.write(value)) await new Promise<void>((resolve, reject) => {
          const cleanup = () => {
            reply.raw.off("drain", onDrain);
            reply.raw.off("close", onClose);
            reply.raw.off("error", onError);
            controller.signal.removeEventListener("abort", onAbort);
          };
          const onDrain = () => { cleanup(); resolve(); };
          const onClose = () => { cleanup(); reject(apiErrors.aiUnavailable()); };
          const onError = () => { cleanup(); reject(apiErrors.aiUnavailable()); };
          const onAbort = () => { cleanup(); reject(apiErrors.aiUnavailable()); };
          reply.raw.once("drain", onDrain);
          reply.raw.once("close", onClose);
          reply.raw.once("error", onError);
          controller.signal.addEventListener("abort", onAbort, { once: true });
          if (controller.signal.aborted || reply.raw.destroyed) onAbort();
        });
      };
      const writeChunk = async (payload: string) => {
        let parsed: unknown;
        try { parsed = JSON.parse(payload); } catch {
          if (pi) throw apiErrors.aiUnavailable();
          return;
        }
        if (pi && (!record(parsed) || parsed.error || !Array.isArray(parsed.choices) || parsed.choices.length > 1 ||
            (parsed.choices.length === 1 && (!record(parsed.choices[0]) ||
              (parsed.choices[0].index != null && parsed.choices[0].index !== 0))))) throw apiErrors.aiUnavailable();
        if (!record(parsed) || !Array.isArray(parsed.choices) || !record(parsed.choices[0])) return;
        const choice = parsed.choices[0];
        const delta = record(choice.delta) ? choice.delta : {}, clean: Record<string, unknown> = {};
        for (const key of ["content", "reasoning_content", "reasoning"]) {
          if (typeof delta[key] === "string" && delta[key].length <= 32_768) clean[key] = delta[key];
        }
        const toolDeltas = tools?.deltas(delta.tool_calls);
        if (toolDeltas?.length) clean.tool_calls = toolDeltas;
        const reason = choice.finish_reason;
        const finish = reason !== undefined && reason !== null
          ? typeof reason === "string" && ["stop", "length", "content_filter", "tool_calls", "function_call"].includes(reason) ? reason : "unknown"
          : undefined;
        if (finish) tools?.finish(finish);
        if (Object.keys(clean).length || finish) await write(`data: ${JSON.stringify({ choices: [{ delta: clean, ...(finish ? { finish_reason: finish } : {}) }] })}\n\n`);
      };
      for await (const payload of providerChatData(upstream.body)) {
        if (payload === "[DONE]") { done = true; break; }
        await writeChunk(payload);
      }
      if (!done) throw apiErrors.aiUnavailable();
      tools?.complete();
      await write("data: [DONE]\n\n");
      finished = true;
      reply.raw.end();
    } catch (error) {
      if (!started) {
        if (error instanceof ApiError && ["AI_DAILY_QUOTA_EXCEEDED", "AI_QUOTA_UNAVAILABLE", "AI_TRIAL_VERIFICATION_FAILED", "AI_TRIAL_LIMIT_EXCEEDED", "AI_TRIAL_UNAVAILABLE"].includes(error.code)) throw error;
        throw apiErrors.aiUnavailable();
      }
      if (!reply.raw.destroyed) {
        if (controller.signal.aborted) reply.raw.destroy();
        else reply.raw.end("event: error\ndata: AI_UNAVAILABLE\n\n");
      }
    } finally {
      finished = true;
      clearTimeout(timeout);
      controller.abort();
      reply.raw.off("close", onClose);
      request.raw.off("aborted", onClose);
      active -= 1;
      if (trial) activeTrial -= 1;
    }
  },
  };
}
