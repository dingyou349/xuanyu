import { describe, expect, it } from "vitest";

import { ApiError } from "../src/errors.js";
import { createConfiguredProviderPort } from "../src/orders/providers.js";
import { createOrderRuntime } from "../src/orders/runtime.js";
import { createMemoryOrderStores } from "../src/repos/orders.js";
import type { PaymentsSettings } from "../src/payments/config.js";
import type { Confirmation } from "../src/payments/types.js";

/**
 * B8-3c 装配测试：createOrderRuntime() 产出的 handlers 与 sink 必须同源。
 *
 * 为什么单独测：B8-3b 之前 sink 默认是 NOOP_PAYMENT_SINK，回调确认只进日志；
 * 若 handlers 与 sink 来自两个 runtime 实例（各自 createMemoryOrderStores()），
 * 回调会把订单写进 A 仓储、/orders 读 B 仓储，问题在 HTTP 层表现为「订单永远 PENDING」。
 * 这里断言的是服务层语义（OrderService.java:144-219）：
 * 合法确认 → PAID + 权益 + 审计；重复确认幂等；金额/渠道不匹配 → 400 PAYMENT_VERIFICATION_FAILED。
 */

const SETTINGS: PaymentsSettings = {
  wechat: {
    appId: "wx-test-app",
    merchantId: "mch-test",
    privateKeyPath: "",
    publicKeyPath: "",
    notifyUrl: "https://api.horosa.test/pay/wechat",
    serial: "serial-test",
    platformSerial: "platform-test",
    apiV3Key: "0123456789abcdef0123456789abcdef",
  },
  alipay: {
    appId: "2021000000000000",
    merchantId: "2088000000000000",
    privateKeyPath: "",
    publicKeyPath: "",
    notifyUrl: "https://api.horosa.test/pay/alipay",
    returnUrl: "https://api.horosa.test/pay/return",
  },
};

const NOW = new Date(1761206400123);

function runtimeWithProduct() {
  const stores = createMemoryOrderStores({ now: () => NOW });
  const product = stores.products.insert({
    name: "会员一个月",
    description: "30 天",
    amountFen: 300,
    durationDays: 30,
    enabled: true,
  });
  const runtime = createOrderRuntime({
    stores,
    providers: createConfiguredProviderPort(SETTINGS),
    now: () => NOW,
  });
  const order = runtime.service.create({ userId: "user-1", role: "USER" }, { productId: product.id });
  return { runtime, stores, product, order };
}

/**
 * 生产路径里 provider 由 POST /orders/{id}/pay 写入（OrderService: payOrder → stores.orders.update）；
 * 单测直接推进仓储，避免依赖真实渠道出站（B8-3c outbound 另测）。
 */
function bindProvider(stores: ReturnType<typeof createMemoryOrderStores>, orderId: string, provider: "wechat" | "alipay"): void {
  stores.orders.update({ ...stores.orders.lock(orderId), provider }, stores.orders.lock(orderId).version);
}

function wechatConfirmation(orderId: string, patch: Partial<Confirmation> = {}): Confirmation {
  return {
    provider: "wechat",
    orderId,
    transactionId: "4200000000000000000000000000000001",
    appId: "wx-test-app",
    merchantId: "mch-test",
    amountFen: 300,
    currency: "CNY",
    state: "SUCCESS",
    refund: false,
    ...patch,
  };
}

function catchApiError(fn: () => unknown): ApiError {
  try {
    fn();
  } catch (error) {
    if (error instanceof ApiError) return error;
    throw error;
  }
  throw new Error("期望抛 ApiError，实际没有抛出");
}

describe("createOrderSink：回调确认落到同一个 OrderService", () => {
  it("sink 与 handlers 共享实例（runtime.sink 确认后 runtime.service 立即可见）", () => {
    const { runtime, stores, order } = runtimeWithProduct();
    bindProvider(stores, order.id, "wechat");
    runtime.sink.confirm(wechatConfirmation(order.id));
    expect(runtime.service.getOrder({ userId: "user-1", role: "USER" }, order.id).status).toBe("PAID");
  });

  it("合法确认 → PAID + 授予权益 + ENTITLEMENT_GRANTED 审计（OrderService.java:178-191）", () => {
    const { runtime, stores, order } = runtimeWithProduct();
    bindProvider(stores, order.id, "wechat");
    runtime.sink.confirm(wechatConfirmation(order.id));

    const paid = runtime.service.getOrder({ userId: "user-1", role: "USER" }, order.id);
    expect(paid.status).toBe("PAID");
    // createdAt 走 Instant.toString() 口径：NOW 毫秒非零 → 固定 3 位（不是 toISOString 的 .000Z 场景）
    expect(paid.createdAt).toBe("2025-10-23T08:00:00.123Z");

    const entitlement = stores.entitlements.findByOrderId(order.id);
    expect(entitlement).not.toBeNull();
    expect(entitlement?.revoked).toBe(false);
    expect(entitlement?.startsAt.getTime()).toBe(NOW.getTime());
    expect(entitlement?.expiresAt.getTime()).toBe(NOW.getTime() + 30 * 86_400_000);

    expect(stores.audits.entries().map((row) => row.action)).toEqual(["ENTITLEMENT_GRANTED"]);
  });

  it("重复回调幂等：仍 PAID、权益只有一条、审计不重复（OrderService.java:172-176）", () => {
    const { runtime, stores, order } = runtimeWithProduct();
    bindProvider(stores, order.id, "wechat");
    runtime.sink.confirm(wechatConfirmation(order.id));
    runtime.sink.confirm(wechatConfirmation(order.id));
    runtime.sink.confirm(wechatConfirmation(order.id));

    expect(runtime.service.getOrder({ userId: "user-1", role: "USER" }, order.id).status).toBe("PAID");
    expect(stores.entitlements.listActiveByUser("user-1")).toHaveLength(1);
    expect(stores.audits.entries()).toHaveLength(1);
  });

  it("退款确认（refund=true, SUCCESS）→ REFUNDED + 权益吊销 + REFUND_CONFIRMED", () => {
    const { runtime, stores, order } = runtimeWithProduct();
    bindProvider(stores, order.id, "wechat");
    runtime.sink.confirm(wechatConfirmation(order.id));
    // 生产路径由 refundOrder() 先写 refundRequested（OrderService.java:221-230）；这里直接推进仓储，
    // 避免为一条单测调用真实渠道退款（B8-3c outbound 见 src/payments/outbound）
    const beforeRefund = stores.orders.lock(order.id);
    const requested = stores.orders.update({ ...beforeRefund, refundRequested: true }, beforeRefund.version);
    expect(requested.refundRequested).toBe(true);

    runtime.sink.confirm(wechatConfirmation(order.id, { refund: true }));
    expect(runtime.service.getOrder({ userId: "user-1", role: "USER" }, order.id).status).toBe("REFUNDED");
    expect(stores.entitlements.findByOrderId(order.id)?.revoked).toBe(true);
    expect(stores.audits.entries().map((row) => row.action)).toEqual([
      "ENTITLEMENT_GRANTED",
      "REFUND_CONFIRMED",
    ]);
  });
});

describe("createOrderSink：不合法确认一律 400 PAYMENT_VERIFICATION_FAILED", () => {
  it("金额不一致", () => {
    const { runtime, order } = runtimeWithProduct();
    const error = catchApiError(() => runtime.sink.confirm(wechatConfirmation(order.id, { amountFen: 1 })));
    expect(error.status).toBe(400);
    expect(error.code).toBe("PAYMENT_VERIFICATION_FAILED");
  });

  it("币种不是 CNY", () => {
    const { runtime, order } = runtimeWithProduct();
    const error = catchApiError(() => runtime.sink.confirm(wechatConfirmation(order.id, { currency: "USD" })));
    expect(error.code).toBe("PAYMENT_VERIFICATION_FAILED");
  });

  it("订单还没选渠道（provider=null）就收到成功回调", () => {
    const { runtime, order } = runtimeWithProduct();
    const error = catchApiError(() => runtime.sink.confirm(wechatConfirmation(order.id)));
    expect(error.status).toBe(400);
    expect(error.code).toBe("PAYMENT_VERIFICATION_FAILED");
  });

  it("订单选了 alipay，却收到 wechat 的成功回调（渠道串台）", () => {
    const { runtime, stores, order } = runtimeWithProduct();
    // 直接把订单绑定到 alipay（真实路径需先 POST /orders/{id}/pay，见 B8-3c outbound）
    stores.orders.update({ ...stores.orders.lock(order.id), provider: "alipay" }, 0);
    const error = catchApiError(() => runtime.sink.confirm(wechatConfirmation(order.id)));
    expect(error.status).toBe(400);
    expect(error.code).toBe("PAYMENT_VERIFICATION_FAILED");
  });

  it("金额不一致但订单已绑定渠道（确保是金额门而不是渠道门）", () => {
    const { runtime, stores, order } = runtimeWithProduct();
    bindProvider(stores, order.id, "wechat");
    const error = catchApiError(() => runtime.sink.confirm(wechatConfirmation(order.id, { amountFen: 1 })));
    expect(error.status).toBe(400);
    expect(error.code).toBe("PAYMENT_VERIFICATION_FAILED");
  });

  it("订单不存在", () => {
    const { runtime } = runtimeWithProduct();
    const error = catchApiError(() =>
      runtime.sink.confirm(wechatConfirmation("00000000-0000-4000-8000-000000000000")),
    );
    expect(error.status).toBe(400);
    expect(error.code).toBe("PAYMENT_VERIFICATION_FAILED");
  });

  it("交易号为空 → 400（OrderService.java:150-159）", () => {
    const { runtime, order } = runtimeWithProduct();
    const error = catchApiError(() => runtime.sink.confirm(wechatConfirmation(order.id, { transactionId: "  " })));
    expect(error.code).toBe("PAYMENT_VERIFICATION_FAILED");
  });
});
