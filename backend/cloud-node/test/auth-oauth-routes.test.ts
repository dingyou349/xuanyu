import { afterEach, describe, expect, it, vi } from "vitest";
import type { FastifyInstance } from "fastify";
import { Writable } from "node:stream";
import { buildServer } from "../src/app.js";
import { createPersistentAuthRuntime } from "../src/auth/persistent.js";
import type { PgTransactionalDriver } from "../src/repos/pg/driver.js";
import { loadDiscordOAuthConfig, loadGitHubOAuthConfig, loadGoogleOAuthConfig, loadOAuthBrowserOrigin } from "../src/auth/oauthConfig.js";
import { loadConfig } from "../src/config.js";

const ROOT = "/api/v1/auth/oauth";
const callbackPath = `${ROOT}/github/callback`;
const startPath = `${ROOT}/github/start`;
const finishPath = `${ROOT}/github/finish`;
const config = { HOROSA_JWT_SECRET: "synthetic-oauth-authorization-route-fixture-key", HOROSA_BCRYPT_COST: "4" };
const driver: PgTransactionalDriver = {
  async query() { throw new Error("Route integration fixture should not query storage"); },
  async withTransaction(work) { return work(this); },
};
const auth = createPersistentAuthRuntime({ driver, env: config });
const authThrottle = { check: vi.fn(async () => {}) };
const chatQuota = { reserve: async () => {} } as never;
const listeners: FastifyInstance[] = [];

async function app(oauth?: object, logger?: Record<string, unknown>, google?: object, oauthBrowserOrigin?: string, discord?: object,
  extended: { qqOAuth?: object; linuxDoOAuth?: object } = {}): Promise<FastifyInstance> {
  const browserConfig = oauthBrowserOrigin ? {
    config: loadConfig({ env: { HOROSA_CORS_ALLOWED_ORIGINS: `${oauthBrowserOrigin},https://other.example.test` } }),
    oauthBrowserOrigin,
  } : {};
  const server = await buildServer({ publicApi: true, auth, authThrottle, chatQuota, logger,
    ...(oauth ? { githubOAuth: oauth as never } : {}), ...(google ? { googleOAuth: google as never } : {}),
    ...(discord ? { discordOAuth: discord as never } : {}),
    qqOAuth: extended.qqOAuth as never, linuxDoOAuth: extended.linuxDoOAuth as never, ...browserConfig });
  listeners.push(server);
  return server;
}

function fixture() {
  return {
    providers: vi.fn(async () => ({ providers: ["github"], githubLinked: false })),
    start: vi.fn(async () => ({ attemptId: "fixture-attempt", authorizationUrl: "https://github.com/login/oauth/authorize?state=fixture", expiresIn: 300 })),
    callback: vi.fn(async () => ({ status: "complete", completionCode: "23456789ABCD" } as const)),
    finish: vi.fn(async () => ({ status: "pending" as const })),
  };
}

afterEach(async () => {
  await Promise.all(listeners.splice(0).map((server) => server.close()));
  authThrottle.check.mockClear();
});

describe("public Google OAuth routes", () => {
  it("supports a shared HTTPS origin while accepting the previous Google configuration", () => {
    const legacy = { HOROSA_GOOGLE_OAUTH_WEB_ORIGIN: "https://xuanyu.app" };
    expect(loadOAuthBrowserOrigin(legacy)).toBe("https://xuanyu.app");
    expect(loadOAuthBrowserOrigin({ ...legacy, HOROSA_OAUTH_WEB_ORIGIN: "https://web.example.test" })).toBe("https://web.example.test");
    expect(() => loadOAuthBrowserOrigin({ HOROSA_OAUTH_WEB_ORIGIN: "https://web.example.test/app" })).toThrow(/HOROSA_OAUTH_WEB_ORIGIN/);
  });

  it("requires explicit enablement and the Google callback for this production client", () => {
    const env = {
      HOROSA_GOOGLE_OAUTH_ENABLED: "1",
      HOROSA_GOOGLE_OAUTH_CLIENT_ID: "fixture.apps.googleusercontent.com",
      HOROSA_GOOGLE_OAUTH_CLIENT_SECRET: "synthetic-client-secret",
      HOROSA_GOOGLE_OAUTH_CALLBACK_URL: "https://api.xuanyu.app/api/v1/auth/oauth/google/callback",
    };
    expect(loadGoogleOAuthConfig({})).toBeNull();
    expect(loadGoogleOAuthConfig(env)).toMatchObject({ redirectUri: env.HOROSA_GOOGLE_OAUTH_CALLBACK_URL });
    expect(loadGoogleOAuthConfig({ ...env, HOROSA_GOOGLE_OAUTH_WEB_ORIGIN: "https://xuanyu.app" }))
      .toMatchObject({ webOrigin: "https://xuanyu.app" });
    expect(() => loadGoogleOAuthConfig({ ...env, HOROSA_GOOGLE_OAUTH_WEB_ORIGIN: "https://xuanyu.app/app/" }))
      .toThrow(/HOROSA_GOOGLE_OAUTH_WEB_ORIGIN/);
    expect(() => loadGoogleOAuthConfig({ ...env, HOROSA_GOOGLE_OAUTH_CALLBACK_URL: "https://api.xuanyu.app" + callbackPath }))
      .toThrow(/HOROSA_GOOGLE_OAUTH_CALLBACK_URL/);
  });

  it.each(["github", "google", "discord", "qq", "linuxdo"] as const)("issues a private %s binding only for the configured browser origin", async (provider) => {
    const origin = "https://xuanyu.app";
    const attemptId = "b52f5afa-5e03-4b40-a5f9-af398a1bcb49";
    const browserBinding = "x".repeat(43);
    const cookie = `__Host-horosa-${provider}-${attemptId}=${browserBinding}`;
    const sent = { attemptId, authorizationUrl: "https://accounts.google.com/o/oauth2/v2/auth?state=fixture", expiresIn: 300 };
    const runtime = {
      ...fixture(),
      providers: async () => ({ providers: [provider], githubLinked: false }),
      start: vi.fn(async (_body: unknown, _auth?: string, _ip?: string, browser = false) =>
        browser ? { ...sent, browserBinding } : sent),
      callback: vi.fn(async () => ({ status: "browser-complete" } as const)),
      finish: vi.fn(async (_body: unknown, _auth?: string, _ip?: string, cookie?: string) =>
        ({ status: cookie ? "signed-in" : "confirmation-required" })),
    };
    const server = await app(provider === "github" ? runtime : undefined, undefined,
      provider === "google" ? runtime : undefined, origin, provider === "discord" ? runtime : undefined,
      { qqOAuth: provider === "qq" ? runtime : undefined, linuxDoOAuth: provider === "linuxdo" ? runtime : undefined });
    expect((await server.inject(`${ROOT}/providers`)).json()).toMatchObject({ oauthBrowserOrigin: origin });
    const prefix = `${ROOT}/${provider}`;
    const preflightHeaders = { origin, "access-control-request-method": "POST", "access-control-request-headers": "content-type" };
    for (const action of ["start", "finish"]) {
      const preflight = await server.inject({ method: "OPTIONS", url: `${prefix}/${action}`, headers: preflightHeaders });
      expect(preflight.headers["access-control-allow-origin"]).toBe(origin);
      expect(preflight.headers["access-control-allow-credentials"]).toBe("true");
    }
    const payload = { intent: "login", challenge: "y".repeat(43) };
    const start = await server.inject({ method: "POST", url: `${prefix}/start`, headers: { origin }, payload });
    expect(start.json()).toEqual(sent);
    expect(start.headers["set-cookie"]).toBe(`${cookie}; Max-Age=300; Path=/; Secure; HttpOnly; SameSite=Lax`);
    expect(start.headers["access-control-allow-credentials"]).toBe("true");
    const callback = await server.inject({ url: `${prefix}/callback?state=fixture&code=fixture-code`, headers: { cookie } });
    expect(runtime.callback).toHaveBeenCalledWith({ state: "fixture", code: "fixture-code" }, cookie);
    expect(callback.body).toContain(provider === "qq" || provider === "linuxdo" ? "请返回原玄语窗口" : "原玄语窗口会自动登录");
    expect(callback.body).not.toContain("确认码");
    expect(callback.body).not.toContain(browserBinding);
    const proof = { attemptId, verifier: "z".repeat(43) };
    const finish = await server.inject({ method: "POST", url: `${prefix}/finish`, headers: { origin, cookie }, payload: proof });
    expect(finish.headers["set-cookie"]).toBe(`__Host-horosa-${provider}-${attemptId}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax`);
    expect(runtime.finish).toHaveBeenLastCalledWith(proof, undefined, "127.0.0.1", cookie);
    const other = { origin: "https://other.example.test", cookie };
    const otherStart = await server.inject({ method: "POST", url: `${prefix}/start`, headers: other, payload });
    expect(otherStart.headers["set-cookie"]).toBeUndefined();
    expect(otherStart.headers["access-control-allow-credentials"]).toBeUndefined();
    const otherFinish = await server.inject({ method: "POST", url: `${prefix}/finish`, headers: other, payload: proof });
    expect(otherFinish.headers["access-control-allow-credentials"]).toBeUndefined();
    expect(runtime.finish).toHaveBeenLastCalledWith(proof, undefined, "127.0.0.1", undefined);
    const emailPreflight = await server.inject({ method: "OPTIONS", url: "/api/v1/auth/email/code", headers: preflightHeaders });
    expect(emailPreflight.headers["access-control-allow-credentials"]).toBeUndefined();
  });

  it("uses the same throttles and private callback page as GitHub", async () => {
    const github = fixture();
    const google = { ...fixture(), providers: async () => ({ providers: ["google"], githubLinked: false, googleLinked: true }) };
    const server = await app(github, undefined, google);
    const discovery = await server.inject(`${ROOT}/providers`);
    expect(discovery.json()).toEqual({ providers: ["github", "google"], githubLinked: false, googleLinked: true, desktopOAuthReturn: true });

    const payload = { intent: "login", challenge: "x".repeat(43) };
    const start = await server.inject({ method: "POST", url: `${ROOT}/google/start`, payload });
    expect(start.statusCode).toBe(200);
    expect(google.start).toHaveBeenCalledWith(payload, undefined, "127.0.0.1", false);
    expect(github.start).not.toHaveBeenCalled();
    const callback = await server.inject(`${ROOT}/google/callback?state=fixture&code=fixture-code`);
    expect(callback.statusCode).toBe(200);
    expect(callback.body).toContain("玄语 · Google 授权");
    expect(callback.body).toContain("2345-6789-ABCD");
    expect(callback.body).not.toContain("fixture-code");
    expect(callback.headers["cache-control"]).toBe("private, no-store");
    expect(callback.headers["referrer-policy"]).toBe("no-referrer");
    expect(authThrottle.check).toHaveBeenNthCalledWith(1, "oauth-start", "127.0.0.1", undefined);
    expect(authThrottle.check).toHaveBeenNthCalledWith(2, "oauth-callback", "127.0.0.1", undefined);
  });
});

describe("public Discord OAuth routes", () => {
  it("validates Discord enablement and exposes the provider routes", async () => {
    const env = {
      HOROSA_DISCORD_OAUTH_ENABLED: "1",
      HOROSA_DISCORD_OAUTH_CLIENT_ID: "157730590492196864",
      HOROSA_DISCORD_OAUTH_CLIENT_SECRET: "synthetic-discord-client-secret",
      HOROSA_DISCORD_OAUTH_CALLBACK_URL: "https://api.xuanyu.app/api/v1/auth/oauth/discord/callback",
    };
    expect(loadDiscordOAuthConfig({})).toBeNull();
    expect(loadDiscordOAuthConfig(env)).toMatchObject({ redirectUri: env.HOROSA_DISCORD_OAUTH_CALLBACK_URL });
    expect(() => loadDiscordOAuthConfig({ ...env, HOROSA_DISCORD_OAUTH_CLIENT_ID: "discord-client" }))
      .toThrow(/CLIENT_ID/);
    const discord = {
      ...fixture(),
      providers: vi.fn(async () => ({ providers: ["discord"], githubLinked: false, discordLinked: false })),
      start: vi.fn(async () => ({ attemptId: "discord-attempt", authorizationUrl: "https://discord.com/oauth2/authorize?state=fixture", expiresIn: 300 })),
    };
    const server = await app(undefined, undefined, undefined, undefined, discord);
    expect((await server.inject(`${ROOT}/providers`)).json()).toEqual({
      providers: ["discord"], githubLinked: false, discordLinked: false, desktopOAuthReturn: true,
    });
    const start = await server.inject({ method: "POST", url: `${ROOT}/discord/start`,
      payload: { intent: "login", challenge: "x".repeat(43) } });
    expect(start.statusCode).toBe(200);
    expect(discord.start).toHaveBeenCalledWith({ intent: "login", challenge: "x".repeat(43) }, undefined, "127.0.0.1", false);
    const callback = await server.inject(`${ROOT}/discord/callback?state=fixture&code=fixture-code&iss=https%3A%2F%2Fdiscord.com`);
    expect(callback.statusCode).toBe(200);
    expect(discord.callback).toHaveBeenCalledWith(
      { state: "fixture", code: "fixture-code", iss: "https://discord.com" }, undefined);
  });
});

describe("public GitHub OAuth routes", () => {
  it("delivers a desktop completion only to the verified loopback URL", async () => {
    const desktopReturn = { port: 49153, token: "a".repeat(43), attemptId: "b52f5afa-5e03-4b40-a5f9-af398a1bcb49" };
    const runtime = { ...fixture(),
      callback: vi.fn(async () => ({ status: "complete", completionCode: "23456789ABCD", desktopReturn } as const)),
    };
    const server = await app(runtime);
    const reply = await server.inject(callbackPath + "?state=fixture&code=provider-secret");
    expect(reply.statusCode).toBe(303);
    expect(reply.headers.location).toBe("http://127.0.0.1:49153/oauth/return/" + desktopReturn.token + "/" +
      desktopReturn.attemptId + "/23456789ABCD");
    expect(reply.headers["cache-control"]).toBe("private, no-store");
    expect(reply.headers["referrer-policy"]).toBe("no-referrer");
    expect(reply.body).not.toContain("provider-secret");
  });

  it("discovers disabled OAuth without changing password login and gives a stable unavailable result", async () => {
    const server = await app();
    const discovery = await server.inject(`${ROOT}/providers`);
    expect(discovery.statusCode).toBe(200);
    expect(discovery.json()).toEqual({ providers: [], githubLinked: false });
    expect(discovery.headers["cache-control"]).toBe("private, no-store");
    const start = await server.inject({ method: "POST", url: startPath, payload: {} });
    expect(start.statusCode).toBe(503);
    const qq = await server.inject({ method: "POST", url: `${ROOT}/qq/start`, payload: {} });
    expect(qq.statusCode).toBe(503);
    expect(qq.json()).toMatchObject({ code: "OAUTH_NOT_CONFIGURED" });
    const linuxDo = await server.inject({ method: "POST", url: `${ROOT}/linuxdo/start`, payload: {} });
    expect(linuxDo.statusCode).toBe(503);
    expect(linuxDo.json()).toMatchObject({ code: "OAUTH_NOT_CONFIGURED" });
    expect((await server.inject({ method: "GET", url: `${ROOT}/unknown` })).statusCode).toBe(404);
  });

  it("passes the validated HTTP boundary to the account runtime and limits start requests", async () => {
    const oauth = fixture();
    const server = await app(oauth);
    const body = { intent: "link", challenge: "x".repeat(43), password: "synthetic password" };
    const headers = { authorization: "Bearer synthetic", "x-forwarded-for": "192.0.2.2" };
    const start = await server.inject({ method: "POST", url: startPath, payload: body, headers });
    expect(start.statusCode).toBe(200);
    expect(start.headers["cache-control"]).toBe("private, no-store");
    expect(oauth.start).toHaveBeenCalledWith(body, "Bearer synthetic", "192.0.2.2", false);
    expect(authThrottle.check).toHaveBeenCalledWith("oauth-start", "192.0.2.2", undefined);
    const finish = await server.inject({ method: "POST", url: finishPath, payload: { attemptId: "x", verifier: "y" }, headers });
    expect(finish.json()).toEqual({ status: "pending" });
    expect(finish.headers["cache-control"]).toBe("private, no-store");
    const oversize = await server.inject({ method: "POST", url: startPath, payload: { challenge: "x".repeat(5000) } });
    expect(oversize.statusCode).toBe(413);
    expect(oversize.headers["cache-control"]).toBe("private, no-store");
    expect(oauth.start).toHaveBeenCalledTimes(1);
  });

  it("presents the completion code only in the private callback page", async () => {
    const oauth = fixture();
    let logged = "";
    const stream = new Writable({ write(chunk, _encoding, done) { logged += String(chunk); done(); } });
    const server = await app(oauth, { level: "info", stream });
    const callback = await server.inject(`${callbackPath}?state=fixture&code=synthetic-code`);
    expect(callback.statusCode).toBe(200);
    expect(callback.headers.location).toBeUndefined();
    expect(callback.headers["referrer-policy"]).toBe("no-referrer");
    expect(oauth.callback).toHaveBeenCalledExactlyOnceWith({ state: "fixture", code: "synthetic-code" }, undefined);
    expect(callback.headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(callback.headers["cache-control"]).toBe("private, no-store");
    expect(callback.headers["content-type"]).toContain("text/html");
    expect(callback.body).toContain("返回玄语");
    expect(callback.body).toContain("2345-6789-ABCD");
    expect(callback.body).not.toContain("synthetic-code");
    expect(oauth.callback).toHaveBeenCalledTimes(1);
    expect(logged).not.toMatch(/synthetic-code|2345-6789-ABCD/);
    expect(authThrottle.check).toHaveBeenCalledExactlyOnceWith("oauth-callback", "127.0.0.1", undefined);
  });

  it("keeps callback errors private even when the outbound provider throws", async () => {
    const oauth = fixture();
    oauth.callback.mockRejectedValue(new Error("private provider response fixture"));
    let logged = "";
    const stream = new Writable({ write(chunk, _encoding, done) { logged += String(chunk); done(); } });
    const server = await app(oauth, { stream });
    const response = await server.inject(`${callbackPath}?state=fixture&code=synthetic-code`);
    expect(response.statusCode).toBe(200);
    expect(response.body).toContain("授权未完成");
    expect(logged).not.toMatch(/private provider response fixture|synthetic-code/);
  });
});

describe("GitHub OAuth deployment configuration", () => {
  const env = { HOROSA_GITHUB_OAUTH_ENABLED: "1", HOROSA_GITHUB_OAUTH_CLIENT_ID: "SyntheticClient",
    HOROSA_GITHUB_OAUTH_CLIENT_SECRET: "synthetic-fixture-secret",
    HOROSA_GITHUB_OAUTH_CALLBACK_URL: "https://api.xuanyu.app/api/v1/auth/oauth/github/callback" };
  it("is opt-in and accepts the fixed callback from the registered HTTPS site", () => {
    expect(loadGitHubOAuthConfig({})).toBeNull();
    expect(loadGitHubOAuthConfig({ ...env, HOROSA_GITHUB_OAUTH_ENABLED: "0" })).toBeNull();
    expect(loadGitHubOAuthConfig(env)).toEqual({ clientId: env.HOROSA_GITHUB_OAUTH_CLIENT_ID,
      clientSecret: env.HOROSA_GITHUB_OAUTH_CLIENT_SECRET, redirectUri: env.HOROSA_GITHUB_OAUTH_CALLBACK_URL });
    expect(loadGitHubOAuthConfig({ ...env, HOROSA_GITHUB_OAUTH_CALLBACK_URL: `http://127.0.0.1:18197${callbackPath}` }, "development")?.redirectUri)
      .toBe(`http://127.0.0.1:18197${callbackPath}`);
  });

  it.each(["http://127.0.0.1:18197", "https://user:password@api.xuanyu.app", "https://api.xuanyu.app/path", "https://api.xuanyu.app/?key=one"])(
    "rejects unsafe or mismatched callback settings without logging their full value (%s)", (prefix) => {
      expect(() => loadGitHubOAuthConfig({ ...env, HOROSA_GITHUB_OAUTH_CALLBACK_URL: `${prefix}${callbackPath}` }))
        .toThrow(/HOROSA_GITHUB_OAUTH_CALLBACK_URL/);
    });

  it("fails explicitly when enabled without a server-side secret", () => {
    expect(() => loadGitHubOAuthConfig({ ...env, HOROSA_GITHUB_OAUTH_CLIENT_SECRET: "" }))
      .toThrow(/HOROSA_GITHUB_OAUTH_CLIENT_SECRET/);
  });
});
