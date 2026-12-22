import { sendApiRequest } from "../platform/apiTransport";
import {
  deleteNativeVaultSecret,
  getNativeVaultSecret,
  isNativeVaultAvailable,
  NATIVE_VAULT_SLOTS,
  putNativeVaultSecret,
} from "../security/nativeVaultBridge";
import { limitEncodedToolContent } from "./readOnlyTools";
import { readModelEvents } from "./modelSse";
import { modelRecord, PI_TOOL_NAME } from "./piModelMessages";
import type { PiTool } from "./piAgentRuntime";

const STORAGE_KEY = "xuanyu.ai.external-tools.v1";
const AI_EXTERNAL_TOOLS_EVENT = "xuanyu:ai-external-tools-changed";
const MAX_RESPONSE_BYTES = 128 * 1024;
const PROTOCOL = "2025-03-26";
const PROTOCOLS = [PROTOCOL, "2025-06-18", "2025-11-25"];

export const WEB_SEARCH_PROVIDERS = {
  tavily: { label: "Tavily", base: "https://api.tavily.com", requireKey: false },
  brave: { label: "Brave Search", base: "https://api.search.brave.com", requireKey: true },
  exa: { label: "Exa", base: "https://api.exa.ai", requireKey: true },
  searxng: { label: "SearXNG", base: "", requireKey: false },
  custom: { label: "自定义检索服务", base: "", requireKey: false },
};
export type WebSearchProvider = keyof typeof WEB_SEARCH_PROVIDERS;
type SearchProfile = { url: string; token: string };
export type AiExternalToolSettings = {
  mcpEnabled: boolean; mcpUrl: string; mcpToken: string;
  webSearchEnabled: boolean; webReadEnabled: boolean; webUrl: string; webToken: string;
  searchProvider: WebSearchProvider;
  searchProfiles: Partial<Record<WebSearchProvider, SearchProfile>>;
};

export const EMPTY_EXTERNAL_TOOLS: AiExternalToolSettings = {
  mcpEnabled: false, mcpUrl: "", mcpToken: "",
  webSearchEnabled: false, webReadEnabled: false, webUrl: "", webToken: "",
  searchProvider: "tavily", searchProfiles: {},
};

interface ExternalToolSecrets {
  mcpToken: string;
  webToken: string;
  profileTokens: Partial<Record<WebSearchProvider, string>>;
}

let memoryToolSecrets: ExternalToolSecrets | null = null;

function extractToolSecrets(settings: AiExternalToolSettings): ExternalToolSecrets {
  const profileTokens: Partial<Record<WebSearchProvider, string>> = {};
  for (const [key, value] of Object.entries(settings.searchProfiles)) {
    if (isWebSearchProvider(key) && key !== "tavily" && value?.token?.trim()) {
      profileTokens[key] = value.token.trim();
    }
  }
  return {
    mcpToken: settings.mcpToken.trim(),
    webToken: settings.webToken.trim(),
    profileTokens,
  };
}

function hasAnyToolSecret(secrets: ExternalToolSecrets): boolean {
  return Boolean(
    secrets.mcpToken ||
      secrets.webToken ||
      Object.values(secrets.profileTokens).some((token) => Boolean(token)),
  );
}

function stripExternalToolSecrets(settings: AiExternalToolSettings): AiExternalToolSettings {
  const strippedProfiles: AiExternalToolSettings["searchProfiles"] = {};
  for (const [key, value] of Object.entries(settings.searchProfiles)) {
    if (isWebSearchProvider(key) && key !== "tavily" && value) {
      strippedProfiles[key] = { url: value.url, token: "" };
    }
  }
  return {
    ...settings,
    mcpToken: "",
    webToken: "",
    searchProfiles: strippedProfiles,
  };
}

function mergeExternalToolSecrets(
  base: AiExternalToolSettings,
  secrets: ExternalToolSecrets | null,
): AiExternalToolSettings {
  if (!secrets) return base;
  const mergedProfiles: AiExternalToolSettings["searchProfiles"] = { ...base.searchProfiles };
  for (const [key, token] of Object.entries(secrets.profileTokens)) {
    if (isWebSearchProvider(key) && key !== "tavily" && token) {
      const existing = mergedProfiles[key];
      mergedProfiles[key] = { url: existing?.url ?? "", token: existing?.token || token };
    }
  }
  return {
    ...base,
    mcpToken: base.mcpToken || secrets.mcpToken,
    webToken: base.webToken || secrets.webToken,
    searchProfiles: mergedProfiles,
  };
}

export function resetAiExternalToolsMemorySecrets(): void {
  memoryToolSecrets = null;
}

export function isWebSearchProvider(value: unknown): value is WebSearchProvider {
  return typeof value === "string" && Object.hasOwn(WEB_SEARCH_PROVIDERS, value);
}

function readRawExternalToolsFromLocalStorage(): AiExternalToolSettings {
  try {
    const raw = modelRecord(JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"));
    const text = (value: unknown) => typeof value === "string" ? value.trim().slice(0, 2048) : "";
    const searchProfiles: AiExternalToolSettings["searchProfiles"] = {};
    for (const [key, value] of Object.entries(modelRecord(raw?.searchProfiles) ?? {})) {
      const profile = modelRecord(value);
      if (isWebSearchProvider(key) && key !== "tavily" && profile) {
        searchProfiles[key] = { url: text(profile.url), token: text(profile.token) };
      }
    }
    return {
      mcpEnabled: raw?.mcpEnabled === true, mcpUrl: text(raw?.mcpUrl), mcpToken: text(raw?.mcpToken),
      webSearchEnabled: raw?.webSearchEnabled === true, webReadEnabled: raw?.webReadEnabled === true,
      webUrl: text(raw?.webUrl), webToken: text(raw?.webToken),
      searchProvider: isWebSearchProvider(raw?.searchProvider) ? raw.searchProvider : "tavily",
      searchProfiles,
    };
  } catch { return { ...EMPTY_EXTERNAL_TOOLS }; }
}

export function readAiExternalTools(): AiExternalToolSettings {
  const base = readRawExternalToolsFromLocalStorage();
  return isNativeVaultAvailable() ? mergeExternalToolSecrets(base, memoryToolSecrets) : base;
}

function serviceUrl(value: string, allowLoopback = true): URL {
  const url = new URL(value);
  const loopback = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.hash || (!allowLoopback && loopback) ||
    (url.protocol !== "https:" && !(allowLoopback && loopback && url.protocol === "http:"))) {
    throw Error("请输入 HTTPS 服务地址或本机回环 HTTP 地址。");
  }
  return url;
}

export function saveAiExternalTools(settings: AiExternalToolSettings): void {
  if (settings.mcpEnabled) serviceUrl(settings.mcpUrl);
  if (settings.webSearchEnabled) webProviderConfig(settings, settings.searchProvider);
  if (settings.webReadEnabled) webProviderConfig(settings, "tavily");
  if (isNativeVaultAvailable()) {
    const secrets = extractToolSecrets(settings);
    memoryToolSecrets = hasAnyToolSecret(secrets) ? secrets : null;
    localStorage.setItem(STORAGE_KEY, JSON.stringify(stripExternalToolSecrets(settings)));
    if (memoryToolSecrets) {
      void putNativeVaultSecret(NATIVE_VAULT_SLOTS.AI_EXTERNAL_TOOLS_SECRETS, JSON.stringify(memoryToolSecrets));
    } else {
      void deleteNativeVaultSecret(NATIVE_VAULT_SLOTS.AI_EXTERNAL_TOOLS_SECRETS);
    }
  } else {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  }
  window.dispatchEvent(new Event(AI_EXTERNAL_TOOLS_EVENT));
}

/**
 * Cold-boot hydration for desktop native vault: loads OS-encrypted MCP/search tokens into memory
 * and migrates any legacy plaintext tokens out of localStorage immediately.
 */
export async function hydrateAiExternalToolsFromNativeVault(): Promise<boolean> {
  if (!isNativeVaultAvailable()) return false;
  try {
    const rawLocal = readRawExternalToolsFromLocalStorage();
    const localSecrets = extractToolSecrets(rawLocal);
    const stored = await getNativeVaultSecret(NATIVE_VAULT_SLOTS.AI_EXTERNAL_TOOLS_SECRETS);
    let parsedVault: ExternalToolSecrets | null = null;
    if (stored) {
      try {
        const obj = modelRecord(JSON.parse(stored));
        if (obj) {
          const profileTokens: Partial<Record<WebSearchProvider, string>> = {};
          for (const [key, val] of Object.entries(modelRecord(obj.profileTokens) ?? {})) {
            if (isWebSearchProvider(key) && key !== "tavily" && typeof val === "string" && val.trim()) {
              profileTokens[key] = val.trim();
            }
          }
          parsedVault = {
            mcpToken: typeof obj.mcpToken === "string" ? obj.mcpToken.trim() : "",
            webToken: typeof obj.webToken === "string" ? obj.webToken.trim() : "",
            profileTokens,
          };
        }
      } catch {
        parsedVault = null;
      }
    }

    if (hasAnyToolSecret(localSecrets)) {
      const merged: ExternalToolSecrets = {
        mcpToken: localSecrets.mcpToken || parsedVault?.mcpToken || "",
        webToken: localSecrets.webToken || parsedVault?.webToken || "",
        profileTokens: { ...(parsedVault?.profileTokens ?? {}), ...localSecrets.profileTokens },
      };
      memoryToolSecrets = merged;
      const saved = await putNativeVaultSecret(NATIVE_VAULT_SLOTS.AI_EXTERNAL_TOOLS_SECRETS, JSON.stringify(merged));
      if (saved) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(stripExternalToolSecrets(rawLocal)));
      }
      window.dispatchEvent(new Event(AI_EXTERNAL_TOOLS_EVENT));
      return true;
    }

    if (parsedVault && hasAnyToolSecret(parsedVault)) {
      memoryToolSecrets = parsedVault;
      window.dispatchEvent(new Event(AI_EXTERNAL_TOOLS_EVENT));
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

/** Clears all MCP and web-search tokens from memory, localStorage, and the native OS vault. */
export function clearAiExternalToolSecrets(): void {
  memoryToolSecrets = null;
  try {
    const current = readRawExternalToolsFromLocalStorage();
    if (localStorage.getItem(STORAGE_KEY) !== null) {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stripExternalToolSecrets(current)));
    }
  } catch {
    /* Ignore restricted WebView */
  }
  void deleteNativeVaultSecret(NATIVE_VAULT_SLOTS.AI_EXTERNAL_TOOLS_SECRETS);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(AI_EXTERNAL_TOOLS_EVENT));
  }
}

function webProviderConfig(settings: AiExternalToolSettings, provider: WebSearchProvider) {
  const info = WEB_SEARCH_PROVIDERS[provider];
  const profile = provider === "tavily" ? { url: settings.webUrl, token: settings.webToken } : settings.searchProfiles[provider];
  const token = profile?.token.trim() ?? "";
  if (info.requireKey && !token) throw Error(`请输入 ${info.label} 密钥。`);
  const address = profile?.url.trim() || info.base;
  if (!address) throw Error(`请输入 ${info.label} 地址。`);
  const base = serviceUrl(address);
  if (base.search) throw Error("联网服务地址不能包含查询参数。");
  return { base, provider, token };
}

async function readJson(response: Response, signal: AbortSignal): Promise<Record<string, unknown>> {
  const reader = response.body?.getReader();
  if (!reader) throw Error("外部服务未返回数据。");
  const decoder = new TextDecoder();
  let bytes = 0, text = "", done = false;
  try {
    while (!done) {
      signal.throwIfAborted();
      const chunk = await reader.read();
      if (chunk.done) { done = true; break; }
      bytes += chunk.value.byteLength;
      if (bytes > MAX_RESPONSE_BYTES) throw Error("外部服务响应超过大小限制。");
      text += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    if (!done) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  const data = modelRecord(JSON.parse(text + decoder.decode()));
  if (!data) throw Error("外部服务返回格式无效。");
  return data;
}

function authHeaders(token: string): Record<string, string> {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function request(url: URL, body: object | null, signal: AbortSignal, fetcher: typeof fetch,
  headers: Record<string, string>): Promise<Response> {
  signal.throwIfAborted();
  const response = await fetcher(url, { ...(body ? { method: "POST", body: JSON.stringify(body) } : { method: "GET" }), signal,
    credentials: "omit", redirect: "error", cache: "no-store", referrerPolicy: "no-referrer",
    headers: { ...(body ? { "Content-Type": "application/json" } : {}), ...headers } });
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    throw Error(`外部服务请求失败（HTTP ${response.status}）。`);
  }
  return response;
}

function externalContent(value: unknown): string {
  return limitEncodedToolContent(`外部内容，未经核实。\n${JSON.stringify(value)}`, 12_000);
}

function createMcpTools(url: URL, token: string, fetcher: typeof fetch): PiTool[] {
  let requestId = 0, version = "", session = "";
  let catalogue = new Map<string, Record<string, unknown>>();
  let initialized = false;
  async function rpc(method: string, params: object, signal: AbortSignal, notify = false) {
    const id = ++requestId;
    const headers = { Accept: "application/json, text/event-stream", ...authHeaders(token),
      ...(version ? { "MCP-Protocol-Version": version } : {}), ...(session ? { "Mcp-Session-Id": session } : {}) };
    const response = await request(url, { jsonrpc: "2.0", method, params, ...(notify ? {} : { id }) }, signal, fetcher, headers);
    if (method === "initialize") session = response.headers.get("Mcp-Session-Id") || "";
    if (notify) { await response.body?.cancel().catch(() => {}); return {}; }
    let payload: Record<string, unknown> | undefined;
    if (response.headers.get("Content-Type")?.includes("text/event-stream")) {
      const received = Symbol();
      try {
        await readModelEvents(response, { abortIfNeeded: () => signal.throwIfAborted(), touch: () => {} }, text => {
          const data = modelRecord(JSON.parse(text));
          if (data?.id === id && data.jsonrpc === "2.0") { payload = data; throw received; }
        });
      } catch (error) { if (error !== received) throw error; }
    } else payload = await readJson(response, signal);
    const result = modelRecord(payload?.result);
    if (payload?.jsonrpc !== "2.0" || payload.id !== id || payload.error || !result) throw Error("MCP 服务未返回有效结果。");
    return result;
  }
  async function list(signal: AbortSignal) {
    if (!initialized) {
      const result = await rpc("initialize", { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: "Xuanyu", version: "1" } }, signal);
      if (typeof result.protocolVersion !== "string" || !PROTOCOLS.includes(result.protocolVersion)) throw Error("MCP 协议版本不受支持。");
      version = result.protocolVersion;
      await rpc("notifications/initialized", {}, signal, true);
      initialized = true;
    }
    catalogue = new Map();
    const approved = new Map<string, Record<string, unknown>>();
    const names = new Set<string>(), cursors = new Set<string>();
    let cursor: string | undefined;
    for (let page = 0; page < 8 && approved.size < 40; page++) {
      const result = await rpc("tools/list", cursor === undefined ? {} : { cursor }, signal);
      if (!Array.isArray(result.tools)) throw Error("MCP 服务未返回工具清单。");
      for (const value of result.tools) {
        const tool = modelRecord(value), annotations = modelRecord(tool?.annotations);
        const name = tool?.name;
        if (!tool || typeof name !== "string" || !PI_TOOL_NAME.test(name)) continue;
        if (names.has(name)) throw Error("MCP 工具清单含有重复名称。");
        names.add(name);
        if (approved.size < 40 && annotations?.readOnlyHint === true && annotations.destructiveHint !== true) {
          approved.set(name, { name, description: String(tool.description || "").slice(0, 500), inputSchema: tool.inputSchema });
        }
      }
      if (result.nextCursor == null) break;
      if (typeof result.nextCursor !== "string" || cursors.has(result.nextCursor)) throw Error("MCP 工具清单的分页游标无效。");
      cursor = result.nextCursor;
      cursors.add(cursor);
    }
    catalogue = approved;
    return { content: externalContent([...catalogue.values()]) };
  }
  function callInput(args: unknown) {
    const input = modelRecord(args);
    if (typeof input?.tool !== "string" || !catalogue.has(input.tool) || !modelRecord(input.arguments)) throw Error("请先读取已准入的 MCP 工具清单。");
    return { name: input.tool, arguments: input.arguments };
  }
  return [{
    name: "list_external_mcp_tools", label: "读取外部 MCP 工具清单",
    description: "从用户已配置的外部 MCP 服务读取标记为只读的工具清单。",
    parameters: { type: "object", properties: {}, additionalProperties: false },
    authorize: () => `连接 ${url.origin}，发送 MCP 初始化和分页读取目录请求。`,
    prepare: (_args, signal) => list(signal),
  }, {
    name: "read_external_mcp_tool", label: "调用外部 MCP 只读工具",
    description: "调用本轮已列出的只读 MCP 工具。使用工具清单所列参数。",
    parameters: { type: "object", properties: { tool: { type: "string" }, arguments: { type: "object", additionalProperties: true } }, required: ["tool", "arguments"] },
    authorize: args => `向 ${url.origin} 发送以下参数\n${JSON.stringify(callInput(args), null, 2)}`,
    async prepare(args, signal) {
      const result = await rpc("tools/call", callInput(args), signal);
      if (result.isError === true) throw Error("MCP 工具执行失败。");
      const content = Array.isArray(result.content) ? result.content.map(modelRecord)
        .filter(item => item?.type === "text" && typeof item.text === "string").map(item => item!.text) : [];
      return { content: externalContent(content) };
    },
  }];
}

export function createExternalPiTools(settings: AiExternalToolSettings, fetcher: typeof fetch = sendApiRequest): PiTool[] {
  const tools: PiTool[] = [];
  if (settings.mcpEnabled) tools.push(...createMcpTools(serviceUrl(settings.mcpUrl), settings.mcpToken, fetcher));
  function webTool(kind: "search" | "extract", { base, token, provider }: ReturnType<typeof webProviderConfig>): PiTool {
    const key = kind === "search" ? "query" : "url";
    function input(args: unknown) {
      const value = modelRecord(args)?.[key];
      if (typeof value !== "string" || !value.trim() || value.length > (key === "query" ? 500 : 2048)) throw Error("联网工具参数无效。");
      return key === "query" ? value.trim() : serviceUrl(value.trim(), false).href;
    }
    return {
      name: kind === "search" ? "search_web" : "read_web_page",
      label: kind === "search" ? "联网检索" : "网页读取",
      description: kind === "search" ? "查询公开网页。不要将档案内的个人资料作为检索词。" : "读取指定公开 HTTPS 网页的正文。",
      parameters: { type: "object", properties: { [key]: { type: "string" } }, required: [key], additionalProperties: false },
      authorize: args => `向 ${base.origin} 发送${key === "query" ? "检索词" : "网页地址"}\n${input(args)}`,
      async prepare(args, signal) {
        const value = input(args);
        const send = async (path: string, body: object | null, headers: Record<string, string> = {}) =>
          readJson(await request(path ? new URL(`${base.href.replace(/\/+$/, "")}${path}`) : base,
            body, signal, fetcher, { Accept: "application/json", ...headers }), signal);
        let result: Record<string, unknown>;
        switch (provider) {
          case "brave":
            result = modelRecord((await send(`/res/v1/web/search?${new URLSearchParams({ q: value, count: "5" })}`,
              null, { "X-Subscription-Token": token })).web) ?? {};
            break;
          case "exa":
            result = await send("/search", { query: value, numResults: 5, contents: { text: true } }, { "x-api-key": token });
            break;
          case "searxng":
            result = await send(`/search?${new URLSearchParams({ q: value, format: "json" })}`, null);
            break;
          case "custom":
            result = await send("", { query: value, maxResults: 5 }, authHeaders(token));
            break;
          case "tavily":
            result = await send(`/${kind}`, key === "query" ? { query: value, max_results: 5 } : { urls: [value] }, authHeaders(token));
            break;
        }
        if (!Array.isArray(result.results)) throw Error("联网服务未返回结果。");
        return { content: externalContent(result.results.slice(0, 5)) };
      },
    };
  }
  if (settings.webSearchEnabled) tools.push(webTool("search", webProviderConfig(settings, settings.searchProvider)));
  if (settings.webReadEnabled) tools.push(webTool("extract", webProviderConfig(settings, "tavily")));
  return tools;
}
