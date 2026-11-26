import {DEFAULT_STREAM_STALL_MS,DEFAULT_STREAM_MAX_MS} from './ai/streamLimits';
/**
 * aiModelService.ts
 * 星阙 AI 双模型机制服务层
 * 支持：
 * 1. 模式一：用户自定义 API 接入 (DeepSeek / OpenAI / 硅基流动 / 阿里通义 / Moonshot / Ollama / 自定义等)
 * 2. 模式二：平台内置命理规则引擎（本机离线生成断语文本，非大模型，不发起网络请求）
 */

import { requireApplicationApiBase, currentChatAccessToken, getLocalServiceOrigin, getSessionGeneration, isSessionCurrent } from "./api";
import { requireLegacyAiAdmission } from './ai/admissionMode';
import { routeForTask, type ModelRoute, type ModelRouteSlot } from './ai/modelRouting';
import { buildNativeRequest, nativeConnectionHasText, nativeProvider, readNativeStream } from './ai/nativeProviders';
import { requestCustomModel } from './ai/localModelTransport';
import { readModelStreamLines, type ModelStreamControls } from './ai/modelSse';
import { apiOrigin, sendApiRequest } from './platform/apiTransport';

function customModelFetch(url: string, init: RequestInit, beforeDispatch?: () => void): Promise<Response> {
  return requestCustomModel(url, init, {
    pageOrigin: typeof window === 'undefined' ? '' : window.location.origin,
    localServiceOrigin: getLocalServiceOrigin() ?? (apiOrigin() || null),
    fetcher: sendApiRequest,
    beforeDispatch,
  });
}

export type AiMode = "platform" | "custom" | "server";
export type ThinkingLevel = "default" | "low" | "medium" | "high" | "xhigh" | "max";
export interface ChatSampling {
  temperature: number | null;
  topP: number | null;
  stopSequences?: string[];
  frequencyPenalty?: number | null;
  presencePenalty?: number | null;
  jsonOutput?: boolean;
  thinkingLevel?: ThinkingLevel;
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
export function effectiveReasoningEffort(model: string, requested: ThinkingLevel): ThinkingLevel {
  if (requested !== "xhigh" && requested !== "max") return requested;
  const base = (model.trim().toLowerCase().split("/").pop() || "").replace(/-\d{4}-\d{2}-\d{2}$/, "");
  const maxModels = new Set(["gpt-5.6", "gpt-5.6-sol", "gpt-6-astra", "gpt-6-sol", "gpt-6-luna", "gpt-6.1-sol", "gpt-6.1-terra"]);
  const xhighModels = new Set(["gpt-5.2", "gpt-5.4", "gpt-5.4-mini", "gpt-5.4-nano", "gpt-5.5"]);
  if (maxModels.has(base)) return requested;
  if (xhighModels.has(base)) return "xhigh";
  return "high";
}

export function describeReasoningEffort(model: string, requested: ThinkingLevel): string {
  if (requested === "default") return "接口或额外请求体默认";
  const labels: Record<Exclude<ThinkingLevel, "default">, string> = { low: "低", medium: "中", high: "高", xhigh: "极高", max: "最大" };
  const effective = effectiveReasoningEffort(model, requested) as Exclude<ThinkingLevel, "default">;
  return effective === requested ? labels[effective] : `${labels[requested]}（按${labels[effective]}发送）`;
}

/** 文档明确不支持 stop 的模型；名称含日期或网关前缀时沿用该规则。 */
export function supportsStopSequences(model: string): boolean {
  const base = model.trim().toLowerCase().split("/").pop() || "";
  return !/^o3(?:$|[-_.:])/.test(base) && !/^o4-mini(?:$|[-_.:])/.test(base);
}

function customBodyForReasoning(body: Record<string, unknown>, model: string): Record<string, unknown> {
  if (!isOpenAIReasoningModel(model)) return { ...body };
  // 这些代际在推理模式下不接受采样字段；额外请求体也不能重新带入。
  const next = { ...body };
  delete next.temperature; delete next.top_p; delete next.max_tokens; delete next.max_completion_tokens;
  if (!supportsStopSequences(model)) delete next.stop;
  return next;
}

export interface CustomApiConfig {
  providerPreset:
    | "deepseek"
    | "siliconflow"
    | "openai"
    | "anthropic"
    | "gemini"
    | "qwen"
    | "moonshot"
    | "ollama"
    | "custom";
  endpoint: string;
  apiKey: string;
  model: string;
  temperature: number;
  maxTokens: number;
  extraHeadersJson?: string;
  extraBodyJson?: string;
  requestTimeoutMs?: number;
  streamStallMs?: number;
  streamMaxMs?: number;
  /** v3.12 utility slot: explicit short calls only; empty model follows main. */
  utility?: { model?: string; temperature?: number; maxTokens?: number };
}

export interface PresetDef {
  label: string;
  endpoint: string;
  defaultModel: string;
  suggestedModels: string[];
  docUrl?: string;
}

export const API_PRESETS: Record<CustomApiConfig["providerPreset"], PresetDef> = {
  deepseek: {
    label: "DeepSeek 官方 API",
    endpoint: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    suggestedModels: ["deepseek-chat", "deepseek-reasoner"],
  },
  siliconflow: {
    label: "硅基流动 (SiliconFlow)",
    endpoint: "https://api.siliconflow.cn/v1",
    defaultModel: "deepseek-ai/DeepSeek-V3",
    suggestedModels: [
      "deepseek-ai/DeepSeek-V3",
      "deepseek-ai/DeepSeek-R1",
      "Qwen/Qwen2.5-72B-Instruct",
      "internlm/internlm2_5-20b-chat",
    ],
  },
  openai: {
    label: "OpenAI 官方 / 兼容中转",
    endpoint: "https://api.openai.com/v1",
    defaultModel: "gpt-4o",
    suggestedModels: ["gpt-4o", "gpt-4o-mini", "o1", "o3-mini"],
  },
  anthropic: {
    label: "Anthropic 原生接口",
    endpoint: "https://api.anthropic.com",
    defaultModel: "claude-opus-5-5",
    suggestedModels: ["claude-opus-5-5"],
  },
  gemini: {
    label: "Gemini 原生接口",
    endpoint: "https://generativelanguage.googleapis.com/v1beta",
    defaultModel: "gemini-3.8-flash",
    suggestedModels: ["gemini-3.8-flash"],
  },
  qwen: {
    label: "阿里通义千问 (百炼平台)",
    endpoint: "https://dashscope.aliyuncs.com/compatible-mode/v1",
    defaultModel: "qwen-plus",
    suggestedModels: ["qwen-plus", "qwen-max", "qwen-turbo"],
  },
  moonshot: {
    label: "月之暗面 (Moonshot / Kimi)",
    endpoint: "https://api.moonshot.cn/v1",
    defaultModel: "moonshot-v1-8k",
    suggestedModels: ["moonshot-v1-8k", "moonshot-v1-32k"],
  },
  ollama: {
    label: "Ollama 本地私有模型",
    endpoint: "http://localhost:11434/v1",
    defaultModel: "deepseek-r1:latest",
    suggestedModels: ["deepseek-r1:latest", "qwen2.5:latest", "llama3.3:latest"],
  },
  custom: {
    label: "自定义 OpenAI 兼容接口",
    endpoint: "",
    defaultModel: "",
    suggestedModels: [],
  },
};

const MODE_STORAGE_KEY = "horosa.ai.mode";
const CUSTOM_CFG_STORAGE_KEY = "horosa.ai.custom_config";
export const CUSTOM_PROFILES_STORAGE_KEY = "horosa.ai.custom_profiles.v1";
export const SESSIONS_STORAGE_KEY = "horosa.ai.sessions.v2";

export interface CustomApiProfile { id: string; name: string; config: CustomApiConfig }
export interface CustomApiProfiles { version: 1; activeId: string; profiles: CustomApiProfile[] }
export interface CustomApiProfilesRead { valid: boolean; state: CustomApiProfiles; snapshot: string; legacyRetained: boolean }

export function getDefaultCustomConfig(): CustomApiConfig {
  return {
    providerPreset: "deepseek",
    endpoint: "https://api.deepseek.com/v1",
    apiKey: "",
    model: "deepseek-chat",
    temperature: 0.7,
    maxTokens: 4096,
  };
}

export function getStoredAiMode(fallback: AiMode = "platform"): AiMode {
  try {
    const val = localStorage.getItem(MODE_STORAGE_KEY);
    if (val === "custom" || val === "platform" || val === "server") return val;
  } catch {}
  return fallback;
}

export function setStoredAiMode(mode: AiMode): boolean {
  try {
    localStorage.setItem(MODE_STORAGE_KEY, mode);
    return true;
  } catch { return false; }
}

function normalizeCustomConfig(value: unknown): CustomApiConfig {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("接口配置格式无效");
  const config = { ...getDefaultCustomConfig(), ...value } as CustomApiConfig;
  if (!Object.prototype.hasOwnProperty.call(API_PRESETS, config.providerPreset) || typeof config.endpoint !== "string" ||
      typeof config.apiKey !== "string" || typeof config.model !== "string" ||
      !Number.isFinite(config.temperature) || config.temperature < 0 || config.temperature > 2 ||
      !Number.isInteger(config.maxTokens) || config.maxTokens < 1 || config.maxTokens > 200000) throw new Error("接口配置格式无效");
  customRequestOptions(config);
  return config;
}

function customRequestOptions(config: CustomApiConfig): { headers: Record<string, string>; body: Record<string, unknown> } {
  function parse(value: unknown, label: string): Record<string, unknown> {
    if (value === undefined || value === "") return {};
    if (typeof value !== "string" || value.length > 20000) throw new Error(`${label}须为不超过 20000 字符的 JSON 对象`);
    let parsed: unknown;
    try { parsed = JSON.parse(value); } catch { throw new Error(`${label}不是有效的 JSON 对象`); }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error(`${label}须为 JSON 对象`);
    if (Object.keys(parsed).some(key => ["__proto__", "prototype", "constructor"].includes(key))) throw new Error(`${label}包含不允许的字段`);
    return parsed as Record<string, unknown>;
  }
  const rawHeaders = parse(config.extraHeadersJson, "额外请求头");
  const headers: Record<string, string> = {};
  const seenHeaders = new Set<string>();
  for (const [name, value] of Object.entries(rawHeaders)) {
    const lower = name.toLowerCase();
    if (seenHeaders.has(lower) || !/^[!#$%&'*+.^_`|~0-9a-z-]+$/i.test(name) || typeof value !== "string" || /[\r\n]/.test(value) ||
        ["authorization", "content-type", "cookie", "host", "origin", "referer", "connection", "content-length"].includes(lower) ||
        (config.providerPreset === 'gemini' && lower === 'x-goog-api-key') ||
        (config.providerPreset === 'anthropic' && ['x-api-key', 'anthropic-version', 'anthropic-dangerous-direct-browser-access'].includes(lower)) ||
        lower.startsWith("sec-") || lower.startsWith("proxy-")) {
      throw new Error("额外请求头包含无效或受保护的字段");
    }
    seenHeaders.add(lower);
    headers[name] = value;
  }
  for (const value of [config.requestTimeoutMs, config.streamStallMs, config.streamMaxMs]) {
    if (value !== undefined && (!Number.isInteger(value) || value < 1000 || value > 3600000)) throw new Error("超时须为 1000–3600000 毫秒");
  }
  return { headers, body: parse(config.extraBodyJson, "额外请求体") };
}

/** Query only the configured provider; never persist its response or expose its error body. */
export async function listUpstreamModels(config: CustomApiConfig, options: {
  signal?: AbortSignal;
  fetcher?: (url: string, init: RequestInit) => Promise<Response>;
} = {}): Promise<string[]> {
  let endpoint: URL;
  try { endpoint = new URL(config.endpoint.trim()); }
  catch { throw new Error('请填写有效的接口地址'); }
  if (!['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.search || endpoint.hash)
    throw new Error('接口地址不能包含账号、查询参数或片段');
  let basePath = endpoint.pathname.replace(/\/+$/, '');
  if (config.providerPreset === 'anthropic' && !basePath.endsWith('/v1')) basePath += '/v1';
  endpoint.pathname = `${basePath}/models`;
  const extra = customRequestOptions(config);
  const headers: Record<string, string> = { ...extra.headers, Accept: 'application/json' };
  const key = config.apiKey.trim();
  if (config.providerPreset === 'gemini') {
    if (key) headers['x-goog-api-key'] = key;
  } else {
    if (key) headers.Authorization = `Bearer ${key}`;
    if (config.providerPreset === 'anthropic') {
      headers['anthropic-version'] = '2026-10-21';
      headers['anthropic-dangerous-direct-browser-access'] = 'true';
    }
  }
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options.signal?.aborted) abort(); else options.signal?.addEventListener('abort', abort, { once: true });
  const timer = setTimeout(abort, config.requestTimeoutMs ?? 20000);
  const names = new Set<string>();
  const seenCursors = new Set<string>();
  const fetcher = options.fetcher ?? customModelFetch;
  try {
    for (let page = 0; page < 20; page++) {
      if (controller.signal.aborted) throw new DOMException('请求已取消', 'AbortError');
      let response: Response;
      try {
        response = await fetcher(endpoint.toString(), { method: 'GET', headers, signal: controller.signal,
          credentials: 'omit', cache: 'no-store', redirect: 'error' });
      } catch {
        if (controller.signal.aborted) throw new DOMException('请求已取消或超时', 'AbortError');
        throw new Error('无法连接上游模型列表，请检查地址、网络或跨域设置');
      }
      if (!response.ok) throw new Error(`获取模型列表失败（HTTP ${response.status}）`);
      let payload: any;
      try { payload = await response.json(); } catch { throw new Error('上游模型列表不是有效的 JSON'); }
      const items = config.providerPreset === 'gemini' ? payload?.models : payload?.data;
      if (!Array.isArray(items)) throw new Error('上游没有返回有效的模型列表');
      for (const item of items) {
        if (config.providerPreset === 'gemini' && Array.isArray(item?.supportedGenerationMethods) &&
            !item.supportedGenerationMethods.includes('generateContent')) continue;
        let name = config.providerPreset === 'gemini' ? item?.name : item?.id;
        if (typeof name !== 'string') continue;
        name = name.trim();
        if (config.providerPreset === 'gemini') name = name.replace(/^models\//, '');
        if (name && name.length <= 160 && !/[\s\x00-\x1f\x7f]|:\/\//.test(name)) names.add(name);
        if (names.size > 10000) throw new Error('上游模型列表过大，请缩小接口范围');
      }
      const cursor = config.providerPreset === 'gemini' ? payload?.nextPageToken
        : config.providerPreset === 'anthropic' && payload?.has_more === true ? payload?.last_id : undefined;
      if (cursor === undefined || cursor === null || cursor === '') return [...names];
      if (typeof cursor !== 'string' || cursor.length > 512 || seenCursors.has(cursor))
        throw new Error('上游模型列表分页无效');
      seenCursors.add(cursor);
      endpoint.searchParams.set(config.providerPreset === 'gemini' ? 'pageToken' : 'after_id', cursor);
    }
    throw new Error('上游模型列表页数过多，请重试');
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', abort);
  }
}

function redactCustomSecrets(message: string, config: CustomApiConfig): string {
  const secrets = [config.apiKey.trim()];
  try {
    const headers = JSON.parse(config.extraHeadersJson || '{}');
    if (headers && typeof headers === 'object' && !Array.isArray(headers))
      for (const value of Object.values(headers)) if (typeof value === 'string') secrets.push(value);
  } catch { /* Invalid JSON is reported separately. */ }
  return secrets.filter(Boolean).reduce((text, secret) => text.split(secret).join('[已隐藏]'), message);
}

function customRequestTimer(config: CustomApiConfig, parent?: AbortSignal) {
  const controller = new AbortController();
  let reason = "";
  let connection: ReturnType<typeof setTimeout> | undefined;
  let stall: ReturnType<typeof setTimeout> | undefined;
  let maximum: ReturnType<typeof setTimeout> | undefined;
  const abort = (message: string) => { if (!controller.signal.aborted) { reason = message; controller.abort(); } };
  const abortFromParent = () => controller.abort();
  if (parent?.aborted) abortFromParent(); else parent?.addEventListener("abort", abortFromParent, { once: true });
  connection = setTimeout(() => abort("连接超时，请检查接口地址或调整超时设置"), config.requestTimeoutMs ?? 120000);
  maximum = setTimeout(() => abort("生成超过总时长上限，请重试或调整设置"), config.streamMaxMs ?? DEFAULT_STREAM_MAX_MS);
  const touch = () => {
    if (stall) clearTimeout(stall);
    stall = setTimeout(() => abort("流式响应长时间没有新内容，请重试或调整设置"), config.streamStallMs ?? DEFAULT_STREAM_STALL_MS);
  };
  return {
    signal: controller.signal,
    beginStream: () => { if (connection) clearTimeout(connection); touch(); },
    touch,
    error: () => reason,
    cleanup: () => { if (connection) clearTimeout(connection); if (stall) clearTimeout(stall); if (maximum) clearTimeout(maximum); parent?.removeEventListener("abort", abortFromParent); },
  };
}

function normalizeCustomProfiles(value: unknown): CustomApiProfiles {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("接口配置列表格式无效");
  const data = value as CustomApiProfiles;
  if (data.version !== 1 || !Array.isArray(data.profiles) || !data.profiles.length || data.profiles.length > 50 || typeof data.activeId !== "string") throw new Error("接口配置列表格式无效");
  const ids = new Set<string>();
  const profiles = data.profiles.map(profile => {
    if (!profile || typeof profile.id !== "string" || !profile.id || ids.has(profile.id) || typeof profile.name !== "string" || !profile.name.trim() || profile.name.length > 80) throw new Error("接口配置列表格式无效");
    ids.add(profile.id);
    return { id: profile.id, name: profile.name.trim(), config: normalizeCustomConfig(profile.config) };
  });
  if (!ids.has(data.activeId)) throw new Error("当前接口配置不存在");
  return { version: 1, activeId: data.activeId, profiles };
}

/** Read without migration writes; a malformed store is retained and fails closed. */
export function loadCustomApiProfiles(): CustomApiProfilesRead {
  const safeState: CustomApiProfiles = { version: 1, activeId: "current", profiles: [{ id: "current", name: "当前接口", config: { ...getDefaultCustomConfig(), endpoint: "", apiKey: "" } }] };
  try {
    const raw = localStorage.getItem(CUSTOM_PROFILES_STORAGE_KEY);
    const legacy = localStorage.getItem(CUSTOM_CFG_STORAGE_KEY);
    const snapshot = JSON.stringify([raw, legacy]);
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      return { valid: true, state: normalizeCustomProfiles(parsed), snapshot, legacyRetained: legacy !== null && parsed.legacySource === legacy };
    }
    const config = legacy === null ? getDefaultCustomConfig() : normalizeCustomConfig(JSON.parse(legacy));
    return { valid: true, state: { version: 1, activeId: "current", profiles: [{ id: "current", name: "当前接口", config }] }, snapshot, legacyRetained: false };
  } catch { return { valid: false, state: safeState, snapshot: "", legacyRetained: false }; }
}

/** The snapshot prevents an open dialog from replacing another tab's edits. */
export function saveCustomApiProfiles(state: CustomApiProfiles, expectedSnapshot: string): void {
  const current = loadCustomApiProfiles();
  if (!current.valid) throw new Error("接口配置数据损坏，原数据已保留，请检查本机存储。");
  if (current.snapshot !== expectedSnapshot) throw new Error("接口配置已被其他页面修改，请关闭后重新打开。");
  const normalized = normalizeCustomProfiles(state);
  const legacy = localStorage.getItem(CUSTOM_CFG_STORAGE_KEY);
  const rawProfiles = localStorage.getItem(CUSTOM_PROFILES_STORAGE_KEY);
  const migratedSource = rawProfiles === null ? legacy : current.legacyRetained ? legacy : null;
  try { localStorage.setItem(CUSTOM_PROFILES_STORAGE_KEY, JSON.stringify({ ...normalized, ...(migratedSource !== null ? { legacySource: migratedSource } : {}) })); }
  catch { throw new Error("接口配置保存失败，请检查本机存储或空间。"); }
  if (migratedSource !== null) {
    try {
      if (localStorage.getItem(CUSTOM_CFG_STORAGE_KEY) === migratedSource) localStorage.removeItem(CUSTOM_CFG_STORAGE_KEY);
    } catch { /* The dialog explains when a migrated copy remains. */ }
  }
}

export function getStoredCustomConfig(): CustomApiConfig {
  const read = loadCustomApiProfiles();
  return read.state.profiles.find(profile => profile.id === read.state.activeId)!.config;
}

export function saveStoredCustomConfig(cfg: CustomApiConfig): boolean {
  try {
    const read = loadCustomApiProfiles();
    if (!read.valid) return false;
    const normalized = normalizeCustomConfig(cfg);
    if (localStorage.getItem(CUSTOM_PROFILES_STORAGE_KEY) === null) localStorage.setItem(CUSTOM_CFG_STORAGE_KEY, JSON.stringify(normalized));
    else saveCustomApiProfiles({ ...read.state, profiles: read.state.profiles.map(profile => profile.id === read.state.activeId ? { ...profile, config: normalized } : profile) }, read.snapshot);
    return true;
  } catch { return false; }
}

/**
 * 测试用户自定义 API 连接有效性
 */
export async function testCustomApiConnection(
  cfg: CustomApiConfig,
): Promise<{ ok: boolean; latencyMs: number; message: string }> {
  if (!cfg.endpoint.trim()) {
    return { ok: false, latencyMs: 0, message: "接口地址 (Base URL) 不能为空" };
  }
  const cleanEndpoint = cfg.endpoint.replace(/\/+$/, "");
  const startTime = Date.now();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), cfg.requestTimeoutMs ?? 15000);

  try {
    const extra = customRequestOptions(cfg);
    const native = nativeProvider(cfg);
    const nativeRequest = native ? buildNativeRequest(cfg, [{ role: 'user', content: 'ping' }], extra, undefined, false) : null;
    const res = await customModelFetch(nativeRequest?.url ?? `${cleanEndpoint}/chat/completions`, {
      method: "POST",
      signal: controller.signal,
      headers: nativeRequest?.headers ?? {
        ...extra.headers,
        "Content-Type": "application/json",
        ...(cfg.apiKey ? { Authorization: `Bearer ${cfg.apiKey.trim()}` } : {}),
      },
      body: JSON.stringify(nativeRequest?.body ?? {
        ...customBodyForReasoning(extra.body, cfg.model),
        model: cfg.model || "deepseek-chat",
        messages: [{ role: "user", content: "ping" }],
        ...(isOpenAIReasoningModel(cfg.model) ? { max_completion_tokens: 5 } : { max_tokens: 5 }),
        stream: false,
      }),
    });
    const latency = Date.now() - startTime;

    if (!res.ok) {
      let errDetail = `${res.status} ${res.statusText}`;
      try {
        const errJson = await res.json();
        if (errJson?.error?.message) errDetail = errJson.error.message;
        else if (errJson?.message) errDetail = errJson.message;
      } catch {}
      return { ok: false, latencyMs: latency, message: `连接失败: ${redactCustomSecrets(errDetail, cfg)}` };
    }

    if (native) {
      const response = await res.json().catch(() => null);
      if (!nativeConnectionHasText(native, response)) return { ok: false, latencyMs: Date.now() - startTime, message: '接口没有返回完整的文本回复，请检查模型或配置' };
    }

    return {
      ok: true,
      latencyMs: latency,
      message: `连接成功 (耗时 ${latency}ms)，模型 ${cfg.model || "默认"} 响应正常！`,
    };
  } catch (err: any) {
    const latency = Date.now() - startTime;
    if (err.name === "AbortError") {
      return { ok: false, latencyMs: latency, message: "连接超时，请检查网络或地址" };
    }
    return {
      ok: false,
      latencyMs: latency,
      message: `连接测试失败: ${redactCustomSecrets(String(err.message || "无法访问该接口地址，请检查是否跨域或地址错误"), cfg)}`,
    };
  } finally { clearTimeout(timer); }
}

export interface ChatMessage {
  agentSteps?: { label: string; state: "sent" | "approved" | "denied" | "error" }[];
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  reasoning?: string;
  /** The connection failed after this text arrived; it is not a complete answer. */
  partial?: boolean;
  createdAt: number;
  /** Immutable display labels for the sources actually attached to this turn. */
  mountedSources?: { self: string; partner?: string };
  /** Request source and model captured at send time; absent for older messages. */
  modelInfo?: { provider: AiMode; model?: string };
  /** Comparison candidates remain with the message; only content enters later history. */
  comparison?: import('./ai/aiComparison').ComparisonData;
  /** Only the synthesized content is used in later turns. */
  orchestration?: import('./ai/orchestration').OrchestrationData;
  /** Review annotations and rewrite links remain with the conversation. */
  review?: import('./ai/aiReview').AnswerReview;
  rewriteOf?: string;
  supersededBy?: string;
}

export interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  messages: ChatMessage[];
  /** User-controlled organization flags, synchronized with the conversation. */
  favorite?: boolean;
  archived?: boolean;
  compact?: {summary:string;throughId:string;coveredCount:number;model:string};
  /** Optional personal instructions bound to this conversation. */
  persona?: string;
  /** References are identifiers for locally stored materials and bundles. */
  mountReferenceIds?: string[];
  sessionSystemPrompt?: string;
  /** The source conversation remains independent after a branch is created. */
  parentConversationId?: string;
  chartInfo?: {
    name: string;
    kind: string;
    techniques: string[];
  };
}

export function getChatSessions(): ChatSession[] {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    if (raw) {
      const list = JSON.parse(raw);
      if (Array.isArray(list)) return list;
    }
  } catch {}
  return [];
}

/** Save the complete list. Storage failure must never silently discard history. */
export function saveChatSessions(list: ChatSession[]): boolean {
  try {
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

/** Update one conversation while retaining every other stored session. */
export function upsertChatSession(session: ChatSession): boolean {
  try {
    const raw = localStorage.getItem(SESSIONS_STORAGE_KEY);
    const previous = raw ? JSON.parse(raw) : [];
    // Preserve an unreadable legacy value instead of replacing it with an empty list.
    if (!Array.isArray(previous)) return false;
    const next = [session, ...previous.filter((item: any) => item?.id !== session.id)];
    localStorage.setItem(SESSIONS_STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/** The server may already have sent the request; never replay it automatically. */
export class AiOutcomeUncertainError extends Error {
  constructor() {
    super('模型请求结果未知，可能已发送至上游；额度结算状态未确认。请先查看用量记录，勿重复发送。');
    this.name = 'AiOutcomeUncertainError';
  }
}

interface RemoteModelRequestOptions {
  mode: 'custom' | 'server';
  serverModel?: string;
  /** Single-use challenge for an explicitly selected anonymous trial. */
  trial?: { device: string; token: string };
  customConfig?: CustomApiConfig;
  accessToken?: string;
  acquireAccessToken?: (signal?: AbortSignal) => Promise<string>;
  signal?: AbortSignal;
  task?: ModelRouteSlot;
  /** Snapshot of the route for multi-request operations. */
  routeOverride?: ModelRoute;
  sampling?: ChatSampling;
  /** Recheck call scope immediately before a data-bearing request. */
  beforeDispatch?: () => void;
}

interface RemoteModelProtocol<T> {
  serverBody: Record<string, unknown>;
  customBody: (body: Record<string, unknown>, config: CustomApiConfig) => Record<string, unknown>;
  nativeRequest: (config: CustomApiConfig, extra: ReturnType<typeof customRequestOptions>, sampling: ChatSampling) => ReturnType<typeof buildNativeRequest>;
  read: (response: Response, provider: ReturnType<typeof nativeProvider>, controls: ModelStreamControls) => Promise<T>;
}

/** Shares the application admission, credential and custom-provider transport for model streams. */
export async function streamRemoteModel<T>(options: RemoteModelRequestOptions, protocol: RemoteModelProtocol<T>): Promise<T> {
  const { mode, signal } = options;
  const baseConfig=options.customConfig;
  const slot=options.task==='utility'||options.task==='review' ? baseConfig?.utility : undefined;
  const legacyConfig=baseConfig && slot ? {
    ...baseConfig,model:slot.model?.trim() || baseConfig.model,
    temperature:Number.isFinite(slot.temperature) && slot.temperature!>=0 && slot.temperature!<=2 ? slot.temperature! : baseConfig.temperature,
    maxTokens:Number.isInteger(slot.maxTokens) && slot.maxTokens!>=1 && slot.maxTokens!<=200000 ? slot.maxTokens! : baseConfig.maxTokens,
  } : baseConfig;
  const route=mode==='custom'&&options.task ? options.routeOverride ?? routeForTask(options.task) : {};
  const customConfig=legacyConfig ? { ...legacyConfig,
    model:route.model||legacyConfig.model, temperature:route.temperature??legacyConfig.temperature,
    maxTokens:route.maxTokens??legacyConfig.maxTokens } : legacyConfig;
  const sampling = options.sampling;
  if ((sampling?.temperature != null && (!Number.isFinite(sampling.temperature) || sampling.temperature < 0 || sampling.temperature > 2)) ||
      (sampling?.topP != null && (!Number.isFinite(sampling.topP) || sampling.topP < 0 || sampling.topP > 1)) ||
      [sampling?.frequencyPenalty, sampling?.presencePenalty].some(value => value != null && (!Number.isFinite(value) || value < -2 || value > 2)) ||
      (sampling?.stopSequences !== undefined && (!Array.isArray(sampling.stopSequences) || sampling.stopSequences.length > 4 || sampling.stopSequences.some(value => typeof value !== "string" || !value || value.length > 100)))) {
    throw new Error("模型采样参数超出范围");
  }
  const temperature = mode==='custom' ? route.temperature ?? sampling?.temperature ?? undefined : sampling?.temperature ?? undefined;
  const topP = sampling?.topP ?? undefined;

  const serverBase = mode === "server" ? requireApplicationApiBase() : "";
  const generation = getSessionGeneration();
  if (mode === 'server') await requireLegacyAiAdmission(signal);
  const token = mode === "server" && !options.trial ? options.accessToken || await (options.acquireAccessToken || currentChatAccessToken)(signal) : undefined;
  if (mode === 'server' && !isSessionCurrent(generation)) throw new Error('会话已变更，请重新操作');
  if (signal?.aborted) throw new DOMException('请求已取消', 'AbortError');
  if (mode === "server" && !token && !options.trial) throw new Error("请先登录后使用服务端模型");
  if (mode === "custom" && !customConfig) throw new Error("请先配置自定义 API");
  if (mode === "custom" && !customConfig!.endpoint.trim()) {
    throw new Error("请先在设置中填写自定义 API 的 Base URL");
  }
  const cleanEndpoint = customConfig?.endpoint.replace(/\/+$/, "") || "";

  const extra = mode === "custom" ? customRequestOptions(customConfig!) : { headers: {}, body: {} };
  const native = mode === 'custom' ? nativeProvider(customConfig) : null;
  const reasoning = mode === "custom" && !native && isOpenAIReasoningModel(customConfig!.model);
  const effort = route.thinkingLevel ?? sampling?.thinkingLevel;
  if (effort !== undefined && !["default", "low", "medium", "high", "xhigh", "max"].includes(effort)) throw new Error("思考档无效");
  const nativeRequest = native ? protocol.nativeRequest(customConfig!, extra, { ...sampling, temperature: temperature ?? null, topP: topP ?? null }) : null;
  const timer = mode === "custom" ? customRequestTimer(customConfig!, signal) : null;
  let serverRequestAttempted = false;
  let serverRejected = false;
  let serverTerminal = false;
  const abortIfNeeded = () => {
    if (timer?.error() && !signal?.aborted) throw new Error(timer.error());
    if (signal?.aborted) throw new DOMException("请求已取消", "AbortError");
  };
  try {
    const requestUrl = nativeRequest?.url ?? (mode === "server" ? `${serverBase}/ai/chat/stream` : `${cleanEndpoint}/chat/completions`);

    const body = JSON.stringify(nativeRequest?.body ?? (mode === "server" ? {
        ...protocol.serverBody,
        ...(options.trial ? { trial: options.trial } : options.serverModel ? { model: options.serverModel } : {}),
        ...(temperature !== undefined ? { temperature } : {}),
        ...(topP !== undefined ? { top_p: topP } : {}),
      } : {
        ...protocol.customBody(customBodyForReasoning(extra.body, customConfig!.model), customConfig!),
        model: customConfig!.model || "deepseek-chat",
        ...(!reasoning ? { temperature: temperature ?? customConfig!.temperature ?? 0.7 } : {}),
        ...(!reasoning && topP !== undefined ? { top_p: topP } : {}),
        ...(reasoning && effort && effort !== "default" ? { reasoning_effort: effectiveReasoningEffort(customConfig!.model, effort) } : {}),
        ...(supportsStopSequences(customConfig!.model) && sampling?.stopSequences?.length ? { stop: sampling.stopSequences } : {}),
        ...(sampling?.frequencyPenalty != null ? { frequency_penalty: sampling.frequencyPenalty } : {}),
        ...(sampling?.presencePenalty != null ? { presence_penalty: sampling.presencePenalty } : {}),
        ...(sampling?.jsonOutput ? { response_format: { type: "json_object" } } : {}),
        ...(reasoning ? { max_completion_tokens: customConfig!.maxTokens || 4096 } : { max_tokens: customConfig!.maxTokens || 4096 }), stream: true,
      }));
    const request: RequestInit = {
      method: "POST",
      signal: timer?.signal ?? signal,
      headers: nativeRequest?.headers ?? {
        ...extra.headers,
        "Content-Type": "application/json",
        ...(mode === "server" ? token ? { Authorization: `Bearer ${token}` } : {} : customConfig?.apiKey
          ? { Authorization: `Bearer ${customConfig.apiKey.trim()}` }
          : {}),
      },
      body,
    };
    abortIfNeeded();
    let res: Response;
    if (mode === "custom") {
      res = await customModelFetch(requestUrl, request, options.beforeDispatch);
    } else {
      options.beforeDispatch?.();
      serverRequestAttempted = true;
      res = await sendApiRequest(requestUrl, request);
    }

    if (!res.ok) {
      if (mode === 'server' && res.status < 500) serverRejected = true;
      let errMsg = `上游响应错误 (${res.status} ${res.statusText})`;
      try {
        const bodyJson = await res.json();
        if (typeof bodyJson?.error?.message === 'string' && bodyJson.error.message) errMsg = bodyJson.error.message;
        else if (typeof bodyJson?.message === 'string' && bodyJson.message) errMsg = bodyJson.message;
      } catch {}
      throw new Error(errMsg);
    }

    timer?.beginStream();
    return await protocol.read(res, native, { abortIfNeeded, touch: () => timer?.touch(), markTerminal: () => { serverTerminal = true; } });
  } catch (error) {
    if (mode === 'server' && serverRequestAttempted && !serverRejected && !serverTerminal && !signal?.aborted) {
      throw new AiOutcomeUncertainError();
    }
    if (timer?.error() && !signal?.aborted) throw new Error(timer.error());
    if (mode === 'custom' && error instanceof Error && error.name !== 'AbortError') {
      const safe = redactCustomSecrets(error.message, customConfig!).slice(0, 500);
      if (safe !== error.message) throw new Error(safe);
    }
    throw error;
  } finally { timer?.cleanup(); }
}

/** 统一流式请求派发器。 */
export async function streamChatCompletion(options: Omit<RemoteModelRequestOptions, 'mode'> & {
  mode: AiMode;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>;
  onChunk: (delta: string, reasoningDelta?: string) => void;
}): Promise<string> {
  const { mode, messages, onChunk, signal } = options;
  if (mode !== 'server' && mode !== 'custom') return streamPlatformBuiltinModel(messages, onChunk, signal);
  return streamRemoteModel({ ...options, mode }, {
    serverBody: { messages },
    customBody: body => ({ ...body, messages }),
    nativeRequest: (config, extra, sampling) => buildNativeRequest(config, messages, extra, sampling, true),
    read: (response, provider, controls) => provider ? readNativeStream(response, provider, onChunk, controls.abortIfNeeded, controls.touch)
      : readChatCompletionText(response, mode, onChunk, controls),
  });
}

async function readChatCompletionText(response: Response, mode: 'custom' | 'server', onChunk: (text: string, reasoning: string) => void,
  controls: ModelStreamControls): Promise<string> {
  let accumulated = "";
  let completed = false;
  let finishReason = "";
  let providerError = false;
  await readModelStreamLines(response, controls, line => {
    const trimmed = line.trim();
    if (trimmed === "event: error") { providerError = true; return; }
    if (!trimmed.startsWith("data:")) return;
    if (trimmed === "data: [DONE]") { completed = true; controls.markTerminal(); return; }
    let parsed: any;
    try {
      parsed = JSON.parse(trimmed.slice(5).trim());
    } catch {
      if (providerError) throw new Error("模型服务未能完成请求，请稍后重试");
      return; // Ignore non-JSON SSE control data.
    }
    if (providerError || parsed?.error) {
      const detail = typeof parsed?.error?.message === "string" ? parsed.error.message : "模型服务未能完成请求，请稍后重试";
      throw new Error(mode === 'server' ? detail.slice(0, 500) : detail);
    }
    const choice = parsed?.choices?.[0];
    const delta = choice?.delta;
    const content = typeof delta?.content === "string" ? delta.content : "";
    const reasoning = typeof delta?.reasoning_content === "string" ? delta.reasoning_content
      : typeof delta?.reasoning === "string" ? delta.reasoning : "";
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
  if (providerError || (!completed && (mode === 'server' || !finishReason))) throw new Error("模型连接中断，请重试");
  if (finishReason === "length") throw new Error("模型达到输出上限，回答未完成");
  if (finishReason && finishReason !== "stop") throw new Error("模型未正常结束，回答未完成，请检查接口或重试");
  if (!accumulated.trim()) throw new Error("模型没有返回正文，请检查接口后重试");
  return accumulated;
}

/**
 * 平台内置命理规则引擎：完全在本机按技法口径组装断语文本。
 *
 * 这里没有大模型，也不存在后端免登录流式通道——文本一次生成、一次交付，
 * 不模拟打字机节奏，不请求任何网络接口。需要大模型质量时请切换「自定义 API」。
 */
async function streamPlatformBuiltinModel(
  messages: Array<{ role: "system" | "user" | "assistant"; content: string }>,
  onChunk: (delta: string, reasoningDelta?: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const lastUserMsg = [...messages].reverse().find((m) => m.role === "user")?.content || "";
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
    "本机模式不根据关键词生成具体盘面断语。请在发送前预览中查看实际挂载的命盘、技法结果和未取得的数据。",
    "如需结合这些资料进行文字分析，可配置自定义模型后重新提问。",
  ].filter(Boolean).join("\n\n");
}
