import { afterAll, beforeAll, describe, expect, it } from "vitest";

import {
  createPaymentServer,
  dashed,
  findParityCase,
  loadParityFixtures,
  paymentsSettingsFor,
  type LoadedParityFixtures,
  type ParityCase,
  type PaymentTestServer,
} from "./payments-fixtures.js";

/**
 * B8-2 验收：微信支付 v3 回调 22 例逐条对拍 scripts/payment-parity/fixtures.mjs。
 * 期望结论（accepted / rejected / 503）来自 Java 侧对拍基准，本文件不复制样例内容、不硬编码密文。
 */

const NOTIFY_URL = "/api/v1/payments/wechat/notify";
const SUCCESS_BODY = { code: "SUCCESS", message: "成功" };
const VERIFICATION_FAILED = {
  code: "PAYMENT_VERIFICATION_FAILED",
  message: "渠道确认信息不匹配或签名无效",
};
const NOT_CONFIGURED = { code: "PAYMENT_NOT_CONFIGURED", message: "商户支付未配置" };

function isConfigMissing(parityCase: ParityCase): boolean {
  const patch = parityCase.configPatch?.wechat ?? {};
  return Object.values(patch).some((value) => value.trim() === "");
}

describe("B8-2 微信 v3 回调：22 例逐条对拍", () => {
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

  beforeAll(async () => {
    loaded = await loadParityFixtures();
    cases = loaded.fixtures.cases.filter((parityCase) => parityCase.provider === "wechat");
  });

  afterAll(async () => {
    for (const server of servers.values()) await server.close();
    loaded.cleanup();
  });

  it("用例集合与对拍基准一致：22 例（3 正例 + 19 反例）", () => {
    expect(cases).toHaveLength(22);
    expect(cases.filter((parityCase) => parityCase.expect === "accepted")).toHaveLength(3);
    expect(cases.filter((parityCase) => parityCase.expect === "rejected")).toHaveLength(19);
  });

  it("逐例重放：状态码、错误体、sink 副作用与 Java 基准一致", async () => {
    const replay = cases.map((parityCase) => parityCase.id);
    expect(new Set(replay).size).toBe(replay.length);

    for (const parityCase of cases) {
      const server = await serverFor(parityCase);
      server.sink.reset();
      const response = await server.app.inject({
        method: "POST",
        url: NOTIFY_URL,
        headers: { "content-type": "application/json", ...(parityCase.headers ?? {}) },
        payload: parityCase.body ?? "",
      });

      if (parityCase.expect === "accepted") {
        expect(response.statusCode, parityCase.id).toBe(200);
        expect(response.headers["content-type"], parityCase.id).toContain("application/json");
        expect(response.json(), parityCase.id).toEqual(SUCCESS_BODY);
        expect(server.sink.confirmations, parityCase.id).toHaveLength(1);
        expect(server.sink.confirmations[0]?.provider, parityCase.id).toBe("wechat");
        continue;
      }

      expect(server.sink.confirmations, parityCase.id).toHaveLength(0);
      if (isConfigMissing(parityCase)) {
        expect(response.statusCode, parityCase.id).toBe(503);
        expect(response.json(), parityCase.id).toEqual(NOT_CONFIGURED);
      } else {
        // 逐字对齐 ProviderGateway.invalid()：400 + 同一 code/message
        expect(response.statusCode, parityCase.id).toBe(400);
        expect(response.json(), parityCase.id).toEqual(VERIFICATION_FAILED);
      }
      expect(Object.keys(response.json() as Record<string, unknown>).sort(), parityCase.id).toEqual([
        "code",
        "message",
      ]);
    }
  });

  it("wechat-transaction-ok：Confirmation 逐字段对齐 ProviderGateway.wechatConfirmation", async () => {
    const parityCase = findParityCase(cases, "wechat-transaction-ok");
    const server = await serverFor(parityCase);
    server.sink.reset();
    const response = await server.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/json", ...(parityCase.headers ?? {}) },
      payload: parityCase.body ?? "",
    });
    expect(response.statusCode).toBe(200);
    expect(server.sink.confirmations[0]).toEqual({
      provider: "wechat",
      orderId: dashed(loaded.fixtures.meta.tradeNo),
      transactionId: "4200000000202610220000000001",
      appId: "wxPARITYTEST0001",
      merchantId: "1900000001",
      amountFen: 100,
      currency: "CNY",
      state: "SUCCESS",
      refund: false,
    });
  });

  it("wechat-refund-ok：refund=true，appId 取商户配置（退款报文无 appid 字段）", async () => {
    const parityCase = findParityCase(cases, "wechat-refund-ok");
    const server = await serverFor(parityCase);
    server.sink.reset();
    const response = await server.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/json", ...(parityCase.headers ?? {}) },
      payload: parityCase.body ?? "",
    });
    expect(response.statusCode).toBe(200);
    expect(server.sink.confirmations[0]).toEqual({
      provider: "wechat",
      orderId: dashed(loaded.fixtures.meta.tradeNo),
      transactionId: "4200000000202610220000000001",
      appId: "wxPARITYTEST0001",
      merchantId: "1900000001",
      amountFen: 100,
      currency: "CNY",
      state: "SUCCESS",
      refund: true,
    });
  });

  it("wechat-currency-missing：currency 缺失时确认结果为空串（不是兜底 CNY）", async () => {
    const parityCase = findParityCase(cases, "wechat-currency-missing");
    const server = await serverFor(parityCase);
    server.sink.reset();
    const response = await server.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/json", ...(parityCase.headers ?? {}) },
      payload: parityCase.body ?? "",
    });
    expect(response.statusCode).toBe(200);
    expect(server.sink.confirmations[0]?.currency).toBe("");
    expect(server.sink.confirmations[0]?.amountFen).toBe(100);
  });

  it("微信签名头大小写不敏感（等价 HttpServletRequest.getHeader）", async () => {
    const parityCase = findParityCase(cases, "wechat-transaction-ok");
    const server = await serverFor(parityCase);
    server.sink.reset();
    const lowerCased: Record<string, string> = {};
    for (const [key, value] of Object.entries(parityCase.headers ?? {})) {
      lowerCased[key.toLowerCase()] = value;
    }
    const response = await server.app.inject({
      method: "POST",
      url: NOTIFY_URL,
      headers: { "content-type": "application/json", ...lowerCased },
      payload: parityCase.body ?? "",
    });
    expect(response.statusCode).toBe(200);
    expect(server.sink.confirmations).toHaveLength(1);
  });

  // B8-2b 硬化 3：Jackson asText() 的 digit 保真在 JSON.parse 链路里无法复刻，
  // 显式登记为已知偏差 + 影响面，不放行、不假装通过（详见 src/payments/shared.ts 的 stringField 注释）。
  it.todo(
    "已知偏差：JSON 数字 1.0 经 JSON.parse 变 1，Jackson asText() 为 \"1.0\"（影响面仅限错发成小数的字符串字段，34 例不覆盖）",
  );
});
