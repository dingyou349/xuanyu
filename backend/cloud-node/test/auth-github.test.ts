import { describe, expect, it, vi } from "vitest";
import { createGitHubProvider, oauthChallenge, oauthProof } from "../src/auth/oauth.js";

const redirectUri = "https://account.example.test/api/v1/auth/github/callback";
const verifier = Buffer.alloc(32, 91).toString("base64url");

describe("GitHub OAuth provider adapter", () => {
  it("accepts canonical loopback HTTP callback configuration only", () => {
    const create = (redirectUri: string) => createGitHubProvider({ clientId: "synthetic-client", clientSecret: "synthetic-secret", redirectUri });
    for (const host of ["127.0.0.1", "[::1]"]) {
      const callback = `http://${host}:18092/api/v1/auth/github/callback`;
      expect(new URL(create(callback).authorizationUrl("synthetic-state", verifier)).searchParams.get("redirect_uri")).toBe(callback);
    }
    for (const host of ["account.example.test", "localhost", "127.1"]) {
      expect(() => create(`http://${host}:18092/api/v1/auth/github/callback`)).toThrow();
    }
  });

  it("uses an independent S256 challenge and rejects non-canonical initiator proof", () => {
    expect(oauthProof(verifier)).toBe(verifier);
    expect(() => oauthProof(verifier.slice(0, -1) + "x")).toThrow();
    expect(() => oauthProof(verifier.slice(1))).toThrow();
    const provider = createGitHubProvider({ clientId: "synthetic-client", clientSecret: "synthetic-secret", redirectUri });
    const url = new URL(provider.authorizationUrl("synthetic-state", verifier));
    expect(url.origin + url.pathname).toBe("https://github.com/login/oauth/authorize");
    expect(Object.fromEntries(url.searchParams)).toMatchObject({ client_id: "synthetic-client", state: "synthetic-state",
      code_challenge: oauthChallenge(verifier), code_challenge_method: "S256", redirect_uri: redirectUri });
    expect(url.searchParams.get("scope")?.split(" ")).toContain("user:email");
    expect(url.href).not.toContain("synthetic-secret");
  });

  it("exchanges on fixed endpoints without redirects and trusts only a verified primary email", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ access_token: "fixture-access", token_type: "bearer" }))
      .mockResolvedValueOnce(Response.json({ id: 42, name: "\ud800星🌟\u0000名", login: "mock-user", email: "untrusted@example.test",
        avatar_url: "https://avatars.githubusercontent.com/u/42?v=4" }))
      .mockResolvedValueOnce(Response.json([
        { email: "secondary@example.test", primary: false, verified: true },
        { email: " PRIMARY@EXAMPLE.TEST ", primary: true, verified: true },
      ]));
    const provider = createGitHubProvider({ clientId: "synthetic-client", clientSecret: "synthetic-secret", redirectUri, fetch: fetchMock });
    const claimed = await provider.exchangeIdentity("synthetic-code", verifier, async () => true);
    expect(claimed).toEqual({ subject: "42", email: "primary@example.test", displayName: "�星🌟 名",
      avatarUrl: "https://avatars.githubusercontent.com/u/42?v=4" });
    expect(fetchMock.mock.calls.map(call => String(call[0]))).toEqual([
      "https://github.com/login/oauth/access_token", "https://api.github.com/user", "https://api.github.com/user/emails",
    ]);
    expect(fetchMock.mock.calls.every(call => call[1]?.redirect === "error" && call[1]?.cache === "no-store")).toBe(true);
    expect(Object.fromEntries(fetchMock.mock.calls[0]![1]?.body as URLSearchParams)).toMatchObject({
      code: "synthetic-code", code_verifier: verifier, redirect_uri: redirectUri,
    });
    expect(new Headers(fetchMock.mock.calls[1]![1]?.headers).get("authorization")).toBe("Bearer fixture-access");
  });

  it("skips email collection for an existing identity and hides provider failures", async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ access_token: "fixture-access", token_type: "bearer" }))
      .mockResolvedValueOnce(Response.json({ id: 42, login: "same-id", email: "changed@example.test", avatar_url: "https://example.test/user.jpg" }))
      .mockResolvedValueOnce(Response.json({ error: "raw-provider-data" }, { status: 400 }));
    const provider = createGitHubProvider({ clientId: "synthetic-client", clientSecret: "synthetic-secret", redirectUri, fetch: fetchMock });
    expect(await provider.exchangeIdentity("synthetic-code", verifier, async () => false)).toEqual({ subject: "42", email: null, displayName: "same-id" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await expect(provider.exchangeIdentity("synthetic-code", verifier, async () => false)).rejects
      .toMatchObject({ status: 502, code: "OAUTH_PROVIDER_FAILED", message: "GitHub 验证暂不可用，请重试" });
  });

  it("cancels oversized streamed replies when Content-Length is absent or incorrect", async () => {
    for (const headers of [undefined, { "content-length": "1" }]) {
      const cancel = vi.fn();
      const encoder = new TextEncoder();
      const chunks = [
        encoder.encode('{"access_token":"fixture-access","token_type":"bearer","padding":"'),
        encoder.encode("x".repeat(128 * 1024)), encoder.encode('"}'),
      ];
      const response = new Response(new ReadableStream({
        pull(controller) {
          const chunk = chunks.shift();
          if (chunk) controller.enqueue(chunk);
          else controller.close();
        },
        cancel,
      }), { headers });
      const fetchMock = vi.fn<typeof fetch>().mockResolvedValueOnce(response).mockResolvedValueOnce(Response.json({ id: 42 }));
      const provider = createGitHubProvider({ clientId: "synthetic-client", clientSecret: "synthetic-secret", redirectUri, fetch: fetchMock });
      await expect(provider.exchangeIdentity("synthetic-code", verifier, async () => false).then(result => result.subject))
        .rejects.toMatchObject({ code: "OAUTH_PROVIDER_FAILED" });
      expect(cancel).toHaveBeenCalledTimes(1);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    }
  });
});
