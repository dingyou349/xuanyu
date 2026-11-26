import { Readable } from "node:stream";

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";

import {
  createPaymentServer,
  findParityCase,
  loadParityFixtures,
  paymentsSettingsFor,
  signWechat,
  wechatHeaders,
  type LoadedParityFixtures,
  type PaymentTestServer,
} from "./payments-fixtures.js";

import { ConfigError } from "../src/config.js";
import {
  DEFAULT_PAYMENT_BODY_LIMIT_BYTES,
  MAX_PAYMENT_BODY_LIMIT_BYTES,
  MIN_PAYMENT_BODY_LIMIT_BYTES,
  PAYMENT_BODY_LIMIT_ENV,
  resolvePaymentBodyLimitBytes,
} from "../src/lib/paymentBodyLimit.js";

/**
 * B8-2 验收：回调体限 256KiB 必须"先限长、后验签"（设计文档 §9.2/§19；Spring 侧 BodyLimitFilter）。
 * 关键判据：300KiB 且**签名合法 + 配置完整**仍返回 413 —— 若先验签则会 200，故 413 只能由限长产生。
 */

const NOTIFY_URL = "/api/v1/payments/wechat/notify";
const BODY_LIMIT = 256 * 1024;
const OVERSIZE = 300 * 1024;
const TOO_LARGE = { code: "BODY_TOO_LARGE", message: "请求体过大" };

describe("B8-2 回调体限：256KiB 先于验签", () => {
  let loaded: LoadedParityFixtures;
  let configuredServer: PaymentTestServer;
  let unconfiguredServer: PaymentTestServer;

  function paddedCaseBody(bytes: number): { body: string; headers: Record<string, string> } {
    const base = findParityCase(loaded.fixtures.cases, "wechat-transaction-ok");
    const original = base.body ?? "";
    const body = original + " ".repeat(bytes - original.length);
    const timestamp = String(loaded.fixtures.meta.nowSeconds);
    const nonce = "parity-nonce-0001";
    const signature = signWechat(loaded.fixtures, timestamp, nonce, body);
    const serial = loaded.fixtures.config.wechat["platform-serial"] ?? "";
    return { body, headers: wechatHeaders(timestamp, nonce, serial, signature) };
  }

  beforeAll(async () => {
    loaded = await loadParityFixtures();
    configuredServer = await createPaymentServer({
      settings: paymentsSettingsFor(loaded),
      nowSeconds: loaded.fixtures.meta.nowSeconds,
    });
    unconfiguredServer = await createPaymentServer({
      settings: paymentsSettingsFor(loaded, { wechat: { "merchant-id": "" } }),
      nowSeconds: loaded.fixtures.meta.nowSeconds,
    });
  });

  afterAll(async () => {
    await configuredServer.close();
    await unconfiguredServer.close();
    loaded.cleanup();
  });

  it("300KiB + 合法签名 + 完整配置 → 413（若先验签会 200，坐实限长在前）", async () => {
    const { body, headers } = paddedCaseBody(OVERSIZE);
    expect(body.length).toBeGreaterThan(BODY_LIMIT);
    configuredServer.sink.reset();
    const response = await configuredServer.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/json", ...headers },
      payload: body,
    });
    expect(response.statusCode).toBe(413);
    expect(response.headers["content-type"]).toContain("application/json");
    expect(response.json()).toEqual(TOO_LARGE);
    expect(configuredServer.sink.confirmations).toHaveLength(0);
  });

  it("300KiB + 缺配置 → 413 而不是 503（限长先于 require 配置判定）", async () => {
    const { body, headers } = paddedCaseBody(OVERSIZE);
    const response = await unconfiguredServer.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/json", ...headers },
      payload: body,
    });
    expect(response.statusCode).toBe(413);
    expect(response.json()).toEqual(TOO_LARGE);
  });

  it("chunked 传输（无 Content-Length）同样受 256KiB 限制 → 413", async () => {
    const { body, headers } = paddedCaseBody(OVERSIZE);
    configuredServer.sink.reset();
    const response = await configuredServer.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/json", ...headers },
      payload: Readable.from([Buffer.from(body, "utf8")]),
    });
    expect(response.statusCode).toBe(413);
    expect(response.json()).toEqual(TOO_LARGE);
    expect(configuredServer.sink.confirmations).toHaveLength(0);
  });

  it("限长不误伤：200KiB 合法回调 → 200 且 sink 收到确认", async () => {
    const { body, headers } = paddedCaseBody(200 * 1024);
    expect(body.length).toBeLessThan(BODY_LIMIT);
    configuredServer.sink.reset();
    const response = await configuredServer.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/json", ...headers },
      payload: body,
    });
    expect(response.statusCode).toBe(200);
    expect(configuredServer.sink.confirmations).toHaveLength(1);
  });

  it("三种 content-type 都能拿到原始字节：json / text/plain / form 各一次 → 200", async () => {
    const base = findParityCase(loaded.fixtures.cases, "wechat-transaction-ok");
    for (const contentType of [
      "application/json",
      "text/plain",
      "application/x-www-form-urlencoded",
    ]) {
      configuredServer.sink.reset();
      const response = await configuredServer.app.inject({
        method: "POST",
        url: NOTIFY_URL,
        headers: { "content-type": contentType, ...(base.headers ?? {}) },
        payload: base.body ?? "",
      });
      expect(response.statusCode, contentType).toBe(200);
      expect(configuredServer.sink.confirmations, contentType).toHaveLength(1);
    }
  });

  it("256KiB 体限只作用于回调路由：300KiB 打到其它契约端点不会被 413（全局 8MiB 不变）", async () => {
    const payload = JSON.stringify({ blob: "x".repeat(OVERSIZE) });
    const response = await configuredServer.app.inject({
      method: "POST",
      url: "/api/v1/orders",
      headers: { "content-type": "application/json" },
      payload,
    });
    // 该端点随 B8-3 演进而变（501 桩 → 鉴权/业务实现），故只断言"没被回调的 256KiB 路由级体限误伤"，
    // 而不绑定具体状态码（B8-3 接管后从 501 变 401 属于正常演进，不是本用例要守的性质）。
    expect(response.statusCode).not.toBe(413);
    expect(response.json()).not.toEqual(TOO_LARGE);
  });
});

describe("B8-2b 硬化 1：回调体限可由 HOROSA_PAYMENT_BODY_LIMIT_BYTES 覆盖", () => {
  const ENV_KEY = PAYMENT_BODY_LIMIT_ENV;
  let loaded: LoadedParityFixtures;
  let previousEnv: string | undefined;
  const servers: PaymentTestServer[] = [];

  function paddedBody(bytes: number): { body: string; headers: Record<string, string> } {
    const base = findParityCase(loaded.fixtures.cases, "wechat-transaction-ok");
    const original = base.body ?? "";
    const body = original + " ".repeat(Math.max(0, bytes - original.length));
    const timestamp = String(loaded.fixtures.meta.nowSeconds);
    const nonce = "parity-nonce-0002";
    const serial = loaded.fixtures.config.wechat["platform-serial"] ?? "";
    const signature = signWechat(loaded.fixtures, timestamp, nonce, body);
    return { body, headers: wechatHeaders(timestamp, nonce, serial, signature) };
  }

  async function serverFromProcessEnv(): Promise<PaymentTestServer> {
    const server = await createPaymentServer({
      settings: paymentsSettingsFor(loaded),
      nowSeconds: loaded.fixtures.meta.nowSeconds,
    });
    servers.push(server);
    return server;
  }

  beforeAll(async () => {
    loaded = await loadParityFixtures();
    previousEnv = process.env[ENV_KEY];
    delete process.env[ENV_KEY];
  });

  afterEach(() => {
    if (previousEnv === undefined) delete process.env[ENV_KEY];
    else process.env[ENV_KEY] = previousEnv;
  });

  afterAll(async () => {
    for (const server of servers) await server.close();
    if (previousEnv === undefined) delete process.env[ENV_KEY];
    else process.env[ENV_KEY] = previousEnv;
    loaded.cleanup();
  });

  it("解析口径：缺省 262144；合法值原样；数字串非法/越界抛 ConfigError（启动即失败）", () => {
    expect(DEFAULT_PAYMENT_BODY_LIMIT_BYTES).toBe(256 * 1024);
    expect(resolvePaymentBodyLimitBytes({})).toBe(DEFAULT_PAYMENT_BODY_LIMIT_BYTES);
    expect(resolvePaymentBodyLimitBytes({ [ENV_KEY]: "4096" })).toBe(4096);
    expect(resolvePaymentBodyLimitBytes({ [ENV_KEY]: " 8192 " })).toBe(8192);
    for (const value of ["abc", "0", String(MIN_PAYMENT_BODY_LIMIT_BYTES - 1), "1023.5", String(MAX_PAYMENT_BODY_LIMIT_BYTES + 1)]) {
      expect(() => resolvePaymentBodyLimitBytes({ [ENV_KEY]: value }), value).toThrowError(ConfigError);
    }
  });

  it("环境变量非法 → buildServer 启动即抛（不是等第一个回调才报错）", async () => {
    process.env[ENV_KEY] = "not-a-number";
    await expect(serverFromProcessEnv()).rejects.toThrowError(ConfigError);
    process.env[ENV_KEY] = "512";
    await expect(serverFromProcessEnv()).rejects.toThrowError(new RegExp(ENV_KEY));
  });

  it("覆盖为 4KiB：8KiB + 合法签名 → 413 且 sink 0（限长仍先于验签）", async () => {
    process.env[ENV_KEY] = "4096";
    const server = await serverFromProcessEnv();
    const { body, headers } = paddedBody(8192);
    server.sink.reset();
    const response = await server.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/json", ...headers },
      payload: body,
    });
    expect(response.statusCode).toBe(413);
    expect(response.json()).toEqual(TOO_LARGE);
    expect(server.sink.confirmations).toHaveLength(0);
  });

  it("覆盖为 4KiB 不误伤：2KiB 合法回调 → 200 且 sink 收到确认", async () => {
    process.env[ENV_KEY] = "4096";
    const server = await serverFromProcessEnv();
    const { body, headers } = paddedBody(2048);
    server.sink.reset();
    const response = await server.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/json", ...headers },
      payload: body,
    });
    expect(response.statusCode).toBe(200);
    expect(server.sink.confirmations).toHaveLength(1);
  });

  it("环境变量缺省时仍按默认 256KiB 生效：300KiB → 413（与 B8-2 口径一致）", async () => {
    delete process.env[ENV_KEY];
    const server = await serverFromProcessEnv();
    const { body, headers } = paddedBody(OVERSIZE);
    server.sink.reset();
    const response = await server.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/json", ...headers },
      payload: body,
    });
    expect(response.statusCode).toBe(413);
    expect(response.json()).toEqual(TOO_LARGE);
    expect(server.sink.confirmations).toHaveLength(0);
  });
});
