import { resolveSpecPath } from "./contract.js";
import { readWorkspaceVersion } from "./repo.js";

/**
 * 环境变量解析（设计文档 §3.6）。与 Spring 共用 HOROSA_* 命名，端口沿用 HOROSA_PORT 语义；
 * B8-1 骨架默认 8091（避开 Spring 8088 与 Rust 本地服务 8090），PORT 优先。
 * 启动即校验：非法值直接抛 ConfigError（fail fast，等价 Spring 的配置校验，但更严格）。
 */

export const DEFAULT_PORT = 8091;
export const DEFAULT_HOST = "127.0.0.1";
/** Limits.JSON_BYTES = 8MiB（backend/src/main/java/com/horosa/mobile/Limits.java:5） */
export const DEFAULT_BODY_LIMIT_BYTES = 8 * 1024 * 1024;
export const MAX_BODY_LIMIT_BYTES = 64 * 1024 * 1024;

export class ConfigError extends Error {
  readonly code = "CONFIG_INVALID";

  constructor(message: string) {
    super(`[cloud-node] 配置非法：${message}`);
    this.name = "ConfigError";
  }
}

export interface CloudConfig {
  readonly nodeEnv: string;
  readonly port: number;
  readonly host: string;
  readonly logLevel: string;
  readonly repoRoot: string;
  readonly specPath: string;
  readonly version: string;
  /** CoreTransport.java:57-59 —— 默认 "unconfigured" */
  readonly coreVersion: string;
  /** CoreTransport.java:52-55 —— signature-key 与 url 都非空才算已配置 */
  readonly coreConfigured: boolean;
  readonly corsOrigins: readonly string[];
  readonly bodyLimitBytes: number;
}

export interface LoadConfigOptions {
  readonly env?: NodeJS.ProcessEnv;
  readonly repoRoot?: string;
  readonly specPath?: string;
}

export function loadConfig(options: LoadConfigOptions = {}): CloudConfig {
  const env = options.env ?? process.env;
  const { repoRoot, specPath } = resolveSpecPath({ repoRoot: options.repoRoot, specPath: options.specPath });
  const nodeEnv = (optional(env.NODE_ENV) ?? "development").toLowerCase();
  const port = parseInteger("PORT / HOROSA_PORT", optional(env.PORT) ?? optional(env.HOROSA_PORT), DEFAULT_PORT, 1, 65535);
  const host = optional(env.HOST) ?? optional(env.HOROSA_BIND_ADDRESS) ?? DEFAULT_HOST;
  const logLevel = optional(env.LOG_LEVEL) ?? (nodeEnv === "production" ? "info" : "debug");
  const version = optional(env.HOROSA_VERSION) ?? readWorkspaceVersion(repoRoot) ?? "0.0.0-dev";
  const coreUrl = optional(env.HOROSA_CORE_URL) ?? "";
  const coreSignatureKey = optional(env.HOROSA_CORE_SIGNATURE_KEY) ?? "";
  const coreConfigured = coreUrl !== "" && coreSignatureKey !== "";
  const coreVersion = optional(env.HOROSA_CORE_VERSION) ?? "unconfigured";
  const corsOrigins = normalizeOrigins(optional(env.HOROSA_CORS_ALLOWED_ORIGINS) ?? "", nodeEnv);
  const bodyLimitBytes = parseInteger(
    "HOROSA_JSON_LIMIT_BYTES",
    optional(env.HOROSA_JSON_LIMIT_BYTES),
    DEFAULT_BODY_LIMIT_BYTES,
    1,
    MAX_BODY_LIMIT_BYTES,
  );

  return Object.freeze({
    nodeEnv,
    port,
    host,
    logLevel,
    repoRoot,
    specPath,
    version,
    coreVersion,
    coreConfigured,
    corsOrigins,
    bodyLimitBytes,
  });
}

/**
 * B8-13 生产 fail-fast：NODE_ENV=production 时必须显式给出的键。
 * HOROSA_JWT_SECRET → 签发/验签令牌；HOROSA_CORE_URL + HOROSA_CORE_SIGNATURE_KEY → 旧核心转发。
 * 缺失时**进程启动即失败**（而不是第一个请求才 503 CORE_NOT_CONFIGURED）。
 */
export const PRODUCTION_REQUIRED_KEYS = Object.freeze([
  "HOROSA_JWT_SECRET",
  "HOROSA_CORE_URL",
  "HOROSA_CORE_SIGNATURE_KEY",
] as const);

export function requireProductionSettings(env: NodeJS.ProcessEnv = process.env): readonly string[] {
  const nodeEnv = (optional(env.NODE_ENV) ?? "development").toLowerCase();
  if (nodeEnv !== "production") return [];
  const missing = PRODUCTION_REQUIRED_KEYS.filter((key) => optional(env[key]) === null);
  if (missing.length > 0) {
    throw new ConfigError(`生产环境缺少必需配置：${missing.join(", ")}（NODE_ENV=production 时启动即失败）`);
  }
  return PRODUCTION_REQUIRED_KEYS;
}

function optional(value: string | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}

function parseInteger(label: string, raw: string | null, fallback: number, min: number, max: number): number {
  if (raw === null) return fallback;
  if (!/^\d+$/.test(raw)) throw new ConfigError(`${label} 必须是十进制整数，实际 "${raw}"`);
  const value = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    throw new ConfigError(`${label} 必须在 ${min}–${max} 之间，实际 ${raw}`);
  }
  return value;
}

/**
 * CORS 白名单：逐条对齐 CorsConfig.java:16-49 —— 必须显式 origin（禁止 "*" 与 "null"）、
 * 不允许 userinfo/query/fragment/path，prod 只允许 https。
 */
function normalizeOrigins(raw: string, nodeEnv: string): readonly string[] {
  const origins = raw
    .split(",")
    .map((entry) => entry.trim())
    .filter((entry) => entry !== "");
  const production = nodeEnv === "production";
  for (const origin of origins) {
    // Tauri webviews use these fixed app origins on desktop and mobile. They
    // still have to be listed explicitly; never allow a wildcard or null.
    if (["tauri://localhost", "http://tauri.localhost", "https://tauri.localhost"].includes(origin)) continue;
    if (origin === "null" || origin.includes("*")) {
      throw new ConfigError(`HOROSA_CORS_ALLOWED_ORIGINS 不允许通配或 "null"，实际 "${origin}"`);
    }
    let url: URL;
    try {
      url = new URL(origin);
    } catch {
      throw new ConfigError(`HOROSA_CORS_ALLOWED_ORIGINS 里的 "${origin}" 不是合法 URL`);
    }
    const schemeOk = production ? url.protocol === "https:" : url.protocol === "http:" || url.protocol === "https:";
    const emptyPath = url.pathname === "" || url.pathname === "/";
    if (
      url.host === "" ||
      url.username !== "" ||
      url.password !== "" ||
      url.search !== "" ||
      url.hash !== "" ||
      !emptyPath ||
      !schemeOk
    ) {
      throw new ConfigError(
        `HOROSA_CORS_ALLOWED_ORIGINS 里的 "${origin}" 必须是纯 origin` +
          (production ? "（production 仅 https）" : "（http 或 https）"),
      );
    }
  }
  return Object.freeze(origins);
}
