import { describe, expect, it, vi } from "vitest";
import { createDiscordProvider, oauthChallenge } from "../src/auth/oauth.js";
import { loadDiscordOAuthConfig } from "../src/auth/oauthConfig.js";

const options = {
  clientId: "157730590492196864",
  clientSecret: "synthetic-discord-secret",
  redirectUri: "https://account.example.test/api/v1/auth/oauth/discord/callback",
};
const verifier = Buffer.alloc(32, 23).toString("base64url");
const subject = "18446744073709551615";
const avatar = "a_1269e74af4df7417b13759eae50c83dc";
const tokenResponse = { access_token: "fixture-discord-token", token_type: "Bearer" };

function fixture(profile: Record<string, unknown> = {}, token: Record<string, unknown> = tokenResponse) {
  const fetchMock = vi.fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json(token))
    .mockResolvedValueOnce(Response.json({ id: subject, username: "fixture-discord", global_name: "  玄语  ",
      verified: true, email: " Fixture@Example.TEST ", avatar, ...profile }));
  return { fetchMock, provider: createDiscordProvider({ ...options, fetch: fetchMock }) };
}

describe("Discord OAuth provider adapter", () => {
  it("requires explicit opt-in and a canonical Discord callback", () => {
    const env = { HOROSA_DISCORD_OAUTH_ENABLED: "1", HOROSA_DISCORD_OAUTH_CLIENT_ID: options.clientId,
      HOROSA_DISCORD_OAUTH_CLIENT_SECRET: options.clientSecret, HOROSA_DISCORD_OAUTH_CALLBACK_URL: options.redirectUri };
    expect(loadDiscordOAuthConfig({})).toBeNull();
    expect(loadDiscordOAuthConfig({ ...env, HOROSA_DISCORD_OAUTH_ENABLED: "0" })).toBeNull();
    expect(loadDiscordOAuthConfig(env)).toEqual(options);
    expect(() => loadDiscordOAuthConfig({ ...env, HOROSA_DISCORD_OAUTH_CLIENT_ID: "invalid-id" })).toThrow(/CLIENT_ID/);
    expect(() => loadDiscordOAuthConfig({ ...env, HOROSA_DISCORD_OAUTH_CALLBACK_URL: options.redirectUri.replace("discord", "google") })).toThrow(/CALLBACK_URL/);
    const loopback = "http://127.0.0.1:18092/api/v1/auth/oauth/discord/callback";
    expect(() => loadDiscordOAuthConfig({ ...env, HOROSA_DISCORD_OAUTH_CALLBACK_URL: loopback })).toThrow(/CALLBACK_URL/);
    expect(loadDiscordOAuthConfig({ ...env, HOROSA_DISCORD_OAUTH_CALLBACK_URL: loopback }, "test"))
      .toEqual({ ...options, redirectUri: loopback });
  });

  it("uses S256, two fixed endpoints and the verified Discord profile", async () => {
    const { provider, fetchMock } = fixture();
    const url = new URL(provider.authorizationUrl("fixture-state", verifier));
    expect(url.origin + url.pathname).toBe("https://discord.com/oauth2/authorize");
    expect(Object.fromEntries(url.searchParams)).toEqual({ client_id: options.clientId, redirect_uri: options.redirectUri,
      response_type: "code", scope: "identify email", state: "fixture-state", code_challenge: oauthChallenge(verifier),
      code_challenge_method: "S256" });
    const needsEmail = vi.fn(async () => true);
    await expect(provider.exchangeIdentity("fixture-code", verifier, needsEmail)).resolves.toEqual({
      subject, email: "fixture@example.test", displayName: "玄语", avatarUrl: `https://cdn.discordapp.com/avatars/${subject}/${avatar}.png`,
    });
    expect(needsEmail).toHaveBeenCalledExactlyOnceWith(subject);
    expect(fetchMock.mock.calls.map(([url]) => String(url))).toEqual(["https://discord.com/api/oauth2/token", "https://discord.com/api/v10/users/@me"]);
    expect(fetchMock.mock.calls.every(([, init]) => init?.redirect === "error" && init.cache === "no-store")).toBe(true);
    for (const [, init] of fetchMock.mock.calls) {
      expect(new Headers(init?.headers).get("user-agent")).toBe("DiscordBot (https://xuanyu.app, 0.1.0)");
    }
    const tokenRequest = fetchMock.mock.calls[0]![1];
    expect(tokenRequest?.method).toBe("POST");
    expect(new Headers(tokenRequest?.headers).get("content-type")).toBe("application/x-www-form-urlencoded");
    expect(Object.fromEntries(tokenRequest?.body as URLSearchParams)).toEqual({
      client_id: options.clientId, client_secret: options.clientSecret, grant_type: "authorization_code",
      code: "fixture-code", redirect_uri: options.redirectUri, code_verifier: verifier,
    });
    expect(new Headers(fetchMock.mock.calls[1]![1]?.headers).get("authorization")).toBe("Bearer fixture-discord-token");
  });

  it.each([
    { id: 812345675555555555 }, { id: "18446744073709551616" }, { id: "0" }, { id: "0123" },
    { id: "１５７７３０５９０４９２１９６８６４" }, { id: "123/456" }, { id: "123\n" },
  ])("rejects an invalid snowflake %o", async profile => {
    const { provider } = fixture(profile);
    await expect(provider.exchangeIdentity("fixture-code", verifier, async () => true)).rejects
      .toMatchObject({ status: 502, code: "OAUTH_PROVIDER_FAILED" });
  });

  it.each([false, undefined, "true"])("ignores the email unless verified is true (%s)", async verified => {
    const { provider } = fixture({ verified, global_name: " ", avatar: null });
    await expect(provider.exchangeIdentity("fixture-code", verifier, async () => true)).resolves
      .toEqual({ subject, email: null, displayName: "fixture-discord" });
  });

  it.each(["../123", "a_invalid", "https://example.test/picture.png", "f".repeat(33), null])
    ("uses the username and ignores an unusable avatar hash (%s)", async hash => {
      const { provider } = fixture({ global_name: null, avatar: hash, avatar_url: "https://example.test/picture.png" });
      await expect(provider.exchangeIdentity("fixture-code", verifier, async () => false)).resolves
        .toEqual({ subject, email: null, displayName: "fixture-discord" });
    });

  it("rejects invalid bearer credentials before requesting a Discord profile", async () => {
    const { provider, fetchMock } = fixture({}, { ...tokenResponse, access_token: "fixture\r\nRaw-Provider-Header: secret" });
    await expect(provider.exchangeIdentity("fixture-code", verifier, async () => true)).rejects
      .toMatchObject({ code: "OAUTH_PROVIDER_FAILED", message: "Discord 验证暂不可用，请重试" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
