import {
  buildNativeRequest,
  nativeConnectionHasText,
  nativeProvider,
} from "../ai/nativeProviders";
import { fetchProviderQuota, type ProviderQuotaSnapshot } from "../ai/providerTelemetry";
import { asRecord, type CustomApiConfig, type DetectedLocalAiProvider } from "./types";
import {
  customBodyForReasoning,
  customModelFetch,
  customRequestOptions,
  isOpenAIReasoningModel,
  redactCustomSecrets,
} from "./reasoningHelpers";
import { getDefaultCustomConfig } from "./profileStorage";
import { listUpstreamModels } from "./upstreamModels";

/** Fetch read-only quota / balance for the configured custom provider (through local dev transport when available). */
export async function fetchCustomProviderQuota(
  config: CustomApiConfig,
  options: {
    providerId?: string;
    signal?: AbortSignal;
    fetcher?: (url: string, init: RequestInit) => Promise<Response>;
  } = {},
): Promise<ProviderQuotaSnapshot> {
  return fetchProviderQuota(config, {
    providerId: options.providerId,
    signal: options.signal,
    fetcher: options.fetcher ?? customModelFetch,
  });
}

/**
 * Explicitly triggered by user click: probes localhost Ollama & LM Studio in parallel (2s timeout)
 * so local users can connect with 1 click without manually typing URLs or model IDs.
 */
export async function detectLocalAiProviders(
  options: {
    signal?: AbortSignal;
    fetcher?: (url: string, init: RequestInit) => Promise<Response>;
  } = {},
): Promise<DetectedLocalAiProvider[]> {
  const candidates: Array<{ name: string; endpoint: string; protocol: CustomApiConfig["providerPreset"] }> = [
    { name: "Ollama", endpoint: "http://127.0.0.1:11434/v1", protocol: "ollama" },
    { name: "LM Studio", endpoint: "http://127.0.0.1:1234/v1", protocol: "custom" },
  ];
  const results = await Promise.all(
    candidates.map(async (candidate): Promise<DetectedLocalAiProvider | null> => {
      try {
        const models = await listUpstreamModels(
          {
            ...getDefaultCustomConfig(),
            providerPreset: candidate.protocol,
            endpoint: candidate.endpoint,
            apiKey: "",
            model: "",
            requestTimeoutMs: 2000,
          },
          { signal: options.signal, fetcher: options.fetcher },
        );
        return { ...candidate, models };
      } catch {
        return null;
      }
    }),
  );
  return results.filter((item): item is DetectedLocalAiProvider => item !== null);
}

/**
 * 测试用户自定义 API 连接有效性
 */
export async function testCustomApiConnection(
  cfg: CustomApiConfig,
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  if (!cfg.endpoint.trim()) {
    return { ok: false, latencyMs: 0, message: "服务地址不能为空" };
  }
  const cleanEndpoint = cfg.endpoint.replace(/\/+$/, "");
  const startTime = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.requestTimeoutMs ?? 15000);

  try {
    const extra = customRequestOptions(cfg);
    const native = nativeProvider(cfg);
    const nativeRequest = native ? buildNativeRequest(cfg, [{ role: "user", content: "ping" }], extra, undefined, false) : null;
    const isClineHost = (() => {
      try {
        return new URL(cleanEndpoint).hostname.toLowerCase() === "api.cline.bot";
      } catch {
        return false;
      }
    })();
    const hasResponseFormatHeader = Object.keys(extra.headers).some((key) => key.toLowerCase() === "x-response-format");
    const res = await customModelFetch(nativeRequest?.url ?? `${cleanEndpoint}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: nativeRequest?.headers ?? {
        ...extra.headers,
        "Content-Type": "application/json",
        ...(isClineHost && !hasResponseFormatHeader ? { "X-Response-Format": "openai" } : {}),
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey.trim()}` } : {}),
      },
      body: JSON.stringify(
        nativeRequest?.body ?? {
          ...customBodyForReasoning(extra.body, cfg.model),
          model: cfg.model || "deepseek-chat",
          messages: [{ role: "user", content: "ping" }],
          ...(isOpenAIReasoningModel(cfg.model) ? { max_completion_tokens: 5 } : { max_tokens: 5 }),
          stream: false,
        },
      ),
    });
    const latency = Date.now() - startTime;

    if (!res.ok) {
      let errDetail =
        res.status === 401 || res.status === 403
          ? "密钥无效或无权限访问"
          : res.status === 429
            ? "请求过于频繁或额度不足"
            : res.status === 404
              ? "服务地址不存在，请检查路径"
              : res.status >= 500
                ? "模型服务暂时不可用"
                : "服务返回异常";
      try {
        const errJson: unknown = await res.json();
        const errRec = asRecord(errJson);
        const nestedErr = asRecord(errRec?.error);
        if (typeof nestedErr?.message === "string" && nestedErr.message) errDetail = nestedErr.message;
        else if (typeof errRec?.message === "string" && errRec.message) errDetail = errRec.message;
      } catch {}
      return { ok: false, latencyMs: latency, message: `连接失败: ${redactCustomSecrets(errDetail, cfg)}` };
    }

    if (native) {
      const response: unknown = await res.json().catch(() => null);
      if (!nativeConnectionHasText(native, response)) {
        return { ok: false, latencyMs: Date.now() - startTime, message: "模型服务没有返回完整的文本回复，请检查模型或配置" };
      }
    }

    return {
      ok: true,
      latencyMs: latency,
      message: `连接成功 (耗时 ${latency}ms)，模型 ${cfg.model || "默认"} 响应正常！`,
    };
  } catch (err: unknown) {
    const latency = Date.now() - startTime;
    const errRec = asRecord(err);
    const errName = err instanceof Error ? err.name : typeof errRec?.name === "string" ? errRec.name : "";
    if (errName === "AbortError") {
      return { ok: false, latencyMs: latency, message: "连接超时，请检查网络或地址" };
    }
    const rawMessage = err instanceof Error ? err.message : errRec?.message;
    return {
      ok: false,
      latencyMs: latency,
      message: `连接测试失败: ${redactCustomSecrets(
        String(rawMessage || "受浏览器安全限制无法直连或地址有误，建议改用桌面客户端或在本地服务中开启网页访问权限"),
        cfg,
      )}`,
    };
  } finally {
    clearTimeout(timer);
  }
}
