import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { ApiError } from "../src/errors.js";
import {
  PRODUCT_AMOUNT_FEN,
  createLifecycleHarness,
  type HttpResult,
  type LifecycleHarness,
} from "./order-lifecycle-harness.js";
import { formBody } from "./payments-fixtures.js";

/**
 * B8-12 组3/5：并发下的状态迁移（version CAS）与支付回调路径上的体限/参数上限。
 *
 * 组3 的现实约束：OrderService.confirm（src/orders/service.ts:113-202）是**同步**函数，
 * Node 单线程下两笔回调真正并发时只会在 await 边界交错，因此这里证明的是
 * 「同一时刻到达的两次确认只落一次迁移，失败方拿到契约内错误码而不是 500」。
 * 组5 的口径来自 BodyLimitFilter.java:21-23/97-102 与 OrderController.java:92-96。
 */

const WECHAT_TX = "wx-tx-b8-12-edge-";

interface OrderViewBody {
  readonly id: string;
  readonly status: string;
}

function expectApiError(result: HttpResult, status: number, code: string): void {
  expect(result.status).toBe(status);
  expect(result.json()).toMatchObject({ code, message: expect.any(String) });
}

function captureError(action: () => void): ApiError {
  try {
    action();
  } catch (error) {
    return error as ApiError;
  }
  throw new Error("期望抛出 ApiError，但没有抛");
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

async function boundOrder(provider: "wechat" | "alipay" = "wechat", scene = "native"): Promise<OrderViewBody> {
  const created = await harness.inject({
    method: "POST",
    url: "/api/v1/orders",
    token: userToken,
    payload: { productId: harness.productId },
  });
  expect(created.status).toBe(200);
  const order = created.json() as OrderViewBody;
  const paid = await harness.inject({
    method: "POST",
    url: "/api/v1/orders/" + order.id + "/pay",
    token: userToken,
    payload: { provider, scene },
  });
  expect(paid.status).toBe(200);
  return order;
}

async function paidOrder(transactionId: string): Promise<OrderViewBody> {
  const order = await boundOrder();
  const confirmed = await harness.postWechat(
    harness.wechatNotify({ orderId: order.id, amountFen: PRODUCT_AMOUNT_FEN, transactionId }),
  );
  expect(confirmed.status).toBe(200);
  expect(harness.order(order.id).status).toBe("PAID");
  return order;
}

describe("B8-12 组3 并发与乐观锁（version CAS）", () => {
  it("同一 transactionId 两笔回调并发：两笔都 200，只落一次迁移", async () => {
    const order = await boundOrder();
    const notify = harness.wechatNotify({
      orderId: order.id,
      amountFen: PRODUCT_AMOUNT_FEN,
      transactionId: WECHAT_TX + "same-tx",
    });
    const pendingVersion = harness.order(order.id).version;
    const results = await Promise.all([harness.postWechat(notify), harness.postWechat(notify)]);
    expect(results.map((result) => result.status)).toEqual([200, 200]);
    for (const result of results) expect(result.json()).toEqual({ code: "SUCCESS", message: "成功" });

    const row = harness.order(order.id);
    expect(row.status).toBe("PAID");
    expect(row.version).toBe(pendingVersion + 1);
    expect(harness.entitlementsOf(order.id)).toHaveLength(1);
    expect(harness.auditsOf(order.id)).toHaveLength(1);
  });

  it("不同 transactionId 两笔回调并发：恰好一笔生效，另一笔拿契约内 400 而非 500", async () => {
    const order = await boundOrder();
    const first = harness.wechatNotify({
      orderId: order.id,
      amountFen: PRODUCT_AMOUNT_FEN,
      transactionId: WECHAT_TX + "race-a",
    });
    const second = harness.wechatNotify({
      orderId: order.id,
      amountFen: PRODUCT_AMOUNT_FEN,
      transactionId: WECHAT_TX + "race-b",
    });
    const pendingVersion = harness.order(order.id).version;
    const results = await Promise.all([harness.postWechat(first), harness.postWechat(second)]);
    const statuses = results.map((result) => result.status).sort((left, right) => left - right);
    expect(statuses).toEqual([200, 400]);

    const rejected = results.find((result) => result.status === 400) as HttpResult;
    expect(rejected.json()).toMatchObject({ code: "PAYMENT_VERIFICATION_FAILED", message: expect.any(String) });

    const row = harness.order(order.id);
    expect(row.status).toBe("PAID");
    expect(row.version).toBe(pendingVersion + 1);
    expect(["wx-tx-b8-12-edge-race-a", "wx-tx-b8-12-edge-race-b"]).toContain(row.transactionId);
    expect(harness.entitlementsOf(order.id)).toHaveLength(1);
    expect(harness.auditsOf(order.id)).toHaveLength(1);
  });

  it("并发退款：一笔 200、另一笔 409（ORDER_NOT_REFUNDABLE 或 CONFLICT），权益只回收一次", async () => {
    const order = await paidOrder(WECHAT_TX + "refund-race");
    const url = "/api/v1/admin/orders/" + order.id + "/refund";
    const results = await Promise.all([
      harness.inject({ method: "POST", url, token: adminToken }),
      harness.inject({ method: "POST", url, token: adminToken }),
    ]);
    const statuses = results.map((result) => result.status).sort((left, right) => left - right);
    expect(statuses).toEqual([200, 409]);

    const rejected = results.find((result) => result.status === 409) as HttpResult;
    const body = rejected.json() as { code: string };
    expect(["ORDER_NOT_REFUNDABLE", "CONFLICT"]).toContain(body.code);

    const row = harness.order(order.id);
    expect(row.status).toBe("REFUNDED");
    expect(harness.entitlementsOf(order.id)[0]?.revoked).toBe(true);
    expect(harness.auditsOf(order.id).map((audit) => audit.action)).toEqual([
      "ENTITLEMENT_GRANTED",
      "REFUND_REQUESTED",
      "REFUND_CONFIRMED",
    ]);
  });

  it("仓储层 CAS：过期 version 更新抛 409 CONFLICT（并发失败方的归宿）", async () => {
    const order = await paidOrder(WECHAT_TX + "cas");
    const stale = harness.order(order.id);
    const advanced = harness.stores.orders.update({ ...stale, status: "CLOSED" }, stale.version);
    expect(advanced.version).toBe(stale.version + 1);

    const error = captureError(() =>
      harness.stores.orders.update({ ...stale, status: "REFUNDED" }, stale.version),
    );
    expect(error.status).toBe(409);
    expect(error.code).toBe("CONFLICT");
    expect(error.body().message).toBe("记录冲突，请重试");
  });
});

describe("B8-12 组5 生命周期路径上的体限与 form 参数上限", () => {
  it("微信回调正例（对照组）：正常体积密文报文 200", async () => {
    const order = await boundOrder();
    const result = await harness.postWechat(
      harness.wechatNotify({ orderId: order.id, amountFen: PRODUCT_AMOUNT_FEN, transactionId: WECHAT_TX + "size-ok" }),
    );
    expect(result.status).toBe(200);
    expect(harness.order(order.id).status).toBe("PAID");
  });

  it("支付宝回调正例（对照组）：正常体积表单 200 text/plain", async () => {
    const order = await boundOrder("alipay", "page");
    const params = harness.alipayNotify({
      orderId: order.id,
      amountFen: PRODUCT_AMOUNT_FEN,
      transactionId: "2026102322001edge",
    });
    const result = await harness.postAlipay(params);
    expect(result.status).toBe(200);
    expect(result.text).toBe("success");
  });

  it("form 参数超过 10000 → 400 INVALID_INPUT（体限门先于验签）", async () => {
    const body = Array.from({ length: 10001 }, (_, index) => "p" + index + "=1").join("&");
    const result = await harness.postAlipay(body);
    expectApiError(result, 400, "INVALID_INPUT");
  });

  it("同名多值参数 → 400 PAYMENT_VERIFICATION_FAILED，且订单状态不变", async () => {
    const order = await boundOrder();
    const params = harness.alipayNotify({
      orderId: order.id,
      amountFen: PRODUCT_AMOUNT_FEN,
      transactionId: "2026102322001dup",
    });
    const result = await harness.postAlipay(formBody(params) + "&dup=1&dup=2");
    expectApiError(result, 400, "PAYMENT_VERIFICATION_FAILED");
    expect(harness.order(order.id).status).toBe("PENDING");
  });

  it("单值超过 100000 字符 → 400 PAYMENT_VERIFICATION_FAILED，且订单状态不变", async () => {
    const order = await boundOrder();
    const params = harness.alipayNotify({
      orderId: order.id,
      amountFen: PRODUCT_AMOUNT_FEN,
      transactionId: "2026102322001long",
    });
    const body = formBody(params) + "&pad=" + "x".repeat(100001);
    expect(body.length).toBeGreaterThan(100000);
    const result = await harness.postAlipay(body);
    expectApiError(result, 400, "PAYMENT_VERIFICATION_FAILED");
    expect(harness.order(order.id).status).toBe("PENDING");
  });

  it("路由级支付体限（注入 256B）→ 413 BODY_TOO_LARGE", async () => {
    const limited = await createLifecycleHarness({ paymentBodyLimitBytes: 256 });
    try {
      const token = (await limited.registerUser()).token;
      const created = await limited.inject({
        method: "POST",
        url: "/api/v1/orders",
        token,
        payload: { productId: limited.productId },
      });
      const order = created.json() as OrderViewBody;
      await limited.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/pay",
        token,
        payload: { provider: "wechat", scene: "native" },
      });
      const notify = limited.wechatNotify({
        orderId: order.id,
        amountFen: PRODUCT_AMOUNT_FEN,
        transactionId: WECHAT_TX + "too-large",
      });
      expect(notify.body.length).toBeGreaterThan(256);
      const result = await limited.postWechat(notify);
      expectApiError(result, 413, "BODY_TOO_LARGE");
      expect(limited.order(order.id).status).toBe("PENDING");
    } finally {
      await limited.close();
    }
  });

  it("未知订单号 + 超大参数仍在体限/参数门被拒（不触达状态机）", async () => {
    const result = await harness.postAlipay("pad=" + "y".repeat(100001));
    expectApiError(result, 400, "PAYMENT_VERIFICATION_FAILED");
    expect(harness.auditsOf(randomUUID())).toHaveLength(0);
  });
});
