import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { Writable } from "node:stream";
import { buildServer } from "../src/app.js";
import { ApiError } from "../src/errors.js";
import { loadConfig } from "../src/config.js";
import { publicCloudV2Route } from "../../../shared/api/public-cloud-v2.mjs";
import { CLOUD_ARCHIVE_REQUEST_LIMIT_BYTES } from "../../../shared/api/cloud-archive.mjs";

describe("public account and chat boundary", () => {
  it("sets the gateway body limit to the cloud archive write limit", () => {
    const config = readFileSync(new URL("../../../deploy/cloud-account/public-gateway.conf", import.meta.url), "utf8");
    const limits = [...config.matchAll(/^\s*client_max_body_size\s+(\d+)m\s*;/gm)];
    expect(limits.map((limit) => Number(limit[1]) * 1024 * 1024)).toEqual([CLOUD_ARCHIVE_REQUEST_LIMIT_BYTES]);
  });

  it("uses one v2 method and path policy for the proxy and server", async () => {
    const app = await buildServer({ publicApi: true, chatQuota: { reserve: async () => {} },
      authThrottle: { check: async () => {} } });
    try {
      for (const [method, uri, policy, status] of [
        ["POST", "/api/v2/ai/consent", "service", 401],
        ["POST", "/api/v2/orders", "commerce", 503],
        ["POST", "/api/v2/orders/order-id/sync", "commerce", 503],
        ["GET", "/api/v2/admin/console/users", undefined, 404],
        ["DELETE", "/api/v2/orders/order-id", undefined, 404],
      ] as const) {
        expect(publicCloudV2Route(method, uri)).toBe(policy);
        expect((await app.inject({ method, url: uri })).statusCode).toBe(status);
      }
    } finally { await app.close(); }
  });
  it("fails closed if public mode lacks the persistent safeguards", async () => {
    await expect(buildServer({ publicApi: true })).rejects.toThrow(/safeguard/i);
  });

  it("treats production case-insensitively and rejects non-loopback binding", async () => {
    const config = loadConfig({ env: { NODE_ENV: "PRODUCTION", HOST: "0.0.0.0" } });
    expect(config.nodeEnv).toBe("production");
    await expect(buildServer({ config, chatQuota: { reserve: async () => {} }, authThrottle: { check: async () => {} } }))
      .rejects.toThrow(/loopback/i);
  });

  it("blocks legacy model, chart, admin and other non-public routes before their handlers", async () => {
    const forbidden = vi.fn(async () => { throw new Error("must not be called"); });
    const app = await buildServer({ publicApi: true, chatQuota: { reserve: async () => {} },
      authThrottle: { check: async () => {} },
      implemented: { "POST /api/v1/ai/analyses": forbidden } });
    try {
      for (const [method, url] of [
        ["POST", "/api/v1/ai/analyses"], ["GET", "/api/v1/ai/analyses"],
        ["POST", "/api/v1/charts"], ["GET", "/api/v1/admin/users"],
        ["POST", "/api/v1/ai/analyses?query=1"],
      ] as const) {
        expect((await app.inject({ method, url })).statusCode).toBe(404);
      }
      expect(forbidden).not.toHaveBeenCalled();
      expect((await app.inject({ method: "POST", url: "/api/v1/ai/preview",payload:{sourceChartIds:[]} })).statusCode).toBe(401);
      expect((await app.inject({ url: "/api/v1/me" })).statusCode).toBe(401);
      expect((await app.inject({ url: "/api/v1/ai/conversations" })).statusCode).toBe(401);
      expect((await app.inject({ method: "POST", url: "/api/v1/ai/chat/stream" })).statusCode).toBe(401);
    } finally { await app.close(); }
  });

  it("sets public privacy headers on metadata, preflights and rejected requests", async () => {
    const config = loadConfig({ env: { NODE_ENV: "test", HOROSA_CORS_ALLOWED_ORIGINS: "https://xuanyu.app" } });
    const app = await buildServer({ config, publicApi: true, chatQuota: { reserve: async () => {} },
      authThrottle: { check: async () => {} } });
    try {
      for (const [method, url, status] of [
        ["GET", "/api/v1/health", 200], ["GET", "/api/v1/me", 401], ["GET", "/admin", 404],
        ["OPTIONS", "/api/v1/me", 204],
      ] as const) {
        const response = await app.inject({ method, url, headers: {
          origin: "https://xuanyu.app", "access-control-request-method": "GET",
        } });
        expect(response.statusCode).toBe(status);
        expect(response.headers["cache-control"]).toContain("no-store");
        expect(response.headers["referrer-policy"]).toBe("no-referrer");
        expect(response.headers["x-content-type-options"]).toBe("nosniff");
      }
    } finally { await app.close(); }
  });

  it("keeps synthetic request data and unexpected error messages out of public logs", async () => {
    let logged = "";
    const stream = new Writable({ write(chunk, _encoding, done) { logged += String(chunk); done(); } });
    const app = await buildServer({ logger: { level: "info", stream }, publicApi: true,
      chatQuota: { reserve: async () => {} }, authThrottle: { check: async () => {} },
      implemented: { "GET /api/v1/health": async () => { throw new Error("fixture-private-error-body"); } } });
    try {
      const rejected = await app.inject({ url: "/api/v1/health?value=fixture-private-query" });
      expect(rejected.statusCode).toBe(500);
      expect(rejected.body).not.toContain("fixture-private-error-body");
      expect(logged).not.toMatch(/fixture-private-query|fixture-private-error-body/);
      expect(logged).toContain('"statusCode":500');
      expect(logged).toContain('"route":"/api/v1/health"');
    } finally { await app.close(); }
  });

  it("does not expose process-local orders, callbacks, or injected substitutes on the public listener", async () => {
    const spoof = vi.fn(async () => { throw new Error("injected handler must not run"); });
    const sink = vi.fn(async () => {});
    const app = await buildServer({ publicApi:true, chatQuota:{reserve:async()=>{}},authThrottle:{check:async()=>{}},
      paymentSink:{confirm:sink},implemented:{
        "GET /api/v1/products":spoof,"GET /api/v1/orders":spoof,"POST /api/v1/orders":spoof,
        "GET /api/v1/orders/{id}":spoof,"POST /api/v1/orders/{id}/pay":spoof,
        "POST /api/v1/orders/{id}/sync":spoof,"GET /api/v1/me/entitlements":spoof,
        "POST /api/v1/payments/wechat/notify":spoof,"POST /api/v1/payments/alipay/notify":spoof,
      } });
    try {
      for(const [method,url] of [
        ["GET","/api/v1/products"],["GET","/api/v1/orders"],["POST","/api/v1/orders"],
        ["GET","/api/v1/orders/example"],["POST","/api/v1/orders/example/pay"],["POST","/api/v1/orders/example/sync"],
        ["GET","/api/v1/me/entitlements"],["GET","/api/v1/me/memberships"],
        ["POST","/api/v1/payments/wechat/notify"],["POST","/api/v1/payments/alipay/notify"],
        ["GET","/api/v2/products"],["GET","/api/v2/orders"],["POST","/api/v2/orders"],
        ["GET","/api/v2/orders/example"],["POST","/api/v2/orders/example/pay"],
        ["POST","/api/v2/orders/example/sync"],["GET","/api/v2/me/ai-benefits"],
      ] as const) expect((await app.inject({method,url})).statusCode).toBe(503);
      expect(spoof).not.toHaveBeenCalled();expect(sink).not.toHaveBeenCalled();
    } finally {await app.close();}
  });

  it("checks register and login before authentication work and fails closed on storage failure", async () => {
    const check = vi.fn(async () => { throw new Error("database unavailable"); });
    const app = await buildServer({ publicApi: true, chatQuota: { reserve: async () => {} }, authThrottle: { check } });
    try {
      for (const path of ["register", "login", "refresh"]) {
        const response = await app.inject({ method: "POST", url: `/api/v1/auth/${path}`, payload: {} });
        expect(response.statusCode).toBe(503);
        expect(response.json().code).toBe("AUTH_THROTTLE_UNAVAILABLE");
      }
      expect(check).toHaveBeenCalledTimes(3);
    } finally { await app.close(); }
  });

  it("uses the trusted proxy address and normalized login identity for durable limits", async () => {
    const check = vi.fn(async () => { throw new ApiError(429, "AUTH_RATE_LIMITED", "retry later"); });
    const app = await buildServer({ publicApi: true, chatQuota: { reserve: async () => {} }, authThrottle: { check } });
    try {
      const response = await app.inject({ method: "POST", url: "/api/v1/auth/login",
        remoteAddress: "127.0.0.1", headers: { "x-forwarded-for": "203.0.113.10" },
        payload: { email: " Person@Example.Test ", password: "bad" } });
      expect(response.statusCode).toBe(429);
      expect(check).toHaveBeenCalledWith("login", "203.0.113.10", "person@example.test");
    } finally { await app.close(); }
  });
});
