import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../src/app.js";
import { ApiError } from "../src/errors.js";

const config = () => ({ endpoint: "https://fixture.example/chat/completions", apiKey: "fixture-secret",
  model: "fixture-default", label: "Fixture", tokenField: "max_tokens" as const, timeoutMs: 5000 });
const payload = { messages: [{ role: "user", content: "hello" }], trial: { device: "A".repeat(43), token: "synthetic-token" } };

describe("trial chat route", () => {
  it("authorizes explicit anonymous trial requests and sends only the server default model upstream", async () => {
    const authorize = vi.fn(async () => undefined);
    const upstream = vi.fn(async () => new Response('data: [DONE]\n\n', { headers: { "content-type": "text/event-stream" } }));
    const app = await buildServer({ trialGuard: { authorize }, chatConfig: config, chatFetch: upstream as typeof fetch });
    try {
      const response = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", payload, remoteAddress: "198.51.100.8" });
      expect(response.statusCode).toBe(200);
      expect(authorize).toHaveBeenCalledExactlyOnceWith({ ...payload.trial, ip: "198.51.100.8", signal: expect.any(AbortSignal) });
      const init = (upstream.mock.calls[0] as unknown as [string, RequestInit])[1];
      const sent = JSON.parse(String(init.body));
      expect(sent.model).toBe("fixture-default");
      expect(sent.trial).toBeUndefined();
      expect(sent.messages).toEqual(payload.messages);
    } finally { await app.close(); }
  });

  it("never treats a bad bearer token, malformed trial or selected model as an anonymous request", async () => {
    const authorize = vi.fn(async () => undefined), upstream = vi.fn();
    const app = await buildServer({ trialGuard: { authorize }, chatConfig: config, chatFetch: upstream as typeof fetch });
    try {
      const send = (value: Record<string, unknown>, headers?: Record<string, string>) => app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", payload: value, headers });
      expect((await send(payload, { authorization: "Bearer invalid" })).statusCode).toBe(401);
      expect((await send({ ...payload, model: "other-model" })).statusCode).toBe(400);
      expect((await send({ ...payload, trial: { ...payload.trial, extra: true } })).statusCode).toBe(400);
      expect((await send({ messages: payload.messages })).statusCode).toBe(401);
      expect(authorize).not.toHaveBeenCalled();
      expect(upstream).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });

  it("fails closed on verification and quota errors and hides internal errors", async () => {
    let failure: unknown = new ApiError(403, "AI_TRIAL_VERIFICATION_FAILED", "请重新验证");
    const authorize = vi.fn(async () => { throw failure; }), upstream = vi.fn();
    const app = await buildServer({ trialGuard: { authorize }, chatConfig: config, chatFetch: upstream as typeof fetch });
    try {
      const send = () => app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", payload });
      expect((await send()).json().code).toBe("AI_TRIAL_VERIFICATION_FAILED");
      failure = new ApiError(429, "AI_TRIAL_LIMIT_EXCEEDED", "试用已用完");
      expect((await send()).json().code).toBe("AI_TRIAL_LIMIT_EXCEEDED");
      failure = new Error("synthetic sensitive database failure");
      const response = await send();
      expect(response.statusCode).toBe(503);
      expect(response.json().code).toBe("AI_TRIAL_UNAVAILABLE");
      expect(response.body).not.toContain("synthetic sensitive");
      expect(upstream).not.toHaveBeenCalled();
    } finally { await app.close(); }
  });

  it("does not silently enable trials when the server guard is absent", async () => {
    const app = await buildServer({ chatConfig: config });
    try {
      const response = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", payload });
      expect(response.statusCode).toBe(503);
      expect(response.json().code).toBe("AI_TRIAL_UNAVAILABLE");
    } finally { await app.close(); }
  });

  it("reserves capacity for signed-in users while limiting anonymous requests and releases it afterward", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const authorize = vi.fn(async () => { await gate; });
    const upstream = vi.fn(async () => new Response('data: [DONE]\n\n', { headers: { "content-type": "text/event-stream" } }));
    const app = await buildServer({ trialGuard: { authorize }, chatConfig: config, chatFetch: upstream as typeof fetch });
    let first: Promise<Awaited<ReturnType<typeof app.inject>>> | undefined;
    try {
      const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
        { email: "trial-concurrency@example.test", password: "Synthetic-42!", displayName: "Test" } });
      const headers = { authorization: `Bearer ${registration.json().accessToken}` };
      first = Promise.resolve(app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", payload }));
      await vi.waitFor(() => expect(authorize).toHaveBeenCalledTimes(1));
      const second = await Promise.race([
        Promise.resolve(app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", payload })),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 500)),
      ]);
      expect(second?.statusCode).toBe(429);
      expect(authorize).toHaveBeenCalledTimes(1);
      const signedIn = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", headers, payload: { messages: payload.messages } });
      expect(signedIn.statusCode).toBe(200);
      release();
      expect((await first).statusCode).toBe(200);
      expect((await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", payload })).statusCode).toBe(200);
    } finally { release(); await first?.catch(() => undefined); await app.close(); }
  });

  it("limits anonymous input and output without changing signed-in budgets", async () => {
    const authorize = vi.fn(async () => undefined);
    const upstream = vi.fn(async () => new Response('data: [DONE]\n\n', { headers: { "content-type": "text/event-stream" } }));
    const app = await buildServer({ trialGuard: { authorize }, chatConfig: config, chatFetch: upstream as typeof fetch });
    try {
      const tooLong = { ...payload, messages: [{ role: "user", content: "a".repeat(64_001) }] };
      const rejected = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", payload: tooLong });
      expect(rejected.statusCode).toBe(400);
      expect(authorize).not.toHaveBeenCalled();
      expect(upstream).not.toHaveBeenCalled();
      const accepted = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", payload });
      expect(accepted.statusCode).toBe(200);
      const trialBody = JSON.parse(String((upstream.mock.calls[0] as unknown as [string, RequestInit])[1].body));
      expect(trialBody.max_tokens).toBe(1024);
      const registration = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload:
        { email: "trial-budget@example.test", password: "Synthetic-42!", displayName: "Test" } });
      const headers = { authorization: `Bearer ${registration.json().accessToken}` };
      const signedIn = await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream", headers, payload: { messages: tooLong.messages } });
      expect(signedIn.statusCode).toBe(200);
      const memberBody = JSON.parse(String((upstream.mock.calls[1] as unknown as [string, RequestInit])[1].body));
      expect(memberBody.max_tokens).toBe(2048);
    } finally { await app.close(); }
  });
});
