import type { FastifyInstance } from "fastify";
import { describe, expect, it } from "vitest";

import { buildServer } from "../src/app.js";
import { createHeaderPrincipalResolver } from "../src/auth/principal.js";
import { apiErrors } from "../src/errors.js";
import type { PayScene, PaymentProviderPort } from "../src/orders/providers.js";
import type { Confirmation } from "../src/payments/types.js";
import { createMemoryOrderStores, type NewProduct, type OrderRow, type OrderStores, type ProductRow } from "../src/repos/orders.js";
import { createOrderHandlers } from "../src/routes/orders.js";
import { configFromEnv, contractFromConfig } from "./helpers.js";

/**
 * 订单域 HTTP 行为测试（B8-3b）：全部走 fastify.inject()，不监听端口。
 * 期望值全部来自 Spring 原文（OrderService.java / OrderController.java / ApiError.java / ErrorAdvice.java），
 * 注释里给出对应行号，便于后续把 Node 行为反向对拍回 Java。
 */

const FIXED_NOW = new Date("2026-10-23T02:00:00.000Z");
const USER_ID = "user-1";
const OTHER_ID = "user-2";
const ADMIN_ID = "admin-1";

const userHeaders = { "x-test-user": USER_ID };
const adminHeaders = { "x-test-user": ADMIN_ID, "x-test-role": "ADMIN" };

interface FakeProviderState {
  readonly payCalls: { orderId: string; scene: PayScene; remoteAddress: string }[];
  readonly syncCalls: string[];
  readonly refundCalls: string[];
}

interface FakeOptions {
  /** false → require() 抛 503 PAYMENT_NOT_CONFIGURED（ProviderGateway.java:54-66） */
  readonly configured?: boolean;
  readonly appId?: string;
  readonly merchantId?: string;
  readonly sync?: (order: OrderRow) => Confirmation;
  readonly refund?: (order: OrderRow) => Confirmation;
}

interface FakeProviders {
  readonly port: PaymentProviderPort;
  readonly state: FakeProviderState;
  readonly appId: string;
  readonly merchantId: string;
}

function successConfirmation(order: OrderRow, transactionId: string, refund: boolean): Confirmation {
  return {
    provider: order.provider ?? "wechat",
    orderId: order.id,
    transactionId,
    appId: "wx-app-id",
    merchantId: "wx-merchant-id",
    amountFen: order.amountFen,
    currency: "CNY",
    state: "SUCCESS",
    refund,
  };
}

function createFakeProviders(options: FakeOptions = {}): FakeProviders {
  const state: FakeProviderState = { payCalls: [], syncCalls: [], refundCalls: [] };
  const appId = options.appId ?? "wx-app-id";
  const merchantId = options.merchantId ?? "wx-merchant-id";
  const port: PaymentProviderPort = {
    require(provider) {
      if (options.configured === false || provider === null) throw apiErrors.paymentNotConfigured();
    },
    setting(_provider, key) {
      if (key === "app-id") return appId;
      if (key === "merchant-id") return merchantId;
      return "";
    },
    // B8-3c：出站改为 Promise（HTTP），fake 也 async 才能满足端口类型。
    async pay(order, scene, remoteAddress) {
      state.payCalls.push({ orderId: order.id, scene, remoteAddress });
      return { codeUrl: "https://pay.example/qr/" + order.id };
    },
    async sync(order) {
      state.syncCalls.push(order.id);
      return options.sync === undefined ? successConfirmation(order, "wx-tx-1", false) : options.sync(order);
    },
    async refund(order) {
      state.refundCalls.push(order.id);
      // 微信退款应答里的 transaction_id 就是原支付单号（ProviderGateway.java:399-455 的 refund 走同一解析），
      // 所以这里的确认单号必须复用订单已落库的 transactionId，否则会被 confirm() 的复用校验判成 400。
      const transactionId = order.transactionId === null ? "wx-refund-1" : order.transactionId;
      return options.refund === undefined ? successConfirmation(order, transactionId, true) : options.refund(order);
    },
  };
  return { port, state, appId, merchantId };
}

interface SetupOptions {
  readonly anonymous?: boolean;
  readonly providerOptions?: FakeOptions;
}

interface Ctx {
  readonly app: FastifyInstance;
  readonly stores: OrderStores;
  readonly fake: FakeProviders;
  readonly seed: (overrides?: Partial<NewProduct>) => ProductRow;
  readonly seedPaidOrder: (product: ProductRow, overrides?: { userId?: string; transactionId?: string }) => OrderRow;
}

async function setup(options: SetupOptions = {}): Promise<Ctx> {
  const stores = createMemoryOrderStores({ now: () => FIXED_NOW });
  const fake = createFakeProviders(options.providerOptions);
  const implemented = createOrderHandlers({
    stores,
    providers: fake.port,
    resolvePrincipal: options.anonymous === true ? undefined : createHeaderPrincipalResolver(),
    now: () => FIXED_NOW,
  });
  const config = configFromEnv();
  const contract = contractFromConfig(config);
  const app = await buildServer({ config, contract, implemented });
  return {
    app,
    stores,
    fake,
    seed: (overrides = {}) =>
      stores.products.insert({
        name: "星盘月卡",
        description: "30 天权益",
        amountFen: 1990,
        durationDays: 30,
        enabled: true,
        createdAt: FIXED_NOW,
        ...overrides,
      }),
    seedPaidOrder: (product, overrides = {}) =>
      stores.orders.insert({
        userId: overrides.userId ?? USER_ID,
        productId: product.id,
        productName: product.name,
        amountFen: product.amountFen,
        durationDays: product.durationDays,
        status: "PAID",
        provider: "wechat",
        transactionId: overrides.transactionId ?? "wx-tx-seeded",
        refundRequested: false,
        createdAt: FIXED_NOW,
      }),
  };
}

async function withApp(options: SetupOptions, run: (ctx: Ctx) => Promise<void>): Promise<void> {
  const ctx = await setup(options);
  try {
    await run(ctx);
  } finally {
    await ctx.app.close();
  }
}

async function createOrder(ctx: Ctx, product: ProductRow): Promise<OrderRow> {
  const response = await ctx.app.inject({
    method: "POST",
    url: "/api/v1/orders",
    headers: userHeaders,
    payload: { productId: product.id },
  });
  expect(response.statusCode).toBe(200);
  const id = (response.json() as { id: string }).id;
  const order = ctx.stores.orders.findById(id);
  if (order === null) throw new Error("下单后订单未落库：" + id);
  return order;
}

async function payWechatApp(ctx: Ctx, orderId: string): Promise<void> {
  const response = await ctx.app.inject({
    method: "POST",
    url: "/api/v1/orders/" + orderId + "/pay",
    headers: userHeaders,
    payload: { provider: "wechat", scene: "app" },
  });
  expect(response.statusCode).toBe(200);
}

describe("GET /api/v1/products（OrderService.java:23-37 / :55-59）", () => {
  it("无需鉴权；只返回 enabled=true；字段与 product() 的 Map.of 键一致；createdAt 升序", async () => {
    await withApp({}, async (ctx) => {
      const first = ctx.seed({ name: "先上架", createdAt: new Date("2026-10-01T00:00:00.000Z") });
      const second = ctx.seed({ name: "后上架", createdAt: new Date("2026-10-02T00:00:00.000Z") });
      ctx.seed({ name: "已下架", enabled: false });

      const response = await ctx.app.inject({ method: "GET", url: "/api/v1/products" });
      expect(response.statusCode).toBe(200);
      const body = response.json() as Record<string, unknown>[];
      expect(body.map((item) => item.name)).toEqual(["先上架", "后上架"]);
      expect(Object.keys(body[0] ?? {}).sort()).toEqual([
        "amountFen",
        "description",
        "durationDays",
        "enabled",
        "id",
        "name",
      ]);
      expect(body[0]).toMatchObject({ id: first.id, amountFen: 1990, durationDays: 30, enabled: true });
      expect(body[1]).toMatchObject({ id: second.id });
    });
  });

  it("空商品表 → 200 []（内存实现没有种子数据，B8-4 换 PG 后才真实）", async () => {
    await withApp({}, async (ctx) => {
      const response = await ctx.app.inject({ method: "GET", url: "/api/v1/products" });
      expect(response.statusCode).toBe(200);
      expect(response.body).toBe("[]");
    });
  });
});

describe("POST /api/v1/orders（OrderService.java:61-74）", () => {
  it("未鉴权 → 401 {code:UNAUTHORIZED,message:账号或凭据无效，请登录}（AccountService.java:146-148）", async () => {
    await withApp({ anonymous: true }, async (ctx) => {
      const product = ctx.seed();
      const response = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders",
        headers: userHeaders,
        payload: { productId: product.id },
      });
      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual({ code: "UNAUTHORIZED", message: "账号或凭据无效，请登录" });
    });
  });

  it("正常下单：200 + 6 字段视图 + status=PENDING + 金额/名称/时长抄自商品", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const response = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders",
        headers: userHeaders,
        payload: { productId: product.id },
      });
      expect(response.statusCode).toBe(200);
      const body = response.json() as Record<string, unknown>;
      expect(Object.keys(body).sort()).toEqual([
        "amountFen",
        "createdAt",
        "id",
        "productId",
        "productName",
        "status",
      ]);
      expect(body).toMatchObject({
        productId: product.id,
        productName: "星盘月卡",
        amountFen: 1990,
        status: "PENDING",
      });
      expect(String(body.id)).toMatch(/^[0-9a-f-]{36}$/);
      // B8-3c：wire 时间改走 Java Instant.toString() 口径（整秒不带小数位），
      // 不再是 Date.toISOString() 的固定 3 位；见 src/lib/instant.ts 与 test/instant.test.ts
      expect(String(body.createdAt)).toBe("2026-10-23T02:00:00Z");
      const stored = ctx.stores.orders.findById(String(body.id));
      expect(stored).toMatchObject({ userId: USER_ID, provider: null, transactionId: null, refundRequested: false });
    });
  });

  it("productId 长度不是 36 → 400 INVALID_INPUT（Input.java:7-14）", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      for (const payload of [{ productId: "short" }, { productId: "x".repeat(37) }, {}]) {
        const response = await ctx.app.inject({
          method: "POST",
          url: "/api/v1/orders",
          headers: userHeaders,
          payload,
        });
        expect(response.statusCode).toBe(400);
        expect(response.json()).toEqual({ code: "INVALID_INPUT", message: "请求参数不正确" });
      }
      expect(ctx.stores.orders.listByUser(USER_ID)).toHaveLength(0);
      expect(product.id).toHaveLength(36);
    });
  });

  it("多余字段 / 非对象 body → 400 INVALID_INPUT（Input.java:38-46 fields）", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const extra = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders",
        headers: userHeaders,
        payload: { productId: product.id, amountFen: 1 },
      });
      expect(extra.statusCode).toBe(400);
      const array = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders",
        headers: userHeaders,
        payload: [{ productId: product.id }],
      });
      expect(array.statusCode).toBe(400);
    });
  });

  it("商品不存在 → 404 NOT_FOUND 记录不存在；商品已下架 → 同样 404（OrderService.java:66-70）", async () => {
    await withApp({}, async (ctx) => {
      const missing = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders",
        headers: userHeaders,
        payload: { productId: "00000000-0000-4000-8000-000000000000" },
      });
      expect(missing.statusCode).toBe(404);
      expect(missing.json()).toEqual({ code: "NOT_FOUND", message: "记录不存在" });

      const disabled = ctx.seed({ enabled: false });
      const off = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders",
        headers: userHeaders,
        payload: { productId: disabled.id },
      });
      expect(off.statusCode).toBe(404);
      expect(off.json()).toEqual({ code: "NOT_FOUND", message: "记录不存在" });
    });
  });
});

describe("GET /api/v1/orders 与 /api/v1/orders/{id}（OrderService.java:39-53 / :76-96）", () => {
  it("列表只含本人订单，createdAt 降序", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const older = ctx.stores.orders.insert({
        userId: USER_ID,
        productId: product.id,
        productName: product.name,
        amountFen: 1990,
        durationDays: 30,
        status: "PENDING",
        provider: null,
        transactionId: null,
        refundRequested: false,
        createdAt: new Date("2026-10-01T00:00:00.000Z"),
      });
      const newer = ctx.stores.orders.insert({
        userId: USER_ID,
        productId: product.id,
        productName: product.name,
        amountFen: 1990,
        durationDays: 30,
        status: "PENDING",
        provider: null,
        transactionId: null,
        refundRequested: false,
        createdAt: new Date("2026-10-05T00:00:00.000Z"),
      });
      ctx.seedPaidOrder(product, { userId: OTHER_ID, transactionId: "wx-tx-other" });

      const response = await ctx.app.inject({ method: "GET", url: "/api/v1/orders", headers: userHeaders });
      expect(response.statusCode).toBe(200);
      const body = response.json() as { id: string }[];
      expect(body.map((item) => item.id)).toEqual([newer.id, older.id]);
    });
  });

  it("他人订单返回 404（不是 403，OrderService.java:76-85 刻意不暴露存在性）", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const foreign = ctx.seedPaidOrder(product, { userId: OTHER_ID });
      const response = await ctx.app.inject({
        method: "GET",
        url: "/api/v1/orders/" + foreign.id,
        headers: userHeaders,
      });
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ code: "NOT_FOUND", message: "记录不存在" });
    });
  });

  it("本人订单 200 且字段集合与 view() 一致；不存在的 id → 404", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const own = await createOrder(ctx, product);
      const ok = await ctx.app.inject({ method: "GET", url: "/api/v1/orders/" + own.id, headers: userHeaders });
      expect(ok.statusCode).toBe(200);
      expect(Object.keys(ok.json() as Record<string, unknown>).sort()).toEqual([
        "amountFen",
        "createdAt",
        "id",
        "productId",
        "productName",
        "status",
      ]);
      const missing = await ctx.app.inject({
        method: "GET",
        url: "/api/v1/orders/00000000-0000-4000-8000-000000000000",
        headers: userHeaders,
      });
      expect(missing.statusCode).toBe(404);
    });
  });
});

describe("POST /api/v1/orders/{id}/pay（OrderService.java:98-113 / OrderController.java:41-58）", () => {
  it("渠道未配置 → 503 PAYMENT_NOT_CONFIGURED（ProviderGateway.java:64-66），且不落 provider", async () => {
    await withApp({ providerOptions: { configured: false } }, async (ctx) => {
      const product = ctx.seed();
      const order = await createOrder(ctx, product);
      const response = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/pay",
        headers: userHeaders,
        payload: { provider: "wechat", scene: "app" },
      });
      expect(response.statusCode).toBe(503);
      expect(response.json()).toEqual({ code: "PAYMENT_NOT_CONFIGURED", message: "商户支付未配置" });
      expect(ctx.stores.orders.findById(order.id)?.provider).toBeNull();
    });
  });

  it("正常：200 {provider,scene,orderId,payload} + 记录 provider（含 remoteAddress 透传）", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const order = await createOrder(ctx, product);
      const response = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/pay",
        headers: userHeaders,
        payload: { provider: "wechat", scene: "app" },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        provider: "wechat",
        scene: "app",
        orderId: order.id,
        payload: { codeUrl: "https://pay.example/qr/" + order.id },
      });
      expect(ctx.stores.orders.findById(order.id)?.provider).toBe("wechat");
      expect(ctx.fake.state.payCalls).toEqual([
        { orderId: order.id, scene: "app", remoteAddress: "127.0.0.1" },
      ]);
    });
  });

  it("已选了 wechat 的 PENDING 单再选 alipay → 409 ORDER_NOT_PAYABLE（OrderService.java:109-110）", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const order = await createOrder(ctx, product);
      await payWechatApp(ctx, order.id);
      const blocked = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/pay",
        headers: userHeaders,
        payload: { provider: "alipay", scene: "app" },
      });
      expect(blocked.statusCode).toBe(409);
      expect(blocked.json()).toEqual({ code: "ORDER_NOT_PAYABLE", message: "订单不支持支付或渠道不匹配" });
      const again = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/pay",
        headers: userHeaders,
        payload: { provider: "wechat", scene: "app" },
      });
      expect(again.statusCode).toBe(200);
      expect(ctx.fake.state.payCalls).toHaveLength(2);
    });
  });

  it("渠道/场景枚举：wechat 不接受 page、alipay 接受 page、未知 provider → 400", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const order = await createOrder(ctx, product);
      const wechatPage = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/pay",
        headers: userHeaders,
        payload: { provider: "wechat", scene: "page" },
      });
      expect(wechatPage.statusCode).toBe(400);
      const unknown = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/pay",
        headers: userHeaders,
        payload: { provider: "unionpay", scene: "app" },
      });
      expect(unknown.statusCode).toBe(400);
      const missing = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/pay",
        headers: userHeaders,
        payload: { provider: "wechat" },
      });
      expect(missing.statusCode).toBe(400);
      expect(ctx.stores.orders.findById(order.id)?.provider).toBeNull();
    });
  });

  it("已支付订单再下单支付 → 409 ORDER_NOT_PAYABLE", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const order = await createOrder(ctx, product);
      await payWechatApp(ctx, order.id);
      const sync = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/sync",
        headers: userHeaders,
      });
      expect(sync.statusCode).toBe(200);
      expect((sync.json() as { status: string }).status).toBe("PAID");
      const payAgain = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/pay",
        headers: userHeaders,
        payload: { provider: "wechat", scene: "app" },
      });
      expect(payAgain.statusCode).toBe(409);
      expect((payAgain.json() as { code: string }).code).toBe("ORDER_NOT_PAYABLE");
    });
  });
});

describe("POST /api/v1/orders/{id}/sync（OrderService.java:115-119 / :144-219）", () => {
  it("订单未选渠道 → 503 PAYMENT_NOT_CONFIGURED，不调用渠道", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const order = await createOrder(ctx, product);
      const response = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/sync",
        headers: userHeaders,
      });
      expect(response.statusCode).toBe(503);
      expect(ctx.fake.state.syncCalls).toHaveLength(0);
    });
  });

  it("确认成功：PAID + transactionId 落库 + 授予权益（30 天）+ ENTITLEMENT_GRANTED 审计", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const order = await createOrder(ctx, product);
      await payWechatApp(ctx, order.id);
      const response = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/sync",
        headers: userHeaders,
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toMatchObject({ id: order.id, status: "PAID", amountFen: 1990 });

      const stored = ctx.stores.orders.findById(order.id);
      expect(stored).toMatchObject({ status: "PAID", transactionId: "wx-tx-1", provider: "wechat" });
      const granted = ctx.stores.entitlements.findByOrderId(order.id);
      expect(granted).not.toBeNull();
      expect(granted?.startsAt.toISOString()).toBe("2026-10-23T02:00:00.000Z");
      expect(granted?.expiresAt.toISOString()).toBe("2026-11-22T02:00:00.000Z");
      expect(ctx.stores.audits.entries().map((entry) => entry.action)).toEqual(["ENTITLEMENT_GRANTED"]);
      expect(ctx.stores.audits.entries()[0]).toMatchObject({ actor: "provider:wechat", target: order.id });
    });
  });

  it("重复 sync 幂等：仍 PAID、权益只有一条、不再新增审计", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const order = await createOrder(ctx, product);
      await payWechatApp(ctx, order.id);
      await ctx.app.inject({ method: "POST", url: "/api/v1/orders/" + order.id + "/sync", headers: userHeaders });
      const again = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/sync",
        headers: userHeaders,
      });
      expect(again.statusCode).toBe(200);
      expect((again.json() as { status: string }).status).toBe("PAID");
      expect(ctx.stores.entitlements.listActiveByUser(USER_ID)).toHaveLength(1);
      expect(ctx.stores.audits.entries()).toHaveLength(1);
      expect(ctx.fake.state.syncCalls).toHaveLength(2);
    });
  });

  it("金额不一致 / 币种不是 CNY / 渠道不匹配 → 400 PAYMENT_VERIFICATION_FAILED", async () => {
    const cases: { label: string; sync: (order: OrderRow) => Confirmation }[] = [
      {
        label: "amountFen 少 1 分",
        sync: (order) => ({ ...successConfirmation(order, "wx-tx-1", false), amountFen: order.amountFen - 1 }),
      },
      {
        label: "currency=USD",
        sync: (order) => ({ ...successConfirmation(order, "wx-tx-1", false), currency: "USD" }),
      },
      {
        label: "provider=alipay",
        sync: (order) => ({ ...successConfirmation(order, "wx-tx-1", false), provider: "alipay" }),
      },
      {
        label: "appId 不符",
        sync: (order) => ({ ...successConfirmation(order, "wx-tx-1", false), appId: "other-app" }),
      },
      {
        label: "merchantId 不符",
        sync: (order) => ({ ...successConfirmation(order, "wx-tx-1", false), merchantId: "other-mch" }),
      },
    ];
    for (const item of cases) {
      await withApp({ providerOptions: { sync: item.sync } }, async (ctx) => {
        const product = ctx.seed();
        const order = await createOrder(ctx, product);
        await payWechatApp(ctx, order.id);
        const response = await ctx.app.inject({
          method: "POST",
          url: "/api/v1/orders/" + order.id + "/sync",
          headers: userHeaders,
        });
        expect(response.statusCode, item.label).toBe(400);
        expect(response.json()).toEqual({
          code: "PAYMENT_VERIFICATION_FAILED",
          message: "渠道确认信息不匹配或签名无效",
        });
        expect(ctx.stores.orders.findById(order.id)?.status).toBe("PENDING");
        expect(ctx.stores.entitlements.findByOrderId(order.id)).toBeNull();
      });
    }
  });

  it("state=NOTPAY → 200 且保持 PENDING（OrderService.java:163-166）；state=CLOSED → CLOSED + ORDER_CLOSED 审计", async () => {
    await withApp(
      { providerOptions: { sync: (order) => ({ ...successConfirmation(order, "wx-tx-1", false), state: "NOTPAY" }) } },
      async (ctx) => {
        const product = ctx.seed();
        const order = await createOrder(ctx, product);
        await payWechatApp(ctx, order.id);
        const response = await ctx.app.inject({
          method: "POST",
          url: "/api/v1/orders/" + order.id + "/sync",
          headers: userHeaders,
        });
        expect(response.statusCode).toBe(200);
        expect((response.json() as { status: string }).status).toBe("PENDING");
        expect(ctx.stores.audits.entries()).toHaveLength(0);
      },
    );

    await withApp(
      { providerOptions: { sync: (order) => ({ ...successConfirmation(order, "wx-tx-1", false), state: "CLOSED" }) } },
      async (ctx) => {
        const product = ctx.seed();
        const order = await createOrder(ctx, product);
        await payWechatApp(ctx, order.id);
        const response = await ctx.app.inject({
          method: "POST",
          url: "/api/v1/orders/" + order.id + "/sync",
          headers: userHeaders,
        });
        expect(response.statusCode).toBe(200);
        expect((response.json() as { status: string }).status).toBe("CLOSED");
        expect(ctx.stores.audits.entries().map((entry) => entry.action)).toEqual(["ORDER_CLOSED"]);
        expect(ctx.stores.entitlements.findByOrderId(order.id)).toBeNull();
      },
    );
  });

  it("同一渠道交易号被其它订单占用 → 400 PAYMENT_VERIFICATION_FAILED（OrderService.java:201-207）", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      ctx.seedPaidOrder(product, { userId: OTHER_ID, transactionId: "wx-tx-1" });
      const order = await createOrder(ctx, product);
      await payWechatApp(ctx, order.id);
      const response = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/orders/" + order.id + "/sync",
        headers: userHeaders,
      });
      expect(response.statusCode).toBe(400);
      expect((response.json() as { code: string }).code).toBe("PAYMENT_VERIFICATION_FAILED");
      expect(ctx.stores.orders.findById(order.id)?.status).toBe("PENDING");
    });
  });
});

describe("GET /api/v1/me/entitlements（OrderService.java:121-142）", () => {
  it("未鉴权 401；授予后返回 5 字段；退款后不再返回", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const order = await createOrder(ctx, product);
      await payWechatApp(ctx, order.id);

      const anonymous = await ctx.app.inject({ method: "GET", url: "/api/v1/me/entitlements" });
      expect(anonymous.statusCode).toBe(401);

      const beforeGrant = await ctx.app.inject({
        method: "GET",
        url: "/api/v1/me/entitlements",
        headers: userHeaders,
      });
      expect(beforeGrant.statusCode).toBe(200);
      expect(beforeGrant.body).toBe("[]");

      await ctx.app.inject({ method: "POST", url: "/api/v1/orders/" + order.id + "/sync", headers: userHeaders });
      const granted = await ctx.app.inject({
        method: "GET",
        url: "/api/v1/me/entitlements",
        headers: userHeaders,
      });
      const body = granted.json() as Record<string, unknown>[];
      expect(body).toHaveLength(1);
      expect(Object.keys(body[0] ?? {}).sort()).toEqual(["expiresAt", "id", "orderId", "productId", "startsAt"]);
      expect(body[0]).toMatchObject({ orderId: order.id, productId: product.id });

      const refund = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/admin/orders/" + order.id + "/refund",
        headers: adminHeaders,
      });
      expect(refund.statusCode).toBe(200);
      const after = await ctx.app.inject({
        method: "GET",
        url: "/api/v1/me/entitlements",
        headers: userHeaders,
      });
      expect(after.body).toBe("[]");
    });
  });
});

describe("POST /api/v1/admin/orders/{id}/refund（OrderService.java:221-230 / :144-219 退款分支）", () => {
  it("未鉴权 401；普通用户 403 FORBIDDEN 需要管理员权限（AccountService.java:140-144）", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const order = ctx.seedPaidOrder(product);
      const anonymous = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/admin/orders/" + order.id + "/refund",
      });
      expect(anonymous.statusCode).toBe(401);
      const forbidden = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/admin/orders/" + order.id + "/refund",
        headers: userHeaders,
      });
      expect(forbidden.statusCode).toBe(403);
      expect(forbidden.json()).toEqual({ code: "FORBIDDEN", message: "需要管理员权限" });
      expect(ctx.fake.state.refundCalls).toHaveLength(0);
    });
  });

  it("管理员：不存在 404；未支付 409 ORDER_NOT_REFUNDABLE 订单不可退款", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const pending = await createOrder(ctx, product);
      const missing = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/admin/orders/00000000-0000-4000-8000-000000000000/refund",
        headers: adminHeaders,
      });
      expect(missing.statusCode).toBe(404);
      const notPayable = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/admin/orders/" + pending.id + "/refund",
        headers: adminHeaders,
      });
      expect(notPayable.statusCode).toBe(409);
      expect(notPayable.json()).toEqual({ code: "ORDER_NOT_REFUNDABLE", message: "订单不可退款" });
    });
  });

  it("退款成功：REFUNDED + 权益吊销 + REFUND_REQUESTED/REFUND_CONFIRMED 审计；重复退款 409", async () => {
    await withApp({}, async (ctx) => {
      const product = ctx.seed();
      const order = await createOrder(ctx, product);
      await payWechatApp(ctx, order.id);
      await ctx.app.inject({ method: "POST", url: "/api/v1/orders/" + order.id + "/sync", headers: userHeaders });

      const response = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/admin/orders/" + order.id + "/refund",
        headers: adminHeaders,
      });
      expect(response.statusCode).toBe(200);
      expect((response.json() as { status: string }).status).toBe("REFUNDED");
      expect(ctx.stores.orders.findById(order.id)).toMatchObject({ status: "REFUNDED", refundRequested: true });
      expect(ctx.stores.entitlements.findByOrderId(order.id)?.revoked).toBe(true);
      expect(ctx.stores.audits.entries().map((entry) => entry.action)).toEqual([
        "ENTITLEMENT_GRANTED",
        "REFUND_REQUESTED",
        "REFUND_CONFIRMED",
      ]);
      expect(ctx.stores.audits.entries()[1]).toMatchObject({ actor: ADMIN_ID, target: order.id });

      const again = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/admin/orders/" + order.id + "/refund",
        headers: adminHeaders,
      });
      expect(again.statusCode).toBe(409);
      expect((again.json() as { code: string }).code).toBe("ORDER_NOT_REFUNDABLE");
    });
  });

  it("渠道未配置 → 503（ProviderGateway.require 在退款前置里，OrderService.java:227）", async () => {
    await withApp({ providerOptions: { configured: false } }, async (ctx) => {
      const product = ctx.seed();
      const order = ctx.seedPaidOrder(product);
      const response = await ctx.app.inject({
        method: "POST",
        url: "/api/v1/admin/orders/" + order.id + "/refund",
        headers: adminHeaders,
      });
      expect(response.statusCode).toBe(503);
      expect(ctx.stores.orders.findById(order.id)).toMatchObject({ status: "PAID", refundRequested: false });
      expect(ctx.stores.audits.entries()).toHaveLength(0);
    });
  });

  it("渠道返回不一致的退款确认（金额不符）→ 400 且不回写 refundRequested", async () => {
    await withApp(
      {
        providerOptions: {
          refund: (order) => ({
            ...successConfirmation(order, order.transactionId === null ? "wx-refund-1" : order.transactionId, true),
            amountFen: order.amountFen + 1,
          }),
        },
      },
      async (ctx) => {
        const product = ctx.seed();
        const order = ctx.seedPaidOrder(product);
        const response = await ctx.app.inject({
          method: "POST",
          url: "/api/v1/admin/orders/" + order.id + "/refund",
          headers: adminHeaders,
        });
        expect(response.statusCode).toBe(400);
        expect((response.json() as { code: string }).code).toBe("PAYMENT_VERIFICATION_FAILED");
        expect(ctx.stores.orders.findById(order.id)).toMatchObject({ status: "PAID", refundRequested: false });
        expect(ctx.stores.audits.entries()).toHaveLength(0);
      },
    );
  });

  it("退款渠道返回 state=PROCESSING → 200 且订单仍 PAID（OrderService.java:157-160 不视为失败）", async () => {
    await withApp(
      {
        providerOptions: {
          refund: (order) => ({
            ...successConfirmation(order, order.transactionId === null ? "wx-refund-1" : order.transactionId, true),
            state: "PROCESSING",
          }),
        },
      },
      async (ctx) => {
        const product = ctx.seed();
        const order = ctx.seedPaidOrder(product);
        const response = await ctx.app.inject({
          method: "POST",
          url: "/api/v1/admin/orders/" + order.id + "/refund",
          headers: adminHeaders,
        });
        expect(response.statusCode).toBe(200);
        expect((response.json() as { status: string }).status).toBe("PAID");
        expect(ctx.stores.orders.findById(order.id)).toMatchObject({ status: "PAID", refundRequested: true });
      },
    );
  });
});
