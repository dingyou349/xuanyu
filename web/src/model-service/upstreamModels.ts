import { buildAnthropicAuthHeaders, DEFAULT_ANTHROPIC_VERSION } from "../ai/nativeProviders";
import { extractUpstreamModelMetadata, type UpstreamModelMetadata } from "../ai/providerTelemetry";
import { asRecord, type CustomApiConfig } from "./types";
import { customModelFetch, customRequestOptions } from "./reasoningHelpers";

function inferContextFromDescription(desc?: string): number | undefined {
  if (!desc) return undefined;
  const mMatch = desc.match(/\b(\d+(?:\.\d+)?)\s*M\s+context\b/i);
  if (mMatch) return Math.round(Number(mMatch[1]) * 1_048_576);
  const kMatch = desc.match(/\b(\d+(?:\.\d+)?)\s*K\s+context\b/i);
  if (kMatch) return Math.round(Number(kMatch[1]) * 1_024);
  return undefined;
}

async function fetchClinePassCatalog(
  endpoint: URL,
  config: CustomApiConfig,
  headers: Record<string, string>,
  key: string,
  controller: AbortController,
  fetcher: (url: string, init: RequestInit) => Promise<Response>,
  metaMap: Map<string, UpstreamModelMetadata>,
): Promise<UpstreamModelMetadata[]> {
  const origin = endpoint.origin;
  const reqInit: RequestInit = {
    method: "GET",
    headers,
    signal: controller.signal,
    credentials: "omit",
    cache: "no-store",
    redirect: "error",
  };
  let recError: unknown = null;
  const [recRes, richRes, meRes] = await Promise.all([
    fetcher(`${origin}/api/v1/ai/cline/recommended-models`, reqInit).catch((err: unknown) => {
      recError = err;
      return null;
    }),
    fetcher(`${origin}/api/v1/ai/cline/models`, reqInit).catch(() => null),
    key ? fetcher(`${origin}/api/v1/users/me`, reqInit).catch(() => null) : Promise.resolve(null),
  ]);
  if (controller.signal.aborted) throw new DOMException("请求已取消或超时", "AbortError");
  if (meRes && (meRes.status === 401 || meRes.status === 403)) {
    throw new Error("密钥无效或无权限访问，请核对所填密钥与账号状态");
  }
  if (!recRes) {
    if (recError instanceof Error && /虚拟网卡|代理直连白名单|Fake-IP/.test(recError.message)) {
      throw recError;
    }
    throw new Error("无法连接 ClinePass 官方模型目录，请检查网络后重试");
  }
  if (!recRes.ok) {
    if (recRes.status === 401 || recRes.status === 403) {
      throw new Error("密钥无效或已过期，请核对所填密钥");
    }
    if (recRes.status === 429) {
      throw new Error("请求过于频繁或额度不足，请稍后重试");
    }
    throw new Error("获取 ClinePass 官方模型目录失败，请稍后重试");
  }
  let recPayload: unknown;
  try {
    recPayload = await recRes.json();
  } catch {
    throw new Error("ClinePass 模型目录返回格式异常，请稍后重试");
  }

  const byId = new Map<string, UpstreamModelMetadata>();
  const bySlug = new Map<string, UpstreamModelMetadata>();
  if (richRes?.ok) {
    try {
      const richJson: unknown = await richRes.json();
      const richRec = asRecord(richJson);
      const richItems = Array.isArray(richRec?.data) ? richRec.data : [];
      for (const rawItem of richItems) {
        const parsed = extractUpstreamModelMetadata(rawItem, config.providerPreset);
        if (!parsed) continue;
        const lowerId = parsed.id.toLowerCase();
        byId.set(lowerId, parsed);
        const slug = lowerId.split("/").pop() || lowerId;
        if (!bySlug.has(slug)) bySlug.set(slug, parsed);
      }
    } catch {
      // Metadata enrichment is best-effort; curated list still succeeds.
    }
  }

  const appendBucket = (bucket: unknown, isFreeBucket: boolean) => {
    if (!Array.isArray(bucket)) return;
    for (const raw of bucket) {
      const rawRec = asRecord(raw);
      const id = typeof rawRec?.id === "string" ? rawRec.id.trim() : "";
      if (
        !id ||
        id.length > 160 ||
        /[\u0000-\u001f\u007f\t\r\n\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]|:\/\//.test(id) ||
        metaMap.has(id)
      ) {
        continue;
      }
      const lowerId = id.toLowerCase();
      const slug = lowerId.split("/").pop() || lowerId;
      const rich = byId.get(lowerId) ?? bySlug.get(slug);
      const description = typeof rawRec?.description === "string" ? rawRec.description.trim() : "";
      const displayName = typeof rawRec?.name === "string" && rawRec.name.trim() ? rawRec.name.trim() : rich?.name;
      const contextLength = rich?.contextLength ?? inferContextFromDescription(description) ?? 128_000;
      const maxOutputTokens = rich?.maxOutputTokens ?? 8_192;
      const supportsReasoning =
        rich?.supportsReasoning ??
        (/reasoning/i.test(description) || /(?:deepseek-v4-pro|glm-5|kimi-k3|qwen3\.8|r1|reasoner)/i.test(slug) ? true : undefined);
      const supportsVision = rich?.supportsVision || /multimodal|vision|\bvl\b/i.test(`${description} ${slug}`) || undefined;
      const supportsTools = rich?.supportsTools ?? true;
      metaMap.set(id, {
        id,
        ...(displayName && displayName !== id ? { name: displayName } : {}),
        contextLength,
        maxOutputTokens,
        ...(supportsReasoning !== undefined ? { supportsReasoning } : {}),
        ...(rich?.reasoningEfforts ? { reasoningEfforts: rich.reasoningEfforts } : {}),
        ...(supportsVision ? { supportsVision } : {}),
        ...(supportsTools ? { supportsTools } : {}),
        ...(isFreeBucket ? { isFree: true } : {}),
      });
    }
  };

  const recRecord = asRecord(recPayload);
  appendBucket(recRecord?.clinePass, false);
  appendBucket(recRecord?.free, true);
  if (metaMap.size > 0) {
    return [...metaMap.values()];
  }
  throw new Error("ClinePass 官方模型目录暂为空，请稍后重试");
}

async function enrichLocalOllamaModels(
  entries: UpstreamModelMetadata[],
  endpoint: URL,
  signal: AbortSignal,
  fetcher: (url: string, init: RequestInit) => Promise<Response>,
): Promise<void> {
  const showUrl = `${endpoint.origin}/api/show`;
  await Promise.all(
    entries.slice(0, 12).map(async (entry) => {
      try {
        const showRes = await fetcher(showUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          body: JSON.stringify({ name: entry.id }),
          signal,
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
        });
        if (!showRes.ok) return;
        const info: unknown = await showRes.json().catch(() => null);
        const infoRec = asRecord(info);
        if (!infoRec) return;
        const modelInfo = asRecord(infoRec.model_info);
        if (modelInfo && !entry.contextLength) {
          for (const [k, v] of Object.entries(modelInfo)) {
            if (k.endsWith(".context_length") && typeof v === "number" && Number.isFinite(v) && v > 0) {
              entry.contextLength = Math.round(v);
              break;
            }
          }
        }
        const caps: string[] = Array.isArray(infoRec.capabilities)
          ? infoRec.capabilities.filter((v: unknown): v is string => typeof v === "string").map((v: string) => v.toLowerCase())
          : [];
        if (caps.includes("thinking") || caps.includes("reasoning")) entry.supportsReasoning = true;
        if (caps.includes("vision")) entry.supportsVision = true;
        if (caps.includes("tools")) entry.supportsTools = true;
      } catch {
        // Best-effort enrichment for local Ollama.
      }
    }),
  );
}

/** Query the configured provider for model IDs + upstream metadata (context length, reasoning, capabilities). */
export async function listUpstreamModelsWithMeta(
  config: CustomApiConfig,
  options: {
    signal?: AbortSignal;
    fetcher?: (url: string, init: RequestInit) => Promise<Response>;
  } = {},
): Promise<UpstreamModelMetadata[]> {
  let endpoint: URL;
  try {
    endpoint = new URL(config.endpoint.trim());
  } catch {
    throw new Error("请填写有效的服务地址");
  }
  if (!["http:", "https:"].includes(endpoint.protocol) || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) {
    throw new Error("服务地址不能包含账号、查询参数或片段");
  }
  let basePath = endpoint.pathname.replace(/\/+$/, "");
  if (config.providerPreset === "anthropic" && !basePath.endsWith("/v1")) basePath += "/v1";
  endpoint.pathname = `${basePath}/models`;
  const extra = customRequestOptions(config);
  const headers: Record<string, string> = { ...extra.headers, Accept: "application/json" };
  const key = config.apiKey.trim();
  if (config.providerPreset === "gemini") {
    if (key) headers["x-goog-api-key"] = key;
  } else if (config.providerPreset === "anthropic") {
    Object.assign(headers, buildAnthropicAuthHeaders(key, config.authStyle ?? "x-api-key"));
    if (!Object.keys(headers).some((h) => h.toLowerCase() === "anthropic-version")) {
      headers["anthropic-version"] = DEFAULT_ANTHROPIC_VERSION;
    }
    if (!Object.keys(headers).some((h) => h.toLowerCase() === "anthropic-dangerous-direct-browser-access")) {
      headers["anthropic-dangerous-direct-browser-access"] = "true";
    }
  } else if (key) {
    headers.Authorization = `Bearer ${key}`;
  }
  const controller = new AbortController();
  const abort = () => controller.abort();
  if (options.signal?.aborted) abort();
  else options.signal?.addEventListener("abort", abort, { once: true });
  const timer = setTimeout(abort, config.requestTimeoutMs ?? 20000);
  const metaMap = new Map<string, UpstreamModelMetadata>();
  const seenCursors = new Set<string>();
  const fetcher = options.fetcher ?? customModelFetch;
  try {
    // ClinePass official catalog: fetch curated subscription + free buckets via
    // `/api/v1/ai/cline/recommended-models` instead of dumping all 447 pay-as-you-go
    // OpenRouter proxy models, and cross-join `/api/v1/ai/cline/models` for context/reasoning metadata.
    if (endpoint.hostname.toLowerCase() === "api.cline.bot" && config.providerPreset !== "anthropic" && config.providerPreset !== "gemini") {
      return await fetchClinePassCatalog(endpoint, config, headers, key, controller, fetcher, metaMap);
    }

    for (let page = 0; page < 20; page++) {
      if (controller.signal.aborted) throw new DOMException("请求已取消", "AbortError");
      let response: Response;
      try {
        response = await fetcher(endpoint.toString(), {
          method: "GET",
          headers,
          signal: controller.signal,
          credentials: "omit",
          cache: "no-store",
          redirect: "error",
        });
      } catch (fetchErr) {
        if (controller.signal.aborted) throw new DOMException("请求已取消或超时", "AbortError");
        if (fetchErr instanceof Error && /虚拟网卡|代理直连白名单|Fake-IP/.test(fetchErr.message)) {
          throw fetchErr;
        }
        const isLocal = endpoint.hostname === "127.0.0.1" || endpoint.hostname === "localhost";
        throw new Error(
          isLocal
            ? "无法连接本机模型服务，请确认 Ollama / LM Studio 已启动；网页版受浏览器安全限制无法直连，建议改用桌面客户端或在本地服务中开启网页访问权限"
            : "无法获取模型列表，可能是网络不通或受浏览器安全限制无法直连，请核对服务地址或改用桌面客户端",
        );
      }
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          throw new Error("密钥无效或已过期，请核对 API 密钥与账号余额");
        }
        if (response.status === 404 || response.status === 405) {
          throw new Error("该服务不支持模型列表，或服务地址缺少 /v1");
        }
        if (response.status === 501) {
          throw new Error("该服务不支持模型列表，请手动填写模型名称");
        }
        if (response.status === 429) {
          throw new Error("请求过于频繁或余额不足，请稍后重试");
        }
        if (response.status >= 500) {
          throw new Error("模型服务暂时不可用，请稍后重试");
        }
        throw new Error("获取模型列表失败，请核对服务地址与密钥后重试");
      }
      let payload: unknown;
      try {
        payload = await response.json();
      } catch {
        throw new Error("模型服务返回格式异常，请核对服务地址");
      }
      const payloadRec = asRecord(payload);
      const items = config.providerPreset === "gemini" ? payloadRec?.models : payloadRec?.data;
      if (!Array.isArray(items)) throw new Error("模型服务没有返回有效的模型列表");
      for (const item of items) {
        const itemRec = asRecord(item);
        if (
          config.providerPreset === "gemini" &&
          Array.isArray(itemRec?.supportedGenerationMethods) &&
          !itemRec.supportedGenerationMethods.includes("generateContent")
        ) {
          continue;
        }
        const meta = extractUpstreamModelMetadata(item, config.providerPreset);
        if (!meta) continue;
        const name = meta.id.trim();
        if (
          name &&
          name.length <= 160 &&
          !/[\u0000-\u001f\u007f\t\r\n\v\f\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]|:\/\//.test(name) &&
          !metaMap.has(name)
        ) {
          metaMap.set(name, { ...meta, id: name });
        }
        if (metaMap.size > 10000) throw new Error("上游模型列表过大，请缩小服务范围");
      }
      const cursor =
        config.providerPreset === "gemini"
          ? payloadRec?.nextPageToken
          : config.providerPreset === "anthropic" && payloadRec?.has_more === true
            ? payloadRec?.last_id
            : undefined;
      if (cursor === undefined || cursor === null || cursor === "") {
        const entries = [...metaMap.values()];
        const isOllamaLocal =
          (config.providerPreset === "ollama" || endpoint.port === "11434") &&
          ["127.0.0.1", "localhost", "[::1]"].includes(endpoint.hostname.toLowerCase());
        if (isOllamaLocal && entries.length > 0) {
          await enrichLocalOllamaModels(entries, endpoint, controller.signal, fetcher);
        }
        return entries;
      }
      if (typeof cursor !== "string" || cursor.length > 512 || seenCursors.has(cursor)) {
        throw new Error("上游模型列表分页无效");
      }
      seenCursors.add(cursor);
      endpoint.searchParams.set(config.providerPreset === "gemini" ? "pageToken" : "after_id", cursor);
    }
    throw new Error("上游模型列表页数过多，请重试");
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener("abort", abort);
  }
}

/** Query only the configured provider; never persist its response or expose its error body. */
export async function listUpstreamModels(
  config: CustomApiConfig,
  options: {
    signal?: AbortSignal;
    fetcher?: (url: string, init: RequestInit) => Promise<Response>;
  } = {},
): Promise<string[]> {
  const entries = await listUpstreamModelsWithMeta(config, options);
  return entries.map((entry) => entry.id);
}
