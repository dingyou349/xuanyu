import { describe, expect, it, vi } from "vitest";

import { buildServer } from "../src/app.js";
import { ApiError } from "../src/errors.js";

const configuration = () => ({ endpoint: "https://fixture.example/chat/completions", apiKey: "fixture-secret",
  model: "fixture-model", label: "Fixture", tokenField: "max_tokens" as const, timeoutMs: 5000 });

describe("server chat request quota", () => {
  it("reserves for the authenticated owner only after input and configuration validation", async () => {
    const reserve = vi.fn(async (_owner: string) => undefined);
    const upstream = vi.fn(async () => new Response('data: [DONE]\n\n',
      { headers: { "content-type": "text/event-stream" } }));
    let configured = true;
    const app = await buildServer({ chatQuota: { reserve }, chatConfig: () => configured ? configuration() : null,
      chatFetch: upstream as typeof fetch });
    try {
      const body = { messages: [{ role: "user", content: "hello" }] };
      expect((await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", payload: body })).statusCode).toBe(401);
      const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
        { email: "quota-order@example.test", password: "Synthetic-42!", displayName: "Test" } });
      expect(registration.statusCode).toBe(200);
      const { accessToken, user } = registration.json();
      const headers = { authorization: `Bearer ${accessToken}` };
      expect((await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", headers,
        payload: { ...body, endpoint: "https://untrusted.example" } })).statusCode).toBe(400);
      configured = false;
      expect((await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", headers, payload: body })).statusCode).toBe(503);
      expect(reserve).not.toHaveBeenCalled();
      configured = true;
      const response = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", headers, payload: body });
      expect(response.statusCode).toBe(200);
      expect(reserve).toHaveBeenCalledExactlyOnceWith(user.id);
      expect(upstream).toHaveBeenCalledOnce();
    } finally { await app.close(); }
  });

  it("fails closed on exhausted or unavailable quota, without consuming upstream capacity", async () => {
    let failure: unknown = new ApiError(429, "AI_DAILY_QUOTA_EXCEEDED", "今日模型使用次数已达上限");
    const reserve = vi.fn(async () => { if (failure) throw failure; });
    const upstream = vi.fn(async () => new Response('data: [DONE]\n\n',
      { headers: { "content-type": "text/event-stream" } }));
    const app = await buildServer({ chatQuota: { reserve }, chatConfig: configuration, chatFetch: upstream as typeof fetch });
    try {
      const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
        { email: "quota-failure@example.test", password: "Synthetic-42!", displayName: "Test" } });
      const request = { method: "POST" as const, url: "/api/v1/ai/chat/stream",
        headers: { authorization: `Bearer ${registration.json().accessToken}` },
        payload: { messages: [{ role: "user", content: "hello" }] } };
      const limited = await app.inject(request);
      expect(limited.statusCode).toBe(429);
      expect(limited.json().code).toBe("AI_DAILY_QUOTA_EXCEEDED");
      failure = new Error("sensitive database detail");
      const unavailable = await app.inject(request);
      expect(unavailable.statusCode).toBe(503);
      expect(unavailable.json().code).toBe("AI_QUOTA_UNAVAILABLE");
      expect(unavailable.body).not.toContain("sensitive database detail");
      expect(upstream).not.toHaveBeenCalled();
      failure = null;
      expect((await app.inject(request)).statusCode).toBe(200);
      expect(upstream).toHaveBeenCalledOnce();
    } finally { await app.close(); }
  });
});
