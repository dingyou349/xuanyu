import bcrypt from "bcryptjs";

import type { ProductRepository } from "../repos/orders.js";
import type { UserRepository } from "../repos/users.js";

/**
 * B8 影子对拍专用「可测性种子」（docs/parity/2026-10-23-shadow-parity-b89.md）。
 *
 * 存在理由（三条都是「运行态数据」造成的假差异，不是契约差异）：
 *   1. 候选侧 POST /api/v1/auth/register 只能得到 role=USER
 *      （src/auth/service.ts:193-203 白名单只放 email/password/displayName；src/repos/users.ts:78 缺省 "USER"），
 *      而 Spring 侧管理员由 Bootstrap.java:23-24 + AccountService.java:150-163 直接写入 role=ADMIN，
 *      所以 5 条 /api/v1/admin/* 在候选侧必然 403。要让它们「真比较」，必须先把候选侧 ADMIN 预置出来。
 *   2. Spring 侧商品由 Bootstrap.java:25-33 播种（「开发演示会员」100 分/30 天），候选侧内存商品表初始为空，
 *      GET /api/v1/products 变成 1 条 vs 0 条的假差异。
 *   3. 两侧商品 id 都由各自 randomUUID 生成，只有把 baseline 的 id 经环境变量回灌给候选侧，
 *      才能让 GET /api/v1/products 落到同一主键上（否则永远差一个 id 字段）。
 *
 * 硬约束：
 *   - **默认完全不生效**：不设 HOROSA_SHADOW_* 变量时，这两个函数直接 return，
 *     服务启动路径与 B8 之前逐字节一致（空内存仓储），线上/开发默认行为零变化。
 *   - 只往内存仓储插数据，不碰 HTTP 层、不改任何 handler、不改任何响应结构。
 *   - 只在进程启动装配期调用一次（auth/runtime.ts 与 orders/runtime.ts 各一处），不在请求期触发。
 *   - **NODE_ENV=production 时硬拒绝**（isProduction 守卫）：即便有人把 HOROSA_SHADOW_* 变量
 *     带进生产环境，也不会凭空造出一个已知口令的 ADMIN 账号或商品。
 */

const DEFAULT_ADMIN_DISPLAY_NAME = "管理员";
const DEFAULT_PRODUCT_NAME = "开发演示会员";
const DEFAULT_PRODUCT_DESCRIPTION = "仅用于开发验证，生产需管理员配置真实商品";
const DEFAULT_PRODUCT_AMOUNT_FEN = 100;
const DEFAULT_PRODUCT_DURATION_DAYS = 30;

export type SeedEnv = Readonly<Record<string, string | undefined>>;

function isProduction(env: SeedEnv): boolean {
  return (env.NODE_ENV ?? "").trim().toLowerCase() === "production";
}

function text(value: string | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function integer(value: string | undefined, fallback: number): number {
  const raw = text(value);
  if (raw === null) return fallback;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * 预置 ADMIN 账号（幂等：同 email 已存在则跳过）。
 *
 * 对应 Spring 侧 AccountService.bootstrap（AccountService.java:150-165）：
 * email 小写、displayName "管理员"、role "ADMIN"、status "ACTIVE"。
 * bcrypt 用同步 API —— createAuthRuntime() 是同步装配函数，不能 await（src/auth/runtime.ts:51）。
 */
export function seedShadowAdmin(options: {
  readonly env: SeedEnv;
  readonly users: UserRepository;
  readonly bcryptCost: number;
}): void {
  if (isProduction(options.env)) return;
  const email = text(options.env.HOROSA_SHADOW_ADMIN_EMAIL)?.toLowerCase() ?? null;
  const password = text(options.env.HOROSA_SHADOW_ADMIN_PASSWORD);
  if (email === null || password === null) return;
  if (options.users.findByEmail(email) !== null) return;
  options.users.insert({
    email,
    passwordHash: bcrypt.hashSync(password, options.bcryptCost),
    displayName: text(options.env.HOROSA_SHADOW_ADMIN_DISPLAY_NAME) ?? DEFAULT_ADMIN_DISPLAY_NAME,
    role: "ADMIN",
    status: "ACTIVE",
  });
}

/**
 * 预置商品（幂等：已有可售商品则跳过）。
 *
 * 值缺省与 Spring Bootstrap 的演示商品一致（Bootstrap.java:25-33）：
 * name "开发演示会员" / description "仅用于开发验证，生产需管理员配置真实商品" / amountFen 100 / durationDays 30 / enabled true。
 * HOROSA_SHADOW_PRODUCT_ID 是唯一必需变量：由对拍脚本从 baseline 的 GET /api/v1/products 取回后回灌，
 * 使两侧落到同一主键上（否则 id 由各自 randomUUID 生成，永远不同）。
 */
export function seedShadowProduct(options: {
  readonly env: SeedEnv;
  readonly products: ProductRepository;
}): void {
  if (isProduction(options.env)) return;
  const id = text(options.env.HOROSA_SHADOW_PRODUCT_ID);
  if (id === null) return;
  if (options.products.listEnabled().length > 0) return;
  options.products.insert({
    id,
    name: text(options.env.HOROSA_SHADOW_PRODUCT_NAME) ?? DEFAULT_PRODUCT_NAME,
    description: text(options.env.HOROSA_SHADOW_PRODUCT_DESCRIPTION) ?? DEFAULT_PRODUCT_DESCRIPTION,
    amountFen: integer(options.env.HOROSA_SHADOW_PRODUCT_AMOUNT_FEN, DEFAULT_PRODUCT_AMOUNT_FEN),
    durationDays: integer(options.env.HOROSA_SHADOW_PRODUCT_DURATION_DAYS, DEFAULT_PRODUCT_DURATION_DAYS),
    enabled: text(options.env.HOROSA_SHADOW_PRODUCT_ENABLED) !== "false",
  });
}
