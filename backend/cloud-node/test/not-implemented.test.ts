import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";

import { buildServer } from "../src/app.js";
import { loadContract } from "../src/contract.js";
import { apiErrors } from "../src/errors.js";
import { configFromEnv, contractFromConfig, createApp, writeTempSpec } from "./helpers.js";

/**
 * 验收项 ② ③：NOT_IMPLEMENTED 501 兜底机制、未知路径 404、同路径错方法 405。
 * 默认装配表已把 41 条契约端点全部接到真实 handler（501 桩 0），
 * 因此 501 只作为「契约新增但尚未接线」的兜底机制存在（用临时 spec 验证），本文件不再声称有 N 个桩。
 * 错误体形状必须与 Spring ApiError.java:28-33 完全一致：{ code, message }。
 */

const config = configFromEnv();
const contract = contractFromConfig(config);

let app: FastifyInstance;

beforeAll(async () => {
  app = await createApp();
});

afterAll(async () => {
  await app.close();
});

describe("501 兜底机制（默认装配 41/41，无桩）", () => {
  it("默认装配：契约 operation 全部真实实现", () => {
    expect(app.horosa.routes).toHaveLength(contract.counts.operations);
    expect(app.horosa.routes.filter((route) => route.implemented)).toHaveLength(contract.counts.operations);
    expect(app.horosa.routes.filter((route) => !route.implemented)).toHaveLength(0);
  });

  it("兜底机制仍在：临时 spec 新增的 operation 自动 501 + NOT_IMPLEMENTED（message 含 method/path/批次）", async () => {
    const temp = writeTempSpec((doc) => {
      const paths = doc.paths as Record<string, Record<string, unknown>>;
      paths["/api/v1/zzz/unmigrated"] = {
        get: { operationId: "getZzzUnmigrated", tags: ["zzz"], summary: "未接线兜底用例" },
      };
      const meta = doc["x-contract"] as { counts: { operations: number; paths: number; frozenSurfaceTotal: number } };
      meta.counts.operations += 1;
      meta.counts.paths += 1;
      meta.counts.frozenSurfaceTotal += 1;
    });
    const tempContract = loadContract({ repoRoot: config.repoRoot, specPath: temp.file });
    const tempApp = await buildServer({ config, contract: tempContract });
    try {
      expect(tempApp.horosa.routes).toHaveLength(contract.counts.operations + 1);
      expect(tempApp.horosa.routes.filter((route) => !route.implemented)).toHaveLength(1);
      const response = await tempApp.inject({ method: "GET", url: "/api/v1/zzz/unmigrated" });
      expect(response.statusCode).toBe(501);
      expect(response.headers["content-type"]).toContain("application/json");
      expect(response.json()).toEqual({
        code: "NOT_IMPLEMENTED",
        message: "GET /api/v1/zzz/unmigrated not migrated (B8-4)",
      });
    } finally {
      await tempApp.close();
      temp.cleanup();
    }
  });

  it("批次文案由设计文档 §9.4 的 tag 表决定（payments=B8-2 / auth=B8-3 / admin=B8-5 / 其它=B8-4）", () => {
    const cases = [
      ["POST", "/api/v1/payments/wechat/notify", "B8-2"],
      ["POST", "/api/v1/auth/login", "B8-3"],
      ["GET", "/api/v1/admin/users", "B8-5"],
      ["GET", "/api/v1/charts/summaries", "B8-4"],
    ] as const;
    for (const [method, path, batch] of cases) {
      const error = apiErrors.notImplemented(method, path, batch);
      expect(error.status).toBe(501);
      expect(error.body()).toEqual({
        code: "NOT_IMPLEMENTED",
        message: method + " " + path + " not migrated (" + batch + ")",
      });
    }
  });

  it("B8-2 两条支付回调不是 501：未配置商户时按 ProviderGateway.require() 返回 503 PAYMENT_NOT_CONFIGURED", async () => {
    for (const path of ["/api/v1/payments/wechat/notify", "/api/v1/payments/alipay/notify"]) {
      const response = await app.inject({ method: "POST", url: path, payload: "" });
      expect(response.statusCode).toBe(503);
      expect(response.json()).toEqual({ code: "PAYMENT_NOT_CONFIGURED", message: "商户支付未配置" });
    }
  });
});

describe("未知路径：404 + NOT_FOUND（与 ErrorAdvice.java:49-52 一致）", () => {
  it("未知 /api/v1 路径 → 404 {code:'NOT_FOUND',message:'记录不存在'}", async () => {
    for (const url of ["/api/v1/nope", "/api/v1/charts/summaries/extra", "/api/v1/ai"]) {
      const response = await app.inject({ method: "GET", url });
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ code: "NOT_FOUND", message: "记录不存在" });
      expect(response.headers["content-type"]).toContain("application/json");
    }
  });

  it("非 /api/v1 路径同样 404，形状一致", async () => {
    const response = await app.inject({ method: "GET", url: "/nope" });
    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ code: "NOT_FOUND", message: "记录不存在" });
  });
});

describe("同路径错方法：405 + METHOD_NOT_ALLOWED（与 ErrorAdvice.java:54-57 一致）", () => {
  it("POST /api/v1/health（只注册了 GET）→ 405", async () => {
    const response = await app.inject({ method: "POST", url: "/api/v1/health" });
    expect(response.statusCode).toBe(405);
    expect(response.json()).toEqual({ code: "METHOD_NOT_ALLOWED", message: "请求方法不支持" });
  });

  it("DELETE /api/v1/products、PATCH /api/v1/orders/42 → 405", async () => {
    const del = await app.inject({ method: "DELETE", url: "/api/v1/products" });
    expect(del.statusCode).toBe(405);
    expect(del.json()).toEqual({ code: "METHOD_NOT_ALLOWED", message: "请求方法不支持" });
    const patch = await app.inject({ method: "PATCH", url: "/api/v1/orders/42" });
    expect(patch.statusCode).toBe(405);
    expect(patch.json()).toEqual({ code: "METHOD_NOT_ALLOWED", message: "请求方法不支持" });
  });

  it("HEAD 不自动镜像 GET 路由（路由表与契约严格 1:1）→ 405", async () => {
    const response = await app.inject({ method: "HEAD", url: "/api/v1/health" });
    expect(response.statusCode).toBe(405);
  });
});
