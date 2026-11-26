import type { FastifyRequest } from "fastify";

import { unauthenticatedPrincipal, type PrincipalResolver } from "../auth/principal.js";
import { respondJson } from "../lib/rawJson.js";
import { loadPaymentsSettings } from "../payments/config.js";
import type { Confirmation, PaymentSink } from "../payments/types.js";
import { createMemoryOrderStores, type OrderStores } from "../repos/orders.js";
import type { RouteHandler } from "../routes/contract.js";
import { createConfiguredProviderPort, type PaymentProviderPort } from "./providers.js";
import { createOrderService, type OrderService } from "./service.js";
import { seedShadowProduct } from "../testing/shadowSeed.js";

/**
 * 订单域装配（B8-3c）：**唯一**装配入口是 createOrderRuntime()。
 *
 * 为什么要它：支付回调（src/payments/handlers.ts）需要一个 PaymentSink，而 sink 必须落到
 * 与 8 条订单端点**同一个** OrderService 实例上——否则回调确认的订单在 /orders 里看不见
 * （两个内存仓储各自持有自己的 Map）。所以 handlers 与 sink 必须同源产出：
 *
 *   const runtime = createOrderRuntime();
 *   app 的 implemented 表：...runtime.handlers
 *   支付回调 options.sink = runtime.sink
 *
 * 8 条契约端点（key 必须是契约里的 "<METHOD> <path>" 原样模板，src/routes/contract.ts:41-43 的
 * routeKey，不在契约里会在启动时直接抛错，contract.ts:51-55）。路径取自
 * docs/contract/openapi.v1.json：
 * | key                                            | operationId                | Java 来源                         |
 * | GET /api/v1/products                           | getProducts                | OrderController.java:19-22        |
 * | POST /api/v1/orders                            | postOrders                 | OrderController.java:24-28        |
 * | GET /api/v1/orders                             | getOrders                  | OrderController.java:30-33        |
 * | GET /api/v1/orders/{id}                        | getOrdersById              | OrderController.java:35-39        |
 * | POST /api/v1/orders/{id}/pay                   | postOrdersByIdPay          | OrderController.java:41-58        |
 * | POST /api/v1/orders/{id}/sync                  | postOrdersByIdSync         | OrderController.java:60-64        |
 * | GET /api/v1/me/entitlements                    | getMeEntitlements          | OrderController.java:66-69        |
 * | POST /api/v1/admin/orders/{id}/refund          | postAdminOrdersByIdRefund  | OrderController.java:71-75        |
 *
 * 未在本模块实现的契约端点（仍 501，属其他批次）：
 * GET /api/v1/admin/orders（AdminController.java:48-54）、POST /api/v1/admin/products（:56-73））；
 * 两条支付回调（B8-2 已实现，见 src/payments/handlers.ts）。
 */

export interface OrderHandlerOptions {
  /** 注入仓储（测试用内存实现；B8-4 换成 PG 适配器） */
  readonly stores?: OrderStores;
  /** 注入渠道端口（测试用假实现；生产默认按 HOROSA_* 环境变量判配置） */
  readonly providers?: PaymentProviderPort;
  /** 鉴权接缝：默认一律 401（B8-3a 接线，见 src/auth/principal.ts） */
  readonly resolvePrincipal?: PrincipalResolver;
  /** 注入时钟（测试断言 expiresAt 用） */
  readonly now?: () => Date;
}

export interface OrderRuntime {
  /** 8 条契约端点处理器（可直接展开进 app.ts 的 implemented 默认表） */
  readonly handlers: Readonly<Record<string, RouteHandler>>;
  /** 支付回调 → OrderService.confirm 的适配器（与 handlers 共享同一个仓储/服务实例） */
  readonly sink: PaymentSink;
  /** 同一个服务实例（测试可直接驱动 confirm()，不必走 HTTP） */
  readonly service: OrderService;
  /**
   * B8-10：与 handlers/service 共享的**同一批**仓储实例。
   * 管理台（admin/orders、admin/products）必须从这里取 orders/products/audits，
   * 否则 GET /api/v1/admin/orders 恒空、POST /api/v1/admin/products 写进第二张商品表
   * （影子对拍 knownGaps P1/P2，见 docs/architecture/2026-10-23-b8-10-admin-wiring.md）。
   */
  readonly stores: OrderStores;
}

/**
 * PaymentSink 适配器：回调侧只有 confirmation 一个入参，
 * 语义与 Java 的 OrderService.confirm(Confirmation)（OrderService.java:144-219）一一对应。
 * 抛出的 ApiError 由 app.ts 的 errorHandler 转成 400 PAYMENT_VERIFICATION_FAILED。
 */
export function createOrderSink(service: OrderService): PaymentSink {
  return {
    confirm(confirmation: Confirmation): void {
      service.confirm(confirmation);
    },
  };
}

export function createOrderRuntime(options: OrderHandlerOptions = {}): OrderRuntime {
  const stores = options.stores ?? createMemoryOrderStores();
  // 影子对拍专用商品种子（默认不生效：未设 HOROSA_SHADOW_PRODUCT_ID 时直接返回）
  seedShadowProduct({ env: process.env, products: stores.products });
  const providers = options.providers ?? createConfiguredProviderPort(loadPaymentsSettings());
  const service = createOrderService({ stores, providers, now: options.now });
  const resolvePrincipal = options.resolvePrincipal ?? unauthenticatedPrincipal;

  const handlers: Record<string, RouteHandler> = {
    // OrderController.java:19-22 —— 商品列表不鉴权（契约 security = []）
    "GET /api/v1/products": (_request, reply) => {
      respondJson(reply, service.listProducts());
    },

    // OrderController.java:24-28 —— 请求体只允许 {"productId": "<36 字 uuid>"}
    "POST /api/v1/orders": async (request, reply) => {
      respondJson(reply, service.create(await resolvePrincipal(request), request.body));
    },

    // OrderController.java:30-33 —— 当前用户订单，createdAt 降序
    "GET /api/v1/orders": async (request, reply) => {
      respondJson(reply, service.listOrders(await resolvePrincipal(request)));
    },

    // OrderController.java:35-39 —— 他人订单同样 404（OrderService.java:76-85）
    "GET /api/v1/orders/{id}": async (request, reply) => {
      respondJson(reply, service.getOrder(await resolvePrincipal(request), pathId(request)));
    },

    // OrderController.java:41-58 —— 返回 {provider, scene, orderId, payload}
    "POST /api/v1/orders/{id}/pay": async (request, reply) => {
      const principal = await resolvePrincipal(request);
      respondJson(reply, await service.payOrder(principal, pathId(request), request.body, request.ip));
    },

    // OrderController.java:60-64 —— 主动查单 + 确认
    "POST /api/v1/orders/{id}/sync": async (request, reply) => {
      respondJson(reply, await service.syncOrder(await resolvePrincipal(request), pathId(request)));
    },

    // OrderController.java:66-69 —— 未吊销的权益，createdAt 降序
    "GET /api/v1/me/entitlements": async (request, reply) => {
      respondJson(reply, service.listEntitlements(await resolvePrincipal(request)));
    },

    // OrderController.java:71-75 —— 管理员 403、404、409 ORDER_NOT_REFUNDABLE、503 逐条对齐
    "POST /api/v1/admin/orders/{id}/refund": async (request, reply) => {
      respondJson(reply, await service.refundOrder(await resolvePrincipal(request), pathId(request)));
    },
  };

  return Object.freeze({
    handlers: Object.freeze(handlers),
    sink: createOrderSink(service),
    service,
    stores,
  });
}

/**
 * 兼容入口：B8-3b 的测试按 createOrderHandlers(options) 只需要 handlers。
 * 生产装配请用 createOrderRuntime()，否则 sink 会落到**另一个**服务实例上。
 */
export function createOrderHandlers(options: OrderHandlerOptions = {}): Readonly<Record<string, RouteHandler>> {
  return createOrderRuntime(options).handlers;
}

/**
 * 默认装配（进程内单例）：空内存商品表 + 环境变量渠道配置 + 一律 401。
 * 商品数据要等 B8-4 的 PG 适配器落库后才有；在此之前 GET /api/v1/products 返回 []。
 * app.ts 不直接用这个单例，而是自己 createOrderRuntime()，避免测试之间共享内存状态。
 */
export const DEFAULT_ORDER_RUNTIME: OrderRuntime = createOrderRuntime();
export const ORDER_HANDLERS: Readonly<Record<string, RouteHandler>> = DEFAULT_ORDER_RUNTIME.handlers;
export const ORDER_SINK: PaymentSink = DEFAULT_ORDER_RUNTIME.sink;

function pathId(request: FastifyRequest): string {
  const params = request.params;
  if (typeof params !== "object" || params === null) return "";
  const id = (params as Record<string, unknown>).id;
  return typeof id === "string" ? id : "";
}
