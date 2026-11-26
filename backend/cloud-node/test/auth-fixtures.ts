import { createHmac } from "node:crypto";

import type { FastifyInstance } from "fastify";

import { buildServer } from "../src/app.js";
import { createAuthRuntime, type AuthRuntime } from "../src/auth/runtime.js";
import { loadConfig } from "../src/config.js";
import { loadContract } from "../src/contract.js";

/**
 * B8-3a 鉴权测试夹具。
 *
 * - 固定时钟：令牌 exp/会话过期全部由注入时钟决定，测试里只 advance()，不 sleep；
 * - bcrypt cost 4（生产 12）：仅测试提速，哈希语义不变；
 * - handlers 通过 buildServer({ implemented }) 注入，不修改 src/app.ts 的默认装配表（他人 scope）。
 */

/** 测试用 HS256 密钥（≥32 字节；禁止用于任何真实环境） */
export const TEST_JWT_SECRET = "horosa-test-jwt-secret-0123456789abcdef";
export const TEST_BCRYPT_COST = 4;
/** AccountService.java:16 的密码长度下限 8 / 上限 72（Input.java） */
export const DEFAULT_PASSWORD = "Sup3r-secret-passphrase";
export const DEFAULT_DISPLAY_NAME = "Nezha";
export const CLOCK_START_ISO = "2026-10-23T02:00:00.000Z";

export interface TestClock {
  now(): Date;
  /** 前进 N 秒（令牌/会话过期边界判定用） */
  advance(seconds: number): void;
}

export function createClock(initialIso: string = CLOCK_START_ISO): TestClock {
  let millis = Date.parse(initialIso);
  return {
    now(): Date {
      return new Date(millis);
    },
    advance(seconds: number): void {
      millis += seconds * 1000;
    },
  };
}

export interface AuthTestServer {
  readonly app: FastifyInstance;
  readonly auth: AuthRuntime;
  readonly clock: TestClock;
  readonly env: NodeJS.ProcessEnv;
  close(): Promise<void>;
}

export interface AuthServerOptions {
  /** 覆盖/追加环境变量（默认已带 HOROSA_JWT_SECRET / HOROSA_BCRYPT_COST） */
  readonly env?: NodeJS.ProcessEnv;
  readonly clock?: TestClock;
  readonly bcryptCost?: number;
}

export async function createAuthServer(options: AuthServerOptions = {}): Promise<AuthTestServer> {
  const clock = options.clock ?? createClock();
  const bcryptCost = options.bcryptCost ?? TEST_BCRYPT_COST;
  const env: NodeJS.ProcessEnv = {
    NODE_ENV: "test",
    HOROSA_JWT_SECRET: TEST_JWT_SECRET,
    HOROSA_BCRYPT_COST: String(bcryptCost),
    ...(options.env ?? {}),
  };
  const config = loadConfig({ env });
  const contract = loadContract({ repoRoot: config.repoRoot, specPath: config.specPath });
  const auth = createAuthRuntime({ env, now: () => clock.now(), bcryptCost });
  const app = await buildServer({
    config,
    contract,
    implemented: auth.handlers,
    nowSeconds: () => Math.floor(clock.now().getTime() / 1000),
  });
  await app.ready();
  return { app, auth, clock, env, close: () => app.close() };
}

export interface InjectResult {
  readonly status: number;
  readonly headers: Record<string, string | string[] | undefined>;
  readonly text: string;
  /** application/json 响应已解析；纯文本响应保持字符串 */
  readonly body: unknown;
}

export interface InjectOptions {
  readonly method?: "GET" | "POST" | "PATCH" | "DELETE";
  readonly url: string;
  readonly payload?: unknown;
  readonly headers?: Readonly<Record<string, string>>;
}

export async function injectJson(server: AuthTestServer, options: InjectOptions): Promise<InjectResult> {
  const response = await server.app.inject({
    method: options.method ?? "GET",
    url: options.url,
    headers: options.headers === undefined ? undefined : { ...options.headers },
    ...(options.payload === undefined ? {} : { payload: options.payload as string | object }),
  });
  const contentType = String(response.headers["content-type"] ?? "");
  let body: unknown = response.body;
  if (contentType.includes("application/json") && response.body !== "") {
    body = JSON.parse(response.body) as unknown;
  }
  const headers: Record<string, string | string[] | undefined> = {};
  for (const [name, value] of Object.entries(response.headers)) {
    if (value === undefined) continue;
    headers[name] = Array.isArray(value) ? value.map(String) : String(value);
  }
  return { status: response.statusCode, headers, text: response.body, body };
}

export function postJson(
  server: AuthTestServer,
  url: string,
  payload?: unknown,
  headers?: Readonly<Record<string, string>>,
): Promise<InjectResult> {
  return injectJson(server, { method: "POST", url, payload, headers });
}

export function getJson(
  server: AuthTestServer,
  url: string,
  headers?: Readonly<Record<string, string>>,
): Promise<InjectResult> {
  return injectJson(server, { method: "GET", url, headers });
}

/** AccountController.java:33/39 —— @RequestHeader(value="Authorization", required=false) */
export function bearer(token: string): Record<string, string> {
  return { authorization: "Bearer " + token };
}

export function headerValue(result: InjectResult, name: string): string | null {
  const value = result.headers[name.toLowerCase()];
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value.join(",");
  return null;
}

let emailCounter = 0;

/** 每个用例用独立邮箱，避免内存仓储串联（唯一的全局状态是计数器，无副作用） */
export function uniqueEmail(prefix = "user"): string {
  emailCounter += 1;
  return prefix + String(emailCounter) + "@example.com";
}

export interface RegisteredAccount {
  readonly response: InjectResult;
  readonly email: string;
  readonly password: string;
  readonly displayName: string;
  readonly body: Record<string, any>;
}

export async function registerAccount(
  server: AuthTestServer,
  overrides: { readonly email?: string; readonly password?: string; readonly displayName?: string } = {},
): Promise<RegisteredAccount> {
  const email = overrides.email ?? uniqueEmail();
  const password = overrides.password ?? DEFAULT_PASSWORD;
  const displayName = overrides.displayName ?? DEFAULT_DISPLAY_NAME;
  const response = await postJson(server, "/api/v1/auth/register", { email, password, displayName });
  const body = (response.body ?? {}) as Record<string, any>;
  return { response, email, password, displayName, body };
}

export interface DecodedJwt {
  readonly header: Record<string, unknown>;
  readonly payload: Record<string, unknown>;
  readonly signature: string;
}

/** 只解码不验签（断言 header/claims 用） */
export function decodeJwt(token: string): DecodedJwt {
  const parts = token.split(".");
  if (parts.length !== 3) throw new Error("不是三段式 JWT：" + token);
  return {
    header: JSON.parse(Buffer.from(parts[0] ?? "", "base64url").toString("utf8")) as Record<string, unknown>,
    payload: JSON.parse(Buffer.from(parts[1] ?? "", "base64url").toString("utf8")) as Record<string, unknown>,
    signature: parts[2] ?? "",
  };
}

export const JWT_NOW_SECONDS = Math.floor(Date.parse(CLOCK_START_ISO) / 1000);

/** 独立重写的 HS256 紧凑序列化（用于构造"签名合法但 claims 非法"的负例，不复用 src） */
export function signHs256(
  claims: Record<string, unknown>,
  options: { readonly secret?: string; readonly header?: Record<string, unknown> } = {},
): string {
  const secret = options.secret ?? TEST_JWT_SECRET;
  const header = options.header ?? { alg: "HS256", typ: "JWT" };
  const signingInput =
    Buffer.from(JSON.stringify(header), "utf8").toString("base64url") +
    "." +
    Buffer.from(JSON.stringify(claims), "utf8").toString("base64url");
  const signature = createHmac("sha256", secret).update(signingInput, "utf8").digest("base64url");
  return signingInput + "." + signature;
}

/** 与 src/auth/tokens.ts 的签发结果同构的合法 claims（可逐字段覆写） */
export function accessClaims(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    iss: "horosa-cloud",
    aud: "horosa-api",
    sub: "user-1",
    sid: "session-1",
    role: "USER",
    typ: "access",
    jti: "jti-1",
    iat: JWT_NOW_SECONDS,
    exp: JWT_NOW_SECONDS + 900,
    ...overrides,
  };
}