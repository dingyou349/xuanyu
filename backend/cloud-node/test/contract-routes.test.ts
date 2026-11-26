import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { FastifyInstance } from "fastify";

import { buildServer } from "../src/app.js";
import { ContractError, loadContract } from "../src/contract.js";
import {
  configFromEnv,
  contractFromConfig,
  createApp,
  readContractCounts,
  readSpecOperations,
  routeKeyOf,
  sampleUrl,
  writeTempSpec,
} from "./helpers.js";

/**
 * 验收项 ①：契约中的 operations 全部注册（遍历 openapi.v1.json 断言 route 存在），
 * 且路由表**派生自契约**而非手抄：向临时 spec 增加 1 条 operation，Node 必须自动多 1 条。
 * 期望值用 readSpecOperations() 独立重读 JSON，不复用 src/contract.ts，避免自证。
 */

const config = configFromEnv();
const specOperations = readSpecOperations(config.specPath);
const specRouteKeys = specOperations.map(routeKeyOf).sort();

let app: FastifyInstance;

beforeAll(async () => {
  app = await createApp();
});

afterAll(async () => {
  await app.close();
});

describe("契约基线（独立重读 docs/contract/openapi.v1.json）", () => {
  it("operations=64 / paths=57，与 x-contract.counts 完全一致", () => {
    const counts = readContractCounts(config.specPath);
    expect(specOperations.length).toBe(64);
    expect(new Set(specOperations.map((operation) => operation.path)).size).toBe(57);
    expect(counts.operations).toBe(64);
    expect(counts.paths).toBe(57);
    expect(counts.proxyRoutes).toBe(1);
    expect(counts.baselineEndpoints).toBe(162);
  });

  it("operationId 唯一（路由日志/错误信息以它为键）", () => {
    const ids = specOperations.map((operation) => operation.operationId);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("loadContract 读到的 operations 与独立解析结果逐条相等", () => {
    const contract = contractFromConfig(config);
    expect(contract.operations.length).toBe(specOperations.length);
    expect(contract.operations.map(routeKeyOf).sort()).toEqual(specRouteKeys);
    expect(contract.counts.operations).toBe(64);
    expect(contract.counts.paths).toBe(57);
    // 唯一真值指向仓库内契约文件
    expect(contract.specPath).toBe(config.specPath);
    expect(contract.version).toBe("1.0.0");
  });
});

describe("路由表由契约派生（禁手抄）", () => {
  it("已注册路由与契约 operations 双向一致：不多不少", () => {
    const registered = app.horosa.routes.map(routeKeyOf).sort();
    expect(registered).toEqual(specRouteKeys);
    expect(app.horosa.routes.length).toBe(64);
    expect(new Set(registered).size).toBe(64);
  });

  it("契约 operation 全部真实可路由（不是 404 / 405）", async () => {
    for (const operation of specOperations) {
      const response = await app.inject({ method: operation.method, url: sampleUrl(operation) });
      // 契约端点均已接线，典型状态码：
      // 200（health、/modules、GET /products）/ 400（calculate、predict、pc 的操作在没有合法 JSON 体时）/
      // 401（需要登录的域，默认内存仓储里没有账号）/ 503（两条回调未配置商户、pc-source 未配置发布清单）
      expect([200, 400, 401, 503]).toContain(response.statusCode);
      expect(response.headers["content-type"]).toContain("application/json");
    }
  });

  it("契约端点全部实现，501 桩为 0", () => {
    // 注册顺序 = 契约 paths 顺序，不保证字典序；比较前排序（app.horosa.routes 保持契约顺序不变）
    expect(app.horosa.routes.filter((route) => route.implemented)).toHaveLength(specOperations.length);
    expect(app.horosa.routes.filter((route) => !route.implemented)).toHaveLength(0);
    // 抽查每个域的入口 key 都已接线（其余 30 条由 "38 条全部真实可路由" 用例覆盖）
    const implemented = new Set(app.horosa.routes.filter((route) => route.implemented).map(routeKeyOf));
    for (const key of [
      "GET /api/v1/health",
      "POST /api/v1/payments/wechat/notify",
      "POST /api/v1/payments/alipay/notify",
      "GET /api/v1/products",
      "POST /api/v1/auth/login",
      "GET /api/v1/auth/email/status",
      "POST /api/v1/auth/email/code",
      "POST /api/v1/auth/email/complete",
      "POST /api/v1/auth/account/merge/preview",
      "POST /api/v1/auth/account/merge/confirm",
      "POST /api/v1/auth/oauth/github/start",
      "POST /api/v1/auth/oauth/google/start",
      "GET /api/v1/auth/oauth/providers",
      "GET /api/v1/me",
      "GET /api/v1/me/avatar",
      "PATCH /api/v1/me/avatar",
      "POST /api/v1/charts/calculate",
      "GET /api/v1/modules",
      "POST /api/v1/predict/pd",
      "GET /api/v1/pc-source/release",
      "POST /api/v1/ai/analyses",
      "POST /api/v1/ai/chat/stream",
      "GET /api/v1/ai/conversations",
      "POST /api/v1/ai/conversations/{id}",
      "GET /api/v1/admin/users",
    ]) {
      expect(implemented.has(key), key).toBe(true);
    }
  });

  it("启动断言：路由注册数 === x-contract.counts.operations", () => {
    expect(app.horosa.routes.length).toBe(app.horosa.contract.counts.operations);
  });

  it("向临时 spec 增加 1 条 operation → Node 自动多注册 1 条（证明路由不手抄）", async () => {
    const temp = writeTempSpec((doc) => {
      const paths = doc.paths as Record<string, Record<string, unknown>>;
      paths["/api/v1/zzz/derived"] = {
        get: { operationId: "getZzzDerived", tags: ["zzz"], summary: "派生验证用例" },
      };
      const meta = doc["x-contract"] as { counts: { operations: number; paths: number; frozenSurfaceTotal: number } };
      meta.counts.operations += 1;
      meta.counts.paths += 1;
      meta.counts.frozenSurfaceTotal += 1;
    });
    const tempContract = loadContract({ repoRoot: config.repoRoot, specPath: temp.file });
    const tempApp = await buildServer({ config, contract: tempContract });
    try {
      expect(tempContract.operations.length).toBe(specOperations.length + 1);
      expect(tempApp.horosa.routes.length).toBe(specOperations.length + 1);
      expect(tempApp.horosa.routes.map(routeKeyOf)).toContain("GET /api/v1/zzz/derived");
      const response = await tempApp.inject({ method: "GET", url: "/api/v1/zzz/derived" });
      expect(response.statusCode).toBe(501);
      expect(response.json()).toEqual({
        code: "NOT_IMPLEMENTED",
        message: "GET /api/v1/zzz/derived not migrated (B8-4)",
      });
    } finally {
      await tempApp.close();
      temp.cleanup();
    }
  });

  it("spec 声明条数与实际 operations 不符 → 启动即失败（ContractError）", () => {
    const temp = writeTempSpec((doc) => {
      const meta = doc["x-contract"] as { counts: { operations: number } };
      meta.counts.operations += 1;
    });
    try {
      expect(() => loadContract({ repoRoot: config.repoRoot, specPath: temp.file })).toThrow(ContractError);
      expect(() => loadContract({ repoRoot: config.repoRoot, specPath: temp.file })).toThrow(/operations 条数/);
    } finally {
      temp.cleanup();
    }
  });

  it("非契约路由只有 2 条探针（/api/v1/version 与 /healthz），且都在契约 paths 之外", () => {
    const extras = app.horosa.extraRoutes.map(routeKeyOf);
    expect(extras).toEqual(["GET /api/v1/version", "GET /healthz"]);
    for (const extra of extras) expect(specRouteKeys).not.toContain(extra);
  });
});
