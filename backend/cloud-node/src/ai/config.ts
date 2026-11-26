// AI 提供方配置（B8-4）：等价 AiProvider.configuration()（backend/src/main/java/com/horosa/mobile/AiProvider.java:28-47）。
//
// 口径要点（逐条对齐，改动前先读 Java）：
// - base/model/label 会 trim，api-key 不 trim；任一为空 → 视为未配置（null），**不抛错**；
// - model ≤160、label ≤120、key ≤8192，key 不含控制字符（<32 或 127）；
// - tokenLimitField 只允许 max_tokens / max_completion_tokens；
// - 基地址必须能被 URL 解析（host 非空、无 userInfo/query/fragment）；
// - 开发环境允许显式授权的 HTTP 地址或显式启用的回环 HTTP；production 一律 https；
// - timeout-ms 默认 60000，允许 1..60000；
// - endpoint = 去掉尾部斜杠后拼 /chat/completions。
import { URL } from "node:url";

export const AI_TIMEOUT_DEFAULT_MS = 60_000;
export const AI_TIMEOUT_MAX_MS = 60_000;
export const AI_MAX_RESPONSE_BYTES = 256 * 1024;
export const AI_MAX_CONTENT_LENGTH = 16_000;
export const AI_TOKEN_LIMIT_FIELD = "max_tokens";

export type AiTokenField = "max_tokens" | "max_completion_tokens";

export interface AiConfig {
  readonly endpoint: string;
  readonly apiKey: string;
  readonly model: string;
  readonly label: string;
  readonly tokenField: AiTokenField;
  readonly timeoutMs: number;
  /** Present only for a version selected from the encrypted server registry. */
  readonly registered?: boolean;
  readonly modelSettings?: { readonly maxTokens: number; readonly trialMaxTokens: number; readonly temperature?: number; readonly topP?: number };
}

function readEnv(env: NodeJS.ProcessEnv, key: string): string {
  const value = env[key];
  return value === undefined ? "" : value;
}

function isLoopback(host: string): boolean {
  const lowered = host.toLowerCase();
  if (lowered === "localhost" || lowered === "::1" || lowered === "[::1]") return true;
  if (!/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(host)) return false;
  return host.split(".").every((part) => Number.parseInt(part, 10) <= 255);
}

function hasControlCharacter(value: string): boolean {
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (code < 32 || code === 127) return true;
  }
  return false;
}

/** AiProvider.java:43-44 —— timeout-ms 只能 1..60000；非法按"未配置"处理（null）。 */
function parseTimeout(env: NodeJS.ProcessEnv): number | null {
  const raw = readEnv(env, "HOROSA_AI_TIMEOUT_MS");
  if (raw.trim() === "") return AI_TIMEOUT_DEFAULT_MS;
  if (!/^-?\d+$/.test(raw.trim())) return null;
  const value = Number(raw.trim());
  if (!Number.isSafeInteger(value) || value < 1 || value > AI_TIMEOUT_MAX_MS) return null;
  return value;
}

export function resolveAiConfig(env: NodeJS.ProcessEnv = process.env, nodeEnv?: string): AiConfig | null {
  const base = readEnv(env, "HOROSA_AI_BASE_URL").trim();
  const apiKey = readEnv(env, "HOROSA_AI_API_KEY");
  const model = readEnv(env, "HOROSA_AI_MODEL").trim();
  const label = readEnv(env, "HOROSA_AI_PROVIDER_LABEL").trim();
  const tokenFieldRaw = readEnv(env, "HOROSA_AI_TOKEN_LIMIT_FIELD").trim();
  const tokenField: string = tokenFieldRaw === "" ? AI_TOKEN_LIMIT_FIELD : tokenFieldRaw;
  if (base === "" || apiKey === "" || model === "" || label === "") return null;
  if (model.length > 160 || label.length > 120 || apiKey.length > 8192) return null;
  if (hasControlCharacter(apiKey)) return null;
  if (tokenField !== "max_tokens" && tokenField !== "max_completion_tokens") return null;
  let parsed: URL;
  try {
    parsed = new URL(base);
  } catch {
    return null;
  }
  if (parsed.hostname === "" || parsed.username !== "" || parsed.password !== "") return null;
  if (parsed.search !== "" || parsed.hash !== "") return null;
  const scheme = parsed.protocol.replace(":", "").toLowerCase();
  const production = nodeEnv === "production" || env.NODE_ENV === "production";
  if (scheme !== "https") {
    const allowLoopback = readEnv(env, "HOROSA_AI_ALLOW_LOOPBACK_HTTP").trim().toLowerCase() === "true";
    let exactHttpBase = false;
    try {
      const allowed = new URL(readEnv(env, "HOROSA_AI_ALLOWED_HTTP_BASE_URL").trim());
      exactHttpBase = allowed.protocol === "http:" && allowed.href.replace(/\/+$/, "") === parsed.href.replace(/\/+$/, "");
    } catch { /* No explicit HTTP authorization. */ }
    if (production || scheme !== "http" || !((isLoopback(parsed.hostname) && allowLoopback) || exactHttpBase)) return null;
  }
  const timeoutMs = parseTimeout(env);
  if (timeoutMs === null) return null;
  const endpoint = base.replace(/\/+$/, "") + "/chat/completions";
  return Object.freeze({
    endpoint,
    apiKey,
    model,
    label,
    tokenField: tokenField as AiTokenField,
    timeoutMs,
  });
}
