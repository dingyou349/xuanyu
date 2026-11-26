import type { FastifyRequest } from "fastify";

import { requireAdmin, unauthenticatedPrincipal, type Principal, type PrincipalResolver } from "../auth/principal.js";
import { apiErrors } from "../errors.js";
import { formatInstantLikeJava } from "../lib/instant.js";
import { respondJson } from "../lib/rawJson.js";
import {
  createMemoryOrderStores,
  type AuditSink,
  type NewProduct,
  type OrderRow,
  type ProductRepository,
  type ProductRow,
} from "../repos/orders.js";
import type { AsyncRepository } from "../repos/pg/driver.js";
import type { UserRow } from "../repos/users.js";
import type { RouteHandler } from "./contract.js";

/**
 * 管理台 4 条端点（B8-5）：AdminController 的 Node 复刻。
 *
 * 真值：backend/src/main/java/com/horosa/mobile/AdminController.java（74 行，逐行对照见各 handler 注释）。
 * 契约 key 必须与 docs/contract/openapi.v1.json 的 "<METHOD> <path>" 模板一字不差（src/routes/contract.ts:41-43），
 * 否则 buildServer 启动即抛「已实现处理器不在契约中」（contract.ts:51-55）。
 *
 * | key                                  | operationId            | Java 来源                    | 响应码（契约）      |
 * | ------------------------------------ | ---------------------- | ---------------------------- | ------------------- |
 * | GET   /api/v1/admin/users            | getAdminUsers          | AdminController.java:22-28   | 200/400/401         |
 * | PATCH /api/v1/admin/users/{id}       | patchAdminUsersById    | AdminController.java:30-46   | 200/400/401/404/409 |
 * | GET   /api/v1/admin/orders           | getAdminOrders         | AdminController.java:48-54   | 200/400/401/500     |
 * | POST  /api/v1/admin/products         | postAdminProducts      | AdminController.java:56-73   | 200/400/401/409     |
 *
 * 鉴权语义（必须与 Spring 完全同顺）：**先鉴权，后校验请求体**。
 * AccountService.java:140-144 admin()：401（无/坏凭据）→ 403（非 ADMIN"需要管理员权限"）→ 才轮到 Input.fields。
 * 因此本文件的 handler 第一行一律 await principalOf()，再碰 request.body。
 *
 * 数据面走仓储端口（内存实现），列口径与 migrations/1700000000000_baseline.sql 逐列对应：
 * accounts:21-29（id/created_at/email/password_hash/display_name/role/status）、
 * products:64-72、purchase_orders:74-88、sessions:31-40、audits:101-107。
 * 字段名沿用 Java 实体的驼峰名（Entities.java:14-24 / 81-130），落 PG 时由适配器映射回 snake_case。
 */

// ---------------------------------------------------------------------------
// 视图（wire 形状 = Java Map.of 的字面量，键名不可改）
// ---------------------------------------------------------------------------

/** AccountService.java:44-56 user(Account) = Map.of("id","email","displayName","role","status") —— 注意没有 createdAt。 */
export interface AdminUserView {
  readonly id: string;
  readonly email: string;
  readonly displayName: string;
  readonly role: string;
  readonly status: string;
}

/** OrderService.java:39-53 view(PurchaseOrder) = Map.of("id","productId","productName","amountFen","status","createdAt")。 */
export interface AdminOrderView {
  readonly id: string;
  readonly productId: string;
  readonly productName: string;
  readonly amountFen: number;
  readonly status: string;
  /** Instant.toString() 口径（Java 无小数秒时不输出 .000）—— 见 src/lib/instant.ts */
  readonly createdAt: string;
}

/** OrderService.java:23-37 product(Product) = Map.of("id","name","description","amountFen","durationDays","enabled")。 */
export interface AdminProductView {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly amountFen: number;
  readonly durationDays: number;
  readonly enabled: boolean;
}

export function userView(row: UserRow): AdminUserView {
  return {
    id: row.id,
    email: row.email,
    displayName: row.displayName,
    role: row.role,
    status: row.status,
  };
}

export function orderView(row: OrderRow): AdminOrderView {
  return {
    id: row.id,
    productId: row.productId,
    productName: row.productName,
    amountFen: row.amountFen,
    status: row.status,
    createdAt: formatInstantLikeJava(row.createdAt),
  };
}

export function productView(row: ProductRow): AdminProductView {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    amountFen: row.amountFen,
    durationDays: row.durationDays,
    enabled: row.enabled,
  };
}

// ---------------------------------------------------------------------------
// 仓储端口（只声明管理台需要的最小面；真 PG 适配器由后续批次实现同样方法）
// ---------------------------------------------------------------------------

export interface AdminUserRepository {
  /** AdminController.java:25 —— "order by createdAt desc"（同刻用 id 兜底，JPQL 未定义同刻顺序）。 */
  listAll(): readonly UserRow[] | Promise<readonly UserRow[]>;
  /** Store.java:35-39 em.find；缺失由调用方转 404 NOT_FOUND。 */
  findById(id: string): UserRow | null | Promise<UserRow | null>;
  /** AdminController.java:41 a.status = status；缺失抛 404（Store.java:35-39）。乐观并发由 PG 适配器负责。 */
  updateStatus(id: string, status: string): UserRow | Promise<UserRow>;
}

export interface AdminOrderRepository {
  /** AdminController.java:51 —— 全量 "order by createdAt desc"（不是当前用户，也无分页参数）。 */
  listAll(): readonly OrderRow[];
}

/** sessions 表（baseline:31-40）的撤销面：AdminController.java:42-43 where userId=?1 全量置 revoked。 */
export interface AdminSessionRepository {
  /** 返回被撤销的会话条数（Spring 不返回，这里只为可观测性；语义相同） */
  revokeAllForUser(userId: string): number | Promise<number>;
  /** 仅测试断言用 */
  entries(): readonly AdminSessionRow[] | Promise<readonly AdminSessionRow[]>;
}

export interface AdminSessionRow {
  readonly id: string;
  readonly userId: string;
  readonly revoked: boolean;
}

type AdminStatusResult = UserRow | { readonly user: UserRow; readonly auditRecorded: true };
type AdminStatusMutation = (id: string, status: string, actorId?: string) => Promise<AdminStatusResult>;

export interface AdminStores {
  readonly users: AdminUserRepository;
  readonly orders: AdminOrderRepository;
  /** 复用订单域商品仓储：listEnabled/findById/insert（src/repos/orders.ts:81-86） */
  readonly products: ProductRepository;
  readonly sessions: AdminSessionRepository;
  /** Store.audit（Store.java:52-58）：只追加，不删改 */
  readonly audits: AuditSink;
  /** Persistent auth can update the account and revoke its sessions in one transaction. */
  readonly setUserStatus?: AdminStatusMutation;
}

/**
 * B8-10：管理台数据面的**接线口**。四个仓储都来自别的域的真实例：
 * users/sessions ← createAuthRuntime()（src/auth/runtime.ts:44-45），
 * orders/products/audits ← createOrderRuntime().stores（src/orders/runtime.ts:61-68）。
 *
 * 为什么不直接传 createMemoryAdminStores()：那会造出第二套 Map——影子对拍实测
 * GET /api/v1/admin/users、/api/v1/admin/orders 恒 []，而 POST /api/v1/admin/products
 * 写进去的商品在 GET /api/v1/products 里看不见（knownGaps P1/P2）。
 * 方法面用结构化子集（AdminUserRepository 等）而非全量端口，PG 适配器只要实现同样的最小方法即可接。
 */
export interface AdminStoreParts {
  readonly users: AdminUserRepository;
  readonly orders: AdminOrderRepository | AsyncRepository<AdminOrderRepository>;
  readonly products: ProductRepository | AsyncRepository<ProductRepository>;
  readonly sessions: AdminSessionRepository;
  readonly audits: AuditSink | AsyncRepository<AuditSink>;
  readonly setUserStatus?: AdminStatusMutation;
}

/** 直接复用调用方传入的实例（不复制、不包装、不缓存），保证读写落到同一张表。 */
export function createAdminStores(parts: AdminStoreParts): AdminStoreParts {
  return Object.freeze({
    users: parts.users,
    orders: parts.orders,
    products: parts.products,
    sessions: parts.sessions,
    audits: parts.audits,
    ...(parts.setUserStatus ? { setUserStatus: parts.setUserStatus } : {}),
  });
}

export interface MemoryAdminStoreOptions {
  readonly now?: () => Date;
  readonly users?: readonly UserRow[];
  readonly orders?: readonly OrderRow[];
  readonly sessions?: readonly AdminSessionRow[];
}

export function createMemoryAdminStores(options: MemoryAdminStoreOptions = {}): AdminStores {
  const now = options.now ?? ((): Date => new Date());
  // 商品/审计直接复用订单域内存实现，保证 GET /api/v1/products 与 POST /api/v1/admin/products 同一张表
  const orderStores = createMemoryOrderStores({ now });
  return Object.freeze({
    users: createMemoryAdminUsers(options.users ?? []),
    orders: createMemoryAdminOrders(options.orders ?? []),
    products: orderStores.products,
    sessions: createMemoryAdminSessions(options.sessions ?? []),
    audits: orderStores.audits,
  });
}

function createMemoryAdminUsers(seed: readonly UserRow[]): AdminUserRepository {
  const rows = new Map<string, UserRow>();
  for (const row of seed) rows.set(row.id, row);
  return {
    listAll(): readonly UserRow[] {
      return [...rows.values()].sort(byCreatedAtDesc);
    },
    findById(id: string): UserRow | null {
      return rows.get(id) ?? null;
    },
    updateStatus(id: string, status: string): UserRow {
      const current = rows.get(id);
      // Store.java:35-39 —— em.find 为 null → ApiError.missing()（404「记录不存在」）
      if (current === undefined) throw apiErrors.notFound();
      const next: UserRow = { ...current, status };
      rows.set(id, next);
      return next;
    },
  };
}

function createMemoryAdminOrders(seed: readonly OrderRow[]): AdminOrderRepository {
  const rows = new Map<string, OrderRow>();
  for (const row of seed) rows.set(row.id, row);
  return {
    listAll(): readonly OrderRow[] {
      return [...rows.values()].sort(byCreatedAtDesc);
    },
  };
}

function createMemoryAdminSessions(seed: readonly AdminSessionRow[]): AdminSessionRepository {
  const rows = new Map<string, AdminSessionRow>();
  for (const row of seed) rows.set(row.id, row);
  return {
    revokeAllForUser(userId: string): number {
      let revoked = 0;
      for (const row of rows.values()) {
        if (row.userId !== userId || row.revoked) continue;
        rows.set(row.id, { ...row, revoked: true });
        revoked += 1;
      }
      return revoked;
    },
    entries(): readonly AdminSessionRow[] {
      return [...rows.values()];
    },
  };
}

// ---------------------------------------------------------------------------
// 装配
// ---------------------------------------------------------------------------

export interface AdminHandlerOptions {
  /**
   * 注入仓储。生产装配（src/app.ts）必须传 createAdminStores({...}) 且四个仓储来自
   * auth/orders 的现有实例（B8-10）；缺省回落成 createMemoryAdminStores()，只用于本文件的独立测试。
   */
  readonly stores?: AdminStoreParts;
  /** 鉴权接缝：默认一律 401（与订单域一致，src/auth/principal.ts:39-41） */
  readonly resolvePrincipal?: PrincipalResolver;
  readonly now?: () => Date;
}

export function createAdminHandlers(options: AdminHandlerOptions = {}): Readonly<Record<string, RouteHandler>> {
  // 回落仅服务独立测试；app.ts 必须显式注入（否则就是 knownGaps P1/P2 的空仓储）
  const stores = options.stores ?? createMemoryAdminStores({ now: options.now });
  const resolvePrincipal = options.resolvePrincipal ?? unauthenticatedPrincipal;

  /** AccountService.java:140-144 admin(auth)：先 401（resolvePrincipal），再 403（requireAdmin）。 */
  async function adminOf(request: FastifyRequest): Promise<Principal> {
    return requireAdmin(await resolvePrincipal(request));
  }

  const handlers: Record<string, RouteHandler> = {
    // AdminController.java:22-28 —— accounts.admin(h) + db.list(Account, "order by createdAt desc").map(accounts::user)
    "GET /api/v1/admin/users": async (request, reply) => {
      await adminOf(request);
      respondJson(reply, (await stores.users.listAll()).map(userView));
    },

    // AdminController.java:30-46 —— 状态只允许 ACTIVE/DISABLED；管理员不能停用自己；缺失 404；DISABLED 连带吊销该用户全部会话
    "PATCH /api/v1/admin/users/{id}": async (request, reply) => {
      const admin = await adminOf(request);
      const id = pathId(request);
      const body = bodyObject(request.body);
      // Input.java:38-46 严格白名单：任何未列出的键 → 400
      onlyFields(body, ["status"]);
      // Input.text(n,"status",1,10)：缺键/非字符串/长度越界 → 400
      const status = textField(body, "status", 1, 10);
      // AdminController.java:38-39
      if ((status !== "ACTIVE" && status !== "DISABLED") || (admin.userId === id && status === "DISABLED")) {
        throw apiErrors.invalidInput();
      }
      // Store.java:35-39 —— 缺失 404 NOT_FOUND
      let updated: UserRow;
      let auditRecorded = false;
      if (stores.setUserStatus) {
        const result = await stores.setUserStatus(id, status, admin.userId);
        if ('auditRecorded' in result) {
          updated = result.user;
          auditRecorded = result.auditRecorded;
        } else {
          updated = result;
        }
      } else {
        const existing = await stores.users.findById(id);
        if (existing === null) throw apiErrors.notFound();
        updated = await stores.users.updateStatus(id, status);
        // The in-memory fallback is retained for standalone tests and local use.
        if (status === "DISABLED") await stores.sessions.revokeAllForUser(id);
      }
      // AdminController.java:44 —— db.audit(admin.id, "USER_"+status, id)
      if (!auditRecorded) await stores.audits.append(admin.userId, "USER_" + status, id);
      respondJson(reply, userView(updated));
    },

    // AdminController.java:48-54 —— accounts.admin(h) + db.list(PurchaseOrder, "order by createdAt desc").map(orders::view)
    "GET /api/v1/admin/orders": async (request, reply) => {
      await adminOf(request);
      respondJson(reply, (await stores.orders.listAll()).map(orderView));
    },

    // AdminController.java:56-73 —— 严格白名单；name 1-100；description 0-2000；amountFen 1-1000000；durationDays 1-3660；enabled 可选布尔
    "POST /api/v1/admin/products": async (request, reply) => {
      const admin = await adminOf(request);
      const body = bodyObject(request.body);
      onlyFields(body, ["name", "description", "amountFen", "durationDays", "enabled"]);
      const name = textField(body, "name", 1, 100);
      const description = textField(body, "description", 0, 2000);
      const amountFen = integerField(body, "amountFen", 1, 1_000_000);
      const durationDays = integerField(body, "durationDays", 1, 3660);
      // AdminController.java:66-69 —— enabled 缺省沿用实体默认值 true（Entities.java:91）
      let enabled = true;
      if (Object.prototype.hasOwnProperty.call(body, "enabled")) {
        const candidate = body["enabled"];
        if (typeof candidate !== "boolean") throw apiErrors.invalidInput();
        enabled = candidate;
      }
      const product: NewProduct = { name, description, amountFen, durationDays, enabled };
      const saved = await stores.products.insert(product);
      // AdminController.java:71 —— db.audit(a.id,"PRODUCT_CREATED",p.id)
      await stores.audits.append(admin.userId, "PRODUCT_CREATED", saved.id);
      respondJson(reply, productView(saved));
    },
  };

  return Object.freeze(handlers);
}

/**
 * 默认装配（进程内单例）：空内存仓储 + 一律 401。
 * app.ts 的默认表由 Lead 统一合并，本文件只导出 ADMIN_HANDLERS 供覆盖层使用：
 *   buildServer({ implemented: { ...baseHandlers, ...ADMIN_HANDLERS } })
 */
export const ADMIN_HANDLERS: Readonly<Record<string, RouteHandler>> = createAdminHandlers();

// ---------------------------------------------------------------------------
// 局部工具（与 src/orders/service.ts:319-340 同风格，但这里是 admin 私有的请求体校验）
// ---------------------------------------------------------------------------

/** Spring @RequestBody JsonNode 是必填参数：无体 → HttpMessageNotReadableException → 400（ErrorAdvice.java:37-42）。 */
function bodyObject(body: unknown): Record<string, unknown> {
  if (typeof body !== "object" || body === null || Array.isArray(body)) throw apiErrors.invalidInput();
  return body as Record<string, unknown>;
}

/** Input.java:38-46 fields(fields, allowed)：非 object → 400；出现白名单外的键 → 400。 */
function onlyFields(body: Record<string, unknown>, allowed: readonly string[]): void {
  for (const key of Object.keys(body)) {
    if (!allowed.includes(key)) throw apiErrors.invalidInput();
  }
}

/** Input.java:7-14 text(field, min, max)：缺键/非字符串 → 400；码点长度越界 → 400。 */
function textField(body: Record<string, unknown>, key: string, min: number, max: number): string {
  const value = body[key];
  if (typeof value !== "string") throw apiErrors.invalidInput();
  const length = [...value].length;
  if (length < min || length > max) throw apiErrors.invalidInput();
  return value;
}

/** Input.java:16-24 integer(field, min, max)：必须整数字面量且可转 int32，再判区间。 */
function integerField(body: Record<string, unknown>, key: string, min: number, max: number): number {
  const value = body[key];
  if (typeof value !== "number" || !Number.isInteger(value)) throw apiErrors.invalidInput();
  if (value < INT_MIN || value > INT_MAX || value < min || value > max) throw apiErrors.invalidInput();
  return value;
}

const INT_MIN = -2147483648;
const INT_MAX = 2147483647;

/** Fastify 的 :id 参数（与 src/orders/runtime.ts:143-148 同实现，避免跨域耦合）。 */
function pathId(request: { params: unknown }): string {
  const params = request.params;
  if (typeof params !== "object" || params === null) return "";
  const id = (params as Record<string, unknown>).id;
  return typeof id === "string" ? id : "";
}

/** 降序；同刻用 id 兜底（JPQL "order by createdAt desc" 未定义同刻顺序，这里固定成可复现顺序）。 */
function byCreatedAtDesc(
  left: { readonly createdAt: Date; readonly id: string },
  right: { readonly createdAt: Date; readonly id: string },
): number {
  const delta = right.createdAt.getTime() - left.createdAt.getTime();
  return delta !== 0 ? delta : right.id.localeCompare(left.id);
}
