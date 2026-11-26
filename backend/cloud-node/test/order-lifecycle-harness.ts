import { createCipheriv, createSign, generateKeyPairSync, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";

import type { FastifyInstance } from "fastify";

import { buildServer } from "../src/app.js";
import { createAuthRuntime, type AuthRuntime } from "../src/auth/runtime.js";
import { loadConfig } from "../src/config.js";
import { loadContract } from "../src/contract.js";
import { apiErrors } from "../src/errors.js";
import {
  alipaySettingValue,
  wechatSettingValue,
  type PaymentProviderPort,
  type PayScene,
  type ProviderSettingKey,
} from "../src/orders/providers.js";
import { createOrderRuntime, type OrderRuntime } from "../src/orders/runtime.js";
import type { PaymentsSettings } from "../src/payments/config.js";
import { amountOf, canonicalString, merchantOrderNo } from "../src/payments/shared.js";
import type { Confirmation } from "../src/payments/types.js";
import { createMemoryOrderStores, type AuditRow, type EntitlementRow, type OrderRow, type OrderStores, type Provider } from "../src/repos/orders.js";
import { createAdminHandlers, createAdminStores } from "../src/routes/admin.js";

import { createClock, TEST_BCRYPT_COST, TEST_JWT_SECRET, uniqueEmail, type TestClock } from "./auth-fixtures.js";
import { formBody, loadParityFixtures, paymentsSettingsFor, type LoadedParityFixtures } from "./payments-fixtures.js";

/**
 * B8-12：订单/支付端到端生命周期测试的共享 harness。
 *
 * 装配口径与 src/app.ts:117-174 **完全一致**，只是把每个域的实例显式串起来（app.ts 的默认表由 Lead
 * 统一合并，测试不碰）：
 *
 *   auth   = createAuthRuntime(env 带影子 ADMIN 种子)  → resolvePrincipal
 *   stores = createMemoryOrderStores(固定时钟)         ← 订单/权益/审计同一批 Map
 *   orders = createOrderRuntime({ stores, providers: 桩, resolvePrincipal, now })
 *   admin  = createAdminHandlers({ resolvePrincipal, stores: createAdminStores({…同一批…}) })
 *   app    = buildServer({ implemented: {...orders, ...auth, ...admin}, payments, paymentSink: orders.sink })
 *
 * 三条刻意约束：
 * 1. **不出网**：providers 是桩，pay/sync/refund 只记录调用参数并回放可配置的 Confirmation；
 * 2. **时钟固定**：Fastify 侧 nowSeconds 与微信 ±300s 容差判定都取自同一个 TestClock，用例不 sleep；
 * 3. **密钥现场生成/取自对拍夹具**：微信回调用 fixtures.mjs 的测试平台私钥签名（本仓库唯一导出该私钥的
 *    地方，见 scripts/payment-parity/fixtures.mjs keys）；支付宝回调的签名私钥 fixtures.mjs **未导出**
 *    （alipayPlatform.privateKey 在模块闭包里，:240 只用于给用例签名），所以这里自签一对 RSA 并把
 *    settings.alipay.publicKeyPath 指向新公钥——因此**不需要**改 scripts/ 或 src/。
 */

export const ADMIN_EMAIL = "b8-12-lifecycle-admin@example.test";
export const ADMIN_PASSWORD = "B8-12-lifecycle-admin-passphrase";
export const ADMIN_DISPLAY_NAME = "B8-12 生命周期管理员";
export const USER_PASSWORD = "Sup3r-secret-passphrase";
export const PRODUCT_AMOUNT_FEN = 9900;
export const PRODUCT_DURATION_DAYS = 30;
/** 固定时钟起点：与 auth-fixtures 的 CLOCK_START_ISO 同一秒（断言 createdAt/expiresAt 用） */
export const LIFECYCLE_CLOCK_ISO = "2026-10-23T02:30:00.000Z";
/** 回调体限（与生产缺省 HOROSA_PAYMENT_BODY_LIMIT_BYTES = 256KiB 一致） */
export const DEFAULT_PAYMENT_BODY_LIMIT_BYTES = 256 * 1024;

export interface ProviderCall {
  readonly kind: "pay" | "sync" | "refund";
  readonly orderId: string;
  readonly provider: Provider | null;
  readonly amountFen: number;
  readonly scene?: PayScene;
  readonly remoteAddress?: string;
  readonly transactionId?: string | null;
  readonly refundRequested?: boolean;
}

/**
 * 渠道端口桩（PaymentProviderPort 的实现，src/orders/providers.ts:55-66）。
 * 记录每次出站调用，并可按需改写 sync/refund 的返回 Confirmation——覆盖"渠道返回成功/失败/金额不一致"。
 */
export interface StubProviderPort extends PaymentProviderPort {
  readonly calls: ProviderCall[];
  /** 出站 pay 的返回值（默认 {stub:"pay", prepayId:"wx-prepay-stub"}） */
  payResult: unknown;
  /** sync 的返回值；null 表示按订单现场构造"渠道成功"的 Confirmation */
  syncResult: Confirmation | null;
  /** refund 的返回值；null 表示按订单现场构造"退款成功"的 Confirmation */
  refundResult: Confirmation | null;
  /** require() 的强制失败注入（如模拟渠道未配置 → 503） */
  requireFailure: Error | null;
}

export interface WechatNotifyOptions {
  /** 订单主键（带横线的 uuid）；报文里的 out_trade_no 会自动转成 32 位 hex */
  readonly orderId: string;
  readonly amountFen: number;
  readonly transactionId: string;
  readonly eventType?: "TRANSACTION.SUCCESS" | "REFUND.SUCCESS";
  readonly amountCurrency?: string;
  /** 覆盖解密后的明文字段（错误商户/错误 appid/错误单号等反例用） */
  readonly dataPatch?: Readonly<Record<string, unknown>>;
  /** 覆盖 amount 子对象 */
  readonly amountPatch?: Readonly<Record<string, unknown>>;
  /** 覆盖资源（AAD/密文/算法） */
  readonly resourcePatch?: Readonly<Record<string, unknown>>;
  /** 覆盖请求头（时间戳/nonce/serial/签名） */
  readonly headerPatch?: Readonly<Record<string, string>>;
  /** 相对 nowSeconds 的偏移（秒），用于 ±300s 容差反例 */
  readonly timestampOffsetSeconds?: number;
  /** event_type 之外的顶层字段覆盖 */
  readonly rootPatch?: Readonly<Record<string, unknown>>;
}

export interface WechatNotify {
  readonly headers: Record<string, string>;
  readonly body: string;
}

export interface AlipayNotifyOptions {
  readonly orderId: string;
  readonly amountFen: number;
  readonly transactionId: string;
  readonly tradeStatus?: string;
  /** 覆盖参数（错误商户/错误 appid/错误金额/额外未签名参数等反例用） */
  readonly patch?: Readonly<Record<string, string>>;
  /** 覆盖签名（篡改用例用）；null 表示"不写 sign 键" */
  readonly signature?: string | null;
  /** 剔除的参数名（模拟缺参） */
  readonly omit?: readonly string[];
}

export interface HttpResult {
  readonly status: number;
  readonly headers: Readonly<Record<string, string | string[] | number | undefined>>;
  readonly text: string;
  readonly json: () => unknown;
}

export interface LifecycleHarness {
  readonly app: FastifyInstance;
  readonly auth: AuthRuntime;
  readonly orders: OrderRuntime;
  readonly stores: OrderStores;
  readonly providers: StubProviderPort;
  readonly settings: PaymentsSettings;
  readonly clock: TestClock;
  readonly fixtures: LoadedParityFixtures["fixtures"];
  readonly productId: string;
  readonly nowSeconds: () => number;
  /** 注册一个普通用户并返回 access token（走真实 POST /api/v1/auth/register） */
  registerUser(email?: string): Promise<{ token: string; userId: string; email: string }>;
  /** 影子 ADMIN 登录（HOROSA_SHADOW_ADMIN_* 种子，src/testing/shadowSeed.ts:59-80） */
  loginAdmin(): Promise<string>;
  wechatNotify(options: WechatNotifyOptions): WechatNotify;
  alipayNotify(options: AlipayNotifyOptions): Readonly<Record<string, string>>;
  postWechat(notify: WechatNotify): Promise<HttpResult>;
  postAlipay(params: Readonly<Record<string, string>> | string): Promise<HttpResult>;
  inject(options: {
    readonly method?: "GET" | "POST" | "PATCH" | "DELETE";
    readonly url: string;
    readonly token?: string;
    readonly payload?: unknown;
    readonly headers?: Readonly<Record<string, string>>;
  }): Promise<HttpResult>;
  order(id: string): OrderRow;
  entitlementsOf(orderId: string): readonly EntitlementRow[];
  auditsOf(orderId?: string): readonly AuditRow[];
  /** 模拟"退款申请已登记、等待渠道异步回调"的中间态（PAID + refundRequested） */
  markRefundRequested(orderId: string): OrderRow;
  close(): Promise<void>;
}

export interface CreateHarnessOptions {
  /** 支付回调路由级体限（字节） */
  readonly paymentBodyLimitBytes?: number;
}

export async function createLifecycleHarness(options: CreateHarnessOptions = {}): Promise<LifecycleHarness> {
  const loaded = await loadParityFixtures();
  const clock = createClock(LIFECYCLE_CLOCK_ISO);
  const nowSeconds = (): number => Math.floor(clock.now().getTime() / 1000);

  // 支付宝平台密钥对：fixtures 只在闭包里持有私钥，这里自签一对并把公钥路径注入 settings。
  const alipayPlatformKey = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const alipayPlatformPrivatePem = alipayPlatformKey.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const alipayPlatformPublicPem = alipayPlatformKey.publicKey.export({ type: "spki", format: "pem" }).toString();
  const alipayPlatformPublicPath = join(loaded.keyDir, "b8-12-alipay-platform-public.pem");
  writeFileSync(alipayPlatformPublicPath, alipayPlatformPublicPem, "utf8");
  const settings = paymentsSettingsFor(loaded, { alipay: { "public-key-path": alipayPlatformPublicPath } });

  const env: NodeJS.ProcessEnv = {
    NODE_ENV: "test",
    HOROSA_JWT_SECRET: TEST_JWT_SECRET,
    HOROSA_BCRYPT_COST: String(TEST_BCRYPT_COST),
    HOROSA_SHADOW_ADMIN_EMAIL: ADMIN_EMAIL,
    HOROSA_SHADOW_ADMIN_PASSWORD: ADMIN_PASSWORD,
    HOROSA_SHADOW_ADMIN_DISPLAY_NAME: ADMIN_DISPLAY_NAME,
  };
  const config = loadConfig({ env });
  const contract = loadContract({ repoRoot: config.repoRoot, specPath: config.specPath });

  const auth = createAuthRuntime({ env, now: () => clock.now(), bcryptCost: TEST_BCRYPT_COST });
  const stores = createMemoryOrderStores({ now: () => clock.now() });
  const product = stores.products.insert({
    name: "B8-12 生命周期会员",
    description: "端到端生命周期测试用商品",
    amountFen: PRODUCT_AMOUNT_FEN,
    durationDays: PRODUCT_DURATION_DAYS,
    enabled: true,
  });
  const providers = createStubProviderPort(settings);
  const orders = createOrderRuntime({
    stores,
    providers,
    resolvePrincipal: auth.resolvePrincipal,
    now: () => clock.now(),
  });
  const adminHandlers = createAdminHandlers({
    resolvePrincipal: auth.resolvePrincipal,
    stores: createAdminStores({
      users: auth.users,
      sessions: auth.sessions,
      orders: stores.orders,
      products: stores.products,
      audits: stores.audits,
    }),
  });

  const app = await buildServer({
    config,
    contract,
    implemented: { ...orders.handlers, ...auth.handlers, ...adminHandlers },
    payments: settings,
    paymentSink: orders.sink,
    nowSeconds,
    paymentBodyLimitBytes: options.paymentBodyLimitBytes ?? DEFAULT_PAYMENT_BODY_LIMIT_BYTES,
  });

  const harness: LifecycleHarness = {
    app,
    auth,
    orders,
    stores,
    providers,
    settings,
    clock,
    fixtures: loaded.fixtures,
    productId: product.id,
    nowSeconds,
    async registerUser(email) {
      const address = email ?? uniqueEmail("b8-12-lifecycle");
      const result = await harness.inject({
        method: "POST",
        url: "/api/v1/auth/register",
        payload: { email: address, password: USER_PASSWORD, displayName: "生命周期用户" },
      });
      if (result.status !== 200) throw new Error("注册失败：" + result.text);
      const body = result.json() as { accessToken: string; user: { id: string; email: string } };
      return { token: body.accessToken, userId: body.user.id, email: body.user.email };
    },
    async loginAdmin() {
      const result = await harness.inject({
        method: "POST",
        url: "/api/v1/auth/login",
        payload: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD },
      });
      if (result.status !== 200) throw new Error("影子 ADMIN 登录失败：" + result.text);
      return (result.json() as { accessToken: string }).accessToken;
    },
    wechatNotify(notifyOptions) {
      return buildWechatNotify({ settings, fixturePlatformPrivateKeyPem: platformPrivateKeyPem(loaded), nowSeconds }, notifyOptions);
    },
    alipayNotify(notifyOptions) {
      return buildAlipayNotify({ settings, platformPrivateKeyPem: alipayPlatformPrivatePem }, notifyOptions);
    },
    postWechat(notify) {
      return harness.inject({
        method: "POST",
        url: "/api/v1/payments/wechat/notify",
        payload: notify.body,
        headers: { "content-type": "application/json", ...notify.headers },
      });
    },
    postAlipay(params) {
      const body = typeof params === "string" ? params : formBody(params);
      return harness.inject({
        method: "POST",
        url: "/api/v1/payments/alipay/notify",
        payload: body,
        headers: { "content-type": "application/x-www-form-urlencoded" },
      });
    },
    async inject(injectOptions) {
      const response = await app.inject({
        method: injectOptions.method ?? "GET",
        url: injectOptions.url,
        headers: {
          ...(injectOptions.token === undefined ? {} : { authorization: "Bearer " + injectOptions.token }),
          ...(injectOptions.headers ?? {}),
        },
        ...(injectOptions.payload === undefined ? {} : { payload: injectOptions.payload as string | object }),
      });
      return {
        status: response.statusCode,
        headers: response.headers,
        text: response.body,
        json: () => JSON.parse(response.body) as unknown,
      };
    },
    order(id) {
      const row = stores.orders.findById(id);
      if (row === null) throw new Error("订单不存在：" + id);
      return row;
    },
    entitlementsOf(orderId) {
      const entitlement = stores.entitlements.findByOrderId(orderId);
      return entitlement === null ? [] : [entitlement];
    },
    auditsOf(orderId) {
      const entries = stores.audits.entries();
      return orderId === undefined ? entries : entries.filter((entry) => entry.target === orderId);
    },
    markRefundRequested(orderId) {
      const row = harness.order(orderId);
      return stores.orders.update({ ...row, refundRequested: true }, row.version);
    },
    async close() {
      await app.close();
      loaded.cleanup();
    },
  };

  await app.ready();
  return harness;
}

function platformPrivateKeyPem(loaded: LoadedParityFixtures): string {
  const pem = loaded.fixtures.keys["wechatPlatformPrivateKeyPem"];
  if (typeof pem !== "string") throw new Error("fixture 缺少 wechatPlatformPrivateKeyPem");
  return pem;
}

function createStubProviderPort(settings: PaymentsSettings): StubProviderPort {
  const calls: ProviderCall[] = [];
  const port: StubProviderPort = {
    calls,
    payResult: { stub: "pay", prepayId: "wx-prepay-stub" },
    syncResult: null,
    refundResult: null,
    requireFailure: null,
    require(provider) {
      if (port.requireFailure !== null) throw port.requireFailure;
      if (provider === null) throw apiErrors.paymentNotConfigured();
    },
    setting(provider, key: ProviderSettingKey) {
      return provider === "wechat" ? wechatSettingValue(settings.wechat, key) : alipaySettingValue(settings.alipay, key);
    },
    async pay(order, scene, remoteAddress) {
      calls.push({
        kind: "pay",
        orderId: order.id,
        provider: order.provider,
        amountFen: order.amountFen,
        scene,
        remoteAddress,
        transactionId: order.transactionId,
      });
      return port.payResult;
    },
    async sync(order) {
      calls.push({ kind: "sync", orderId: order.id, provider: order.provider, amountFen: order.amountFen, transactionId: order.transactionId });
      return port.syncResult ?? stubConfirmation(port, order, false);
    },
    async refund(order) {
      calls.push({
        kind: "refund",
        orderId: order.id,
        provider: order.provider,
        amountFen: order.amountFen,
        transactionId: order.transactionId,
        refundRequested: order.refundRequested,
      });
      return port.refundResult ?? stubConfirmation(port, order, true);
    },
  };
  return port;
}

/** 渠道"成功"确认：字段全部取自订单与配置，金额/币种必然与订单一致（反例靠 fixture 报文而非这里造）。 */
function stubConfirmation(port: StubProviderPort, order: OrderRow, refund: boolean): Confirmation {
  if (order.provider === null) throw apiErrors.paymentVerificationFailed();
  const provider = order.provider;
  const state = refund ? "SUCCESS" : provider === "wechat" ? "SUCCESS" : "TRADE_SUCCESS";
  return {
    provider,
    orderId: order.id,
    transactionId: order.transactionId ?? "stub-trade-no",
    appId: port.setting(provider, "app-id"),
    merchantId: port.setting(provider, "merchant-id"),
    amountFen: order.amountFen,
    currency: "CNY",
    state,
    refund,
  };
}

interface WechatNotifyContext {
  readonly settings: PaymentsSettings;
  readonly fixturePlatformPrivateKeyPem: string;
  readonly nowSeconds: () => number;
}

/** 构造一条真实可验签的微信 v3 回调（AES-256-GCM 加密 + 平台私钥签名）。 */
function buildWechatNotify(context: WechatNotifyContext, options: WechatNotifyOptions): WechatNotify {
  const wechat = context.settings.wechat;
  const refund = options.eventType === "REFUND.SUCCESS";
  const outTradeNo = merchantOrderNo(options.orderId);
  const amount: Record<string, unknown> = {
    total: options.amountFen,
    currency: options.amountCurrency ?? "CNY",
    ...(refund ? { refund: options.amountFen } : {}),
    ...(options.amountPatch ?? {}),
  };
  const data: Record<string, unknown> = refund
    ? {
        mchid: wechat.merchantId,
        out_trade_no: outTradeNo,
        out_refund_no: "refund" + outTradeNo,
        transaction_id: options.transactionId,
        refund_status: "SUCCESS",
        amount,
      }
    : {
        mchid: wechat.merchantId,
        appid: wechat.appId,
        out_trade_no: outTradeNo,
        transaction_id: options.transactionId,
        trade_type: "NATIVE",
        trade_state: "SUCCESS",
        amount,
      };
  Object.assign(data, options.dataPatch ?? {});

  const gcmNonce = randomBytes(8).toString("hex").slice(0, 12);
  const associatedData = "transaction";
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(wechat.apiV3Key, "utf8"), Buffer.from(gcmNonce, "utf8"));
  cipher.setAAD(Buffer.from(associatedData, "utf8"));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify(data), "utf8"),
    cipher.final(),
    cipher.getAuthTag(),
  ]).toString("base64");

  const root: Record<string, unknown> = {
    id: "evt-b8-12-" + randomBytes(8).toString("hex"),
    create_time: new Date(context.nowSeconds() * 1000).toISOString(),
    resource_type: "encrypt-resource",
    event_type: options.eventType ?? "TRANSACTION.SUCCESS",
    summary: refund ? "退款成功" : "支付成功",
    resource: {
      algorithm: "AEAD_AES_256_GCM",
      ciphertext,
      associated_data: associatedData,
      nonce: gcmNonce,
      original_type: "transaction",
      ...(options.resourcePatch ?? {}),
    },
    ...(options.rootPatch ?? {}),
  };
  const body = JSON.stringify(root);
  const timestamp = String(context.nowSeconds() + (options.timestampOffsetSeconds ?? 0));
  const headerNonce = randomBytes(8).toString("hex");
  const signature = createSign("RSA-SHA256")
    .update(timestamp + String.fromCharCode(10) + headerNonce + String.fromCharCode(10) + body + String.fromCharCode(10), "utf8")
    .sign(context.fixturePlatformPrivateKeyPem, "base64");
  return {
    headers: {
      "wechatpay-timestamp": timestamp,
      "wechatpay-nonce": headerNonce,
      "wechatpay-serial": wechat.platformSerial,
      "wechatpay-signature": signature,
      ...(options.headerPatch ?? {}),
    },
    body,
  };
}

interface AlipayNotifyContext {
  readonly settings: PaymentsSettings;
  readonly platformPrivateKeyPem: string;
}

/** 构造一条 RSA2 签名的支付宝异步通知（待签串规则 = src/payments/shared.ts:73-81 canonicalString）。 */
function buildAlipayNotify(
  context: AlipayNotifyContext,
  options: AlipayNotifyOptions,
): Readonly<Record<string, string>> {
  const alipay = context.settings.alipay;
  const base: Record<string, string> = {
    notify_time: "2026-10-23 10:30:05",
    notify_type: "trade_status_sync",
    notify_id: "b812" + randomBytes(8).toString("hex"),
    app_id: alipay.appId,
    charset: "utf-8",
    version: "1.0",
    sign_type: "RSA2",
    trade_no: options.transactionId,
    out_trade_no: merchantOrderNo(options.orderId),
    trade_status: options.tradeStatus ?? "TRADE_SUCCESS",
    total_amount: amountOf(options.amountFen),
    seller_id: alipay.merchantId,
    buyer_id: "2088100000000001",
    gmt_payment: "2026-10-23 10:30:00",
    subject: "B8-12 生命周期会员",
    currency: "CNY",
    ...(options.patch ?? {}),
  };
  for (const key of options.omit ?? []) delete base[key];
  const signature =
    options.signature === null
      ? null
      : options.signature ?? createSign("RSA-SHA256").update(canonicalString(base), "utf8").sign(context.platformPrivateKeyPem, "base64");
  if (signature !== null) base["sign"] = signature;
  return base;
}
