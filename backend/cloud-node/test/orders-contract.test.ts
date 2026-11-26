import { describe, expect, it } from "vitest";

import { buildServer } from "../src/app.js";
import { ORDER_HANDLERS } from "../src/routes/orders.js";
import { configFromEnv, contractFromConfig, readSpecOperations, routeKeyOf, sampleUrl } from "./helpers.js";

/**
 * 订单域装配测试（B8-3b）：证明 ORDER_HANDLERS 的 8 个 key 与 docs/contract/openapi.v1.json 逐条对齐，
 * 并且注入后只有这 8 条从 501 变成真实实现。
 * 期望值**独立读 spec**（readSpecOperations），不复用 src/contract.ts 的解析结果。
 */

const config = configFromEnv();
const contract = contractFromConfig(config);
const specOperations = readSpecOperations(config.specPath);
const specByKey = new Map(specOperations.map((operation) => [routeKeyOf(operation), operation]));

const EXPECTED: readonly { readonly key: string; readonly operationId: string }[] = [
  { key: "GET /api/v1/products", operationId: "getProducts" },
  { key: "POST /api/v1/orders", operationId: "postOrders" },
  { key: "GET /api/v1/orders", operationId: "getOrders" },
  { key: "GET /api/v1/orders/{id}", operationId: "getOrdersById" },
  { key: "POST /api/v1/orders/{id}/pay", operationId: "postOrdersByIdPay" },
  { key: "POST /api/v1/orders/{id}/sync", operationId: "postOrdersByIdSync" },
  { key: "GET /api/v1/me/entitlements", operationId: "getMeEntitlements" },
  { key: "POST /api/v1/admin/orders/{id}/refund", operationId: "postAdminOrdersByIdRefund" },
];

describe("ORDER_HANDLERS 与契约逐条对齐（src/routes/contract.ts:41-55）", () => {
  it("恰好 8 个 key，且每个 key 都在契约 operations 里（不在则启动抛错）", () => {
    const keys = Object.keys(ORDER_HANDLERS).sort();
    expect(keys).toEqual(EXPECTED.map((item) => item.key).sort());
    for (const key of keys) {
      expect(specByKey.has(key), key).toBe(true);
    }
  });

  it("operationId 与 spec 完全一致", () => {
    for (const item of EXPECTED) {
      expect(specByKey.get(item.key)?.operationId, item.key).toBe(item.operationId);
    }
  });

  it("每条 handler 都是函数（装配后由 registerContractRoutes 直接挂载）", () => {
    for (const key of Object.keys(ORDER_HANDLERS)) {
      expect(typeof ORDER_HANDLERS[key], key).toBe("function");
    }
  });
});

describe("注入 ORDER_HANDLERS 后的装配计数（src/app.ts:88-108）", () => {
  it("契约 38 条全部注册；B8-6 起默认表已 38/38（订单域 8 条本就同 key），注入只是覆盖同一批 handler", async () => {
    const app = await buildServer({ config, contract, implemented: ORDER_HANDLERS });
    try {
      expect(app.horosa.routes).toHaveLength(contract.counts.operations);
      const implemented = app.horosa.routes.filter((route) => route.implemented);
      expect(implemented).toHaveLength(contract.counts.operations);
      for (const item of EXPECTED) {
        const route = app.horosa.routes.find((candidate) => routeKeyOf(candidate) === item.key);
        expect(route, item.key).toBeDefined();
        expect(route?.implemented, item.key).toBe(true);
        expect(route?.operationId, item.key).toBe(item.operationId);
      }
      expect(app.horosa.routes.filter((route) => !route.implemented)).toHaveLength(0);
    } finally {
      await app.close();
    }
  });

  it("两条管理端点已由 B8-5 接管：不再是 501（未带凭据 → 401 UNAUTHORIZED）", async () => {
    const app = await buildServer({ config, contract, implemented: ORDER_HANDLERS });
    try {
      for (const key of ["GET /api/v1/admin/orders", "POST /api/v1/admin/products"]) {
        const operation = specByKey.get(key);
        expect(operation, key).toBeDefined();
        if (operation === undefined) continue;
        const response = await app.inject({ method: operation.method, url: sampleUrl(operation), payload: {} });
        expect(response.statusCode, key).toBe(401);
        expect((response.json() as { code: string }).code).toBe("UNAUTHORIZED");
      }
    } finally {
      await app.close();
    }
  });

  it("默认 ORDER_HANDLERS 用生产默认解析器：GET /products 开放，其余 7 条一律 401", async () => {
    const app = await buildServer({ config, contract, implemented: ORDER_HANDLERS });
    try {
      const products = await app.inject({ method: "GET", url: "/api/v1/products" });
      expect(products.statusCode).toBe(200);
      expect(products.body).toBe("[]");

      const unauthenticated = [
        { method: "POST" as const, url: "/api/v1/orders", payload: {} },
        { method: "GET" as const, url: "/api/v1/orders" },
        { method: "GET" as const, url: "/api/v1/orders/00000000-0000-4000-8000-000000000000" },
        { method: "POST" as const, url: "/api/v1/orders/00000000-0000-4000-8000-000000000000/pay", payload: {} },
        { method: "POST" as const, url: "/api/v1/orders/00000000-0000-4000-8000-000000000000/sync" },
        { method: "GET" as const, url: "/api/v1/me/entitlements" },
        { method: "POST" as const, url: "/api/v1/admin/orders/00000000-0000-4000-8000-000000000000/refund" },
      ];
      for (const request of unauthenticated) {
        const response = await app.inject(request);
        expect(response.statusCode, request.method + " " + request.url).toBe(401);
        expect(response.json()).toEqual({ code: "UNAUTHORIZED", message: "账号或凭据无效，请登录" });
      }
    } finally {
      await app.close();
    }
  });

  it("注入不在契约里的 key → 启动直接抛错（负例，contract.ts:51-55）", async () => {
    await expect(
      buildServer({ config, contract, implemented: { "GET /api/v1/not-in-contract": () => undefined } }),
    ).rejects.toThrow(/已实现处理器不在契约中/);
  });

  it("同路径不同方法仍走 405 口径（ErrorAdvice.java:54-57，app.ts:124-136）", async () => {
    const app = await buildServer({ config, contract, implemented: ORDER_HANDLERS });
    try {
      const response = await app.inject({ method: "DELETE", url: "/api/v1/products" });
      expect(response.statusCode).toBe(405);
      expect((response.json() as { code: string }).code).toBe("METHOD_NOT_ALLOWED");
    } finally {
      await app.close();
    }
  });
});
