import { describe, expect, it } from "vitest";
import { buildServer } from "../src/app.js";
import { loadConfig } from "../src/config.js";

// Keep production origin validation and public routing, while using in-memory
// test accounts and explicit no-op safeguards for these CORS-only cases.
const safeguards = { publicApi: true, chatQuota: { reserve: async () => {} }, authThrottle: { check: async () => {} } };

describe("native app CORS", () => {
  it("accepts explicitly configured Tauri origins without permitting unrelated HTTP origins", async () => {
    const config = loadConfig({ env: { NODE_ENV: "production", HOROSA_CORS_ALLOWED_ORIGINS:
      "tauri://localhost,http://tauri.localhost,https://tauri.localhost" } });
    const app = await buildServer({ config: { ...config, nodeEnv: "test" }, ...safeguards });
    for (const origin of config.corsOrigins) {
      const response = await app.inject({ method: "OPTIONS", url: "/api/v1/ai/conversations",
        headers: { origin, "access-control-request-method": "POST", "access-control-request-headers": "authorization,content-type" } });
      expect(response.headers["access-control-allow-origin"]).toBe(origin);
    }
    const forbidden = await app.inject({ method: "OPTIONS", url: "/api/v1/ai/conversations",
      headers: { origin: "https://untrusted.example", "access-control-request-method": "POST" } });
    expect(forbidden.headers["access-control-allow-origin"]).toBeUndefined();
    expect(() => loadConfig({ env: { NODE_ENV: "production", HOROSA_CORS_ALLOWED_ORIGINS: "http://example.test" } })).toThrow();
    await app.close();
  });

  it("keeps approved CORS headers on streamed chat responses only for allowed origins", async () => {
    const config = loadConfig({ env: { NODE_ENV: "production", HOROSA_CORS_ALLOWED_ORIGINS: "http://tauri.localhost" } });
    const chatConfig = () => ({ endpoint: "https://fixture.example/chat/completions", apiKey: "fixture-secret",
      model: "fixture-model", label: "Fixture", tokenField: "max_tokens" as const, timeoutMs: 5000 });
    const chatFetch: typeof fetch = async () => new Response('data: {"choices":[{"delta":{"content":"ok"}}]}\n\ndata: [DONE]\n\n',
      { headers: { "content-type": "text/event-stream" } });
    const app = await buildServer({ config: { ...config, nodeEnv: "test" }, ...safeguards, chatConfig, chatFetch });
    try {
      const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
        { email: "stream-cors@example.test", password: "Synthetic-42!", displayName: "Test" } });
      expect(registration.statusCode).toBe(200);
      const authorization = `Bearer ${registration.json().accessToken}`;
      for (const origin of ["http://tauri.localhost", "https://untrusted.example"]) {
        const response = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream",
          headers: { origin, authorization }, payload: { messages: [{ role: "user", content: "hello" }] } });
        expect(response.statusCode).toBe(200);
        expect(response.body).toContain("[DONE]");
        expect(response.headers["cache-control"]).toBe("no-store");
        expect(response.headers["referrer-policy"]).toBe("no-referrer");
        expect(response.headers["x-content-type-options"]).toBe("nosniff");
        expect(response.headers["access-control-allow-origin"]).toBe(origin === "http://tauri.localhost" ? origin : undefined);
      }
    } finally { await app.close(); }
  });
});
