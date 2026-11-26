import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import type { ContractOperation, ContractSummary, HttpMethod, MigrationBatch } from "../contract.js";
import { apiErrors } from "../errors.js";
import { registerRawBodyRoute } from "../http/paymentBody.js";

/**
 * 契约派生路由表：把 docs/contract/openapi.v1.json 的 operations 逐条注册到 Fastify。
 * 禁止手抄 —— 唯一入参是 contract.operations（本文件不含任何字面量路径）。
 * 未实现端点统一 501，错误体 { code:"NOT_IMPLEMENTED", message:"<METHOD> <path> not migrated (B8-x)" }。
 */

export type RouteHandler = (request: FastifyRequest, reply: FastifyReply) => Promise<void> | void;

export interface RegisteredRoute {
  readonly method: HttpMethod;
  /** OpenAPI 模板路径（带 {param}） */
  readonly path: string;
  /** Fastify 路径（带 :param） */
  readonly fastifyPath: string;
  readonly operationId: string;
  readonly batch: MigrationBatch;
  readonly implemented: boolean;
}

/**
 * 需要"原始字节"的端点（支付回调验签）：在封装作用域内覆盖 content-type parser 为 buffer，
 * 并给该路由设独立体限（B8-2，详见 src/http/paymentBody.ts）。
 */
export interface RawBodyRouteHandler {
  readonly handler: RouteHandler;
  readonly rawBodyLimitBytes?: number;
  /** 默认支付回调的 json/text/form 三种；普通 JSON 端点传 ["application/json"]（B8-4）。 */
  readonly rawBodyContentTypes?: readonly string[];
}

export interface RegisterContractRoutesOptions {
  readonly contract: ContractSummary;
  /** key = "<METHOD> <path>"（OpenAPI 模板路径）；不在契约里的 key 会在启动时抛错。 */
  readonly implemented: Readonly<Record<string, RouteHandler | RawBodyRouteHandler>>;
}

export function routeKey(method: string, path: string): string {
  return `${method.toUpperCase()} ${path}`;
}

export function registerContractRoutes(
  app: FastifyInstance,
  options: RegisterContractRoutesOptions,
): readonly RegisteredRoute[] {
  const { contract, implemented } = options;
  const knownKeys = new Set(contract.operations.map((operation) => routeKey(operation.method, operation.path)));
  for (const key of Object.keys(implemented)) {
    if (!knownKeys.has(key)) {
      throw new Error(`[cloud-node] 已实现处理器不在契约中：${key}（契约里没有该 method+path）`);
    }
  }

  const routes: RegisteredRoute[] = [];
  for (const operation of contract.operations) {
    const key = routeKey(operation.method, operation.path);
    const entry = implemented[key];
    const route = entry === undefined ? undefined : isRawBodyRoute(entry) ? entry : { handler: entry };
    if (route === undefined) {
      app.route({
        method: operation.method,
        url: operation.fastifyPath,
        // 路由表与契约严格 1:1，不自动生成 HEAD 影子路由（否则路由集合会多于契约）。
        exposeHeadRoute: false,
        handler: notImplemented(operation),
      });
    } else if (route.rawBodyLimitBytes !== undefined) {
      // 支付回调：在封装插件里注册，parser 覆盖不外溢到其它契约端点（B8-2）
      registerRawBodyRoute(app, {
        method: operation.method,
        url: operation.fastifyPath,
        handler: route.handler,
        limitBytes: route.rawBodyLimitBytes,
        contentTypes: route.rawBodyContentTypes,
      });
    } else {
      app.route({
        method: operation.method,
        url: operation.fastifyPath,
        exposeHeadRoute: false,
        handler: route.handler,
      });
    }
    routes.push({
      method: operation.method,
      path: operation.path,
      fastifyPath: operation.fastifyPath,
      operationId: operation.operationId,
      batch: operation.batch,
      implemented: entry !== undefined,
    });
  }

  if (routes.length !== contract.operations.length) {
    throw new Error(
      `[cloud-node] 路由注册数与契约 operations 不一致：注册 ${routes.length}，契约 ${contract.operations.length}`,
    );
  }
  return routes;
}

function isRawBodyRoute(entry: RouteHandler | RawBodyRouteHandler): entry is RawBodyRouteHandler {
  return (
    typeof entry === "object" && entry !== null && typeof (entry as RawBodyRouteHandler).handler === "function"
  );
}

function notImplemented(operation: ContractOperation): RouteHandler {
  return (_request, _reply) => {
    throw apiErrors.notImplemented(operation.method, operation.path, operation.batch);
  };
}
