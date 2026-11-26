import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import type { CloudConfig } from "../config.js";
import type { ContractSummary } from "../contract.js";
import { respondJson } from "../lib/rawJson.js";
import type { RouteHandler } from "./contract.js";

/**
 * 真实实现的端点（B8-1 只有 3 条：契约内的 /api/v1/health + 2 条文末说明的非契约探针）。
 */

export interface HealthRoutesOptions {
  readonly config: CloudConfig;
  readonly contract: ContractSummary;
  /** 进程启动时间（Date.now()），/healthz 用 uptimeMs */
  readonly startedAt: number;
}

/**
 * GET /api/v1/health —— 字段集合必须与 Spring 完全一致（ChartController.java:36-47）：
 * Map.of("status","UP","apiVersion","v1","coreVersion",core.version(),"coreConfigured",core.configured())
 * 顺序不承诺（Java Map.of 本身无序），字段名与取值语义逐字对齐。
 */
export function healthBody(config: CloudConfig): Record<string, unknown> {
  return {
    status: "UP",
    apiVersion: "v1",
    coreVersion: config.coreVersion,
    coreConfigured: config.coreConfigured,
  };
}

export function createHealthHandler(config: CloudConfig): RouteHandler {
  return (_request: FastifyRequest, reply: FastifyReply) => {
    respondJson(reply, healthBody(config));
  };
}

export function versionBody(config: CloudConfig, contract: ContractSummary): Record<string, unknown> {
  return {
    name: "horosa-mobile",
    service: "@horosa/cloud-node",
    version: config.version,
    apiVersion: "v1",
    coreVersion: config.coreVersion,
    coreConfigured: config.coreConfigured,
    contract: {
      version: contract.version,
      operations: contract.counts.operations,
      paths: contract.counts.paths,
      baselineEndpoints: contract.counts.baselineEndpoints,
      frozenSurfaceTotal: contract.counts.frozenSurfaceTotal,
    },
    node: process.version,
  };
}

export function healthzBody(config: CloudConfig, contract: ContractSummary, startedAt: number): Record<string, unknown> {
  return {
    status: "ok",
    version: config.version,
    uptimeMs: Math.max(0, Date.now() - startedAt),
    contract: { version: contract.version, operations: contract.counts.operations, paths: contract.counts.paths },
    node: process.version,
  };
}

export interface ExtraRoute {
  readonly method: "GET";
  readonly path: string;
  /** 为什么不在契约 paths 里（审计用，测试会逐条比对） */
  readonly reason: string;
}

/**
 * 非契约路由白名单（不在 docs/contract/openapi.v1.json 的 38 operations 里）。
 * 设计文档 §9.1 要求"Node 路由表与契约 paths 完全相等"，因此这 2 条必须是**显式白名单**：
 * 测试断言 extras 集合与这里完全一致，任何新增都会让契约一致性用例失败。
 *  - /api/v1/version：task-21 要求的部署探针（版本 + 契约条数），additive、不与任何冻结 path/method 冲突；
 *  - /healthz：设计文档 §3.7 明确的编排探针，刻意放在 /api/v1 之外，避免污染 wire。
 */
export const NON_CONTRACT_ROUTES: readonly ExtraRoute[] = [
  { method: "GET", path: "/api/v1/version", reason: "部署探针：版本与契约摘要（task-21 第 4 条要求）" },
  { method: "GET", path: "/healthz", reason: "编排探针（设计文档 §3.7：放在 /api/v1 之外）" },
];

export interface RegisteredExtraRoute {
  readonly method: "GET";
  readonly path: string;
  readonly reason: string;
}

export function registerExtraRoutes(app: FastifyInstance, options: HealthRoutesOptions): readonly RegisteredExtraRoute[] {
  const versionHandler: RouteHandler = (_request, reply) => {
    respondJson(reply, versionBody(options.config, options.contract));
  };
  const healthzHandler: RouteHandler = (_request, reply) => {
    respondJson(reply, healthzBody(options.config, options.contract, options.startedAt));
  };
  const handlers: Record<string, RouteHandler> = {
    "GET /api/v1/version": versionHandler,
    "GET /healthz": healthzHandler,
  };
  const registered: RegisteredExtraRoute[] = [];
  for (const route of NON_CONTRACT_ROUTES) {
    const handler = handlers[`${route.method} ${route.path}`];
    if (handler === undefined) throw new Error(`[cloud-node] 非契约路由缺少处理器：${route.method} ${route.path}`);
    app.route({ method: route.method, url: route.path, exposeHeadRoute: false, handler });
    registered.push(route);
  }
  if (registered.length !== NON_CONTRACT_ROUTES.length) {
    throw new Error("[cloud-node] 非契约路由注册数与白名单不一致");
  }
  return registered;
}
