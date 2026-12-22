import { requireApplicationApiBase, currentChatAccessToken, getSession, getSessionGeneration, isSessionCurrent } from "../api";
import { requireServerAiAdmission, type AiAdmissionMode } from "../ai/admissionMode";
import { trialDeviceId } from "../ai/trialIdentity";
import { routeForTask } from "../ai/modelRouting";
import { buildNativeRequest, nativeProvider, readNativeStream } from "../ai/nativeProviders";
import { readModelStreamLines, type ModelStreamControls } from "../ai/modelSse";
import { sendApiRequest } from "../platform/apiTransport";
import {
  clampThinkingLevelToSupport,
  getModelUpstreamMetadata,
  recordProviderRateLimitHeaders,
  resolveModelReasoningSupport,
  resolveServerReasoningEffort,
} from "../ai/providerTelemetry";
import {
  AiOutcomeUncertainError,
  asRecord,
  classifyPreDispatchServerError,
  extractServerErrorFields,
  type AiMode,
  type CustomApiProfile,
  type RemoteModelProtocol,
  type RemoteModelRequestOptions,
  type StreamUsageTelemetry,
} from "./types";
import {
  customBodyForReasoning,
  customModelFetch,
  customRequestOptions,
  customRequestTimer,
  isOpenAIReasoningModel,
  redactCustomSecrets,
  supportsOpenAIStreamUsageOption,
  supportsStopSequences,
} from "./reasoningHelpers";
import {
  customProviderConnectionKey,
  isCurrentCustomProviderConnection,
  loadCustomApiProfiles,
} from "./profileStorage";

/** Shares the application admission, credential and custom-provider transport for model streams. */
export async function streamRemoteModel<T>(
  options: RemoteModelRequestOptions,
  protocol: RemoteModelProtocol<T>,
): Promise<T> {
  const { mode, signal } = options;
  const baseConfig = options.customConfig;
  const slot = options.task === "utility" || options.task === "review" ? baseConfig?.utility : undefined;
  const legacyConfig =
    baseConfig && slot
      ? {
          ...baseConfig,
          model: slot.model?.trim() || baseConfig.model,
          temperature:
            Number.isFinite(slot.temperature) && slot.temperature! >= 0 && slot.temperature! <= 2
              ? slot.temperature!
              : baseConfig.temperature,
          maxTokens:
            Number.isInteger(slot.maxTokens) && slot.maxTokens! >= 1 && slot.maxTokens! <= 10_000_000
              ? slot.maxTokens!
              : baseConfig.maxTokens,
        }
      : baseConfig;
  const route = mode === "custom" && options.task ? options.routeOverride ?? routeForTask(options.task) : {};
  const customConfig = legacyConfig
    ? {
        ...legacyConfig,
        model: route.model || legacyConfig.model,
        temperature: route.temperature ?? legacyConfig.temperature,
        maxTokens: route.maxTokens ?? legacyConfig.maxTokens,
      }
    : legacyConfig;
  const sampling = options.sampling;
  if (
    (sampling?.temperature != null && (!Number.isFinite(sampling.temperature) || sampling.temperature < 0 || sampling.temperature > 2)) ||
    (sampling?.topP != null && (!Number.isFinite(sampling.topP) || sampling.topP < 0 || sampling.topP > 1)) ||
    [sampling?.frequencyPenalty, sampling?.presencePenalty].some((value) => value != null && (!Number.isFinite(value) || value < -2 || value > 2)) ||
    (sampling?.stopSequences !== undefined &&
      (!Array.isArray(sampling.stopSequences) ||
        sampling.stopSequences.length > 4 ||
        sampling.stopSequences.some((value) => typeof value !== "string" || !value || value.length > 100)))
  ) {
    throw new Error("模型采样参数超出范围");
  }
  const temperature = mode === "custom" ? route.temperature ?? sampling?.temperature ?? undefined : sampling?.temperature ?? undefined;
  const topP = sampling?.topP ?? undefined;

  const serverBase = mode === "server" ? requireApplicationApiBase() : "";
  const generation = getSessionGeneration();
  const serverAdmission: AiAdmissionMode | null =
    mode === "server" ? await requireServerAiAdmission(signal, { allowCommerce: !options.trial, allowGuestTrial: true }) : null;
  const guestAllowed = Boolean(serverAdmission?.unlimited || (serverAdmission?.guestTrial?.enabled && !serverAdmission.guestTrial.requireTurnstile));
  const hasTokenSource = Boolean(options.accessToken || options.acquireAccessToken || getSession());
  const token =
    mode === "server" && !options.trial && hasTokenSource
      ? options.accessToken || (await (options.acquireAccessToken || currentChatAccessToken)(signal))
      : undefined;
  if (mode === "server" && !isSessionCurrent(generation)) throw new Error("会话已变更，请重新操作");
  if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  const effectiveTrial = options.trial ?? (mode === "server" && !token && guestAllowed ? { device: trialDeviceId() } : undefined);
  if (mode === "server" && !token && !effectiveTrial) throw new Error("请先登录后使用云端模型");
  if (mode === "custom" && !customConfig) throw new Error("请先配置个人自定义模型");
  if (mode === "custom" && !customConfig!.endpoint.trim()) {
    throw new Error("请先在设置中填写自定义模型的服务地址");
  }
  const cleanEndpoint = customConfig?.endpoint.replace(/\/+$/, "") || "";
  const providerProfiles =
    mode === "custom" && customConfig && options.providerId !== null ? loadCustomApiProfiles().state : null;
  const connection = providerProfiles && customProviderConnectionKey(customConfig!);
  const matchesConnection = (profile: CustomApiProfile) => customProviderConnectionKey(profile.config) === connection;
  const savedProvider = options.providerId
    ? providerProfiles?.profiles.find((profile) => profile.id === options.providerId)
    : providerProfiles?.profiles.find(
        (profile) => profile.id === providerProfiles.selection?.providerId && matchesConnection(profile),
      ) ?? providerProfiles?.profiles.find(matchesConnection);
  const resolvedProviderId = savedProvider
    ? matchesConnection(savedProvider)
      ? savedProvider.id
      : undefined
    : providerProfiles
      ? options.providerId ?? undefined
      : undefined;
  const upstreamMeta =
    resolvedProviderId && customConfig?.model ? getModelUpstreamMetadata(resolvedProviderId, customConfig.model) : undefined;

  const extra = mode === "custom" ? customRequestOptions(customConfig!) : { headers: {}, body: {} };
  const native = mode === "custom" ? nativeProvider(customConfig) : null;
  const reasoning = mode === "custom" && !native && isOpenAIReasoningModel(customConfig!.model);
  const customReasoningSupport =
    mode === "custom" && !native
      ? resolveModelReasoningSupport(customConfig!.model, customConfig!.providerPreset, upstreamMeta, cleanEndpoint)
      : null;
  const effort = route.thinkingLevel ?? sampling?.thinkingLevel;
  if (effort !== undefined && !["off", "default", "low", "medium", "high", "xhigh", "max"].includes(effort)) {
    throw new Error("思考档无效");
  }
  const clampedChatEffort =
    customReasoningSupport && effort ? clampThinkingLevelToSupport(effort, customReasoningSupport) : "default";
  const chatReasoningPatch: Record<string, unknown> = (() => {
    if (!customReasoningSupport?.supported || clampedChatEffort === "default") return {};
    if (clampedChatEffort === "off") {
      if (!customReasoningSupport.supportsOff) return {};
      if (customReasoningSupport.offWireFormat === "enable-thinking-false") return { enable_thinking: false };
      if (customReasoningSupport.offWireFormat === "thinking-disabled") return { thinking: { type: "disabled" } };
      return { reasoning_effort: "none" };
    }
    return { reasoning_effort: clampedChatEffort };
  })();
  const nativeRequest = native
    ? protocol.nativeRequest(
        customConfig!,
        extra,
        {
          ...sampling,
          temperature: temperature ?? null,
          topP: topP ?? null,
          thinkingLevel: effort,
        },
        upstreamMeta,
      )
    : null;
  const timer = mode === "custom" ? customRequestTimer(customConfig!, signal) : null;
  let serverRequestAttempted = false;
  let serverRejected = false;
  let serverTerminal = false;
  const abortIfNeeded = () => {
    if (timer?.error() && !signal?.aborted) throw new Error(timer.error());
    if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  };
  try {
    const requestUrl =
      nativeRequest?.url ?? (mode === "server" ? `${serverBase}/ai/chat/stream` : `${cleanEndpoint}/chat/completions`);

  const serverReasoningEffort =
    mode === "server" ? resolveServerReasoningEffort(options.serverModel || "", effort) : undefined;
  const body = JSON.stringify(
      nativeRequest?.body ??
        (mode === "server"
          ? {
              ...protocol.serverBody,
              ...(effectiveTrial
                ? {
                    trial: {
                      device: effectiveTrial.device,
                      ...(effectiveTrial.token ? { token: effectiveTrial.token } : {}),
                    },
                    ...(serverAdmission?.unlimited && options.serverModel ? { model: options.serverModel } : {}),
                  }
                : options.serverModel
                  ? { model: options.serverModel }
                  : {}),
              ...(temperature !== undefined ? { temperature } : {}),
              ...(topP !== undefined ? { top_p: topP } : {}),
              ...(serverReasoningEffort ? { reasoning_effort: serverReasoningEffort } : {}),
            }
          : {
              ...protocol.customBody(customBodyForReasoning(extra.body, customConfig!.model), customConfig!),
              model: customConfig!.model || "deepseek-chat",
              ...(!reasoning ? { temperature: temperature ?? customConfig!.temperature ?? 0.7 } : {}),
              ...(!reasoning && topP !== undefined ? { top_p: topP } : {}),
              ...chatReasoningPatch,
              ...(supportsOpenAIStreamUsageOption(cleanEndpoint) && extra.body.stream_options === undefined
                ? { stream_options: { include_usage: true } }
                : {}),
              ...(supportsStopSequences(customConfig!.model) && sampling?.stopSequences?.length
                ? { stop: sampling.stopSequences }
                : {}),
              ...(sampling?.frequencyPenalty != null ? { frequency_penalty: sampling.frequencyPenalty } : {}),
              ...(sampling?.presencePenalty != null ? { presence_penalty: sampling.presencePenalty } : {}),
              ...(sampling?.jsonOutput ? { response_format: { type: "json_object" } } : {}),
              ...(customConfig!.maxTokens > 0
                ? reasoning
                  ? { max_completion_tokens: customConfig!.maxTokens }
                  : { max_tokens: customConfig!.maxTokens }
                : {}),
              stream: true,
            }),
    );
    const request: RequestInit = {
      method: "POST",
      signal: timer?.signal ?? signal,
      headers: nativeRequest?.headers ?? {
        ...extra.headers,
        "Content-Type": "application/json",
        ...(mode === "server"
          ? token
            ? { Authorization: `Bearer ${token}` }
            : {}
          : customConfig?.apiKey
            ? { Authorization: `Bearer ${customConfig.apiKey.trim()}` }
            : {}),
      },
      body,
    };
    abortIfNeeded();
    let res: Response;
    if (mode === "custom") {
      res = await customModelFetch(requestUrl, request, options.beforeDispatch);
      if (
        resolvedProviderId &&
        res?.headers &&
        (!savedProvider || isCurrentCustomProviderConnection(resolvedProviderId, customConfig!))
      ) {
        recordProviderRateLimitHeaders(resolvedProviderId, res.headers);
      }
    } else {
      options.beforeDispatch?.();
      serverRequestAttempted = true;
      res = await sendApiRequest(requestUrl, request);
    }

    if (!res.ok) {
      if (mode === "server" && res.status < 500) serverRejected = true;
      let errMsg =
        res.status === 401 || res.status === 403
          ? "密钥无效或无权限访问，请核对所填密钥"
          : res.status === 429
            ? "请求过于频繁或额度不足，请稍后重试"
            : res.status === 404
              ? "未找到对应模型或服务地址，请检查设置"
              : res.status >= 500
                ? "模型服务暂时不可用，请稍后重试"
                : "模型服务返回异常，请稍后重试";
      let errCode = "";
      try {
        const parsedErr = extractServerErrorFields(await res.json());
        errCode = parsedErr.code;
        if (parsedErr.message) errMsg = parsedErr.message;
      } catch {}
      const preDispatch = mode === "server" ? classifyPreDispatchServerError(errCode, res.status, errMsg) : null;
      if (preDispatch) { serverRejected = true; throw preDispatch; }
      throw new Error(errMsg);
    }

    timer?.beginStream();
    return await protocol.read(res, native, {
      abortIfNeeded,
      touch: () => timer?.touch(),
      markTerminal: () => {
        serverTerminal = true;
      },
    });
  } catch (error) {
    if (mode === "server" && serverRequestAttempted && !serverRejected && !serverTerminal && !signal?.aborted) {
      throw new AiOutcomeUncertainError();
    }
    if (timer?.error() && !signal?.aborted) throw new Error(timer.error());
    if (mode === "custom" && error instanceof Error && error.name !== "AbortError") {
      const safe = redactCustomSecrets(error.message, customConfig!).slice(0, 500);
      if (safe !== error.message) throw new Error(safe);
    }
    throw error;
  } finally {
    timer?.cleanup();
  }
}

/** 统一流式请求派发器。 */
export async function streamChatCompletion(
  options: Omit<RemoteModelRequestOptions, "mode"> & {
    mode: AiMode;
    messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
    localHelp?: string;
    onChunk: (delta: string, reasoningDelta?: string) => void;
    onUsage?: (usage: StreamUsageTelemetry) => void;
  },
): Promise<string> {
  const { mode, messages, onChunk, onUsage, signal, localHelp } = options;
  if (mode === "platform" && localHelp) {
    if (signal?.aborted) return "";
    onChunk(localHelp);
    return localHelp;
  }
  if (mode !== "server" && mode !== "custom") return streamPlatformBuiltinModel(messages, onChunk, signal);
  return streamRemoteModel(
    { ...options, mode },
    {
      serverBody: { messages },
      customBody: (body) => ({ ...body, messages }),
      nativeRequest: (config, extra, sampling, upstreamMeta) =>
        buildNativeRequest(config, messages, extra, sampling, true, upstreamMeta),
      read: (response, provider, controls) =>
        provider
          ? readNativeStream(response, provider, onChunk, controls.abortIfNeeded, controls.touch, onUsage)
          : readChatCompletionText(response, mode, onChunk, controls, onUsage),
    },
  );
}

async function readChatCompletionText(
  response: Response,
  mode: "custom" | "server",
  onChunk: (text: string, reasoning: string) => void,
  controls: ModelStreamControls,
  onUsage?: (usage: StreamUsageTelemetry) => void,
): Promise<string> {
  let accumulated = "";
  let completed = false;
  let finishReason = "";
  let providerError = false;
  await readModelStreamLines(response, controls, (line) => {
    const trimmed = line.trim();
    if (trimmed === "event: error") {
      providerError = true;
      return;
    }
    if (!trimmed.startsWith("data:")) return;
    if (trimmed === "data: [DONE]") {
      completed = true;
      controls.markTerminal();
      return;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(trimmed.slice(5).trim());
    } catch {
      if (providerError) throw new Error("模型服务未能完成请求，请稍后重试");
      return; // Ignore non-JSON SSE control data.
    }
    const parsedRec = asRecord(parsed);
    const parsedErr = asRecord(parsedRec?.error);
    if (providerError || parsedRec?.error) {
      const detail = typeof parsedErr?.message === "string" ? parsedErr.message : "模型服务未能完成请求，请稍后重试";
      throw new Error(mode === "server" ? detail.slice(0, 500) : detail);
    }
    const u = asRecord(parsedRec?.usage);
    if (u) {
      const promptTokens =
        typeof u.prompt_tokens === "number" ? u.prompt_tokens : typeof u.input_tokens === "number" ? u.input_tokens : undefined;
      const completionTokens =
        typeof u.completion_tokens === "number"
          ? u.completion_tokens
          : typeof u.output_tokens === "number"
            ? u.output_tokens
            : undefined;
      const completionDetails = asRecord(u.completion_tokens_details);
      const reasoningTokens =
        typeof completionDetails?.reasoning_tokens === "number"
          ? completionDetails.reasoning_tokens
          : typeof u.reasoning_tokens === "number"
            ? u.reasoning_tokens
            : undefined;
      const totalTokens = typeof u.total_tokens === "number" ? u.total_tokens : undefined;
      if (promptTokens !== undefined || completionTokens !== undefined || totalTokens !== undefined) {
        onUsage?.({ promptTokens, completionTokens, reasoningTokens, totalTokens });
      }
    }
    const choices = Array.isArray(parsedRec?.choices) ? parsedRec.choices : undefined;
    const choice = asRecord(choices?.[0]);
    const delta = asRecord(choice?.delta);
    const content = typeof delta?.content === "string" ? delta.content : "";
    const reasoning =
      typeof delta?.reasoning_content === "string"
        ? delta.reasoning_content
        : typeof delta?.reasoning === "string"
          ? delta.reasoning
          : "";
    if (typeof choice?.finish_reason === "string" && choice.finish_reason) {
      // Do not let a later success marker hide an earlier incomplete result.
      if (!finishReason || finishReason === "stop") finishReason = choice.finish_reason;
    }
    if (content || reasoning) {
      controls.abortIfNeeded();
      accumulated += content;
      onChunk(content, reasoning);
    }
  });
  if (providerError || (!completed && (mode === "server" || !finishReason))) throw new Error("模型连接中断，请重试");
  if (finishReason === "length") throw new Error("模型达到输出上限，回答未完成");
  if (finishReason && finishReason !== "stop") throw new Error("模型未正常结束，回答未完成，请检查服务配置或重试");
  if (!accumulated.trim()) throw new Error("模型没有返回正文，请检查服务配置后重试");
  return accumulated;
}

/**
 * 平台内置命理规则引擎：完全在本机按技法口径组装断语文本。
 *
 * 这里没有大模型，也不存在后端免登录流式通道——文本一次生成、一次交付，
 * 不模拟打字机节奏，不发起网络请求。需要大模型质量时请切换「自定义 API」。
 */
async function streamPlatformBuiltinModel(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  onChunk: (delta: string, reasoningDelta?: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const lastUserMsg = messages.findLast((m) => m.role === "user")?.content || "";
  const systemMsg = messages.find((m) => m.role === "system")?.content || "";

  const text = generateMetaphysicalReading(lastUserMsg, systemMsg);
  if (signal?.aborted) return "";
  onChunk(text);
  return text;
}

/** The local mode cannot derive an interpretation from a keyword alone. */
function generateMetaphysicalReading(userQuestion: string, _systemPrompt: string): string {
  const question = userQuestion.trim();
  return [
    "**本机资料提示**",
    question ? `你的问题：${question}` : "",
    "本机模式不根据关键词生成具体盘面断语。请在发送预览中查看已选用的命盘、技法结果和未取得的数据。",
    "如需结合这些资料进行文字分析，可配置自定义模型后重新提问。",
  ]
    .filter(Boolean)
    .join("\n\n");
}
