import { DEFAULT_STREAM_MAX_MS, DEFAULT_STREAM_STALL_MS } from "../ai/streamLimits";
import { getLocalServiceOrigin } from "../api";
import { requestCustomModel } from "../ai/localModelTransport";
import { apiOrigin, sendApiRequest } from "../platform/apiTransport";
import { clampThinkingLevelToSupport, type ModelReasoningSupport } from "../ai/providerTelemetry";
import type { CustomApiConfig, ThinkingLevel } from "./types";

const STREAM_USAGE_OPTION_HOSTS = new Set([
  "api.openai.com",
  "openrouter.ai",
  "api.deepseek.com",
  "api.siliconflow.cn",
  "api.cline.bot",
  "opencode.ai",
  "api.commandcode.ai",
  "api.kilo.ai",
  "zenmux.ai",
  "api.moonshot.cn",
  "api.moonshot.ai",
  "dashscope.aliyuncs.com",
  "coding.dashscope.aliyuncs.com",
  "api.groq.com",
  "api.x.ai",
]);

export function supportsOpenAIStreamUsageOption(endpoint: string): boolean {
  try {
    return STREAM_USAGE_OPTION_HOSTS.has(new URL(endpoint).hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function customModelFetch(url: string, init: RequestInit, beforeDispatch?: () => void): Promise<Response> {
  return requestCustomModel(url, init, {
    pageOrigin: typeof window === "undefined" ? "" : window.location.origin,
    localServiceOrigin: getLocalServiceOrigin() ?? (apiOrigin() || null),
    fetcher: sendApiRequest,
    beforeDispatch,
  });
}

/** Chat Completions 的 OpenAI 推理代际；不把 DeepSeek R1 等名称误认为 OpenAI。 */
export function isOpenAIReasoningModel(model: string): boolean {
  const base = model.trim().toLowerCase().split("/").pop() || "";
  const gpt = /^gpt-?(\d+)/.exec(base);
  if (gpt) {
    const digits = gpt[1];
    const major = digits.length === 1 ? Number(digits) : digits.length === 2 ? Number(digits[0] === "1" ? digits : digits[0]) : 0;
    return major >= 5;
  }
  return /^o[1-9]\d*(?:\b|[-_.:])/.test(base);
}

/** Only use higher levels for model IDs whose documented support is known. */
export function effectiveReasoningEffort(
  model: string,
  requested: ThinkingLevel,
  support?: ModelReasoningSupport,
): ThinkingLevel {
  if (support) return clampThinkingLevelToSupport(requested, support);
  if (requested === "off") return "off";
  if (requested !== "xhigh" && requested !== "max") return requested;
  const base = (model.trim().toLowerCase().split("/").pop() || "").replace(/-\d{4}-\d{2}-\d{2}$/, "");
  const maxModels = new Set(["gpt-5.6", "gpt-5.6-sol", "gpt-6-astra", "gpt-6-sol", "gpt-6-luna", "gpt-6.1-sol", "gpt-6.1-terra", "gpt-6.2-sol"]);
  const xhighModels = new Set(["gpt-5.2", "gpt-5.4", "gpt-5.4-mini", "gpt-5.4-nano", "gpt-5.5"]);
  if (maxModels.has(base) || /^gpt-6/.test(base)) return requested;
  if (xhighModels.has(base)) return "xhigh";
  return "high";
}

export function describeReasoningEffort(
  model: string,
  requested: ThinkingLevel,
  support?: ModelReasoningSupport,
): string {
  if (requested === "default") return "跟随模型默认设置";
  if (requested === "off") {
    return support && !support.supportsOff ? "关闭（按默认发送）" : "关闭";
  }
  const labels: Record<Exclude<ThinkingLevel, "default" | "off">, string> = {
    low: "低",
    medium: "中",
    high: "高",
    xhigh: "极高",
    max: "最高",
  };
  const effective = effectiveReasoningEffort(model, requested, support);
  if (effective === "default") return `${labels[requested]}（按默认发送）`;
  if (effective === "off") return "关闭";
  return effective === requested ? labels[effective] : `${labels[requested]}（按${labels[effective]}发送）`;
}

/** 文档明确不支持 stop 的模型；名称含日期或网关前缀时沿用该规则。 */
export function supportsStopSequences(model: string): boolean {
  const base = model.trim().toLowerCase().split("/").pop() || "";
  return !/^o3(?:$|[-_.:])/.test(base) && !/^o4-mini(?:$|[-_.:])/.test(base);
}

export function customBodyForReasoning(body: Record<string, unknown>, model: string): Record<string, unknown> {
  if (!isOpenAIReasoningModel(model)) return { ...body };
  // 这些代际在推理模式下不接受采样字段；额外请求体也不能重新带入。
  const next = { ...body };
  delete next.temperature;
  delete next.top_p;
  delete next.max_tokens;
  delete next.max_completion_tokens;
  if (!supportsStopSequences(model)) delete next.stop;
  return next;
}

export function customRequestOptions(config: CustomApiConfig): { headers: Record<string, string>; body: Record<string, unknown> } {
  function parse(value: unknown, label: string): Record<string, unknown> {
    if (value === undefined || value === "") return {};
    if (typeof value !== "string" || value.length > 20000) throw new Error(`${label}须为不超过 20000 字符的 JSON 对象`);
    let parsed: unknown;
    try {
      parsed = JSON.parse(value);
    } catch {
      throw new Error(`${label}不是有效的 JSON 对象`);
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(`${label}须为 JSON 对象`);
    if (Object.keys(parsed).some((key) => ["__proto__", "prototype", "constructor"].includes(key))) {
      throw new Error(`${label}包含不允许的字段`);
    }
    return parsed as Record<string, unknown>;
  }
  const rawHeaders = parse(config.extraHeadersJson, "额外请求头");
  const headers: Record<string, string> = {};
  const seenHeaders = new Set<string>();
  for (const [name, value] of Object.entries(rawHeaders)) {
    const lower = name.toLowerCase();
    if (
      seenHeaders.has(lower) ||
      !/^[!#$%&'*+.^_`|~0-9a-z-]+$/i.test(name) ||
      typeof value !== "string" ||
      /[\r\n]/.test(value) ||
      ["authorization", "content-type", "cookie", "host", "origin", "referer", "connection", "content-length"].includes(lower) ||
      (config.providerPreset === "gemini" && lower === "x-goog-api-key") ||
      (config.providerPreset === "anthropic" && lower === "x-api-key") ||
      lower.startsWith("sec-") ||
      lower.startsWith("proxy-")
    ) {
      throw new Error("额外请求头包含无效或受保护的字段");
    }
    seenHeaders.add(lower);
    headers[name] = value;
  }
  for (const value of [config.requestTimeoutMs, config.streamStallMs, config.streamMaxMs]) {
    if (value !== undefined && (!Number.isInteger(value) || value < 1000 || value > 3600000)) {
      throw new Error("超时时间须在 1–3600 秒之间");
    }
  }
  return { headers, body: parse(config.extraBodyJson, "额外请求体") };
}

export function redactCustomSecrets(message: string, config: CustomApiConfig): string {
  const secrets = [config.apiKey.trim()];
  try {
    const headers: unknown = JSON.parse(config.extraHeadersJson || "{}");
    if (headers && typeof headers === "object" && !Array.isArray(headers)) {
      for (const value of Object.values(headers as Record<string, unknown>)) {
        if (typeof value === "string") secrets.push(value);
      }
    }
  } catch {
    /* Invalid JSON is reported separately. */
  }
  return secrets.filter(Boolean).reduce((text, secret) => text.split(secret).join("[已隐藏]"), message);
}

export function customRequestTimer(config: CustomApiConfig, parent?: AbortSignal) {
  const controller = new AbortController();
  let reason = "";
  let connection: ReturnType<typeof setTimeout> | undefined;
  let stall: ReturnType<typeof setTimeout> | undefined;
  let maximum: ReturnType<typeof setTimeout> | undefined;
  const abort = (message: string) => {
    if (!controller.signal.aborted) {
      reason = message;
      controller.abort();
    }
  };
  const abortFromParent = () => controller.abort();
  if (parent?.aborted) abortFromParent();
  else parent?.addEventListener("abort", abortFromParent, { once: true });
  connection = setTimeout(() => abort("连接超时，请检查服务地址或调整超时设置"), config.requestTimeoutMs ?? 120000);
  maximum = setTimeout(() => abort("回复生成时间过长，请重试或调整设置"), config.streamMaxMs ?? DEFAULT_STREAM_MAX_MS);
  const touch = () => {
    if (stall) clearTimeout(stall);
    stall = setTimeout(() => abort("模型长时间没有新内容，请重试或调大等待时间"), config.streamStallMs ?? DEFAULT_STREAM_STALL_MS);
  };
  return {
    signal: controller.signal,
    beginStream: () => {
      if (connection) clearTimeout(connection);
      touch();
    },
    touch,
    error: () => reason,
    cleanup: () => {
      if (connection) clearTimeout(connection);
      if (stall) clearTimeout(stall);
      if (maximum) clearTimeout(maximum);
      parent?.removeEventListener("abort", abortFromParent);
    },
  };
}
