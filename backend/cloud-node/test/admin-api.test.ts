import type { FastifyInstance } from "fastify";
import { describe, expect, it, vi } from "vitest";

import { buildServer } from "../src/app.js";
import { createHeaderPrincipalResolver } from "../src/auth/principal.js";
import type { OrderRow } from "../src/repos/orders.js";
import type { UserRow } from "../src/repos/users.js";
import { readSpecOperations } from "./helpers.js";
import { configFromEnv, contractFromConfig } from "./helpers.js";
import {
  ADMIN_HANDLERS,
  createAdminHandlers,
  createMemoryAdminStores,
  type AdminSessionRow,
  type AdminStores,
} from "../src/routes/admin.js";

/**
 * 管理台 4 条端点（B8-5）HTTP 行为测试：全部走 fastify.inject()，不监听端口。
 *
 * 期望值逐条来自 Spring 原文：
 *   backend/src/main/java/com/horosa/mobile/AdminController.java（22-28 / 30-46 / 48-54 / 56-73）
 *   AccountService.java:140-148（401/403 文案）、ApiError.java:19-25（400/404 文案）
 *   Input.java:7-24/38-46（text/integer/fields 校验语义）、Store.java:35-39/52-58（404/audit）
 *   OrderService.java:23-37/39-53（product/view 字段）、Entities.java:91（enabled 默认 true）
 *
 * 装配方式与 B8-3b/3c 相同：用 buildServer({ implemented }) 覆盖层，
 * **不改 app.ts 默认表**（默认仍是 11 条：health + 2 回调 + 8 订单；默认表由 Lead 合并）。
 */

const FIXED_NOW = new Date("2026-10-23T02:00:00.000Z");
const ADMIN_ID = "admin-1";
const USER_ID = "user-1";
const OTHER_ID = "user-2";

const adminHeaders = { "x-test-user": ADMIN_ID, "x-test-role": "ADMIN" };
const userHeaders = { "x-test-user": USER_ID };

interface Ctx {
  readonly app: FastifyInstance;
  readonly stores: AdminStores;
}

function userRow(overrides: Partial<UserRow> & { readonly id: string }): UserRow {
  return {
    id: overrides.id,
    createdAt: overrides.createdAt ?? FIXED_NOW,
    email: overrides.email ?? overrides.id + "@example.com",
    passwordHash: overrides.passwordHash ?? "$2b$12$0123456789012345678901uGZ0oLm1n2o3p4q5r6s7t8u9v0w1x2y3",
    displayName: overrides.displayName ?? overrides.id,
    role: overrides.role ?? "USER",
    status: overrides.status ?? "ACTIVE",
  };
}

function orderRow(overrides: Partial<OrderRow> & { readonly id: string }): OrderRow {
  return {
    id: overrides.id,
    createdAt: overrides.createdAt ?? FIXED_NOW,
    userId: overrides.userId ?? USER_ID,
    productId: overrides.productId ?? "99999999-8888-7777-6666-555555555555",
    productName: overrides.productName ?? "年费会员",
    amountFen: overrides.amountFen ?? 300,
    durationDays: overrides.durationDays ?? 365,
    status: overrides.status ?? "PAID",
    provider: overrides.provider ?? null,
    transactionId: overrides.transactionId ?? null,
    refundRequested: overrides.refundRequested ?? false,
    version: overrides.version ?? 0,
  };
}

function sessionRow(id: string, userId: string, revoked = false): AdminSessionRow {
  return { id, userId, revoked };
}

async function setup(
  options: {
    readonly users?: readonly UserRow[];
    readonly orders?: readonly OrderRow[];
    readonly sessions?: readonly AdminSessionRow[];
  } = {},
): Promise<Ctx> {
  const stores = createMemoryAdminStores({
    now: () => FIXED_NOW,
    users: options.users ?? [userRow({ id: ADMIN_ID, role: "ADMIN" }), userRow({ id: USER_ID }), userRow({ id: OTHER_ID })],
    orders: options.orders ?? [],
    sessions: options.sessions ?? [],
  });
  const implemented = createAdminHandlers({
    stores,
    resolvePrincipal: createHeaderPrincipalResolver(),
    now: () => FIXED_NOW,
  });
  const config = configFromEnv();
  const contract = contractFromConfig(config);
  const app = await buildServer({ config, contract, implemented });
  return { app, stores };
}

async function close(ctx: Ctx): Promise<void> {
  await ctx.app.close();
}

const USERS = "/api/v1/admin/users";
const USER_BY_ID = "/api/v1/admin/users/" + OTHER_ID;
const ORDERS = "/api/v1/admin/orders";
const PRODUCTS = "/api/v1/admin/products";

const ADMIN_KEYS = [
  "GET /api/v1/admin/users",
  "PATCH /api/v1/admin/users/{id}",
  "GET /api/v1/admin/orders",
  "POST /api/v1/admin/products",
];

describe("管理台端点装配（B8-5）", () => {
  it("ADMIN_HANDLERS 的 4 个 key 与契约中的 admin 操作一一对应", async () => {
    const config = configFromEnv();
    const spec = readSpecOperations(config.specPath);
    const contractKeys = spec
      .filter((operation) => operation.tags.includes("admin"))
      .map((operation) => operation.method + " " + operation.path)
      .sort();
    // 契约里 tag=admin 的操作共 5 条：其中退款属于订单域（B8-3b，src/routes/orders.ts 已实现），
    // 本模块只负责其余 4 条，不得夹带（否则 buildServer 会抛「已实现处理器不在契约中」）。
    expect(contractKeys).toEqual([
      "GET /api/v1/admin/orders",
      "GET /api/v1/admin/users",
      "PATCH /api/v1/admin/users/{id}",
      "POST /api/v1/admin/orders/{id}/refund",
      "POST /api/v1/admin/products",
    ]);
    expect(Object.keys(ADMIN_HANDLERS).sort()).toEqual([...ADMIN_KEYS].sort());
    expect(Object.keys(ADMIN_HANDLERS)).toHaveLength(4);
  });

  it("覆盖层装配后仍是 38/38（B8-6 默认表已含管理台 4 条，注入只是覆盖同一批 key）", async () => {
    const ctx = await setup();
    try {
      expect(ctx.app.horosa.routes).toHaveLength(ctx.app.horosa.contract.counts.operations);
      expect(ctx.app.horosa.routes.filter((route) => route.implemented)).toHaveLength(ctx.app.horosa.contract.counts.operations);
      expect(ctx.app.horosa.routes.filter((route) => !route.implemented)).toHaveLength(0);
    } finally {
      await close(ctx);
    }
  });

  it("默认装配（不注入覆盖层）已实现管理台 4 条：不带凭据是 401，不再是 501 桩", async () => {
    const config = configFromEnv();
    const contract = contractFromConfig(config);
    const app = await buildServer({ config, contract });
    try {
      expect(app.horosa.routes.filter((route) => route.implemented)).toHaveLength(contract.counts.operations);
      const response = await app.inject({ method: "GET", url: USERS });
      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual({ code: "UNAUTHORIZED", message: "账号或凭据无效，请登录" });
    } finally {
      await app.close();
    }
  });
});

describe("管理台鉴权：401 / 403（AccountService.java:140-148）", () => {
  const cases: { method: "GET" | "PATCH" | "POST"; url: string; payload?: Record<string, unknown> }[] = [
    { method: "GET", url: USERS },
    { method: "PATCH", url: USER_BY_ID, payload: { status: "DISABLED" } },
    { method: "GET", url: ORDERS },
    { method: "POST", url: PRODUCTS, payload: { name: "x", description: "", amountFen: 1, durationDays: 1 } },
  ];

  for (const item of cases) {
    it(item.method + " " + item.url + " 无凭据 → 401 UNAUTHORIZED", async () => {
      const ctx = await setup();
      try {
        const response = await ctx.app.inject({ method: item.method, url: item.url, payload: item.payload });
        expect(response.statusCode).toBe(401);
        expect(response.json()).toEqual({ code: "UNAUTHORIZED", message: "账号或凭据无效，请登录" });
      } finally {
        await close(ctx);
      }
    });

    it(item.method + " " + item.url + " 非管理员 → 403 FORBIDDEN", async () => {
      const ctx = await setup();
      try {
        const response = await ctx.app.inject({
          method: item.method,
          url: item.url,
          headers: userHeaders,
          payload: item.payload,
        });
        expect(response.statusCode).toBe(403);
        expect(response.json()).toEqual({ code: "FORBIDDEN", message: "需要管理员权限" });
      } finally {
        await close(ctx);
      }
    });
  }

  it("鉴权先于请求体校验：无凭据 + 非法 body 仍返回 401（不是 400）", async () => {
    const ctx = await setup();
    try {
      const response = await ctx.app.inject({
        method: "PATCH",
        url: USER_BY_ID,
        payload: { status: "NOPE", extra: 1 },
      });
      expect(response.statusCode).toBe(401);
    } finally {
      await close(ctx);
    }
  });
});

describe("GET /api/v1/admin/users（AdminController.java:22-28）", () => {
  it("返回全量账号，createdAt 降序，字段恰为 id/email/displayName/role/status（无 createdAt/passwordHash）", async () => {
    const ctx = await setup({
      users: [
        userRow({ id: "u-old", createdAt: new Date("2026-10-01T00:00:00.000Z") }),
        userRow({ id: ADMIN_ID, role: "ADMIN", createdAt: new Date("2026-10-03T00:00:00.000Z") }),
        userRow({ id: USER_ID, createdAt: new Date("2026-10-02T00:00:00.000Z") }),
      ],
    });
    try {
      const response = await ctx.app.inject({ method: "GET", url: USERS, headers: adminHeaders });
      expect(response.statusCode).toBe(200);
      const body = response.json() as Record<string, unknown>[];
      expect(body.map((row) => row["id"])).toEqual([ADMIN_ID, USER_ID, "u-old"]);
      expect(Object.keys(body[0] ?? {}).sort()).toEqual(["displayName", "email", "id", "role", "status"]);
      expect(body[0]).toEqual({
        id: ADMIN_ID,
        email: ADMIN_ID + "@example.com",
        displayName: ADMIN_ID,
        role: "ADMIN",
        status: "ACTIVE",
      });
    } finally {
      await close(ctx);
    }
  });

  it("空库返回 []（不是 null）", async () => {
    const ctx = await setup({ users: [] });
    try {
      const response = await ctx.app.inject({ method: "GET", url: USERS, headers: adminHeaders });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual([]);
    } finally {
      await close(ctx);
    }
  });
});

describe("PATCH /api/v1/admin/users/{id}（AdminController.java:30-46）", () => {
  it("存在事务状态更新端口时，停用只调用该端口", async () => {
    const base = createMemoryAdminStores({ users: [userRow({ id: OTHER_ID })] });
    const setUserStatus = vi.fn(async (id: string, status: string) => ({ ...userRow({ id }), status }));
    const stores = { ...base, setUserStatus };
    const implemented = createAdminHandlers({ stores, resolvePrincipal: createHeaderPrincipalResolver() });
    const config = configFromEnv();
    const app = await buildServer({ config, contract: contractFromConfig(config), implemented });
    try {
      const response = await app.inject({ method: 'PATCH', url: USER_BY_ID, headers: adminHeaders, payload: { status: 'DISABLED' } });
      expect(response.statusCode).toBe(200);
      expect(setUserStatus).toHaveBeenCalledExactlyOnceWith(OTHER_ID, 'DISABLED', ADMIN_ID);
      expect((await base.users.findById(OTHER_ID))?.status).toBe('ACTIVE');
    } finally { await app.close(); }
  });

  it("DISABLED：200 返回用户视图、状态落库、审计 USER_DISABLED", async () => {
    const ctx = await setup();
    try {
      const response = await ctx.app.inject({
        method: "PATCH",
        url: USER_BY_ID,
        headers: adminHeaders,
        payload: { status: "DISABLED" },
      });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        id: OTHER_ID,
        email: OTHER_ID + "@example.com",
        displayName: OTHER_ID,
        role: "USER",
        status: "DISABLED",
      });
      // AdminController.java:44 —— db.audit(admin.id,"USER_"+status,id)
      const audits = ctx.stores.audits.entries();
      expect(audits).toHaveLength(1);
      expect(audits[0]).toMatchObject({ actor: ADMIN_ID, action: "USER_DISABLED", target: OTHER_ID });
    } finally {
      await close(ctx);
    }
  });

  it("DISABLED 连带吊销该用户全部会话（只动这个 user），ACTIVE 不吊销", async () => {
    const ctx = await setup({
      sessions: [
        sessionRow("s-1", OTHER_ID),
        sessionRow("s-2", OTHER_ID),
        sessionRow("s-3", USER_ID),
        sessionRow("s-4", OTHER_ID, true),
      ],
    });
    try {
      const response = await ctx.app.inject({
        method: "PATCH",
        url: USER_BY_ID,
        headers: adminHeaders,
        payload: { status: "DISABLED" },
      });
      expect(response.statusCode).toBe(200);
      const revoked = (await ctx.stores.sessions.entries()).filter((row) => row.revoked).map((row) => row.id).sort();
      // 原本已吊销的 s-4 保持吊销；s-3 属于其它用户，不被动
      expect(revoked).toEqual(["s-1", "s-2", "s-4"]);

      const back = await ctx.app.inject({
        method: "PATCH",
        url: USER_BY_ID,
        headers: adminHeaders,
        payload: { status: "ACTIVE" },
      });
      expect(back.statusCode).toBe(200);
      const after = (await ctx.stores.sessions.entries()).filter((row) => row.revoked).map((row) => row.id).sort();
      expect(after).toEqual(["s-1", "s-2", "s-4"]);
      expect(ctx.stores.audits.entries().map((row) => row.action)).toEqual(["USER_DISABLED", "USER_ACTIVE"]);
    } finally {
      await close(ctx);
    }
  });

  it("管理员不能停用自己（400），但可以把自己设回 ACTIVE（200）", async () => {
    const ctx = await setup();
    try {
      const denied = await ctx.app.inject({
        method: "PATCH",
        url: "/api/v1/admin/users/" + ADMIN_ID,
        headers: adminHeaders,
        payload: { status: "DISABLED" },
      });
      expect(denied.statusCode).toBe(400);
      expect(denied.json()).toEqual({ code: "INVALID_INPUT", message: "请求参数不正确" });
      expect(ctx.stores.audits.entries()).toHaveLength(0);

      const allowed = await ctx.app.inject({
        method: "PATCH",
        url: "/api/v1/admin/users/" + ADMIN_ID,
        headers: adminHeaders,
        payload: { status: "ACTIVE" },
      });
      expect(allowed.statusCode).toBe(200);
    } finally {
      await close(ctx);
    }
  });

  it("非法状态值 / 长度越界 / 非字符串 → 400", async () => {
    const ctx = await setup();
    try {
      const payloads = [{ status: "BANNED" }, { status: "" }, { status: "DISABLEDX99" }, { status: 1 }, {}];
      for (const payload of payloads) {
        const response = await ctx.app.inject({ method: "PATCH", url: USER_BY_ID, headers: adminHeaders, payload });
        expect(response.statusCode, JSON.stringify(payload)).toBe(400);
        expect(response.json()).toMatchObject({ code: "INVALID_INPUT" });
      }
    } finally {
      await close(ctx);
    }
  });

  it("白名单外的键 → 400（Input.fields 严格校验）", async () => {
    const ctx = await setup();
    try {
      const response = await ctx.app.inject({
        method: "PATCH",
        url: USER_BY_ID,
        headers: adminHeaders,
        payload: { status: "ACTIVE", role: "ADMIN" },
      });
      expect(response.statusCode).toBe(400);
    } finally {
      await close(ctx);
    }
  });

  it("无请求体 → 400（Spring @RequestBody JsonNode 必填）", async () => {
    const ctx = await setup();
    try {
      const response = await ctx.app.inject({ method: "PATCH", url: USER_BY_ID, headers: adminHeaders });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toMatchObject({ code: "INVALID_INPUT" });
    } finally {
      await close(ctx);
    }
  });

  it("用户不存在 → 404 NOT_FOUND「记录不存在」（Store.java:35-39）", async () => {
    const ctx = await setup();
    try {
      const response = await ctx.app.inject({
        method: "PATCH",
        url: "/api/v1/admin/users/missing-id",
        headers: adminHeaders,
        payload: { status: "ACTIVE" },
      });
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ code: "NOT_FOUND", message: "记录不存在" });
    } finally {
      await close(ctx);
    }
  });

  it("非法状态 + 用户不存在 → 400（状态校验在 db.get 之前，AdminController.java:38-40）", async () => {
    const ctx = await setup();
    try {
      const response = await ctx.app.inject({
        method: "PATCH",
        url: "/api/v1/admin/users/missing-id",
        headers: adminHeaders,
        payload: { status: "BANNED" },
      });
      expect(response.statusCode).toBe(400);
    } finally {
      await close(ctx);
    }
  });
});

describe("GET /api/v1/admin/orders（AdminController.java:48-54）", () => {
  it("返回全量订单，createdAt 降序，视图字段为 id/productId/productName/amountFen/status/createdAt（Instant 口径）", async () => {
    const ctx = await setup({
      orders: [
        orderRow({ id: "o-old", createdAt: new Date("2026-10-01T00:00:00.000Z") }),
        orderRow({
          id: "o-new",
          createdAt: new Date("2026-10-02T03:04:05.123Z"),
          status: "PENDING",
          amountFen: 1200,
          productName: "季卡",
        }),
      ],
    });
    try {
      const response = await ctx.app.inject({ method: "GET", url: ORDERS, headers: adminHeaders });
      expect(response.statusCode).toBe(200);
      const body = response.json() as Record<string, unknown>[];
      expect(body.map((row) => row["id"])).toEqual(["o-new", "o-old"]);
      expect(Object.keys(body[0] ?? {}).sort()).toEqual([
        "amountFen",
        "createdAt",
        "id",
        "productId",
        "productName",
        "status",
      ]);
      expect(body[0]).toEqual({
        id: "o-new",
        productId: "99999999-8888-7777-6666-555555555555",
        productName: "季卡",
        amountFen: 1200,
        status: "PENDING",
        // 整毫秒 → 3 位小数；整秒时 Java Instant.toString() 不输出 .000（src/lib/instant.ts）
        createdAt: "2026-10-02T03:04:05.123Z",
      });
      expect(body[1]?.["createdAt"]).toBe("2026-10-01T00:00:00Z");
    } finally {
      await close(ctx);
    }
  });
});

describe("POST /api/v1/admin/products（AdminController.java:56-73）", () => {
  it("建商品：200 + 视图 6 字段 + 审计 PRODUCT_CREATED；enabled 缺省为 true（Entities.java:91）", async () => {
    const ctx = await setup();
    try {
      const response = await ctx.app.inject({
        method: "POST",
        url: PRODUCTS,
        headers: adminHeaders,
        payload: { name: "月卡", description: "", amountFen: 300, durationDays: 30 },
      });
      expect(response.statusCode).toBe(200);
      const body = response.json() as Record<string, unknown>;
      expect(Object.keys(body).sort()).toEqual([
        "amountFen",
        "description",
        "durationDays",
        "enabled",
        "id",
        "name",
      ]);
      expect(body).toMatchObject({ name: "月卡", description: "", amountFen: 300, durationDays: 30, enabled: true });
      expect(typeof body["id"]).toBe("string");
      expect(ctx.stores.audits.entries()).toEqual([
        expect.objectContaining({ actor: ADMIN_ID, action: "PRODUCT_CREATED", target: body["id"] }),
      ]);
    } finally {
      await close(ctx);
    }
  });

  it("enabled:false 被保留；enabled 非布尔 → 400", async () => {
    const ctx = await setup();
    try {
      const off = await ctx.app.inject({
        method: "POST",
        url: PRODUCTS,
        headers: adminHeaders,
        payload: { name: "内测", description: "不下架", amountFen: 1, durationDays: 1, enabled: false },
      });
      expect(off.statusCode).toBe(200);
      expect(off.json()).toMatchObject({ enabled: false });

      for (const enabled of ["true", 1, null]) {
        const bad = await ctx.app.inject({
          method: "POST",
          url: PRODUCTS,
          headers: adminHeaders,
          payload: { name: "x", description: "", amountFen: 1, durationDays: 1, enabled },
        });
        expect(bad.statusCode, JSON.stringify(enabled)).toBe(400);
      }
    } finally {
      await close(ctx);
    }
  });

  it("边界值：amountFen 1/1000000、durationDays 1/3660 均 200", async () => {
    const ctx = await setup();
    try {
      const payloads = [
        { name: "底", description: "", amountFen: 1, durationDays: 1 },
        { name: "顶", description: "", amountFen: 1_000_000, durationDays: 3660 },
      ];
      for (const payload of payloads) {
        const response = await ctx.app.inject({ method: "POST", url: PRODUCTS, headers: adminHeaders, payload });
        expect(response.statusCode, JSON.stringify(payload)).toBe(200);
      }
    } finally {
      await close(ctx);
    }
  });

  it("越界 / 非整数 / 非数字的数值 → 400（Input.integer 语义）", async () => {
    const ctx = await setup();
    try {
      const payloads: Record<string, unknown>[] = [
        { name: "x", description: "", amountFen: 0, durationDays: 30 },
        { name: "x", description: "", amountFen: 1_000_001, durationDays: 30 },
        { name: "x", description: "", amountFen: 2.5, durationDays: 30 },
        { name: "x", description: "", amountFen: "300", durationDays: 30 },
        { name: "x", description: "", amountFen: 300, durationDays: 0 },
        { name: "x", description: "", amountFen: 300, durationDays: 3661 },
        { name: "x", description: "", amountFen: 300 },
      ];
      for (const payload of payloads) {
        const response = await ctx.app.inject({ method: "POST", url: PRODUCTS, headers: adminHeaders, payload });
        expect(response.statusCode, JSON.stringify(payload)).toBe(400);
        expect(response.json()).toMatchObject({ code: "INVALID_INPUT" });
      }
    } finally {
      await close(ctx);
    }
  });

  it("文本长度：name 空/101 码点 → 400；description 2001 → 400；name 100 码点 → 200", async () => {
    const ctx = await setup();
    try {
      const bad = [
        { name: "", description: "", amountFen: 1, durationDays: 1 },
        { name: "a".repeat(101), description: "", amountFen: 1, durationDays: 1 },
        { name: "x", description: "d".repeat(2001), amountFen: 1, durationDays: 1 },
        { description: "", amountFen: 1, durationDays: 1 },
      ];
      for (const payload of bad) {
        const response = await ctx.app.inject({ method: "POST", url: PRODUCTS, headers: adminHeaders, payload });
        expect(response.statusCode, JSON.stringify(payload).slice(0, 60)).toBe(400);
      }
      const ok = await ctx.app.inject({
        method: "POST",
        url: PRODUCTS,
        headers: adminHeaders,
        payload: { name: "a".repeat(100), description: "d".repeat(2000), amountFen: 1, durationDays: 1 },
      });
      expect(ok.statusCode).toBe(200);
    } finally {
      await close(ctx);
    }
  });

  it("白名单外的键 → 400", async () => {
    const ctx = await setup();
    try {
      const response = await ctx.app.inject({
        method: "POST",
        url: PRODUCTS,
        headers: adminHeaders,
        payload: { name: "x", description: "", amountFen: 1, durationDays: 1, id: "forced-id" },
      });
      expect(response.statusCode).toBe(400);
    } finally {
      await close(ctx);
    }
  });

  it("无请求体 → 400", async () => {
    const ctx = await setup();
    try {
      const response = await ctx.app.inject({ method: "POST", url: PRODUCTS, headers: adminHeaders });
      expect(response.statusCode).toBe(400);
    } finally {
      await close(ctx);
    }
  });
});

describe("路径与方法错误口径（ErrorAdvice / app.ts:143-155）", () => {
  it("同路径用了未定义的方法 → 405 METHOD_NOT_ALLOWED「请求方法不支持」", async () => {
    const ctx = await setup();
    try {
      const response = await ctx.app.inject({ method: "GET", url: USER_BY_ID, headers: adminHeaders });
      expect(response.statusCode).toBe(405);
      expect(response.json()).toEqual({ code: "METHOD_NOT_ALLOWED", message: "请求方法不支持" });
    } finally {
      await close(ctx);
    }
  });

  it("未知 admin 子路径 → 404 NOT_FOUND「记录不存在」", async () => {
    const ctx = await setup();
    try {
      const response = await ctx.app.inject({ method: "GET", url: "/api/v1/admin/unknown", headers: adminHeaders });
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ code: "NOT_FOUND", message: "记录不存在" });
    } finally {
      await close(ctx);
    }
  });
});
