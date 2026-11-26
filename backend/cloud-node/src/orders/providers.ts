import { apiErrors } from "../errors.js";
import type { AlipaySettings, PaymentsSettings, WechatSettings } from "../payments/config.js";
import { requireAlipay, requireWechat } from "../payments/config.js";
import { createAlipayOutbound } from "../payments/outbound/alipay.js";
import { createFetchTransport, type HttpTransport } from "../payments/outbound/transport.js";
import { createWechatOutbound } from "../payments/outbound/wechat.js";
import type { Confirmation } from "../payments/types.js";
import type { OrderRow, Provider } from "../repos/orders.js";

/**
 * 支付渠道端口（B8-3b）。
 *
 * Spring 侧等价物是 ProviderGateway（backend/src/main/java/com/horosa/mobile/ProviderGateway.java）：
 * - require(provider)  = ProviderGateway.java:54-66，缺配置即 503 PAYMENT_NOT_CONFIGURED
 * - setting(provider,k) = ProviderGateway.java:50-52，直接读 horosa.payments.<provider>.<k>，缺省空串
 * - pay/sync/refund    = ProviderGateway.java:227-309 / :360-397 / :399-455
 *
 * B8-3c（task-39 item3）已把出站签名与 HTTP 组装迁到 src/payments/outbound/*，语义逐行对齐 Java：
 * - 微信：wechat.ts（待签串、Authorization、响应平台公钥验签、pay/sync/refund）
 * - 支付宝：alipay.ts（AlipaySignature.getSignContent 待签串、公共参数、响应验签、pay/sync/refund）
 * - HTTP 用可注入的 HttpTransport（src/payments/outbound/transport.ts）：默认 fetch，测试注入 fake，
 *   因此**模块加载与冷启动不发任何网络请求**（冷启动零网络断言仍成立）。
 *
 * 一处刻意差异（已登记 docs/architecture/2026-10-23-b8-3c-outbound.md）：
 * Java 把 outbound 抛出的 IOException/InterruptedException/ExecutionException 统一压成 502，
 * 这里由 transport 统一转 502（apiErrors.paymentProviderUnavailable），语义一致。
 */

export type PayScene = "app" | "h5" | "native" | "page";

/** OrderService.java:98-113 prepare()：微信只有 app/h5/native，支付宝多一个 page。 */
export const WECHAT_SCENES: readonly PayScene[] = Object.freeze(["app", "h5", "native"]);
export const ALIPAY_SCENES: readonly PayScene[] = Object.freeze(["app", "h5", "native", "page"]);

export function isProvider(value: string): value is Provider {
  return value === "wechat" || value === "alipay";
}

export function scenesFor(provider: Provider): readonly PayScene[] {
  return provider === "wechat" ? WECHAT_SCENES : ALIPAY_SCENES;
}

/** ProviderGateway.java:50-52 setting() 的键（kebab 形态，与 Java 逐字一致）。 */
export type ProviderSettingKey =
  | "app-id"
  | "merchant-id"
  | "notify-url"
  | "return-url"
  | "serial"
  | "platform-serial"
  | "private-key-path"
  | "public-key-path"
  | "api-v3-key";

export interface PaymentProviderPort {
  /** ProviderGateway.java:54-66；provider 为 null（订单未选渠道）时 Java 会 NPE 前先被 prepare 拦住，这里按 503 处理。 */
  require(provider: Provider | null): void;
  /** ProviderGateway.java:50-52；未配置返回空串（与 Java 一致，禁止返回 undefined）。 */
  setting(provider: Provider, key: ProviderSettingKey): string;
  /** ProviderGateway.java:227-309：下单（返回渠道原始 payload，原样透传给客户端）。 */
  pay(order: OrderRow, scene: PayScene, remoteAddress: string): Promise<unknown>;
  /** ProviderGateway.java:360-397：主动查单 → Confirmation。 */
  sync(order: OrderRow): Promise<Confirmation>;
  /** ProviderGateway.java:399-455：主动退款 → Confirmation（refund=true）。 */
  refund(order: OrderRow): Promise<Confirmation>;
}

export function wechatSettingValue(settings: WechatSettings, key: ProviderSettingKey): string {
  switch (key) {
    case "app-id":
      return settings.appId;
    case "merchant-id":
      return settings.merchantId;
    case "notify-url":
      return settings.notifyUrl;
    case "serial":
      return settings.serial;
    case "platform-serial":
      return settings.platformSerial;
    case "api-v3-key":
      return settings.apiV3Key;
    case "private-key-path":
      return settings.privateKeyPath;
    case "public-key-path":
      return settings.publicKeyPath;
    case "return-url":
      return "";
    default:
      return "";
  }
}

export function alipaySettingValue(settings: AlipaySettings, key: ProviderSettingKey): string {
  switch (key) {
    case "app-id":
      return settings.appId;
    case "merchant-id":
      return settings.merchantId;
    case "notify-url":
      return settings.notifyUrl;
    case "return-url":
      return settings.returnUrl;
    case "private-key-path":
      return settings.privateKeyPath;
    case "public-key-path":
      return settings.publicKeyPath;
    default:
      return "";
  }
}

/** 出站依赖注入点：生产用默认值（fetch + 真时钟 + randomUUID），测试注入 fake transport/固定时间。 */
export interface ProviderPortDeps {
  readonly transport?: HttpTransport;
  readonly nowSeconds?: () => number;
  readonly now?: () => Date;
  readonly timestampText?: () => string;
  readonly newNonce?: () => string;
}

/**
 * 生产装配：按 HOROSA_* 环境变量判配置（src/payments/config.ts:65-110），出站走 outbound/*。
 *
 * 注意 require() 先行：未配置时所有出站入口都先抛 503 PAYMENT_NOT_CONFIGURED，
 * 不会走到签名/网络（对应 Java pay/sync/refund 首行的 require(o.provider)）。
 */
export function createConfiguredProviderPort(
  settings: PaymentsSettings,
  deps: ProviderPortDeps = {},
): PaymentProviderPort {
  const transport = deps.transport ?? createFetchTransport();
  const wechat = createWechatOutbound({
    settings: settings.wechat,
    transport,
    nowSeconds: deps.nowSeconds,
    newNonce: deps.newNonce,
  });
  const alipay = createAlipayOutbound({
    settings: settings.alipay,
    transport,
    now: deps.now,
    timestampText: deps.timestampText,
  });

  function requireProvider(provider: Provider | null): Provider {
    if (provider === null) throw apiErrors.paymentNotConfigured();
    if (provider === "wechat") requireWechat(settings.wechat);
    else requireAlipay(settings.alipay);
    return provider;
  }

  return {
    require(provider: Provider | null): void {
      requireProvider(provider);
    },
    setting(provider: Provider, key: ProviderSettingKey): string {
      return provider === "wechat" ? wechatSettingValue(settings.wechat, key) : alipaySettingValue(settings.alipay, key);
    },
    // 三个方法显式 async：require 抛 503 时必须是 rejected promise，
    // 不能同步 throw（否则 service 的 await 之前的调用点会变成同步异常，调用方 try/catch 行为不同）。
    async pay(order: OrderRow, scene: PayScene, remoteAddress: string): Promise<unknown> {
      requireProvider(order.provider);
      return order.provider === "wechat"
        ? wechat.pay(order, scene, remoteAddress)
        : alipay.pay(order, scene, remoteAddress);
    },
    async sync(order: OrderRow): Promise<Confirmation> {
      requireProvider(order.provider);
      return order.provider === "wechat" ? wechat.sync(order) : alipay.sync(order);
    },
    async refund(order: OrderRow): Promise<Confirmation> {
      requireProvider(order.provider);
      return order.provider === "wechat" ? wechat.refund(order) : alipay.refund(order);
    },
  };
}
