import { readFileSync } from "node:fs";
import type { PoolConfig } from "pg";
import { ConfigError } from "../config.js";

/** Credentials are separate from the URL so logs and configuration errors do not expose them. */
export function resolveAiDatabaseConfig(env: NodeJS.ProcessEnv): PoolConfig | null {
  const address = env.HOROSA_AI_DATABASE_URL?.trim() ?? "";
  const user = env.HOROSA_AI_DATABASE_USER?.trim() ?? "";
  const password = env.HOROSA_AI_DATABASE_PASSWORD ?? "";
  if (!address && !user && !password) return null;
  if (!address || !user || !password) throw new ConfigError("AI PostgreSQL 地址、账号与密码须同时配置");
  let parsed: URL;
  try { parsed = new URL(address); } catch { throw new ConfigError("AI PostgreSQL 地址无效"); }
  const queryEntries = [...parsed.searchParams.entries()];
  const verifyFull = queryEntries.length === 1 && queryEntries[0]?.[0] === "sslmode" && queryEntries[0]?.[1] === "verify-full";
  if (!["postgres:", "postgresql:"].includes(parsed.protocol) || !parsed.hostname || parsed.username || parsed.password ||
      (parsed.search && !verifyFull) || parsed.hash || !/^\/[^/]+$/.test(parsed.pathname)) throw new ConfigError("AI PostgreSQL 地址无效");
  let database: string;
  try { database = decodeURIComponent(parsed.pathname.slice(1)); } catch { throw new ConfigError("AI PostgreSQL 数据库名无效"); }
  if (!database || database.includes("/") || database.includes("\0")) throw new ConfigError("AI PostgreSQL 数据库名无效");
  const host = parsed.hostname.replace(/^\[|\]$/g, "");
  const local = host === "localhost" || host === "::1" || /^127(?:\.\d{1,3}){3}$/.test(host);
  const caPath = env.HOROSA_AI_DATABASE_CA_FILE?.trim();
  let ca: string | undefined;
  if (caPath) {
    try { ca = readFileSync(caPath, "utf8"); } catch { throw new ConfigError("AI PostgreSQL CA 文件不可读取"); }
    if (!ca.includes("BEGIN CERTIFICATE")) throw new ConfigError("AI PostgreSQL CA 证书无效");
  }
  return { host, port: parsed.port ? Number(parsed.port) : 5432, database, user, password,
    ssl: local && !ca && !verifyFull ? false : { rejectUnauthorized: true, ...(ca ? { ca } : {}) },
    max: 8, connectionTimeoutMillis: 3000, idleTimeoutMillis: 30000 };
}
