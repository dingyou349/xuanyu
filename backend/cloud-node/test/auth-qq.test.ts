import { describe, expect, it, vi } from "vitest";
import { createQqProvider } from "../src/auth/oauth.js";
import { loadQqOAuthConfig } from "../src/auth/oauthConfig.js";

const options = {
  clientId: "102345678",
  clientSecret: "synthetic-qq-client-secret",
  redirectUri: "https://account.example.test/api/v1/auth/oauth/qq/callback",
};
const subject = "942FEA70050EEAFBD4DCE2C1FC775E56";
const avatar = "q.qlogo.cn/qqapp/" + options.clientId + "/" + subject + "/100";
const token = "syntheticQQToken";
const verifier = Buffer.alloc(32, 9).toString("base64url");

function fixture(identity: Record<string, unknown> = {}, profile: Record<string, unknown> = {}) {
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json({ access_token: token }))
    .mockResolvedValueOnce(Response.json({ client_id: options.clientId, openid: subject, ...identity }))
    .mockResolvedValueOnce(Response.json({
      ret: 0, nickname: " 玄语 ", figureurl_qq_2: "http://" + avatar, email: "fixture@example.test", ...profile,
    }));
  return { fetch, provider: createQqProvider({ ...options, fetch }) };
}

describe("QQ Connect OAuth provider", () => {
  it("is opt-in and uses the exact configured HTTPS callback", () => {
    const env = {
      HOROSA_QQ_OAUTH_ENABLED: "1", HOROSA_QQ_OAUTH_CLIENT_ID: options.clientId,
      HOROSA_QQ_OAUTH_CLIENT_SECRET: options.clientSecret, HOROSA_QQ_OAUTH_CALLBACK_URL: options.redirectUri,
    };
    expect(loadQqOAuthConfig({})).toBeNull();
    expect(loadQqOAuthConfig(env)).toEqual(options);
    expect(() => loadQqOAuthConfig({ ...env, HOROSA_QQ_OAUTH_CLIENT_ID: "qq-client" })).toThrow(/CLIENT_ID/);
    expect(() => loadQqOAuthConfig({ ...env, HOROSA_QQ_OAUTH_CALLBACK_URL: options.redirectUri + "?extra=1" })).toThrow(/CALLBACK_URL/);
  });

  it("validates the app-bound OpenID and obtains only the QQ profile needed to sign in", async () => {
    const { fetch, provider } = fixture();
    const url = new URL(provider.authorizationUrl("fixture-state", verifier));
    expect(url.origin + url.pathname).toBe("https://graph.qq.com/oauth2.0/authorize");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: "code", client_id: options.clientId, redirect_uri: options.redirectUri, state: "fixture-state", scope: "get_user_info",
    });
    const needsEmail = vi.fn(async () => true);
    await expect(provider.exchangeIdentity("fixture-code", verifier, needsEmail)).resolves.toEqual({
      subject, email: null, displayName: "玄语", avatarUrl: "https://" + avatar,
    });
    expect(needsEmail).not.toHaveBeenCalled();
    const calls = fetch.mock.calls.map(([url]) => new URL(String(url)));
    expect(calls.map(url => url.origin + url.pathname)).toEqual([
      "https://graph.qq.com/oauth2.0/token", "https://graph.qq.com/oauth2.0/me", "https://graph.qq.com/user/get_user_info",
    ]);
    expect(Object.fromEntries(calls[0]!.searchParams)).toEqual({
      grant_type: "authorization_code", client_id: options.clientId, client_secret: options.clientSecret,
      code: "fixture-code", redirect_uri: options.redirectUri, fmt: "json",
    });
    expect(Object.fromEntries(calls[1]!.searchParams)).toEqual({ access_token: token, fmt: "json" });
    expect(Object.fromEntries(calls[2]!.searchParams)).toEqual({ access_token: token, oauth_consumer_key: options.clientId, openid: subject });
    expect(fetch.mock.calls.every(([, init]) => init?.redirect === "error" && init.cache === "no-store")).toBe(true);
  });

  it.each([{ client_id: "102345679" }, { openid: "untrusted-subject" }, { error: 1 }])("rejects invalid OpenID metadata %o", async identity => {
    const { fetch, provider } = fixture(identity);
    await expect(provider.exchangeIdentity("fixture-code", verifier, async () => false)).rejects.toMatchObject({ code: "OAUTH_PROVIDER_FAILED" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("skips untrusted portrait URLs and uses the provider's smaller QQ portrait when available", async () => {
    const { provider } = fixture({}, { figureurl_qq_2: "https://q.qlogo.cn.evil.test/avatar", figureurl_qq_1: "https://" + avatar.replace(/100$/, "40") });
    expect((await provider.exchangeIdentity("fixture-code", verifier, async () => false)).avatarUrl).toBe("https://" + avatar.replace(/100$/, "40"));
  });
});
