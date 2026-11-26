import type { Principal } from "../auth/principal.js";
import { requireAdmin } from "../auth/principal.js";
import { apiErrors } from "../errors.js";
import { formatInstantLikeJava } from "../lib/instant.js";
import type { Confirmation } from "../payments/types.js";
import type { EntitlementRow, OrderRow, OrderStores, Provider } from "../repos/orders.js";
import type { PayScene, PaymentProviderPort } from "./providers.js";
import { isProvider, scenesFor } from "./providers.js";

/**
 * 订单域服务（B8-3b）：逐条对齐 Spring 的 OrderService
 * （backend/src/main/java/com/horosa/mobile/OrderService.java，231 行）。
 *
 * 对齐点（行号是 Java 原文）：
 * - 视图字段：product :23-37、order :39-53、entitlement :121-142
 * - 归属判定：own() :76-85 —— **他人订单返回 404 而不是 403**（刻意与 Java 一致，避免越权探测）
 * - 下单 :61-74（productId 必须 36 字 uuid、商品不存在或已下架都是 404）
 * - 支付预处理 :98-113（渠道/场景枚举 → 503 前置 → :109-110 409 ORDER_NOT_PAYABLE）
 * - 查单前置 :115-119（未选渠道 → 503 PAYMENT_NOT_CONFIGURED）
 * - 确认状态机 :144-219（幂等、金额/币种/渠道校验、CLOSED、PAID、REFUNDED、权益授予）
 * - 退款前置 :221-230（管理员 403、404、:225 409 ORDER_NOT_REFUNDABLE、503、REFUND_REQUESTED 审计）
 *
 * 参数校验口径对齐 Input.java:7-46（Jackson 语义）：必须是文本、codePointCount 区间、多余键即 400。
 */

export interface ProductView {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly amountFen: number;
  readonly durationDays: number;
  readonly enabled: boolean;
}

/** OrderService.java:39-53 —— 只有 6 个字段；provider/transactionId/durationDays 不对外暴露。 */
export interface OrderView {
  readonly id: string;
  readonly productId: string;
  readonly productName: string;
  readonly amountFen: number;
  readonly status: string;
  readonly createdAt: string;
}

export interface EntitlementView {
  readonly id: string;
  readonly orderId: string;
  readonly productId: string;
  readonly startsAt: string;
  readonly expiresAt: string;
}

/** OrderController.java:41-58 —— Map.of("provider","scene","orderId","payload")。 */
export interface PayResult {
  readonly provider: Provider;
  readonly scene: PayScene;
  readonly orderId: string;
  readonly payload: unknown;
}

export interface OrderService {
  /**
   * 渠道回调/主动查单的确认入口（B8-3c）：就是本文件内部的 confirm(:103-192)，
   * 即 OrderService.java:144-219 的状态机。对外暴露是为了让支付回调的 sink
   * （src/orders/runtime.ts 的 createOrderSink）直接复用它，而不是再写一套
   * 「回调 → 置 PAID → 授权益」的平行实现（两套必然在幂等/校验上分叉）。
   */
  confirm(confirmation: Confirmation): OrderView;

  listProducts(): readonly ProductView[];
  create(principal: Principal, body: unknown): OrderView;
  listOrders(principal: Principal): readonly OrderView[];
  getOrder(principal: Principal, id: string): OrderView;
  /** B8-3c：出站是异步 I/O（HTTP），备案为 Promise；状态机内部顺序不变（require → lock → 渠道 → update）。 */
  payOrder(principal: Principal, id: string, body: unknown, remoteAddress: string): Promise<PayResult>;
  syncOrder(principal: Principal, id: string): Promise<OrderView>;
  listEntitlements(principal: Principal): readonly EntitlementView[];
  refundOrder(principal: Principal, id: string): Promise<OrderView>;
}

export interface OrderServiceOptions {
  readonly stores: OrderStores;
  readonly providers: PaymentProviderPort;
  /** 注入时钟（默认 new Date()），只为让 expiresAt 可断言；生产不传。 */
  readonly now?: () => Date;
}

export function createOrderService(options: OrderServiceOptions): OrderService {
  const { stores, providers } = options;
  const now = options.now ?? ((): Date => new Date());

  function own(principal: Principal, id: string): OrderRow {
    const order = stores.orders.findById(id);
    if (order === null) throw apiErrors.notFound();
    if (order.userId !== principal.userId) throw apiErrors.notFound();
    return order;
  }

  function assertChannelMatches(confirmation: Confirmation, order: OrderRow): void {
    if (order.provider === null || order.provider !== confirmation.provider) {
      throw apiErrors.paymentVerificationFailed();
    }
    if (providers.setting(confirmation.provider, "app-id") !== confirmation.appId) {
      throw apiErrors.paymentVerificationFailed();
    }
    if (providers.setting(confirmation.provider, "merchant-id") !== confirmation.merchantId) {
      throw apiErrors.paymentVerificationFailed();
    }
    if (order.amountFen !== confirmation.amountFen) throw apiErrors.paymentVerificationFailed();
    if (confirmation.currency !== "CNY") throw apiErrors.paymentVerificationFailed();
  }

  function confirm(confirmation: Confirmation): OrderView {
    const found = stores.orders.findById(confirmation.orderId);
    if (found === null) throw apiErrors.paymentVerificationFailed();
    const order = stores.orders.lock(found.id);
    assertChannelMatches(confirmation, order);

    const success = confirmation.refund
      ? confirmation.state === "SUCCESS"
      : confirmation.provider === "wechat"
        ? confirmation.state === "SUCCESS"
        : confirmation.state === "TRADE_SUCCESS" || confirmation.state === "TRADE_FINISHED";

    if (!success) {
      if (confirmation.refund) {
        if (
          confirmation.state === "PROCESSING" ||
          confirmation.state === "ABNORMAL" ||
          confirmation.state === "CLOSED"
        ) {
          return view(order);
        }
      } else {
        if (
          order.status === "PENDING" &&
          (confirmation.state === "CLOSED" ||
            confirmation.state === "TRADE_CLOSED" ||
            confirmation.state === "REVOKED")
        ) {
          const closed = stores.orders.update({ ...order, status: "CLOSED" }, order.version);
          stores.audits.append("provider:" + confirmation.provider, "ORDER_CLOSED", order.id);
          return view(closed);
        }
        if (
          confirmation.state === "NOTPAY" ||
          confirmation.state === "USERPAYING" ||
          confirmation.state === "WAIT_BUYER_PAY" ||
          confirmation.state === "CLOSED" ||
          confirmation.state === "TRADE_CLOSED" ||
          confirmation.state === "REVOKED" ||
          confirmation.state === "PAYERROR"
        ) {
          return view(order);
        }
      }
      throw apiErrors.paymentVerificationFailed();
    }

    const transactionId: string | null =
      typeof confirmation.transactionId === "string" ? confirmation.transactionId : null;
    if (
      transactionId === null ||
      transactionId.trim() === "" ||
      [...transactionId].length > 100 ||
      (order.transactionId !== null && order.transactionId !== transactionId)
    ) {
      throw apiErrors.paymentVerificationFailed();
    }

    if (confirmation.refund) {
      // 幂等：已退款直接返回当前视图
      if (order.status === "REFUNDED") return view(order);
      if (!order.refundRequested || order.status !== "PAID") throw apiErrors.paymentVerificationFailed();
      const refunded = stores.orders.update({ ...order, status: "REFUNDED" }, order.version);
      const entitlement = stores.entitlements.findByOrderId(order.id);
      if (entitlement !== null) stores.entitlements.update({ ...entitlement, revoked: true });
      stores.audits.append("provider:" + confirmation.provider, "REFUND_CONFIRMED", order.id);
      return view(refunded);
    }

    // 幂等：已支付/已退款直接返回（重复回调不重复授予权益）
    if (order.status === "PAID" || order.status === "REFUNDED") return view(order);
    if (order.status !== "PENDING") throw apiErrors.paymentVerificationFailed();
    const reused = stores.orders.findByProviderTransaction(confirmation.provider, transactionId);
    if (reused !== null && reused.id !== order.id) throw apiErrors.paymentVerificationFailed();

    const paidAt = now();
    const paid = stores.orders.update({ ...order, status: "PAID", transactionId }, order.version);
    const startsAt = paidAt;
    const expiresAt = new Date(paidAt.getTime() + order.durationDays * 86_400_000);
    stores.entitlements.insert({
      orderId: order.id,
      userId: order.userId,
      productId: order.productId,
      startsAt,
      expiresAt,
      revoked: false,
    });
    stores.audits.append("provider:" + confirmation.provider, "ENTITLEMENT_GRANTED", order.id);
    return view(paid);
  }

  return {
    // 状态机本体在上面 :103-192；这里只把同一个函数暴露给 sinks（不在对象字面量里重新实现）
    confirm,

    listProducts(): readonly ProductView[] {
      return stores.products.listEnabled().map(productView);
    },

    create(principal: Principal, body: unknown): OrderView {
      const node = bodyObject(body);
      onlyFields(node, ["productId"]);
      const productId = textField(node, "productId", 36, 36);
      const product = stores.products.findById(productId);
      if (product === null) throw apiErrors.notFound();
      if (!product.enabled) throw apiErrors.notFound();
      const order = stores.orders.insert({
        userId: principal.userId,
        productId: product.id,
        productName: product.name,
        amountFen: product.amountFen,
        durationDays: product.durationDays,
        status: "PENDING",
        provider: null,
        transactionId: null,
        refundRequested: false,
      });
      return view(order);
    },

    listOrders(principal: Principal): readonly OrderView[] {
      return stores.orders.listByUser(principal.userId).map(view);
    },

    getOrder(principal: Principal, id: string): OrderView {
      return view(own(principal, id));
    },

    async payOrder(principal: Principal, id: string, body: unknown, remoteAddress: string): Promise<PayResult> {
      const order = own(principal, id);
      const node = bodyObject(body);
      onlyFields(node, ["provider", "scene"]);
      const providerText = textField(node, "provider", 1, 10);
      const sceneText = textField(node, "scene", 1, 10);
      if (!isProvider(providerText)) throw apiErrors.invalidInput();
      const scenes = scenesFor(providerText);
      if (!scenes.includes(sceneText as PayScene)) throw apiErrors.invalidInput();
      const provider: Provider = providerText;
      const scene = sceneText as PayScene;
      // 503 先于 409：与 Java 的 prepare() 顺序一致（OrderService.java:103-111）
      providers.require(provider);
      const locked = stores.orders.lock(order.id);
      if (locked.status !== "PENDING" || (locked.provider !== null && locked.provider !== provider)) {
        throw apiErrors.orderNotPayable();
      }
      const prepared: OrderRow = { ...locked, provider };
      // 已登记风险（docs/architecture/2026-10-23-b8-3c-outbound.md）：await 期间 lock 不放，
      // 内存仓储无事务，两请求可能各自拿到同一 version 后先成功更新、后者 CAS 失败 → 409/500。
      // 与 Java 的 @Transactional 不同；换成 PG 仓储时这里要改成「下单前先落 provider 再发请求」。
      const payload = await providers.pay(prepared, scene, remoteAddress);
      stores.orders.update(prepared, locked.version);
      return { provider, scene, orderId: prepared.id, payload };
    },

    async syncOrder(principal: Principal, id: string): Promise<OrderView> {
      const order = own(principal, id);
      if (order.provider === null) throw apiErrors.paymentNotConfigured();
      const confirmation = await providers.sync(order);
      return confirm(confirmation);
    },

    listEntitlements(principal: Principal): readonly EntitlementView[] {
      return stores.entitlements.listActiveByUser(principal.userId).map(entitlementView);
    },

    async refundOrder(principal: Principal, id: string): Promise<OrderView> {
      requireAdmin(principal);
      const found = stores.orders.findById(id);
      if (found === null) throw apiErrors.notFound();
      const locked = stores.orders.lock(found.id);
      if (locked.status !== "PAID") throw apiErrors.orderNotRefundable();
      providers.require(locked.provider);
      const requested: OrderRow = { ...locked, refundRequested: true };
      // 先向渠道发起退款：失败（503/501/502）时与 Java @Transactional 回滚等价，不留下 refundRequested
      const confirmation = await providers.refund(requested);
      assertChannelMatches(confirmation, requested);
      stores.orders.update(requested, locked.version);
      stores.audits.append(principal.userId, "REFUND_REQUESTED", requested.id);
      return confirm(confirmation);
    },
  };
}

export function view(order: OrderRow): OrderView {
  return {
    id: order.id,
    productId: order.productId,
    productName: order.productName,
    amountFen: order.amountFen,
    status: order.status,
    // B8-3c：Instant.toString() 口径（整秒不带小数、整毫秒 3 位），不是 Date.toISOString() 的固定 3 位
    createdAt: formatInstantLikeJava(order.createdAt),
  };
}

export function productView(product: {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly amountFen: number;
  readonly durationDays: number;
  readonly enabled: boolean;
}): ProductView {
  return {
    id: product.id,
    name: product.name,
    description: product.description,
    amountFen: product.amountFen,
    durationDays: product.durationDays,
    enabled: product.enabled,
  };
}

export function entitlementView(entitlement: EntitlementRow): EntitlementView {
  return {
    id: entitlement.id,
    orderId: entitlement.orderId,
    productId: entitlement.productId,
    startsAt: formatInstantLikeJava(entitlement.startsAt),
    expiresAt: formatInstantLikeJava(entitlement.expiresAt),
  };
}

type JsonObject = Readonly<Record<string, unknown>>;

/** Input.fields（Input.java:38-46）：非 JSON 对象 → 400；出现未允许键 → 400（Jackson 严格口径）。 */
export function bodyObject(body: unknown): JsonObject {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw apiErrors.invalidInput();
  return body as JsonObject;
}

export function onlyFields(node: JsonObject, allowed: readonly string[]): void {
  for (const key of Object.keys(node)) {
    if (!allowed.includes(key)) throw apiErrors.invalidInput();
  }
}

/** Input.text（Input.java:7-14）：必须 textual；codePointCount 落在 [min,max]；否则 400。 */
export function textField(node: JsonObject, key: string, min: number, max: number): string {
  const value = node[key];
  if (typeof value !== "string") throw apiErrors.invalidInput();
  const length = [...value].length;
  if (length < min || length > max) throw apiErrors.invalidInput();
  return value;
}
