import type { FastifyInstance } from "fastify";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { DEFAULT_PASSWORD, TEST_JWT_SECRET, bearer } from "./auth-fixtures.js";
import { createApp } from "./helpers.js";

/**
 * B8-10 验收：管理台数据面接线（影子对拍 knownGaps P1/P2）。
 *
 * 回归目标（修复前两条都红）：
 *   P1 GET /api/v1/admin/users、GET /api/v1/admin/orders 恒 []（admin 模块自建空仓储）。
 *   P2 POST /api/v1/admin/products 的商品在 GET /api/v1/products 里看不到（第二张商品表）。
 *
 * 装配真值：src/app.ts:152-168（createAdminHandlers + createAdminStores 注入 auth/orders 现有实例）。
 * 全部走 fastify.inject()，不监听端口（设计文档 §11.1）。
 * ADMIN 身份来自 src/testing/shadowSeed.ts:60-77 的 HOROSA_SHADOW_ADMIN_* 种子（与影子对拍同一路径）；
 * 本文件在独立 worker 进程里跑（vitest forks），环境变量在 afterAll 还原。
 */

const ADMIN_EMAIL = "b8-10-wiring-admin@example.test";
const ADMIN_PASSWORD = "B8-10-wiring-admin-passphrase";
const USER_EMAIL = "b8-10-wiring-user@example.test";
const DISPLAY_NAME = "接线用户";

/** ApiError.java:19-21 / AccountService.java:29-31 */
const UNAUTHORIZED = { code: "UNAUTHORIZED", message: "账号或凭据无效，请登录" };
/** AccountService.java:140-144 —— 非 ADMIN 访问 /admin/* */
const FORBIDDEN = { code: "FORBIDDEN", message: "需要管理员权限" };

const ENV_KEYS = [
  "HOROSA_SHADOW_ADMIN_EMAIL",
  "HOROSA_SHADOW_ADMIN_PASSWORD",
  "HOROSA_JWT_SECRET",
  "HOROSA_BCRYPT_COST",
] as const;
let savedEnv: Record<string, string | undefined> = {};

beforeAll(() => {
  savedEnv = {};
  for (const key of ENV_KEYS) savedEnv[key] = process.env[key];
  // 种子 ADMIN（生产守卫见 shadowSeed.ts:36-38 / :65；vitest 的 NODE_ENV=test 允许）
  process.env.HOROSA_SHADOW_ADMIN_EMAIL = ADMIN_EMAIL;
  process.env.HOROSA_SHADOW_ADMIN_PASSWORD = ADMIN_PASSWORD;
  process.env.HOROSA_JWT_SECRET = TEST_JWT_SECRET;
  // bcrypt cost 4 仅测试提速（哈希语义不变）
  process.env.HOROSA_BCRYPT_COST = "4";
});

afterAll(() => {
  for (const key of ENV_KEYS) {
    const value = savedEnv[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});

/** 每个用例独立装配（内存仓储不串味），与生产同一条 buildServer 默认表。 */
async function newApp(): Promise<FastifyInstance> {
  return createApp();
}

async function login(app: FastifyInstance, email: string, password: string): Promise<string> {
  const response = await app.inject({
    method: "POST",
    url: "/api/v1/auth/login",
    payload: { email, password },
  });
  expect(response.statusCode).toBe(200);
  return (response.json() as { accessToken: string }).accessToken;
}

async function registerUser(app: FastifyInstance): Promise<{ readonly id: string; readonly token: string }> {
  const response = await app.inject({
    method: "POST",
    url: "/api/v1/auth/register",
    payload: { email: USER_EMAIL, password: DEFAULT_PASSWORD, displayName: DISPLAY_NAME },
  });
  expect(response.statusCode).toBe(200);
  const body = response.json() as { accessToken: string; user: { id: string } };
  return { id: body.user.id, token: body.accessToken };
}

async function createProduct(app: FastifyInstance, adminToken: string, amountFen: number): Promise<Record<string, unknown>> {
  const response = await app.inject({
    method: "POST",
    url: "/api/v1/admin/products",
    headers: bearer(adminToken),
    payload: { name: "接线商品", description: "B8-10 接线验收", amountFen, durationDays: 30 },
  });
  expect(response.statusCode).toBe(200);
  return response.json() as Record<string, unknown>;
}

describe("B8-10 管理台数据面接线", () => {
  it("P1 修复：注册用户出现在 GET /api/v1/admin/users，字段与 src/repos/users.ts:15-26 一致", async () => {
    const app = await newApp();
    const adminToken = await login(app, ADMIN_EMAIL, ADMIN_PASSWORD);
    const user = await registerUser(app);

    const response = await app.inject({ method: "GET", url: "/api/v1/admin/users", headers: bearer(adminToken) });
    expect(response.statusCode).toBe(200);
    const rows = response.json() as Array<Record<string, unknown>>;
    // through-line：POST /auth/register → auth.users（同一实例）→ GET /admin/users
    expect(rows.some((row) => row["id"] === user.id)).toBe(true);

    const mine = rows.find((row) => row["id"] === user.id)!;
    // AccountService.java:44-56 —— 只有 5 个键，没有 createdAt / passwordHash
    expect(Object.keys(mine).sort()).toEqual(["displayName", "email", "id", "role", "status"]);
    expect(mine).toEqual({
      id: user.id,
      email: USER_EMAIL,
      displayName: DISPLAY_NAME,
      role: "USER",
      status: "ACTIVE",
    });

    // 同一张表里也有种子 ADMIN（证明 admin 读的就是 auth 的 users 仓）
    const seeded = rows.find((row) => row["email"] === ADMIN_EMAIL);
    expect(seeded?.["role"]).toBe("ADMIN");
    await app.close();
  });

  it("同一 principal 链路：普通用户访问 /admin/* → 403（不是 401）", async () => {
    const app = await newApp();
    const user = await registerUser(app);
    const response = await app.inject({ method: "GET", url: "/api/v1/admin/users", headers: bearer(user.token) });
    expect(response.statusCode).toBe(403);
    expect(response.json()).toEqual(FORBIDDEN);
    await app.close();
  });

  it("P1 修复：PATCH status=DISABLED 后 admin 视图变 DISABLED，且该用户 /api/v1/me 立刻 401", async () => {
    const app = await newApp();
    const adminToken = await login(app, ADMIN_EMAIL, ADMIN_PASSWORD);
    const user = await registerUser(app);

    const patched = await app.inject({
      method: "PATCH",
      url: "/api/v1/admin/users/" + user.id,
      headers: bearer(adminToken),
      payload: { status: "DISABLED" },
    });
    expect(patched.statusCode).toBe(200);
    expect((patched.json() as Record<string, unknown>)["status"]).toBe("DISABLED");

    const list = await app.inject({ method: "GET", url: "/api/v1/admin/users", headers: bearer(adminToken) });
    const seen = (list.json() as Array<Record<string, unknown>>).find((row) => row["id"] === user.id);
    expect(seen?.["status"]).toBe("DISABLED");

    // AccountService.java:127-128 requireActiveUser：status != ACTIVE → 401（说明 /me 与 admin 共用 users 仓）
    const me = await app.inject({ method: "GET", url: "/api/v1/me", headers: bearer(user.token) });
    expect(me.statusCode).toBe(401);
    expect(me.json()).toEqual(UNAUTHORIZED);
    await app.close();
  });

  it("P2 修复：POST /admin/products 之后 GET /api/v1/products 能看到同一 id / 同 amountFen", async () => {
    const app = await newApp();
    const adminToken = await login(app, ADMIN_EMAIL, ADMIN_PASSWORD);
    const product = await createProduct(app, adminToken, 2599);

    const list = await app.inject({ method: "GET", url: "/api/v1/products" });
    expect(list.statusCode).toBe(200);
    const found = (list.json() as Array<Record<string, unknown>>).find((row) => row["id"] === product["id"]);
    // through-line：POST /admin/products → orders.stores.products → GET /products（同一实例）
    expect(found).toEqual({
      id: product["id"],
      name: "接线商品",
      description: "B8-10 接线验收",
      amountFen: 2599,
      durationDays: 30,
      enabled: true,
    });
    await app.close();
  });

  it("P1 修复：用户下单后 GET /api/v1/admin/orders 能看到该订单（含 createdAt 与 Java Instant 口径）", async () => {
    const app = await newApp();
    const adminToken = await login(app, ADMIN_EMAIL, ADMIN_PASSWORD);
    const user = await registerUser(app);
    const product = await createProduct(app, adminToken, 200000);

    const ordered = await app.inject({
      method: "POST",
      url: "/api/v1/orders",
      headers: bearer(user.token),
      payload: { productId: product["id"] },
    });
    expect(ordered.statusCode).toBe(200);
    const order = ordered.json() as Record<string, unknown>;

    const response = await app.inject({ method: "GET", url: "/api/v1/admin/orders", headers: bearer(adminToken) });
    expect(response.statusCode).toBe(200);
    const rows = response.json() as Array<Record<string, unknown>>;
    const mine = rows.find((row) => row["id"] === order["id"]);
    // through-line：POST /orders → orders.stores.orders → GET /admin/orders（同一实例）
    expect(mine).toEqual({
      id: order["id"],
      productId: product["id"],
      productName: "接线商品",
      amountFen: 200000,
      status: "PENDING",
      createdAt: order["createdAt"],
    });
    // OrderService.java:39-53 view 用 Instant.toString()：不带 .000 的整秒形态
    expect(String(mine?.["createdAt"])).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/);
    await app.close();
  });
});
