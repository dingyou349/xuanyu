import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";

import { ConfigError } from "../config.js";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  MIN_JWT_SECRET_BYTES,
  REFRESH_TOKEN_TTL_SECONDS,
  type JwtAlgorithm,
} from "./tokens.js";

/**
 * 鉴权域配置（B8-3a）。
 *
 * 设计文档 §5.2 / §5.7 与 §3.6（HOROSA_* 环境变量、启动即校验、非法值 fail fast）：
 *   HOROSA_JWT_ALGORITHM          HS256（默认）| EdDSA
 *   HOROSA_JWT_SECRET             HS256 密钥，≥32 字节；production 缺失即启动失败
 *   HOROSA_JWT_KID                可选，写进 JWT header.kid（轮换密钥用）
 *   HOROSA_JWT_ED25519_PRIVATE_KEY_PATH / HOROSA_JWT_ED25519_PUBLIC_KEY_PATH   EdDSA 的 PEM 文件
 *   HOROSA_BCRYPT_COST            可选，4–15；默认 12（生产值），仅本地/测试提速用
 *
 * 与设计文档的一处偏差（已登记到 docs/architecture/2026-10-23-b8-3-auth.md）：
 * 设计稿 :321 要求 HOROSA_JWT_SECRET「必填，缺失则启动失败」，但本地 dev 与既有 40+ B8-1/B8-2
 * 测试都不带该变量。这里改为：production 缺失 → 启动失败；非 production → 随机生成一次性密钥并记录警告。
 */

export const DEFAULT_BCRYPT_COST = 12;
/** AccountService.java:95/97 —— 同一 (ip+email) 失败 5 次即节流 */
export const LOGIN_ATTEMPT_LIMIT = 5;
/** AccountService.java:103 —— 节流窗口 900 秒 */
export const LOGIN_ATTEMPT_WINDOW_SECONDS = 900;
export const MIN_BCRYPT_COST = 4;
export const MAX_BCRYPT_COST = 15;

export interface JwtConfig {
  readonly algorithm: JwtAlgorithm;
  readonly kid: string | null;
  readonly secret: Buffer | null;
  readonly privateKeyPem: string | null;
  readonly publicKeyPem: string | null;
  /** true = 非 production 且未配置 HOROSA_JWT_SECRET，进程内随机生成（重启即失效） */
  readonly ephemeralSecret: boolean;
}

export interface AuthConfig {
  readonly jwt: JwtConfig;
  readonly bcryptCost: number;
  readonly accessTtlSeconds: number;
  readonly refreshTtlSeconds: number;
  readonly loginAttemptLimit: number;
  readonly loginAttemptWindowSeconds: number;
  /** 启动期需要打印给运维的警告（目前只有"临时 JWT 密钥"） */
  readonly warnings: readonly string[];
}

export interface ResolveAuthConfigOptions {
  readonly env?: NodeJS.ProcessEnv;
}

export function resolveAuthConfig(options: ResolveAuthConfigOptions = {}): AuthConfig {
  const env = options.env ?? process.env;
  const nodeEnv = optional(env.NODE_ENV) ?? "development";
  const production = nodeEnv === "production";
  const algorithm = parseAlgorithm(optional(env.HOROSA_JWT_ALGORITHM));
  const kid = optional(env.HOROSA_JWT_KID);
  const warnings: string[] = [];

  const jwt: JwtConfig =
    algorithm === "HS256"
      ? resolveHs256(env, production, kid, warnings)
      : resolveEdDsa(env, kid);

  return Object.freeze({
    jwt,
    bcryptCost: parseBcryptCost(optional(env.HOROSA_BCRYPT_COST)),
    accessTtlSeconds: ACCESS_TOKEN_TTL_SECONDS,
    refreshTtlSeconds: REFRESH_TOKEN_TTL_SECONDS,
    loginAttemptLimit: LOGIN_ATTEMPT_LIMIT,
    loginAttemptWindowSeconds: LOGIN_ATTEMPT_WINDOW_SECONDS,
    warnings: Object.freeze(warnings),
  });
}

function resolveHs256(
  env: NodeJS.ProcessEnv,
  production: boolean,
  kid: string | null,
  warnings: string[],
): JwtConfig {
  const raw = optional(env.HOROSA_JWT_SECRET);
  if (raw === null) {
    if (production) {
      throw new ConfigError("production 必须配置 HOROSA_JWT_SECRET（≥32 字节），否则无法签发 JWT");
    }
    const generated = randomBytes(48).toString("base64url");
    warnings.push(
      "未配置 HOROSA_JWT_SECRET：已生成进程内一次性 HS256 密钥（重启后旧令牌全部失效，生产禁止）",
    );
    return Object.freeze({
      algorithm: "HS256" as JwtAlgorithm,
      kid,
      secret: Buffer.from(generated, "utf8"),
      privateKeyPem: null,
      publicKeyPem: null,
      ephemeralSecret: true,
    });
  }
  const secret = Buffer.from(raw, "utf8");
  if (secret.byteLength < MIN_JWT_SECRET_BYTES) {
    throw new ConfigError(
      "HOROSA_JWT_SECRET 至少 " + String(MIN_JWT_SECRET_BYTES) + " 字节，实际 " + String(secret.byteLength),
    );
  }
  return Object.freeze({
    algorithm: "HS256" as JwtAlgorithm,
    kid,
    secret,
    privateKeyPem: null,
    publicKeyPem: null,
    ephemeralSecret: false,
  });
}

function resolveEdDsa(env: NodeJS.ProcessEnv, kid: string | null): JwtConfig {
  const privateKeyPem = readPemFile(env.HOROSA_JWT_ED25519_PRIVATE_KEY_PATH, "私钥", "BEGIN PRIVATE KEY");
  const publicKeyPem = readPemFile(env.HOROSA_JWT_ED25519_PUBLIC_KEY_PATH, "公钥", "BEGIN PUBLIC KEY");
  return Object.freeze({
    algorithm: "EdDSA" as JwtAlgorithm,
    kid,
    secret: null,
    privateKeyPem,
    publicKeyPem,
    ephemeralSecret: false,
  });
}

function readPemFile(rawPath: string | undefined, label: string, marker: string): string {
  const path = optional(rawPath);
  if (path === null) {
    throw new ConfigError(
      "HOROSA_JWT_ALGORITHM=EdDSA 时必须配置 Ed25519 " +
        label +
        " 的 PEM 路径（HOROSA_JWT_ED25519_" +
        (label === "私钥" ? "PRIVATE_KEY_PATH" : "PUBLIC_KEY_PATH") +
        "）",
    );
  }
  let pem: string;
  try {
    pem = readFileSync(path, "utf8");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new ConfigError("Ed25519 " + label + "文件读取失败（" + path + "）：" + reason);
  }
  if (!pem.includes(marker)) {
    throw new ConfigError("Ed25519 " + label + "文件不是 PEM 格式（缺少 " + marker + "）：" + path);
  }
  return pem;
}

function parseAlgorithm(raw: string | null): JwtAlgorithm {
  if (raw === null) return "HS256";
  const normalized = raw.toUpperCase();
  if (normalized === "HS256") return "HS256";
  if (normalized === "EDDSA" || normalized === "ED25519") return "EdDSA";
  throw new ConfigError("HOROSA_JWT_ALGORITHM 只支持 HS256 或 EdDSA，实际 " + raw);
}

function parseBcryptCost(raw: string | null): number {
  if (raw === null) return DEFAULT_BCRYPT_COST;
  if (!/^\d+$/.test(raw)) throw new ConfigError("HOROSA_BCRYPT_COST 必须是十进制整数，实际 " + raw);
  const value = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(value) || value < MIN_BCRYPT_COST || value > MAX_BCRYPT_COST) {
    throw new ConfigError(
      "HOROSA_BCRYPT_COST 必须在 " + String(MIN_BCRYPT_COST) + "–" + String(MAX_BCRYPT_COST) + " 之间，实际 " + raw,
    );
  }
  return value;
}

function optional(value: string | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed === "" ? null : trimmed;
}