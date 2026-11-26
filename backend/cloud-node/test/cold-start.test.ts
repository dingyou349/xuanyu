import { afterEach, describe, expect, it } from "vitest";

import { buildServer } from "../src/app.js";
import { ConfigError, DEFAULT_BODY_LIMIT_BYTES, DEFAULT_HOST, DEFAULT_PORT, loadConfig } from "../src/config.js";
import { createApp, configFromEnv } from "./helpers.js";

/**
 * 验收项 ⑥：cold start 不连网。
 * 断言：buildServer 只装配不监听；整个冷启动 + 首个请求期间不发任何网络请求（stub globalThis.fetch 计数为 0）；
 * 默认配置即可启动（无 DB / 无 core 依赖）。
 */

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
});

describe("冷启动不监听端口（测试全程 fastify.inject）", () => {
  it("buildServer 后 server.listening=false 且 address()=null；inject 之后依旧没监听", async () => {
    const app = await createApp();
    try {
      expect(app.server.listening).toBe(false);
      expect(app.server.address()).toBeNull();
      const response = await app.inject({ method: "GET", url: "/api/v1/health" });
      expect(response.statusCode).toBe(200);
      expect(app.server.listening).toBe(false);
    } finally {
      await app.close();
    }
  });

  it("冷启动 + 请求期间零网络调用（fetch 被替换为抛错桩）", async () => {
    let fetchCalls = 0;
    globalThis.fetch = (() => {
      fetchCalls += 1;
      return Promise.reject(new Error("冷启动期禁止联网"));
    }) as typeof fetch;

    const app = await buildServer();
    try {
      const health = await app.inject({ method: "GET", url: "/api/v1/health" });
      expect(health.statusCode).toBe(200);
      // B8-3c 起 POST /api/v1/orders 已真实实现：默认未鉴权 → 401（同样证明没有联网，
      // 之前这里靠 501 桩证明，501 只是「未实现」而不是「零网络」的直接证据）
      const stubbed = await app.inject({ method: "POST", url: "/api/v1/orders" });
      expect(stubbed.statusCode).toBe(401);
      expect((stubbed.json() as { code: string }).code).toBe("UNAUTHORIZED");
      expect(fetchCalls).toBe(0);
    } finally {
      await app.close();
    }
  });
});

describe("配置默认值与校验（fail fast）", () => {
  it("空环境下默认 127.0.0.1:8091 + 8MiB 体限 + 无 CORS 白名单 + core 未配置", () => {
    const config = configFromEnv();
    expect(config.port).toBe(DEFAULT_PORT);
    expect(config.port).toBe(8091);
    expect(config.host).toBe(DEFAULT_HOST);
    expect(config.host).toBe("127.0.0.1");
    expect(config.bodyLimitBytes).toBe(DEFAULT_BODY_LIMIT_BYTES);
    expect(config.bodyLimitBytes).toBe(8 * 1024 * 1024);
    expect(config.corsOrigins).toEqual([]);
    expect(config.coreConfigured).toBe(false);
    expect(config.coreVersion).toBe("unconfigured");
    expect(config.specPath.endsWith("docs")).toBe(false);
    expect(config.specPath).toContain("openapi.v1.json");
    expect(config.version).not.toBe("");
  });

  it("PORT 优先于 HOROSA_PORT（两者都可覆盖默认 8091）", () => {
    expect(configFromEnv({ PORT: "9123" }).port).toBe(9123);
    expect(configFromEnv({ HOROSA_PORT: "9124" }).port).toBe(9124);
    expect(configFromEnv({ PORT: "9123", HOROSA_PORT: "9124" }).port).toBe(9123);
  });

  it("非法端口 / 体限 → ConfigError（启动即失败，不静默降级）", () => {
    expect(() => configFromEnv({ PORT: "abc" })).toThrow(ConfigError);
    expect(() => configFromEnv({ PORT: "0" })).toThrow(ConfigError);
    expect(() => configFromEnv({ PORT: "70000" })).toThrow(ConfigError);
    expect(() => configFromEnv({ HOROSA_JSON_LIMIT_BYTES: "0" })).toThrow(ConfigError);
  });

  it("CORS 白名单只允许显式 origin（CorsConfig.java:21-43 口径）", () => {
    expect(configFromEnv({ HOROSA_CORS_ALLOWED_ORIGINS: "https://app.example.com,http://127.0.0.1:5173" }).corsOrigins).toEqual([
      "https://app.example.com",
      "http://127.0.0.1:5173",
    ]);
    expect(() => configFromEnv({ HOROSA_CORS_ALLOWED_ORIGINS: "*" })).toThrow(ConfigError);
    expect(() => configFromEnv({ HOROSA_CORS_ALLOWED_ORIGINS: "https://app.example.com/path" })).toThrow(ConfigError);
    expect(() => configFromEnv({ HOROSA_CORS_ALLOWED_ORIGINS: "null" })).toThrow(ConfigError);
    expect(() => configFromEnv({ HOROSA_CORS_ALLOWED_ORIGINS: "notaurl" })).toThrow(ConfigError);
  });

  it("production 下 CORS 只允许 https", () => {
    expect(() =>
      configFromEnv({ NODE_ENV: "production", HOROSA_CORS_ALLOWED_ORIGINS: "http://app.example.com" }),
    ).toThrow(ConfigError);
    expect(
      configFromEnv({ NODE_ENV: "production", HOROSA_CORS_ALLOWED_ORIGINS: "https://app.example.com" }).corsOrigins,
    ).toEqual(["https://app.example.com"]);
  });

  it("loadConfig 与 buildServer 用的是同一份配置（port/host 可注入而不靠环境变量）", async () => {
    const config = loadConfig({ env: { PORT: "9199", HOST: "127.0.0.1" } });
    const app = await buildServer({ config });
    try {
      expect(app.horosa.config.port).toBe(9199);
      expect(app.horosa.config.host).toBe("127.0.0.1");
    } finally {
      await app.close();
    }
  });
});
