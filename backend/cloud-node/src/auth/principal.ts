import type { FastifyRequest } from "fastify";

import { ApiError } from "../errors.js";

/**
 * 主体解析端口（B8-3a 接线点）。
 *
 * Spring 侧等价物：AccountService.authenticate(Authorization 头)（backend/src/main/java/com/horosa/mobile/
 * AccountService.java:123-134：Bearer 头 → access_hash 查 Session → 过期/吊销 → 401）。
 * **JWT/会话存储属 task-32（B8-3a）**，本文件只定义端口与默认实现，禁止在此自造令牌格式。
 */

export type PrincipalRole = "USER" | "ADMIN";

/** 与 Entities.Account 的字段对齐（Entities.java:14-24）：userId = Account.id，role 默认 "USER"。 */
export interface Principal {
  readonly userId: string;
  readonly role: PrincipalRole;
}

export type PrincipalResolver = (request: FastifyRequest) => Principal | Promise<Principal>;

/** AccountService.java:146-148 unauthorized()：401 UNAUTHORIZED「账号或凭据无效，请登录」。 */
export function unauthorized(): ApiError {
  return new ApiError(401, "UNAUTHORIZED", "账号或凭据无效，请登录");
}

/** AccountService.java:140-144 admin()：非 ADMIN → 403 FORBIDDEN「需要管理员权限」。 */
export function requireAdmin(principal: Principal): Principal {
  if (principal.role !== "ADMIN") throw new ApiError(403, "FORBIDDEN", "需要管理员权限");
  return principal;
}

/**
 * 生产默认实现：B8-3a 尚未接线，任何请求一律 401。
 * 这与 Spring 在「Authorization 缺失/无效」时的行为一致（@RequestHeader(required=false) → null →
 * session() 第一行即抛 unauthorized，AccountService.java:123-124）。
 */
export const unauthenticatedPrincipal: PrincipalResolver = () => {
  throw unauthorized();
};

export const TEST_USER_HEADER = "x-test-user";
export const TEST_ROLE_HEADER = "x-test-role";

/**
 * 仅测试/本地联调用的实现：从 x-test-user / x-test-role 头取主体。
 * 生产装配必须继续使用 unauthenticatedPrincipal（或 B8-3a 的 JWT 实现），
 * 不许把本函数接进 app.ts 的默认表（默认表由 Lead 统一合并）。
 */
export function createHeaderPrincipalResolver(): PrincipalResolver {
  return (request: FastifyRequest): Principal => {
    const user = headerText(request.headers[TEST_USER_HEADER]);
    if (user === undefined || user.trim() === "") throw unauthorized();
    const role = headerText(request.headers[TEST_ROLE_HEADER]);
    return { userId: user, role: role === "ADMIN" ? "ADMIN" : "USER" };
  };
}

function headerText(value: string | string[] | undefined): string | undefined {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
}
