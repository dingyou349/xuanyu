import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { apiErrors } from "../src/errors.js";
import { formatInstantLikeJava } from "../src/lib/instant.js";
import {
  LIFECYCLE_CLOCK_ISO,
  PRODUCT_AMOUNT_FEN,
  PRODUCT_DURATION_DAYS,
  createLifecycleHarness,
  type HttpResult,
  type LifecycleHarness,
  type WechatNotifyOptions,
} from "./order-lifecycle-harness.js";

/**
 * B8-12 组1/2/4：支付订单端到端生命周期、幂等重放防护、退款边界。
 *
 * 全部走 fastify.inject()（不监听端口、不连真实网关），出站渠道由 order-lifecycle-harness.ts 的
 * StubProviderPort 替换，回调报文由 harness 用「真」平台私钥签名 + AES-256-GCM 加密后投递，
 * 因此这里验证的是**真实 wire 层 + 真实状态机**，不是 mock 状态机。
 *
 * 状态码与错误码真值：docs/contract/openapi.v1.json + backend/cloud-node/src/errors.ts（Spring 口径）。
 */

const STARTED_AT = formatInstantLikeJava(new Date(LIFECYCLE_CLOCK_ISO));
const EXPIRES_AT = formatInstantLikeJava(
  new Date(Date.parse(LIFECYCLE_CLOCK_ISO) + PRODUCT_DURATION_DAYS * 86_400_000),
);
const WECHAT_TX = "wx-tx-b8-12-";
const ALIPAY_TX = "2026102322001";

interface OrderViewBody {
  readonly id: string;
  readonly productId: string;
  readonly productName: string;
  readonly amountFen: number;
  readonly status: string;
  readonly createdAt: string;
}

interface PayBody {
  readonly provider: string;
  readonly scene: string;
  readonly orderId: string;
  readonly payload: unknown;
}

interface EntitlementViewBody {
  readonly id: string;
  readonly orderId: string;
  readonly productId: string;
  readonly startsAt: string;
  readonly expiresAt: string;
}

function expectApiError(result: HttpResult, status: number, code: string): void {
  expect(result.status).toBe(status);
  expect(result.json()).toMatchObject({ code, message: expect.any(String) });
}

async function createOrder(h: LifecycleHarness, token: string): Promise<OrderViewBody> {
  const result = await h.inject({
    method: "POST",
    url: "/api/v1/orders",
    token,
    payload: { productId: h.productId },
  });
  expect(result.status).toBe(200);
  return result.json() as OrderViewBody;
}

async function pay(
  h: LifecycleHarness,
  token: string,
  orderId: string,
  provider: "wechat" | "alipay",
  scene: string,
): Promise<HttpResult> {
  return h.inject({
    method: "POST",
    url: "/api/v1/orders/" + orderId + "/pay",
    token,
    payload: { provider, scene },
  });
}

/** 下单 + 绑定渠道（PENDING + provider），用于回调正/反例 */
async function boundOrder(
  h: LifecycleHarness,
  token: string,
  provider: "wechat" | "alipay",
  scene: string,
): Promise<OrderViewBody> {
  const order = await createOrder(h, token);
  const result = await pay(h, token, order.id, provider, scene);
  expect(result.status).toBe(200);
  return order;
}

async function notifyWechat(
  h: LifecycleHarness,
  orderId: string,
  transactionId: string,
  extra: Partial<WechatNotifyOptions> = {},
): Promise<HttpResult> {
  return h.postWechat(
    h.wechatNotify({ orderId, amountFen: PRODUCT_AMOUNT_FEN, transactionId, ...extra }),
  );
}

async function notifyAlipay(
  h: LifecycleHarness,
  orderId: string,
  transactionId: string,
  patch: Record<string, string> = {},
): Promise<HttpResult> {
  return h.postAlipay(h.alipayNotify({ orderId, amountFen: PRODUCT_AMOUNT_FEN, transactionId, patch }));
}

let harness: LifecycleHarness;
let userToken: string;
let adminToken: string;

beforeAll(async () => {
  harness = await createLifecycleHarness();
  userToken = (await harness.registerUser()).token;
  adminToken = await harness.loginAdmin();
});

afterAll(async () => {
  await harness.close();
});

describe("B8-12 组1 生命周期闭环（下单 → 支付 → 回调 → 权益 → 退款）", () => {
  it("微信：下单 → pay(native) → TRANSACTION.SUCCESS 回调 → PAID + 权益发放 + ENTITLEMENT_GRANTED", async () => {
    const order = await createOrder(harness, userToken);
    expect(order).toEqual({
      id: order.id,
      productId: harness.productId,
      productName: "B8-12 生命周期会员",
      amountFen: PRODUCT_AMOUNT_FEN,
      status: "PENDING",
      createdAt: STARTED_AT,
    });
    expect(order.createdAt).not.toContain(".000Z");

    const paid = await pay(harness, userToken, order.id, "wechat", "native");
    expect(paid.status).toBe(200);
    expect(paid.json() as PayBody).toEqual({
      provider: "wechat",
      scene: "native",
      orderId: order.id,
      payload: { stub: "pay", prepayId: "wx-prepay-stub" },
    });

    const pendingVersion = harness.order(order.id).version;
    const confirmation = await notifyWechat(harness, order.id, WECHAT_TX + "happy");
    expect(confirmation.status).toBe(200);
    expect(confirmation.json()).toEqual({ code: "SUCCESS", message: "成功" });

    const row = harness.order(order.id);
    expect(row.status).toBe("PAID");
    expect(row.provider).toBe("wechat");
    expect(row.transactionId).toBe(WECHAT_TX + "happy");
    // 一次成功确认只推进一次版本（pay 绑定渠道已 +1，确认再 +1）
    expect(row.version).toBe(pendingVersion + 1);
    expect(row.refundRequested).toBe(false);

    const entitlements = harness.entitlementsOf(order.id);
    expect(entitlements).toHaveLength(1);
    expect(formatInstantLikeJava(entitlements[0]!.startsAt)).toBe(STARTED_AT);
    expect(formatInstantLikeJava(entitlements[0]!.expiresAt)).toBe(EXPIRES_AT);
    expect(entitlements[0]?.revoked).toBe(false);
    expect(harness.auditsOf(order.id).map((audit) => audit.action)).toEqual(["ENTITLEMENT_GRANTED"]);
  });

  it("微信：ADMIN 退款 → REFUNDED + 权益回收 + REFUND_REQUESTED/REFUND_CONFIRMED 审计", async () => {
    const order = await boundOrder(harness, userToken, "wechat", "native");
    await notifyWechat(harness, order.id, WECHAT_TX + "refund");

    const refund = await harness.inject({
      method: "POST",
      url: "/api/v1/admin/orders/" + order.id + "/refund",
      token: adminToken,
    });
    expect(refund.status).toBe(200);
    const refundBody = refund.json() as OrderViewBody;
    expect(refundBody.status).toBe("REFUNDED");
    expect(refundBody.id).toBe(order.id);

    const row = harness.order(order.id);
    expect(row.status).toBe("REFUNDED");
    expect(row.refundRequested).toBe(true);
    expect(harness.entitlementsOf(order.id)[0]?.revoked).toBe(true);
    expect(harness.auditsOf(order.id).map((audit) => audit.action)).toEqual([
      "ENTITLEMENT_GRANTED",
      "REFUND_REQUESTED",
      "REFUND_CONFIRMED",
    ]);
    // 退款确认走的是 providers.refund 桩，出站参数必须与订单一致
    const refundCall = harness.providers.calls.filter((call) => call.kind === "refund").at(-1);
    expect(refundCall?.orderId).toBe(order.id);
    expect(refundCall?.amountFen).toBe(PRODUCT_AMOUNT_FEN);
    expect(refundCall?.refundRequested).toBe(true);
  });

  it("支付宝：下单 → pay(page) → TRADE_SUCCESS 回调 → PAID + 权益发放", async () => {
    const order = await createOrder(harness, userToken);
    const paid = await pay(harness, userToken, order.id, "alipay", "page");
    expect(paid.status).toBe(200);
    expect((paid.json() as PayBody).provider).toBe("alipay");

    const confirmation = await notifyAlipay(harness, order.id, ALIPAY_TX + "01");
    expect(confirmation.status).toBe(200);
    expect(confirmation.text).toBe("success");
    expect(String(confirmation.headers["content-type"])).toContain("text/plain");

    const row = harness.order(order.id);
    expect(row.status).toBe("PAID");
    expect(row.transactionId).toBe(ALIPAY_TX + "01");
    expect(harness.entitlementsOf(order.id)).toHaveLength(1);
    expect(harness.auditsOf(order.id).map((audit) => audit.action)).toEqual(["ENTITLEMENT_GRANTED"]);
  });

  it("支付宝：ADMIN 退款 → REFUNDED + 权益回收", async () => {
    const order = await boundOrder(harness, userToken, "alipay", "page");
    await notifyAlipay(harness, order.id, ALIPAY_TX + "02");
    expect(harness.order(order.id).status).toBe("PAID");

    const refund = await harness.inject({
      method: "POST",
      url: "/api/v1/admin/orders/" + order.id + "/refund",
      token: adminToken,
    });
    expect(refund.status).toBe(200);
    expect((refund.json() as OrderViewBody).status).toBe("REFUNDED");
    expect(harness.entitlementsOf(order.id)[0]?.revoked).toBe(true);
    expect(harness.auditsOf(order.id).map((audit) => audit.action)).toEqual([
      "ENTITLEMENT_GRANTED",
      "REFUND_REQUESTED",
      "REFUND_CONFIRMED",
    ]);
  });

  it("退款后 GET /api/v1/me/entitlements 不再返回该权益（revoked 过滤）", async () => {
    const order = await boundOrder(harness, userToken, "wechat", "native");
    await notifyWechat(harness, order.id, WECHAT_TX + "listing");

    const before = await harness.inject({ url: "/api/v1/me/entitlements", token: userToken });
    expect(before.status).toBe(200);
    const beforeList = before.json() as readonly EntitlementViewBody[];
    expect(beforeList.some((item) => item.orderId === order.id)).toBe(true);
    const granted = beforeList.find((item) => item.orderId === order.id) as EntitlementViewBody;
    expect(granted.startsAt).toBe(STARTED_AT);
    expect(granted.expiresAt).toBe(EXPIRES_AT);

    await harness.inject({
      method: "POST",
      url: "/api/v1/admin/orders/" + order.id + "/refund",
      token: adminToken,
    });
    const after = await harness.inject({ url: "/api/v1/me/entitlements", token: userToken });
    const afterList = after.json() as readonly EntitlementViewBody[];
    expect(afterList.some((item) => item.orderId === order.id)).toBe(false);
  });

  it("GET /api/v1/orders/{id} 与 GET /api/v1/orders 反映退款后的状态", async () => {
    const order = await boundOrder(harness, userToken, "wechat", "native");
    await notifyWechat(harness, order.id, WECHAT_TX + "views");
    await harness.inject({
      method: "POST",
      url: "/api/v1/admin/orders/" + order.id + "/refund",
      token: adminToken,
    });

    const one = await harness.inject({ url: "/api/v1/orders/" + order.id, token: userToken });
    expect(one.status).toBe(200);
    expect((one.json() as OrderViewBody).status).toBe("REFUNDED");

    const list = await harness.inject({ url: "/api/v1/orders", token: userToken });
    expect(list.status).toBe(200);
    const rows = list.json() as readonly OrderViewBody[];
    expect(rows.some((row) => row.id === order.id && row.status === "REFUNDED")).toBe(true);
  });

  it("pay 出站桩收到完整调用参数（orderId/provider/amountFen/scene/remoteAddress）", async () => {
    const order = await createOrder(harness, userToken);
    const result = await pay(harness, userToken, order.id, "wechat", "app");
    expect(result.status).toBe(200);
    const call = harness.providers.calls.filter((entry) => entry.kind === "pay").at(-1);
    expect(call).toMatchObject({
      kind: "pay",
      orderId: order.id,
      provider: "wechat",
      amountFen: PRODUCT_AMOUNT_FEN,
      scene: "app",
    });
    expect(call?.remoteAddress).toBe("127.0.0.1");
  });

  it("主动查单 POST /orders/{id}/sync 走渠道同步 → 由 sync 确认落 PAID", async () => {
    const order = await boundOrder(harness, userToken, "wechat", "native");
    const sync = await harness.inject({
      method: "POST",
      url: "/api/v1/orders/" + order.id + "/sync",
      token: userToken,
    });
    expect(sync.status).toBe(200);
    expect((sync.json() as OrderViewBody).status).toBe("PAID");
    expect(harness.order(order.id).status).toBe("PAID");
    expect(harness.providers.calls.some((call) => call.kind === "sync" && call.orderId === order.id)).toBe(true);
    // 同步前订单还没有交易号：查单入参是 null，渠道确认里由 stub 填 "stub-trade-no"
    expect(harness.providers.calls.filter((call) => call.kind === "sync").at(-1)?.transactionId).toBeNull();
    expect(harness.order(order.id).transactionId).toBe("stub-trade-no");
  });

  it("渠道未配置时 pay 返回 503 PAYMENT_NOT_CONFIGURED", async () => {
    const order = await createOrder(harness, userToken);
    harness.providers.requireFailure = apiErrors.paymentNotConfigured();
    try {
      const result = await pay(harness, userToken, order.id, "wechat", "native");
      expectApiError(result, 503, "PAYMENT_NOT_CONFIGURED");
    } finally {
      harness.providers.requireFailure = null;
    }
    expect(harness.order(order.id).status).toBe("PENDING");
  });

  it("已支付订单再次 pay 返回 409 ORDER_NOT_PAYABLE", async () => {
    const order = await boundOrder(harness, userToken, "wechat", "native");
    await notifyWechat(harness, order.id, WECHAT_TX + "repeat-pay");
    expect(harness.order(order.id).status).toBe("PAID");
    expectApiError(await pay(harness, userToken, order.id, "wechat", "native"), 409, "ORDER_NOT_PAYABLE");
  });
});

describe("B8-12 组2 幂等与重放防护", () => {
  it("同一微信回调重放 3 次只生效 1 次（状态/版本/权益/审计均不变）", async () => {
    const order = await boundOrder(harness, userToken, "wechat", "native");
    const notify = harness.wechatNotify({
      orderId: order.id,
      amountFen: PRODUCT_AMOUNT_FEN,
      transactionId: WECHAT_TX + "idem",
    });

    const first = await harness.postWechat(notify);
    expect(first.status).toBe(200);
    expect(first.json()).toEqual({ code: "SUCCESS", message: "成功" });
    const applied = harness.order(order.id);

    for (let replay = 0; replay < 2; replay += 1) {
      const result = await harness.postWechat(notify);
      expect(result.status).toBe(200);
      expect(result.json()).toEqual({ code: "SUCCESS", message: "成功" });
    }

    const row = harness.order(order.id);
    expect(row.status).toBe("PAID");
    // 重放不推进版本、不改交易号、不重复发权益、不重复写审计
    expect(row.version).toBe(applied.version);
    expect(row.transactionId).toBe(applied.transactionId);
    expect(row.transactionId).toBe(WECHAT_TX + "idem");
    expect(harness.entitlementsOf(order.id)).toHaveLength(1);
    expect(harness.auditsOf(order.id)).toHaveLength(1);
  });

  it("同一支付宝回调重放 3 次只生效 1 次（text/plain success）", async () => {
    const order = await boundOrder(harness, userToken, "alipay", "page");
    const params = harness.alipayNotify({
      orderId: order.id,
      amountFen: PRODUCT_AMOUNT_FEN,
      transactionId: ALIPAY_TX + "idem",
    });
    const first = await harness.postAlipay(params);
    expect(first.status).toBe(200);
    expect(first.text).toBe("success");
    const appliedVersion = harness.order(order.id).version;

    for (let replay = 0; replay < 2; replay += 1) {
      const result = await harness.postAlipay(params);
      expect(result.status).toBe(200);
      expect(result.text).toBe("success");
    }
    expect(harness.order(order.id).version).toBe(appliedVersion);
    expect(harness.entitlementsOf(order.id)).toHaveLength(1);
    expect(harness.auditsOf(order.id)).toHaveLength(1);
  });

  it("错金额回调被拒且订单保持 PENDING（无权益、无审计）", async () => {
    const order = await boundOrder(harness, userToken, "wechat", "native");
    const result = await notifyWechat(harness, order.id, WECHAT_TX + "amount", {
      amountFen: PRODUCT_AMOUNT_FEN - 1,
    });
    expectApiError(result, 400, "PAYMENT_VERIFICATION_FAILED");
    const row = harness.order(order.id);
    expect(row.status).toBe("PENDING");
    expect(row.transactionId).toBeNull();
    expect(harness.entitlementsOf(order.id)).toHaveLength(0);
    expect(harness.auditsOf(order.id)).toHaveLength(0);
  });

  it("错商户回调被拒（mchid 与订单绑定渠道不一致）", async () => {
    const order = await boundOrder(harness, userToken, "wechat", "native");
    const result = await notifyWechat(harness, order.id, WECHAT_TX + "merchant", {
      dataPatch: { mchid: "1900000000" },
    });
    expectApiError(result, 400, "PAYMENT_VERIFICATION_FAILED");
    expect(harness.order(order.id).status).toBe("PENDING");
  });

  it("错渠道回调被拒（微信订单收到支付宝回调）", async () => {
    const order = await boundOrder(harness, userToken, "wechat", "native");
    const result = await notifyAlipay(harness, order.id, ALIPAY_TX + "channel");
    expectApiError(result, 400, "PAYMENT_VERIFICATION_FAILED");
    expect(harness.order(order.id).status).toBe("PENDING");
    expect(harness.entitlementsOf(order.id)).toHaveLength(0);
  });

  it("未知 out_trade_no 回调被拒（不存在的订单）", async () => {
    const result = await notifyWechat(harness, randomUUID(), WECHAT_TX + "unknown");
    expectApiError(result, 400, "PAYMENT_VERIFICATION_FAILED");
  });

  it("错币种（USD）回调被拒", async () => {
    const order = await boundOrder(harness, userToken, "wechat", "native");
    const result = await notifyWechat(harness, order.id, WECHAT_TX + "currency", {
      amountCurrency: "USD",
    });
    expectApiError(result, 400, "PAYMENT_VERIFICATION_FAILED");
    expect(harness.order(order.id).status).toBe("PENDING");
  });

  it("交易号跨订单复用被拒（同一 transactionId 不得确认第二笔订单）", async () => {
    const first = await boundOrder(harness, userToken, "wechat", "native");
    const reusedTransaction = WECHAT_TX + "reuse";
    expect((await notifyWechat(harness, first.id, reusedTransaction)).status).toBe(200);
    expect(harness.order(first.id).status).toBe("PAID");

    const second = await boundOrder(harness, userToken, "wechat", "native");
    const result = await notifyWechat(harness, second.id, reusedTransaction);
    expectApiError(result, 400, "PAYMENT_VERIFICATION_FAILED");
    expect(harness.order(second.id).status).toBe("PENDING");
    expect(harness.order(first.id).status).toBe("PAID");
  });
});

describe("B8-12 组4 退款边界", () => {
  it("未支付订单退款 → 409 ORDER_NOT_REFUNDABLE", async () => {
    const order = await createOrder(harness, userToken);
    const result = await harness.inject({
      method: "POST",
      url: "/api/v1/admin/orders/" + order.id + "/refund",
      token: adminToken,
    });
    expectApiError(result, 409, "ORDER_NOT_REFUNDABLE");
    expect(harness.order(order.id).status).toBe("PENDING");
  });

  it("重复退款 → 第二次 409 ORDER_NOT_REFUNDABLE（不重复回收权益）", async () => {
    const order = await boundOrder(harness, userToken, "wechat", "native");
    await notifyWechat(harness, order.id, WECHAT_TX + "double-refund");
    const url = "/api/v1/admin/orders/" + order.id + "/refund";
    expect((await harness.inject({ method: "POST", url, token: adminToken })).status).toBe(200);
    expectApiError(await harness.inject({ method: "POST", url, token: adminToken }), 409, "ORDER_NOT_REFUNDABLE");
    expect(harness.order(order.id).status).toBe("REFUNDED");
    expect(harness.auditsOf(order.id).map((audit) => audit.action)).toEqual([
      "ENTITLEMENT_GRANTED",
      "REFUND_REQUESTED",
      "REFUND_CONFIRMED",
    ]);
  });

  it("超额退款 → 400 PAYMENT_VERIFICATION_FAILED 且订单仍 PAID、退款申请未登记", async () => {
    const order = await boundOrder(harness, userToken, "wechat", "native");
    await notifyWechat(harness, order.id, WECHAT_TX + "over-refund");
    harness.providers.refundResult = {
      provider: "wechat",
      orderId: order.id,
      transactionId: WECHAT_TX + "over-refund",
      appId: harness.settings.wechat.appId,
      merchantId: harness.settings.wechat.merchantId,
      amountFen: PRODUCT_AMOUNT_FEN + 1,
      currency: "CNY",
      state: "SUCCESS",
      refund: true,
    };
    try {
      const result = await harness.inject({
        method: "POST",
        url: "/api/v1/admin/orders/" + order.id + "/refund",
        token: adminToken,
      });
      expectApiError(result, 400, "PAYMENT_VERIFICATION_FAILED");
    } finally {
      harness.providers.refundResult = null;
    }
    const row = harness.order(order.id);
    expect(row.status).toBe("PAID");
    expect(row.refundRequested).toBe(false);
    expect(harness.entitlementsOf(order.id)[0]?.revoked).toBe(false);
    expect(harness.auditsOf(order.id).map((audit) => audit.action)).toEqual(["ENTITLEMENT_GRANTED"]);
  });

  it("普通用户退款 → 403 FORBIDDEN（requireAdmin 前置）", async () => {
    const order = await boundOrder(harness, userToken, "wechat", "native");
    const result = await harness.inject({
      method: "POST",
      url: "/api/v1/admin/orders/" + order.id + "/refund",
      token: userToken,
    });
    expectApiError(result, 403, "FORBIDDEN");
    expect(harness.order(order.id).status).toBe("PENDING");
  });

  it("不存在的订单退款 → 404 NOT_FOUND", async () => {
    const result = await harness.inject({
      method: "POST",
      url: "/api/v1/admin/orders/" + randomUUID() + "/refund",
      token: adminToken,
    });
    expectApiError(result, 404, "NOT_FOUND");
  });
});
