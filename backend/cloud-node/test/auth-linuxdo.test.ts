import { describe, expect, it, vi } from "vitest";
import { createLinuxDoProvider, oauthChallenge } from "../src/auth/oauth.js";
import { loadLinuxDoOAuthConfig } from "../src/auth/oauthConfig.js";

const origin = "https://connect.linux.do";
const options = {
  clientId: "synthetic-linuxdo-client",
  clientSecret: "synthetic-linuxdo-test-secret",
  redirectUri: "https://account.example.test/api/v1/auth/oauth/linuxdo/callback",
};
const verifier = Buffer.alloc(32, 33).toString("base64url");
const token = "synthetic-linuxdo-token";
const avatarPath = "/user_avatar/linux.do/fixture/{size}/42.png";

function fixture(profile: Record<string, unknown> = {}) {
  const fetch = vi.fn<typeof globalThis.fetch>()
    .mockResolvedValueOnce(Response.json({ access_token: token, token_type: "Bearer" }))
    .mockResolvedValueOnce(Response.json({ id: 3107, active: true, username: "fixture", name: " 玄语测试 ",
      email: "u3107@linux.do", email_verified: true, avatar_template: avatarPath, ...profile }));
  return { fetch, provider: createLinuxDoProvider({ ...options, fetch }) };
}

describe("LINUX DO Connect", () => {
  it("requires explicit enablement and an exact HTTPS callback", () => {
    const env = {
      HOROSA_LINUXDO_OAUTH_ENABLED: "1",
      HOROSA_LINUXDO_OAUTH_CLIENT_ID: options.clientId,
      HOROSA_LINUXDO_OAUTH_CLIENT_SECRET: options.clientSecret,
      HOROSA_LINUXDO_OAUTH_CALLBACK_URL: options.redirectUri,
    };
    expect(loadLinuxDoOAuthConfig({})).toBeNull();
    expect(loadLinuxDoOAuthConfig(env)).toEqual(options);
    expect(() => loadLinuxDoOAuthConfig({ ...env, HOROSA_LINUXDO_OAUTH_CLIENT_ID: "not:allowed" })).toThrow(/CLIENT_ID/);
    expect(() => loadLinuxDoOAuthConfig({ ...env, HOROSA_LINUXDO_OAUTH_CALLBACK_URL: options.redirectUri + "/extra" })).toThrow(/CALLBACK_URL/);
  });

  it("uses the immutable forum ID, S256, and local email verification", async () => {
    const { fetch, provider } = fixture();
    const url = new URL(provider.authorizationUrl("synthetic-state", verifier));
    expect(url.origin + url.pathname).toBe(origin + "/oauth2/authorize");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: "code", client_id: options.clientId, redirect_uri: options.redirectUri,
      state: "synthetic-state", scope: "user", code_challenge: oauthChallenge(verifier), code_challenge_method: "S256",
    });
    const needsEmail = vi.fn(async () => true);
    await expect(provider.exchangeIdentity("fixture-code", verifier, needsEmail)).resolves.toEqual({
      subject: "3107", displayName: "玄语测试", email: null, avatarUrl: "https://linux.do" + avatarPath.replace("{size}", "128"),
    });
    expect(needsEmail).not.toHaveBeenCalled();
    expect(fetch).toHaveBeenNthCalledWith(1, origin + "/oauth2/token", expect.objectContaining({
      method: "POST", redirect: "error", cache: "no-store",
    }));
    expect(Object.fromEntries(fetch.mock.calls[0]![1]!.body as URLSearchParams)).toEqual({
      grant_type: "authorization_code", client_id: options.clientId, client_secret: options.clientSecret,
      code: "fixture-code", redirect_uri: options.redirectUri, code_verifier: verifier,
    });
    expect(fetch).toHaveBeenNthCalledWith(2, origin + "/api/user", expect.objectContaining({
      headers: expect.objectContaining({ authorization: "Bearer " + token }),
      redirect: "error", cache: "no-store",
    }));
  });

  it.each([{ id: 0 }, { id: 9007199254740992 }, { id: "03107" }, { active: false }, { active: null }])(
    "rejects a profile with invalid or inactive identity %o", async profile => {
      const { provider } = fixture(profile);
      await expect(provider.exchangeIdentity("fixture-code", verifier, async () => false)).rejects.toMatchObject({ code: "OAUTH_PROVIDER_FAILED" });
    },
  );

  it("keeps approved avatar hosts and falls back to the forum username", async () => {
    const { provider } = fixture({ avatar_template: "//attacker.example.test/image.png", name: " ",
      avatar_url: "https://cdn3.linux.do" + avatarPath });
    await expect(provider.exchangeIdentity("fixture-code", verifier, async () => false)).resolves.toEqual({
      subject: "3107", displayName: "fixture", email: null, avatarUrl: "https://cdn3.linux.do" + avatarPath.replace("{size}", "128"),
    });
  });
});
