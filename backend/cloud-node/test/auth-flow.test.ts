import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  DEFAULT_DISPLAY_NAME,
  DEFAULT_PASSWORD,
  bearer,
  createAuthServer,
  decodeJwt,
  getJson,
  headerValue,
  postJson,
  registerAccount,
  signHs256,
  accessClaims,
  uniqueEmail,
  type AuthTestServer,
  type InjectResult,
} from "./auth-fixtures.js";

/**
 * B8-3a 验收：/auth/* 与 /me 的 5 个端点逐条对齐 backend/src/main/java/com/horosa/mobile/AccountService.java:58-138
 * 与 AccountController.java:17-41（状态码、错误体 {code,message}、中文文案必须逐字一致）。
 */

const REGISTER = "/api/v1/auth/register";
const LOGIN = "/api/v1/auth/login";
const REFRESH = "/api/v1/auth/refresh";
const LOGOUT = "/api/v1/auth/logout";
const ME = "/api/v1/me";

/** ApiError.java:19-21 —— 400 INVALID_INPUT「请求参数不正确」 */
const INVALID_INPUT = { code: "INVALID_INPUT", message: "请求参数不正确" };
/** AccountService.java:29-31 —— 401 登录失败与令牌无效同一口径 */
const UNAUTHORIZED = { code: "UNAUTHORIZED", message: "账号或凭据无效，请登录" };
/** AccountService.java:78 —— 409 EMAIL_EXISTS「邮箱已注册」 */
const EMAIL_EXISTS = { code: "EMAIL_EXISTS", message: "邮箱已注册" };
/** AccountService.java:96-97 —— 429 LOGIN_THROTTLED「登录尝试过多，请稍后重试」 */
const LOGIN_THROTTLED = { code: "LOGIN_THROTTLED", message: "登录尝试过多，请稍后重试" };

let server: AuthTestServer;

beforeEach(async () => {
  server = await createAuthServer();
});

afterEach(async () => {
  await server.close();
});

function bodyOf<T extends Record<string, any>>(result: InjectResult): T {
  return result.body as T;
}

describe("B8-3a 注册 POST /api/v1/auth/register", () => {
  it("成功返回 200：一对令牌 + expiresIn=900 + 5 字段 user（不泄漏哈希）", async () => {
    const account = await registerAccount(server);
    expect(account.response.status).toBe(200);
    expect(headerValue(account.response, "content-type")).toContain("application/json");
    expect(Object.keys(account.body).sort()).toEqual(["accessToken", "expiresIn", "refreshToken", "user"]);
    expect(account.body.expiresIn).toBe(900);
    expect(account.body.user).toEqual({
      id: expect.any(String),
      email: account.email,
      displayName: DEFAULT_DISPLAY_NAME,
      role: "USER",
      status: "ACTIVE",
    });
    expect(Object.keys(account.body.user).sort()).toEqual(["displayName", "email", "id", "role", "status"]);
    expect(account.response.text).not.toContain("passwordHash");
    expect(account.response.text).not.toContain("$2b$");
  });

  it("邮箱 trim+小写（AccountService.java:73-74），displayName 去首尾空白（Input.text 后 trim）", async () => {
    const account = await registerAccount(server, {
      email: "  Nezha.User@Example.COM  ",
      displayName: "  Nezha  ",
    });
    expect(account.response.status).toBe(200);
    expect(account.body.user.email).toBe("nezha.user@example.com");
    expect(account.body.user.displayName).toBe("Nezha");
  });

  it("重复邮箱 → 409 EMAIL_EXISTS", async () => {
    const account = await registerAccount(server);
    const duplicate = await postJson(server, REGISTER, {
      email: account.email,
      password: DEFAULT_PASSWORD,
      displayName: DEFAULT_DISPLAY_NAME,
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toEqual(EMAIL_EXISTS);
  });

  it.each([
    ["person@mailinator.com", "EMAIL_DISPOSABLE"],
    ["person@Relay.Mailinator.COM", "EMAIL_DISPOSABLE"],
    ["name..part@example.test", "EMAIL_ADDRESS_INVALID"],
    ["name@-invalid.example.test", "EMAIL_ADDRESS_INVALID"],
  ])("rejects an unsupported registration mailbox %s", async (email, code) => {
    const result = await postJson(server, REGISTER, { email, password: DEFAULT_PASSWORD, displayName: DEFAULT_DISPLAY_NAME });
    expect(result.status).toBe(400);
    expect(result.body).toMatchObject({ code });
  });

  it("请求体校验逐条 400 INVALID_INPUT（未知字段/缺字段/邮箱/密码边界/显示名）", async () => {
    const valid = { email: uniqueEmail(), password: DEFAULT_PASSWORD, displayName: "Nezha" };
    const cases: readonly { readonly name: string; readonly payload: unknown }[] = [
      { name: "非对象（数组）", payload: [] },
      { name: "空对象缺 email/password/displayName", payload: {} },
      { name: "未知字段（Input.fields）", payload: { ...valid, admin: true } },
      { name: "email 过短", payload: { ...valid, email: "ab" } },
      { name: "email 无 @", payload: { ...valid, email: "not-an-email" } },
      { name: "password 过短（7）", payload: { ...valid, password: "short12" } },
      { name: "password 超 72 码点", payload: { ...valid, password: "a".repeat(73) } },
      { name: "password 超 72 字节（30 个中文 = 90 字节）", payload: { ...valid, password: "密".repeat(30) } },
      { name: "displayName 空串", payload: { ...valid, displayName: "" } },
      { name: "displayName 全空白（trim 后为空）", payload: { ...valid, displayName: "   " } },
      { name: "displayName 41 码点", payload: { ...valid, displayName: "a".repeat(41) } },
    ];
    for (const testCase of cases) {
      const result = await postJson(server, REGISTER, testCase.payload);
      expect(result.status, testCase.name).toBe(400);
      expect(result.body, testCase.name).toEqual(INVALID_INPUT);
    }
  });

  it("边界值放行：password 恰好 72 码点、displayName 恰好 40 码点", async () => {
    const result = await postJson(server, REGISTER, {
      email: uniqueEmail("boundary"),
      password: "a".repeat(72),
      displayName: "b".repeat(40),
    });
    expect(result.status).toBe(200);
    expect(bodyOf(result).user.displayName).toBe("b".repeat(40));
  });

  it("非法 JSON → 400 INVALID_INPUT（不泄漏框架错误）", async () => {
    const result = await server.app.inject({
      method: "POST",
      url: REGISTER,
      headers: { "content-type": "application/json" },
      payload: '{"email":',
    });
    expect(result.statusCode).toBe(400);
    expect(JSON.parse(result.body) as unknown).toEqual(INVALID_INPUT);
  });
});

describe("B8-3a 登录 POST /api/v1/auth/login", () => {
  it("正确密码 → 200 + 新会话（令牌与注册时不同，user 相同）", async () => {
    const account = await registerAccount(server);
    const login = await postJson(server, LOGIN, { email: account.email, password: account.password });
    expect(login.status).toBe(200);
    const tokens = bodyOf(login);
    expect(Object.keys(tokens).sort()).toEqual(["accessToken", "expiresIn", "refreshToken", "user"]);
    expect(tokens.accessToken).not.toBe(account.body.accessToken);
    expect(tokens.refreshToken).not.toBe(account.body.refreshToken);
    expect(tokens.user).toEqual(account.body.user);
    expect((await getJson(server, ME, bearer(tokens.accessToken))).status).toBe(200);
  });

  it("大小写不同的邮箱也能登录（注册时已归一化）", async () => {
    const account = await registerAccount(server);
    const login = await postJson(server, LOGIN, {
      email: account.email.toUpperCase(),
      password: account.password,
    });
    expect(login.status).toBe(200);
  });

  it("错误密码与不存在邮箱都是 401 同一文案（AccountService.java:99-105 dummy compare）", async () => {
    const account = await registerAccount(server);
    const wrongPassword = await postJson(server, LOGIN, { email: account.email, password: "wrong-password" });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body).toEqual(UNAUTHORIZED);
    const unknownEmail = await postJson(server, LOGIN, {
      email: uniqueEmail("ghost"),
      password: DEFAULT_PASSWORD,
    });
    expect(unknownEmail.status).toBe(401);
    expect(unknownEmail.body).toEqual(UNAUTHORIZED);
  });

  it("同 ip+邮箱 失败 5 次后第 6 次 429（即使密码正确），其他邮箱不受影响", async () => {
    const account = await registerAccount(server);
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      const failed = await postJson(server, LOGIN, { email: account.email, password: "bad-password" });
      expect(failed.status, "第 " + String(attempt) + " 次失败").toBe(401);
    }
    const throttled = await postJson(server, LOGIN, { email: account.email, password: account.password });
    expect(throttled.status).toBe(429);
    expect(throttled.body).toEqual(LOGIN_THROTTLED);
    const other = await registerAccount(server);
    const otherLogin = await postJson(server, LOGIN, { email: other.email, password: other.password });
    expect(otherLogin.status).toBe(200);
  });

  it("节流窗口边界：恰好 900s 仍 429，901s 放行（Java 用 until.isBefore(now)）", async () => {
    const account = await registerAccount(server);
    for (let attempt = 1; attempt <= 5; attempt += 1) {
      await postJson(server, LOGIN, { email: account.email, password: "bad-password" });
    }
    server.clock.advance(900);
    const atBoundary = await postJson(server, LOGIN, { email: account.email, password: account.password });
    expect(atBoundary.status).toBe(429);
    server.clock.advance(1);
    const afterWindow = await postJson(server, LOGIN, { email: account.email, password: account.password });
    expect(afterWindow.status).toBe(200);
  });

  it("登录请求体校验：缺字段/未知字段 → 400", async () => {
    for (const payload of [{}, { email: "a@b.co" }, { email: "a@b.co", password: "x", extra: 1 }]) {
      const result = await postJson(server, LOGIN, payload);
      expect(result.status).toBe(400);
      expect(result.body).toEqual(INVALID_INPUT);
    }
  });
});

describe("B8-3a /me 与令牌校验 GET /api/v1/me", () => {
  it("sends no-store for credential and account responses", async () => {
    const account = await registerAccount(server);
    const login = await postJson(server, LOGIN, { email: account.email, password: account.password });
    const refresh = await postJson(server, REFRESH, { refreshToken: bodyOf(login).refreshToken });
    const authorization = bearer(bodyOf(refresh).accessToken);
    const me = await getJson(server, ME, authorization);
    const logout = await postJson(server, LOGOUT, undefined, authorization);
    for (const response of [account.response, login, refresh, me, logout]) {
      expect(response.status).toBe(200);
      expect(headerValue(response, "cache-control")).toBe("no-store");
    }
  });

  it("合法 access token → 200 返回与登录响应一致的 5 字段 user", async () => {
    const account = await registerAccount(server);
    const me = await getJson(server, ME, bearer(account.body.accessToken));
    expect(me.status).toBe(200);
    expect(me.body).toEqual(account.body.user);
  });

  it("缺 Authorization / 非 Bearer 前缀 / 空令牌 → 401", async () => {
    const cases: readonly (Record<string, string> | undefined)[] = [
      undefined,
      { authorization: "Token abc" },
      { authorization: "Bearer " },
      { authorization: "" },
    ];
    for (const headers of cases) {
      const result = await getJson(server, ME, headers);
      expect(result.status).toBe(401);
      expect(result.body).toEqual(UNAUTHORIZED);
    }
  });

  it("篡改签名 → 401（不泄漏 JWT 内部错误码）", async () => {
    const account = await registerAccount(server);
    const token = String(account.body.accessToken);
    const parts = token.split(".");
    const signature = parts[2] ?? "";
    // B8-8（task-56）：不能只改 base64url 末字符。HS256 签名 32 字节 → base64url 43 字符，
    // 末字符只有高 4 bit 有效、低 2 bit 是填充位；Node 的 Buffer.from(part, "base64url") 会丢弃填充位，
    // 于是末字符 A→B 解码出完全相同的 32 字节（随机令牌命中率 1/16 = 6.25%），验签仍然通过 → /me 返回 200。
    // 改为翻转解码后签名首字节的最低位再重新编码，保证字节层面必然变化（断言强度与原来一致）。
    const signatureBytes = Buffer.from(signature, "base64url");
    signatureBytes[0] = (signatureBytes[0] ?? 0) ^ 0x01;
    const tamperedSignature = signatureBytes.toString("base64url");
    expect(Buffer.from(tamperedSignature, "base64url").equals(Buffer.from(signature, "base64url"))).toBe(false);
    const tampered = [parts[0], parts[1], tamperedSignature].join(".");
    const result = await getJson(server, ME, bearer(tampered));
    expect(result.status).toBe(401);
    expect(result.body).toEqual(UNAUTHORIZED);
  });

  it("JWT 形态与 claims：HS256 / iss=horosa-cloud / aud=horosa-api / typ / 900s+604800s", async () => {
    const account = await registerAccount(server);
    const access = decodeJwt(String(account.body.accessToken));
    const refresh = decodeJwt(String(account.body.refreshToken));
    const iat = Math.floor(server.clock.now().getTime() / 1000);
    expect(access.header).toEqual({ alg: "HS256", typ: "JWT" });
    expect(access.payload.iss).toBe("horosa-cloud");
    expect(access.payload.aud).toBe("horosa-api");
    expect(access.payload.typ).toBe("access");
    expect(access.payload.role).toBe("USER");
    expect(access.payload.sub).toBe(account.body.user.id);
    expect(typeof access.payload.sid).toBe("string");
    expect(access.payload.iat).toBe(iat);
    expect(access.payload.exp).toBe(iat + 900);
    expect(refresh.payload.typ).toBe("refresh");
    expect(refresh.payload.exp).toBe(iat + 604800);
    expect(refresh.payload.sid).toBe(access.payload.sid);
    expect(access.payload.jti).not.toBe(refresh.payload.jti);
  });

  it("access 过期（+901s）→ 401", async () => {
    const account = await registerAccount(server);
    server.clock.advance(901);
    const result = await getJson(server, ME, bearer(account.body.accessToken));
    expect(result.status).toBe(401);
    expect(result.body).toEqual(UNAUTHORIZED);
  });

  it("refresh 令牌不能当 access 用（typ 校验）→ 401", async () => {
    const account = await registerAccount(server);
    const result = await getJson(server, ME, bearer(account.body.refreshToken));
    expect(result.status).toBe(401);
  });

  it("access 令牌不能当 refresh 用 → 401", async () => {
    const account = await registerAccount(server);
    const result = await postJson(server, REFRESH, { refreshToken: account.body.accessToken });
    expect(result.status).toBe(401);
  });

  it("合法签名但 sub 不属于任何账号 → 401", async () => {
    const forged = signHs256(accessClaims({ sub: "ghost-user" }));
    const result = await getJson(server, ME, bearer(forged));
    expect(result.status).toBe(401);
  });
});

describe("B8-3a 刷新 POST /api/v1/auth/refresh 与登出 POST /api/v1/auth/logout", () => {
  it("轮换：旧 refresh/旧 access 立刻失效，新 access 可用（AccountService.java:110-121）", async () => {
    const account = await registerAccount(server);
    const rotated = await postJson(server, REFRESH, { refreshToken: account.body.refreshToken });
    expect(rotated.status).toBe(200);
    const tokens = bodyOf(rotated);
    expect(tokens.expiresIn).toBe(900);
    expect(tokens.user).toEqual(account.body.user);
    expect(tokens.accessToken).not.toBe(account.body.accessToken);
    expect((await getJson(server, ME, bearer(account.body.accessToken))).status).toBe(401);
    expect((await postJson(server, REFRESH, { refreshToken: account.body.refreshToken })).status).toBe(401);
    expect((await getJson(server, ME, bearer(tokens.accessToken))).status).toBe(200);
  });

  it("refresh 过期（+604801s）→ 401", async () => {
    const account = await registerAccount(server);
    server.clock.advance(604801);
    const result = await postJson(server, REFRESH, { refreshToken: account.body.refreshToken });
    expect(result.status).toBe(401);
  });

  it("未知 refresh 令牌 / 伪装 JWT（错误密钥）→ 401", async () => {
    const unknown = await postJson(server, REFRESH, { refreshToken: "unknown-opaque-refresh-token" });
    expect(unknown.status).toBe(401);
    const forged = signHs256(accessClaims({ typ: "refresh" }), { secret: "wrong-secret-wrong-secret-wrong-secret" });
    const forgedResult = await postJson(server, REFRESH, { refreshToken: forged });
    expect(forgedResult.status).toBe(401);
  });

  it("refresh 请求体校验：缺字段/未知字段 → 400", async () => {
    for (const payload of [{}, { refreshToken: "" }, { refreshToken: "x", extra: true }]) {
      const result = await postJson(server, REFRESH, payload);
      expect(result.status).toBe(400);
      expect(result.body).toEqual(INVALID_INPUT);
    }
  });

  it("不透明 refresh 令牌仍守 Java 的 200 码点门（超长 → 400 INVALID_INPUT）", async () => {
    // AccountService.java:112 Input.text(n, "refreshToken", 1, 200)：不透明令牌口径与 Java 逐字对齐。
    const atLimit = "a".repeat(200);
    expect((await postJson(server, REFRESH, { refreshToken: atLimit })).status).toBe(401);
    const overLimit = "a".repeat(201);
    const result = await postJson(server, REFRESH, { refreshToken: overLimit });
    expect(result.status).toBe(400);
    expect(result.body).toEqual(INVALID_INPUT);
  });

  it("Node 签发的 JWT refresh（>200 码点）能过长度门并完成轮换（已知偏差 1 回归）", async () => {
    const account = await registerAccount(server);
    expect([...account.body.refreshToken].length).toBeGreaterThan(200);
    const rotated = await postJson(server, REFRESH, { refreshToken: account.body.refreshToken });
    expect(rotated.status).toBe(200);
    expect((rotated.body as Record<string, any>).expiresIn).toBe(900);
  });

  it("logout → 200 {ok:true}，随后 /me 与 refresh 均 401", async () => {
    const account = await registerAccount(server);
    const logout = await postJson(server, LOGOUT, undefined, bearer(account.body.accessToken));
    expect(logout.status).toBe(200);
    expect(logout.body).toEqual({ ok: true });
    expect((await getJson(server, ME, bearer(account.body.accessToken))).status).toBe(401);
    expect((await postJson(server, REFRESH, { refreshToken: account.body.refreshToken })).status).toBe(401);
  });

  it("无 Authorization 的 logout → 401", async () => {
    const result = await postJson(server, LOGOUT);
    expect(result.status).toBe(401);
    expect(result.body).toEqual(UNAUTHORIZED);
  });
});
