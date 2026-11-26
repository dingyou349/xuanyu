import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createPaymentServer,
  dashed,
  findParityCase,
  formBody,
  loadParityFixtures,
  paymentsSettingsFor,
  type LoadedParityFixtures,
  type ParityCase,
  type PaymentTestServer,
} from "./payments-fixtures.js";

/**
 * B8-2 验收：支付宝异步通知 12 例逐条对拍 scripts/payment-parity/fixtures.mjs。
 * wire 形态对齐 OrderController.java:88-99：form 参数（query + urlencoded body 合并）→ RSA2 验签 → 返回纯文本 success。
 */

const NOTIFY_URL = "/api/v1/payments/alipay/notify";
const SUCCESS_TEXT = "success";
const VERIFICATION_FAILED = {
  code: "PAYMENT_VERIFICATION_FAILED",
  message: "渠道确认信息不匹配或签名无效",
};
const NOT_CONFIGURED = { code: "PAYMENT_NOT_CONFIGURED", message: "商户支付未配置" };

function isConfigMissing(parityCase: ParityCase): boolean {
  const patch = parityCase.configPatch?.alipay ?? {};
  return Object.values(patch).some((value) => value.trim() === "");
}

describe("B8-2 支付宝异步通知：12 例逐条对拍", () => {
  let loaded: LoadedParityFixtures;
  let cases: readonly ParityCase[];
  const servers = new Map<string, PaymentTestServer>();

  async function serverFor(parityCase: ParityCase): Promise<PaymentTestServer> {
    const cacheKey = JSON.stringify(parityCase.configPatch ?? {});
    const existing = servers.get(cacheKey);
    if (existing !== undefined) return existing;
    const settings = paymentsSettingsFor(loaded, parityCase.configPatch);
    const server = await createPaymentServer({
      settings,
      nowSeconds: loaded.fixtures.meta.nowSeconds,
    });
    servers.set(cacheKey, server);
    return server;
  }

  function replay(server: PaymentTestServer, params: Readonly<Record<string, string>>) {
    return server.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: formBody(params),
    });
  }

  beforeAll(async () => {
    loaded = await loadParityFixtures();
    cases = loaded.fixtures.cases.filter((parityCase) => parityCase.provider === "alipay");
  });

  afterAll(async () => {
    for (const server of servers.values()) await server.close();
    loaded.cleanup();
  });

  it("用例集合与对拍基准一致：12 例（4 正例 + 8 反例）", () => {
    expect(cases).toHaveLength(12);
    expect(cases.filter((parityCase) => parityCase.expect === "accepted")).toHaveLength(4);
    expect(cases.filter((parityCase) => parityCase.expect === "rejected")).toHaveLength(8);
  });

  it("逐例重放：状态码、错误体、sink 副作用与 Java 基准一致", async () => {
    for (const parityCase of cases) {
      const server = await serverFor(parityCase);
      server.sink.reset();
      const response = await replay(server, parityCase.params ?? {});

      if (parityCase.expect === "accepted") {
        expect(response.statusCode, parityCase.id).toBe(200);
        expect(response.headers["content-type"], parityCase.id).toContain("text/plain");
        expect(response.body, parityCase.id).toBe(SUCCESS_TEXT);
        expect(server.sink.confirmations, parityCase.id).toHaveLength(1);
        expect(server.sink.confirmations[0]?.provider, parityCase.id).toBe("alipay");
        expect(server.sink.confirmations[0]?.refund, parityCase.id).toBe(false);
        continue;
      }

      expect(server.sink.confirmations, parityCase.id).toHaveLength(0);
      if (isConfigMissing(parityCase)) {
        expect(response.statusCode, parityCase.id).toBe(503);
        expect(response.json(), parityCase.id).toEqual(NOT_CONFIGURED);
      } else {
        expect(response.statusCode, parityCase.id).toBe(400);
        expect(response.json(), parityCase.id).toEqual(VERIFICATION_FAILED);
      }
    }
  });

  it("alipay-ok：Confirmation 逐字段对齐 ProviderGateway.alipayNotice", async () => {
    const parityCase = findParityCase(cases, "alipay-ok");
    const server = await serverFor(parityCase);
    server.sink.reset();
    const response = await replay(server, parityCase.params ?? {});
    expect(response.statusCode).toBe(200);
    expect(server.sink.confirmations[0]).toEqual({
      provider: "alipay",
      orderId: dashed(parityCase.params?.out_trade_no ?? ""),
      transactionId: "2026102222001400000000000001",
      appId: "2021000000000001",
      merchantId: "2088000000000001",
      // 100.00 元 = 10000 分（BigDecimal.movePointRight(2).intValueExact()）
      amountFen: 10000,
      currency: "CNY",
      state: "TRADE_SUCCESS",
      refund: false,
    });
  });

  it("alipay-amount-trailing：total_amount=1.500 → 150 分（intValueExact 语义）", async () => {
    const parityCase = findParityCase(cases, "alipay-amount-trailing");
    const server = await serverFor(parityCase);
    server.sink.reset();
    const response = await replay(server, parityCase.params ?? {});
    expect(response.statusCode).toBe(200);
    expect(server.sink.confirmations[0]?.amountFen).toBe(150);
  });

  it("alipay-currency-missing：currency 缺失 → 兜底 CNY（getOrDefault 语义）", async () => {
    const parityCase = findParityCase(cases, "alipay-currency-missing");
    const server = await serverFor(parityCase);
    server.sink.reset();
    const response = await replay(server, parityCase.params ?? {});
    expect(response.statusCode).toBe(200);
    expect(server.sink.confirmations[0]?.currency).toBe("CNY");
  });

  it("alipay-empty-value-param：空值参数不进 canonical 串（accepted）", async () => {
    const parityCase = findParityCase(cases, "alipay-empty-value-param");
    const server = await serverFor(parityCase);
    server.sink.reset();
    const response = await replay(server, parityCase.params ?? {});
    expect(response.statusCode).toBe(200);
    expect(server.sink.confirmations[0]?.amountFen).toBe(10000);
  });

  it("同名参数多值 → 400（OrderController.java:92-96 的 getParameterMap 语义）", async () => {
    const parityCase = findParityCase(cases, "alipay-ok");
    const server = await serverFor(parityCase);
    server.sink.reset();
    const params = parityCase.params ?? {};
    const response = await server.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: formBody(params) + "&app_id=duplicate",
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual(VERIFICATION_FAILED);
    expect(server.sink.confirmations).toHaveLength(0);
  });

  it("参数走 query 而非 body 同样生效（getParameterMap 合并 query 与 body）", async () => {
    const parityCase = findParityCase(cases, "alipay-ok");
    const server = await serverFor(parityCase);
    server.sink.reset();
    const params = parityCase.params ?? {};
    const response = await server.app.inject({
      method: "POST",
      url: NOTIFY_URL + "?" + formBody(params),
    });
    expect(response.statusCode).toBe(200);
    expect(response.body).toBe(SUCCESS_TEXT);
    expect(server.sink.confirmations[0]?.provider).toBe("alipay");
  });

  it("参数条数门：10001 个参数 → 400 INVALID_INPUT（BodyLimitFilter.java:97-102，先于验签）", async () => {
    const server = await serverFor(findParityCase(cases, "alipay-ok"));
    server.sink.reset();
    const parts: string[] = [];
    for (let index = 0; index < 10001; index += 1) parts.push("p" + index + "=1");
    const response = await server.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: parts.join("&"),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ code: "INVALID_INPUT", message: "请求参数不正确" });
    expect(server.sink.confirmations).toHaveLength(0);
  });

  it("参数条数门边界：恰好 10000 个不被条数门拒绝（继续走到验签路径）", async () => {
    const server = await serverFor(findParityCase(cases, "alipay-ok"));
    server.sink.reset();
    const parts: string[] = [];
    for (let index = 0; index < 10000; index += 1) parts.push("p" + index + "=1");
    const response = await server.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: parts.join("&"),
    });
    // 没有 sign/sign_type → 验签门拒绝，但错误码必须是验签口径，不是条数口径
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual(VERIFICATION_FAILED);
    expect(server.sink.confirmations).toHaveLength(0);
  });

  it("参数条数门先于同名多值门：10001 个同名参数 → INVALID_INPUT（不是 PAYMENT_VERIFICATION_FAILED）", async () => {
    const server = await serverFor(findParityCase(cases, "alipay-ok"));
    server.sink.reset();
    const parts: string[] = [];
    for (let index = 0; index < 10001; index += 1) parts.push("app_id=1");
    const response = await server.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: parts.join("&"),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ code: "INVALID_INPUT", message: "请求参数不正确" });
    expect(server.sink.confirmations).toHaveLength(0);
  });

  it("条数门合计 query 与 body：query 5001 + body 5000 = 10001 → INVALID_INPUT", async () => {
    const server = await serverFor(findParityCase(cases, "alipay-ok"));
    server.sink.reset();
    const queryParts: string[] = [];
    for (let index = 0; index < 5001; index += 1) queryParts.push("q" + index + "=1");
    const bodyParts: string[] = [];
    for (let index = 0; index < 5000; index += 1) bodyParts.push("b" + index + "=1");
    const response = await server.app.inject({
      method: "POST",
      url: NOTIFY_URL + "?" + queryParts.join("&"),
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: bodyParts.join("&"),
    });
    expect(response.statusCode).toBe(400);
    expect(response.json()).toEqual({ code: "INVALID_INPUT", message: "请求参数不正确" });
    expect(server.sink.confirmations).toHaveLength(0);
  });
});
