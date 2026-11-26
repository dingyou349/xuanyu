import { describe, expect, it, vi } from "vitest";
import { createTrialGuard, createTurnstileVerifier, normalizeTrialNetwork } from "../src/ai/trial.js";

const secret = "synthetic-turnstile-secret";
const verified = { success: true, hostname: "xuanyu.app", action: "ai_trial" };

describe("anonymous trial verification", () => {
  it("validates the single-use token with Cloudflare and the actual visitor address", async () => {
    const request = vi.fn(async () => new Response(JSON.stringify(verified), { status: 200 }));
    const verify = createTurnstileVerifier({ secret, hostnames: ["xuanyu.app"], fetch: request as typeof fetch });
    await verify("synthetic-token", "198.51.100.40");
    expect(request).toHaveBeenCalledOnce();
    const [url, init] = request.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
    const body = new URLSearchParams(init.body as string);
    expect(body.get("secret")).toBe(secret);
    expect(body.get("response")).toBe("synthetic-token");
    expect(body.get("remoteip")).toBe("198.51.100.40");
  });

  it.each([
    { ...verified, success: false },
    { ...verified, hostname: "attacker.example" },
    { ...verified, action: "other" },
    { ...verified, hostname: undefined },
  ])("rejects a failed, wrong-host or wrong-action challenge", async (payload) => {
    const verify = createTurnstileVerifier({ secret, hostnames: ["xuanyu.app"],
      fetch: (async () => new Response(JSON.stringify(payload))) as typeof fetch });
    await expect(verify("synthetic-token", "198.51.100.40")).rejects.toMatchObject({ code: "AI_TRIAL_VERIFICATION_FAILED" });
  });

  it("fails closed on malformed tokens, network errors and non-JSON responses", async () => {
    const offline = createTurnstileVerifier({ secret, hostnames: ["xuanyu.app"],
      fetch: (async () => { throw new Error("offline"); }) as typeof fetch });
    await expect(offline("", "198.51.100.40")).rejects.toMatchObject({ code: "AI_TRIAL_VERIFICATION_FAILED" });
    await expect(offline("synthetic-token", "198.51.100.40")).rejects.toMatchObject({ code: "AI_TRIAL_UNAVAILABLE" });
    const bad = createTurnstileVerifier({ secret, hostnames: ["xuanyu.app"],
      fetch: (async () => new Response("not json")) as typeof fetch });
    await expect(bad("synthetic-token", "198.51.100.40")).rejects.toMatchObject({ code: "AI_TRIAL_UNAVAILABLE" });
  });

  it("normalizes mapped IPv4 and IPv6 interface addresses to one network", () => {
    expect(normalizeTrialNetwork("::ffff:192.0.2.9")).toBe("192.0.2.9");
    expect(normalizeTrialNetwork("2001:db8:1234:abcd::1")).toBe(normalizeTrialNetwork("2001:0db8:1234:abcd:9876::2"));
    expect(normalizeTrialNetwork("2001:db8:1234:abcd::1")).not.toBe(normalizeTrialNetwork("2001:db8:1234:abce::1"));
    expect(() => normalizeTrialNetwork("not-an-ip")).toThrow();
  });

  it("does not reserve a trial after the client cancels while verification is pending", async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const verify = vi.fn(async () => { await gate; });
    const reserve = vi.fn(async () => undefined);
    const guard = createTrialGuard({ verify, quota: { reserve } });
    const controller = new AbortController();
    const pending = guard.authorize({ device: "A".repeat(43), token: "synthetic", ip: "198.51.100.1", signal: controller.signal });
    controller.abort();
    release();
    await expect(pending).rejects.toBeDefined();
    expect(reserve).not.toHaveBeenCalled();
  });
});
