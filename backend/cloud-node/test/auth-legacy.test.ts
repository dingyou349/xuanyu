import type { FastifyRequest } from "fastify";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { sha256Hex } from "../src/auth/tokens.js";
import {
  bearer,
  createAuthServer,
  decodeJwt,
  getJson,
  headerValue,
  postJson,
  registerAccount,
  type AuthTestServer,
} from "./auth-fixtures.js";

/**
 * B8-3a 设计文档 §5.7「切换期双读」：Spring 仍在签发 43 字符 base64url 不透明令牌，
 * Node 侧必须在同一张 sessions 表上按 sha256hex(token) 查到它，并回写
 * X-Horosa-Token-Mode: legacy 作为灰度观测信号。
 *
 * 这里手工往内存仓储插入"Spring 形态"的会话行（access_hash = sha256(opaque)），
 * 用真实 HTTP 入口验证：能通过、能刷新（轮换后变 JWT）、过期/吊销/超长头被拒。
 */

const ME = "/api/v1/me";
const REFRESH = "/api/v1/auth/refresh";
const LOGOUT = "/api/v1/auth/logout";
const UNAUTHORIZED = { code: "UNAUTHORIZED", message: "账号或凭据无效，请登录" };

const DAY_MS = 24 * 60 * 60 * 1000;
const ACCESS_TTL_MS = 900 * 1000;
const REFRESH_TTL_MS = 7 * DAY_MS;

let server: AuthTestServer;

beforeEach(async () => {
  server = await createAuthServer();
});

afterEach(async () => {
  await server.close();
});

/** AccountService.java:28-36 —— 不透明令牌 43 字符 base64url（不含点号） */
function opaqueToken(seed: string, length = 43): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let out = "";
  let index = 0;
  while (out.length < length) {
    const code = seed.charCodeAt(index % seed.length) + index * 31;
    out += alphabet[code % alphabet.length];
    index += 1;
  }
  return out.slice(0, length);
}

interface LegacySessionInput {
  readonly userId: string;
  readonly accessToken: string;
  readonly refreshToken: string;
  readonly accessExpires?: Date;
  readonly refreshExpires?: Date;
  readonly revoked?: boolean;
}

function insertLegacySession(input: LegacySessionInput): string {
  const nowMs = server.clock.now().getTime();
  const row = server.auth.sessions.insert({
    userId: input.userId,
    accessHash: sha256Hex(input.accessToken),
    refreshHash: sha256Hex(input.refreshToken),
    accessExpires: input.accessExpires ?? new Date(nowMs + ACCESS_TTL_MS),
    refreshExpires: input.refreshExpires ?? new Date(nowMs + REFRESH_TTL_MS),
    revoked: input.revoked ?? false,
  });
  return row.id;
}

async function registerUser(): Promise<{ id: string; email: string }> {
  const account = await registerAccount(server);
  const user = account.body.user as Record<string, any>;
  return { id: String(user.id), email: String(user.email) };
}

describe("B8-3a 双读：Spring 不透明令牌（legacy）", () => {
  it("opaque access token → GET /me 200，回写 X-Horosa-Token-Mode: legacy，user 五字段与注册一致", async () => {
    const user = await registerUser();
    const accessToken = opaqueToken("legacy-access-1");
    insertLegacySession({ userId: user.id, accessToken, refreshToken: opaqueToken("legacy-refresh-1") });

    const result = await getJson(server, ME, bearer(accessToken));
    expect(result.status).toBe(200);
    expect(headerValue(result, "x-horosa-token-mode")).toBe("legacy");
    const body = result.body as Record<string, any>;
    expect(Object.keys(body).sort()).toEqual(["displayName", "email", "id", "role", "status"]);
    expect(body.id).toBe(user.id);
    expect(body.email).toBe(user.email);
    expect(body.status).toBe("ACTIVE");
  });

  it("JWT 路径不回写 X-Horosa-Token-Mode（与 Spring 响应保持一致，仅灰度信号用）", async () => {
    const account = await registerAccount(server);
    const result = await getJson(server, ME, bearer(String(account.body.accessToken)));
    expect(result.status).toBe(200);
    expect(headerValue(result, "x-horosa-token-mode")).toBeNull();
  });

  it("opaque refresh token 可完成轮换：响应变成 Node 的 JWT，旧 opaque 立刻失效", async () => {
    const user = await registerUser();
    const accessToken = opaqueToken("legacy-access-2");
    const refreshToken = opaqueToken("legacy-refresh-2");
    insertLegacySession({ userId: user.id, accessToken, refreshToken });

    const rotated = await postJson(server, REFRESH, { refreshToken });
    expect(rotated.status).toBe(200);
    const body = rotated.body as Record<string, any>;
    expect(typeof body.accessToken).toBe("string");
    expect(decodeJwt(String(body.accessToken)).header.alg).toBe("HS256");
    expect(body.expiresIn).toBe(900);
    // 轮换后旧会话 revoked：旧 opaque access / refresh 都不能再用（AccountService.java:118-119）
    expect((await getJson(server, ME, bearer(accessToken))).status).toBe(401);
    expect((await postJson(server, REFRESH, { refreshToken })).status).toBe(401);
    // 新签发的 JWT access 可用
    expect((await getJson(server, ME, bearer(String(body.accessToken)))).status).toBe(200);
  });

  it("opaque 会话过期 / 已吊销 → 401（AccountService.java:126-129）", async () => {
    const user = await registerUser();
    const expiredToken = opaqueToken("legacy-expired");
    insertLegacySession({
      userId: user.id,
      accessToken: expiredToken,
      refreshToken: opaqueToken("legacy-expired-refresh"),
      accessExpires: new Date(server.clock.now().getTime() - 1000),
    });
    const expired = await getJson(server, ME, bearer(expiredToken));
    expect(expired.status).toBe(401);
    expect(expired.body).toEqual(UNAUTHORIZED);

    const revokedToken = opaqueToken("legacy-revoked");
    insertLegacySession({
      userId: user.id,
      accessToken: revokedToken,
      refreshToken: opaqueToken("legacy-revoked-refresh"),
      revoked: true,
    });
    expect((await getJson(server, ME, bearer(revokedToken))).status).toBe(401);
  });

  it("Authorization 头长度门 250（AccountService.java:124）：超长即使会话存在也 401", async () => {
    const user = await registerUser();
    // 247 字符头（Bearer + 240）在门内 → 200
    const shortToken = opaqueToken("legacy-short", 240);
    insertLegacySession({ userId: user.id, accessToken: shortToken, refreshToken: opaqueToken("legacy-short-refresh") });
    const headerLength = "Bearer ".length + shortToken.length;
    expect(headerLength).toBeLessThanOrEqual(250);
    expect((await getJson(server, ME, bearer(shortToken))).status).toBe(200);

    // 251 字符头（Bearer + 244）超门 → 401，且不会走到会话查找
    const longToken = opaqueToken("legacy-long", 244);
    insertLegacySession({ userId: user.id, accessToken: longToken, refreshToken: opaqueToken("legacy-long-refresh") });
    const longHeaderLength = "Bearer ".length + longToken.length;
    expect(longHeaderLength).toBeGreaterThan(250);
    const longResult = await getJson(server, ME, bearer(longToken));
    expect(longResult.status).toBe(401);
    expect(longResult.body).toEqual(UNAUTHORIZED);
    // 但 JWT 形态的 access（约 300 码点）必须放行，否则 Node 自己签发的令牌全都用不了
    const account = await registerAccount(server);
    const jwtLength = String(account.body.accessToken).length;
    expect(jwtLength).toBeGreaterThan(250);
    expect((await getJson(server, ME, bearer(String(account.body.accessToken)))).status).toBe(200);
  });

  it("legacy 令牌 logout → 200 {ok:true} + legacy 头，随后 /me 401（同会话吊销）", async () => {
    const user = await registerUser();
    const accessToken = opaqueToken("legacy-logout");
    insertLegacySession({ userId: user.id, accessToken, refreshToken: opaqueToken("legacy-logout-refresh") });

    const logout = await postJson(server, LOGOUT, undefined, bearer(accessToken));
    expect(logout.status).toBe(200);
    expect(logout.body).toEqual({ ok: true });
    expect(headerValue(logout, "x-horosa-token-mode")).toBe("legacy");
    expect((await getJson(server, ME, bearer(accessToken))).status).toBe(401);
  });

  it("resolvePrincipal 对 legacy 令牌同样可用（B8-3b/3c 的订单域入口）", async () => {
    const user = await registerUser();
    const accessToken = opaqueToken("legacy-principal");
    insertLegacySession({ userId: user.id, accessToken, refreshToken: opaqueToken("legacy-principal-refresh") });

    const principal = await server.auth.resolvePrincipal({
      headers: { authorization: "Bearer " + accessToken },
    } as unknown as FastifyRequest);
    expect(principal).toEqual({ userId: user.id, role: "USER" });
  });
});
