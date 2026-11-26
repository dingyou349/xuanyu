import { describe, expect, it, vi } from "vitest";
import { createGoogleProvider, oauthChallenge } from "../src/auth/oauth.js";
import { googleOidcFixture } from "./google-oidc-fixture.js";

const options = {
  clientId: "synthetic-123.apps.googleusercontent.com",
  clientSecret: "synthetic-client-secret",
  redirectUri: "https://accounts.example.test/api/v1/auth/oauth/google/callback",
};
const verifier = Buffer.alloc(32, 45).toString("base64url");
const { jwk, idToken } = googleOidcFixture();

function identity(overrides: Record<string, unknown> = {}, publishedKey = jwk) {
  const fetchMock = vi.fn<typeof fetch>();
  const provider = createGoogleProvider({ ...options, fetch: fetchMock });
  const url = new URL(provider.authorizationUrl("fixture-state", verifier));
  const claims = {
    iss: "https://accounts.google.com", aud: options.clientId, sub: "113871719925474099340",
    nonce: url.searchParams.get("nonce"),
    email: " Fixture@Gmail.COM ", email_verified: true, name: "玄语联调", ...overrides,
  };
  fetchMock.mockResolvedValueOnce(Response.json({ id_token: idToken(claims) }))
    .mockResolvedValueOnce(Response.json({ keys: [publishedKey] }));
  return { provider, fetchMock, url };
}

describe("Google OpenID Connect provider", () => {
  it("uses a one-time nonce and S256 and exchanges only with Google's fixed endpoints", async () => {
    const { provider, fetchMock, url } = identity();
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      client_id: options.clientId, redirect_uri: options.redirectUri, response_type: "code",
      scope: "openid email profile", state: "fixture-state", code_challenge: oauthChallenge(verifier),
      code_challenge_method: "S256",
    });
    expect(url.searchParams.get("nonce")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(url.searchParams.get("nonce")).not.toBe(oauthChallenge(verifier));
    expect(url.href).not.toContain(options.clientSecret);
    await expect(provider.exchangeIdentity("fixture-code", verifier, async () => true)).resolves.toEqual({
      subject: "113871719925474099340", email: "fixture@gmail.com", displayName: "玄语联调",
    });
    expect(fetchMock.mock.calls.map(call => String(call[0]))).toEqual([
      "https://oauth2.googleapis.com/token", "https://www.googleapis.com/oauth2/v3/certs",
    ]);
    expect(fetchMock.mock.calls.every(call => call[1]?.redirect === "error" && call[1]?.cache === "no-store")).toBe(true);
    expect(Object.fromEntries(fetchMock.mock.calls[0]![1]?.body as URLSearchParams)).toMatchObject({
      code: "fixture-code", code_verifier: verifier, redirect_uri: options.redirectUri, grant_type: "authorization_code",
    });
  });

  it.each([
    { aud: "some-other-client" }, { azp: "some-other-client" }, { iss: "https://example.test" },
    { nonce: "not-this-attempt" }, { exp: 1 }, { sub: "" },
  ])("rejects a signed token with invalid login claims %o", async (claims) => {
    const { provider } = identity(claims);
    await expect(provider.exchangeIdentity("fixture-code", verifier, async () => true)).rejects
      .toMatchObject({ status: 502, code: "OAUTH_PROVIDER_FAILED" });
  });

  it("never trusts an ID token signed by an unrelated key", async () => {
    const unrelated = googleOidcFixture().jwk;
    const { provider, fetchMock } = identity({}, { ...jwk, n: unrelated.n });
    await expect(provider.exchangeIdentity("fixture-code", verifier, async () => true)).rejects.toMatchObject({ code: "OAUTH_PROVIDER_FAILED" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    [{ email: "person@example.test" }, null],
    [{ email: "person@example.test", hd: "example.test" }, "person@example.test"],
    [{ email_verified: false }, null],
  ])("uses a verified authoritative email for new accounts %o", async (claims, email) => {
    const { provider } = identity(claims);
    await expect(provider.exchangeIdentity("fixture-code", verifier, async () => true)).resolves.toMatchObject({ email });
  });

  it("can sign in an already linked subject without depending on its email", async () => {
    const { provider } = identity({ email: undefined });
    await expect(provider.exchangeIdentity("fixture-code", verifier, async () => false)).resolves
      .toMatchObject({ subject: "113871719925474099340", email: null });
  });

  it("uses a provider-hosted picture from the verified Google identity", async () => {
    const picture = "https://lh3.googleusercontent.com/a/fixture=s96-c";
    const { provider, fetchMock } = identity({ picture });
    await expect(provider.exchangeIdentity("fixture-code", verifier, async () => false))
      .resolves.toMatchObject({ avatarUrl: picture });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it.each([
    "https://avatar.example.test/avatar.jpg", "http://lh3.googleusercontent.com/a/fixture",
    "https://lh3.googleusercontent.com:8443/a/fixture", "https://user@lh3.googleusercontent.com/a/fixture",
    "https://lh3.googleusercontent.com.example.test/a/fixture", "data:image/svg+xml,fixture",
  ])("ignores an unusable Google picture and preserves the identity", async picture => {
    const { provider } = identity({ picture });
    await expect(provider.exchangeIdentity("fixture-code", verifier, async () => false)).resolves.toEqual({
      subject: "113871719925474099340", email: null, displayName: "玄语联调",
    });
  });
});
